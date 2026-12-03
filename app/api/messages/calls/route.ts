export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import {
  requireUserId,
  getAdmin,
  areFriends,
  isBlockedEitherWay,
  getPublicUsers,
  errorResponse,
  MsgError,
  isValidUserId,
  isValidUuid,
  pairKey,
} from "@/lib/messagesServer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AccessToken, RoomServiceClient } from "livekit-server-sdk";

const RING_TTL_MS = 40_000;
const SIGNAL_LOOKBACK_MS = 120_000;
const SIGNAL_PRUNE_AGE_MS = 5 * 60_000;
const CALL_SIGNAL_TYPE = "call_signal";

type CallSignalAction = "invite" | "accept" | "reject" | "cancel" | "end" | "busy";
type FoldedCallState = "ringing" | "accepted" | "rejected" | "cancelled" | "ended" | "busy";

type CallerPublicInfo = {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
};

type CallSignalPayload = {
  v: 1;
  action: CallSignalAction;
  callId: string;
  callType?: "audio" | "video";
  roomName?: string;
  conversationId?: string;
  callerId?: string;
  calleeId?: string;
  targetUserId?: string;
  actorId: string;
  callerUser?: CallerPublicInfo;
  createdAt: number;
};

type RingMetadata = {
  callId: string;
  callType: "audio" | "video";
  roomName: string;
  conversationId: string;
  callerId: string;
  calleeId: string;
  callerUser: CallerPublicInfo;
  status: "ringing";
  createdAt: number;
};

function actionToFoldedState(action: CallSignalAction): FoldedCallState {
  switch (action) {
    case "accept":
      return "accepted";
    case "reject":
      return "rejected";
    case "cancel":
      return "cancelled";
    case "end":
      return "ended";
    case "busy":
      return "busy";
    case "invite":
    default:
      return "ringing";
  }
}

async function resolveConversationId(
  db: SupabaseClient,
  userId: string,
  peerId: string,
  providedConvId?: unknown
): Promise<string | null> {
  if (isValidUuid(providedConvId)) {
    const { data } = await db
      .from("msg_conversations")
      .select("id, user_a, user_b")
      .eq("id", providedConvId)
      .maybeSingle();
    if (data && (data.user_a === userId || data.user_b === userId)) {
      return data.id as string;
    }
  }

  const key = pairKey(userId, peerId);
  const [a, b] = [userId, peerId].sort();
  await db
    .from("msg_conversations")
    .upsert({ user_a: a, user_b: b, pair_key: key }, { onConflict: "pair_key", ignoreDuplicates: true });

  const { data } = await db
    .from("msg_conversations")
    .select("id")
    .eq("pair_key", key)
    .maybeSingle();

  return (data?.id as string) || null;
}

async function writePostgresCallSignal(
  db: SupabaseClient,
  senderId: string,
  peerId: string,
  providedConvId: unknown,
  payload: CallSignalPayload
): Promise<string | null> {
  try {
    const convId = await resolveConversationId(db, senderId, peerId, providedConvId);
    if (!convId) return null;

    const finalPayload: CallSignalPayload = {
      ...payload,
      conversationId: payload.conversationId || convId,
    };

    const { error } = await db.from("msg_messages").insert({
      conversation_id: convId,
      sender_id: senderId,
      message_type: CALL_SIGNAL_TYPE,
      body: JSON.stringify(finalPayload),
    });
    if (error) {
      console.warn("[messages/calls] postgres signal insert error:", error.message);
    }

    // Best-effort prune of stale call_signal rows (> 5 minutes old)
    const pruneCutoff = new Date(Date.now() - SIGNAL_PRUNE_AGE_MS).toISOString();
    void db
      .from("msg_messages")
      .delete()
      .eq("message_type", CALL_SIGNAL_TYPE)
      .lt("created_at", pruneCutoff)
      .then(() => {}, () => {});

    return convId;
  } catch (err) {
    console.warn("[messages/calls] postgres signal error:", err);
    return null;
  }
}

function ringRoomName(uid: string): string {
  return `call_ring_${uid}`;
}

function getLiveKitConfig() {
  const apiKey = (process.env.LIVEKIT_API_KEY || "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || "").trim();
  const livekitUrl = (process.env.LIVEKIT_URL || process.env.NEXT_PUBLIC_LIVEKIT_URL || "").trim();
  return { apiKey, apiSecret, livekitUrl };
}

function getRoomService(livekitUrl: string, apiKey: string, apiSecret: string) {
  const httpUrl = livekitUrl.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
  return new RoomServiceClient(httpUrl, apiKey, apiSecret);
}

async function broadcastServerSignal(
  targetUserId: string,
  event: string,
  payload: Record<string, unknown>
): Promise<void> {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!supabaseUrl || !serviceKey || !targetUserId) return;

  try {
    await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [
          {
            topic: `inbox_${targetUserId}`,
            event,
            payload,
          },
        ],
      }),
    });
  } catch (err) {
    console.warn("[messages/calls] server broadcast error:", err);
  }
}

async function deleteRingRooms(svc: RoomServiceClient, userIds: string[]): Promise<void> {
  await Promise.allSettled(
    userIds.filter(Boolean).map((id) => svc.deleteRoom(ringRoomName(id)).catch(() => {}))
  );
}

export async function GET(req: NextRequest) {
  try {
    const { apiKey, apiSecret, livekitUrl } = getLiveKitConfig();
    if (req.nextUrl.searchParams.get("health") === "1") {
      const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
      const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
      const hasUrl = Boolean(livekitUrl);
      const hasKey = Boolean(apiKey);
      const hasSecret = Boolean(apiSecret);
      const hasSupabase = Boolean(supabaseUrl && serviceKey);

      let livekitHost = "";
      let livekitApiOk = false;
      let livekitApiError: string | null = null;
      let tokenValidateStatus: number | null = null;
      let postgresSignalOk = false;

      if (hasSupabase) {
        try {
          const db = getAdmin();
          const { error: pgErr } = await db
            .from("msg_messages")
            .select("id")
            .eq("message_type", CALL_SIGNAL_TYPE)
            .limit(1);
          postgresSignalOk = !pgErr;
        } catch {
          postgresSignalOk = false;
        }
      }

      if (hasUrl && hasKey && hasSecret) {
        const httpUrl = livekitUrl.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
        try {
          livekitHost = new URL(httpUrl).host;
        } catch {}

        try {
          const svc = getRoomService(livekitUrl, apiKey, apiSecret);
          await svc.listRooms(["__health_probe__"]);
          livekitApiOk = true;
        } catch (err) {
          livekitApiError = err instanceof Error ? err.message : String(err);
        }

        try {
          const at = new AccessToken(apiKey, apiSecret, {
            identity: "health_probe_user",
            name: "Health Probe",
            ttl: "1m",
          });
          at.addGrant({ roomJoin: true, room: "__health_probe__", canPublish: false, canSubscribe: false });
          const jwt = await at.toJwt();
          const vRes = await fetch(
            `${httpUrl}/rtc/validate?access_token=${encodeURIComponent(jwt)}&auto_subscribe=1&sdk=js&version=2.23.0&protocol=15`
          );
          tokenValidateStatus = vRes.status;
        } catch (err) {
          if (!livekitApiError) {
            livekitApiError = err instanceof Error ? err.message : String(err);
          }
        }
      }

      return NextResponse.json({
        ok: Boolean(livekitApiOk && tokenValidateStatus === 200),
        livekitHost,
        hasUrl,
        hasKey,
        hasSecret,
        hasSupabase,
        postgresSignalOk,
        livekitApiOk,
        livekitApiError,
        tokenValidateStatus,
      });
    }

    const userId = await requireUserId();
    const activeCallId = req.nextUrl.searchParams.get("activeCallId");

    // 1. Query durable Postgres call_signal events first (strongly consistent)
    type FoldedCall = {
      callId: string;
      callType: "audio" | "video";
      roomName: string;
      conversationId: string;
      callerId: string;
      calleeId: string;
      callerUser?: CallerPublicInfo;
      createdAt: number;
      state: FoldedCallState;
      actorId: string;
      updatedAt: number;
    };

    const folded = new Map<string, FoldedCall>();
    try {
      const db = getAdmin();
      const cutoffIso = new Date(Date.now() - SIGNAL_LOOKBACK_MS).toISOString();
      const { data: rows } = await db
        .from("msg_messages")
        .select("id, conversation_id, sender_id, body, created_at")
        .eq("message_type", CALL_SIGNAL_TYPE)
        .gte("created_at", cutoffIso)
        .order("created_at", { ascending: true })
        .limit(100);

      for (const row of rows || []) {
        if (!row?.body) continue;
        let sig: Partial<CallSignalPayload> | null = null;
        try {
          sig = JSON.parse(row.body) as Partial<CallSignalPayload>;
        } catch {
          sig = null;
        }
        if (!sig?.callId || !sig?.action) continue;

        const involvesMe =
          sig.callerId === userId ||
          sig.calleeId === userId ||
          sig.targetUserId === userId ||
          row.sender_id === userId;
        if (!involvesMe) continue;

        const ts = Number(sig.createdAt || Date.parse(row.created_at) || Date.now());
        const nextState = actionToFoldedState(sig.action);
        const existing = folded.get(sig.callId);

        if (!existing) {
          folded.set(sig.callId, {
            callId: sig.callId,
            callType: sig.callType === "video" ? "video" : "audio",
            roomName: sig.roomName || "",
            conversationId: sig.conversationId || row.conversation_id || "",
            callerId: sig.callerId || (sig.action === "invite" ? row.sender_id : ""),
            calleeId: sig.calleeId || sig.targetUserId || "",
            callerUser: sig.callerUser,
            createdAt: ts,
            state: nextState,
            actorId: sig.actorId || row.sender_id || "",
            updatedAt: ts,
          });
        } else {
          existing.state = nextState;
          existing.actorId = sig.actorId || row.sender_id || existing.actorId;
          existing.updatedAt = ts;
          if (sig.roomName && !existing.roomName) existing.roomName = sig.roomName;
          if (sig.callerUser && !existing.callerUser) existing.callerUser = sig.callerUser;
          if (sig.callerId && !existing.callerId) existing.callerId = sig.callerId;
          if (sig.calleeId && !existing.calleeId) existing.calleeId = sig.calleeId;
          if (sig.conversationId && !existing.conversationId) {
            existing.conversationId = sig.conversationId;
          }
        }
      }
    } catch (err) {
      console.warn("[messages/calls] GET postgres fold error:", err);
    }

    let incomingCall: {
      callId: string;
      callType: "audio" | "video";
      roomName: string;
      conversationId: string;
      callerUser: CallerPublicInfo;
      createdAt: number;
    } | null = null;

    const now = Date.now();
    for (const entry of folded.values()) {
      if (
        entry.calleeId === userId &&
        entry.state === "ringing" &&
        entry.roomName &&
        entry.callerUser?.id &&
        now - entry.createdAt < RING_TTL_MS
      ) {
        if (!incomingCall || entry.createdAt > incomingCall.createdAt) {
          incomingCall = {
            callId: entry.callId,
            callType: entry.callType,
            roomName: entry.roomName,
            conversationId: entry.conversationId,
            callerUser: entry.callerUser,
            createdAt: entry.createdAt,
          };
        }
      }
    }

    let activeCallEvent: {
      callId: string;
      state: FoldedCallState;
      actorId: string;
      roomName: string;
    } | null = null;

    if (activeCallId && folded.has(activeCallId)) {
      const activeEntry = folded.get(activeCallId)!;
      activeCallEvent = {
        callId: activeEntry.callId,
        state: activeEntry.state,
        actorId: activeEntry.actorId,
        roomName: activeEntry.roomName,
      };
    }

    // 2. Defense-in-depth fallback: check LiveKit ring mailbox if Postgres had no ringing invite
    if (!incomingCall && apiKey && apiSecret && livekitUrl) {
      const svc = getRoomService(livekitUrl, apiKey, apiSecret);
      const targetRoom = ringRoomName(userId);
      const rooms = await svc.listRooms([targetRoom]).catch(() => []);
      const room = rooms.find((r) => r.name === targetRoom);
      if (room?.metadata) {
        let meta: Partial<RingMetadata> | null = null;
        try {
          meta = JSON.parse(room.metadata) as Partial<RingMetadata>;
        } catch {
          meta = null;
        }

        const existingFolded = meta?.callId ? folded.get(meta.callId) : undefined;
        const alreadyTerminalOrAccepted =
          existingFolded && existingFolded.state !== "ringing";

        const isFresh =
          !alreadyTerminalOrAccepted &&
          Boolean(meta) &&
          meta?.status === "ringing" &&
          meta?.calleeId === userId &&
          Boolean(meta?.callId) &&
          Boolean(meta?.roomName) &&
          Boolean(meta?.callerUser?.id) &&
          Date.now() - Number(meta?.createdAt || 0) < RING_TTL_MS;

        if (isFresh && meta?.callId && meta.roomName && meta.callerUser) {
          incomingCall = {
            callId: meta.callId,
            callType: meta.callType === "video" ? "video" : "audio",
            roomName: meta.roomName,
            conversationId: meta.conversationId || "",
            callerUser: meta.callerUser,
            createdAt: Number(meta.createdAt || Date.now()),
          };
        } else if (!isFresh) {
          await svc.deleteRoom(targetRoom).catch(() => {});
        }
      }
    }

    return NextResponse.json({
      incomingCall,
      activeCallEvent,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    const body = await req.json().catch(() => ({}));
    const { action, callId, peerId, conversationId, callType, roomName: reqRoomName, callerUser } = body;

    const { apiKey, apiSecret, livekitUrl } = getLiveKitConfig();

    // Sinyal status panggilan lewat server (cancel / reject / end / busy)
    if (action === "cancel" || action === "reject" || action === "end" || action === "busy") {
      if (!peerId || !isValidUserId(peerId)) {
        throw new MsgError("User ID lawan bicara tidak valid.", 400);
      }

      const db = getAdmin();
      const svc = apiKey && apiSecret && livekitUrl ? getRoomService(livekitUrl, apiKey, apiSecret) : null;
      await Promise.allSettled([
        svc ? deleteRingRooms(svc, [userId, peerId]) : Promise.resolve(),
        callId
          ? writePostgresCallSignal(db, userId, peerId, conversationId, {
              v: 1,
              action,
              callId,
              conversationId: typeof conversationId === "string" ? conversationId : undefined,
              targetUserId: peerId,
              actorId: userId,
              createdAt: Date.now(),
            })
          : Promise.resolve(),
        callId ? broadcastServerSignal(peerId, `call_${action}`, { callId }) : Promise.resolve(),
      ]);

      return NextResponse.json({ success: true });
    }

    if (!peerId || !isValidUserId(peerId)) {
      throw new MsgError("User ID lawan bicara tidak valid.", 400);
    }

    if (userId === peerId) {
      throw new MsgError("Tidak dapat melakukan panggilan ke diri sendiri.", 400);
    }

    const db = getAdmin();

    // 1. Verifikasi relasi: Pastikan berteman dan tidak saling memblokir
    const [blocked, friends] = await Promise.all([
      isBlockedEitherWay(db, userId, peerId),
      areFriends(db, userId, peerId),
    ]);

    if (blocked) {
      throw new MsgError("Panggilan tidak dapat dilakukan karena pengguna diblokir.", 403);
    }

    if (!friends) {
      throw new MsgError("Panggilan hanya dapat dilakukan kepada teman.", 403);
    }

    // 2. Kredensial LiveKit Cloud
    if (!apiKey || !apiSecret || !livekitUrl) {
      return NextResponse.json(
        {
          error:
            "Layanan LiveKit Cloud belum dikonfigurasi. Silakan isi LIVEKIT_URL, LIVEKIT_API_KEY, dan LIVEKIT_API_SECRET pada berkas .env.local.",
        },
        { status: 503 }
      );
    }

    // 3. Nama Room LiveKit: Unik per sesi percakapan & pasangan pengguna
    const cleanPair = [userId, peerId].sort().join("_");
    let roomName = reqRoomName;
    if (
      !roomName ||
      typeof roomName !== "string" ||
      (!roomName.startsWith(`call_${cleanPair}`) && !roomName.includes(cleanPair))
    ) {
      roomName = `call_${cleanPair}_${Date.now()}`;
    }

    // 4. Ambil profil publik pengguna untuk metadata token & info pemanggil
    const userMap = await getPublicUsers([userId]);
    const selfUser = userMap.get(userId);
    const selfName = selfUser?.name || "Pengguna One Mind";
    const selfAvatar =
      (callerUser && typeof callerUser.avatarUrl === "string" && callerUser.avatarUrl) ||
      selfUser?.avatarUrl ||
      "";
    const normalizedType: "audio" | "video" = callType === "video" ? "video" : "audio";

    // 5. Generate LiveKit Access Token
    const at = new AccessToken(apiKey, apiSecret, {
      identity: userId,
      name: selfName,
      metadata: JSON.stringify({
        avatarUrl: selfAvatar,
        callType: normalizedType,
      }),
      ttl: "2h",
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await at.toJwt();
    const svc = getRoomService(livekitUrl, apiKey, apiSecret);

    // 6. Sinkronisasi signaling Postgres + server broadcast + kotak surat panggilan masuk
    if (action === "accept") {
      await Promise.allSettled([
        deleteRingRooms(svc, [userId]),
        callId
          ? writePostgresCallSignal(db, userId, peerId, conversationId, {
              v: 1,
              action: "accept",
              callId,
              callType: normalizedType,
              roomName,
              conversationId: typeof conversationId === "string" ? conversationId : undefined,
              callerId: peerId,
              calleeId: userId,
              targetUserId: peerId,
              actorId: userId,
              createdAt: Date.now(),
            })
          : Promise.resolve(),
        callId
          ? broadcastServerSignal(peerId, "call_accept", { callId, roomName })
          : Promise.resolve(),
      ]);
    } else if (callId && typeof callId === "string") {
      const callerInfo: CallerPublicInfo = {
        id: userId,
        name: selfName,
        username: selfUser?.username || null,
        avatarUrl: selfAvatar || null,
      };
      const createdAt = Date.now();
      const convIdStr = typeof conversationId === "string" ? conversationId : "";
      const ringMeta: RingMetadata = {
        callId,
        callType: normalizedType,
        roomName,
        conversationId: convIdStr,
        callerId: userId,
        calleeId: peerId,
        callerUser: callerInfo,
        status: "ringing",
        createdAt,
      };
      const serializedMeta = JSON.stringify(ringMeta);
      const targetRingRoom = ringRoomName(peerId);

      // Dual-write Postgres call_signal (memicu postgres_changes + polling DB) + room mailbox + server broadcast
      await Promise.allSettled([
        writePostgresCallSignal(db, userId, peerId, conversationId, {
          v: 1,
          action: "invite",
          callId,
          callType: normalizedType,
          roomName,
          conversationId: convIdStr || undefined,
          callerId: userId,
          calleeId: peerId,
          targetUserId: peerId,
          actorId: userId,
          callerUser: callerInfo,
          createdAt,
        }),
        (async () => {
          try {
            await svc.createRoom({
              name: targetRingRoom,
              emptyTimeout: 60,
              maxParticipants: 2,
              metadata: serializedMeta,
            });
            await svc.updateRoomMetadata(targetRingRoom, serializedMeta).catch(() => {});
          } catch {
            await svc.updateRoomMetadata(targetRingRoom, serializedMeta).catch(() => {});
          }
        })(),
        broadcastServerSignal(peerId, "call_invite", {
          callId,
          callType: normalizedType,
          callerUser: callerInfo,
          conversationId: convIdStr,
          roomName,
        }),
      ]);
    }

    return NextResponse.json({
      success: true,
      token,
      livekitUrl,
      roomName,
      callType: normalizedType,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

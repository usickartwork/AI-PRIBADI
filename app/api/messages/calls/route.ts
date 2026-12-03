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
} from "@/lib/messagesServer";
import { AccessToken, RoomServiceClient } from "livekit-server-sdk";

const RING_TTL_MS = 40_000;

type RingMetadata = {
  callId: string;
  callType: "audio" | "video";
  roomName: string;
  conversationId: string;
  callerId: string;
  calleeId: string;
  callerUser: {
    id: string;
    name: string;
    username: string | null;
    avatarUrl: string | null;
  };
  status: "ringing";
  createdAt: number;
};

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
        livekitApiOk,
        livekitApiError,
        tokenValidateStatus,
      });
    }

    const userId = await requireUserId();
    if (!apiKey || !apiSecret || !livekitUrl) {
      return NextResponse.json({ incomingCall: null });
    }

    const svc = getRoomService(livekitUrl, apiKey, apiSecret);
    const targetRoom = ringRoomName(userId);
    const rooms = await svc.listRooms([targetRoom]).catch(() => []);
    const room = rooms.find((r) => r.name === targetRoom);
    if (!room || !room.metadata) {
      return NextResponse.json({ incomingCall: null });
    }

    let meta: Partial<RingMetadata> | null = null;
    try {
      meta = JSON.parse(room.metadata) as Partial<RingMetadata>;
    } catch {
      meta = null;
    }

    const isFresh =
      Boolean(meta) &&
      meta?.status === "ringing" &&
      meta?.calleeId === userId &&
      Boolean(meta?.callId) &&
      Boolean(meta?.roomName) &&
      Boolean(meta?.callerUser?.id) &&
      Date.now() - Number(meta?.createdAt || 0) < RING_TTL_MS;

    if (!isFresh || !meta) {
      await svc.deleteRoom(targetRoom).catch(() => {});
      return NextResponse.json({ incomingCall: null });
    }

    return NextResponse.json({
      incomingCall: {
        callId: meta.callId,
        callType: meta.callType === "video" ? "video" : "audio",
        roomName: meta.roomName,
        conversationId: meta.conversationId || "",
        callerUser: meta.callerUser,
        createdAt: meta.createdAt,
      },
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

      const svc = apiKey && apiSecret && livekitUrl ? getRoomService(livekitUrl, apiKey, apiSecret) : null;
      await Promise.allSettled([
        svc ? deleteRingRooms(svc, [userId, peerId]) : Promise.resolve(),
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

    // 6. Sinkronisasi signaling server + kotak surat panggilan masuk
    if (action === "accept") {
      await Promise.allSettled([
        deleteRingRooms(svc, [userId]),
        callId
          ? broadcastServerSignal(peerId, "call_accept", { callId, roomName })
          : Promise.resolve(),
      ]);
    } else if (callId && typeof callId === "string") {
      const callerInfo = {
        id: userId,
        name: selfName,
        username: selfUser?.username || null,
        avatarUrl: selfAvatar || null,
      };
      const ringMeta: RingMetadata = {
        callId,
        callType: normalizedType,
        roomName,
        conversationId: typeof conversationId === "string" ? conversationId : "",
        callerId: userId,
        calleeId: peerId,
        callerUser: callerInfo,
        status: "ringing",
        createdAt: Date.now(),
      };
      const serializedMeta = JSON.stringify(ringMeta);
      const targetRingRoom = ringRoomName(peerId);

      // Pastikan room mailbox penerima tercatat segar + kirim broadcast server-side sebagai pendorong instan
      await Promise.allSettled([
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
          conversationId: ringMeta.conversationId,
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

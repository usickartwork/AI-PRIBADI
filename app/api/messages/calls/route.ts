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

const RING_TTL_MS = 40_000;
const SIGNAL_LOOKBACK_MS = 120_000;
const SIGNAL_PRUNE_AGE_MS = 5 * 60_000;
const CALL_SIGNAL_TYPE = "call_signal";

type CallSignalAction =
  | "invite"
  | "accept"
  | "offer"
  | "answer"
  | "ice"
  | "reject"
  | "cancel"
  | "end"
  | "busy";

type FoldedCallState = "ringing" | "accepted" | "rejected" | "cancelled" | "ended" | "busy";

type CallerPublicInfo = {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
};

type SdpPayload = {
  type: "offer" | "answer";
  sdp: string;
};

type CallSignalPayload = {
  v: 2;
  signalId: string;
  action: CallSignalAction;
  callId: string;
  callType?: "audio" | "video";
  conversationId?: string;
  callerId?: string;
  calleeId?: string;
  targetUserId: string;
  actorId: string;
  callerUser?: CallerPublicInfo;
  sdp?: SdpPayload;
  candidates?: Array<Record<string, unknown>>;
  createdAt: number;
};

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

const VERIFIED_STUN_SERVERS: IceServerEntry[] = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
      "stun:stun2.l.google.com:19302",
      "stun:stun.cloudflare.com:3478",
    ],
  },
];

function makeSignalId(): string {
  return `sig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 3000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getIceServers(): Promise<{
  iceServers: IceServerEntry[];
  stunCount: number;
  turnConfigured: boolean;
}> {
  const iceServers: IceServerEntry[] = [...VERIFIED_STUN_SERVERS];
  let turnConfigured = false;

  const cfTurnKeyId = (process.env.CLOUDFLARE_TURN_KEY_ID || "").trim();
  const cfTurnToken = (process.env.CLOUDFLARE_TURN_API_TOKEN || "").trim();
  const meteredDomain = (process.env.METERED_TURN_DOMAIN || "").trim();
  const meteredKey = (process.env.METERED_TURN_API_KEY || "").trim();
  const staticTurnUrls = (process.env.TURN_URLS || "").trim();
  const staticTurnUser = (process.env.TURN_USERNAME || "").trim();
  const staticTurnCred = (process.env.TURN_CREDENTIAL || "").trim();

  if (cfTurnKeyId && cfTurnToken) {
    try {
      const res = await fetchWithTimeout(
        `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTurnKeyId)}/credentials/generate-ice-servers`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cfTurnToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ttl: 3600 }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { iceServers?: IceServerEntry | IceServerEntry[] };
        const extra = Array.isArray(data?.iceServers)
          ? data.iceServers
          : data?.iceServers
            ? [data.iceServers]
            : [];
        if (extra.length > 0) {
          iceServers.push(...extra);
          turnConfigured = true;
        }
      }
    } catch (err) {
      console.warn("[messages/calls] Cloudflare TURN fetch error:", err);
    }
  } else if (meteredDomain && meteredKey) {
    try {
      const cleanDomain = meteredDomain.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      const res = await fetchWithTimeout(
        `https://${cleanDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`,
        { method: "GET" }
      );
      if (res.ok) {
        const extra = (await res.json()) as IceServerEntry[];
        if (Array.isArray(extra) && extra.length > 0) {
          iceServers.push(...extra);
          turnConfigured = true;
        }
      }
    } catch (err) {
      console.warn("[messages/calls] Metered TURN fetch error:", err);
    }
  } else if (staticTurnUrls && staticTurnUser && staticTurnCred) {
    const urls = staticTurnUrls
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls,
        username: staticTurnUser,
        credential: staticTurnCred,
      });
      turnConfigured = true;
    }
  }

  return {
    iceServers,
    stunCount: 4,
    turnConfigured,
  };
}

function sanitizeSignalAvatarUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 512) return null;
  if (/^data:/i.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) {
    return trimmed;
  }
  return null;
}

function actionToFoldedState(action: CallSignalAction): FoldedCallState | null {
  switch (action) {
    case "invite":
      return "ringing";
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
    default:
      return null;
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

    let finalPayload: CallSignalPayload = {
      ...payload,
      conversationId: payload.conversationId || convId,
    };

    let bodyStr = JSON.stringify(finalPayload);
    if (bodyStr.length > 9800 && finalPayload.callerUser?.avatarUrl) {
      finalPayload = {
        ...finalPayload,
        callerUser: { ...finalPayload.callerUser, avatarUrl: null },
      };
      bodyStr = JSON.stringify(finalPayload);
    }

    const { error } = await db.from("msg_messages").insert({
      conversation_id: convId,
      sender_id: senderId,
      message_type: CALL_SIGNAL_TYPE,
      body: bodyStr,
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

export async function GET(req: NextRequest) {
  try {
    if (req.nextUrl.searchParams.get("health") === "1") {
      const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
      const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
      const hasSupabase = Boolean(supabaseUrl && serviceKey);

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

      const iceInfo = await getIceServers();

      return NextResponse.json({
        ok: postgresSignalOk,
        mode: "webrtc-native-p2p",
        hasSupabase,
        postgresSignalOk,
        stunCount: iceInfo.stunCount,
        turnConfigured: iceInfo.turnConfigured,
        iceServersCount: iceInfo.iceServers.length,
      });
    }

    const userId = await requireUserId();
    const activeCallId = req.nextUrl.searchParams.get("activeCallId");
    const since = Number(req.nextUrl.searchParams.get("since") || 0);

    type FoldedCall = {
      callId: string;
      callType: "audio" | "video";
      conversationId: string;
      callerId: string;
      calleeId: string;
      callerUser?: CallerPublicInfo;
      createdAt: number;
      state: FoldedCallState;
      actorId: string;
      updatedAt: number;
    };

    type WebRTCSignalOut = {
      signalId: string;
      action: "offer" | "answer" | "ice";
      callId: string;
      sdp?: SdpPayload;
      candidates?: Array<Record<string, unknown>>;
      createdAt: number;
    };

    const folded = new Map<string, FoldedCall>();
    const webrtcSignals: WebRTCSignalOut[] = [];

    const db = getAdmin();
    const cutoffIso = new Date(Date.now() - SIGNAL_LOOKBACK_MS).toISOString();
    const { data: rows } = await db
      .from("msg_messages")
      .select("id, conversation_id, sender_id, body, created_at")
      .eq("message_type", CALL_SIGNAL_TYPE)
      .gte("created_at", cutoffIso)
      .order("created_at", { ascending: true })
      .limit(200);

    for (const row of rows || []) {
      if (!row?.body) continue;
      let sig: Partial<CallSignalPayload> | null = null;
      try {
        sig = JSON.parse(row.body) as Partial<CallSignalPayload>;
      } catch {
        sig = null;
      }
      if (!sig?.callId || !sig?.action) continue;

      const actorId = sig.actorId || row.sender_id || "";
      const involvesMe =
        sig.callerId === userId ||
        sig.calleeId === userId ||
        sig.targetUserId === userId ||
        actorId === userId;
      if (!involvesMe) continue;

      const ts = Number(sig.createdAt || Date.parse(row.created_at) || Date.now());
      const stateUpdate = actionToFoldedState(sig.action);
      const existing = folded.get(sig.callId);

      if (!existing) {
        folded.set(sig.callId, {
          callId: sig.callId,
          callType: sig.callType === "video" ? "video" : "audio",
          conversationId: sig.conversationId || row.conversation_id || "",
          callerId: sig.callerId || (sig.action === "invite" ? actorId : ""),
          calleeId: sig.calleeId || sig.targetUserId || "",
          callerUser: sig.callerUser,
          createdAt: ts,
          state: stateUpdate || "ringing",
          actorId,
          updatedAt: ts,
        });
      } else {
        if (stateUpdate) {
          existing.state = stateUpdate;
          existing.actorId = actorId;
          existing.updatedAt = ts;
        }
        if (sig.callerUser && !existing.callerUser) existing.callerUser = sig.callerUser;
        if (sig.callerId && !existing.callerId) existing.callerId = sig.callerId;
        if (sig.calleeId && !existing.calleeId) existing.calleeId = sig.calleeId;
        if (sig.conversationId && !existing.conversationId) {
          existing.conversationId = sig.conversationId;
        }
      }

      if (
        activeCallId &&
        sig.callId === activeCallId &&
        actorId !== userId &&
        (sig.action === "offer" || sig.action === "answer" || sig.action === "ice") &&
        (since <= 0 || ts >= since)
      ) {
        webrtcSignals.push({
          signalId: sig.signalId || row.id,
          action: sig.action,
          callId: sig.callId,
          sdp: sig.sdp,
          candidates: sig.candidates,
          createdAt: ts,
        });
      }
    }

    let incomingCall: {
      callId: string;
      callType: "audio" | "video";
      conversationId: string;
      callerUser: CallerPublicInfo;
      createdAt: number;
      iceServers: IceServerEntry[];
    } | null = null;

    const now = Date.now();
    let newestIncoming: FoldedCall | null = null;
    for (const entry of folded.values()) {
      if (
        entry.calleeId === userId &&
        entry.state === "ringing" &&
        entry.callerUser?.id &&
        now - entry.createdAt < RING_TTL_MS
      ) {
        if (!newestIncoming || entry.createdAt > newestIncoming.createdAt) {
          newestIncoming = entry;
        }
      }
    }

    if (newestIncoming && newestIncoming.callerUser) {
      const iceInfo = await getIceServers();
      incomingCall = {
        callId: newestIncoming.callId,
        callType: newestIncoming.callType,
        conversationId: newestIncoming.conversationId,
        callerUser: newestIncoming.callerUser,
        createdAt: newestIncoming.createdAt,
        iceServers: iceInfo.iceServers,
      };
    }

    let activeCallEvent: {
      callId: string;
      state: FoldedCallState;
      actorId: string;
    } | null = null;

    if (activeCallId && folded.has(activeCallId)) {
      const entry = folded.get(activeCallId)!;
      activeCallEvent = {
        callId: entry.callId,
        state: entry.state,
        actorId: entry.actorId,
      };
    }

    return NextResponse.json({
      incomingCall,
      activeCallEvent,
      webrtcSignals,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    const body = await req.json().catch(() => ({}));
    const {
      action,
      callId,
      peerId,
      conversationId,
      callType,
      callerUser,
      signalId: reqSignalId,
      sdp,
      candidates,
    } = body as {
      action?: string;
      callId?: string;
      peerId?: string;
      conversationId?: string;
      callType?: string;
      callerUser?: { avatarUrl?: string };
      signalId?: string;
      sdp?: SdpPayload;
      candidates?: Array<Record<string, unknown>>;
    };

    if (!peerId || !isValidUserId(peerId)) {
      throw new MsgError("User ID lawan bicara tidak valid.", 400);
    }

    if (userId === peerId) {
      throw new MsgError("Tidak dapat melakukan panggilan ke diri sendiri.", 400);
    }

    if (!callId || typeof callId !== "string") {
      throw new MsgError("ID panggilan tidak valid.", 400);
    }

    const db = getAdmin();
    const signalId =
      typeof reqSignalId === "string" && reqSignalId.trim() ? reqSignalId.trim() : makeSignalId();
    const createdAt = Date.now();
    const convIdStr = typeof conversationId === "string" ? conversationId : "";

    // 1. Sinyal akhir / penolakan / sibuk
    if (action === "cancel" || action === "reject" || action === "end" || action === "busy") {
      const signalPayload: CallSignalPayload = {
        v: 2,
        signalId,
        action,
        callId,
        conversationId: convIdStr || undefined,
        targetUserId: peerId,
        actorId: userId,
        createdAt,
      };

      await Promise.allSettled([
        writePostgresCallSignal(db, userId, peerId, conversationId, signalPayload),
        broadcastServerSignal(peerId, `call_${action}`, signalPayload as unknown as Record<string, unknown>),
      ]);

      return NextResponse.json({ success: true, signalId });
    }

    // 2. Sinyal negosiasi WebRTC P2P (SDP offer/answer & batch ICE candidate)
    if (action === "offer" || action === "answer" || action === "ice") {
      if (action === "offer" || action === "answer") {
        if (
          !sdp ||
          typeof sdp !== "object" ||
          (sdp.type !== "offer" && sdp.type !== "answer") ||
          typeof sdp.sdp !== "string" ||
          sdp.sdp.length > 9000
        ) {
          throw new MsgError("Payload SDP tidak valid.", 400);
        }
      } else {
        if (!Array.isArray(candidates) || candidates.length === 0) {
          return NextResponse.json({ success: true, signalId });
        }
      }

      const cleanCandidates =
        action === "ice" && Array.isArray(candidates) ? candidates.slice(0, 50) : undefined;

      const signalPayload: CallSignalPayload = {
        v: 2,
        signalId,
        action,
        callId,
        conversationId: convIdStr || undefined,
        targetUserId: peerId,
        actorId: userId,
        ...(sdp ? { sdp: { type: sdp.type, sdp: sdp.sdp } } : {}),
        ...(cleanCandidates ? { candidates: cleanCandidates } : {}),
        createdAt,
      };

      await Promise.allSettled([
        writePostgresCallSignal(db, userId, peerId, conversationId, signalPayload),
        broadcastServerSignal(peerId, `call_${action}`, signalPayload as unknown as Record<string, unknown>),
      ]);

      return NextResponse.json({ success: true, signalId });
    }

    // 3. Invite atau Accept: verifikasi pertemanan & blokir terlebih dahulu
    const [blocked, friends, iceInfo] = await Promise.all([
      isBlockedEitherWay(db, userId, peerId),
      areFriends(db, userId, peerId),
      getIceServers(),
    ]);

    if (blocked) {
      throw new MsgError("Panggilan tidak dapat dilakukan karena pengguna diblokir.", 403);
    }

    if (!friends) {
      throw new MsgError("Panggilan hanya dapat dilakukan kepada teman.", 403);
    }

    const normalizedType: "audio" | "video" = callType === "video" ? "video" : "audio";

    if (action === "accept") {
      const acceptPayload: CallSignalPayload = {
        v: 2,
        signalId,
        action: "accept",
        callId,
        callType: normalizedType,
        conversationId: convIdStr || undefined,
        callerId: peerId,
        calleeId: userId,
        targetUserId: peerId,
        actorId: userId,
        createdAt,
      };

      await Promise.allSettled([
        writePostgresCallSignal(db, userId, peerId, conversationId, acceptPayload),
        broadcastServerSignal(peerId, "call_accept", acceptPayload as unknown as Record<string, unknown>),
      ]);

      return NextResponse.json({
        success: true,
        signalId,
        iceServers: iceInfo.iceServers,
        callType: normalizedType,
      });
    }

    // Invite baru
    const userMap = await getPublicUsers([userId]);
    const selfUser = userMap.get(userId);
    const selfName = selfUser?.name || "Pengguna One Mind";
    const selfAvatar =
      sanitizeSignalAvatarUrl(callerUser?.avatarUrl) || sanitizeSignalAvatarUrl(selfUser?.avatarUrl);

    const callerInfo: CallerPublicInfo = {
      id: userId,
      name: selfName,
      username: selfUser?.username || null,
      avatarUrl: selfAvatar,
    };

    const invitePayload: CallSignalPayload = {
      v: 2,
      signalId,
      action: "invite",
      callId,
      callType: normalizedType,
      conversationId: convIdStr || undefined,
      callerId: userId,
      calleeId: peerId,
      targetUserId: peerId,
      actorId: userId,
      callerUser: callerInfo,
      createdAt,
    };

    await Promise.allSettled([
      writePostgresCallSignal(db, userId, peerId, conversationId, invitePayload),
      broadcastServerSignal(peerId, "call_invite", invitePayload as unknown as Record<string, unknown>),
    ]);

    return NextResponse.json({
      success: true,
      signalId,
      iceServers: iceInfo.iceServers,
      callType: normalizedType,
    });
  } catch (err) {
    return errorResponse(err);
  }
}

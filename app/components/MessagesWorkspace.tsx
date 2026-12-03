"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, memo } from "react";
import { useSession, useUser } from "@clerk/nextjs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Ban,
  Check,
  Clock,
  Copy,
  Inbox,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  Trash2,
  User,
  UserMinus,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";

import WebRTCCallModal, { type CallStatus, type WebRTCSignalItem } from "./WebRTCCallModal";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BrainLogo } from "@/components/ui/brain-logo";

function UsickStarIcon({ className = "w-3 h-3" }: { className?: string }) {
  return <BrainLogo className={className} />;
}

function toSafeSignalAvatarUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 512 || /^data:/i.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) return trimmed;
  return null;
}

function cleanMarkdownSnippet(text: string): string {
  if (!text) return "";
  return text
    .replace(/```[\s\S]*?```/g, "[Kode]")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[*#_~]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const MessageBubbleMarkdown = memo(function MessageBubbleMarkdown({
  content,
  fromMe,
  isDark,
}: {
  content: string;
  fromMe: boolean;
  isDark: boolean;
}) {
  const codeBg = isDark
    ? "bg-white/10 text-zinc-200 border-white/15"
    : "bg-black/5 text-zinc-900 border-black/10";

  return (
    <div className="text-[13.5px] leading-relaxed break-words select-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="mb-1.5 last:mb-0 leading-relaxed whitespace-pre-wrap">{children}</p>,
          strong: ({ children }) => <strong className="font-bold">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          del: ({ children }) => <del className="line-through opacity-80">{children}</del>,
          ul: ({ children }) => <ul className="list-disc list-inside mb-1.5 last:mb-0 space-y-0.5">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal list-inside mb-1.5 last:mb-0 space-y-0.5">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          h1: ({ children }) => <h1 className="text-base font-bold mb-1 mt-2 first:mt-0">{children}</h1>,
          h2: ({ children }) => <h2 className="text-sm font-bold mb-1 mt-1.5 first:mt-0">{children}</h2>,
          h3: ({ children }) => <h3 className="text-xs font-bold mb-0.5 mt-1 first:mt-0">{children}</h3>,
          code: ({ className, children, ...props }) => {
            const isInline = !className && typeof children === "string" && !children.includes("\n");
            if (isInline) {
              return (
                <code className={`rounded px-1.5 py-0.5 font-mono text-[0.88em] border ${codeBg}`} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <pre className={`rounded-xl p-2.5 my-2 overflow-x-auto text-xs font-mono border ${codeBg}`}>
                <code>{children}</code>
              </pre>
            );
          },
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-current pl-2.5 my-1 opacity-80 italic">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:opacity-80"
              onClick={(e) => e.stopPropagation()}
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

/* ─── Types ───────────────────────────────────────────────────────────────── */
type PublicUser = { id: string; username: string | null; name: string; avatarUrl: string | null };
type Conversation = {
  id: string;
  peer: PublicUser;
  lastMessage: string | null;
  lastMessageFromMe: boolean;
  lastMessageAt: string | null;
  unread: number;
};
type FriendItem = { friendshipId: string; user: PublicUser; since: string };
type FriendsData = { friends: FriendItem[]; incoming: FriendItem[]; outgoing: FriendItem[]; blocked: PublicUser[] };
type ChatMessage = {
  id: string;
  body: string;
  createdAt: string;
  fromMe: boolean;
  messageType?: "text" | "shared_ai";
  isDeleted?: boolean;
  replyTo?: {
    id: string;
    body: string;
    fromMe?: boolean;
    isDeleted?: boolean;
  } | null;
  pending?: boolean;
};
type Relation = "none" | "friends" | "outgoing" | "incoming" | "blocked";
type SearchResult = { user: PublicUser; relation: Relation; friendshipId: string | null };
type Tab = "chats" | "friends" | "requests" | "add";

interface MessagesWorkspaceProps {
  isDark: boolean;
  userId?: string | null;
  userAvatarUrl?: string | null;
  isVisible?: boolean;
  resetNonce?: number;
  onTogglePanel?: () => void;
  onRequireAuth?: () => void;
  onUnreadCountChange?: (count: number) => void;
  onNavigateToMessages?: () => void;
}

const EMPTY_FRIENDS: FriendsData = { friends: [], incoming: [], outgoing: [], blocked: [] };
const MAX_LEN = 10000;

/* ─── Helpers ─────────────────────────────────────────────────────────────── */
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Terjadi kesalahan.");
  return data as T;
}

function formatListTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);

  const isSameDay = d.toDateString() === now.toDateString();
  if (isSameDay) {
    if (diffMin < 1) return "Baru saja";
    if (diffMin < 60) return `${diffMin} mnt lalu`;
    return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return "Kemarin";
  }

  const diffDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  if (diffDays < 7) {
    const dayName = d.toLocaleDateString("id-ID", { weekday: "long" });
    return dayName.charAt(0).toUpperCase() + dayName.slice(1);
  }

  if (d.getFullYear() === now.getFullYear()) {
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
  }

  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function formatBubbleTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Hari ini";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Kemarin";
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/* ─── Avatar ──────────────────────────────────────────────────────────────── */
function Avatar({ user, isDark, size = 40 }: { user: PublicUser; isDark: boolean; size?: number }) {
  const initials = (user.name || user.username || "?")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  if (user.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt=""
        width={size}
        height={size}
        className="rounded-full object-cover shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className={`rounded-full shrink-0 flex items-center justify-center font-semibold text-xs ${
        isDark ? "bg-zinc-800 text-zinc-200" : "bg-zinc-200 text-zinc-700"
      }`}
      style={{ width: size, height: size }}
    >
      {initials}
    </div>
  );
}

/* ─── Chat Input Bar (Isolated local state to prevent parent re-renders while typing) ─── */
const ChatInputBar = memo(function ChatInputBar({
  isActive,
  divider,
  inputCls,
  primaryBtn,
  muted,
  isDark,
  isKeyboardOpen,
  replyingTo,
  peerName,
  onCancelReply,
  onSendMessage,
  onFocusInput,
}: {
  isActive: boolean;
  divider: string;
  inputCls: string;
  primaryBtn: string;
  muted: string;
  isDark: boolean;
  isKeyboardOpen?: boolean;
  replyingTo?: ChatMessage | null;
  peerName?: string;
  onCancelReply?: () => void;
  onSendMessage: (text: string, replyToId?: string | null) => Promise<boolean>;
  onFocusInput?: () => void;
}) {
  const [localInput, setLocalInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = localInput.trim();
    if (!text) return;
    const targetReplyId = replyingTo?.id ?? null;
    // Bersihkan input teks seketika & turunkan keyboard virtual mobile (blur)
    setLocalInput("");
    textareaRef.current?.blur();
    onCancelReply?.();
    void onSendMessage(text, targetReplyId).then((ok) => {
      if (!ok) {
        // Kembalikan teks jika gagal terkirim
        setLocalInput(text);
      }
    });
  };

  if (!isActive) {
    return (
      <div className={`border-t px-3 sm:px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${divider}`}>
        <p className={`text-center text-xs py-2 ${muted}`}>Anda tidak lagi berteman dengan pengguna ini.</p>
      </div>
    );
  }

  return (
    <div
      className={`border-t px-3 sm:px-4 ${
        isKeyboardOpen
          ? "pt-1.5 pb-1.5"
          : "pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      } ${divider} bg-transparent`}
    >
      {replyingTo && (
        <div
          className={`mb-2 flex items-center justify-between rounded-xl px-3 py-1.5 text-xs backdrop-blur-md border ${
            isDark ? "bg-zinc-800/80 border-white/10 text-zinc-200" : "bg-zinc-100 border-black/10 text-zinc-800"
          }`}
        >
          <div className="min-w-0 flex-1 border-l-2 border-current pl-2">
            <p className="font-semibold text-[11px] truncate">
              {replyingTo.fromMe ? "Membalas pesan Anda" : `Membalas pesan ${peerName || "teman"}`}
            </p>
            <p className={`truncate text-[11px] ${muted}`}>
              {replyingTo.isDeleted
                ? "Pesan ini telah dihapus"
                : replyingTo.messageType === "shared_ai"
                  ? `[AI] ${cleanMarkdownSnippet(replyingTo.body).slice(0, 80)}`
                  : cleanMarkdownSnippet(replyingTo.body).slice(0, 80)}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="ml-2 p-1 rounded-full hover:bg-white/10 cursor-pointer opacity-70 hover:opacity-100"
            aria-label="Batalkan balasan"
          >
            <X size={14} />
          </button>
        </div>
      )}
      <form onSubmit={handleSend} className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={localInput}
          onFocus={onFocusInput}
          onChange={(e) => setLocalInput(e.target.value.slice(0, MAX_LEN))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleSend();
            }
          }}
          rows={1}
          placeholder="Tulis pesan..."
          className={`flex-1 resize-none rounded-2xl px-4 py-2.5 text-base sm:text-sm outline-none transition max-h-32 ${inputCls}`}
          style={{ fieldSizing: "content" } as React.CSSProperties}
        />
        <button
          type="submit"
          disabled={!localInput.trim()}
          className={`h-10 w-10 shrink-0 rounded-full flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${primaryBtn}`}
          aria-label="Kirim"
        >
          <Send size={16} />
        </button>
      </form>
    </div>
  );
});

/* ─── Instant In-Memory Cache ─────────────────────────────────────────────── */
const memoryConversationsCache: Record<string, Conversation[]> = {};
const memoryFriendsCache: Record<string, FriendsData> = {};
const memoryMessagesCache: Record<string, ChatMessage[]> = {};
const memoryMessagesMetaCache: Record<string, { hasMore: boolean; peerLastReadAt: string | null }> = {};

function messagesDiffer(a: ChatMessage[], b: ChatMessage[]): boolean {
  if (a.length !== b.length) return true;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.isDeleted !== y.isDeleted ||
      x.body !== y.body ||
      Boolean(x.replyTo?.isDeleted) !== Boolean(y.replyTo?.isDeleted)
    ) {
      return true;
    }
  }
  return false;
}

function persistMessagesCache(
  convId: string,
  msgs: ChatMessage[],
  meta?: { hasMore?: boolean; peerLastReadAt?: string | null }
) {
  const confirmed = msgs.filter((m) => !m.pending);
  memoryMessagesCache[convId] = confirmed;
  if (meta) {
    const prevMeta = memoryMessagesMetaCache[convId] || { hasMore: false, peerLastReadAt: null };
    memoryMessagesMetaCache[convId] = {
      hasMore: meta.hasMore ?? prevMeta.hasMore,
      peerLastReadAt: meta.peerLastReadAt !== undefined ? meta.peerLastReadAt : prevMeta.peerLastReadAt,
    };
  }
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(`msg_cache_${convId}`, JSON.stringify(confirmed.slice(-60)));
    } catch {}
  }
}

/* ─── Web Audio Warm Up ──────────────────────────────────────────────────── */
let sharedAudioContext: AudioContext | null = null;

function warmUpAudio() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      if (!sharedAudioContext || sharedAudioContext.state === "closed") {
        sharedAudioContext = new AudioCtx();
      }
      if (sharedAudioContext.state === "suspended") {
        sharedAudioContext.resume().catch(() => {});
      }
    }
  } catch {}
}

interface NavPillStyle {
  left: number;
  width: number;
  height: number;
  opacity: number;
}
let globalMessagesNavPill: NavPillStyle | null = null;

/* ─── Component ───────────────────────────────────────────────────────────── */
export default function MessagesWorkspace({
  isDark,
  userId,
  userAvatarUrl,
  isVisible,
  resetNonce,
  onTogglePanel,
  onRequireAuth,
  onUnreadCountChange,
  onNavigateToMessages,
}: MessagesWorkspaceProps) {
  const { session } = useSession();

  const [tab, setTab] = useState<Tab>("chats");
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    if (userId && memoryConversationsCache[userId]) {
      return memoryConversationsCache[userId];
    }
    if (typeof window !== "undefined" && userId) {
      try {
        const raw = localStorage.getItem(`msg_convs_${userId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          memoryConversationsCache[userId] = parsed;
          return parsed;
        }
      } catch {}
    }
    return [];
  });
  const [friendsData, setFriendsData] = useState<FriendsData>(() => {
    if (userId && memoryFriendsCache[userId]) {
      return memoryFriendsCache[userId];
    }
    if (typeof window !== "undefined" && userId) {
      try {
        const raw = localStorage.getItem(`msg_friends_${userId}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          memoryFriendsCache[userId] = parsed;
          return parsed;
        }
      } catch {}
    }
    return EMPTY_FRIENDS;
  });
  const [listLoading, setListLoading] = useState<boolean>(() => {
    if (userId && (memoryConversationsCache[userId] || (typeof window !== "undefined" && localStorage.getItem(`msg_convs_${userId}`)))) {
      return false;
    }
    return true;
  });

  // Hydrate cache seketika saat userId masuk/berubah agar daftar percakapan & isi chat siap tanpa jeda skeleton
  useEffect(() => {
    if (!userId) return;
    let cachedConvs = memoryConversationsCache[userId];
    if (!cachedConvs && typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(`msg_convs_${userId}`);
        if (raw) {
          cachedConvs = JSON.parse(raw);
          if (cachedConvs) memoryConversationsCache[userId] = cachedConvs;
        }
      } catch {}
    }
    if (cachedConvs && cachedConvs.length > 0) {
      setConversations((prev) => (prev.length === 0 ? cachedConvs! : prev));
      setListLoading(false);
      if (typeof window !== "undefined") {
        for (const c of cachedConvs.slice(0, 15)) {
          if (!(c.id in memoryMessagesCache)) {
            try {
              const rawMsg = localStorage.getItem(`msg_cache_${c.id}`);
              if (rawMsg) {
                memoryMessagesCache[c.id] = JSON.parse(rawMsg);
              }
            } catch {}
          }
        }
      }
    }

    let cachedFriends = memoryFriendsCache[userId];
    if (!cachedFriends && typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(`msg_friends_${userId}`);
        if (raw) {
          cachedFriends = JSON.parse(raw);
          if (cachedFriends) memoryFriendsCache[userId] = cachedFriends;
        }
      } catch {}
    }
    if (cachedFriends) {
      setFriendsData((prev) => (prev === EMPTY_FRIENDS ? cachedFriends! : prev));
    }
  }, [userId]);

  const [active, setActive] = useState<{ id: string; peer: PublicUser } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [peerLastReadAt, setPeerLastReadAt] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [deleteConfirmMsg, setDeleteConfirmMsg] = useState<ChatMessage | null>(null);
  const [actionMenuMsg, setActionMenuMsg] = useState<ChatMessage | null>(null);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SearchResult | null | undefined>(undefined);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!userId) return;
    const presenceChannel = supabase.channel("online_presence", {
      config: { presence: { key: userId } },
    });

    presenceChannel
      .on("presence", { event: "sync" }, () => {
        const state = presenceChannel.presenceState();
        const set = new Set<string>();
        Object.keys(state).forEach((id) => set.add(id));
        setOnlineUserIds(set);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          try {
            await presenceChannel.track({ online_at: new Date().toISOString() });
          } catch {}
        }
      });

    return () => {
      void supabase.removeChannel(presenceChannel);
    };
  }, [userId]);

  const isPeerOnline = useCallback(
    (peerId: string, lastMessageAt: string | null) => {
      if (onlineUserIds.has(peerId)) return true;
      if (!lastMessageAt) return false;
      const diffMs = Date.now() - new Date(lastMessageAt).getTime();
      return diffMs < 15 * 60 * 1000;
    },
    [onlineUserIds]
  );

  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase().trim();
    return conversations.filter(
      (c) =>
        c.peer.name.toLowerCase().includes(q) ||
        (c.peer.username && c.peer.username.toLowerCase().includes(q)) ||
        (c.lastMessage && c.lastMessage.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  const filteredFriends = useMemo(() => {
    if (!searchQuery.trim()) return friendsData.friends;
    const q = searchQuery.toLowerCase().trim();
    return friendsData.friends.filter(
      (f) =>
        f.user.name.toLowerCase().includes(q) ||
        (f.user.username && f.user.username.toLowerCase().includes(q))
    );
  }, [friendsData.friends, searchQuery]);

  // Faith-style sliding morph pill for bottom navigation
  const navContainerRef = useRef<HTMLDivElement>(null);
  const navTabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [navPillStyle, setNavPillStyle] = useState<NavPillStyle>(() => {
    if (globalMessagesNavPill) return globalMessagesNavPill;
    return { left: 0, width: 0, height: 0, opacity: 0 };
  });
  const [hasRenderedPill, setHasRenderedPill] = useState(() => globalMessagesNavPill !== null);

  const activeNavIdx = useMemo(() => {
    if (tab === "friends" || tab === "requests") return 1;
    if (tab === "add") return 2;
    return 0;
  }, [tab]);

  const updateNavPill = useCallback(() => {
    const activeIndex = activeNavIdx >= 0 ? activeNavIdx : 0;
    const tabEl = navTabRefs.current[activeIndex];
    const containerEl = navContainerRef.current;
    if (tabEl && containerEl) {
      const tabRect = tabEl.getBoundingClientRect();
      const containerRect = containerEl.getBoundingClientRect();

      if (tabRect.width > 0 && containerRect.width > 0) {
        const nextStyle: NavPillStyle = {
          left: tabRect.left - containerRect.left,
          width: tabRect.width,
          height: tabRect.height,
          opacity: 1,
        };
        globalMessagesNavPill = nextStyle;
        setNavPillStyle(nextStyle);
        setHasRenderedPill(true);
      }
    }
  }, [activeNavIdx]);

  useLayoutEffect(() => {
    updateNavPill();
  }, [updateNavPill]);

  // When workspace becomes visible, ensure pill is measured immediately without layout glitch
  useEffect(() => {
    if (!isVisible) return;
    updateNavPill();
    const raf = requestAnimationFrame(() => {
      updateNavPill();
    });
    const t1 = setTimeout(updateNavPill, 30);
    const t2 = setTimeout(updateNavPill, 100);
    const t3 = setTimeout(updateNavPill, 250);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [isVisible, updateNavPill]);

  // Container resize observer & window resize
  useEffect(() => {
    const el = navContainerRef.current;
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        updateNavPill();
      });
      ro.observe(el);
    }
    window.addEventListener("resize", updateNavPill);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener("resize", updateNavPill);
    };
  }, [updateNavPill]);

  const [toast, setToast] = useState<{ text: string; kind: "error" | "info" } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const { user: clerkUser } = useUser();

  interface ActiveCallState {
    callId: string;
    callType: "audio" | "video";
    mode: "outgoing" | "incoming" | "connected";
    isCaller: boolean;
    peerUser: PublicUser;
    conversationId: string;
    status: CallStatus;
    statusMessage?: string | null;
    iceServers: RTCIceServer[];
    webrtcSignals: WebRTCSignalItem[];
  }

  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  activeCallRef.current = activeCall;
  const callTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const seenCallIdsRef = useRef<Set<string>>(new Set());
  const seenWebRtcSignalIdsRef = useRef<Set<string>>(new Set());
  const incomingReceivedAtRef = useRef<number>(0);
  const [channelRetryNonce, setChannelRetryNonce] = useState(0);

  const activeRef = useRef<typeof active>(null);
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const friendsDataRef = useRef(friendsData);
  friendsDataRef.current = friendsData;
  const isVisibleRef = useRef(Boolean(isVisible));
  isVisibleRef.current = Boolean(isVisible);
  const onNavigateToMessagesRef = useRef(onNavigateToMessages);
  onNavigateToMessagesRef.current = onNavigateToMessages;
  const prefetchedStampRef = useRef<Record<string, string>>({});
  const inFlightPrefetchRef = useRef<Map<string, Promise<void>>>(new Map());
  const messagesRef = useRef<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const chatPaneRef = useRef<HTMLElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    activeRef.current = active;
    if (typeof window !== "undefined" && window.visualViewport) {
      const vv = window.visualViewport;
      const isMobile = window.innerWidth < 768;
      if (chatPaneRef.current) {
        if (active && isMobile) {
          chatPaneRef.current.style.height = `${vv.height}px`;
          chatPaneRef.current.style.top = `${vv.offsetTop}px`;
          requestAnimationFrame(() => {
            if (scrollRef.current) {
              scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
            }
          });
        } else {
          chatPaneRef.current.style.height = "";
          chatPaneRef.current.style.top = "";
        }
      }
    }
  }, [active]);
  useEffect(() => {
    messagesRef.current = messages;
    if (active?.id && messages.length > 0) {
      persistMessagesCache(active.id, messages, { hasMore, peerLastReadAt });
    }
  }, [messages, active?.id, hasMore, peerLastReadAt]);

  // Minta izin Web Notification secara graceful saat MessagesWorkspace aktif/mount
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  // Flash document.title ketika ada panggilan masuk agar pengguna sadar meskipun di tab lain
  useEffect(() => {
    if (!activeCall || activeCall.mode !== "incoming" || activeCall.status !== "memanggil") {
      return;
    }
    const originalTitle = typeof document !== "undefined" ? document.title : "One Mind";
    const callerName = activeCall.peerUser?.name || "Teman";
    const callIcon = activeCall.callType === "video" ? "📹" : "📞";
    let toggle = false;

    const interval = setInterval(() => {
      if (typeof document !== "undefined") {
        document.title = toggle
          ? `${callIcon} Panggilan Masuk dari ${callerName}!`
          : `One Mind Panggilan Masuk`;
        toggle = !toggle;
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      if (typeof document !== "undefined") {
        document.title = originalTitle;
      }
    };
  }, [activeCall]);

  const showToast = useCallback((text: string, kind: "error" | "info" = "error") => {
    setToast({ text, kind });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  /* ─── Background Pre-fetch Messages (Selalu aktif & paralel sejak awal masuk web) ─── */
  const prefetchConversation = useCallback(async (convId: string, stamp?: string) => {
    if (!convId) return;
    if (stamp && prefetchedStampRef.current[convId] === stamp && convId in memoryMessagesCache) {
      return;
    }

    const existingReq = inFlightPrefetchRef.current.get(convId);
    if (existingReq) {
      return existingReq;
    }

    if (!(convId in memoryMessagesCache) && typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(`msg_cache_${convId}`);
        if (raw) {
          memoryMessagesCache[convId] = JSON.parse(raw);
        }
      } catch {}
    }

    const req = (async () => {
      try {
        const res = await api<{ messages: ChatMessage[]; hasMore: boolean; peerLastReadAt: string | null }>(
          `/api/messages/messages?conversationId=${convId}`
        );
        if (res.messages) {
          persistMessagesCache(convId, res.messages, {
            hasMore: res.hasMore,
            peerLastReadAt: res.peerLastReadAt,
          });
          const latestStamp =
            stamp || res.messages[res.messages.length - 1]?.createdAt || "__empty__";
          prefetchedStampRef.current[convId] = latestStamp;

          if (activeRef.current?.id === convId) {
            setHasMore(res.hasMore);
            setPeerLastReadAt(res.peerLastReadAt);
            setMessages((prev) => {
              const pending = prev.filter((m) => m.pending);
              const prevConfirmed = prev.filter((m) => !m.pending);
              if (!messagesDiffer(prevConfirmed, res.messages)) {
                return prev;
              }
              const confirmedIds = new Set(res.messages.map((m) => m.id));
              const remainingPending = pending.filter(
                (p) => !res.messages.some((rm) => rm.fromMe && rm.body === p.body) && !confirmedIds.has(p.id)
              );
              return [...res.messages, ...remainingPending];
            });
          }
        }
      } catch {
        /* diam */
      } finally {
        inFlightPrefetchRef.current.delete(convId);
      }
    })();

    inFlightPrefetchRef.current.set(convId, req);
    return req;
  }, []);

  const prefetchMessages = useCallback(
    async (convList: Conversation[]) => {
      if (!convList || convList.length === 0) return;
      const targets = convList.slice(0, 8);
      await Promise.allSettled(
        targets.map((c) => prefetchConversation(c.id, c.lastMessageAt ?? "__empty__"))
      );
    },
    [prefetchConversation]
  );

  /* ─── Loaders ─────────────────────────────────────────────────────────── */
  const loadConversations = useCallback(async () => {
    try {
      const data = await api<{ conversations: Conversation[] }>("/api/messages/conversations");
      setConversations(data.conversations);
      if (userId) {
        memoryConversationsCache[userId] = data.conversations;
        try {
          localStorage.setItem(`msg_convs_${userId}`, JSON.stringify(data.conversations));
        } catch {}
      }
      void prefetchMessages(data.conversations);
    } catch {
      /* diam: polling berikutnya akan mencoba lagi */
    } finally {
      setListLoading(false);
    }
  }, [userId, prefetchMessages]);

  const loadFriends = useCallback(async () => {
    try {
      const data = await api<FriendsData>("/api/messages/friends");
      setFriendsData(data);
      if (userId) {
        memoryFriendsCache[userId] = data;
        try {
          localStorage.setItem(`msg_friends_${userId}`, JSON.stringify(data));
        } catch {}
      }
    } catch {
      /* diam */
    }
  }, [userId]);

  // Otomatis kembali ke tampilan awal (daftar percakapan) saat beralih ke/dari tab Messages atau saat menu Messages di sidebar diklik
  useEffect(() => {
    setActive(null);
    if (isVisible) {
      setTab("chats");
      if (userId) {
        void loadConversations();
        void loadFriends();
      }
    }
    if (chatPaneRef.current) {
      chatPaneRef.current.style.height = "";
      chatPaneRef.current.style.top = "";
    }
  }, [isVisible, resetNonce, userId, loadConversations, loadFriends]);

  const markRead = useCallback(async (conversationId: string) => {
    try {
      await api("/api/messages/read", { method: "POST", body: JSON.stringify({ conversationId }) });
      setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, unread: 0 } : c)));
      try {
        const convChannel = supabase.channel(`conv_${conversationId}`);
        void convChannel.send({
          type: "broadcast",
          event: "read_receipt",
          payload: {},
        });
      } catch {}
    } catch {
      /* diam */
    }
  }, []);

  const pollNewMessages = useCallback(async () => {
    const current = activeRef.current;
    if (!current || !isVisibleRef.current) return;
    const confirmed = messagesRef.current.filter((m) => !m.pending);
    const last = confirmed[confirmed.length - 1];
    const qs = new URLSearchParams({ conversationId: current.id });
    if (last) qs.set("after", last.createdAt);
    try {
      const data = await api<{ messages: ChatMessage[]; peerLastReadAt: string | null }>(`/api/messages/messages?${qs}`);
      if (activeRef.current?.id !== current.id) return;
      setPeerLastReadAt(data.peerLastReadAt);
      if (data.messages.length > 0) {
        setMessages((prev) => {
          const ids = new Set(prev.map((m) => m.id));
          const fresh = data.messages.filter((m) => !ids.has(m.id));
          return fresh.length ? [...prev, ...fresh] : prev;
        });
        if (data.messages.some((m) => !m.fromMe) && isVisibleRef.current && document.visibilityState === "visible") {
          void markRead(current.id);
        }
      }
    } catch {
      /* diam */
    }
  }, [markRead]);

  /* ─── Call Signaling Helpers ────────────────────────────────────────────── */
  const clearCallTimeout = useCallback(() => {
    if (callTimeoutRef.current) {
      clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }
  }, []);

  const sendSignal = useCallback(
    (targetUserId: string, event: string, payload: unknown) => {
      try {
        const ch = supabase.channel(`inbox_${targetUserId}`);
        const sendPromise =
          typeof (ch as unknown as { httpSend?: (ev: string, p: unknown) => Promise<unknown> }).httpSend === "function"
            ? (ch as unknown as { httpSend: (ev: string, p: unknown) => Promise<unknown> }).httpSend(event, payload)
            : ch.send({ type: "broadcast", event, payload });
        void Promise.resolve(sendPromise)
          .catch((err) => {
            console.error("Failed to send call signal", err);
          })
          .finally(() => {
            if (targetUserId !== userId) {
              void supabase.removeChannel(ch);
            }
          });
      } catch (err) {
        console.error("Failed to send call signal", err);
      }
    },
    [userId]
  );

  const notifyServerCallSignal = useCallback(
    (action: "cancel" | "reject" | "end" | "busy", peerId: string, callId: string) => {
      if (!peerId || !callId) return;
      void api("/api/messages/calls", {
        method: "POST",
        body: JSON.stringify({
          action,
          peerId,
          callId,
          conversationId: activeCallRef.current?.conversationId || undefined,
        }),
      }).catch(() => {});
    },
    []
  );

  const handleIncomingInvite = useCallback(
    (payload: any) => {
      if (!payload || !payload.callId || !payload.callerUser?.id) return;
      if (activeCallRef.current?.callId === payload.callId) return;
      if (seenCallIdsRef.current.has(payload.callId)) return;

      if (activeCallRef.current) {
        sendSignal(payload.callerUser.id, "call_busy", { callId: payload.callId });
        notifyServerCallSignal("busy", payload.callerUser.id, payload.callId);
        return;
      }

      seenCallIdsRef.current.add(payload.callId);
      if (seenCallIdsRef.current.size > 50) {
        const first = seenCallIdsRef.current.values().next().value;
        if (first) seenCallIdsRef.current.delete(first);
      }
      incomingReceivedAtRef.current = Date.now();

      clearCallTimeout();
      const callerId = payload.callerUser.id as string;
      const localPeer =
        conversationsRef.current.find((c) => c.peer.id === callerId)?.peer ||
        friendsDataRef.current.friends.find((f) => f.user.id === callerId)?.user;
      const resolvedAvatar =
        localPeer?.avatarUrl ||
        payload.callerUser.avatarUrl ||
        payload.callerUser.avatar_url ||
        null;

      setActiveCall({
        callId: payload.callId,
        callType: payload.callType === "video" ? "video" : "audio",
        mode: "incoming",
        isCaller: false,
        peerUser: {
          id: callerId,
          name: payload.callerUser.name || localPeer?.name || "Teman",
          username: payload.callerUser.username || localPeer?.username || null,
          avatarUrl: resolvedAvatar,
        },
        conversationId: payload.conversationId || "",
        status: "memanggil",
        statusMessage: "Panggilan masuk...",
        iceServers: Array.isArray(payload.iceServers) ? payload.iceServers : [],
        webrtcSignals: [],
      });

      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
        try {
          const isVid = payload.callType === "video";
          const notifTitle = isVid ? "📹 Panggilan Video Masuk" : "📞 Panggilan Suara Masuk";
          const callerName = payload.callerUser?.name || localPeer?.name || "Teman";
          const notifBody = `${callerName} memanggil Anda di Usick One...`;
          const notifIcon =
            toSafeSignalAvatarUrl(resolvedAvatar) ||
            toSafeSignalAvatarUrl(payload.callerUser?.avatarUrl || payload.callerUser?.avatar_url) ||
            "/apple-icon.png?v=6";
          const notif = new Notification(notifTitle, {
            body: notifBody,
            icon: notifIcon,
            tag: `call_${payload.callId}`,
            requireInteraction: true,
          });
          notif.onclick = () => {
            window.focus();
            onNavigateToMessagesRef.current?.();
            notif.close();
          };
        } catch (notifErr) {
          console.warn("[call notification] error:", notifErr);
        }
      }

      callTimeoutRef.current = setTimeout(() => {
        if (activeCallRef.current?.callId === payload.callId && activeCallRef.current?.status === "memanggil") {
          setActiveCall((prev) =>
            prev && prev.callId === payload.callId
              ? { ...prev, status: "tidak_terjawab", statusMessage: "Panggilan tidak terjawab" }
              : prev
          );
          setTimeout(() => {
            setActiveCall((prev) => (prev?.callId === payload.callId ? null : prev));
          }, 3000);
        }
      }, 35000);
    },
    [clearCallTimeout, sendSignal, notifyServerCallSignal]
  );

  const handleIncomingInviteRef = useRef(handleIncomingInvite);
  handleIncomingInviteRef.current = handleIncomingInvite;

  const handleCallSignalEvent = useCallback(
    (action: string, payload: any) => {
      if (!payload || !payload.callId) return;
      if (action === "invite") {
        handleIncomingInviteRef.current(payload);
        return;
      }

      if (activeCallRef.current?.callId !== payload.callId) return;

      if (action === "offer" || action === "answer" || action === "ice") {
        const sigId =
          typeof payload.signalId === "string" && payload.signalId
            ? payload.signalId
            : `${action}_${payload.callId}_${payload.createdAt || Date.now()}`;
        if (seenWebRtcSignalIdsRef.current.has(sigId)) return;
        seenWebRtcSignalIdsRef.current.add(sigId);
        if (seenWebRtcSignalIdsRef.current.size > 300) {
          const first = seenWebRtcSignalIdsRef.current.values().next().value;
          if (first) seenWebRtcSignalIdsRef.current.delete(first);
        }

        const item: WebRTCSignalItem = {
          signalId: sigId,
          action,
          callId: payload.callId,
          sdp: payload.sdp,
          candidates: payload.candidates,
          createdAt: payload.createdAt,
        };

        setActiveCall((prev) => {
          if (!prev || prev.callId !== payload.callId) return prev;
          if (prev.webrtcSignals.some((s) => s.signalId === sigId)) return prev;
          return {
            ...prev,
            webrtcSignals: [...prev.webrtcSignals, item],
          };
        });
        return;
      }

      if (action === "accept") {
        clearCallTimeout();
        setActiveCall((prev) => {
          if (!prev || prev.callId !== payload.callId) return prev;
          const nextIce =
            Array.isArray(payload.iceServers) && payload.iceServers.length > 0
              ? payload.iceServers
              : prev.iceServers;
          if (prev.status === "tersambung") {
            return { ...prev, mode: "connected", statusMessage: null, iceServers: nextIce };
          }
          return {
            ...prev,
            status: "menghubungkan",
            mode: "connected",
            statusMessage: "Menghubungkan...",
            iceServers: nextIce,
          };
        });
      } else if (action === "reject") {
        clearCallTimeout();
        setActiveCall((prev) =>
          prev && prev.callId === payload.callId
            ? { ...prev, status: "ditolak", statusMessage: "Panggilan ditolak" }
            : prev
        );
        setTimeout(() => {
          setActiveCall((prev) => (prev?.callId === payload.callId ? null : prev));
        }, 2500);
      } else if (action === "cancel") {
        clearCallTimeout();
        setActiveCall((prev) =>
          prev && prev.callId === payload.callId
            ? { ...prev, status: "dibatalkan", statusMessage: "Panggilan dibatalkan oleh pemanggil" }
            : prev
        );
        setTimeout(() => {
          setActiveCall((prev) => (prev?.callId === payload.callId ? null : prev));
        }, 2500);
      } else if (action === "busy") {
        clearCallTimeout();
        setActiveCall((prev) =>
          prev && prev.callId === payload.callId
            ? { ...prev, status: "gagal", statusMessage: "Pengguna sedang dalam panggilan lain" }
            : prev
        );
        setTimeout(() => {
          setActiveCall((prev) => (prev?.callId === payload.callId ? null : prev));
        }, 3000);
      } else if (action === "end") {
        clearCallTimeout();
        setActiveCall((prev) =>
          prev && prev.callId === payload.callId
            ? { ...prev, status: "berakhir", statusMessage: "Panggilan diakhiri oleh lawan bicara" }
            : prev
        );
        setTimeout(() => {
          setActiveCall((prev) => (prev?.callId === payload.callId ? null : prev));
        }, 2000);
      }
    },
    [clearCallTimeout]
  );

  const handleCallSignalEventRef = useRef(handleCallSignalEvent);
  handleCallSignalEventRef.current = handleCallSignalEvent;

  /* ─── Realtime Inbox & Periodic Polling ────────────────────────────────── */
  useEffect(() => {
    if (!userId) return;
    let isDisposed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const kick = window.setTimeout(() => {
      void loadConversations();
      if (isVisibleRef.current) {
        void loadFriends();
      }
    }, 0);

    // 1. Supabase Broadcast inbox listener + Postgres Call Signal Dual-Write
    const inboxChannel = supabase
      .channel(`inbox_${userId}`)
      .on("broadcast", { event: "inbox_ping" }, ({ payload }: { payload?: { conversationId?: string; message?: ChatMessage } }) => {
        if (payload?.conversationId && payload?.message?.id) {
          const convId = payload.conversationId;
          const incomingMsg: ChatMessage = { ...payload.message, fromMe: false };
          const cached = memoryMessagesCache[convId] || [];
          if (!cached.some((m) => m.id === incomingMsg.id)) {
            persistMessagesCache(convId, [...cached, incomingMsg]);
          }
          prefetchedStampRef.current[convId] = incomingMsg.createdAt;

          const isCurrentlyReading =
            activeRef.current?.id === convId &&
            isVisibleRef.current &&
            document.visibilityState === "visible";

          if (activeRef.current?.id === convId) {
            setMessages((prev) =>
              prev.some((m) => m.id === incomingMsg.id) ? prev : [...prev, incomingMsg]
            );
          }

          setConversations((prev) => {
            const existing = prev.find((c) => c.id === convId);
            if (!existing) return prev;
            const updated: Conversation = {
              ...existing,
              lastMessage: (incomingMsg.body || "").slice(0, 140),
              lastMessageFromMe: false,
              lastMessageAt: incomingMsg.createdAt,
              unread: isCurrentlyReading ? 0 : (existing.unread || 0) + 1,
            };
            const nextList = [updated, ...prev.filter((c) => c.id !== convId)];
            if (userId) {
              memoryConversationsCache[userId] = nextList;
            }
            return nextList;
          });
        }

        void loadConversations();
        if (isVisibleRef.current) {
          void loadFriends();
        }
      })
      .on("broadcast", { event: "call_invite" }, ({ payload }: { payload: any }) => {
        handleCallSignalEventRef.current("invite", payload);
      })
      .on("broadcast", { event: "call_accept" }, ({ payload }: { payload: any }) => {
        handleCallSignalEventRef.current("accept", payload);
      })
      .on("broadcast", { event: "call_offer" }, ({ payload }: { payload: any }) => {
        handleCallSignalEventRef.current("offer", payload);
      })
      .on("broadcast", { event: "call_answer" }, ({ payload }: { payload: any }) => {
        handleCallSignalEventRef.current("answer", payload);
      })
      .on("broadcast", { event: "call_ice" }, ({ payload }: { payload: any }) => {
        handleCallSignalEventRef.current("ice", payload);
      })
      .on("broadcast", { event: "call_reject" }, ({ payload }: { payload: any }) => {
        handleCallSignalEventRef.current("reject", payload);
      })
      .on("broadcast", { event: "call_cancel" }, ({ payload }: { payload: any }) => {
        handleCallSignalEventRef.current("cancel", payload);
      })
      .on("broadcast", { event: "call_busy" }, ({ payload }: { payload: any }) => {
        handleCallSignalEventRef.current("busy", payload);
      })
      .on("broadcast", { event: "call_end" }, ({ payload }: { payload: any }) => {
        handleCallSignalEventRef.current("end", payload);
      })
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "msg_messages", filter: "message_type=eq.call_signal" },
        (payload) => {
          const row = payload.new as { sender_id?: string; body?: string } | null;
          if (!row?.body || row.sender_id === userId) return;
          try {
            const sig = JSON.parse(row.body) as {
              action?: string;
              callId?: string;
              targetUserId?: string;
              calleeId?: string;
              callerId?: string;
            };
            const isForMe =
              sig.targetUserId === userId ||
              sig.calleeId === userId ||
              sig.callerId === userId;
            if (!isForMe || !sig.action || !sig.callId) return;
            handleCallSignalEventRef.current(sig.action, sig);
          } catch {}
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "msg_conversations" },
        (payload) => {
          const row = payload.new as { id?: string; last_message_at?: string | null } | null;
          if (row?.id && row.last_message_at) {
            void prefetchConversation(row.id, row.last_message_at);
          }
          void loadConversations();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "msg_friendships" },
        () => {
          void loadFriends();
        }
      )
      .subscribe((status) => {
        if (isDisposed) return;
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          if (!retryTimer) {
            retryTimer = setTimeout(() => {
              retryTimer = null;
              if (!isDisposed) {
                setChannelRetryNonce((n) => n + 1);
              }
            }, 3000);
          }
        }
      });

    // 2. Fallback polling: 5s when Messages tab is visible; 30s lightweight unread sync when hidden
    let hiddenTick = 0;
    const listTimer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (isVisibleRef.current) {
        hiddenTick = 0;
        void loadConversations();
        void loadFriends();
      } else {
        hiddenTick += 1;
        if (hiddenTick >= 6) {
          hiddenTick = 0;
          void loadConversations();
        }
      }
    }, 5000);

    const onFocus = () => {
      void loadConversations();
      if (isVisibleRef.current) {
        void loadFriends();
      }
    };
    const onOnline = () => {
      if (!isDisposed && !retryTimer) {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (!isDisposed) {
            setChannelRetryNonce((n) => n + 1);
          }
        }, 400);
      }
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);

    return () => {
      isDisposed = true;
      clearCallTimeout();
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
      window.clearTimeout(kick);
      window.clearInterval(listTimer);
      void supabase.removeChannel(inboxChannel);
    };
  }, [userId, loadConversations, loadFriends, prefetchConversation, sendSignal, clearCallTimeout, channelRetryNonce]);

  /* ─── Incoming & Active Call Server-Backed Mailbox Polling Fallback ────── */
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let inFlight = false;
    let lastCheckAt = 0;

    const mapFoldedStateToAction = (state: string): string | null => {
      switch (state) {
        case "accepted":
          return "accept";
        case "rejected":
          return "reject";
        case "cancelled":
          return "cancel";
        case "ended":
          return "end";
        case "busy":
          return "busy";
        default:
          return null;
      }
    };

    const checkIncomingMailbox = async (force = false) => {
      if (cancelled || inFlight) return;
      const isHidden = typeof document !== "undefined" && document.visibilityState !== "visible";
      const currentCall = activeCallRef.current;
      const hasInFlightCall = Boolean(
        currentCall && (currentCall.status === "memanggil" || currentCall.status === "menghubungkan")
      );
      const now = Date.now();
      const minInterval = hasInFlightCall ? 900 : isHidden ? 4500 : 2200;
      if (now - lastCheckAt < minInterval && force) return;
      if (!force && now - lastCheckAt < 500) return;
      lastCheckAt = now;
      inFlight = true;
      try {
        const trackActiveId = hasInFlightCall && currentCall ? currentCall.callId : "";
        const qs = trackActiveId ? `?activeCallId=${encodeURIComponent(trackActiveId)}` : "";

        const res = await api<{
          incomingCall: {
            callId: string;
            callType: "audio" | "video";
            conversationId: string;
            callerUser: PublicUser;
            iceServers?: RTCIceServer[];
          } | null;
          activeCallEvent?: {
            callId: string;
            state: string;
            actorId: string;
          } | null;
          webrtcSignals?: WebRTCSignalItem[];
        }>(`/api/messages/calls${qs}`);
        if (cancelled) return;
        if (res.incomingCall) {
          handleCallSignalEventRef.current("invite", res.incomingCall);
        }
        if (
          res.activeCallEvent &&
          res.activeCallEvent.callId &&
          res.activeCallEvent.actorId !== userId
        ) {
          const mappedAction = mapFoldedStateToAction(res.activeCallEvent.state);
          if (mappedAction) {
            handleCallSignalEventRef.current(mappedAction, {
              callId: res.activeCallEvent.callId,
            });
          }
        }
        if (Array.isArray(res.webrtcSignals) && res.webrtcSignals.length > 0) {
          for (const sig of res.webrtcSignals) {
            if (sig?.action && sig?.callId) {
              handleCallSignalEventRef.current(sig.action, sig);
            }
          }
        }
      } catch {
        /* abaikan gangguan jaringan sementara */
      } finally {
        inFlight = false;
      }
    };

    void checkIncomingMailbox(true);
    const pollTimer = window.setInterval(() => {
      void checkIncomingMailbox(true);
    }, 1000);

    const onWake = () => {
      void checkIncomingMailbox(false);
    };
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);

    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [userId]);

  /* ─── Active Chat Realtime (postgres_changes + Broadcast + Polling) ─── */
  useEffect(() => {
    if (!active || !isVisible) return;

    // 1. Supabase Realtime Channel: menangkap INSERT database & broadcast
    const convChannel = supabase
      .channel(`conv_${active.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "msg_messages",
          filter: `conversation_id=eq.${active.id}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            sender_id: string;
            body: string;
            created_at: string;
            message_type?: string;
            is_deleted?: boolean;
          };
          if (!row || !row.id || row.message_type === "call_signal") return;
          const msgType: "text" | "shared_ai" = row.message_type === "shared_ai" ? "shared_ai" : "text";
          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            const withoutPending = prev.filter((m) => !(m.pending && m.fromMe && m.body === row.body));
            return [
              ...withoutPending,
              {
                id: row.id,
                body: row.is_deleted ? "" : row.body,
                createdAt: row.created_at,
                fromMe: row.sender_id === userId,
                messageType: msgType,
                isDeleted: !!row.is_deleted,
              },
            ];
          });
          if (row.sender_id !== userId && isVisibleRef.current && document.visibilityState === "visible") {
            void markRead(active.id);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "msg_messages",
          filter: `conversation_id=eq.${active.id}`,
        },
        (payload) => {
          const row = payload.new as { id: string; is_deleted?: boolean };
          if (row && row.id && row.is_deleted) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === row.id
                  ? { ...m, isDeleted: true, body: "" }
                  : m.replyTo?.id === row.id
                  ? { ...m, replyTo: { ...m.replyTo, isDeleted: true, body: "" } }
                  : m
              )
            );
          }
        }
      )
      .on("broadcast", { event: "new_msg" }, (payload) => {
        const msg = payload.payload?.message as ChatMessage | undefined;
        if (msg && msg.id) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            return [...prev, { ...msg, fromMe: false }];
          });
          if (isVisibleRef.current && document.visibilityState === "visible") {
            void markRead(active.id);
          }
        }
      })
      .on("broadcast", { event: "msg_deleted" }, (payload) => {
        const deletedId = payload.payload?.messageId as string | undefined;
        if (deletedId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === deletedId
                ? { ...m, isDeleted: true, body: "" }
                : m.replyTo?.id === deletedId
                ? { ...m, replyTo: { ...m.replyTo, isDeleted: true, body: "" } }
                : m
            )
          );
        }
      })
      .on("broadcast", { event: "read_receipt" }, () => {
        setPeerLastReadAt(new Date().toISOString());
      })
      .subscribe();

    // 2. Polling Cepat (1.2 detik) saat di dalam ruang chat aktif sebagai jaminan
    const timer = window.setInterval(() => {
      if (isVisibleRef.current && document.visibilityState === "visible") void pollNewMessages();
    }, 1200);

    const onFocus = () => {
      if (isVisibleRef.current) void pollNewMessages();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
      void supabase.removeChannel(convChannel);
    };
  }, [active, isVisible, userId, pollNewMessages, markRead]);

  /* ─── Open conversation ───────────────────────────────────────────────── */
  const openConversation = useCallback(
    async (conv: { id: string; peer: PublicUser }) => {
      setActive(conv);
      setMenuOpen(false);
      setReplyingTo(null);
      setActionMenuMsg(null);
      setDeleteConfirmMsg(null);

      let cached = memoryMessagesCache[conv.id];
      if ((!cached || cached.length === 0) && typeof window !== "undefined") {
        try {
          const raw = localStorage.getItem(`msg_cache_${conv.id}`);
          if (raw) {
            cached = JSON.parse(raw);
            memoryMessagesCache[conv.id] = cached;
          }
        } catch {}
      }

      const cachedMeta = memoryMessagesMetaCache[conv.id];
      stickToBottomRef.current = true;

      if (cached && cached.length > 0) {
        setMessages(cached);
        setHasMore(cachedMeta?.hasMore ?? false);
        setPeerLastReadAt(cachedMeta?.peerLastReadAt ?? null);
        setChatLoading(false);
      } else {
        setMessages([]);
        setHasMore(false);
        setPeerLastReadAt(null);
        setChatLoading(true);
      }

      try {
        const data = await api<{ messages: ChatMessage[]; hasMore: boolean; peerLastReadAt: string | null }>(
          `/api/messages/messages?conversationId=${conv.id}`
        );
        persistMessagesCache(conv.id, data.messages, {
          hasMore: data.hasMore,
          peerLastReadAt: data.peerLastReadAt,
        });
        const latestStamp = data.messages[data.messages.length - 1]?.createdAt;
        if (latestStamp) {
          prefetchedStampRef.current[conv.id] = latestStamp;
        }
        if (activeRef.current?.id !== conv.id) return;

        setMessages((prev) => {
          const pending = prev.filter((m) => m.pending);
          const prevConfirmed = prev.filter((m) => !m.pending);
          if (!messagesDiffer(prevConfirmed, data.messages)) {
            return prev;
          }
          const confirmedIds = new Set(data.messages.map((m) => m.id));
          const remainingPending = pending.filter(
            (p) => !data.messages.some((rm) => rm.fromMe && rm.body === p.body) && !confirmedIds.has(p.id)
          );
          return [...data.messages, ...remainingPending];
        });
        setHasMore(data.hasMore);
        setPeerLastReadAt(data.peerLastReadAt);
        void markRead(conv.id);
      } catch (e) {
        if (!cached || cached.length === 0) {
          showToast(e instanceof Error ? e.message : "Gagal memuat percakapan.");
        }
      } finally {
        setChatLoading(false);
      }
    },
    [markRead, showToast]
  );

  const openChatWithUser = useCallback(
    async (user: PublicUser) => {
      // 1. Jika percakapan dengan teman ini sudah ada di daftar percakapan, buka instan (0ms)
      const existing = conversations.find((c) => c.peer.id === user.id);
      if (existing) {
        setTab("chats");
        void openConversation({ id: existing.id, peer: existing.peer });
        return;
      }

      // 2. Jika belum ada, buat percakapan baru di background
      setBusyId(user.id);
      setTab("chats");
      try {
        const data = await api<{ id: string; peer: PublicUser | null }>("/api/messages/conversations", {
          method: "POST",
          body: JSON.stringify({ userId: user.id }),
        });
        void openConversation({ id: data.id, peer: data.peer ?? user });
      } catch (e) {
        showToast(e instanceof Error ? e.message : "Gagal membuka chat.");
      } finally {
        setBusyId(null);
      }
    },
    [conversations, openConversation, showToast]
  );

  const loadOlder = async () => {
    if (!active || messages.length === 0) return;
    const el = scrollRef.current;
    const prevHeight = el?.scrollHeight ?? 0;
    try {
      const data = await api<{ messages: ChatMessage[]; hasMore: boolean }>(
        `/api/messages/messages?conversationId=${active.id}&before=${encodeURIComponent(messages[0].createdAt)}`
      );
      stickToBottomRef.current = false;
      setMessages((prev) => [...data.messages, ...prev]);
      setHasMore(data.hasMore);
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - prevHeight;
      });
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Gagal memuat pesan lama.");
    }
  };

  /* ─── Auto scroll & Mobile Keyboard Pinning ───────────────────────────── */
  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (el) {
      if (smooth) {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      } else {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, []);

  useLayoutEffect(() => {
    if (stickToBottomRef.current) {
      scrollToBottom(false);
    }
  }, [active?.id, messages, scrollToBottom]);

  // Pantau perubahan ukuran layar / keyboard virtual di mobile (iOS Safari & Android) secara native tanpa lag
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;

    const syncViewport = () => {
      if (!isVisibleRef.current || !activeRef.current) return;
      const isMobile = window.innerWidth < 768;
      const keyboardActive = isMobile && window.innerHeight - vv.height > 80;
      setIsKeyboardOpen(keyboardActive);
      if (isMobile && chatPaneRef.current) {
        // Pada saat keyboard aktif, perpanjang sedikit ketinggiannya (14px) agar chatbox turun pas di atas keyboard tanpa gap
        const extraBottom = keyboardActive ? 14 : 0;
        chatPaneRef.current.style.height = `${vv.height + extraBottom}px`;
        chatPaneRef.current.style.top = `${vv.offsetTop}px`;
      }
      if (stickToBottomRef.current && scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    };

    vv.addEventListener("resize", syncViewport);
    vv.addEventListener("scroll", syncViewport);
    window.addEventListener("resize", syncViewport);

    return () => {
      vv.removeEventListener("resize", syncViewport);
      vv.removeEventListener("scroll", syncViewport);
      window.removeEventListener("resize", syncViewport);
    };
  }, []);

  // Ketika input diklik / fokus, keyboard virtual muncul: pastikan pesan terakhir tetap terlihat mulus di atasnya
  const handleFocusInput = useCallback(() => {
    stickToBottomRef.current = true;
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
    const el = scrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
    const t1 = setTimeout(() => {
      if (typeof window !== "undefined") window.scrollTo(0, 0);
      if (scrollRef.current) {
        scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
      }
    }, 120);
    const t2 = setTimeout(() => {
      if (typeof window !== "undefined") window.scrollTo(0, 0);
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }, 280);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  /* ─── Send (Callback for isolated input component) ───────────────────── */
  const handleSendMessage = useCallback(
    async (text: string, replyToId?: string | null): Promise<boolean> => {
      if (!active || !text) return false;
      if (text.length > MAX_LEN) {
        showToast(`Pesan maksimal ${MAX_LEN} karakter.`);
        return false;
      }
      const tempId = `temp-${Date.now()}`;
      const targetReply = replyingTo
        ? {
            id: replyingTo.id,
            body: replyingTo.body,
            fromMe: replyingTo.fromMe,
            isDeleted: replyingTo.isDeleted,
          }
        : null;
      const optimistic: ChatMessage = {
        id: tempId,
        body: text,
        createdAt: new Date().toISOString(),
        fromMe: true,
        pending: true,
        messageType: "text",
        replyTo: targetReply,
      };
      stickToBottomRef.current = true;
      setMessages((prev) => [...prev, optimistic]);
      requestAnimationFrame(() => scrollToBottom(false));
      try {
        const data = await api<{ message: ChatMessage }>("/api/messages/messages", {
          method: "POST",
          body: JSON.stringify({
            conversationId: active.id,
            body: text,
            replyToId: replyToId ?? targetReply?.id ?? null,
            messageType: "text",
          }),
        });
        setMessages((prev) => {
          const without = prev.filter((m) => m.id !== tempId && m.id !== data.message.id);
          const nextMsgs = [...without, data.message];
          persistMessagesCache(active.id, nextMsgs);
          return nextMsgs;
        });
        prefetchedStampRef.current[active.id] = data.message.createdAt;
        setConversations((prev) => {
          const existing = prev.find((c) => c.id === active.id);
          const updated: Conversation = {
            id: active.id,
            peer: active.peer,
            lastMessage: text.slice(0, 140),
            lastMessageFromMe: true,
            lastMessageAt: data.message.createdAt,
            unread: existing?.unread ?? 0,
          };
          return [updated, ...prev.filter((c) => c.id !== active.id)];
        });

        // ─── INSTANT REALTIME BROADCAST VIA WEBSOCKET (< 50ms) ───────────
        try {
          const convChannel = supabase.channel(`conv_${active.id}`);
          void convChannel.send({
            type: "broadcast",
            event: "new_msg",
            payload: { message: data.message },
          });

          const peerInbox = supabase.channel(`inbox_${active.peer.id}`);
          void peerInbox.send({
            type: "broadcast",
            event: "inbox_ping",
            payload: {
              conversationId: active.id,
              message: { ...data.message, fromMe: false },
            },
          });
        } catch {
          // ignore
        }

        return true;
      } catch (e) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        showToast(e instanceof Error ? e.message : "Pesan gagal dikirim.");
        return false;
      }
    },
    [active, replyingTo, scrollToBottom, showToast]
  );

  const handleDeleteForEveryone = useCallback(
    async (msg: ChatMessage) => {
      if (!active) return;
      try {
        await api<{ ok: boolean }>(`/api/messages/messages?messageId=${encodeURIComponent(msg.id)}&conversationId=${encodeURIComponent(active.id)}`, {
          method: "DELETE",
          body: JSON.stringify({
            conversationId: active.id,
            messageId: msg.id,
          }),
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? { ...m, isDeleted: true, body: "" }
              : m.replyTo?.id === msg.id
              ? { ...m, replyTo: { ...m.replyTo, isDeleted: true, body: "" } }
              : m
          )
        );
        // Instant Realtime broadcast
        try {
          const convChannel = supabase.channel(`conv_${active.id}`);
          void convChannel.send({
            type: "broadcast",
            event: "msg_deleted",
            payload: { messageId: msg.id },
          });

          const peerInbox = supabase.channel(`inbox_${active.peer.id}`);
          void peerInbox.send({
            type: "broadcast",
            event: "inbox_ping",
            payload: {},
          });
        } catch {
          // ignore
        }
        showToast("Pesan dihapus untuk semua orang.", "info");
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal menghapus pesan.");
      } finally {
        setDeleteConfirmMsg(null);
        setActionMenuMsg(null);
      }
    },
    [active, showToast]
  );

  const handleCopyMessage = useCallback(
    async (msg: ChatMessage) => {
      try {
        await navigator.clipboard.writeText(msg.body);
        showToast("Tersalin ke papan klip", "info");
      } catch {
        showToast("Gagal menyalin teks.");
      }
      setActionMenuMsg(null);
    },
    [showToast]
  );

  const handleStartReply = useCallback((msg: ChatMessage) => {
    setReplyingTo(msg);
    setActionMenuMsg(null);
  }, []);

  const scrollToMessage = useCallback(
    (msgId: string) => {
      const el = document.getElementById(`msg-${msgId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("ring-2", "ring-zinc-400", "dark:ring-white/50", "transition-all");
        setTimeout(() => {
          el.classList.remove("ring-2", "ring-zinc-400", "dark:ring-white/50");
        }, 1500);
      } else {
        showToast("Pesan asli tidak ditemukan di riwayat ini.", "info");
      }
    },
    [showToast]
  );

  const handleTouchStart = useCallback((msg: ChatMessage) => {
    if (msg.isDeleted || msg.pending) return;
    longPressTimerRef.current = setTimeout(() => {
      if (typeof window !== "undefined") {
        try {
          window.getSelection()?.removeAllRanges();
        } catch {}
      }
      setActionMenuMsg(msg);
      if (typeof window !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(35);
        } catch {}
      }
    }, 450);
  }, []);

  const handleTouchCancelOrEnd = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  /* ─── Friend actions ──────────────────────────────────────────────────── */
  const friendAction = async (payload: Record<string, unknown>, key: string, okText?: string) => {
    setBusyId(key);
    try {
      await api("/api/messages/friends", { method: "POST", body: JSON.stringify(payload) });
      if (okText) showToast(okText, "info");
      await Promise.all([loadFriends(), loadConversations()]);
      return true;
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Aksi gagal.");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const blockAction = async (target: PublicUser, action: "block" | "unblock") => {
    if (action === "block" && !window.confirm(`Blokir ${target.name}? Pertemanan akan dihapus dan ia tidak dapat mengirim pesan.`)) return;
    setBusyId(target.id);
    try {
      await api("/api/messages/blocks", { method: "POST", body: JSON.stringify({ action, userId: target.id }) });
      showToast(action === "block" ? "Pengguna diblokir." : "Blokir dibuka.", "info");
      if (action === "block" && activeRef.current?.peer.id === target.id) setActive(null);
      setMenuOpen(false);
      await Promise.all([loadFriends(), loadConversations()]);
      if (searchResult?.user.id === target.id) {
        setSearchResult({ ...searchResult, relation: action === "block" ? "blocked" : "none", friendshipId: null });
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Aksi gagal.");
    } finally {
      setBusyId(null);
    }
  };

  const removeFriend = async (target: PublicUser) => {
    if (!window.confirm(`Hapus ${target.name} dari daftar teman?`)) return;
    const ok = await friendAction({ action: "remove", userId: target.id }, target.id, "Teman dihapus.");
    if (ok && activeRef.current?.peer.id === target.id) setActive(null);
    setMenuOpen(false);
  };

  /* ─── Search ──────────────────────────────────────────────────────────── */
  const runSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = query.trim();
    if (q.replace(/^@/, "").length < 3) {
      showToast("Masukkan username atau email lengkap (min. 3 karakter).");
      return;
    }
    setSearching(true);
    try {
      const data = await api<{ results: SearchResult[] }>(`/api/messages/search?q=${encodeURIComponent(q)}`);
      setSearchResult(data.results[0] ?? null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Pencarian gagal.");
    } finally {
      setSearching(false);
    }
  };

  const sendRequestFromSearch = async () => {
    if (!searchResult) return;
    const ok = await friendAction({ action: "request", userId: searchResult.user.id }, searchResult.user.id, "Permintaan pertemanan dikirim.");
    if (ok) setSearchResult({ ...searchResult, relation: "outgoing" });
  };

  /* ─── Derived ─────────────────────────────────────────────────────────── */
  const totalUnread = useMemo(() => conversations.reduce((s, c) => s + c.unread, 0), [conversations]);
  useEffect(() => {
    onUnreadCountChange?.(totalUnread);
  }, [totalUnread, onUnreadCountChange]);
  const requestCount = friendsData.incoming.length;
  const isActivePeerFriend = useMemo(
    () => !!active && friendsData.friends.some((f) => f.user.id === active.peer.id),
    [active, friendsData.friends]
  );
  const lastMineReadIndex = useMemo(() => {
    if (!peerLastReadAt) return -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.fromMe && !m.pending && m.createdAt <= peerLastReadAt) return i;
    }
    return -1;
  }, [messages, peerLastReadAt]);

  /* ─── Call Handlers (LiveKit Audio & Video) ────────────────────────────── */
  const rejectCall = useCallback(() => {
    const current = activeCallRef.current;
    if (!current) return;
    clearCallTimeout();
    sendSignal(current.peerUser.id, "call_reject", { callId: current.callId });
    notifyServerCallSignal("reject", current.peerUser.id, current.callId);
    setActiveCall(null);
  }, [clearCallTimeout, sendSignal, notifyServerCallSignal]);

  const endCall = useCallback(
    (reason?: string) => {
      const current = activeCallRef.current;
      if (!current) return;
      clearCallTimeout();

      if (current.status === "memanggil") {
        if (current.mode === "outgoing") {
          sendSignal(current.peerUser.id, "call_cancel", { callId: current.callId });
          notifyServerCallSignal("cancel", current.peerUser.id, current.callId);
          setActiveCall((prev) =>
            prev && prev.callId === current.callId
              ? { ...prev, status: "dibatalkan", statusMessage: "Panggilan dibatalkan" }
              : prev
          );
        } else {
          sendSignal(current.peerUser.id, "call_reject", { callId: current.callId });
          notifyServerCallSignal("reject", current.peerUser.id, current.callId);
          setActiveCall(null);
          return;
        }
      } else {
        sendSignal(current.peerUser.id, "call_end", { callId: current.callId });
        notifyServerCallSignal("end", current.peerUser.id, current.callId);
        setActiveCall((prev) =>
          prev && prev.callId === current.callId
            ? { ...prev, status: "berakhir", statusMessage: reason || "Panggilan berakhir" }
            : prev
        );
      }

      setTimeout(() => {
        setActiveCall((prev) => (prev?.callId === current.callId ? null : prev));
      }, 1500);
    },
    [clearCallTimeout, sendSignal, notifyServerCallSignal]
  );

  const acceptCall = useCallback(
    async () => {
      warmUpAudio();
      const current = activeCallRef.current;
      if (!current) return;
      clearCallTimeout();
      onNavigateToMessagesRef.current?.();
      if (current.conversationId && current.peerUser) {
        void openConversation({ id: current.conversationId, peer: current.peerUser });
      }

      setActiveCall((prev) =>
        prev && prev.callId === current.callId
          ? {
              ...prev,
              status: "menghubungkan",
              statusMessage: "Menghubungkan...",
            }
          : prev
      );

      try {
        const data = await api<{
          iceServers?: RTCIceServer[];
          callType: "audio" | "video";
        }>("/api/messages/calls", {
          method: "POST",
          body: JSON.stringify({
            action: "accept",
            callId: current.callId,
            peerId: current.peerUser.id,
            conversationId: current.conversationId,
            callType: current.callType,
          }),
        });

        sendSignal(current.peerUser.id, "call_accept", {
          callId: current.callId,
          iceServers: data.iceServers || [],
        });

        setActiveCall((prev) =>
          prev && prev.callId === current.callId
            ? {
                ...prev,
                iceServers:
                  Array.isArray(data.iceServers) && data.iceServers.length > 0
                    ? data.iceServers
                    : prev.iceServers,
                status: prev.status === "tersambung" ? "tersambung" : "menghubungkan",
                statusMessage: prev.status === "tersambung" ? null : "Menghubungkan...",
                mode: "connected",
              }
            : prev
        );
      } catch (err) {
        setActiveCall((prev) =>
          prev && prev.callId === current.callId
            ? {
                ...prev,
                status: "gagal",
                statusMessage: err instanceof Error ? err.message : "Gagal menyambungkan panggilan",
              }
            : prev
        );
        setTimeout(() => {
          setActiveCall((prev) => (prev?.callId === current.callId ? null : prev));
        }, 3000);
      }
    },
    [clearCallTimeout, sendSignal, openConversation]
  );

  const sendWebRTCSignal = useCallback(
    (
      action: "offer" | "answer" | "ice",
      payload: {
        sdp?: RTCSessionDescriptionInit;
        candidates?: RTCIceCandidateInit[];
      }
    ) => {
      const current = activeCallRef.current;
      if (!current) return;
      const signalId = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const wirePayload = {
        signalId,
        action,
        callId: current.callId,
        ...payload,
        createdAt: Date.now(),
      };
      sendSignal(current.peerUser.id, `call_${action}`, wirePayload);
      void api("/api/messages/calls", {
        method: "POST",
        body: JSON.stringify({
          action,
          signalId,
          callId: current.callId,
          peerId: current.peerUser.id,
          conversationId: current.conversationId || undefined,
          ...payload,
        }),
      }).catch(() => {});
    },
    [sendSignal]
  );

  const handleCallConnected = useCallback(() => {
    setActiveCall((prev) =>
      prev ? { ...prev, status: "tersambung", mode: "connected", statusMessage: null } : null
    );
  }, []);

  const handleCallFailed = useCallback(
    (reason?: string) => {
      const current = activeCallRef.current;
      if (!current) return;
      clearCallTimeout();
      sendSignal(current.peerUser.id, "call_end", { callId: current.callId });
      notifyServerCallSignal("end", current.peerUser.id, current.callId);
      setActiveCall((prev) =>
        prev && prev.callId === current.callId
          ? {
              ...prev,
              status: "gagal",
              statusMessage: reason || "Gagal menyambung ke server panggilan.",
            }
          : prev
      );
      setTimeout(() => {
        setActiveCall((prev) => (prev?.callId === current.callId ? null : prev));
      }, 3500);
    },
    [clearCallTimeout, sendSignal, notifyServerCallSignal]
  );

  const startCall = useCallback(
    async (type: "audio" | "video") => {
      warmUpAudio();
      if (activeCallRef.current) {
        showToast("Anda sedang dalam panggilan.");
        return;
      }
      if (!active) {
        showToast("Pilih percakapan terlebih dahulu.");
        return;
      }
      if (!isActivePeerFriend) {
        showToast("Hanya teman yang dapat ditelepon.");
        return;
      }

      const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      seenCallIdsRef.current.add(callId);
      clearCallTimeout();

      setActiveCall({
        callId,
        callType: type,
        mode: "outgoing",
        isCaller: true,
        peerUser: active.peer,
        conversationId: active.id,
        status: "memanggil",
        statusMessage: "Memanggil...",
        iceServers: [],
        webrtcSignals: [],
      });

      try {
        const signalAvatar =
          toSafeSignalAvatarUrl(userAvatarUrl) || toSafeSignalAvatarUrl(clerkUser?.imageUrl);
        const data = await api<{
          iceServers?: RTCIceServer[];
          callType: "audio" | "video";
        }>("/api/messages/calls", {
          method: "POST",
          body: JSON.stringify({
            action: "invite",
            callId,
            peerId: active.peer.id,
            conversationId: active.id,
            callType: type,
            callerUser: { avatarUrl: signalAvatar },
          }),
        });

        setActiveCall((prev) =>
          prev && prev.callId === callId
            ? {
                ...prev,
                iceServers: Array.isArray(data.iceServers) ? data.iceServers : prev.iceServers,
              }
            : prev
        );

        const callerName =
          clerkUser?.fullName ||
          clerkUser?.firstName ||
          clerkUser?.username ||
          "Teman";

        sendSignal(active.peer.id, "call_invite", {
          callId,
          callType: type,
          callerUser: {
            id: userId,
            name: callerName,
            username: clerkUser?.username || null,
            avatarUrl: signalAvatar,
          },
          conversationId: active.id,
          iceServers: Array.isArray(data.iceServers) ? data.iceServers : [],
        });

        callTimeoutRef.current = setTimeout(() => {
          if (
            activeCallRef.current?.callId === callId &&
            activeCallRef.current?.status === "memanggil"
          ) {
            sendSignal(active.peer.id, "call_cancel", { callId });
            notifyServerCallSignal("cancel", active.peer.id, callId);
            setActiveCall((prev) =>
              prev && prev.callId === callId
                ? { ...prev, status: "tidak_terjawab", statusMessage: "Tidak ada jawaban" }
                : prev
            );
            setTimeout(() => {
              setActiveCall((prev) => (prev?.callId === callId ? null : prev));
            }, 3000);
          }
        }, 35000);
      } catch (err) {
        setActiveCall((prev) =>
          prev && prev.callId === callId
            ? {
                ...prev,
                status: "gagal",
                statusMessage: err instanceof Error ? err.message : "Panggilan gagal dimulai",
              }
            : prev
        );
        setTimeout(() => {
          setActiveCall((prev) => (prev?.callId === callId ? null : prev));
        }, 3000);
      }
    },
    [active, isActivePeerFriend, clearCallTimeout, sendSignal, notifyServerCallSignal, clerkUser, userId, userAvatarUrl, showToast]
  );

  /* ─── Style tokens (selaras tema One Mind, transparan ke background web) ─── */
  const panel = isDark
    ? "bg-transparent border border-white/10"
    : "bg-transparent border border-black/10";
  const muted = isDark ? "text-zinc-400" : "text-zinc-500";
  const divider = isDark ? "border-white/10" : "border-black/10";
  const hoverRow = isDark ? "hover:bg-white/5" : "hover:bg-black/5";
  const activeRow = isDark ? "bg-white/10" : "bg-black/5";
  const primaryBtn = isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800";
  const ghostBtn = isDark
    ? "border border-white/10 text-zinc-200 hover:bg-white/5"
    : "border border-black/10 text-zinc-700 hover:bg-black/5";
  const inputCls = isDark
    ? "bg-zinc-900/40 backdrop-blur-md border border-white/10 text-white placeholder:text-zinc-500 focus:border-white/30"
    : "bg-white/70 backdrop-blur-md border border-black/10 text-black placeholder:text-zinc-400 focus:border-black/30";

  /* ─── Header (hamburger, crisp high contrast) ───────────────────────── */
  const header = (
    <header
      className={`absolute top-0 inset-x-0 z-20 flex items-center justify-between px-4 sm:px-6 py-3 pt-[max(1rem,env(safe-area-inset-top))] bg-transparent pointer-events-none ${
        isDark ? "text-white" : "text-zinc-900"
      }`}
    >
      <div className="flex items-center gap-2.5 pointer-events-auto">
        {onTogglePanel && (
          <button
            onClick={onTogglePanel}
            className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-all cursor-pointer shrink-0 shadow-md hover:scale-105 active:scale-95 ${
              isDark
                ? "bg-zinc-900 hover:bg-zinc-800 border border-white/20 text-white shadow-black/50"
                : "bg-white hover:bg-zinc-100 border border-black/15 text-zinc-950 shadow-zinc-900/15"
            }`}
            title="Menu Panel"
            aria-label="Menu Panel"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        )}
      </div>
    </header>
  );

  /* ─── Guest state ─────────────────────────────────────────────────────── */
  if (!userId) {
    return (
      <div className={`relative flex flex-col h-full w-full overflow-hidden bg-transparent ${isDark ? "text-zinc-100" : "text-zinc-900"}`}>
        {header}
        <div className="flex-1 flex items-center justify-center px-6">
          <div className="text-center max-w-sm">
            <MessageCircle className={`w-12 h-12 mx-auto mb-4 ${isDark ? "text-white" : "text-black"}`} strokeWidth={1.6} />
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Messages</h1>
            <p className={`mt-2 text-sm ${muted}`}>Masuk untuk mengobrol secara pribadi dengan teman One Mind Anda.</p>
            {onRequireAuth && (
              <button onClick={onRequireAuth} className={`mt-6 px-5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${primaryBtn}`}>
                Sign In
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ─── Sub-views ───────────────────────────────────────────────────────── */
  const tabs: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "chats", label: "Chats", icon: <MessageCircle size={15} />, badge: totalUnread },
    { id: "friends", label: "Friends", icon: <Users size={15} /> },
    { id: "requests", label: "Requests", icon: <Inbox size={15} />, badge: requestCount },
    { id: "add", label: "Add", icon: <UserPlus size={15} /> },
  ];

  const emptyState = (icon: React.ReactNode, title: string, desc: string, action?: React.ReactNode) => (
    <div className="flex flex-col items-center justify-center text-center px-6 py-14">
      <div className={`mb-3 ${muted}`}>{icon}</div>
      <p className="text-sm font-semibold">{title}</p>
      <p className={`mt-1 text-xs leading-relaxed max-w-[240px] ${muted}`}>{desc}</p>
      {action}
    </div>
  );

  const userLine = (u: PublicUser) => (
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold truncate">{u.name}</p>
      {u.username && <p className={`text-xs truncate ${muted}`}>@{u.username}</p>}
    </div>
  );

  const chatsView = listLoading ? (
    <div className="p-4 space-y-3">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3.5 px-3.5 py-2">
          <div className={`w-12 h-12 rounded-full shrink-0 animate-pulse ${isDark ? "bg-zinc-800/60" : "bg-zinc-200/80"}`} />
          <div className="flex-1 space-y-2">
            <div className={`h-4 w-32 rounded animate-pulse ${isDark ? "bg-zinc-800/60" : "bg-zinc-200/80"}`} />
            <div className={`h-3 w-48 rounded animate-pulse ${isDark ? "bg-zinc-800/40" : "bg-zinc-200/60"}`} />
          </div>
        </div>
      ))}
    </div>
  ) : conversations.length === 0 ? (
    emptyState(
      <MessageCircle size={32} strokeWidth={1.5} />,
      "Belum ada percakapan",
      "Mulai chat dari daftar teman, atau tambahkan teman baru lewat username.",
      <button
        onClick={() => setTab(friendsData.friends.length ? "friends" : "add")}
        className={`mt-4 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${primaryBtn}`}
      >
        {friendsData.friends.length ? "Lihat Teman" : "Tambah Teman"}
      </button>
    )
  ) : filteredConversations.length === 0 ? (
    emptyState(
      <Search size={28} strokeWidth={1.5} />,
      "Tidak ada hasil",
      `Tidak ditemukan percakapan untuk "${searchQuery}".`
    )
  ) : (
    <ul className="px-3 py-2 space-y-1">
      {filteredConversations.map((c) => {
        const isOnline = isPeerOnline(c.peer.id, c.lastMessageAt);
        return (
          <li key={c.id}>
            <button
              onPointerEnter={() => void prefetchConversation(c.id, c.lastMessageAt ?? "__empty__")}
              onTouchStart={() => void prefetchConversation(c.id, c.lastMessageAt ?? "__empty__")}
              onClick={() => openConversation({ id: c.id, peer: c.peer })}
              className={`w-full flex items-center gap-3.5 px-3.5 py-3 text-left transition-all cursor-pointer rounded-2xl ${
                active?.id === c.id ? activeRow : hoverRow
              }`}
            >
              {/* Avatar with Online Green Dot */}
              <div className="relative shrink-0">
                <Avatar user={c.peer} isDark={isDark} size={48} />
                {isOnline && (
                  <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900 shadow-xs" />
                )}
              </div>

              {/* Middle & Right Content */}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <h3
                    className={`text-[15px] truncate ${
                      c.unread ? "font-bold text-zinc-900 dark:text-white" : "font-semibold text-zinc-800 dark:text-zinc-200"
                    }`}
                  >
                    {c.peer.name}
                  </h3>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      c.unread ? (isDark ? "text-blue-400 font-semibold" : "text-blue-600 font-semibold") : muted
                    }`}
                  >
                    {formatListTime(c.lastMessageAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <p
                    className={`text-[13px] line-clamp-1 leading-normal ${
                      c.unread
                        ? isDark
                          ? "text-zinc-200 font-medium"
                          : "text-zinc-800 font-medium"
                        : "text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    {c.lastMessageFromMe ? "Anda: " : ""}
                    {c.lastMessage ? cleanMarkdownSnippet(c.lastMessage) : "Mulai percakapan baru"}
                  </p>
                  {c.unread > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 bg-blue-600 text-white shadow-xs">
                      {c.unread > 99 ? "99+" : c.unread}
                    </span>
                  )}
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );

  const friendsView = (
    <div className="p-3 space-y-4">
      {/* Incoming Requests Section (if any) */}
      {friendsData.incoming.length > 0 && (
        <div className={`p-3 rounded-2xl border ${isDark ? "bg-white/5 border-white/10" : "bg-black/5 border-black/5"}`}>
          <div className="flex items-center justify-between px-1 pb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-500">
              Permintaan Pertemanan ({friendsData.incoming.length})
            </p>
          </div>
          <ul className="space-y-1.5">
            {friendsData.incoming.map((r) => (
              <li key={r.friendshipId} className={`flex items-center gap-3 rounded-xl px-2.5 py-2 transition ${hoverRow}`}>
                <Avatar user={r.user} isDark={isDark} size={40} />
                {userLine(r.user)}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() =>
                      friendAction(
                        { action: "accept", friendshipId: r.friendshipId },
                        r.friendshipId,
                        `Anda sekarang berteman dengan ${r.user.name}.`
                      )
                    }
                    disabled={busyId === r.friendshipId}
                    className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer disabled:opacity-50 shadow-xs"
                    title="Terima"
                    aria-label="Terima"
                  >
                    <Check size={14} />
                  </button>
                  <button
                    onClick={() => friendAction({ action: "decline", friendshipId: r.friendshipId }, r.friendshipId)}
                    disabled={busyId === r.friendshipId}
                    className={`p-2 rounded-xl transition cursor-pointer disabled:opacity-50 ${ghostBtn}`}
                    title="Tolak"
                    aria-label="Tolak"
                  >
                    <X size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Friends List */}
      {listLoading && friendsData.friends.length === 0 && friendsData.blocked.length === 0 ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`h-14 rounded-2xl animate-pulse ${isDark ? "bg-zinc-800/50" : "bg-zinc-200/70"}`} />
          ))}
        </div>
      ) : friendsData.friends.length === 0 && friendsData.blocked.length === 0 ? (
        emptyState(
          <Users size={32} strokeWidth={1.5} />,
          "Belum ada teman",
          "Cari pengguna lain dengan username atau email untuk mengirim permintaan pertemanan.",
          <button
            onClick={() => setTab("add")}
            className={`mt-4 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${primaryBtn}`}
          >
            Tambah Teman
          </button>
        )
      ) : filteredFriends.length === 0 && searchQuery ? (
        emptyState(<Search size={28} strokeWidth={1.5} />, "Tidak ada hasil", `Tidak ditemukan teman untuk "${searchQuery}".`)
      ) : (
        <div>
          <p className={`px-2 pb-2 text-[11px] uppercase tracking-wider font-semibold ${muted}`}>
            Daftar Teman ({filteredFriends.length})
          </p>
          <ul className="space-y-1">
            {filteredFriends.map((f) => {
              const isOnline = isPeerOnline(f.user.id, null);
              return (
                <li key={f.friendshipId} className={`flex items-center gap-3.5 rounded-2xl px-3 py-2.5 transition ${hoverRow}`}>
                  <div className="relative shrink-0">
                    <Avatar user={f.user} isDark={isDark} size={44} />
                    {isOnline && (
                      <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-900 shadow-xs" />
                    )}
                  </div>
                  {userLine(f.user)}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openChatWithUser(f.user)}
                      disabled={busyId === f.user.id}
                      className="p-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer disabled:opacity-50 shadow-xs"
                      title="Chat"
                      aria-label={`Chat dengan ${f.user.name}`}
                    >
                      <MessageSquare size={15} />
                    </button>
                    <button
                      onClick={() => removeFriend(f.user)}
                      disabled={busyId === f.user.id}
                      className={`p-2.5 rounded-xl transition cursor-pointer disabled:opacity-50 ${ghostBtn}`}
                      title="Hapus teman"
                      aria-label={`Hapus ${f.user.name}`}
                    >
                      <UserMinus size={15} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Outgoing Requests (if any) */}
      {friendsData.outgoing.length > 0 && (
        <div className={`mt-4 pt-3 border-t ${divider}`}>
          <p className={`px-2 pb-2 text-[11px] uppercase tracking-wider font-semibold ${muted}`}>
            Permintaan Terkirim ({friendsData.outgoing.length})
          </p>
          <ul className="space-y-1">
            {friendsData.outgoing.map((r) => (
              <li key={r.friendshipId} className="flex items-center gap-3 rounded-2xl px-3 py-2">
                <Avatar user={r.user} isDark={isDark} size={36} />
                {userLine(r.user)}
                <span className={`flex items-center gap-1 text-[11px] ${muted}`}>
                  <Clock size={12} /> Menunggu
                </span>
                <button
                  onClick={() => friendAction({ action: "cancel", friendshipId: r.friendshipId }, r.friendshipId)}
                  disabled={busyId === r.friendshipId}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer disabled:opacity-50 ${ghostBtn}`}
                >
                  Batalkan
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Blocked Users (if any) */}
      {friendsData.blocked.length > 0 && (
        <div className={`mt-4 pt-3 border-t ${divider}`}>
          <p className={`px-2 pb-2 text-[11px] uppercase tracking-wider font-semibold ${muted}`}>Diblokir</p>
          <ul className="space-y-1">
            {friendsData.blocked.map((u) => (
              <li key={u.id} className="flex items-center gap-3 rounded-2xl px-3 py-2">
                <Avatar user={u} isDark={isDark} size={36} />
                {userLine(u)}
                <button
                  onClick={() => blockAction(u, "unblock")}
                  disabled={busyId === u.id}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer disabled:opacity-50 ${ghostBtn}`}
                >
                  Buka blokir
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  const requestsView =
    friendsData.incoming.length === 0 && friendsData.outgoing.length === 0 ? (
      emptyState(<Inbox size={28} strokeWidth={1.6} />, "Tidak ada permintaan", "Permintaan pertemanan masuk dan keluar akan tampil di sini.")
    ) : (
      <div className="p-2 space-y-4">
        {friendsData.incoming.length > 0 && (
          <div>
            <p className={`px-3 pb-2 pt-1 text-[11px] uppercase tracking-wider font-semibold ${muted}`}>Masuk</p>
            <ul className="space-y-0.5">
              {friendsData.incoming.map((r) => (
                <li key={r.friendshipId} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition ${hoverRow}`}>
                  <Avatar user={r.user} isDark={isDark} />
                  {userLine(r.user)}
                  <button
                    onClick={() => friendAction({ action: "accept", friendshipId: r.friendshipId }, r.friendshipId, `Anda sekarang berteman dengan ${r.user.name}.`)}
                    disabled={busyId === r.friendshipId}
                    className={`p-2 rounded-lg transition cursor-pointer disabled:opacity-50 ${primaryBtn}`}
                    title="Terima"
                    aria-label="Terima"
                  >
                    <Check size={15} />
                  </button>
                  <button
                    onClick={() => friendAction({ action: "decline", friendshipId: r.friendshipId }, r.friendshipId)}
                    disabled={busyId === r.friendshipId}
                    className={`p-2 rounded-lg transition cursor-pointer disabled:opacity-50 ${ghostBtn}`}
                    title="Tolak"
                    aria-label="Tolak"
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {friendsData.outgoing.length > 0 && (
          <div>
            <p className={`px-3 pb-2 pt-1 text-[11px] uppercase tracking-wider font-semibold ${muted}`}>Terkirim</p>
            <ul className="space-y-0.5">
              {friendsData.outgoing.map((r) => (
                <li key={r.friendshipId} className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                  <Avatar user={r.user} isDark={isDark} />
                  {userLine(r.user)}
                  <span className={`hidden sm:flex items-center gap-1 text-[11px] ${muted}`}>
                    <Clock size={12} /> Menunggu
                  </span>
                  <button
                    onClick={() => friendAction({ action: "cancel", friendshipId: r.friendshipId }, r.friendshipId)}
                    disabled={busyId === r.friendshipId}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer disabled:opacity-50 ${ghostBtn}`}
                  >
                    Batalkan
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );

  const relationAction = (r: SearchResult) => {
    const base = "px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5";
    switch (r.relation) {
      case "friends":
        return (
          <button onClick={() => openChatWithUser(r.user)} disabled={busyId === r.user.id} className={`${base} ${primaryBtn}`}>
            <MessageCircle size={14} /> Chat
          </button>
        );
      case "outgoing":
        return (
          <span className={`${base} cursor-default ${ghostBtn}`}>
            <Clock size={14} /> Terkirim
          </span>
        );
      case "incoming":
        return r.friendshipId ? (
          <button
            onClick={async () => {
              const ok = await friendAction({ action: "accept", friendshipId: r.friendshipId }, r.user.id, `Anda sekarang berteman dengan ${r.user.name}.`);
              if (ok) setSearchResult({ ...r, relation: "friends" });
            }}
            disabled={busyId === r.user.id}
            className={`${base} ${primaryBtn}`}
          >
            <Check size={14} /> Terima
          </button>
        ) : null;
      case "blocked":
        return (
          <button onClick={() => blockAction(r.user, "unblock")} disabled={busyId === r.user.id} className={`${base} ${ghostBtn}`}>
            Buka blokir
          </button>
        );
      default:
        return (
          <button onClick={sendRequestFromSearch} disabled={busyId === r.user.id} className={`${base} ${primaryBtn}`}>
            <UserPlus size={14} /> Tambah
          </button>
        );
    }
  };

  const addView = (
    <div className="p-4">
      <form onSubmit={runSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search size={15} className={`absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchResult(undefined);
            }}
            placeholder="Username atau email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={254}
            className={`w-full rounded-xl pl-9 pr-3 py-2.5 text-sm outline-none transition ${inputCls}`}
          />
        </div>
        <button type="submit" disabled={searching} className={`px-4 rounded-xl text-sm font-semibold transition cursor-pointer disabled:opacity-50 ${primaryBtn}`}>
          {searching ? "..." : "Cari"}
        </button>
      </form>
      <p className={`mt-2 text-[11px] leading-relaxed ${muted}`}>
        Masukkan username atau email secara lengkap. Email tidak akan ditampilkan ke pengguna lain.
      </p>

      <div className="mt-5">
        {searchResult === null && emptyState(<Search size={26} strokeWidth={1.6} />, "Pengguna tidak ditemukan", "Periksa kembali ejaan username atau email.")}
        {searchResult && (
          <div className={`rounded-2xl p-4 flex items-center gap-3 ${isDark ? "bg-white/5 border border-white/10 backdrop-blur-md" : "bg-white/70 border border-black/10 backdrop-blur-md"}`}>
            <Avatar user={searchResult.user} isDark={isDark} size={48} />
            {userLine(searchResult.user)}
            {relationAction(searchResult)}
          </div>
        )}
        {searchResult && searchResult.relation !== "blocked" && (
          <button
            onClick={() => blockAction(searchResult.user, "block")}
            className={`mt-3 mx-auto flex items-center gap-1.5 text-[11px] cursor-pointer transition ${muted} hover:text-red-400`}
          >
            <Ban size={12} /> Blokir pengguna ini
          </button>
        )}
      </div>
    </div>
  );

  /* ─── Chat pane ───────────────────────────────────────────────────────── */
  const chatPane = active ? (
    <div className="flex flex-col h-full min-h-0">
      <div className={`flex items-center gap-3 px-3 sm:px-4 py-3 max-md:pt-[max(0.75rem,env(safe-area-inset-top))] border-b shrink-0 ${divider}`}>
        <button
          onClick={() => {
            setActive(null);
            if (chatPaneRef.current) {
              chatPaneRef.current.style.height = "";
              chatPaneRef.current.style.top = "";
            }
          }}
          className={`md:hidden p-2 -ml-1 rounded-lg cursor-pointer transition ${hoverRow}`}
          aria-label="Kembali"
        >
          <ArrowLeft size={18} />
        </button>
        <Avatar user={active.peer} isDark={isDark} size={38} />
        {userLine(active.peer)}
        {/* Panggilan Audio & Video */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              warmUpAudio();
              void startCall("audio");
            }}
            disabled={!isActivePeerFriend}
            title={isActivePeerFriend ? "Panggilan Suara (Audio Call)" : "Hanya teman yang dapat ditelepon"}
            aria-label="Panggilan Suara"
            className={`p-2 rounded-lg cursor-pointer transition ${
              isActivePeerFriend ? hoverRow : "opacity-35 cursor-not-allowed text-zinc-500"
            }`}
          >
            <Phone size={17} />
          </button>
          <button
            type="button"
            onClick={() => {
              warmUpAudio();
              void startCall("video");
            }}
            disabled={!isActivePeerFriend}
            title={isActivePeerFriend ? "Panggilan Video (Video Call)" : "Hanya teman yang dapat ditelepon"}
            aria-label="Panggilan Video"
            className={`p-2 rounded-lg cursor-pointer transition ${
              isActivePeerFriend ? hoverRow : "opacity-35 cursor-not-allowed text-zinc-500"
            }`}
          >
            <Video size={18} />
          </button>
        </div>
        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className={`p-2 rounded-lg cursor-pointer transition ${hoverRow}`}
            aria-label="Opsi percakapan"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="12" cy="19" r="2" />
            </svg>
          </button>
          {menuOpen && (
            <div
              className={`absolute right-0 top-full mt-1 z-30 w-44 rounded-xl p-1 shadow-xl ${
                isDark ? "bg-zinc-900 border border-white/10 shadow-black/60" : "bg-white border border-black/10 shadow-zinc-900/10"
              }`}
            >
              {isActivePeerFriend && (
                <button onClick={() => removeFriend(active.peer)} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs cursor-pointer ${hoverRow}`}>
                  <UserMinus size={14} /> Hapus teman
                </button>
              )}
              <button
                onClick={() => blockAction(active.peer, "block")}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-red-400 cursor-pointer ${hoverRow}`}
              >
                <Ban size={14} /> Blokir
              </button>
            </div>
          )}
        </div>
      </div>

      <div ref={scrollRef} onScroll={onScroll} className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 overscroll-contain">
        {chatLoading && messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center animate-in fade-in-0 duration-150">
            <Avatar user={active.peer} isDark={isDark} size={56} />
            <p className="mt-3 text-sm font-semibold">{active.peer.name}</p>
            <div className="mt-2.5 flex items-center gap-2 text-xs text-zinc-400">
              <div className={`w-3.5 h-3.5 border-2 rounded-full animate-spin ${isDark ? "border-white/20 border-t-white" : "border-black/20 border-t-black"}`} />
              <span>Menyiapkan chat...</span>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <Avatar user={active.peer} isDark={isDark} size={56} />
            <p className="mt-3 text-sm font-semibold">{active.peer.name}</p>
            <p className={`mt-1 text-xs ${muted}`}>Kirim pesan pertama untuk memulai percakapan.</p>
          </div>
        ) : (
          <div className="space-y-1">
            {hasMore && (
              <div className="flex justify-center pb-3">
                <button onClick={loadOlder} className={`px-3 py-1.5 rounded-full text-[11px] font-medium cursor-pointer transition ${ghostBtn}`}>
                  Muat pesan sebelumnya
                </button>
              </div>
            )}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const showDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
              const grouped = prev && prev.fromMe === m.fromMe && !showDay;
              return (
                <div key={m.id}>
                  {showDay && (
                    <div className="flex justify-center my-3">
                      <span className={`px-3 py-1 rounded-full text-[11px] font-medium backdrop-blur-md ${isDark ? "bg-white/10 text-zinc-300 border border-white/5" : "bg-black/5 text-zinc-600"}`}>
                        {formatDayLabel(m.createdAt)}
                      </span>
                    </div>
                  )}
                  <div
                    id={`msg-${m.id}`}
                    className={`group relative flex items-center gap-1.5 ${
                      m.fromMe ? "justify-end" : "justify-start"
                    } ${grouped ? "mt-0.5" : "mt-2.5"}`}
                  >
                    {/* Desktop hover actions toolbar */}
                    {!m.isDeleted && !m.pending && (
                      <div
                        className={`hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-150 py-0.5 px-1 rounded-xl backdrop-blur-md border shadow-sm ${
                          m.fromMe ? "order-1" : "order-2"
                        } ${
                          isDark
                            ? "bg-zinc-900/90 border-white/10 text-zinc-300"
                            : "bg-white/90 border-black/10 text-zinc-700"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleStartReply(m)}
                          className={`p-1.5 rounded-lg transition cursor-pointer ${
                            isDark ? "hover:bg-white/10 hover:text-white" : "hover:bg-black/10 hover:text-black"
                          }`}
                          title="Balas pesan"
                        >
                          <Reply size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(m)}
                          className={`p-1.5 rounded-lg transition cursor-pointer ${
                            isDark ? "hover:bg-white/10 hover:text-white" : "hover:bg-black/10 hover:text-black"
                          }`}
                          title="Salin teks"
                        >
                          <Copy size={13} />
                        </button>
                        {m.fromMe && (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmMsg(m)}
                            className={`p-1.5 rounded-lg transition cursor-pointer ${
                              isDark
                                ? "hover:bg-white/10 hover:text-white text-zinc-300"
                                : "hover:bg-black/10 hover:text-black text-zinc-700"
                            }`}
                            title="Hapus untuk semua orang"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    )}

                    {/* Bubble container */}
                    <div
                      onTouchStart={() => handleTouchStart(m)}
                      onTouchEnd={handleTouchCancelOrEnd}
                      onTouchMove={handleTouchCancelOrEnd}
                      onContextMenu={(e) => {
                        if (!m.isDeleted && !m.pending) {
                          e.preventDefault();
                          setActionMenuMsg(m);
                        }
                      }}
                      style={{ WebkitTouchCallout: "none", userSelect: "none" }}
                      className={`max-w-[82%] sm:max-w-[72%] min-w-[4.8rem] rounded-2xl px-3.5 pt-2 pb-1.5 text-sm leading-relaxed flex flex-col transition-all select-none ${
                        m.fromMe ? "order-2" : "order-1"
                      } ${
                        m.fromMe
                          ? isDark
                            ? "bg-zinc-800/90 text-zinc-100 rounded-br-md border border-zinc-700/80 shadow-xs"
                            : "bg-zinc-100 text-zinc-900 rounded-br-md border border-zinc-300/80 shadow-xs"
                          : isDark
                            ? "bg-zinc-800/90 text-zinc-100 rounded-bl-md"
                            : "bg-zinc-100 text-zinc-900 rounded-bl-md"
                      } ${m.pending ? "opacity-60" : ""} ${m.isDeleted ? "opacity-75 italic" : ""}`}
                    >
                      {/* Reply preview header inside bubble */}
                      {m.replyTo && (
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            scrollToMessage(m.replyTo!.id);
                          }}
                          className={`mb-1.5 cursor-pointer rounded-xl px-2.5 py-1.5 text-xs border-l-2 transition active:scale-[0.99] select-none ${
                            isDark
                              ? "bg-white/10 border-white/40 text-zinc-200 hover:bg-white/15"
                              : "bg-black/5 border-black/30 text-zinc-800 hover:bg-black/10"
                          }`}
                          title="Klik untuk melihat pesan asli"
                        >
                          <p className="font-semibold text-[10.5px] truncate">
                            {m.replyTo.fromMe ? "Anda" : active.peer.name}
                          </p>
                          <p className="truncate text-[11px] opacity-80 mt-0.5">
                            {m.replyTo.isDeleted ? (
                              <span className="italic flex items-center gap-1">
                                <Ban size={10} /> Pesan ini telah dihapus
                              </span>
                            ) : (
                              cleanMarkdownSnippet(m.replyTo.body).slice(0, 80)
                            )}
                          </p>
                        </div>
                      )}

                      {/* Shared AI card header */}
                      {m.messageType === "shared_ai" && !m.isDeleted && (
                        <div
                          className={`flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase mb-1 select-none ${
                            isDark
                              ? "text-zinc-300"
                              : "text-zinc-600"
                          }`}
                        >
                          <UsickStarIcon className="w-3 h-3 shrink-0" />
                          <span>Shared from AI Chat</span>
                        </div>
                      )}

                      {/* Content */}
                      {m.isDeleted ? (
                        <div className="flex items-center gap-1.5 py-0.5 text-xs select-none">
                          <Ban size={13} className="shrink-0" />
                          <span>Pesan ini telah dihapus</span>
                        </div>
                      ) : (
                        <MessageBubbleMarkdown content={m.body} fromMe={m.fromMe} isDark={isDark} />
                      )}

                      {/* Timestamp */}
                      <div
                        className={`self-end flex items-center gap-1 text-[10px] mt-0.5 select-none ${
                          isDark ? "text-zinc-400" : "text-zinc-500"
                        }`}
                      >
                        {m.pending ? <Clock size={10} /> : formatBubbleTime(m.createdAt)}
                      </div>
                    </div>
                  </div>
                  {i === lastMineReadIndex && i === messages.length - 1 && (
                    <p className={`text-right text-[10px] mt-0.5 pr-1 ${muted}`}>Dibaca</p>
                  )}
                </div>
              );
            })}
            <div ref={bottomAnchorRef} className="h-px shrink-0" />
          </div>
        )}
      </div>

      <ChatInputBar
        isActive={isActivePeerFriend || friendsData.friends.length === 0}
        divider={divider}
        inputCls={inputCls}
        primaryBtn={primaryBtn}
        muted={muted}
        isDark={isDark}
        isKeyboardOpen={isKeyboardOpen}
        replyingTo={replyingTo}
        peerName={active.peer.name}
        onCancelReply={() => setReplyingTo(null)}
        onSendMessage={handleSendMessage}
        onFocusInput={handleFocusInput}
      />
    </div>
  ) : (
    <div className="h-full hidden md:flex flex-col items-center justify-center text-center px-6">
      <MessageCircle className={`w-12 h-12 mb-4 ${isDark ? "text-white" : "text-black"}`} strokeWidth={1.6} />
      <h2 className="text-xl font-extrabold tracking-tight">Messages</h2>
      <p className={`mt-1.5 text-sm max-w-xs ${muted}`}>Pilih percakapan atau mulai chat baru dengan teman Anda.</p>
    </div>
  );

  /* ─── Layout ──────────────────────────────────────────────────────────── */
  return (
    <div className={`relative flex flex-col h-full w-full overflow-hidden bg-transparent ${isDark ? "text-zinc-100" : "text-zinc-900"}`}>
      <div className={active ? "hidden md:block" : undefined}>{header}</div>

      <div className={`flex-1 min-h-0 flex gap-3 px-0 md:px-4 lg:px-6 pb-0 md:pb-4 ${active ? "pt-0 md:pt-[4.25rem]" : "pt-[4.25rem]"}`}>
        {/* Sidebar list container (matching custom mobile card layout, borderless above) */}
        <section
          className={`${
            active ? "hidden md:flex" : "flex"
          } flex-col w-full md:w-[380px] lg:w-[410px] shrink-0 min-h-0 md:rounded-3xl overflow-hidden border-0 md:border md:border-t-0 ${isDark ? "md:border-white/10" : "md:border-black/10"} relative`}
        >
          {/* Header row: Title on the left, Search on the right */}
          <div className="px-5 pt-4 pb-2 shrink-0">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
                Messages
              </h1>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  if (searchOpen) setSearchQuery("");
                }}
                className={`p-2 rounded-full transition-colors cursor-pointer ${
                  searchOpen
                    ? isDark
                      ? "bg-white/15 text-white"
                      : "bg-black/10 text-black"
                    : isDark
                      ? "text-zinc-400 hover:text-white hover:bg-white/10"
                      : "text-zinc-500 hover:text-black hover:bg-black/5"
                }`}
                title="Cari"
                aria-label="Cari"
              >
                <Search className="w-5 h-5 stroke-[2]" />
              </button>
            </div>

            {/* Collapsible Search Input */}
            {searchOpen && (
              <div className="mt-2.5 animate-in fade-in-0 duration-150">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tab === "chats" ? "Cari percakapan..." : "Cari teman..."}
                    className={`w-full pl-9.5 pr-8 py-2 rounded-xl text-sm outline-none transition ${inputCls}`}
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            )}

          </div>

          {/* Scrollable list area (borderless above and below) */}
          <div className="relative flex-1 min-h-0 overflow-y-auto pb-4">
            {tab === "chats" && chatsView}
            {(tab === "friends" || tab === "requests") && friendsView}
            {tab === "add" && addView}
          </div>

          {/* Liquid Glass Floating Navigation Bar at the bottom (transparent liquid glass) */}
          <nav className="w-full px-4 pt-3 pb-[max(3.25rem,calc(env(safe-area-inset-bottom)+2.25rem))] sm:pb-12 md:pb-9 z-20 select-none bg-transparent shrink-0">
            <div
              ref={navContainerRef}
              className={`relative flex items-center justify-around max-w-[290px] sm:max-w-[320px] mx-auto p-1.5 rounded-full backdrop-blur-xl transition-all duration-300 ${
                isDark
                  ? "bg-white/[0.04] border border-white/15 shadow-lg shadow-black/20"
                  : "bg-black/[0.03] border border-black/10 shadow-lg shadow-black/5"
              }`}
            >
              {/* Sliding Morph Pill Indicator */}
              <div
                className={`absolute rounded-full shadow-md pointer-events-none ${
                  isDark ? "bg-white" : "bg-[#111113]"
                } ${
                  hasRenderedPill ? "transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]" : ""
                }`}
                style={{
                  transform: `translate3d(${navPillStyle.left}px, -50%, 0)`,
                  width: `${navPillStyle.width}px`,
                  height: `${navPillStyle.height}px`,
                  opacity: navPillStyle.opacity,
                  left: 0,
                  top: "50%",
                }}
              />

              {[
                { id: "chats" as const, label: "Chat", icon: MessageSquare, badge: totalUnread },
                { id: "friends" as const, label: "Friend", icon: User, badge: requestCount },
                { id: "add" as const, label: "Tambah", icon: Plus, badge: 0 },
              ].map((item, idx) => {
                const Icon = item.icon;
                const isActive = activeNavIdx === idx;
                const isPillReady = navPillStyle.opacity > 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    ref={(el) => {
                      navTabRefs.current[idx] = el;
                    }}
                    onClick={() => {
                      setTab(item.id);
                      const tabEl = navTabRefs.current[idx];
                      const containerEl = navContainerRef.current;
                      if (tabEl && containerEl) {
                        const tabRect = tabEl.getBoundingClientRect();
                        const containerRect = containerEl.getBoundingClientRect();
                        if (tabRect.width > 0) {
                          const nextStyle = {
                            left: tabRect.left - containerRect.left,
                            width: tabRect.width,
                            height: tabRect.height,
                            opacity: 1,
                          };
                          globalMessagesNavPill = nextStyle;
                          setNavPillStyle(nextStyle);
                          setHasRenderedPill(true);
                        }
                      }
                    }}
                    className={`relative z-10 flex items-center justify-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-90 cursor-pointer ${
                      isActive
                        ? isDark
                          ? `${isPillReady ? "bg-transparent" : "bg-white"} text-black px-4 py-2`
                          : `${isPillReady ? "bg-transparent" : "bg-[#111113]"} text-white px-4 py-2`
                        : isDark
                        ? "text-[#8E8E93] hover:text-white p-2 hover:bg-white/10"
                        : "text-[#66666E] hover:text-[#111113] p-2 hover:bg-black/5"
                    }`}
                    title={item.label}
                    aria-label={item.label}
                  >
                    <Icon
                      size={isActive ? 18 : 21}
                      strokeWidth={isActive ? 2.2 : 1.9}
                      className={`transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0 ${
                        isActive
                          ? isDark
                            ? "text-black scale-105"
                            : "text-white scale-105"
                          : isDark
                          ? "text-[#8E8E93] hover:text-white scale-100"
                          : "text-[#55555A] hover:text-[#111113] scale-100"
                      }`}
                    />
                    <span
                      className={`text-[12.5px] font-semibold tracking-tight whitespace-nowrap overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isActive
                          ? "max-w-[75px] opacity-100 ml-1.5"
                          : "max-w-0 opacity-0 ml-0 pointer-events-none"
                      }`}
                    >
                      {item.label}
                    </span>

                    {/* Badge if any (sleek red notification badge like reference) */}
                    {!!item.badge && item.badge > 0 && !isActive && (
                      <span
                        className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center bg-rose-500 text-white shadow-xs ${
                          isDark ? "ring-2 ring-black/40" : "ring-2 ring-white/80"
                        }`}
                      >
                        {item.badge > 99 ? "99+" : item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>
        </section>

        {/* Chat pane */}
        <section
          ref={chatPaneRef}
          className={`${
            active ? "flex" : "hidden md:flex"
          } flex-col flex-1 min-w-0 min-h-0 md:rounded-2xl overflow-hidden ${panel} max-md:fixed max-md:inset-0 max-md:z-30 max-md:border-0 max-md:rounded-none bg-transparent`}
        >
          {chatPane}
        </section>
      </div>

      {/* ─── Mobile Long-Press Context Menu Sheet ────────────────────────── */}
      {actionMenuMsg && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in-0 duration-150"
          onClick={() => setActionMenuMsg(null)}
        >
          <div
            className={`w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl p-4 shadow-2xl border ${
              isDark
                ? "bg-zinc-900 border-white/10 text-white"
                : "bg-white border-black/10 text-zinc-900"
            } animate-in slide-in-from-bottom-6 duration-200`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center justify-between pb-3 border-b mb-3 ${divider}`}>
              <div className="min-w-0 flex-1">
                <p className={`text-[11px] font-semibold uppercase tracking-wider ${muted}`}>Opsi Pesan</p>
                <p className="text-xs truncate mt-0.5 opacity-80">
                  {actionMenuMsg.isDeleted
                    ? "Pesan ini telah dihapus"
                    : actionMenuMsg.messageType === "shared_ai"
                      ? `[AI] ${cleanMarkdownSnippet(actionMenuMsg.body).slice(0, 60)}`
                      : cleanMarkdownSnippet(actionMenuMsg.body).slice(0, 60)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionMenuMsg(null)}
                className="p-1 rounded-full hover:bg-white/10 cursor-pointer"
                aria-label="Tutup"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => handleStartReply(actionMenuMsg)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${hoverRow}`}
              >
                <Reply size={16} /> Balas
              </button>
              <button
                type="button"
                onClick={() => handleCopyMessage(actionMenuMsg)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${hoverRow}`}
              >
                <Copy size={16} /> Salin Teks
              </button>
              {actionMenuMsg.fromMe && !actionMenuMsg.isDeleted && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteConfirmMsg(actionMenuMsg);
                    setActionMenuMsg(null);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${hoverRow}`}
                >
                  <Trash2 size={16} /> Hapus untuk Semua Orang
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── Delete For Everyone Confirmation Modal ──────────────────────── */}
      {deleteConfirmMsg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in-0 duration-150"
          onClick={() => setDeleteConfirmMsg(null)}
        >
          <div
            className={`w-full max-w-sm rounded-2xl p-5 shadow-2xl border ${
              isDark
                ? "bg-zinc-900 border-white/10 text-white"
                : "bg-white border-black/10 text-zinc-900"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex items-center gap-3 mb-3 ${isDark ? "text-zinc-100" : "text-zinc-900"}`}>
              <div className={`p-2.5 rounded-full ${isDark ? "bg-white/10 text-zinc-200" : "bg-black/5 text-zinc-700"}`}>
                <Trash2 size={20} />
              </div>
              <h3 className="text-base font-bold">Hapus untuk semua orang?</h3>
            </div>
            <p className={`text-xs leading-relaxed ${muted}`}>
              Pesan ini akan dihapus untuk Anda dan semua orang di percakapan ini. Isi teks pesan akan dihapus permanen dari server dan tidak dapat dipulihkan.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmMsg(null)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${ghostBtn}`}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => handleDeleteForEveryone(deleteConfirmMsg)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer shadow-sm"
              >
                Hapus untuk Semua Orang
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none absolute bottom-24 md:bottom-8 inset-x-0 flex justify-center z-40 px-4">
          <div
            role="status"
            className={`pointer-events-auto px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg animate-in fade-in-0 duration-200 ${
              toast.kind === "error"
                ? "bg-red-500/15 border border-red-500/30 text-red-400 backdrop-blur-md"
                : isDark
                  ? "bg-zinc-900/90 border border-white/10 text-zinc-100 backdrop-blur-md"
                  : "bg-white/95 border border-black/10 text-zinc-900 backdrop-blur-md"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {activeCall && (
        <WebRTCCallModal
          isDark={isDark}
          isOpen={true}
          callType={activeCall.callType}
          mode={activeCall.mode}
          peerUser={activeCall.peerUser}
          callStatus={activeCall.status}
          statusMessage={activeCall.statusMessage}
          callId={activeCall.callId}
          isCaller={activeCall.isCaller}
          iceServers={activeCall.iceServers}
          incomingSignals={activeCall.webrtcSignals}
          onSendWebRTCSignal={sendWebRTCSignal}
          onAcceptCall={acceptCall}
          onRejectCall={rejectCall}
          onEndCall={endCall}
          onConnected={handleCallConnected}
          onConnectionFailed={handleCallFailed}
        />
      )}
    </div>
  );
}

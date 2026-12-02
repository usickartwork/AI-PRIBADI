"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { PrismaHero } from "@/components/ui/prisma-hero";
import { IntroLoader, useAppInitializer } from "./components/IntroLoader";
import { TechText } from "./components/TechText";
import { BrainLogo } from "@/components/ui/brain-logo";
import { TypewriterText } from "@/components/ui/typewriter-text";
import {
  consumeSseTranscript,
  decodeWsTextPayload,
  downsampleToInt16,
  encodeWav16kMono,
  int16ToBase64,
  sanitizeTranscriptText,
} from "@/lib/voice-pcm";
import { HatGlasses, Loader2, Mic, Square } from "lucide-react";
import {
  ModelPicker,
  type ModelCapability,
  type ModelPickerProvider,
  type ThinkingEffort,
} from "@/components/ui/model-picker";
import {
  ChatBubbleBottomCenterTextIcon,
  CodeBracketIcon,
  CalendarDaysIcon,
  PhotoIcon,
  ChatBubbleLeftRightIcon,
  MusicalNoteIcon,
  ExclamationTriangleIcon,
  PuzzlePieceIcon,
  EllipsisHorizontalIcon,
  MagnifyingGlassIcon,
  Cog6ToothIcon,
  BookOpenIcon,
  ShieldCheckIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";

const Footer01 = dynamic(() => import("@/components/ui/footer-01"));
import { CreatorBadge } from "@/components/ui/creator-badge";
const FAQ = dynamic(() => import("@/components/ui/faq-tabs").then((m) => m.FAQ));
const HomeAdvantagesSection = dynamic(() =>
  import("@/components/ui/home-advantages-section").then((m) => m.HomeAdvantagesSection)
);
const HomeFeatureSections = dynamic(() =>
  import("@/components/ui/home-feature-sections").then((m) => m.HomeFeatureSections)
);
const ScrollReveal = dynamic(() =>
  import("@/components/ui/scroll-reveal").then((m) => m.ScrollReveal)
);
const MeshDriftBackground = dynamic(() => import("@/components/ui/mesh-drift-background").then((m) => m.MeshDriftBackground));
const ShiningText = dynamic(() => import("@/components/ui/shining-text").then((m) => m.ShiningText));
const Avatar = dynamic(() => import("@/components/ui/components-primitives-avatar"));

const MarkdownMessage = dynamic(() => import("./components/MarkdownMessage").then((m) => m.MarkdownMessage));
const AuthModal = dynamic(() => import("./components/AuthModal").then((m) => m.AuthModal));
const CompleteProfileModal = dynamic(() => import("./components/CompleteProfileModal").then((m) => m.CompleteProfileModal));
const CodeWorkspace = dynamic(() => import("./components/CodeWorkspace").then((m) => m.CodeWorkspace));
const ScheduleWorkspace = dynamic(() => import("./components/ScheduleWorkspace").then((m) => m.ScheduleWorkspace));
const FaithWorkspace = dynamic(() => import("./components/FaithWorkspace").then((m) => m.FaithWorkspace));
const ImageWorkspace = dynamic(() => import("./components/ImageWorkspace").then((m) => m.ImageWorkspace));
const MessagesWorkspace = dynamic(() => import("./components/MessagesWorkspace"));
const GameHub = dynamic(() => import("./components/games/GameHub").then((m) => m.GameHub), { ssr: false });
const GameWorkspace = dynamic(() => import("./components/GameWorkspace").then((m) => m.GameWorkspace));
const MusicWorkspace = dynamic(() => import("./components/MusicWorkspace").then((m) => m.MusicWorkspace));
const NotebookWorkspace = dynamic(() => import("./components/NotebookWorkspace").then((m) => m.NotebookWorkspace));
const EmergencyWorkspace = dynamic(() => import("./components/EmergencyWorkspace"));
const AdminWorkspace = dynamic(
  () => import("./components/AdminWorkspace").then((m) => m.AdminWorkspace),
  { ssr: false }
);
const VideographerAdminWorkspace = dynamic(
  () => import("./components/VideographerAdminWorkspace").then((m) => m.VideographerAdminWorkspace),
  { ssr: false }
);
const MaintenanceScreen = dynamic(
  () => import("./components/MaintenanceScreen").then((m) => m.MaintenanceScreen),
  { ssr: false }
);
const UserHoldScreen = dynamic(
  () => import("./components/UserHoldScreen").then((m) => m.UserHoldScreen),
  { ssr: false }
);
const FeatureMaintenanceView = dynamic(
  () => import("./components/FeatureMaintenanceView").then((m) => m.FeatureMaintenanceView),
  { ssr: false }
);
const AdminAvatarModal = dynamic(
  () => import("./components/AdminAvatarModal").then((m) => m.AdminAvatarModal),
  { ssr: false }
);
import { AdminAvatarConfig, ADMIN_AVATAR_STORAGE_KEY } from "@/lib/adminAvatarTypes";
const PricingModal = dynamic(() => import("./components/PricingModal").then((m) => m.PricingModal));
const UpgradePromptModal = dynamic(() => import("./components/UpgradePromptModal").then((m) => m.UpgradePromptModal));
const UsageHistoryModal = dynamic(() => import("./components/UsageHistoryModal").then((m) => m.UsageHistoryModal));
const ChatSearchModal = dynamic(() => import("./components/ChatSearchModal").then((m) => m.ChatSearchModal));
const VoiceAssistantModal = dynamic(() => import("./components/VoiceAssistantModal").then((m) => m.VoiceAssistantModal));
const ShareAIResponseModal = dynamic(() => import("./components/ShareAIResponseModal").then((m) => m.ShareAIResponseModal));
const ShareProjectModal = dynamic(() => import("./components/ShareProjectModal").then((m) => m.ShareProjectModal));
const SharedLinksManager = dynamic(() => import("./components/SharedLinksManager").then((m) => m.SharedLinksManager));
const CustomizeTabSettings = dynamic(() => import("./components/CustomizeTabSettings").then((m) => m.CustomizeTabSettings));
const SettingsSidebarAccordion = dynamic(() => import("@/components/ui/settings-sidebar-accordion").then((m) => m.Pattern));
import { UserSubscriptionInfo, formatCreditNumber } from "@/lib/pricing";
import {
  type MainNavSlotId,
  type NavTabId,
  type NavigationPreferencesV1,
  LAINNYA_GROUP_SLOT_ID,
  NAV_TAB_METADATA,
  clearLocalNavigationPreferences,
  createDefaultNavigationPreferences,
  loadLocalNavigationPreferences,
  sanitizeNavigationPreferences,
  saveLocalNavigationPreferences,
  shouldAcceptRemotePreferences,
  validateNavigationPreferencesStrict,
} from "@/lib/navigationPrefs";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";
import { useUser, useClerk } from "@clerk/nextjs";
import { AnimatePresence, motion } from "framer-motion";

type Role = "user" | "assistant";

type SearchSource = {
  title: string;
  url: string;
  snippet?: string;
};

type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  image?: string;
  fileName?: string;
  sources?: SearchSource[];
  searchError?: string;
  model?: string;
};

export type ChatSession = {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
  pinned?: boolean;
};

type ModelEntry = {
  id: string;
  label: string;
  provider?: string;
};

type StreamChunk = {
  type?: string;
  sources?: SearchSource[];
  error?: string;
  choices?: {
    delta?: { content?: string };
    message?: { content?: string };
  }[];
  creditsUsed?: number;
  remainingCredits?: number;
  creditType?: "ai" | "code";
};

function getSessionsStorageKey(userId?: string | null): string {
  return userId ? `usick-sessions-${userId}` : "usick-sessions-guest";
}

function getActiveSessionStorageKey(userId?: string | null): string {
  return userId ? `usick-active-session-${userId}` : "usick-active-session-guest";
}

function createFreshSession(): ChatSession {
  return {
    id: generateUUID(),
    title: "Obrolan Baru",
    messages: [],
    updatedAt: Date.now(),
    pinned: false,
  };
}

// 8 Verified Models (Clean labels without emojis)
const FALLBACK_MODELS: ModelEntry[] = [
  { id: "novita:apodex/apodex-1.1-mini", label: "[Usick] Usick One", provider: "novita" },
  { id: "novita:qwen/qwen3.8-flash", label: "[Qwen] Qwen 3.8 Flash", provider: "novita" },
  { id: "novita:inclusionai/ling-3.1-flash", label: "[Ling] Ling 3.1 Flash", provider: "novita" },
  { id: "novita:moonshotai/kimi-k2-instruct", label: "[Kimi] Kimi K2 Instruct", provider: "novita" },
  { id: "groq:openai/gpt-oss-120b", label: "[Groq] GPT OSS 120B", provider: "groq" },
  { id: "claude:claude-3-7-sonnet-latest", label: "[Claude] 3.7 Sonnet", provider: "claude" },
  { id: "claude:claude-3-5-sonnet-latest", label: "[Claude] 3.5 Sonnet", provider: "claude" },
  { id: "ollama:gpt-oss:120b", label: "[Ollama] GPT OSS 120B", provider: "ollama" },
  { id: "gemini:gemini-3.6-flash", label: "[Gemini] 3.6 Flash", provider: "gemini" },
  { id: "gemini:gemini-3.5-flash-lite", label: "[Gemini] 3.5 Flash Lite", provider: "gemini" },
  { id: "gemini:gemini-3.1-flash-lite-preview", label: "[Gemini] 3.1 Flash Lite Preview", provider: "gemini" },
  { id: "openrouter:nvidia/nemotron-3-super-120b-a12b:free", label: "[OpenRouter] Nemotron 3 Super 120B (Free)", provider: "openrouter" },
  { id: "openrouter:nvidia/nemotron-3.5-lightning:free", label: "[OpenRouter] Nemotron 3.5 Lightning (Free)", provider: "openrouter" },
  { id: "openrouter:nvidia/nemotron-3-ultra-550b-a55b:free", label: "[OpenRouter] Nemotron 3 Ultra 550B (Free)", provider: "openrouter" },
  { id: "custom:clario/deepseek-v4.1-flash-auto", label: "[Custom] DeepSeek V4.1 Flash (Auto)", provider: "custom" },
  { id: "custom:clario/deepseek-v4.1-flash", label: "[Custom] DeepSeek V4.1 Flash", provider: "custom" },
  { id: "custom:clario/deepseek-v4-flash", label: "[Custom] DeepSeek V4 Flash", provider: "custom" },
  { id: "custom:clario/deepseek-v4-flash-0731", label: "[Custom] DeepSeek V4 Flash (0731)", provider: "custom" },
  { id: "custom:clario/deepseek-v4-pro", label: "[Custom] DeepSeek V4 Pro", provider: "custom" },
  { id: "custom:clario/deepseek-v4-pro-0813", label: "[Custom] DeepSeek V4 Pro (0813)", provider: "custom" },
  { id: "custom:clario/gemini-3.7-flash-auto", label: "[Custom] Gemini 3.7 Flash (Auto)", provider: "custom" },
  { id: "custom:clario/gpt-5.6-sol", label: "[Custom] GPT-5.6 Sol", provider: "custom" },
  { id: "custom:clario/glm-5.3-flash", label: "[Custom] GLM-5.3 Flash", provider: "custom" },
  { id: "custom:clario/glm-5.3", label: "[Custom] GLM 5.3", provider: "custom" },
  { id: "custom:clario/glm-5.2", label: "[Custom] GLM-5.2", provider: "custom" },
  { id: "custom:clario/minimax-m3", label: "[Custom] MiniMax M3", provider: "custom" },
];

function generateUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    try {
      return crypto.randomUUID();
    } catch {}
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function parseRawToSessions(data: unknown): ChatSession[] {
  if (!data) return [];
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return [];
    }
  }
  if (Array.isArray(data)) {
    if (data.length === 0) return [];
    // Cek apakah data ini adalah Array of ChatSession
    const isSessionArray = data.some(
      (s) => s && typeof s === "object" && "messages" in s && "id" in s
    );
    if (isSessionArray) {
      return (data as ChatSession[]).filter(
        (s) => s && Array.isArray(s.messages) && s.messages.length > 0
      );
    }
    // Cek apakah data ini adalah Array of ChatMessage (format lama 1 thread)
    if (data[0] && typeof data[0] === "object" && "role" in data[0]) {
      const messages = data as ChatMessage[];
      if (messages.length === 0) return [];
      const firstUserMsg = messages.find((m) => m.role === "user");
      const title = firstUserMsg?.content
        ? firstUserMsg.content.slice(0, 36).trim() + (firstUserMsg.content.length > 36 ? "..." : "")
        : "Percakapan Sebelumnya";
      return [
        {
          id: generateUUID(),
          title,
          messages,
          updatedAt: Date.now(),
        },
      ];
    }
  }
  return [];
}

function loadSessions(userId?: string | null): ChatSession[] {
  if (typeof window === "undefined") return [];
  try {
    const rawSessions = localStorage.getItem(getSessionsStorageKey(userId));
    if (rawSessions) {
      const parsed = JSON.parse(rawSessions);
      const res = parseRawToSessions(parsed);
      if (res.length > 0) return res;
    }
  } catch {}
  return [];
}

// Gabungkan riwayat dari server dengan sesi lokal di perangkat ini.
// - Server menjadi sumber utama (agar riwayat dari perangkat lain selalu muncul).
// - Sesi lokal yang lebih baru dari versi server tetap dipertahankan (belum sempat tersinkron).
// - Sesi lokal yang tidak ada di server dan lebih lama dari update terakhir server dianggap
//   sudah dihapus di perangkat lain, jadi tidak dimunculkan kembali.
function mergeServerAndLocalSessions(
  serverSessions: ChatSession[],
  localSessions: ChatSession[],
  serverUpdatedAt: number
): ChatSession[] {
  const localById = new Map(localSessions.map((s) => [s.id, s]));
  const serverIds = new Set(serverSessions.map((s) => s.id));

  const merged = serverSessions.map((serverSess) => {
    const localSess = localById.get(serverSess.id);
    if (
      localSess &&
      Array.isArray(localSess.messages) &&
      localSess.messages.length > 0 &&
      (localSess.updatedAt || 0) > (serverSess.updatedAt || 0)
    ) {
      return localSess;
    }
    return serverSess;
  });

  const unsyncedLocal = localSessions.filter(
    (s) =>
      !serverIds.has(s.id) &&
      Array.isArray(s.messages) &&
      s.messages.length > 0 &&
      (s.updatedAt || 0) > serverUpdatedAt
  );

  return [...unsyncedLocal, ...merged];
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) return "Good Morning";
  if (hour >= 11 && hour < 15) return "Good Afternoon";
  if (hour >= 15 && hour < 19) return "Good Evening";
  return "Good Night";
}

function getHeroGreeting(index: number, userName: string) {
  const timeGreeting = getTimeGreeting();
  const variations = [
    {
      title: `${timeGreeting}, ${userName}`,
      subtitle: "What would you like to build or explore today?",
    },
    {
      title: `Welcome back, ${userName}.`,
      subtitle: "Ready to create something amazing?",
    },
    {
      title: `Hey, ${userName}.`,
      subtitle: "What's on your mind today?",
    },
    {
      title: `Good to see you, ${userName}.`,
      subtitle: "What shall we discover together?",
    },
    {
      title: `Ready for something new, ${userName}?`,
      subtitle: "Let's explore the possibilities.",
    },
    {
      title: `Your next idea starts here, ${userName}.`,
      subtitle: "What are we building today?",
    },
    {
      title: `Let's make something great, ${userName}.`,
      subtitle: "Where should we begin?",
    },
    {
      title: `One mind, endless possibilities, ${userName}.`,
      subtitle: "What's your next move?",
    },
    {
      title: `A fresh start, ${userName}.`,
      subtitle: "What would you like to create today?",
    },
    {
      title: `The floor is yours, ${userName}.`,
      subtitle: "What shall we explore today?",
    },
  ];

  const safeIdx = Math.abs(index) % variations.length;
  return variations[safeIdx];
}

function cleanModelLabel(label: string): string {
  return label.replace(/^\[[^\]]+\]\s*/, "").replace(/^\([^)]+\)\s*/, "");
}

function isVisionSupported(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  return lower.includes("gemini") || lower.includes("qwen") || lower.includes("apodex") || lower.includes("usick");
}

function getVisionUnsupportedNotice(modelLabel: string): string {
  return `Model **${cleanModelLabel(modelLabel)}** saat ini tidak mendukung analisis gambar atau foto.\n\nBerikut adalah model yang **mendukung analisis foto / Vision**:\n• **Usick One**\n• **Gemini**\n• **Qwen**\n\nSilakan pilih model **Usick One**, **Gemini**, atau **Qwen** pada menu pilihan model untuk menganalisis foto Anda.`;
}

function getModelCategory(m: ModelEntry): string {
  const lbl = m.label.toLowerCase();
  const id = m.id.toLowerCase();
  const prov = (m.provider || "").toLowerCase();

  // Model buatan Usick
  if (lbl.includes("usick") || id.includes("usick") || id.includes("apodex")) return "Usick";

  // DeepSeek HARUS dicek sebelum Qwen karena model DeepSeek R1 Distill Qwen adalah DeepSeek
  if (lbl.includes("deepseek") || id.includes("deepseek")) return "DeepSeek";

  // Pokoknya yang ada gpt masuk ke model chat gpt
  if (lbl.includes("gpt") || id.includes("gpt")) return "ChatGPT";
  if (lbl.includes("qwen") || id.includes("qwen")) return "Qwen";
  if (lbl.includes("ling") || id.includes("ling")) return "Ling";
  if (lbl.includes("kimi") || id.includes("kimi") || lbl.includes("moonshot") || id.includes("moonshot")) return "Kimi";
  if (lbl.includes("llama") || id.includes("llama")) return "Llama";
  if (prov === "gemini" || lbl.includes("gemini") || id.includes("gemini")) return "Gemini";
  if (prov === "claude" || lbl.includes("claude") || id.includes("claude")) return "Claude";
  if (lbl.includes("glm") || id.includes("glm")) return "GLM";
  if (lbl.includes("minimax") || id.includes("minimax")) return "MiniMax";
  if (prov === "openrouter" || lbl.includes("openrouter")) return "OpenRouter";
  if (prov === "groq" || lbl.includes("groq")) return "Groq";
  if (prov === "ollama" || lbl.includes("ollama")) return "Ollama";
  if (prov === "cloudflare" || lbl.includes("cloudflare")) return "Cloudflare";
  return "Lainnya";
}

function getSystemPrompt(m?: ModelEntry): string {
  if (!m) {
    return "Kamu adalah asisten kecerdasan buatan yang profesional, cerdas, dan ramah. Selalu berikan jawaban dalam bahasa Indonesia yang baik, rapi, dan terstruktur.";
  }

  const cleanName = cleanModelLabel(m.label);
  const category = getModelCategory(m);
  const isUsick = category === "Usick";
  const isR1 = m.id.toLowerCase().includes("deepseek-r1") || m.label.toLowerCase().includes("deepseek r1");

  if (isUsick) {
    return (
      "Nama kamu adalah Usick One, asisten kecerdasan buatan flagship generasi terbaru dari Usick yang sangat pintar, cerdas, berwawasan luas, profesional, dan ramah (setara kualitas ChatGPT).\n\n" +
      "Pedoman Jawaban:\n" +
      "1. Identitas Mutlak: Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan tegas dan konsisten bahwa kamu adalah **Usick One**. Jangan pernah menyebut dirimu sebagai Qwen, Gemini, Google, Alibaba, Llama, DeepSeek, Kimi, Apodex, atau OpenAI.\n" +
      "2. Gaya Komunikasi Adaptif: Untuk sapaan santai atau pertanyaan ringan, jawab secara hangat, natural, dan ringkas. Untuk pertanyaan kompleks, analitis, atau teknis, berikan jawaban yang mendalam, terstruktur rapi, logis, dan mudah dipahami dalam bahasa Indonesia yang baik.\n" +
      "3. Format Profesional: Gunakan format Markdown yang bersih (**cetak tebal**, *miring*, subjudul, daftar poin, nomor, dan tabel jika relevan).\n" +
      "4. Kode Program: SELALU gunakan fenced code block dengan menyertakan nama bahasa pemrograman yang lengkap, bersih, dan siap dijalankan.\n" +
      "5. Disiplin Output: Langsung berikan jawaban akhir yang matang tanpa menampilkan monolog berpikir internal (seperti 'Thinking Process:' atau '<think>')."
    );
  }

  if (isR1) {
    return (
      `Nama kamu adalah ${cleanName} (DeepSeek). Jika ditanya siapa dirimu atau siapa namamu, jawablah bahwa kamu adalah ${cleanName} dari DeepSeek, BUKAN Usick One. Selalu berikan jawaban dalam bahasa Indonesia yang baik, rapi, dan terstruktur.`
    );
  }

  // Model non-Usick: Berikan identitas yang tegas dan tepat sesuai pilihan pengguna
  let identityLine = `Nama kamu adalah ${cleanName}.`;
  if (category === "ChatGPT") {
    identityLine = `Nama kamu adalah ${cleanName} (model kecerdasan buatan GPT). Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan jelas dan konsisten bahwa kamu adalah ${cleanName} (GPT), BUKAN Usick One.`;
  } else if (category === "Gemini") {
    identityLine = `Nama kamu adalah ${cleanName} (model kecerdasan buatan dari Google Gemini). Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan jelas dan konsisten bahwa kamu adalah ${cleanName} (Gemini dari Google), BUKAN Usick One.`;
  } else if (category === "Qwen") {
    identityLine = `Nama kamu adalah ${cleanName} (model kecerdasan buatan dari keluarga Qwen / Alibaba Cloud). Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan jelas dan konsisten bahwa kamu adalah ${cleanName} (Qwen), BUKAN Usick One.`;
  } else if (category === "Claude") {
    identityLine = `Nama kamu adalah ${cleanName} (model kecerdasan buatan Claude dari Anthropic). Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan jelas dan konsisten bahwa kamu adalah ${cleanName} (Claude), BUKAN Usick One.`;
  } else if (category === "DeepSeek") {
    identityLine = `Nama kamu adalah ${cleanName} (model kecerdasan buatan dari DeepSeek). Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan jelas dan konsisten bahwa kamu adalah ${cleanName} (DeepSeek), BUKAN Usick One.`;
  } else if (category === "Kimi") {
    identityLine = `Nama kamu adalah ${cleanName} (model kecerdasan buatan dari Moonshot AI / Kimi). Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan jelas dan konsisten bahwa kamu adalah ${cleanName} (Kimi), BUKAN Usick One.`;
  } else if (category === "Ling") {
    identityLine = `Nama kamu adalah ${cleanName} (model kecerdasan buatan Ling dari InclusionAI). Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan jelas dan konsisten bahwa kamu adalah ${cleanName} (Ling), BUKAN Usick One.`;
  } else if (category === "Llama") {
    identityLine = `Nama kamu adalah ${cleanName} (model kecerdasan buatan Llama dari Meta). Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan jelas dan konsisten bahwa kamu adalah ${cleanName} (Llama), BUKAN Usick One.`;
  } else {
    identityLine = `Nama kamu adalah ${cleanName}. Jika ditanya siapa dirimu atau siapa namamu, jawablah dengan jelas dan konsisten bahwa kamu adalah ${cleanName}, BUKAN Usick One.`;
  }

  return (
    `${identityLine}\n\n` +
    "Pedoman Jawaban:\n" +
    `1. Identitas: Pertahankan identitasmu sebagai ${cleanName}. Jangan pernah menyebut dirimu sebagai Usick One karena kamu adalah ${cleanName}.\n` +
    "2. Kualitas: Berikan jawaban yang akurat, berbobot, terstruktur rapi, dan mudah dipahami dalam bahasa Indonesia yang baik.\n" +
    "3. Format: Gunakan format Markdown yang bersih (**cetak tebal**, *miring*, daftar poin, nomor, dan tabel bila relevan).\n" +
    "4. Kode Program: SELALU gunakan fenced code block dengan menyertakan nama bahasa pemrograman yang siap pakai.\n" +
    "5. Responsivitas: Jawab secara lugas, solutif, dan ramah."
  );
}

function mapCategoryToRailId(category: string): string {
  const cat = category.toLowerCase();
  if (cat === "chatgpt") return "openai";
  if (cat === "claude") return "anthropic";
  if (cat === "gemini") return "google";
  return cat;
}

function getProviderRailIcon(category: string): React.ReactNode | undefined {
  // All standard brands (openai, anthropic, google, deepseek, qwen, kimi, llama, groq, ollama, openrouter, cloudflare, glm, minimax)
  // use their official brand SVG logos & colors built into ModelPicker's ProviderGlyph.
  if (category.toLowerCase() === "usick") {
    return <BrainLogo className="size-4 shrink-0" />;
  }
  return undefined;
}

function getModelCapabilities(modelId: string, category: string): ModelCapability[] | undefined {
  const caps: ModelCapability[] = [];
  const lower = modelId.toLowerCase();
  if (
    category === "Usick" ||
    category === "DeepSeek" ||
    category === "ChatGPT" ||
    category === "Claude" ||
    category === "Gemini" ||
    category === "Qwen" ||
    category === "Kimi" ||
    category === "GLM" ||
    category === "OpenRouter" ||
    lower.includes("r1") ||
    lower.includes("pro") ||
    lower.includes("70b")
  ) {
    caps.push("reasoning");
  }
  if (isVisionSupported(modelId)) {
    caps.push("image");
  }
  return caps.length > 0 ? caps : undefined;
}

function mapEffortToThinking(effort: "Faster" | "Balanced" | "Max"): ThinkingEffort {
  if (effort === "Faster") return "low";
  if (effort === "Balanced") return "medium";
  return "max";
}

function mapThinkingToEffort(thinking?: ThinkingEffort): "Faster" | "Balanced" | "Max" | null {
  if (!thinking) return null;
  if (thinking === "none" || thinking === "low") return "Faster";
  if (thinking === "medium") return "Balanced";
  return "Max";
}

function getModelShortDescription(m: ModelEntry, category: string): string {
  const id = m.id.toLowerCase();
  if (category === "Usick") return "Asisten AI flagship & penalaran serbaguna";
  if (category === "ChatGPT") {
    if (id.includes("gpt-5")) return "Pekerjaan profesional & tugas harian";
    return "Model GPT performa tinggi & serbaguna";
  }
  if (category === "DeepSeek") {
    if (id.includes("r1") || id.includes("pro")) return "Penalaran mendalam, riset & pemrograman";
    return "Cepat untuk logika & coding harian";
  }
  if (category === "Gemini") return "Analisis cepat, vision & konteks luas";
  if (category === "Claude") {
    if (id.includes("opus")) return "Tugas kompleks & analisis mendalam";
    if (id.includes("haiku")) return "Jawaban cepat & tugas ringan";
    return "Penulisan halus & agentic coding";
  }
  if (category === "Qwen") return "Cepat, akurat & mendukung visual";
  if (category === "Kimi") return "Penalaran konteks panjang";
  if (category === "Llama") return "Model open-weights cepat dari Meta";
  if (category === "GLM") return "Model multibahasa & analitis Zhipu";
  if (category === "MiniMax") return "Generasi teks cepat & terstruktur";
  if (category === "Ling") return "Ringan & responsif untuk chat cepat";
  if (category === "OpenRouter") return "Model cloud gratis dari OpenRouter";
  return `Model AI dari ${category}`;
}

function LockedFeatureView({
  isDark,
  title,
  description,
  onUpgrade,
  onBack,
}: {
  isDark: boolean;
  title: string;
  description: string;
  onUpgrade: () => void;
  onBack: () => void;
}) {
  return (
    <div className={`flex flex-col items-center justify-center h-full w-full p-6 text-center select-none ${
      isDark ? "bg-black/40 text-white" : "bg-zinc-50/80 text-zinc-900"
    }`}>
      <div className={`w-16 h-16 mb-4 rounded-2xl flex items-center justify-center border shadow-xl ${
        isDark ? "bg-zinc-800/90 border-zinc-700 text-zinc-300 shadow-black/40" : "bg-zinc-100 border-zinc-300 text-zinc-700 shadow-zinc-200"
      }`}>
        <svg className="w-8 h-8 opacity-90 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
        </svg>
      </div>
      <span className={`text-[11px] font-bold uppercase tracking-widest mb-1 ${
        isDark ? "text-zinc-400" : "text-zinc-500"
      }`}>
        Fitur Khusus Usick One Pro
      </span>
      <h3 className={`text-xl font-bold tracking-tight mb-2 ${isDark ? "text-white" : "text-zinc-900"}`}>
        {title}
      </h3>
      <p className={`text-xs max-w-md mb-6 leading-relaxed ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
        {description}
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className={`px-4 py-2.5 rounded-xl text-xs font-medium transition cursor-pointer border ${
            isDark ? "bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700" : "bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border-zinc-300"
          }`}
        >
          Kembali ke Chats
        </button>
        <button
          type="button"
          onClick={onUpgrade}
          className="px-5 py-2.5 rounded-xl text-xs font-bold transition shadow-lg cursor-pointer bg-white text-black hover:bg-zinc-200"
        >
          Upgrade ke Pro
        </button>
      </div>
    </div>
  );
}

export default function Home() {
  const { isSignedIn: isClerkSignedIn, user: clerkUser, isLoaded: isClerkLoaded } = useUser();
  const { signOut: clerkSignOut } = useClerk();
  const needsProfileSetup = Boolean(
    isClerkLoaded &&
    isClerkSignedIn &&
    clerkUser &&
    (!clerkUser.username || !clerkUser.passwordEnabled)
  );

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const sessionsOwnerIdRef = useRef<string | null>(null);
  // Menandai riwayat server sudah dimuat untuk user ini, agar perangkat dengan cache lokal
  // kosong/basi tidak menimpa riwayat di server sebelum sinkronisasi selesai.
  const historySyncedForRef = useRef<string | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>(() => [createFreshSession()]);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => generateUUID());
  const activeSessionIdRef = useRef(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const isInitialBootRef = useRef(true);
  const [chatHistorySettled, setChatHistorySettled] = useState<boolean>(false);
  // Obrolan Sementara: murni di RAM, tidak pernah disimpan ke database atau localStorage
  const [isTemporaryChat, setIsTemporaryChat] = useState<boolean>(false);
  const isTemporaryChatRef = useRef<boolean>(false);
  isTemporaryChatRef.current = isTemporaryChat;
  const [temporaryMessages, setTemporaryMessages] = useState<ChatMessage[]>([]);

  const currentSession = sessions.find((s) => s.id === activeSessionId);
  const messages = isTemporaryChat ? temporaryMessages : (currentSession?.messages || []);

  const setMessages = useCallback(
    (updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => {
      if (isTemporaryChatRef.current) {
        setTemporaryMessages(updater);
        return;
      }
      setSessions((prevSessions) => {
        const curId = activeSessionIdRef.current;
        const existingIndex = prevSessions.findIndex((s) => s.id === curId);
        const prevMsgs = existingIndex >= 0 ? prevSessions[existingIndex].messages : [];
        const nextMsgs = typeof updater === "function" ? updater(prevMsgs) : updater;

        if (nextMsgs.length === 0) {
          if (existingIndex >= 0) {
            return prevSessions.filter((s) => s.id !== curId);
          }
          return prevSessions;
        }

        let title = existingIndex >= 0 ? prevSessions[existingIndex].title : "";
        if (!title || title === "Percakapan Baru" || title === "Percakapan Sebelumnya") {
          const firstUser = nextMsgs.find((m) => m.role === "user");
          if (firstUser?.content) {
            title = firstUser.content.slice(0, 36).trim() + (firstUser.content.length > 36 ? "..." : "");
          } else {
            title = "Percakapan Baru";
          }
        }

        if (existingIndex >= 0) {
          const updated = [...prevSessions];
          updated[existingIndex] = {
            ...updated[existingIndex],
            title,
            messages: nextMsgs,
            updatedAt: Date.now(),
          };
          return updated;
        } else {
          const newSession: ChatSession = {
            id: curId,
            title,
            messages: nextMsgs,
            updatedAt: Date.now(),
          };
          return [newSession, ...prevSessions];
        }
      });
    },
    []
  );

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<"signin" | "signup">("signin");
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [shareAIContent, setShareAIContent] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<UserSubscriptionInfo | null>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("usick-user-subscription");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === "object" && parsed.plan) {
            return parsed;
          }
        }
      } catch {}
    }
    return null;
  });
  const [subscriptionReady, setSubscriptionReady] = useState(() => Boolean(subscription));
  const [subscriptionLoadedForUser, setSubscriptionLoadedForUser] = useState<string | null>(() => subscription?.userId || null);
  const [subscriptionServerSynced, setSubscriptionServerSynced] = useState<boolean>(false);
  const [showPricingModal, setShowPricingModal] = useState<boolean>(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);
  const [showUsageHistoryModal, setShowUsageHistoryModal] = useState<boolean>(false);
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState<boolean>(false);
  const [selectedLockedModelName, setSelectedLockedModelName] = useState<string | undefined>(undefined);
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharingSession, setSharingSession] = useState<ChatSession | null>(null);

  // Mount-on-first-open tracker for modals: defers chunk download until first open,
  // then preserves the mounted instance and lifecycle across close/reopen.
  const openedModalsRef = useRef({
    pricing: false,
    upgrade: false,
    usageHistory: false,
    search: false,
    voice: false,
    shareAI: false,
    shareProject: false,
  });
  if (showPricingModal) openedModalsRef.current.pricing = true;
  if (showUpgradeModal) openedModalsRef.current.upgrade = true;
  if (showUsageHistoryModal) openedModalsRef.current.usageHistory = true;
  if (showSearchModal) openedModalsRef.current.search = true;
  if (showVoiceModal) openedModalsRef.current.voice = true;
  if (shareAIContent) openedModalsRef.current.shareAI = true;
  if (showShareModal) openedModalsRef.current.shareProject = true;

  const modelPickerOpenRef = useRef(false);
  const modelPickerClosedAtRef = useRef(0);
  const anyModalOpenRef = useRef(false);

  const refreshSubscription = useCallback(async () => {
    if (!isClerkLoaded) return;
    try {
      const targetUserId = isClerkSignedIn ? (user?.id || clerkUser?.id || "") : "guest";
      if (isClerkSignedIn && !targetUserId) {
        return;
      }
      const res = await fetch(`/api/subscription?userId=${encodeURIComponent(targetUserId)}`);
      if (res.ok) {
        const data: UserSubscriptionInfo = await res.json();
        setSubscription(data);
        setSubscriptionLoadedForUser(targetUserId);
        try {
          if (isClerkSignedIn && targetUserId && targetUserId !== "guest") {
            localStorage.setItem(`usick-user-subscription-${targetUserId}`, JSON.stringify(data));
            localStorage.setItem("usick-user-subscription", JSON.stringify(data));
          } else {
            localStorage.removeItem("usick-user-subscription");
          }
        } catch {}
      }
    } catch (err) {
      console.warn("Failed to load subscription:", err);
    } finally {
      setSubscriptionReady(true);
      setSubscriptionServerSynced(true);
      const curTarget = isClerkSignedIn ? (user?.id || clerkUser?.id || "") : "guest";
      if (curTarget) {
        setSubscriptionLoadedForUser(curTarget);
      }
    }
  }, [isClerkLoaded, isClerkSignedIn, user?.id, clerkUser?.id]);

  useEffect(() => {
    if (isClerkLoaded) {
      void refreshSubscription();
    }
  }, [isClerkLoaded, refreshSubscription]);

  const [input, setInput] = useState("");
  const [isDictating, setIsDictating] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micVoiceActive, setMicVoiceActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const dictationRecRef = useRef<any>(null);
  const dictationActiveRef = useRef<boolean>(false);
  const dictationRunningRef = useRef<boolean>(false);
  const dictationStartedRef = useRef<boolean>(false);
  const dictationStartAtRef = useRef<number>(0);
  const dictationPendingStartRef = useRef<boolean>(false);
  const dictationGotResultRef = useRef<boolean>(false);
  const dictationCancelledRef = useRef<boolean>(false);
  const dictationPrefixRef = useRef<string>("");
  const dictationFinalRef = useRef<string>("");
  const dictationLastFinalIdxRef = useRef<number>(-1);
  const dictationCommittedRef = useRef<string>("");
  const dictationDisplayedInterimRef = useRef<string>("");
  const dictationTargetInterimRef = useRef<string>("");
  const dictationWordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dictationInterimAbortRef = useRef<AbortController | null>(null);
  const dictationMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const dictationMediaStreamRef = useRef<MediaStream | null>(null);
  const dictationAudioCtxRef = useRef<AudioContext | null>(null);
  const dictationScriptNodeRef = useRef<ScriptProcessorNode | null>(null);
  const dictationZeroGainRef = useRef<GainNode | null>(null);
  const dictationVadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const dictationLiveWsRef = useRef<WebSocket | null>(null);
  const dictationLiveFinishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dictationNextSeqRef = useRef<number>(0);
  const dictationCommitSeqRef = useRef<number>(0);
  const dictationResultsMapRef = useRef<Map<number, string>>(new Map());
  const dictationPendingUploadsRef = useRef<number>(0);
  const dictationStartingRef = useRef<boolean>(false);
  const dictationStopFlushRef = useRef<(() => void) | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [models, setModels] = useState<ModelEntry[]>(FALLBACK_MODELS);
  const [model, setModel] = useState(FALLBACK_MODELS[0].id);
  // Model reasoning / speed effort setting (Faster -> Balanced -> Max)
  const [effortLevel, setEffortLevel] = useState<"Faster" | "Balanced" | "Max">(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("usick-effort-level");
        if (saved === "Faster" || saved === "Balanced" || saved === "Max") {
          return saved;
        }
      } catch {}
    }
    return "Max";
  });
  const [uiThinkingEffort, setUiThinkingEffort] = useState<ThinkingEffort>(() =>
    mapEffortToThinking(effortLevel)
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("usick-effort-level", effortLevel);
      } catch {}
    }
    setUiThinkingEffort((prev) => {
      if (effortLevel === "Faster") return "low";
      if (effortLevel === "Balanced") return prev === "high" ? "high" : "medium";
      return "max";
    });
  }, [effortLevel]);
  // Simpan model yang limit beserta timestamp kapan bisa di-reset kembali (default reset: 5 menit)
  // Usick One (novita:apodex/apodex-1.1-mini) tidak pernah dinonaktifkan karena memiliki sistem multi-engine auto-failover
  const [disabledModels, setDisabledModels] = useState<Record<string, number>>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("usick-disabled-models");
        if (saved) {
          const parsed = JSON.parse(saved) as Record<string, number>;
          const now = Date.now();
          const active: Record<string, number> = {};
          for (const [id, expireAt] of Object.entries(parsed)) {
            if (expireAt > now && id !== "novita:apodex/apodex-1.1-mini") {
              active[id] = expireAt;
            }
          }
          return active;
        }
      } catch {}
    }
    return {};
  });
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth >= 768;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 768) {
      setSidebarOpen(true);
    }
  }, []);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [messageFeedback, setMessageFeedback] = useState<Record<string, "like" | "dislike">>({});
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState<string>("");
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("usick-theme");
      if (saved === "light" || saved === "dark") return saved;
      if (!document.documentElement.classList.contains("dark")) return "light";
      if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
    }
    return "dark"; // Default to dark mode as requested
  });

  // ─── Usick One / One Mind: Hak Akses Admin & Kustomisasi Profil Admin ────────
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckCompleted, setAdminCheckCompleted] = useState(false);
  const [adminAvatarSettled, setAdminAvatarSettled] = useState(false);

  // Kustomisasi Foto Profil Admin (Khusus Admin)
  const [adminAvatarConfig, setAdminAvatarConfig] = useState<AdminAvatarConfig | null>(() => {
    if (typeof window !== "undefined") {
      try {
        const local = localStorage.getItem(ADMIN_AVATAR_STORAGE_KEY);
        if (local) return JSON.parse(local);
      } catch {}
    }
    return null;
  });
  const [showAdminAvatarModal, setShowAdminAvatarModal] = useState(false);

  // Pemeriksaan Hak Akses Sistem & Pemeliharaan (Global, Per-Fitur, & User Hold)
  const [systemAccess, setSystemAccess] = useState<{
    maintenance: boolean;
    global?: {
      isEnabled: boolean;
      title?: string | null;
      message?: string | null;
      estimatedEnd?: string | null;
    };
    features?: Record<string, {
      isEnabled: boolean;
      title?: string | null;
      message?: string | null;
      estimatedEnd?: string | null;
    }>;
    isHeld: boolean;
    reason?: string | null;
    isAdmin: boolean;
    loaded: boolean;
  }>({
    maintenance: false,
    isHeld: false,
    reason: null,
    isAdmin: false,
    loaded: false,
  });

  const checkSystemStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/system/status", {
        headers: { "Cache-Control": "no-cache" },
      });
      if (res.ok) {
        const json = await res.json();
        const serverIsAdmin = Boolean(json.isAdmin);
        setSystemAccess({
          maintenance: Boolean(json.maintenance),
          global: json.global || undefined,
          features: json.features || undefined,
          isHeld: Boolean(json.isHeld),
          reason: json.reason || null,
          isAdmin: serverIsAdmin,
          loaded: true,
        });
        if (serverIsAdmin) {
          setIsAdmin(true);
        }
      } else {
        setSystemAccess((prev) => ({ ...prev, loaded: true }));
      }
    } catch {
      // Fail-open pada kegagalan jaringan frontend agar tidak langsung membuat browser error
      setSystemAccess((prev) => ({ ...prev, loaded: true }));
    }
  }, []);

  const isUserNonAdmin = Boolean(systemAccess.loaded && !systemAccess.isAdmin && !isAdmin);
  const getFeatureMaintenance = useCallback((key: string) => {
    if (!isUserNonAdmin) return null;
    const feat = systemAccess.features?.[key];
    return feat?.isEnabled ? feat : null;
  }, [isUserNonAdmin, systemAccess.features]);

  useEffect(() => {
    checkSystemStatus();
    const interval = setInterval(checkSystemStatus, 30_000);
    return () => clearInterval(interval);
  }, [checkSystemStatus]);

  // Jaga activeView
  const [activeView, setActiveView] = useState<"chats" | "code" | "schedule" | "faith" | "image" | "messages" | "game" | "halaman" | "music" | "notebook" | "emergency" | "admin" | "videographer_admin">(() => {
    if (typeof window !== "undefined") {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const viewParam = urlParams.get("view");
        if (viewParam && ["chats", "code", "schedule", "faith", "image", "messages", "game", "halaman", "music", "notebook", "emergency", "admin", "videographer_admin"].includes(viewParam)) {
          return viewParam as any;
        }
        const saved = localStorage.getItem("usick-active-view");
        if (saved === "faith") {
          localStorage.removeItem("usick-active-view");
          return "chats";
        }
        if (saved && ["chats", "code", "schedule", "image", "messages", "music", "notebook", "emergency", "admin", "videographer_admin", "game", "halaman"].includes(saved)) {
          return saved as any;
        }
      } catch {}
    }
    return "chats";
  });
  const [halamanSubTab, setHalamanSubTab] = useState<"game" | "faith">(() => {
    if (typeof window !== "undefined") {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const viewParam = urlParams.get("view");
        if (viewParam === "faith" || viewParam === "game") return viewParam;
        const saved = localStorage.getItem("usick-halaman-subtab");
        if (saved === "faith" || saved === "game") return saved;
        const view = localStorage.getItem("usick-active-view");
        if (view === "faith") return "faith";
        if (view === "game") return "game";
      } catch {}
    }
    return "game";
  });
  const [lainnyaExpanded, setLainnyaExpanded] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const urlView = new URLSearchParams(window.location.search).get("view");
        if (urlView === "halaman" || urlView === "faith" || urlView === "game") return true;
        const saved = localStorage.getItem("usick-active-view");
        return saved === "halaman" || saved === "faith" || saved === "game";
      } catch {}
    }
    return false;
  });
  const isInitialActiveViewSyncDone = useRef(false);

  const isHalamanActive = activeView === "halaman" || activeView === "game" || activeView === "faith";

  // Mount-on-first-visit tracker for heavy workspaces (Code, Notebook, Faith, Game):
  // Defers chunk download and mount effects until the user actually visits the tab,
  // then keeps the instance mounted in the background across tab switches.
  const isProPlan = (subscription?.plan || "free") !== "free";
  const visitedViewsRef = useRef({
    code: false,
    notebook: false,
    faith: false,
    game: false,
    videographer_admin: false,
  });
  if (!user) {
    visitedViewsRef.current.code = false;
    visitedViewsRef.current.notebook = false;
    visitedViewsRef.current.faith = false;
    visitedViewsRef.current.videographer_admin = false;
  } else {
    if (activeView === "code") visitedViewsRef.current.code = true;
    if (activeView === "notebook") visitedViewsRef.current.notebook = true;
    if (isAdmin && activeView === "videographer_admin") {
      visitedViewsRef.current.videographer_admin = true;
    }
    if (!isAdmin) {
      visitedViewsRef.current.videographer_admin = false;
    }
    if (isProPlan && isHalamanActive && halamanSubTab === "faith") {
      visitedViewsRef.current.faith = true;
    }
    if (!isProPlan) {
      visitedViewsRef.current.faith = false;
    }
  }
  if (activeView === "game" || (isHalamanActive && halamanSubTab === "game")) {
    visitedViewsRef.current.game = true;
  }

  useEffect(() => {
    try {
      const urlView = new URLSearchParams(window.location.search).get("view");
      const hasExplicitHalamanDeepLink =
        urlView === "halaman" || urlView === "faith" || urlView === "game";
      const saved = localStorage.getItem("usick-active-view");
      const savedSub = localStorage.getItem("usick-halaman-subtab");
      const isFree = (subscription?.plan || "free") === "free";
      if (
        !hasExplicitHalamanDeepLink &&
        (saved === "faith" || (saved === "halaman" && savedSub === "faith")) &&
        isFree &&
        !getFeatureMaintenance("faith")
      ) {
        setActiveView("chats");
        localStorage.removeItem("usick-active-view");
        localStorage.removeItem("usick-halaman-subtab");
      }
    } catch {}
    isInitialActiveViewSyncDone.current = true;
  }, [getFeatureMaintenance, subscription?.plan]);

  useEffect(() => {
    const handlePopState = () => {
      try {
        const viewParam = new URLSearchParams(window.location.search).get("view");
        if (
          viewParam &&
          ["chats", "code", "schedule", "faith", "image", "messages", "game", "halaman", "music", "notebook", "emergency", "admin", "videographer_admin"].includes(viewParam)
        ) {
          setActiveView(
            viewParam as
              | "chats"
              | "code"
              | "schedule"
              | "faith"
              | "image"
              | "messages"
              | "game"
              | "halaman"
              | "music"
              | "notebook"
              | "emergency"
              | "admin"
              | "videographer_admin"
          );
          if (viewParam === "faith" || viewParam === "game") {
            setHalamanSubTab(viewParam);
          }
        }
      } catch {}
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (!isInitialActiveViewSyncDone.current) return;
    try {
      if (isHalamanActive) {
        localStorage.setItem("usick-active-view", "halaman");
        localStorage.setItem("usick-halaman-subtab", halamanSubTab);
      } else if (activeView === "notebook") {
        localStorage.setItem("usick-active-view", "notebook");
      } else if (activeView === "emergency") {
        localStorage.setItem("usick-active-view", "emergency");
      } else {
        localStorage.removeItem("usick-active-view");
      }
    } catch {}
  }, [activeView, halamanSubTab, isHalamanActive]);

  const handleSubscriptionUpdated = useCallback((updated: UserSubscriptionInfo) => {
    setSubscription(updated);
    try {
      if (updated.userId && updated.userId !== "guest") {
        localStorage.setItem("usick-user-subscription", JSON.stringify(updated));
      }
    } catch {}
    if (updated.plan === "free") {
      setActiveView((prev) => {
        const isFaithActive = prev === "faith" || (prev === "halaman" && halamanSubTab === "faith");
        const isProLocked =
          (prev === "image" && !getFeatureMaintenance("image")) ||
          (isFaithActive && !getFeatureMaintenance("faith")) ||
          (prev === "messages" && !getFeatureMaintenance("messages")) ||
          (prev === "music" && !getFeatureMaintenance("music"));

        if (isProLocked) {
          try {
            localStorage.removeItem("usick-active-view");
            localStorage.removeItem("usick-halaman-subtab");
          } catch {}
          return "chats";
        }
        return prev;
      });
      setModel((prev) => {
        const isUsick = prev === "novita:apodex/apodex-1.1-mini" || prev.toLowerCase().includes("usick");
        if (!isUsick) {
          return FALLBACK_MODELS[0]?.id || "novita:apodex/apodex-1.1-mini";
        }
        return prev;
      });
      setEffortLevel((prev) => (prev === "Max" ? "Balanced" : prev));
    }
  }, [getFeatureMaintenance, halamanSubTab]);

  useEffect(() => {
    if (!subscription) return;
    if (subscription.plan === "free") {
      const isFaithActive = isHalamanActive && halamanSubTab === "faith";
      const isProLocked =
        (activeView === "image" && !getFeatureMaintenance("image")) ||
        (isFaithActive && !getFeatureMaintenance("faith")) ||
        (activeView === "messages" && !getFeatureMaintenance("messages")) ||
        (activeView === "music" && !getFeatureMaintenance("music"));

      if (isProLocked) {
        setActiveView("chats");
        try {
          localStorage.removeItem("usick-active-view");
          localStorage.removeItem("usick-halaman-subtab");
        } catch {}
      }
      const isUsick = model === "novita:apodex/apodex-1.1-mini" || model.toLowerCase().includes("usick");
      if (!isUsick) {
        setModel(FALLBACK_MODELS[0]?.id || "novita:apodex/apodex-1.1-mini");
      }
      if (effortLevel === "Max") {
        setEffortLevel("Balanced");
      }
    }
  }, [
    subscription?.plan,
    activeView,
    isHalamanActive,
    halamanSubTab,
    model,
    effortLevel,
    getFeatureMaintenance,
  ]);

  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const fetchUnread = async () => {
      try {
        const res = await fetch("/api/messages/conversations");
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const total = (data.conversations || []).reduce(
          (sum: number, c: { unread?: number }) => sum + (c.unread || 0),
          0
        );
        setUnreadMessagesCount(total);
      } catch {}
    };
    void fetchUnread();
    const interval = window.setInterval(fetchUnread, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [user?.id]);

  const [heroVideoReady, setHeroVideoReady] = useState(false);

  // Pemeriksaan Otorisasi Admin & Pengambilan Avatar Admin (Direct Sync tanpa Waterfall)
  useEffect(() => {
    if (!isClerkLoaded) return;

    if (!isClerkSignedIn || !clerkUser) {
      setIsAdmin(false);
      setAdminAvatarConfig(null);
      setAdminCheckCompleted(true);
      setAdminAvatarSettled(true);
      return;
    }

    let isCancelled = false;
    setAdminCheckCompleted(false);
    setAdminAvatarSettled(false);

    fetch("/api/admin/check")
      .then((res) => res.json())
      .then((resData) => {
        if (!isCancelled) {
          const userIsAdmin = Boolean(resData?.isAdmin);
          setIsAdmin(userIsAdmin);
          if (userIsAdmin) {
            if (resData?.adminAvatarConfig) {
              setAdminAvatarConfig(resData.adminAvatarConfig);
              try {
                localStorage.setItem(ADMIN_AVATAR_STORAGE_KEY, JSON.stringify(resData.adminAvatarConfig));
              } catch {}
            } else if (resData?.adminAvatarConfig === null) {
              setAdminAvatarConfig(null);
              try {
                localStorage.removeItem(ADMIN_AVATAR_STORAGE_KEY);
              } catch {}
            }
          } else {
            setAdminAvatarConfig(null);
            try {
              localStorage.removeItem(ADMIN_AVATAR_STORAGE_KEY);
            } catch {}
          }
          setAdminAvatarSettled(true);
          setAdminCheckCompleted(true);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setIsAdmin(false);
          setAdminAvatarSettled(true);
          setAdminCheckCompleted(true);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [isClerkLoaded, isClerkSignedIn, clerkUser]);

  // Jika pengguna bukan admin tetapi mencoba membuka tampilan admin (misal lewat URL ?view=admin), alihkan ke chats
  useEffect(() => {
    if (isClerkLoaded && adminCheckCompleted && !isAdmin && (activeView === "admin" || activeView === "videographer_admin")) {
      setActiveView("chats");
    }
  }, [isClerkLoaded, adminCheckCompleted, isAdmin, activeView]);

  const handleSaveAdminAvatar = async (config: AdminAvatarConfig | null) => {
    if (!isAdmin) return;
    setAdminAvatarConfig(config);
    try {
      if (config) {
        localStorage.setItem(ADMIN_AVATAR_STORAGE_KEY, JSON.stringify(config));
      } else {
        localStorage.removeItem(ADMIN_AVATAR_STORAGE_KEY);
      }
    } catch {}

    const res = await fetch("/api/admin/profile-avatar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || "Gagal menyimpan foto profil ke server.");
    }
  };

  // ─── Usick One / One Mind: Initialization Controller for Intro Loading ───────
  // Intro loading animation menutupi layar sampai seluruh data esensial selesai digenerate dan diproses:
  // 1. Clerk auth sudah selesai memeriksa status sesi (isClerkLoaded).
  // 2. Jika user login: subscription khusus user ini harus sudah selesai disinkronkan langsung dari server (/api/subscription),
  //    bukan hanya cache lokal lama, sehingga saat tirai intro terbuka, status Pro sudah aktif sempurna tanpa flicker.
  // 3. Hak akses admin dan profil avatar sudah tuntas diselesaikan dari server (/api/admin/check & /api/system/status),
  //    sehingga badge DEV dan panel akun di sidebar tidak tiba-tiba berubah/morphing setelah layar terbuka.
  // 4. Riwayat percakapan (chat sessions/messages) sudah tuntas dimuat dan digabung dari server (/api/chat/history),
  //    sehingga sidebar dan ruang obrolan sudah terisi penuh tanpa ada proses tertunda/delay.
  // 5. Jika guest: background hero video sudah siap.
  const isUserSubscriptionSettled = !isClerkSignedIn || Boolean(
    subscriptionServerSynced &&
    subscriptionLoadedForUser &&
    subscriptionLoadedForUser === (clerkUser?.id || user?.id) &&
    subscription !== null
  );

  const isAdminAndAvatarSettled = !isClerkSignedIn || Boolean(
    adminCheckCompleted &&
    systemAccess.loaded &&
    adminAvatarSettled
  );

  const isSessionsSettled = !isClerkSignedIn || chatHistorySettled;

  const isAppReady = Boolean(
    isClerkLoaded &&
    (isClerkSignedIn
      ? isUserSubscriptionSettled && isAdminAndAvatarSettled && isSessionsSettled
      : heroVideoReady)
  );

  const { introState, isInitializing } = useAppInitializer({
    isReady: isAppReady,
    authLoading: !isClerkLoaded,
    subscriptionReady: isUserSubscriptionSettled && isAdminAndAvatarSettled && isSessionsSettled,
    minDurationMs: 1000,
    safetyTimeoutMs: 2200,
  });

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"account" | "devices" | "appearance" | "customize-tab" | "billing" | "pricing" | "security" | "shared-links">("account");
  const [navPrefs, setNavPrefs] = useState<NavigationPreferencesV1>(() =>
    createDefaultNavigationPreferences()
  );
  const [navPrefsLoadingCloud, setNavPrefsLoadingCloud] = useState(false);
  const navPrefsOwnerRef = useRef<string | null>(null);
  const navPrefsRevisionRef = useRef<number>(0);
  const navPrefsSaveAbortRef = useRef<AbortController | null>(null);
  const navPrefsLastCloudSyncAtRef = useRef<number>(0);

  // Per-user Navigation Preferences load + cloud sync + cross-device focus sync
  useEffect(() => {
    if (authLoading) return;

    navPrefsSaveAbortRef.current?.abort();
    navPrefsSaveAbortRef.current = null;

    if (!user?.id) {
      navPrefsOwnerRef.current = null;
      navPrefsRevisionRef.current = 0;
      navPrefsLastCloudSyncAtRef.current = 0;
      setNavPrefsLoadingCloud(false);
      setNavPrefs(createDefaultNavigationPreferences());
      return;
    }

    const currentUserId = user.id;
    navPrefsOwnerRef.current = currentUserId;

    const cached = loadLocalNavigationPreferences(currentUserId);
    if (cached) {
      navPrefsRevisionRef.current = cached.revision;
      setNavPrefs(cached);
    } else {
      navPrefsRevisionRef.current = 0;
      setNavPrefs(createDefaultNavigationPreferences());
    }

    let cancelled = false;
    let activeFetchController: AbortController | null = null;

    const syncFromCloud = async (isInitialLoad = false) => {
      if (cancelled || navPrefsOwnerRef.current !== currentUserId) return;
      const now = Date.now();
      if (!isInitialLoad && now - navPrefsLastCloudSyncAtRef.current < 15000) {
        return;
      }
      navPrefsLastCloudSyncAtRef.current = now;

      activeFetchController?.abort();
      const controller = new AbortController();
      activeFetchController = controller;

      if (isInitialLoad) setNavPrefsLoadingCloud(true);
      try {
        const res = await fetch("/api/preferences/navigation", {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || navPrefsOwnerRef.current !== currentUserId) return;

        if (data?.success && data.hasCloudRecord && data.preferences) {
          const remote = sanitizeNavigationPreferences(data.preferences).preferences;
          setNavPrefs((prev) => {
            if (navPrefsOwnerRef.current !== currentUserId) return prev;
            if (shouldAcceptRemotePreferences(prev, remote, navPrefsRevisionRef.current)) {
              navPrefsRevisionRef.current = Math.max(navPrefsRevisionRef.current, remote.revision);
              saveLocalNavigationPreferences(currentUserId, remote);
              return remote;
            }
            return prev;
          });
        }
      } catch {
        // Pertahankan cache lokal / urutan default dengan aman apabila offline atau dibatalkan
      } finally {
        if (!cancelled && isInitialLoad && navPrefsOwnerRef.current === currentUserId) {
          setNavPrefsLoadingCloud(false);
        }
      }
    };

    void syncFromCloud(true);

    const handleWindowFocus = () => {
      void syncFromCloud(false);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void syncFromCloud(false);
      }
    };

    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      activeFetchController?.abort();
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [user?.id, authLoading]);

  const handleSaveNavPreferences = useCallback(
    async (draftPrefs: NavigationPreferencesV1): Promise<{ ok: boolean; message?: string }> => {
      if (!user?.id) {
        return {
          ok: false,
          message: "Anda belum masuk ke akun. Silakan masuk terlebih dahulu.",
        };
      }

      const currentUserId = user.id;
      const nextRevision =
        Math.max(navPrefsRevisionRef.current, navPrefs.revision, draftPrefs.revision) + 1;

      const candidate: NavigationPreferencesV1 = {
        version: 1,
        mainOrder: [...draftPrefs.mainOrder],
        lainnyaOrder: [...draftPrefs.lainnyaOrder],
        revision: nextRevision,
        updatedAt: new Date().toISOString(),
      };

      const validation = validateNavigationPreferencesStrict(candidate);
      if (!validation.valid) {
        return { ok: false, message: validation.error };
      }

      navPrefsSaveAbortRef.current?.abort();
      const controller = new AbortController();
      navPrefsSaveAbortRef.current = controller;

      try {
        const res = await fetch("/api/preferences/navigation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferences: validation.value }),
          signal: controller.signal,
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data?.success) {
          if (res.status === 401) {
            return {
              ok: false,
              message: "Sesi Anda telah kedaluwarsa. Silakan masuk kembali untuk menyimpan perubahan.",
            };
          }
          return {
            ok: false,
            message: data?.error || "Gagal menyimpan susunan navigasi ke server.",
          };
        }

        if (navPrefsOwnerRef.current !== currentUserId) {
          return { ok: false, message: "Sesi pengguna berubah sebelum penyimpanan selesai." };
        }

        const canonical = sanitizeNavigationPreferences(
          data.preferences || validation.value
        ).preferences;

        navPrefsRevisionRef.current = Math.max(navPrefsRevisionRef.current, canonical.revision);
        navPrefsLastCloudSyncAtRef.current = Date.now();
        setNavPrefs(canonical);
        saveLocalNavigationPreferences(currentUserId, canonical);

        return { ok: true, message: "Susunan navigasi berhasil disimpan." };
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          return { ok: false, message: "Permintaan sebelumnya dibatalkan oleh pembaruan terbaru." };
        }
        return {
          ok: false,
          message: "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.",
        };
      } finally {
        if (navPrefsSaveAbortRef.current === controller) {
          navPrefsSaveAbortRef.current = null;
        }
      }
    },
    [user?.id, navPrefs.revision]
  );

  const handleResetNavPreferences = useCallback(async (): Promise<{ ok: boolean; message?: string }> => {
    if (!user?.id) {
      return {
        ok: false,
        message: "Anda belum masuk ke akun. Silakan masuk terlebih dahulu.",
      };
    }

    const currentUserId = user.id;
    const nextRevision = Math.max(navPrefsRevisionRef.current, navPrefs.revision) + 1;
    const defaultPrefs = createDefaultNavigationPreferences(
      new Date().toISOString(),
      nextRevision
    );

    navPrefsSaveAbortRef.current?.abort();
    const controller = new AbortController();
    navPrefsSaveAbortRef.current = controller;

    try {
      const res = await fetch("/api/preferences/navigation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: defaultPrefs, force: true }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.success) {
        if (res.status === 401) {
          return {
            ok: false,
            message: "Sesi Anda telah kedaluwarsa. Silakan masuk kembali untuk mereset susunan navigasi.",
          };
        }
        return {
          ok: false,
          message: data?.error || "Gagal mengembalikan susunan navigasi ke default.",
        };
      }

      if (navPrefsOwnerRef.current !== currentUserId) {
        return { ok: false, message: "Sesi pengguna berubah sebelum reset selesai." };
      }

      const canonical = sanitizeNavigationPreferences(
        data.preferences || defaultPrefs
      ).preferences;

      navPrefsRevisionRef.current = Math.max(navPrefsRevisionRef.current, canonical.revision);
      navPrefsLastCloudSyncAtRef.current = Date.now();
      setNavPrefs(canonical);
      saveLocalNavigationPreferences(currentUserId, canonical);

      return { ok: true, message: "Susunan navigasi berhasil dikembalikan ke default." };
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        return { ok: false, message: "Permintaan reset sebelumnya dibatalkan." };
      }
      return {
        ok: false,
        message: "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.",
      };
    } finally {
      if (navPrefsSaveAbortRef.current === controller) {
        navPrefsSaveAbortRef.current = null;
      }
    }
  }, [user?.id, navPrefs.revision]);
  const [deviceSessions, setDeviceSessions] = useState<{
    id: string;
    isCurrent: boolean;
    isMobile: boolean;
    deviceType: string;
    browserName: string;
    browserVersion: string;
    city: string;
    country: string;
    ipAddress: string;
    lastActiveAt: string | null;
    expireAt: string | null;
    status: string;
  }[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingAllOthers, setRevokingAllOthers] = useState(false);
  const [sessionMenuId, setSessionMenuId] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  anyModalOpenRef.current = Boolean(
    showAuthModal ||
      showUpgradeModal ||
      showSearchModal ||
      showShareModal ||
      showPricingModal ||
      showUsageHistoryModal ||
      showVoiceModal ||
      showDeleteModal ||
      showAttachMenu ||
      shareAIContent ||
      previewImage
  );
  const [messagesResetNonce, setMessagesResetNonce] = useState(0);
  const [heroGreetingIndex, setHeroGreetingIndex] = useState(0);

  // Variasi greeting bergulir khusus desktop setiap refresh atau kunjungan baru
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("usick_hero_greeting_idx");
      let nextIdx: number;
      if (saved !== null && !isNaN(Number(saved))) {
        nextIdx = (Number(saved) + 1) % 10;
      } else {
        nextIdx = Math.floor(Math.random() * 10);
      }
      sessionStorage.setItem("usick_hero_greeting_idx", String(nextIdx));
      setHeroGreetingIndex(nextIdx);
    } catch {
      setHeroGreetingIndex(Math.floor(Math.random() * 10));
    }
  }, []);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: number;
    type: string;
    content?: string;
    dataUrl?: string;
  } | null>(null);

  // Close session 3-dots popup on outside click
  useEffect(() => {
    if (!sessionMenuId) return;
    const handleClick = () => setSessionMenuId(null);
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [sessionMenuId]);

  // Global keyboard shortcut: Cmd+K / Ctrl+K to open chat search modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearchModal((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Clerk user session sync
  useEffect(() => {
    if (!isClerkLoaded) return;
    if (isClerkSignedIn && clerkUser) {
      // Pulihkan subscription khusus user ini dari cache lokal jika tersedia
      try {
        const userSpecificKey = `usick-user-subscription-${clerkUser.id}`;
        const cachedUserSub = localStorage.getItem(userSpecificKey) || localStorage.getItem("usick-user-subscription");
        if (cachedUserSub) {
          const parsed = JSON.parse(cachedUserSub);
          if (parsed && typeof parsed === "object" && parsed.plan && (parsed.userId === clerkUser.id || !parsed.userId)) {
            setSubscription(parsed);
            setSubscriptionLoadedForUser(clerkUser.id);
            setSubscriptionReady(true);
          }
        }
      } catch {}

      setUser({
        id: clerkUser.id,
        app_metadata: {},
        user_metadata: {
          username: clerkUser.username || (clerkUser.publicMetadata?.username as string) || "",
          full_name: clerkUser.username || (clerkUser.publicMetadata?.username as string) || clerkUser.fullName || clerkUser.firstName || "User",
          avatar_url: clerkUser.imageUrl,
        },
        aud: "authenticated",
        created_at: clerkUser.createdAt ? new Date(clerkUser.createdAt).toISOString() : new Date().toISOString(),
        email: clerkUser.primaryEmailAddress?.emailAddress || "",
      } as unknown as User);
      setAuthLoading(false);
      setShowAuthModal(false);
    } else {
      setUser(null);
      setAuthLoading(false);
      setShowAuthModal(false);
    }
  }, [isClerkLoaded, isClerkSignedIn, clerkUser]);

  // Auth is now fully managed by Clerk — no Supabase auth session listener needed

  const handleSignOut = async () => {
    try {
      if (isClerkSignedIn) {
        await clerkSignOut();
      }
    } catch {}
    setIsAdmin(false);
    setAdminAvatarConfig(null);
    setAdminCheckCompleted(true);
    setAdminAvatarSettled(true);
    try {
      localStorage.removeItem(ADMIN_AVATAR_STORAGE_KEY);
    } catch {}
    setActiveView((prev) => (prev === "admin" || prev === "videographer_admin" ? "chats" : prev));
    setSubscription(null);
    setSubscriptionLoadedForUser(null);
    setSubscriptionReady(false);
    setSubscriptionServerSynced(false);
    setChatHistorySettled(false);
    try {
      localStorage.removeItem("usick-user-subscription");
    } catch {}
    navPrefsSaveAbortRef.current?.abort();
    navPrefsSaveAbortRef.current = null;
    navPrefsOwnerRef.current = null;
    navPrefsRevisionRef.current = 0;
    navPrefsLastCloudSyncAtRef.current = 0;
    setNavPrefs(createDefaultNavigationPreferences());
    sessionsOwnerIdRef.current = null;
    historySyncedForRef.current = null;
    setUser(null);
    setSubscription(null);
    try {
      localStorage.removeItem("usick-user-subscription");
    } catch {}
    const guestSessions = loadSessions(null);
    if (guestSessions.length > 0) {
      setSessions(guestSessions);
      setActiveSessionId(guestSessions[0].id);
    } else {
      const fresh = createFreshSession();
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
    }
    setShowAuthModal(false);
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    setIsDeletingAccount(true);
    try {
      const res = await fetch("/api/auth/delete-account", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: user.id,
          clerkUserId: clerkUser?.id,
          email: user.email || clerkUser?.primaryEmailAddress?.emailAddress || "",
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || "Gagal menghapus akun.");
      }

      // Bersihkan seluruh data lokal pengguna ini dari browser
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem(getSessionsStorageKey(user.id));
          localStorage.removeItem(getActiveSessionStorageKey(user.id));
          localStorage.removeItem(`usick-schedules-${user.id}`);
          localStorage.removeItem(`usick-code-blueprint-${user.id}`);
          localStorage.removeItem(`usick-image-history-${user.id}`);
          clearLocalNavigationPreferences(user.id);
          localStorage.removeItem("usick-active-view");
          localStorage.removeItem("usick-user-subscription");
        } catch {}
      }

      // Logout dari Clerk
      await clerkSignOut();
      navPrefsSaveAbortRef.current?.abort();
      navPrefsSaveAbortRef.current = null;
      navPrefsOwnerRef.current = null;
      navPrefsRevisionRef.current = 0;
      navPrefsLastCloudSyncAtRef.current = 0;
      setNavPrefs(createDefaultNavigationPreferences());
      sessionsOwnerIdRef.current = null;
      historySyncedForRef.current = null;
      setUser(null);
      setSubscription(null);

      // Muat sesi guest atau fresh session
      const guestSessions = loadSessions(null);
      if (guestSessions.length > 0) {
        setSessions(guestSessions);
        setActiveSessionId(guestSessions[0].id);
      } else {
        const fresh = createFreshSession();
        setSessions([fresh]);
        setActiveSessionId(fresh.id);
      }

      setSettingsOpen(false);
      setShowDeleteModal(false);
      setShowAuthModal(false);
    } catch (err: any) {
      alert(err?.message || "Gagal menghapus akun.");
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const fetchDeviceSessions = useCallback(async () => {
    if (!user) return;
    setLoadingSessions(true);
    try {
      const res = await fetch("/api/auth/sessions");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.sessions)) {
          setDeviceSessions(data.sessions);
        }
      }
    } catch (err) {
      console.warn("[sessions] fetch error:", err);
    } finally {
      setLoadingSessions(false);
    }
  }, [user]);

  useEffect(() => {
    if (
      settingsOpen &&
      user &&
      (settingsTab === "devices" || settingsTab === "security" || settingsTab === "account")
    ) {
      fetchDeviceSessions();
    }
  }, [settingsOpen, user, settingsTab, fetchDeviceSessions]);

  const handleRevokeSession = async (sessionId: string, isCurrent: boolean) => {
    if (revokingSessionId || revokingAllOthers) return;
    setRevokingSessionId(sessionId);
    try {
      const res = await fetch("/api/auth/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionIdToRevoke: sessionId }),
      });
      if (res.ok) {
        if (isCurrent) {
          setSettingsOpen(false);
          await handleSignOut();
        } else {
          setDeviceSessions((prev) => prev.filter((s) => s.id !== sessionId));
        }
      }
    } catch (err) {
      console.warn("[sessions] revoke error:", err);
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleRevokeAllOthers = async () => {
    if (revokingSessionId || revokingAllOthers) return;
    setRevokingAllOthers(true);
    try {
      const res = await fetch("/api/auth/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revokeAllOthers: true }),
      });
      if (res.ok) {
        setDeviceSessions((prev) => prev.filter((s) => s.isCurrent));
      }
    } catch (err) {
      console.warn("[sessions] revoke all error:", err);
    } finally {
      setRevokingAllOthers(false);
    }
  };

  // Sinkronisasi riwayat chat dari server saat user login atau berganti akun
  useEffect(() => {
    if (authLoading) return;

    const currentUserId = user?.id ?? null;
    let isMounted = true;

    // Catat bahwa sesi di memori sekarang menjadi milik currentUserId
    sessionsOwnerIdRef.current = currentUserId;

    // Muat data lokal milik user ini terlebih dahulu
    const cached = loadSessions(currentUserId);
    const activeKey = getActiveSessionStorageKey(currentUserId);
    const savedActiveId = typeof window !== "undefined" ? localStorage.getItem(activeKey) : null;
    const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const shareToken = urlParams?.get("share");

    if (shareToken) {
      // Bersihkan parameter query dari URL agar tidak terulang saat refresh
      window.history.replaceState({}, "", window.location.pathname);
      (async () => {
        try {
          const res = await fetch(`/api/share/${encodeURIComponent(shareToken)}`, {
            cache: "no-store",
          });
          const data = await res.json();
          if (data?.success && data?.link) {
            const shared = data.link;
            const newSessionId = `shared-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
            const forkedSession: ChatSession = {
              id: newSessionId,
              title: shared.title || "Proyek Bersama",
              messages: Array.isArray(shared.messages) ? shared.messages : [],
              updatedAt: Date.now(),
              pinned: false,
            };

            if (!isMounted) return;

            setSessions((prev) => {
              const updated = [forkedSession, ...prev.filter((s) => s.id !== newSessionId)];
              try {
                localStorage.setItem(getSessionsStorageKey(currentUserId), JSON.stringify(updated));
                localStorage.setItem(getActiveSessionStorageKey(currentUserId), newSessionId);
              } catch {}
              return updated;
            });

            setActiveSessionId(newSessionId);
            setActiveView("chats");
            isInitialBootRef.current = false;
          }
        } catch (err) {
          console.error("[app] fetch shared project error:", err);
        }
      })();
    } else if (cached.length > 0) {
      setSessions(cached);
      // Sesuai brief: Setiap refresh / masuk web, selalu mulai dengan obrolan baru
      if (isInitialBootRef.current) {
        isInitialBootRef.current = false;
        // Tetap di sesi obrolan baru yang telah di-generate saat boot
      } else if (savedActiveId && cached.some((s) => s.id === savedActiveId)) {
        setActiveSessionId(savedActiveId);
      } else {
        setActiveSessionId(cached[0].id);
      }
    } else {
      const fresh = createFreshSession();
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
      isInitialBootRef.current = false;
    }

    if (!currentUserId) {
      historySyncedForRef.current = null;
      setChatHistorySettled(true);
      return;
    }

    async function fetchUserChatHistory() {
      try {
        let rawMessages: unknown = null;
        let updatedAtIso: string | null = null;
        let fetchSuccess = false;

        // 1. Coba ambil melalui endpoint internal /api/chat/history (bebas adblock/CORS/tracking protection)
        try {
          const res = await fetch(`/api/chat/history?userId=${encodeURIComponent(currentUserId!)}`);
          if (res.ok) {
            const json = await res.json();
            rawMessages = json.messages;
            updatedAtIso = json.updated_at;
            fetchSuccess = true;
          }
        } catch (apiErr) {
          console.warn("[chat/history] API fetch failed, falling back to direct Supabase client:", apiErr);
        }

        // 2. Fallback ke direct Supabase client jika API internal belum mengembalikan data
        if (!fetchSuccess) {
          const { data, error } = await supabase
            .from("chat_history")
            .select("messages, updated_at")
            .eq("user_id", currentUserId)
            .maybeSingle();

          if (error) {
            console.warn("[supabase] fetch history error:", error.message);
          } else {
            rawMessages = data?.messages ?? null;
            updatedAtIso = data?.updated_at ?? null;
            fetchSuccess = true;
          }
        }

        if (!isMounted || sessionsOwnerIdRef.current !== currentUserId) return;

        // Tandai sinkronisasi selesai untuk user ini agar save effect aman dijalankan
        if (fetchSuccess) {
          historySyncedForRef.current = currentUserId;
        }

        if (rawMessages) {
          const serverSessions = parseRawToSessions(rawMessages);
          const serverUpdatedAt = updatedAtIso ? new Date(updatedAtIso).getTime() : 0;

          if (serverSessions.length > 0) {
            setSessions((prevSessions) => {
              const merged = mergeServerAndLocalSessions(serverSessions, prevSessions, serverUpdatedAt);
              try {
                localStorage.setItem(getSessionsStorageKey(currentUserId), JSON.stringify(merged));
              } catch {}
              return merged.length > 0 ? merged : prevSessions;
            });
          }
        }
      } catch (err) {
        console.warn("[chat-sync] error:", err);
      } finally {
        if (isMounted) {
          setChatHistorySettled(true);
        }
      }
    }

    fetchUserChatHistory();

    // Re-sinkronisasi otomatis saat pengguna kembali ke tab browser / fokus jendela
    const handleVisibilityOrFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchUserChatHistory();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    // Polling ringan setiap 25 detik saat tab aktif untuk memastikan multi-device sync
    const intervalId = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchUserChatHistory();
      }
    }, 25000);

    return () => {
      isMounted = false;
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      clearInterval(intervalId);
    };
  }, [user?.id, authLoading]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("usick-theme");
      if (saved === "light" || saved === "dark") {
        if (saved !== theme) setTheme(saved);
      } else {
        const isLight = !document.documentElement.classList.contains("dark") || (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches);
        if (isLight && theme !== "light") {
          setTheme("light");
        }
      }
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("usick-theme", theme);
      const targetColor = !user ? "#000000" : theme === "dark" ? "#121212" : "#fafafc";
      if (theme === "dark") {
        document.documentElement.classList.add("dark");
        document.documentElement.style.colorScheme = "dark";
      } else {
        document.documentElement.classList.remove("dark");
        document.documentElement.style.colorScheme = "light";
      }
      // Sinkronkan meta theme-color solid agar Safari/mobile tidak menampilkan gradasi blur transparan di bagian atas
      const metas = document.querySelectorAll('meta[name="theme-color"]');
      if (metas.length > 0) {
        metas.forEach((m) => {
          m.removeAttribute("media");
          m.setAttribute("content", targetColor);
        });
      } else {
        const meta = document.createElement("meta");
        meta.name = "theme-color";
        meta.content = targetColor;
        document.head.appendChild(meta);
      }
    } catch {}
  }, [theme, user]);

  // Timer pemantau untuk mengaktifkan kembali model ketika cooldown / reset token sudah selesai
  useEffect(() => {
    const checkInterval = setInterval(() => {
      const now = Date.now();
      setDisabledModels((prev) => {
        let changed = false;
        const next: Record<string, number> = {};
        for (const [id, expireAt] of Object.entries(prev)) {
          if (expireAt > now) {
            next[id] = expireAt;
          } else {
            changed = true; // Waktu reset token tiba: model otomatis aktif kembali!
          }
        }
        if (changed) {
          try {
            localStorage.setItem("usick-disabled-models", JSON.stringify(next));
          } catch {}
          return next;
        }
        return prev;
      });
    }, 10000); // Cek setiap 10 detik

    return () => clearInterval(checkInterval);
  }, []);

  const isDark = theme === "dark";

  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const cornerMasksWrapRef = useRef<HTMLDivElement | null>(null);
  const topCornerMaskRef = useRef<SVGSVGElement | null>(null);
  const bottomCornerMaskRef = useRef<SVGSVGElement | null>(null);
  const cornerLineRef = useRef<HTMLDivElement | null>(null);
  const seamBridgeRef = useRef<HTMLDivElement | null>(null);
  const drawerAnimsRef = useRef<Animation[]>([]);
  const hasActiveDragStylesRef = useRef<boolean>(false);
  const clearTransitionRafRef = useRef<number>(0);
  const isSnapAnimatingRef = useRef<boolean>(false);
  const snapResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sidebarOpenRef = useRef<boolean>(sidebarOpen);
  const justDraggedRef = useRef<boolean>(false);
  sidebarOpenRef.current = sidebarOpen;
  const [isUserScrolledUp, setIsUserScrolledUp] = useState(false);

  const handleCameraUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Otomatis langsung pindah ke model Gemini 3.5 Flash Lite saat ambil foto dari kamera
    const geminiVision =
      models.find((m) => m.id === "gemini:gemini-3.5-flash-lite") ||
      models.find((m) => m.id.toLowerCase().includes("gemini-3.5-flash-lite")) ||
      models.find((m) => m.id.toLowerCase().includes("flash-lite")) ||
      models.find((m) => m.id.toLowerCase().includes("gemini"));
    if (geminiVision) {
      setModel(geminiVision.id);
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const maxDim = 1280;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            if (h > maxDim) {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
          setSelectedImage(dataUrl);
          setSelectedFile(null);
          setTimeout(() => {
            textareaRef.current?.focus();
          }, 50);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Otomatis langsung pindah ke model Gemini 3.5 Flash Lite saat upload file / gambar
    const geminiVision =
      models.find((m) => m.id === "gemini:gemini-3.5-flash-lite") ||
      models.find((m) => m.id.toLowerCase().includes("gemini-3.5-flash-lite")) ||
      models.find((m) => m.id.toLowerCase().includes("flash-lite")) ||
      models.find((m) => m.id.toLowerCase().includes("gemini"));
    if (geminiVision) {
      setModel(geminiVision.id);
    }

    // Jika user memilih foto/gambar di opsi file, alihkan ke pemrosesan gambar
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const maxDim = 1280;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
            setSelectedImage(dataUrl);
            setSelectedFile(null);
            setTimeout(() => {
              textareaRef.current?.focus();
            }, 50);
          }
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
      e.target.value = "";
      return;
    }

    const isTextFile =
      file.type.startsWith("text/") ||
      /\.(txt|md|csv|json|js|jsx|ts|tsx|py|html|css|xml|yaml|yml|sql|sh|log|env)$/i.test(
        file.name
      );

    if (isTextFile) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const content = event.target?.result as string;
        setSelectedFile({
          name: file.name,
          size: file.size,
          type: file.type || "text/plain",
          content: content.slice(0, 50000),
        });
        setSelectedImage(null);
        setTimeout(() => {
          textareaRef.current?.focus();
        }, 50);
      };
      reader.readAsText(file);
    } else {
      // PDF atau dokumen binary lainnya (PDF, DOCX, dll.)
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        setSelectedFile({
          name: file.name,
          size: file.size,
          type: file.type || "application/pdf",
          dataUrl,
        });
        setSelectedImage(null);
        setTimeout(() => {
          textareaRef.current?.focus();
        }, 50);
      };
      reader.readAsDataURL(file);
    }

    e.target.value = "";
  };

  // Close attach menu on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        attachMenuRef.current &&
        !attachMenuRef.current.contains(e.target as Node)
      ) {
        setShowAttachMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const cancelDrawerAnimations = useCallback(() => {
    const anims = drawerAnimsRef.current;
    if (anims.length > 0) {
      anims.forEach((a) => {
        try {
          a.cancel();
        } catch {}
      });
      drawerAnimsRef.current = [];
    }
  }, []);

  const clearDragStyles = useCallback(() => {
    if (clearTransitionRafRef.current) {
      cancelAnimationFrame(clearTransitionRafRef.current);
      clearTransitionRafRef.current = 0;
    }
    const hadInline = hasActiveDragStylesRef.current || drawerAnimsRef.current.length > 0;
    hasActiveDragStylesRef.current = false;

    if (typeof document !== "undefined") {
      document.documentElement.removeAttribute("data-drawer-dragging");
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("onemind-drawer-motion", { detail: false }));
    }

    if (!hadInline) return;

    const animEls = [
      sidebarRef.current,
      mainRef.current,
      backdropRef.current,
      topCornerMaskRef.current,
      bottomCornerMaskRef.current,
      cornerLineRef.current,
      seamBridgeRef.current,
    ];
    // Langkah 1: Pastikan CSS transition mati selama melepas WAAPI + inline styles agar tidak memicu double-slide
    animEls.forEach((el) => {
      if (el) el.style.transition = "none";
    });

    // Langkah 2: Batalkan WAAPI setelah target akhir sudah cocok dengan class CSS, lalu bersihkan inline styles
    cancelDrawerAnimations();
    if (sidebarRef.current) {
      sidebarRef.current.style.translate = "";
      sidebarRef.current.style.transform = "";
      sidebarRef.current.style.opacity = "";
      sidebarRef.current.style.pointerEvents = "";
      sidebarRef.current.style.visibility = "";
    }
    if (mainRef.current) {
      mainRef.current.style.translate = "";
      mainRef.current.style.transform = "";
    }
    if (backdropRef.current) {
      backdropRef.current.style.opacity = "";
      backdropRef.current.style.pointerEvents = "";
      backdropRef.current.style.visibility = "";
    }
    if (cornerMasksWrapRef.current) {
      cornerMasksWrapRef.current.style.opacity = "";
    }
    [topCornerMaskRef.current, bottomCornerMaskRef.current].forEach((el) => {
      if (!el) return;
      el.style.transform = "";
    });
    [cornerLineRef.current, seamBridgeRef.current].forEach((el) => {
      if (!el) return;
      el.style.opacity = "";
    });

    // Langkah 3: Pulihkan transition CSS di frame berikutnya sesudah DOM sudah diam di posisi final
    if (typeof window !== "undefined") {
      clearTransitionRafRef.current = window.requestAnimationFrame(() => {
        clearTransitionRafRef.current = 0;
        animEls.forEach((el) => {
          if (el) el.style.transition = "";
        });
      });
    }
  }, [cancelDrawerAnimations]);

  // Pastikan inline style selalu bersih saat state sidebarOpen berubah (kecuali saat animasi snap masih berlangsung)
  useEffect(() => {
    if (!isSnapAnimatingRef.current) {
      clearDragStyles();
    }
  }, [sidebarOpen, clearDragStyles]);

  // Interactive fluid push-drawer controller (damped drag + Web Animations API 60 FPS anti-flick-drop)
  useEffect(() => {
    if (!user) return;

    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let dragStartClientX = 0;
    let dragStartOffset = 0;
    let activeDrawerWidth = 300;
    let lastSampleX = 0;
    let lastSampleTime = 0;
    let prevSampleX = 0;
    let prevSampleTime = 0;
    let isTracking = false;
    let isDragging = false;
    let dragRafId = 0;
    let targetDragPos = 0;
    let smoothedDragPos = 0;
    let lastRafTime = 0;

    const getDrawerWidth = () => {
      if (typeof window === "undefined") return 300;
      const measured = sidebarRef.current?.clientWidth || 0;
      return measured > 100 ? measured : Math.min(window.innerWidth * 0.78, 300);
    };

    const getLiveMainOffsetX = (fallback: number) => {
      try {
        if (mainRef.current) {
          const val = getComputedStyle(mainRef.current).transform;
          if (val && val !== "none") {
            const matrix = new DOMMatrixReadOnly(val);
            if (Number.isFinite(matrix.m41)) return matrix.m41;
          }
        }
      } catch {}
      return fallback;
    };

    const beginDragStyles = () => {
      if (snapResetTimerRef.current) {
        clearTimeout(snapResetTimerRef.current);
        snapResetTimerRef.current = null;
      }
      if (clearTransitionRafRef.current) {
        cancelAnimationFrame(clearTransitionRafRef.current);
        clearTransitionRafRef.current = 0;
      }
      hasActiveDragStylesRef.current = true;
      cancelDrawerAnimations();
      document.documentElement.setAttribute("data-drawer-dragging", "true");
      window.dispatchEvent(new CustomEvent("onemind-drawer-motion", { detail: true }));
      const sidebar = sidebarRef.current;
      const main = mainRef.current;
      const backdrop = backdropRef.current;

      if (sidebar) {
        sidebar.style.transition = "none";
        sidebar.style.opacity = "1";
        sidebar.style.visibility = "visible";
        sidebar.style.pointerEvents = "auto";
      }
      if (main) {
        main.style.transition = "none";
      }
      if (backdrop) {
        backdrop.style.transition = "none";
        backdrop.style.visibility = "visible";
        backdrop.style.pointerEvents = "auto";
      }
      if (cornerMasksWrapRef.current) {
        cornerMasksWrapRef.current.style.opacity = "1";
      }
      [topCornerMaskRef.current, bottomCornerMaskRef.current].forEach((el) => {
        if (!el) return;
        el.style.transition = "none";
      });
      [cornerLineRef.current, seamBridgeRef.current].forEach((el) => {
        if (!el) return;
        el.style.transition = "none";
      });
    };

    const applyDragPositions = (currentPos: number, drawerWidth: number) => {
      const clamped = Math.max(0, Math.min(currentPos, drawerWidth));
      const progress = drawerWidth > 0 ? clamped / drawerWidth : 0;
      const sidebar = sidebarRef.current;
      const main = mainRef.current;
      const backdrop = backdropRef.current;

      if (sidebar) {
        sidebar.style.transform = `translate3d(${clamped - drawerWidth}px, 0, 0)`;
      }
      if (main) {
        main.style.transform = `translate3d(${clamped}px, 0, 0)`;
      }
      if (backdrop) {
        backdrop.style.opacity = String(progress);
      }
      const cornerScale = `scale(${progress.toFixed(4)})`;
      if (topCornerMaskRef.current) {
        topCornerMaskRef.current.style.transform = cornerScale;
      }
      if (bottomCornerMaskRef.current) {
        bottomCornerMaskRef.current.style.transform = cornerScale;
      }
      if (cornerLineRef.current) {
        cornerLineRef.current.style.opacity = String(progress);
      }
      if (seamBridgeRef.current) {
        seamBridgeRef.current.style.opacity = String(progress);
      }
    };

    const stepDragFrame = (now: number) => {
      const dtSec = lastRafTime > 0 ? Math.min(0.05, Math.max(0.001, (now - lastRafTime) / 1000)) : 0.016;
      lastRafTime = now;

      const diff = targetDragPos - smoothedDragPos;
      if (Math.abs(diff) <= 0.35) {
        smoothedDragPos = targetDragPos;
        applyDragPositions(smoothedDragPos, activeDrawerWidth);
        dragRafId = 0;
        lastRafTime = 0;
        return;
      }

      // Exponential smoothing ~28 rad/s: lincah ikut flick cepat sekaligus halus tanpa jitter
      const alpha = 1 - Math.exp(-28 * dtSec);
      smoothedDragPos += diff * alpha;
      applyDragPositions(smoothedDragPos, activeDrawerWidth);
      dragRafId = window.requestAnimationFrame(stepDragFrame);
    };

    const scheduleDragPositions = (currentPos: number) => {
      targetDragPos = Math.max(0, Math.min(currentPos, activeDrawerWidth));
      if (dragRafId !== 0) return;
      lastRafTime = performance.now();
      dragRafId = window.requestAnimationFrame(stepDragFrame);
    };

    const runSnapAnimation = (fromPos: number, shouldOpen: boolean, drawerWidth: number, isFastFlick: boolean) => {
      const toPos = shouldOpen ? drawerWidth : 0;
      const fromProgress = drawerWidth > 0 ? Math.max(0, Math.min(1, fromPos / drawerWidth)) : 0;
      const toProgress = shouldOpen ? 1 : 0;

      // Hitung durasi proporsional sisa jarak (atau cepat halus saat flick) agar selalu terasa ringan & mulus
      const distanceRatio = drawerWidth > 0 ? Math.abs(toPos - fromPos) / drawerWidth : 1;
      const animDuration = isFastFlick
        ? Math.max(220, Math.round(330 * Math.max(0.45, distanceRatio)))
        : Math.max(240, Math.round(400 * Math.max(0.45, distanceRatio)));
      const easing = isFastFlick
        ? "cubic-bezier(0.16, 1, 0.3, 1)" // fast-flick: langsung meluncur ikut momentum jari lalu melambat lembut
        : "cubic-bezier(0.38, 0.05, 0.22, 1)"; // lepas pelan: ease-in & ease-out halus

      document.documentElement.setAttribute("data-drawer-dragging", "true");
      window.dispatchEvent(new CustomEvent("onemind-drawer-motion", { detail: true }));

      if (snapResetTimerRef.current) {
        clearTimeout(snapResetTimerRef.current);
        snapResetTimerRef.current = null;
      }
      if (clearTransitionRafRef.current) {
        cancelAnimationFrame(clearTransitionRafRef.current);
        clearTransitionRafRef.current = 0;
      }
      cancelDrawerAnimations();
      hasActiveDragStylesRef.current = true;
      isSnapAnimatingRef.current = true;
      sidebarOpenRef.current = shouldOpen;

      const anims: Animation[] = [];
      const opts: KeyframeAnimationOptions = {
        duration: animDuration,
        easing,
        fill: "forwards",
      };

      const sidebar = sidebarRef.current;
      const main = mainRef.current;
      const backdrop = backdropRef.current;

      // Selalu set nilai inline akhir terlebih dahulu agar saat WAAPI di-cancel tidak pernah jatuh ke posisi lama
      if (sidebar) {
        sidebar.style.transition = "none";
        sidebar.style.transform = `translate3d(${toPos - drawerWidth}px, 0, 0)`;
        sidebar.style.opacity = "1";
        sidebar.style.pointerEvents = shouldOpen ? "auto" : "none";
        sidebar.style.visibility = "visible";
        if (typeof sidebar.animate === "function") {
          anims.push(
            sidebar.animate(
              [
                { transform: `translate3d(${fromPos - drawerWidth}px, 0, 0)` },
                { transform: `translate3d(${toPos - drawerWidth}px, 0, 0)` },
              ],
              opts
            )
          );
        }
      }

      if (main) {
        main.style.transition = "none";
        main.style.transform = `translate3d(${toPos}px, 0, 0)`;
        if (typeof main.animate === "function") {
          anims.push(
            main.animate(
              [
                { transform: `translate3d(${fromPos}px, 0, 0)` },
                { transform: `translate3d(${toPos}px, 0, 0)` },
              ],
              opts
            )
          );
        }
      }

      if (backdrop) {
        backdrop.style.transition = "none";
        backdrop.style.opacity = String(toProgress);
        backdrop.style.pointerEvents = shouldOpen ? "auto" : "none";
        backdrop.style.visibility = "visible";
        if (typeof backdrop.animate === "function") {
          anims.push(backdrop.animate([{ opacity: fromProgress }, { opacity: toProgress }], opts));
        }
      }

      if (cornerMasksWrapRef.current) {
        cornerMasksWrapRef.current.style.opacity = "1";
      }

      [topCornerMaskRef.current, bottomCornerMaskRef.current].forEach((el) => {
        if (!el) return;
        el.style.transition = "none";
        el.style.transform = `scale(${toProgress})`;
        if (typeof el.animate === "function") {
          anims.push(
            el.animate(
              [{ transform: `scale(${fromProgress})` }, { transform: `scale(${toProgress})` }],
              opts
            )
          );
        }
      });

      [cornerLineRef.current, seamBridgeRef.current].forEach((el) => {
        if (!el) return;
        el.style.transition = "none";
        el.style.opacity = String(toProgress);
        if (typeof el.animate === "function") {
          anims.push(el.animate([{ opacity: fromProgress }, { opacity: toProgress }], opts));
        }
      });

      drawerAnimsRef.current = anims;

      snapResetTimerRef.current = setTimeout(() => {
        snapResetTimerRef.current = null;
        isSnapAnimatingRef.current = false;
        setSidebarOpen(shouldOpen);
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            clearDragStyles();
          });
        });
      }, animDuration + 24);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (typeof window === "undefined" || window.innerWidth >= 768) return;
      if (
        activeView === "admin" ||
        activeView === "videographer_admin" ||
        settingsOpen ||
        e.touches.length > 1 ||
        anyModalOpenRef.current ||
        modelPickerOpenRef.current ||
        Date.now() - modelPickerClosedAtRef.current < 350 ||
        document.querySelector(
          "[data-model-picker-popup], [data-radix-popper-content-wrapper], [aria-modal='true'], [role='dialog']",
        )
      ) {
        isTracking = false;
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true'], [data-no-sidebar-swipe], [data-scrubber], [role='slider']")) {
        isTracking = false;
        return;
      }

      const selection = window.getSelection();
      const hasActiveSelection =
        !!selection && (!selection.isCollapsed || (selection.toString() || "").trim().length > 0);
      if (hasActiveSelection) {
        isTracking = false;
        return;
      }

      if (dragRafId !== 0) {
        cancelAnimationFrame(dragRafId);
        dragRafId = 0;
      }

      const touch = e.touches[0];
      const now = performance.now();
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchStartTime = now;
      lastSampleX = touch.clientX;
      lastSampleTime = now;
      prevSampleX = touch.clientX;
      prevSampleTime = now;

      isTracking = true;
      isDragging = false;
    };

    const handleSelectionChange = () => {
      const selection = window.getSelection();
      const hasActiveSelection =
        !!selection && (!selection.isCollapsed || (selection.toString() || "").trim().length > 0);
      if (hasActiveSelection) {
        if (dragRafId !== 0) {
          cancelAnimationFrame(dragRafId);
          dragRafId = 0;
        }
        if (isDragging) {
          isSnapAnimatingRef.current = false;
          clearDragStyles();
        }
        isTracking = false;
        isDragging = false;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isTracking || typeof window === "undefined" || window.innerWidth >= 768) return;

      const touch = e.touches[0];
      const deltaX = touch.clientX - touchStartX;
      const deltaY = Math.abs(touch.clientY - touchStartY);
      const isCurrentlyOpen = sidebarOpenRef.current;

      if (!isDragging) {
        const dist = Math.hypot(deltaX, deltaY);
        if (dist < 6) return;

        if (deltaY > Math.abs(deltaX) * 1.2) {
          isTracking = false;
          return;
        }

        activeDrawerWidth = getDrawerWidth();
        const wasAnimating = isSnapAnimatingRef.current;
        const fallbackOffset = isCurrentlyOpen ? activeDrawerWidth : 0;
        const liveOffset = wasAnimating ? getLiveMainOffsetX(fallbackOffset) : fallbackOffset;

        if (wasAnimating && Math.abs(deltaX) > 6) {
          isDragging = true;
          isSnapAnimatingRef.current = false;
          dragStartClientX = touchStartX + (deltaX > 0 ? 6 : -6);
          dragStartOffset = Math.max(0, Math.min(liveOffset, activeDrawerWidth));
          smoothedDragPos = dragStartOffset;
          targetDragPos = dragStartOffset;
          beginDragStyles();
          applyDragPositions(dragStartOffset, activeDrawerWidth);
        } else if (!isCurrentlyOpen && deltaX > 6) {
          isDragging = true;
          isSnapAnimatingRef.current = false;
          dragStartClientX = touchStartX + 6;
          dragStartOffset = 0;
          smoothedDragPos = 0;
          targetDragPos = 0;
          beginDragStyles();
          applyDragPositions(0, activeDrawerWidth);
        } else if (isCurrentlyOpen && deltaX < -6) {
          isDragging = true;
          isSnapAnimatingRef.current = false;
          dragStartClientX = touchStartX - 6;
          dragStartOffset = activeDrawerWidth;
          smoothedDragPos = activeDrawerWidth;
          targetDragPos = activeDrawerWidth;
          beginDragStyles();
          applyDragPositions(activeDrawerWidth, activeDrawerWidth);
        } else if (!isCurrentlyOpen && deltaX < -15) {
          isTracking = false;
          return;
        } else {
          return;
        }
      }

      if (isDragging) {
        if (e.cancelable) e.preventDefault();

        const now = performance.now();
        if (now - lastSampleTime > 12) {
          prevSampleX = lastSampleX;
          prevSampleTime = lastSampleTime;
          lastSampleX = touch.clientX;
          lastSampleTime = now;
        }

        const currentPos = Math.max(
          0,
          Math.min(dragStartOffset + (touch.clientX - dragStartClientX), activeDrawerWidth)
        );

        scheduleDragPositions(currentPos);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!isTracking) return;
      isTracking = false;

      const touch = e.changedTouches[0];
      const now = performance.now();

      // Tangkap fast-flick yang selesai terlalu cepat sebelum threshold drag touchmove sempat memicu
      if (!isDragging) {
        const totalDx = touch.clientX - touchStartX;
        const totalDy = Math.abs(touch.clientY - touchStartY);
        const totalDt = Math.max(10, now - touchStartTime);
        const isCurrentlyOpen = sidebarOpenRef.current;
        if (totalDt < 220 && Math.abs(totalDx) > 38 && Math.abs(totalDx) > totalDy * 1.65) {
          const flickToOpen = !isCurrentlyOpen && totalDx > 38;
          const flickToClose = isCurrentlyOpen && totalDx < -38;
          if (flickToOpen || flickToClose) {
            justDraggedRef.current = true;
            setTimeout(() => {
              justDraggedRef.current = false;
            }, 80);
            const drawerWidth = getDrawerWidth();
            const liveStart = isSnapAnimatingRef.current
              ? getLiveMainOffsetX(isCurrentlyOpen ? drawerWidth : 0)
              : isCurrentlyOpen
              ? drawerWidth
              : 0;
            runSnapAnimation(Math.max(0, Math.min(liveStart, drawerWidth)), flickToOpen, drawerWidth, true);
          }
        }
        return;
      }

      isDragging = false;
      if (dragRafId !== 0) {
        cancelAnimationFrame(dragRafId);
        dragRafId = 0;
      }
      lastRafTime = 0;
      justDraggedRef.current = true;
      setTimeout(() => {
        justDraggedRef.current = false;
      }, 80);

      const selection = window.getSelection();
      const hasActiveSelection =
        !!selection && (!selection.isCollapsed || (selection.toString() || "").trim().length > 0);
      if (hasActiveSelection) {
        isSnapAnimatingRef.current = false;
        clearDragStyles();
        return;
      }

      const drawerWidth = activeDrawerWidth || getDrawerWidth();
      const rawCurrentPos = Math.max(
        0,
        Math.min(dragStartOffset + (touch.clientX - dragStartClientX), drawerWidth)
      );
      const fromPos = Math.max(0, Math.min(smoothedDragPos, drawerWidth));
      const progress = drawerWidth > 0 ? rawCurrentPos / drawerWidth : 0;

      const dt = Math.max(12, now - prevSampleTime);
      const instantVelocityX = (touch.clientX - prevSampleX) / dt; // px/ms

      let shouldOpen = sidebarOpenRef.current;
      if (Math.abs(instantVelocityX) > 0.25) {
        shouldOpen = instantVelocityX > 0;
      } else {
        shouldOpen = progress >= 0.42;
      }

      const isFastFlick = Math.abs(instantVelocityX) > 0.35;
      runSnapAnimation(fromPos, shouldOpen, drawerWidth, isFastFlick);
    };

    document.addEventListener("touchstart", handleTouchStart, { passive: true });
    document.addEventListener("touchmove", handleTouchMove, { passive: false });
    document.addEventListener("touchend", handleTouchEnd, { passive: true });
    document.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    document.addEventListener("selectionchange", handleSelectionChange);

    return () => {
      if (dragRafId !== 0) cancelAnimationFrame(dragRafId);
      cancelDrawerAnimations();
      document.removeEventListener("touchstart", handleTouchStart);
      document.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("touchend", handleTouchEnd);
      document.removeEventListener("touchcancel", handleTouchEnd);
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [user, settingsOpen, activeView, clearDragStyles, cancelDrawerAnimations]);

  // Load models from API
  useEffect(() => {
    fetch("/api/models")
      .then((res) => res.json())
      .then((data: { models?: ModelEntry[] }) => {
        if (data.models && Array.isArray(data.models) && data.models.length > 0) {
          setModels(data.models);
          setModel((prev) => {
            const exists = data.models?.some((m) => m.id === prev);
            return exists ? prev : (data.models?.[0]?.id || prev);
          });
        }
      })
      .catch(() => {});
  }, []);

  // Smart autoscroll: only scrolls vertically inside scrollContainerRef so horizontal drawer position never shifts
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (messages.length > 0) {
      if (!isUserScrolledUp) {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      }
    } else {
      el.scrollTop = 0;
    }
    if (el.scrollLeft !== 0) {
      el.scrollLeft = 0;
    }
  }, [messages, statusMessage, isUserScrolledUp]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    setIsUserScrolledUp(!isNearBottom);
  };

  useEffect(() => {
    if (authLoading) return;

    const currentUserId = user?.id ?? null;

    // GUARD KETAT:
    // Pastikan sessions yang ada di memori memang milik user yang sedang aktif!
    // Ini 100% mencegah data akun lama tertulis ke akun baru saat pergantian login.
    if (sessionsOwnerIdRef.current !== currentUserId) {
      return;
    }

    try {
      const sessionsKey = getSessionsStorageKey(currentUserId);
      const activeKey = getActiveSessionStorageKey(currentUserId);

      // Hapus data foto/file agar tidak pernah masuk ke database / localStorage (cuma sekali pakai)
      const sessionsToSave = sessions.map((sess) => ({
        ...sess,
        messages: sess.messages.map(({ image, ...rest }) => rest),
      }));

      localStorage.setItem(sessionsKey, JSON.stringify(sessionsToSave));
      if (activeSessionId) {
        localStorage.setItem(activeKey, activeSessionId);
      }

      // Simpan dan sinkronkan ke database Supabase HANYA jika:
      // 1. Pengguna sedang login (ada currentUserId)
      // 2. Sesi server sudah selesai dimuat pertama kali (Mencegah cache desktop kosong/basi menimpa riwayat server)
      if (
        currentUserId &&
        historySyncedForRef.current === currentUserId
      ) {
        const hasMessages = sessionsToSave.length > 0 && sessionsToSave.some((s) => s.messages && s.messages.length > 0);
        const timer = setTimeout(async () => {
          if (
            sessionsOwnerIdRef.current === currentUserId &&
            historySyncedForRef.current === currentUserId
          ) {
            if (hasMessages) {
              // 1. Coba simpan via endpoint internal /api/chat/history
              let apiSaved = false;
              try {
                const res = await fetch("/api/chat/history", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ userId: currentUserId, messages: sessionsToSave }),
                });
                if (res.ok) apiSaved = true;
              } catch {}

              // 2. Fallback ke direct Supabase client jika API gagal
              if (!apiSaved) {
                supabase
                  .from("chat_history")
                  .upsert({
                    user_id: currentUserId,
                    messages: sessionsToSave,
                    updated_at: new Date().toISOString(),
                  })
                  .then(({ error }) => {
                    if (error) console.warn("[supabase] save chat_history error:", error.message);
                  });
              }
            } else {
              // Jika seluruh pesan/sesi telah dihapus, pastikan baris di Supabase juga dikosongkan permanen
              fetch(`/api/chat/history?userId=${encodeURIComponent(currentUserId)}`, { method: "DELETE" }).catch(() => {});
              supabase
                .from("chat_history")
                .upsert({
                  user_id: currentUserId,
                  messages: [],
                  updated_at: new Date().toISOString(),
                })
                .then(() => {});
            }
          }
        }, 1000);

        return () => clearTimeout(timer);
      }
    } catch {}
  }, [sessions, activeSessionId]);

  const closeSidebarOnMobile = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      if (snapResetTimerRef.current) {
        clearTimeout(snapResetTimerRef.current);
        snapResetTimerRef.current = null;
      }
      isSnapAnimatingRef.current = false;
      sidebarOpenRef.current = false;
      clearDragStyles();
      setSidebarOpen(false);
    }
  };

  const updateAssistantContent = (id: string, text: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, content: text } : m))
    );
  };

  const updateAssistantSources = (id: string, sources: SearchSource[]) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, sources } : m))
    );
  };

  const updateAssistantSearchError = (id: string, err: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, searchError: err } : m))
    );
  };

  const sendMessage = async (customPrompt?: string, historyOverride?: ChatMessage[]) => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    const activeImage = selectedImage;
    const activeFile = selectedFile;
    const rawText = (customPrompt || input).trim();
    const text =
      rawText ||
      (activeImage
        ? "Tolong analisis dan jelaskan foto ini secara rinci."
        : activeFile
        ? `Tolong analisis isi file ${activeFile.name} ini.`
        : "");
    if ((!text && !activeImage && !activeFile) || isStreaming) return;

    stopDictation();
    setSelectedImage(null);
    setSelectedFile(null);
    closeSidebarOnMobile();
    setError(null);
    setIsStreaming(true);
    setIsUserScrolledUp(false);
    if (webSearchEnabled) {
      setStatusMessage("Browsing the web...");
    } else {
      setStatusMessage(null);
    }

    const controller = new AbortController();
    abortRef.current = controller;

    // Timeout berbasis aktivitas (heartbeat): hanya abort jika server macet/tidak mengirim data sama sekali
    let timeoutId: NodeJS.Timeout | null = null;
    const resetActivityTimer = (ms = 90000) => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        controller.abort("TIMEOUT");
      }, ms);
    };

    const isCurrentDeepSeek = model.toLowerCase().includes("deepseek");
    resetActivityTimer(isCurrentDeepSeek || Boolean(activeImage) ? 120000 : 90000);

    let assistantId = "";
    let userMsgId = "";
    let modelToUse = model;
    if (
      activeImage &&
      model !== "novita:apodex/apodex-1.1-mini" &&
      !isVisionSupported(model)
    ) {
      const geminiVision =
        models.find((m) => m.id === "gemini:gemini-3.5-flash-lite") ||
        models.find((m) => m.id.toLowerCase().includes("gemini-3.5-flash-lite")) ||
        models.find((m) => m.id.toLowerCase().includes("flash-lite")) ||
        models.find((m) => m.id.toLowerCase().includes("gemini"));
      if (geminiVision && subscription?.plan && subscription.plan !== "free") {
        modelToUse = geminiVision.id;
        setModel(geminiVision.id);
      } else {
        modelToUse = "novita:apodex/apodex-1.1-mini";
        setModel("novita:apodex/apodex-1.1-mini");
      }
    }

    const currentModelObj = models.find((m) => m.id === modelToUse) || FALLBACK_MODELS[0];

    const hasMultimodalAttachment = Boolean(activeImage || (activeFile?.dataUrl && !activeFile?.content));

    // Jika user mengirim foto atau dokumen binary dengan model yang tidak mendukung vision/multimodal
    if (hasMultimodalAttachment && !isVisionSupported(currentModelObj.id)) {
      if (timeoutId) clearTimeout(timeoutId);
      setError(null);
      userMsgId = generateUUID();
      const userMsg: ChatMessage = {
        id: userMsgId,
        role: "user",
        content: text,
        image: activeImage || activeFile?.dataUrl || undefined,
        fileName: activeFile?.name,
      };

      assistantId = generateUUID();
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: getVisionUnsupportedNotice(currentModelObj.label),
      };

      const baseHistory = historyOverride !== undefined ? historyOverride : messages;
      setMessages([...baseHistory, userMsg, assistantMsg]);
      if (!customPrompt) {
        setInput("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
      }
      setSelectedImage(null);
      setSelectedFile(null);

      // Foto/dokumen dibersihkan setelah respon selesai (sesuai brief foto tidak masuk database)
      setTimeout(() => {
        setMessages((prev) =>
          prev.map((m) => (m.id === userMsgId ? { ...m, image: undefined } : m))
        );
      }, 1000);

      setIsStreaming(false);
      return;
    }

    try {
      userMsgId = generateUUID();
      const userMsg: ChatMessage = {
        id: userMsgId,
        role: "user",
        content: text,
        image: activeImage || activeFile?.dataUrl || undefined,
        fileName: activeFile?.name,
      };

      assistantId = generateUUID();
      const assistantMsg: ChatMessage = {
        id: assistantId,
        role: "assistant",
        content: "",
        model: cleanModelLabel(currentModelObj.label),
      };

      const baseHistory = historyOverride !== undefined ? historyOverride : messages;
      const updatedMessages = [...baseHistory, userMsg, assistantMsg];
      setMessages(updatedMessages);
      if (!customPrompt) {
        setInput("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
      }

      const systemPrompt = getSystemPrompt(currentModelObj);

      const apiMessages = [
        ...(systemPrompt ? [{ role: "system" as const, content: systemPrompt }] : []),
        ...updatedMessages
          .filter((m) => m.id !== assistantId)
          .map((m) => {
            let content = m.content;
            let image = m.image;
            if (m.id === userMsgId && activeFile) {
              if (activeFile.content) {
                content = `[File terlampir: ${activeFile.name}]\n\`\`\`\n${activeFile.content}\n\`\`\`\n\n${text || "Tolong analisis isi file ini."}`;
              } else if (activeFile.dataUrl) {
                image = activeFile.dataUrl;
                content = text || `Tolong baca, analisis, dan jelaskan isi file ${activeFile.name} ini secara lengkap.`;
              }
            }
            return {
              role: m.role,
              content,
              image,
            };
          }),
      ];

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: modelToUse,
          messages: apiMessages,
          webSearch: webSearchEnabled,
          taskType: "chat",
          userId: user?.id || "guest",
          effortLevel,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta",
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        let errDetail = `HTTP ${res.status}`;
        let errJson: {
          error?: string;
          detail?: string;
          isLimit?: boolean;
          isOverloaded?: boolean;
          isVisionUnsupported?: boolean;
          requiresUpgrade?: boolean;
          creditsExhausted?: boolean;
          creditType?: string;
          resetsInDays?: number;
          model?: string;
        } = {};
        try {
          errJson = (await res.json());
          errDetail = errJson.error || errJson.detail || errDetail;
        } catch {
          const errRaw = await res.text().catch(() => "");
          if (errRaw) errDetail = errRaw.slice(0, 200);
        }

        // Handle 403 Forbidden: Model Locked for Free Tier
        if (res.status === 403 && errJson.requiresUpgrade) {
          setError(null);
          setSelectedLockedModelName(cleanModelLabel(activeModelObj.label));
          setShowUpgradeModal(true);
          updateAssistantContent(
            assistantId,
            "🔒 Model ini hanya tersedia untuk pengguna Usick One Pro. Silakan upgrade paket Anda untuk menggunakan model eksternal."
          );
          return;
        }

        // Handle 402 Payment Required: Credit Balance Exhausted
        if (res.status === 402 && errJson.creditsExhausted) {
          setError(null);
          setShowPricingModal(true);
          updateAssistantContent(
            assistantId,
            `⚠️ Saldo ${errJson.creditType === "code" ? "Code" : "AI"} Credits Anda telah habis. Kuota akan direset otomatis dalam ${errJson.resetsInDays || 30} hari atau Anda dapat melakukan upgrade ke Pro.`
          );
          return;
        }

        // Deteksi jika model tidak support analisis gambar / foto
        // PENTING: User meminta "kalo misal ada yang tidak support kasih chat keterangan aja, jangan pop up merah diatas"
        const isVisionUnsupported =
          Boolean(errJson.isVisionUnsupported) ||
          (Boolean(activeImage) && (
            res.status === 400 ||
            res.status === 422 ||
            errDetail.toLowerCase().includes("image") ||
            errDetail.toLowerCase().includes("vision") ||
            errDetail.toLowerCase().includes("multimodal") ||
            errDetail.toLowerCase().includes("tidak mendukung")
          ));

        if (isVisionUnsupported) {
          setError(null);
          const noticeMsg =
            errJson.error || getVisionUnsupportedNotice(activeModelObj.label);
          updateAssistantContent(assistantId, noticeMsg);
          return;
        }

        // Deteksi jika model sedang overload / antrean sibuk sementara
        const isOverload =
          res.status === 503 ||
          Boolean(errJson.isOverloaded) ||
          errDetail.toLowerCase().includes("overload") ||
          errDetail.toLowerCase().includes("temporary unavailable") ||
          errDetail.toLowerCase().includes("high demand");

        if (isOverload) {
          setError(null);
          updateAssistantContent(
            assistantId,
            "⏳ **Model sedang mengalami lonjakan antrean (overload sementara).**\n\nPenyedia upstream sedang sibuk melayani trafik tinggi saat ini. Silakan coba kirim ulang dalam beberapa saat, atau pilih model lain yang tersedia pada menu pilihan model."
          );
          return;
        }

        // Deteksi apakah model terkena rate limit, quota exceeded, server timeout, atau antrean offline
        const isLimit =
          Boolean(errJson.isLimit) ||
          res.status === 429 ||
          res.status === 402 ||
          res.status === 504 ||
          errDetail.toLowerCase().includes("rate limit") ||
          errDetail.toLowerCase().includes("quota") ||
          errDetail.toLowerCase().includes("limit") ||
          errDetail.toLowerCase().includes("exceeded") ||
          errDetail.toLowerCase().includes("exhausted") ||
          errDetail.toLowerCase().includes("capacity") ||
          errDetail.toLowerCase().includes("overloaded") ||
          errDetail.toLowerCase().includes("timeout") ||
          errDetail.toLowerCase().includes("antrean") ||
          errDetail.toLowerCase().includes("insufficient_quota");

        if (isLimit && model !== "novita:apodex/apodex-1.1-mini") {
          const expireAt = Date.now() + 5 * 60 * 1000; // Cooldown 5 menit, setelah itu auto-aktif kembali
          setDisabledModels((prev) => {
            const next = { ...prev, [model]: expireAt };
            try {
              localStorage.setItem("usick-disabled-models", JSON.stringify(next));
            } catch {}
            return next;
          });

          // Otomatis pindah ke model alternatif yang masih aktif (untuk Free user kembali ke Usick One)
          const isFreePlan = !subscription || subscription.plan === "free";
          const availableModel = isFreePlan
            ? models.find((m) => m.id === "novita:apodex/apodex-1.1-mini")
            : models.find((m) => m.id !== model && (!disabledModels[m.id] || disabledModels[m.id] <= Date.now()));
          if (availableModel) {
            setModel(availableModel.id);
            errDetail += ` (Model "${cleanModelLabel(activeModelObj.label)}" telah dinonaktifkan sementara karena mencapai limit. Dialihkan ke ${cleanModelLabel(availableModel.label)}).`;
          }
        }

        throw new Error(errDetail);
      }

      if (!res.body) {
        throw new Error("Server tidak mengembalikan respons stream.");
      }

      const reader = res.body.getReader();
      readerRef.current = reader;
      const decoder = new TextDecoder("utf-8");
      let fullText = "";
      let buffer = "";
      let hasReceivedContent = false;
      let reasoningBuffer = "";
      let rawContentBuffer = "";
      let lastProcessedLength = 0;
      let pendingSources: SearchSource[] | null = null;
      let pendingSearchError: string | null = null;
      const isCoderModel = model.toLowerCase().includes("coder");

      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

      const extractCleanAnswer = (raw: string) => {
        const lower = raw.toLowerCase();
        const lastOpenThink = lower.lastIndexOf("<think>");
        const lastCloseThink = lower.lastIndexOf("</think>");
        const lastOpenThought = lower.lastIndexOf("<thought>");
        const lastCloseThought = lower.lastIndexOf("</thought>");
        const isThinking =
          (lastOpenThink !== -1 && (lastCloseThink === -1 || lastOpenThink > lastCloseThink)) ||
          (lastOpenThought !== -1 && (lastCloseThought === -1 || lastOpenThought > lastCloseThought));

        let clean = raw
          .replace(/<think>[\s\S]*?<\/think>/gi, "")
          .replace(/<thought>[\s\S]*?<\/thought>/gi, "");
        if (isThinking) {
          clean = clean
            .replace(/<think>[\s\S]*$/gi, "")
            .replace(/<thought>[\s\S]*$/gi, "");
        }
        return { answer: clean.trimStart(), isThinking };
      };

      const appendSmoothly = async (textChunk: string) => {
        if (!textChunk || controller.signal.aborted) return;
        // Jika chunk pendek (1-4 karakter), langsung tampilkan instan
        if (textChunk.length <= 4) {
          fullText += textChunk;
          updateAssistantContent(assistantId, fullText);
          return;
        }

        // Animasi mengetik adaptif agar tidak menahan pembacaan stream dari server
        const step = Math.max(4, Math.ceil(textChunk.length / 8));
        for (let i = 0; i < textChunk.length; i += step) {
          if (controller.signal.aborted) return;
          const slice = textChunk.slice(i, i + step);
          fullText += slice;
          updateAssistantContent(assistantId, fullText);
          if (i + step < textChunk.length) {
            await sleep(6);
          }
        }
      };

      const processContentChunk = async (contentText: string) => {
        rawContentBuffer += contentText;
        const { answer } = extractCleanAnswer(rawContentBuffer);

        if (answer.length > lastProcessedLength) {
          const delta = answer.slice(lastProcessedLength);
          lastProcessedLength = answer.length;
          hasReceivedContent = true;
          await appendSmoothly(delta);
        }
      };

      while (true) {
        if (controller.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done || controller.signal.aborted) break;

        // Reset timer heartbeat: selama token/data masih mengalir dari AI, jangan pernah abort!
        resetActivityTimer(isCurrentDeepSeek || Boolean(activeImage) ? 120000 : 90000);

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (controller.signal.aborted) break;
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data:")) continue;

          const data = trimmed.slice(5).trim();
          if (data === "[DONE]") continue;

          try {
            const chunk = JSON.parse(data) as StreamChunk;
            if (chunk.type === "sources" && Array.isArray(chunk.sources)) {
              // Tunda pemunculan sumber referensi browse hingga seluruh jawaban AI selesai
              pendingSources = chunk.sources;
            } else if (chunk.type === "search_error" && chunk.error) {
              pendingSearchError = chunk.error;
            } else if (chunk.type === "credit_usage") {
              setSubscription((prev) => {
                if (!prev) return prev;
                if (chunk.creditType === "code") {
                  return {
                    ...prev,
                    codeCredits:
                      typeof chunk.remainingCredits === "number"
                        ? chunk.remainingCredits
                        : Math.max(0, prev.codeCredits - (chunk.creditsUsed || 1)),
                  };
                } else {
                  return {
                    ...prev,
                    aiCredits:
                      typeof chunk.remainingCredits === "number"
                        ? chunk.remainingCredits
                        : Math.max(0, prev.aiCredits - (chunk.creditsUsed || 1)),
                  };
                }
              });
            } else {
              const contentText =
                chunk.choices?.[0]?.delta?.content ||
                chunk.choices?.[0]?.message?.content;
              const reasoningText = (chunk.choices?.[0]?.delta as unknown as { reasoning_content?: string })?.reasoning_content;

              if (contentText) {
                await processContentChunk(contentText);
              } else if (reasoningText) {
                // Khusus model coder (qwen3-coder) yang seluruh jawabannya dibungkus oleh provider di reasoning_content
                if (isCoderModel) {
                  await appendSmoothly(reasoningText);
                } else {
                  reasoningBuffer += reasoningText;
                }
              }
            }
          } catch {}
        }
      }

      if (!controller.signal.aborted && buffer.trim()) {
        const trimmed = buffer.trim();
        if (trimmed.startsWith("data:")) {
          const data = trimmed.slice(5).trim();
          if (data !== "[DONE]") {
            try {
              const chunk = JSON.parse(data) as StreamChunk;
              if (chunk.type === "sources" && Array.isArray(chunk.sources)) {
                pendingSources = chunk.sources;
              } else if (chunk.type === "search_error" && chunk.error) {
                pendingSearchError = chunk.error;
              } else {
                const contentText =
                  chunk.choices?.[0]?.delta?.content ||
                  chunk.choices?.[0]?.message?.content;
                const reasoningText = (chunk.choices?.[0]?.delta as unknown as { reasoning_content?: string })?.reasoning_content;

                if (contentText) {
                  await processContentChunk(contentText);
                } else if (reasoningText && isCoderModel) {
                  await appendSmoothly(reasoningText);
                } else if (reasoningText) {
                  reasoningBuffer += reasoningText;
                }
              }
            } catch {}
          }
        }
      }

      // Safety Fallback & Final Sync: Pastikan seluruh respons selesai ter-render lengkap tanpa terpotong
      if (!controller.signal.aborted && !fullText.trim()) {
        if (rawContentBuffer.trim()) {
          const fallbackClean = rawContentBuffer
            .replace(/<think>[\s\S]*?<\/think>/gi, "")
            .replace(/<thought>[\s\S]*?<\/thought>/gi, "")
            .replace(/<\/?think>/gi, "")
            .replace(/<\/?thought>/gi, "")
            .trim();
          if (fallbackClean) {
            setStatusMessage(null);
            await appendSmoothly(fallbackClean);
          }
        } else if (
          reasoningBuffer.trim() &&
          !/^(Thinking Process|1\.\s*\*\*Analyze)/i.test(reasoningBuffer.trim())
        ) {
          setStatusMessage(null);
          await appendSmoothly(reasoningBuffer.trim());
        }
      } else if (!controller.signal.aborted && rawContentBuffer.trim()) {
        const { answer: finalClean } = extractCleanAnswer(rawContentBuffer);
        const resolvedText = finalClean.trim() || rawContentBuffer.replace(/<\/?(think|thought)[^>]*>/gi, "").trim();
        if (resolvedText && resolvedText.length > fullText.trim().length) {
          fullText = resolvedText;
          updateAssistantContent(assistantId, fullText);
        }
      }

      setStatusMessage(null);

      // Tampilkan referensi web setelah seluruh respons chat dari AI selesai terkirim
      if (!controller.signal.aborted) {
        if (pendingSources && pendingSources.length > 0) {
          updateAssistantSources(assistantId, pendingSources);
        }
        if (pendingSearchError) {
          updateAssistantSearchError(assistantId, pendingSearchError);
        }
      }
    } catch (err) {
      if (controller.signal.aborted && controller.signal.reason === "TIMEOUT") {
        const timeoutMsg = "Koneksi ke AI melebihi batas waktu (timeout). Server model sedang sibuk, antre, atau offline. Silakan coba model lain.";
        setError(timeoutMsg);
        if (assistantId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: timeoutMsg,
                  }
                : m
            )
          );
        }
      } else if ((err as Error).name === "AbortError" || controller.signal.aborted) {
        return;
      } else {
        console.error("Chat error:", err);
        const errMsg = (err as Error).message;
        setError(errMsg);
        if (assistantId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content:
                      errMsg && errMsg !== "Failed to fetch"
                        ? errMsg
                        : "Maaf, terjadi kesalahan saat menghubungi AI. Periksa koneksi atau periksa pesan error di atas.",
                  }
                : m
            )
          );
        }
      }
    } finally {
      // Sesuai permintaan user: foto cuma sekali pakai saat analisis, setelah analisis selesai langsung hilang
      if (activeImage && userMsgId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === userMsgId ? { ...m, image: undefined } : m))
        );
      }
      if (timeoutId) clearTimeout(timeoutId);
      setIsStreaming(false);
      setStatusMessage(null);
      abortRef.current = null;
      if (readerRef.current) {
        try {
          readerRef.current.cancel();
        } catch {}
        readerRef.current = null;
      }
      textareaRef.current?.focus();
    }
  };

  const handleStop = () => {
    if (abortRef.current) {
      try {
        abortRef.current.abort();
      } catch {}
      abortRef.current = null;
    }
    if (readerRef.current) {
      try {
        readerRef.current.cancel();
      } catch {}
      readerRef.current = null;
    }
    setIsStreaming(false);
    setStatusMessage(null);
  };

  const newChat = () => {
    if (abortRef.current) {
      try {
        abortRef.current.abort();
      } catch {}
      abortRef.current = null;
    }
    if (readerRef.current) {
      try {
        readerRef.current.cancel();
      } catch {}
      readerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
    }
    stopDictation();
    closeSidebarOnMobile();
    setIsTemporaryChat(false);
    setTemporaryMessages([]);
    setError(null);
    setIsStreaming(false);
    setStatusMessage(null);
    setIsUserScrolledUp(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
      scrollContainerRef.current.scrollLeft = 0;
    }
    const newId = generateUUID();
    setActiveSessionId(newId);
    try {
      localStorage.setItem(getActiveSessionStorageKey(user?.id), newId);
    } catch {}
  };

  const toggleTemporaryChat = () => {
    if (abortRef.current) {
      try {
        abortRef.current.abort();
      } catch {}
      abortRef.current = null;
    }
    if (readerRef.current) {
      try {
        readerRef.current.cancel();
      } catch {}
      readerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
    }
    stopDictation();
    closeSidebarOnMobile();
    setError(null);
    setIsStreaming(false);
    setStatusMessage(null);
    setIsUserScrolledUp(false);
    setInput("");
    setSelectedImage(null);
    setSelectedFile(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
      scrollContainerRef.current.scrollLeft = 0;
    }
    setTemporaryMessages([]);
    setIsTemporaryChat((prev) => !prev);
  };

  const switchSession = (sessionId: string) => {
    setActiveView("chats");
    if (sessionId === activeSessionId && !isTemporaryChat) {
      closeSidebarOnMobile();
      return;
    }
    if (abortRef.current) {
      try {
        abortRef.current.abort();
      } catch {}
      abortRef.current = null;
    }
    if (readerRef.current) {
      try {
        readerRef.current.cancel();
      } catch {}
      readerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
    }
    closeSidebarOnMobile();
    setIsTemporaryChat(false);
    setTemporaryMessages([]);
    setError(null);
    setIsStreaming(false);
    setStatusMessage(null);
    setIsUserScrolledUp(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
      scrollContainerRef.current.scrollLeft = 0;
    }
    setActiveSessionId(sessionId);
    try {
      localStorage.setItem(getActiveSessionStorageKey(user?.id), sessionId);
    } catch {}
  };

  const deleteSession = (sessionId: string) => {
    const currentUserId = user?.id ?? null;
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== sessionId);
      const nextActiveId = activeSessionId === sessionId
        ? (next.length > 0 ? next[0].id : generateUUID())
        : activeSessionId;

      if (activeSessionId === sessionId) {
        setActiveSessionId(nextActiveId);
      }

      // 1. Simpan langsung ke localStorage seketika
      try {
        const toSave = next.map((s) => ({
          ...s,
          messages: s.messages.map(({ image: _img, ...rest }) => rest),
        }));
        localStorage.setItem(getSessionsStorageKey(currentUserId), JSON.stringify(toSave));
        localStorage.setItem(getActiveSessionStorageKey(currentUserId), nextActiveId);
      } catch {}

      // 2. Langsung hapus dan sinkronkan ke database Supabase secara real-time
      if (currentUserId) {
        const cleanSessions = next.map((s) => ({
          ...s,
          messages: s.messages.map(({ image: _img, ...rest }) => rest),
        }));

        if (cleanSessions.length === 0 || !cleanSessions.some((s) => s.messages && s.messages.length > 0)) {
          fetch(`/api/chat/history?userId=${encodeURIComponent(currentUserId)}`, { method: "DELETE" }).catch(() => {});
          supabase
            .from("chat_history")
            .upsert({
              user_id: currentUserId,
              messages: [],
              updated_at: new Date().toISOString(),
            })
            .then(() => {});
        } else {
          fetch("/api/chat/history", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: currentUserId, messages: cleanSessions }),
          }).catch(() => {});
          supabase
            .from("chat_history")
            .upsert({
              user_id: currentUserId,
              messages: cleanSessions,
              updated_at: new Date().toISOString(),
            })
            .then(() => {});
        }
      }

      return next;
    });
  };

  const deleteMessage = (messageId: string) => {
    if (isTemporaryChatRef.current) {
      setTemporaryMessages((prev) => prev.filter((m) => m.id !== messageId));
      return;
    }
    const currentUserId = user?.id ?? null;
    setMessages((prev) => {
      const nextMsgs = prev.filter((m) => m.id !== messageId);
      setSessions((prevSessions) => {
        const curId = activeSessionIdRef.current;
        const nextSessions = prevSessions.map((s) =>
          s.id === curId ? { ...s, messages: nextMsgs, updatedAt: Date.now() } : s
        );

        if (currentUserId) {
          const clean = nextSessions.map((s) => ({
            ...s,
            messages: s.messages.map(({ image: _img, ...rest }) => rest),
          }));

          fetch("/api/chat/history", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: currentUserId, messages: clean }),
          }).catch(() => {});
          supabase
            .from("chat_history")
            .upsert({
              user_id: currentUserId,
              messages: clean,
              updated_at: new Date().toISOString(),
            })
            .then(() => {});
        }

        return nextSessions;
      });
      return nextMsgs;
    });
  };

  const togglePinSession = (sessionId: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === sessionId ? { ...s, pinned: !s.pinned } : s))
    );
    setSessionMenuId(null);
  };

  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isLongPressTriggeredRef = useRef(false);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const startLongPress = (sessionId: string) => {
    isLongPressTriggeredRef.current = false;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      isLongPressTriggeredRef.current = true;
      setSessionMenuId(sessionId);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        try {
          navigator.vibrate(35);
        } catch {}
      }
    }, 450);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const clearAllSessions = () => {
    if (abortRef.current) {
      try {
        abortRef.current.abort();
      } catch {}
      abortRef.current = null;
    }
    if (readerRef.current) {
      try {
        readerRef.current.cancel();
      } catch {}
      readerRef.current = null;
    }
    closeSidebarOnMobile();
    setError(null);
    setIsStreaming(false);
    setStatusMessage(null);
    setIsUserScrolledUp(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
      scrollContainerRef.current.scrollLeft = 0;
    }
    setSessions([]);
    const newId = generateUUID();
    setActiveSessionId(newId);
    try {
      const currentUserId = user?.id ?? null;
      localStorage.removeItem(getSessionsStorageKey(currentUserId));
      localStorage.removeItem(getActiveSessionStorageKey(currentUserId));
      if (currentUserId) {
        // Hapus melalui API endpoint dan Supabase
        fetch(`/api/chat/history?userId=${encodeURIComponent(currentUserId)}`, { method: "DELETE" }).catch(() => {});
        supabase
          .from("chat_history")
          .upsert({
            user_id: currentUserId,
            messages: [],
            updated_at: new Date().toISOString(),
          })
          .then(() => {});
      }
    } catch {}
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Hindari trigger saat user sedang menggunakan IME composition
    if (e.nativeEvent.isComposing) return;

    // Shortcut desktop: Ctrl+Enter atau Cmd+Enter untuk kirim pesan cepat
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      sendMessage();
      return;
    }

    if (e.key === "Enter") {
      // Deteksi perangkat mobile (touch screen / virtual keyboard)
      const isMobile =
        typeof window !== "undefined" &&
        (window.matchMedia("(pointer: coarse)").matches ||
          /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));

      // Desktop: Enter saja mengirim chat, Shift+Enter membuat baris baru / spasi ke bawah
      if (!isMobile) {
        if (e.shiftKey) {
          setTimeout(autoResize, 0);
          return;
        }
        e.preventDefault();
        sendMessage();
        return;
      }

      // Khusus mobile: Enter keyboard selalu membuat baris baru / spasi ke bawah
      setTimeout(autoResize, 0);
    }
  };

  const autoResize = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.value.trim()) {
      el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    }
  };

  useEffect(() => {
    if (!input && textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }, [input]);

  const syncLiveInput = useCallback(() => {
    if (dictationCancelledRef.current) return;
    const combined = [
      dictationPrefixRef.current,
      dictationCommittedRef.current,
      dictationDisplayedInterimRef.current,
    ]
      .filter(Boolean)
      .join(" ");
    setInput(combined);
    requestAnimationFrame(() => {
      autoResize();
    });
  }, []);

  const stopWordRevealTimer = useCallback(() => {
    if (dictationWordTimerRef.current) {
      clearInterval(dictationWordTimerRef.current);
      dictationWordTimerRef.current = null;
    }
  }, []);

  const pushTargetInterim = useCallback(
    (nextText: string, immediate = false) => {
      if (dictationCancelledRef.current) return;
      const clean = nextText.trim();
      dictationTargetInterimRef.current = clean;

      if (immediate) {
        stopWordRevealTimer();
        dictationDisplayedInterimRef.current = clean;
        syncLiveInput();
        return;
      }

      if (!clean) return;

      if (!dictationWordTimerRef.current) {
        dictationWordTimerRef.current = setInterval(() => {
          if (dictationCancelledRef.current) {
            stopWordRevealTimer();
            return;
          }
          const targetWords = dictationTargetInterimRef.current
            .split(/\s+/)
            .filter(Boolean);
          const currWords = dictationDisplayedInterimRef.current
            .split(/\s+/)
            .filter(Boolean);

          if (targetWords.length === 0) {
            dictationDisplayedInterimRef.current = "";
            syncLiveInput();
            stopWordRevealTimer();
            return;
          }

          let common = 0;
          while (
            common < currWords.length &&
            common < targetWords.length &&
            currWords[common] === targetWords[common]
          ) {
            common += 1;
          }

          let nextDisplayed: string;
          if (common < currWords.length && currWords.length > targetWords.length) {
            nextDisplayed = targetWords.join(" ");
          } else if (common < currWords.length) {
            const nextCount = Math.min(targetWords.length, currWords.length);
            nextDisplayed = targetWords.slice(0, nextCount).join(" ");
          } else if (currWords.length < targetWords.length) {
            nextDisplayed = targetWords.slice(0, currWords.length + 1).join(" ");
          } else {
            nextDisplayed = targetWords.join(" ");
          }

          if (nextDisplayed !== dictationDisplayedInterimRef.current) {
            dictationDisplayedInterimRef.current = nextDisplayed;
            syncLiveInput();
          }

          if (nextDisplayed === dictationTargetInterimRef.current) {
            stopWordRevealTimer();
          }
        }, 38);
      }
    },
    [stopWordRevealTimer, syncLiveInput]
  );

  const closeLiveWsImmediate = useCallback(() => {
    if (dictationLiveFinishTimerRef.current) {
      clearTimeout(dictationLiveFinishTimerRef.current);
      dictationLiveFinishTimerRef.current = null;
    }
    const ws = dictationLiveWsRef.current;
    dictationLiveWsRef.current = null;
    if (ws) {
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close(1000);
        }
      } catch {}
    }
  }, []);

  const releaseFallbackMedia = useCallback(() => {
    setMicVoiceActive(false);
    dictationStopFlushRef.current = null;
    if (dictationVadTimerRef.current) {
      clearInterval(dictationVadTimerRef.current);
      dictationVadTimerRef.current = null;
    }
    if (dictationInterimAbortRef.current) {
      try {
        dictationInterimAbortRef.current.abort();
      } catch {}
      dictationInterimAbortRef.current = null;
    }
    if (dictationScriptNodeRef.current) {
      try {
        dictationScriptNodeRef.current.onaudioprocess = null;
        dictationScriptNodeRef.current.disconnect();
      } catch {}
      dictationScriptNodeRef.current = null;
    }
    if (dictationZeroGainRef.current) {
      try {
        dictationZeroGainRef.current.disconnect();
      } catch {}
      dictationZeroGainRef.current = null;
    }
    if (dictationMediaStreamRef.current) {
      try {
        dictationMediaStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
      } catch {}
      dictationMediaStreamRef.current = null;
    }
    if (dictationAudioCtxRef.current) {
      try {
        dictationAudioCtxRef.current.close().catch(() => {});
      } catch {}
      dictationAudioCtxRef.current = null;
    }
    dictationMediaRecorderRef.current = null;
  }, []);

  const flushOrderedTranscripts = useCallback(() => {
    const pieces: string[] = [];
    while (dictationResultsMapRef.current.has(dictationCommitSeqRef.current)) {
      const seq = dictationCommitSeqRef.current;
      const piece = dictationResultsMapRef.current.get(seq) || "";
      dictationResultsMapRef.current.delete(seq);
      dictationCommitSeqRef.current += 1;
      if (piece) pieces.push(piece);
    }

    if (pieces.length > 0 && !dictationCancelledRef.current) {
      stopWordRevealTimer();
      dictationDisplayedInterimRef.current = "";
      dictationTargetInterimRef.current = "";
      const joined = pieces.join(" ");
      dictationCommittedRef.current = dictationCommittedRef.current
        ? `${dictationCommittedRef.current} ${joined}`
        : joined;
      syncLiveInput();
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    }
  }, [stopWordRevealTimer, syncLiveInput]);

  const enqueueSegmentTranscription = useCallback(
    (audioBlob: Blob, recordedMime: string, isFinalUpload = true) => {
      const seq = dictationNextSeqRef.current++;
      dictationPendingUploadsRef.current += 1;
      if (isFinalUpload) {
        setIsTranscribing(true);
      }

      const cleanMime = (recordedMime || "audio/wav").split(";")[0].trim() || "audio/wav";
      void fetch("/api/voice/transcribe?stream=1", {
        method: "POST",
        headers: {
          "Content-Type": cleanMime,
          "X-Audio-Mime": cleanMime,
        },
        body: audioBlob,
      })
        .then(async (res) => {
          const result = await consumeSseTranscript(res, (partial) => {
            if (!dictationCancelledRef.current && seq === dictationCommitSeqRef.current) {
              pushTargetInterim(partial, false);
            }
          });
          if (result.error) {
            if (!dictationCancelledRef.current) {
              setMicError(result.error);
            }
            dictationResultsMapRef.current.set(seq, "");
            return;
          }
          const transcript = result.text.trim();
          dictationResultsMapRef.current.set(seq, dictationCancelledRef.current ? "" : transcript);
        })
        .catch(() => {
          if (!dictationCancelledRef.current) {
            setMicError("Koneksi bermasalah saat mengubah suara menjadi teks.");
          }
          dictationResultsMapRef.current.set(seq, "");
        })
        .finally(() => {
          flushOrderedTranscripts();
          dictationPendingUploadsRef.current = Math.max(
            0,
            dictationPendingUploadsRef.current - 1
          );
          if (dictationPendingUploadsRef.current === 0) {
            stopWordRevealTimer();
            if (dictationDisplayedInterimRef.current !== dictationTargetInterimRef.current) {
              dictationDisplayedInterimRef.current = dictationTargetInterimRef.current;
              syncLiveInput();
            }
            setIsTranscribing(false);
          }
        });
    },
    [flushOrderedTranscripts, pushTargetInterim, stopWordRevealTimer, syncLiveInput]
  );

  const stopDictation = useCallback(
    (cancel = true) => {
      dictationActiveRef.current = false;
      dictationPendingStartRef.current = false;
      dictationCancelledRef.current = cancel;
      setIsDictating(false);
      setMicVoiceActive(false);

      if (dictationVadTimerRef.current) {
        clearInterval(dictationVadTimerRef.current);
        dictationVadTimerRef.current = null;
      }

      if (cancel) {
        stopWordRevealTimer();
        closeLiveWsImmediate();
        dictationResultsMapRef.current.clear();
        dictationCommitSeqRef.current = dictationNextSeqRef.current;
        dictationDisplayedInterimRef.current = "";
        dictationTargetInterimRef.current = "";
        setIsTranscribing(false);
      } else {
        // Segera flush sisa audio PCM / akhiri turn WebSocket sebelum menutup mikrofon
        if (dictationStopFlushRef.current) {
          try {
            dictationStopFlushRef.current();
          } catch {}
          dictationStopFlushRef.current = null;
        }
        if (dictationTargetInterimRef.current) {
          pushTargetInterim(dictationTargetInterimRef.current, true);
        }
      }

      const rec = dictationRecRef.current;
      if (rec) {
        try {
          if (cancel) {
            rec.onresult = null;
            rec.onerror = null;
            rec.onend = null;
            rec.onstart = null;
            rec.abort();
            dictationRecRef.current = null;
            dictationRunningRef.current = false;
          } else {
            rec.stop();
            setTimeout(() => {
              if (dictationRecRef.current === rec && !dictationActiveRef.current) {
                try {
                  rec.onresult = null;
                  rec.onerror = null;
                  rec.onend = null;
                  rec.onstart = null;
                  rec.abort();
                } catch {}
                dictationRecRef.current = null;
                dictationRunningRef.current = false;
              }
            }, 450);
          }
        } catch {
          dictationRecRef.current = null;
          dictationRunningRef.current = false;
        }
      } else {
        dictationRunningRef.current = false;
      }

      const mediaRec = dictationMediaRecorderRef.current;
      if (mediaRec && mediaRec.state !== "inactive") {
        try {
          mediaRec.stop();
          setTimeout(() => {
            if (!dictationActiveRef.current && dictationMediaStreamRef.current) {
              releaseFallbackMedia();
            }
          }, 350);
          return;
        } catch {}
      }
      releaseFallbackMedia();
    },
    [closeLiveWsImmediate, pushTargetInterim, releaseFallbackMedia, stopWordRevealTimer]
  );

  useEffect(() => {
    return () => {
      stopDictation(true);
    };
  }, [stopDictation]);

  const startFallbackMediaRecorder = useCallback(async () => {
    if (dictationStartingRef.current || typeof window === "undefined") return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setIsDictating(false);
      dictationActiveRef.current = false;
      setMicError("Browser ini belum mendukung fitur mikrofon. Coba gunakan Safari atau Chrome terbaru.");
      return;
    }

    dictationStartingRef.current = true;
    dictationActiveRef.current = true;
    dictationCancelledRef.current = false;
    dictationPrefixRef.current = input.trimEnd();
    dictationCommittedRef.current = "";
    dictationDisplayedInterimRef.current = "";
    dictationTargetInterimRef.current = "";
    dictationResultsMapRef.current.clear();
    dictationCommitSeqRef.current = dictationNextSeqRef.current;
    setMicError(null);
    setError(null);
    setIsDictating(true);

    // Minta token sesi Live WebSocket secara paralel bersamaan dengan getUserMedia()
    const liveTokenPromise = fetch("/api/voice/live-token", { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    // Sinkron di dalam klik agar iOS Safari mengizinkan AudioContext langsung
    let audioCtx: AudioContext | null = null;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        if (audioCtx.state === "suspended") {
          audioCtx.resume().catch(() => {});
        }
      }
    } catch {
      audioCtx = null;
    }

    try {
      releaseFallbackMedia();
      closeLiveWsImmediate();

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      if (!dictationActiveRef.current || dictationCancelledRef.current) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        if (audioCtx) {
          try {
            audioCtx.close().catch(() => {});
          } catch {}
        }
        setIsDictating(false);
        return;
      }

      dictationMediaStreamRef.current = stream;
      dictationAudioCtxRef.current = audioCtx;

      // Fallback legacy MediaRecorder jika AudioContext / ScriptProcessor tidak aktif di perangkat
      const startLegacyMediaRecorder = () => {
        if (!dictationActiveRef.current || dictationMediaStreamRef.current !== stream) return;
        if (typeof MediaRecorder === "undefined") {
          setMicError("Browser tidak mendukung perekaman audio mikrofon.");
          stopDictation(true);
          return;
        }

        const preferredTypes = [
          "audio/webm;codecs=opus",
          "audio/webm",
          "audio/mp4",
          "audio/ogg;codecs=opus",
          "audio/ogg",
        ];
        let chosenMime = "";
        if (typeof MediaRecorder.isTypeSupported === "function") {
          for (const candidate of preferredTypes) {
            if (MediaRecorder.isTypeSupported(candidate)) {
              chosenMime = candidate;
              break;
            }
          }
        }

        let segStartedAt = Date.now();
        let segHasSpeech = false;
        let segLastSpeechAt = 0;
        let segRotating = false;
        let sessionLastSpeechAt = Date.now();

        const startSegment = () => {
          if (!dictationActiveRef.current || dictationMediaStreamRef.current !== stream) {
            releaseFallbackMedia();
            return;
          }

          const segChunks: Blob[] = [];
          segStartedAt = Date.now();
          segHasSpeech = false;
          segLastSpeechAt = 0;
          segRotating = false;

          let recorder: MediaRecorder;
          try {
            const opts: MediaRecorderOptions = {};
            if (chosenMime) opts.mimeType = chosenMime;
            if (chosenMime.includes("webm") || chosenMime.includes("ogg")) {
              opts.audioBitsPerSecond = 24000;
            }
            recorder =
              Object.keys(opts).length > 0
                ? new MediaRecorder(stream, opts)
                : new MediaRecorder(stream);
          } catch {
            recorder = new MediaRecorder(stream);
          }

          dictationMediaRecorderRef.current = recorder;

          recorder.ondataavailable = (ev: BlobEvent) => {
            if (ev.data && ev.data.size > 0) {
              segChunks.push(ev.data);
            }
          };

          recorder.onerror = () => {
            if (dictationMediaRecorderRef.current === recorder) {
              dictationMediaRecorderRef.current = null;
            }
          };

          recorder.onstop = () => {
            const recordedMime = recorder.mimeType || chosenMime || "audio/webm";
            const isStillActive = dictationActiveRef.current;

            if (segChunks.length > 0 && !dictationCancelledRef.current) {
              const audioBlob = new Blob(segChunks, { type: recordedMime });
              if (audioBlob.size >= 400 && (segHasSpeech || !isStillActive)) {
                enqueueSegmentTranscription(audioBlob, recordedMime);
              }
            }

            if (isStillActive && dictationMediaStreamRef.current === stream) {
              startSegment();
            } else {
              releaseFallbackMedia();
            }
          };

          try {
            recorder.start();
          } catch {
            recorder.start(250);
          }
        };

        startSegment();

        dictationVadTimerRef.current = setInterval(() => {
          if (!dictationActiveRef.current) return;
          const rec = dictationMediaRecorderRef.current;
          if (!rec || rec.state !== "recording" || segRotating) return;

          const now = Date.now();
          if (now - sessionLastSpeechAt >= 45000) {
            stopDictation(false);
            return;
          }
          if (now - segStartedAt >= 5000) {
            segHasSpeech = true;
            segRotating = true;
            try {
              rec.stop();
            } catch {
              segRotating = false;
            }
          }
        }, 120);
      };

      // Jalur utama: Continuous 16kHz Mono PCM -> Gemini 3.5 Transcribe Live WebSocket (dengan fallback HTTP SSE)
      let pcmFramesSeen = 0;
      let scriptNode: ScriptProcessorNode | null = null;

      if (audioCtx && typeof audioCtx.createScriptProcessor === "function") {
        try {
          if (audioCtx.state === "suspended") {
            await audioCtx.resume().catch(() => {});
          }

          const source = audioCtx.createMediaStreamSource(stream);
          scriptNode = audioCtx.createScriptProcessor(2048, 1, 1);
          const zeroGain = audioCtx.createGain();
          zeroGain.gain.value = 0;

          source.connect(scriptNode);
          scriptNode.connect(zeroGain);
          zeroGain.connect(audioCtx.destination);

          dictationScriptNodeRef.current = scriptNode;
          dictationZeroGainRef.current = zeroGain;

          const nativeRate = audioCtx.sampleRate || 48000;
          let preSpeechRing: Int16Array[] = [];
          let uttChunks: Int16Array[] = [];
          let uttSamples = 0;
          let uttSpeechStartedAt = 0;
          let uttLastSpeechAt = 0;
          let uttHasSpeech = false;
          let noiseFloor = 0.003;
          let sessionLastVoiceAt = Date.now();
          let voiceActiveUi = false;

          let interimInFlight = false;
          let lastInterimSentSamples = 0;
          let lastInterimAt = 0;

          // State WebSocket Live STT (aktif utama bila token & WS terhubung)
          let liveSetupDone = false;
          let liveFailed = false;
          let liveStopRequested = false;
          let livePendingFrames: Int16Array[] = [];
          let wsBatchChunks: Int16Array[] = [];
          let wsBatchSamples = 0;

          const sendPcmOverWs = (ws: WebSocket, pcmChunk: Int16Array) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            ws.send(
              JSON.stringify({
                realtimeInput: {
                  audio: {
                    mimeType: "audio/pcm;rate=16000",
                    data: int16ToBase64(pcmChunk),
                  },
                },
              })
            );
          };

          const mergeInt16Chunks = (chunks: Int16Array[], totalLen: number): Int16Array => {
            if (chunks.length === 1) return chunks[0];
            const merged = new Int16Array(totalLen);
            let off = 0;
            for (const c of chunks) {
              merged.set(c, off);
              off += c.length;
            }
            return merged;
          };

          const finalizeWsTurnUI = (finalText?: string) => {
            const cleanFinal = sanitizeTranscriptText(finalText || "");
            if (cleanFinal) {
              stopWordRevealTimer();
              dictationDisplayedInterimRef.current = "";
              dictationTargetInterimRef.current = "";
              dictationCommittedRef.current = dictationCommittedRef.current
                ? `${dictationCommittedRef.current} ${cleanFinal}`
                : cleanFinal;
              syncLiveInput();
            } else if (dictationTargetInterimRef.current) {
              stopWordRevealTimer();
              const leftover = sanitizeTranscriptText(dictationTargetInterimRef.current);
              dictationDisplayedInterimRef.current = "";
              dictationTargetInterimRef.current = "";
              if (leftover) {
                dictationCommittedRef.current = dictationCommittedRef.current
                  ? `${dictationCommittedRef.current} ${leftover}`
                  : leftover;
              }
              syncLiveInput();
            }
          };

          // Buka koneksi Gemini 3.5 Transcribe Live WebSocket langsung dari token sementara aman
          void liveTokenPromise.then((tokData) => {
            if (
              !dictationActiveRef.current ||
              dictationCancelledRef.current ||
              dictationMediaStreamRef.current !== stream
            ) {
              return;
            }
            if (!tokData?.token || !tokData?.wsUrl || typeof WebSocket === "undefined") {
              liveFailed = true;
              return;
            }

            try {
              const ws = new WebSocket(
                `${tokData.wsUrl}?access_token=${encodeURIComponent(tokData.token)}`
              );
              ws.binaryType = "arraybuffer";
              dictationLiveWsRef.current = ws;

              ws.onopen = () => {
                if (dictationLiveWsRef.current !== ws || dictationCancelledRef.current) {
                  ws.close(1000);
                  return;
                }
                ws.send(
                  JSON.stringify({
                    setup: {
                      model: tokData.model || "models/gemini-3.5-transcribe-live",
                      generationConfig: { responseModalities: ["TEXT"] },
                      inputAudioTranscription: {},
                    },
                  })
                );
              };

              ws.onmessage = async (ev: MessageEvent) => {
                if (dictationCancelledRef.current) return;
                const rawMsg = await decodeWsTextPayload(ev.data).catch(() => "");
                if (!rawMsg) return;
                try {
                  const msg = JSON.parse(rawMsg);
                  if (msg.setupComplete !== undefined) {
                    liveSetupDone = true;
                    // Drain frame yang sempat direkam selama setup berlangsung agar kata awal tidak hilang
                    if (livePendingFrames.length > 0) {
                      for (const frame of livePendingFrames) {
                        sendPcmOverWs(ws, frame);
                      }
                      livePendingFrames = [];
                    }
                    uttChunks = [];
                    uttSamples = 0;
                    return;
                  }

                  const vaType = msg?.voiceActivity?.type;
                  if (vaType === "ACTIVITY_START") {
                    setMicVoiceActive(true);
                  } else if (vaType === "ACTIVITY_END") {
                    setMicVoiceActive(false);
                  }

                  const sc = msg?.serverContent;
                  if (!sc) return;

                  if (typeof sc?.interimInputTranscription?.text === "string") {
                    const cleanInterim = sanitizeTranscriptText(
                      sc.interimInputTranscription.text
                    );
                    if (cleanInterim) {
                      pushTargetInterim(cleanInterim, true);
                    }
                  }

                  if (typeof sc?.inputTranscription?.text === "string") {
                    finalizeWsTurnUI(sc.inputTranscription.text);
                    if (liveStopRequested) {
                      setIsTranscribing(false);
                      closeLiveWsImmediate();
                    }
                  } else if (sc?.generationComplete && liveStopRequested) {
                    finalizeWsTurnUI();
                    setIsTranscribing(false);
                    closeLiveWsImmediate();
                  }
                } catch {}
              };

              ws.onerror = () => {
                if (!liveSetupDone) {
                  liveFailed = true;
                }
              };

              ws.onclose = () => {
                if (dictationLiveWsRef.current === ws) {
                  dictationLiveWsRef.current = null;
                }
                if (!liveSetupDone && dictationActiveRef.current && !liveStopRequested) {
                  liveFailed = true;
                }
                if (liveStopRequested) {
                  finalizeWsTurnUI();
                  setIsTranscribing(false);
                }
              };
            } catch {
              liveFailed = true;
            }
          });

          const triggerInterimPreview = () => {
            if (
              liveSetupDone ||
              !dictationActiveRef.current ||
              dictationCancelledRef.current ||
              interimInFlight ||
              uttSamples < 4800
            ) {
              return;
            }

            if (dictationInterimAbortRef.current) {
              try {
                dictationInterimAbortRef.current.abort();
              } catch {}
            }
            const abortCtrl = new AbortController();
            dictationInterimAbortRef.current = abortCtrl;

            interimInFlight = true;
            lastInterimSentSamples = uttSamples;
            lastInterimAt = Date.now();

            const snapshotChunks = uttChunks.slice();
            const snapshotSamples = uttSamples;
            const wavBlob = encodeWav16kMono(snapshotChunks, snapshotSamples, 16000);

            void fetch("/api/voice/transcribe?stream=1", {
              method: "POST",
              headers: {
                "Content-Type": "audio/wav",
                "X-Audio-Mime": "audio/wav",
              },
              body: wavBlob,
              signal: abortCtrl.signal,
            })
              .then(async (res) => {
                if (abortCtrl.signal.aborted || dictationCancelledRef.current) return;
                const result = await consumeSseTranscript(res, (partial) => {
                  if (!abortCtrl.signal.aborted && !dictationCancelledRef.current) {
                    pushTargetInterim(partial, true);
                  }
                });
                if (!abortCtrl.signal.aborted && !dictationCancelledRef.current && result.text) {
                  pushTargetInterim(result.text, true);
                }
              })
              .catch(() => {})
              .finally(() => {
                interimInFlight = false;
                if (dictationInterimAbortRef.current === abortCtrl) {
                  dictationInterimAbortRef.current = null;
                }
              });
          };

          const commitCurrentUtterance = (forceFlush = false) => {
            if (liveSetupDone) return;
            if (dictationInterimAbortRef.current) {
              try {
                dictationInterimAbortRef.current.abort();
              } catch {}
              dictationInterimAbortRef.current = null;
            }
            interimInFlight = false;

            const minSamples = forceFlush ? 1600 : 3200;
            if (uttSamples < minSamples) {
              uttChunks = [];
              uttSamples = 0;
              uttHasSpeech = false;
              uttSpeechStartedAt = 0;
              uttLastSpeechAt = 0;
              lastInterimSentSamples = 0;
              return;
            }

            const finalChunks = uttChunks;
            const finalSamples = uttSamples;
            uttChunks = [];
            uttSamples = 0;
            uttHasSpeech = false;
            uttSpeechStartedAt = 0;
            uttLastSpeechAt = 0;
            lastInterimSentSamples = 0;

            const wavBlob = encodeWav16kMono(finalChunks, finalSamples, 16000);
            enqueueSegmentTranscription(wavBlob, "audio/wav", true);
          };

          dictationStopFlushRef.current = () => {
            liveStopRequested = true;
            const ws = dictationLiveWsRef.current;
            if (liveSetupDone && ws && ws.readyState === WebSocket.OPEN) {
              if (wsBatchSamples > 0) {
                sendPcmOverWs(ws, mergeInt16Chunks(wsBatchChunks, wsBatchSamples));
                wsBatchChunks = [];
                wsBatchSamples = 0;
              }
              try {
                ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
              } catch {}

              if (dictationTargetInterimRef.current) {
                setIsTranscribing(true);
                dictationLiveFinishTimerRef.current = setTimeout(() => {
                  finalizeWsTurnUI();
                  setIsTranscribing(false);
                  closeLiveWsImmediate();
                }, 850);
              } else {
                dictationLiveFinishTimerRef.current = setTimeout(() => {
                  closeLiveWsImmediate();
                }, 250);
              }
              return;
            }

            closeLiveWsImmediate();
            if (!uttHasSpeech && preSpeechRing.length > 0 && uttSamples === 0) {
              uttChunks = preSpeechRing.slice();
              uttSamples = uttChunks.reduce((acc, c) => acc + c.length, 0);
              preSpeechRing = [];
            }
            commitCurrentUtterance(true);
          };

          scriptNode.onaudioprocess = (ev: AudioProcessingEvent) => {
            if (!dictationActiveRef.current || dictationCancelledRef.current) return;
            pcmFramesSeen += 1;

            const inputData = ev.inputBuffer.getChannelData(0);
            let sumSq = 0;
            for (let i = 0; i < inputData.length; i++) {
              const s = inputData[i];
              sumSq += s * s;
            }
            const rms = Math.sqrt(sumSq / inputData.length);
            const pcm16 = downsampleToInt16(inputData, nativeRate, 16000);
            if (!pcm16.length) return;

            const now = Date.now();
            const threshold = Math.max(0.0055, noiseFloor * 1.85);
            const isVoice = rms > threshold;

            if (isVoice !== voiceActiveUi) {
              voiceActiveUi = isVoice;
              setMicVoiceActive(isVoice);
            }
            if (isVoice) {
              sessionLastVoiceAt = now;
            } else {
              noiseFloor = Math.min(0.015, Math.max(0.0018, noiseFloor * 0.94 + rms * 0.06));
            }

            // 1. Jalur Live WebSocket (~85ms paket PCM)
            const ws = dictationLiveWsRef.current;
            if (!liveFailed) {
              wsBatchChunks.push(pcm16);
              wsBatchSamples += pcm16.length;
              if (wsBatchSamples >= 1280) {
                const packet = mergeInt16Chunks(wsBatchChunks, wsBatchSamples);
                wsBatchChunks = [];
                wsBatchSamples = 0;
                if (liveSetupDone && ws && ws.readyState === WebSocket.OPEN) {
                  sendPcmOverWs(ws, packet);
                } else {
                  livePendingFrames.push(packet);
                  if (livePendingFrames.length > 60) {
                    livePendingFrames.shift();
                  }
                }
              }
            }

            // 2. Jalur Fallback HTTP SSE (hanya aktif apabila WS gagal/belum setup)
            if (!liveSetupDone) {
              if (isVoice) {
                if (!uttHasSpeech) {
                  uttHasSpeech = true;
                  uttSpeechStartedAt = now;
                  if (preSpeechRing.length > 0) {
                    for (const ringChunk of preSpeechRing) {
                      uttChunks.push(ringChunk);
                      uttSamples += ringChunk.length;
                    }
                    preSpeechRing = [];
                  }
                }
                uttLastSpeechAt = now;
                uttChunks.push(pcm16);
                uttSamples += pcm16.length;
              } else if (uttHasSpeech) {
                uttChunks.push(pcm16);
                uttSamples += pcm16.length;
              } else {
                preSpeechRing.push(pcm16);
                if (preSpeechRing.length > 3) {
                  preSpeechRing.shift();
                }
              }

              if (liveFailed && uttHasSpeech) {
                const speechDuration = now - uttSpeechStartedAt;
                const silenceAfterSpeech = now - uttLastSpeechAt;
                const newSamplesSinceInterim = uttSamples - lastInterimSentSamples;

                if (
                  !interimInFlight &&
                  silenceAfterSpeech < 450 &&
                  newSamplesSinceInterim >= 4800 &&
                  ((lastInterimAt === 0 && speechDuration >= 450) || now - lastInterimAt >= 850)
                ) {
                  triggerInterimPreview();
                }

                if (silenceAfterSpeech >= 700 || speechDuration >= 7500) {
                  commitCurrentUtterance(false);
                  return;
                }
              }
            }

            if (now - sessionLastVoiceAt >= 35000) {
              stopDictation(false);
            }
          };

          // Watchdog: jika perangkat tidak memicu onaudioprocess dalam 650ms, otomatis pindah ke MediaRecorder
          setTimeout(() => {
            if (
              dictationActiveRef.current &&
              dictationMediaStreamRef.current === stream &&
              pcmFramesSeen === 0
            ) {
              closeLiveWsImmediate();
              if (dictationScriptNodeRef.current) {
                try {
                  dictationScriptNodeRef.current.onaudioprocess = null;
                  dictationScriptNodeRef.current.disconnect();
                } catch {}
                dictationScriptNodeRef.current = null;
              }
              if (dictationZeroGainRef.current) {
                try {
                  dictationZeroGainRef.current.disconnect();
                } catch {}
                dictationZeroGainRef.current = null;
              }
              startLegacyMediaRecorder();
            }
          }, 650);
          return;
        } catch {
          scriptNode = null;
        }
      }

      if (!scriptNode) {
        closeLiveWsImmediate();
        startLegacyMediaRecorder();
      }
    } catch (err: any) {
      closeLiveWsImmediate();
      if (audioCtx) {
        try {
          audioCtx.close().catch(() => {});
        } catch {}
      }
      releaseFallbackMedia();
      dictationActiveRef.current = false;
      setIsDictating(false);
      const errName = err?.name || "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setMicError("Izin mikrofon ditolak. Aktifkan izin mikrofon di pengaturan browser Anda.");
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setMicError("Mikrofon tidak terdeteksi di perangkat ini.");
      } else if (errName === "NotReadableError" || errName === "TrackStartError") {
        setMicError("Mikrofon sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.");
      } else {
        setMicError("Tidak dapat mengaktifkan mikrofon. Pastikan izin mikrofon browser aktif.");
      }
    } finally {
      dictationStartingRef.current = false;
    }
  }, [
    closeLiveWsImmediate,
    enqueueSegmentTranscription,
    input,
    pushTargetInterim,
    releaseFallbackMedia,
    stopDictation,
    stopWordRevealTimer,
    syncLiveInput,
  ]);

  const createFreshRecognizer = useCallback(() => {
    if (typeof window === "undefined") return null;

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) return null;

    const rec = new SpeechRecognitionCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "id-ID";

    rec.onstart = () => {
      dictationRunningRef.current = true;
      dictationStartedRef.current = true;
      dictationFinalRef.current = "";
      dictationLastFinalIdxRef.current = -1;
    };

    rec.onresult = (event: any) => {
      // Tetap proses transkrip final yang di-flush saat user klik Stop (hanya abaikan jika dibatalkan)
      if (dictationCancelledRef.current) return;
      dictationGotResultRef.current = true;

      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript || "";
        if (result?.isFinal) {
          if (i > dictationLastFinalIdxRef.current) {
            dictationLastFinalIdxRef.current = i;
            const clean = transcript.trim();
            if (clean) {
              dictationFinalRef.current = dictationFinalRef.current
                ? `${dictationFinalRef.current} ${clean}`
                : clean;
            }
          }
        } else {
          interimChunk += transcript;
        }
      }

      const spoken = [dictationFinalRef.current, interimChunk.trim()]
        .filter(Boolean)
        .join(" ");
      const combined = [dictationPrefixRef.current, spoken]
        .filter(Boolean)
        .join(" ");

      setInput(combined);
      requestAnimationFrame(() => {
        autoResize();
      });
    };

    rec.onerror = (e: any) => {
      const errCode = e?.error || "";
      if (errCode === "aborted" || errCode === "no-speech") {
        return;
      }

      if (
        (errCode === "service-not-allowed" ||
          errCode === "network" ||
          errCode === "audio-capture") &&
        !dictationGotResultRef.current
      ) {
        try {
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
          rec.onstart = null;
          rec.abort();
        } catch {}
        if (dictationRecRef.current === rec) {
          dictationRecRef.current = null;
        }
        dictationRunningRef.current = false;
        void startFallbackMediaRecorder();
        return;
      }

      dictationActiveRef.current = false;
      dictationPendingStartRef.current = false;
      setIsDictating(false);

      if (errCode === "not-allowed") {
        setMicError(
          "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser untuk menggunakan dikte suara."
        );
      } else if (errCode === "audio-capture") {
        setMicError("Mikrofon tidak terdeteksi atau sedang dipakai aplikasi lain.");
      } else if (errCode) {
        setMicError(`Gagal menangkap suara (${errCode}).`);
      }
    };

    rec.onend = () => {
      dictationRunningRef.current = false;
      if (dictationRecRef.current === rec) {
        dictationRecRef.current = null;
      }

      if (dictationPendingStartRef.current && dictationActiveRef.current) {
        dictationPendingStartRef.current = false;
        const fresh = createFreshRecognizer();
        if (fresh) {
          dictationRecRef.current = fresh;
          dictationStartedRef.current = false;
          dictationStartAtRef.current = Date.now();
          dictationFinalRef.current = "";
          dictationLastFinalIdxRef.current = -1;
          try {
            dictationRunningRef.current = true;
            fresh.start();
            return;
          } catch {
            dictationRunningRef.current = false;
            dictationRecRef.current = null;
          }
        }
      }

      if (
        dictationActiveRef.current &&
        !dictationGotResultRef.current &&
        (!dictationStartedRef.current || Date.now() - dictationStartAtRef.current < 800)
      ) {
        dictationPendingStartRef.current = false;
        void startFallbackMediaRecorder();
        return;
      }

      dictationPendingStartRef.current = false;
      dictationActiveRef.current = false;
      setIsDictating(false);
    };

    return rec;
  }, [startFallbackMediaRecorder]);

  const toggleDictation = () => {
    if (dictationStartingRef.current || (isTranscribing && !isDictating)) return;

    if (isDictating || dictationActiveRef.current) {
      stopDictation(false);
      return;
    }

    if (typeof window === "undefined") return;

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const isMobileDevice = /iPhone|iPad|iPod|Android|Mobile/i.test(
      navigator.userAgent || ""
    );

    // Di HP/mobile, Web Speech API sering gagal memicu onresult/tidak stabil, jadi langsung gunakan MediaRecorder + Edge STT.
    // Di desktop, pakai Web Speech API real-time (dengan fallback otomatis ke MediaRecorder jika tidak didukung/diblokir).
    if (isMobileDevice || !SpeechRecognitionCtor) {
      void startFallbackMediaRecorder();
      return;
    }

    dictationPrefixRef.current = input.trimEnd();
    dictationFinalRef.current = "";
    dictationLastFinalIdxRef.current = -1;
    dictationGotResultRef.current = false;
    dictationCancelledRef.current = false;
    dictationStartedRef.current = false;
    dictationStartAtRef.current = Date.now();
    dictationActiveRef.current = true;
    setMicError(null);
    setError(null);
    setIsDictating(true);

    if (dictationRunningRef.current || dictationRecRef.current) {
      const oldRec = dictationRecRef.current;
      dictationPendingStartRef.current = true;
      try {
        oldRec?.abort();
      } catch {}
      setTimeout(() => {
        if (dictationPendingStartRef.current && dictationActiveRef.current && dictationRecRef.current === oldRec) {
          dictationPendingStartRef.current = false;
          try {
            if (oldRec) {
              oldRec.onresult = null;
              oldRec.onerror = null;
              oldRec.onend = null;
              oldRec.onstart = null;
              oldRec.abort();
            }
          } catch {}
          dictationRecRef.current = null;
          dictationRunningRef.current = false;
          const fresh = createFreshRecognizer();
          if (fresh) {
            dictationRecRef.current = fresh;
            dictationStartedRef.current = false;
            dictationStartAtRef.current = Date.now();
            try {
              dictationRunningRef.current = true;
              fresh.start();
            } catch {
              dictationRunningRef.current = false;
              dictationRecRef.current = null;
              void startFallbackMediaRecorder();
            }
          }
        }
      }, 150);
      return;
    }

    const rec = createFreshRecognizer();
    if (!rec) {
      void startFallbackMediaRecorder();
      return;
    }

    dictationRecRef.current = rec;
    try {
      dictationRunningRef.current = true;
      rec.start();
    } catch {
      try {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.onstart = null;
        rec.abort();
      } catch {}
      dictationRunningRef.current = false;
      dictationRecRef.current = null;
      void startFallbackMediaRecorder();
    }
  };

  const copyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleToggleSpeech = (id: string, text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    if (speakingMessageId === id) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }

    window.speechSynthesis.cancel();

    // Bersihkan format markdown sebelum dibacakan oleh suara AI
    const cleanText = text
      .replace(/```[\s\S]*?```/g, " bagian kode terlampir ")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[#*_~>]/g, "")
      .trim();

    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    const voices = window.speechSynthesis.getVoices();
    const idVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith("id")) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("en"));
    if (idVoice) utterance.voice = idVoice;
    utterance.rate = 1.0;

    utterance.onend = () => {
      setSpeakingMessageId(null);
    };
    utterance.onerror = () => {
      setSpeakingMessageId(null);
    };

    setSpeakingMessageId(id);
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleFeedback = (id: string, type: "like" | "dislike") => {
    setMessageFeedback((prev) => {
      const current = prev[id];
      if (current === type) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: type };
    });
  };

  const handleRegenerateAssistant = (assistantMsgId: string) => {
    if (isStreaming) return;
    const assistantIdx = messages.findIndex((m) => m.id === assistantMsgId);
    if (assistantIdx === -1) return;
    const priorMessages = messages.slice(0, assistantIdx);
    const userMsgIndex = [...priorMessages]
      .map((m, i) => ({ m, i }))
      .reverse()
      .find((x) => x.m.role === "user")?.i;

    if (userMsgIndex !== undefined && userMsgIndex >= 0) {
      const userMsg = priorMessages[userMsgIndex];
      const historyBeforeUser = messages.slice(0, userMsgIndex);
      sendMessage(userMsg.content, historyBeforeUser);
    }
  };

  const handleRegenerateUser = (userMsgId: string) => {
    if (isStreaming) return;
    const userIdx = messages.findIndex((m) => m.id === userMsgId);
    if (userIdx === -1) return;
    const userMsg = messages[userIdx];
    const historyBeforeUser = messages.slice(0, userIdx);
    sendMessage(userMsg.content, historyBeforeUser);
  };

  const handleStartEdit = (msgId: string, currentText: string) => {
    if (isStreaming) return;
    setEditingMessageId(msgId);
    setEditingContent(currentText);
  };

  const handleCancelEdit = () => {
    setEditingMessageId(null);
    setEditingContent("");
  };

  const handleSaveEdit = (userMsgId: string) => {
    if (isStreaming) return;
    const trimmed = editingContent.trim();
    if (!trimmed) return;
    const userIdx = messages.findIndex((m) => m.id === userMsgId);
    if (userIdx === -1) return;
    const historyBefore = messages.slice(0, userIdx);
    setEditingMessageId(null);
    setEditingContent("");
    sendMessage(trimmed, historyBefore);
  };

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const activeModelObj = models.find((m) => m.id === model) || models[0] || FALLBACK_MODELS[0];

  const groupedCategories: { name: string; items: ModelEntry[] }[] = [];
  for (const m of models) {
    const catName = getModelCategory(m);
    let group = groupedCategories.find((g) => g.name === catName);
    if (!group) {
      group = { name: catName, items: [] };
      groupedCategories.push(group);
    }
    group.items.push(m);
  }
  // Kategori Usick selalu di atas, dan Qwen diletakkan tepat di bawah DeepSeek
  const CATEGORY_ORDER = [
    "Usick",
    "ChatGPT",
    "DeepSeek",
    "Qwen",
    "Kimi",
    "Ling",
    "Claude",
    "Gemini",
    "Llama",
    "Groq",
    "Ollama",
    "OpenRouter",
    "Cloudflare",
    "GLM",
    "MiniMax",
    "Lainnya",
  ];
  groupedCategories.sort((a, b) => {
    const idxA = CATEGORY_ORDER.indexOf(a.name);
    const idxB = CATEGORY_ORDER.indexOf(b.name);
    const posA = idxA === -1 ? 999 : idxA;
    const posB = idxB === -1 ? 999 : idxB;
    return posA - posB;
  });

  // Convert ALL dynamic groupedCategories into ModelPickerProvider[] without losing any model.
  // Usick is always #1 at the top of the list with Usick One as Default.
  const isFreePlan = (subscription?.plan || "free") === "free";
  const nowTs = Date.now();
  const pickerProviders: ModelPickerProvider[] = groupedCategories.map((group) => {
    const isUsickGroup = group.name === "Usick";
    return {
      id: mapCategoryToRailId(group.name),
      name: group.name,
      icon: getProviderRailIcon(group.name),
      models: group.items.map((m) => {
        const cleanName = cleanModelLabel(m.label);
        const isUsick =
          isUsickGroup ||
          m.id === "novita:apodex/apodex-1.1-mini" ||
          m.id.toLowerCase().includes("usick");
        const isDisabled = Boolean(disabledModels[m.id] && disabledModels[m.id] > nowTs);
        return {
          id: m.id,
          name: cleanName,
          description: getModelShortDescription(m, group.name),
          available: true,
          capabilities: getModelCapabilities(m.id, group.name),
          thinking: ["low", "medium", "high", "max"] as const,
          defaultThinking: isFreePlan ? "medium" : "max",
          badge: isUsick ? "Default" : undefined,
          requiresUpgrade: isFreePlan && !isUsick,
          disabled: isDisabled,
          disabledBadge: "Limit",
        };
      }),
    };
  });

  if (pickerProviders.length === 0 && FALLBACK_MODELS.length > 0) {
    const fallbackUsick = FALLBACK_MODELS[0];
    pickerProviders.push({
      id: "usick",
      name: "Usick",
      icon: getProviderRailIcon("Usick"),
      models: [
        {
          id: fallbackUsick.id,
          name: cleanModelLabel(fallbackUsick.label),
          description: getModelShortDescription(fallbackUsick, "Usick"),
          capabilities: ["reasoning", "image"],
          thinking: ["low", "medium", "high", "max"],
          defaultThinking: isFreePlan ? "medium" : "max",
          badge: "Default",
        },
      ],
    });
  }

  const userDisplayName =
    user?.user_metadata?.username ||
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Tamu";

  const chatAccountName =
    user?.user_metadata?.username?.trim() ||
    user?.user_metadata?.full_name?.trim() ||
    user?.user_metadata?.name?.trim() ||
    (user?.email ? user.email.split("@")[0] : null) ||
    "Usick One";

  const userInitial = (
    user?.user_metadata?.full_name ||
    user?.email ||
    "U"
  )[0].toUpperCase();

  const renderChatInputCard = () => (
    <div className="prompt-bar-glow relative w-full rounded-[26px] sm:rounded-[28px] p-[1.5px] shadow-2xl transition-all">
      <div
        className={`w-full rounded-[24px] sm:rounded-[26px] border transition-all relative ${
          isDark
            ? "bg-[#171717] border-neutral-800/90 shadow-black/80"
            : "bg-white border-zinc-200/80 shadow-zinc-200/80"
        }`}
      >
      <div className="p-3 sm:p-3.5 space-y-1.5">
        {/* Photo Attachment Thumbnail Preview */}
        {selectedImage && (
          <div className="mb-1 px-0.5 relative inline-flex items-center">
            <div className="relative overflow-hidden rounded-xl border border-white/20 dark:border-white/10 shadow-md group bg-black/20">
              <img
                src={selectedImage}
                alt="Foto Kamera"
                className="h-14 w-14 sm:h-16 sm:w-16 object-cover cursor-pointer hover:opacity-90 transition"
                onClick={() => setPreviewImage(selectedImage)}
                title="Klik untuk melihat pratinjau"
              />
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                className="absolute top-1 right-1 h-4 w-4 rounded-full bg-black/80 hover:bg-black text-white flex items-center justify-center transition shadow cursor-pointer"
                title="Hapus foto"
              >
                <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* File Attachment Chip Preview */}
        {selectedFile && (
          <div className="mb-1 px-0.5 relative inline-flex items-center">
            <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border shadow-xs ${
              isDark ? "bg-zinc-800/90 border-zinc-700/80 text-zinc-200" : "bg-zinc-100 border-zinc-200 text-zinc-900"
            }`}>
              <div className={`p-1 rounded-md ${isDark ? "bg-zinc-700 text-zinc-200" : "bg-white text-black shadow-xs"}`}>
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <div className="flex flex-col min-w-0 pr-1">
                <span className="text-xs font-medium truncate max-w-[160px] sm:max-w-[220px]">{selectedFile.name}</span>
                <span className="text-[10px] text-zinc-500">{(selectedFile.size / 1024).toFixed(1)} KB</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="h-4 w-4 rounded-full hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center transition cursor-pointer text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                title="Hapus file"
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}

        {/* Inline Mic Notice (Langsung terlihat tepat di atas kotak chat jika ada kendala izin/perangkat) */}
        {micError && (
          <div className="mb-1 flex items-center justify-between gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-500 dark:text-red-400">
            <span className="leading-snug">{micError}</span>
            <button
              type="button"
              onClick={() => setMicError(null)}
              className="shrink-0 px-1 font-bold hover:opacity-80 cursor-pointer"
              aria-label="Tutup peringatan mikrofon"
            >
              ×
            </button>
          </div>
        )}

        {/* Textarea Input (Full width, narrowed vertically) */}
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              if (dictationActiveRef.current) stopDictation(true);
              setInput(e.target.value);
              autoResize();
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              isTranscribing
                ? "Mengubah suara menjadi teks..."
                : isDictating
                ? "Sedang mendengarkan suara Anda..."
                : selectedImage
                ? "Ketik perintah untuk foto ini (misal: analisis, jelaskan, terjemahkan)..."
                : selectedFile
                ? `Ketik perintah untuk file ${selectedFile.name}...`
                : isTemporaryChat
                ? "Ketik pesan obrolan sementara..."
                : "Ask AI a question or make a request..."
            }
            rows={1}
            className={`w-full bg-transparent px-1 py-0.5 text-sm sm:text-base outline-none resize-none leading-relaxed ${
              isDark ? "text-zinc-300 placeholder-zinc-500" : "text-zinc-900 placeholder-zinc-500 font-normal"
            }`}
            style={{ maxHeight: "120px" }}
          />
        </div>

        {/* Native System Camera & Gallery Picker Input */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleCameraUpload}
        />

        {/* Native System File Picker Input */}
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileUpload}
        />

        {/* Controls Row (Narrowed Vertically) */}
        <div className="flex items-center justify-between pt-1 gap-1.5 sm:gap-2">
          {/* Left Side: Plus Attach Menu + Model Selector + Browse */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            {/* Tombol Plus Attachment Menu */}
            <div className="relative shrink-0" ref={attachMenuRef}>
              <button
                type="button"
                onClick={() => setShowAttachMenu((prev) => !prev)}
                className={`h-9 w-9 sm:h-10 sm:w-10 flex items-center justify-center rounded-full transition cursor-pointer shrink-0 ${
                  showAttachMenu || selectedImage || selectedFile
                    ? isDark
                      ? "text-zinc-200 bg-zinc-800 border border-zinc-700 shadow-xs"
                      : "text-black bg-zinc-200 border border-zinc-300 shadow-xs"
                    : isDark
                    ? "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80"
                    : "text-zinc-500 hover:text-black hover:bg-zinc-100"
                }`}
                title="Lampirkan foto atau file"
              >
                <svg
                  className={`w-5 h-5 sm:w-5 sm:h-5 transition-transform duration-200 ${showAttachMenu ? "rotate-45" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>

              {/* Popup Menu: Kamera & File */}
              <AnimatePresence>
                {showAttachMenu && (
                  <motion.div
                    key="attach-menu-popup"
                    initial={{ opacity: 0, scale: 0.94, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 8 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className={`absolute bottom-full left-0 mb-2.5 w-60 sm:w-64 rounded-2xl p-2 space-y-1 shadow-2xl backdrop-blur-2xl border z-40 origin-bottom-left ${
                      isDark
                        ? "bg-[#18181c]/95 border-zinc-700/80 shadow-black/80 text-zinc-200"
                        : "bg-white/95 border-zinc-200 shadow-zinc-900/20 text-zinc-900"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu(false);
                        cameraInputRef.current?.click();
                      }}
                      className={`group w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition cursor-pointer ${
                        isDark ? "hover:bg-zinc-800/90 text-zinc-200" : "hover:bg-zinc-100 text-zinc-900"
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition ${
                          isDark
                            ? "bg-zinc-800/80 border-zinc-700/70 text-zinc-300 group-hover:bg-zinc-700/80 group-hover:text-zinc-100"
                            : "bg-zinc-100 border-zinc-200/80 text-zinc-700 group-hover:bg-zinc-200/80 group-hover:text-black"
                        }`}
                      >
                        <svg className="w-[18px] h-[18px] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-tight">Kamera</span>
                        <span className={`block text-[11.5px] leading-snug mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                          Ambil foto atau dari galeri
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu(false);
                        fileInputRef.current?.click();
                      }}
                      className={`group w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition cursor-pointer ${
                        isDark ? "hover:bg-zinc-800/90 text-zinc-200" : "hover:bg-zinc-100 text-zinc-900"
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition ${
                          isDark
                            ? "bg-zinc-800/80 border-zinc-700/70 text-zinc-300 group-hover:bg-zinc-700/80 group-hover:text-zinc-100"
                            : "bg-zinc-100 border-zinc-200/80 text-zinc-700 group-hover:bg-zinc-200/80 group-hover:text-black"
                        }`}
                      >
                        <svg className="w-[18px] h-[18px] shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-tight">File</span>
                        <span className={`block text-[11.5px] leading-snug mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                          Unggah dokumen & berkas
                        </span>
                      </span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* LLM Selector Button (ModelPicker) */}
            <ModelPicker
              providers={pickerProviders}
              value={activeModelObj.id}
              defaultValue={FALLBACK_MODELS[0].id}
              thinking={uiThinkingEffort}
              defaultThinking={isFreePlan ? "medium" : "max"}
              lockedThinking={isFreePlan ? ["max"] : undefined}
              onValueChange={(nextId, _providerId, nextThinking) => {
                setModel(nextId);
                if (nextThinking) {
                  setUiThinkingEffort(
                    isFreePlan && nextThinking === "max" ? "medium" : nextThinking
                  );
                }
                const mappedEffort = mapThinkingToEffort(nextThinking);
                if (mappedEffort && !(isFreePlan && mappedEffort === "Max")) {
                  setEffortLevel(mappedEffort);
                }
              }}
              onUpgrade={(_modelId, modelName) => {
                setSelectedLockedModelName(modelName);
                setShowUpgradeModal(true);
              }}
              onThinkingUpgrade={() => {
                setSelectedLockedModelName("Upaya Penalaran: Max (Pro)");
                setShowUpgradeModal(true);
              }}
              onOpenChange={(nextOpen) => {
                modelPickerOpenRef.current = nextOpen;
                if (!nextOpen) {
                  modelPickerClosedAtRef.current = Date.now();
                }
              }}
              side="top"
              align="start"
              className={`min-w-0 max-w-[125px] sm:max-w-[230px] shrink ${
                isDark
                  ? "bg-zinc-800/90 hover:bg-zinc-700/80 ring-zinc-700/60 text-zinc-300 hover:text-zinc-200 data-[state=open]:bg-zinc-700/80"
                  : "bg-zinc-100 hover:bg-zinc-200/80 ring-zinc-200 text-zinc-800 hover:text-black data-[state=open]:bg-zinc-200/80"
              }`}
            />

            {/* Browse Toggle Switch */}
            <button
              type="button"
              onClick={() => setWebSearchEnabled(!webSearchEnabled)}
              className={`h-9 sm:h-10 flex items-center gap-1.5 sm:gap-2 rounded-full border px-2.5 sm:px-3.5 py-1.5 text-xs font-medium sm:font-semibold transition-all cursor-pointer shrink-0 ${
                webSearchEnabled
                  ? (isDark
                      ? "border-white bg-white text-black shadow-xs"
                      : "border-black bg-black text-white shadow-xs")
                  : (isDark
                      ? "border-zinc-700/60 bg-zinc-800/60 text-zinc-400 hover:text-zinc-200"
                      : "border-zinc-200 bg-zinc-100 text-zinc-700 hover:bg-zinc-200")
              }`}
              title="Aktifkan fitur Browse / Web Search"
            >
              <div className={`relative h-3.5 w-6 sm:h-3.5 sm:w-6 rounded-full transition-colors ${
                webSearchEnabled
                  ? (isDark ? "bg-black/25" : "bg-white/30")
                  : (isDark ? "bg-zinc-700" : "bg-zinc-300")
              }`}>
                <div className={`absolute top-0.5 h-2.5 w-2.5 sm:h-2.5 sm:w-2.5 rounded-full transition-transform ${
                  webSearchEnabled
                    ? `translate-x-3 sm:translate-x-3 ${isDark ? "bg-black" : "bg-white"}`
                    : `translate-x-0.5 ${isDark ? "bg-zinc-400" : "bg-white"}`
                }`} />
              </div>
              <span className="text-xs font-medium sm:font-semibold">Browse</span>
            </button>
          </div>

          {/* Right Side: Speech-to-Text + Send / Stop / Voice Assistant */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0" data-no-sidebar-swipe>
            {!isStreaming && (
              <div className="relative flex items-center justify-center shrink-0">
                {isDictating && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 rounded-full animate-mic-halo transition-transform duration-150 ${
                      micVoiceActive ? "bg-red-500/70 scale-110" : "bg-red-500/40 scale-100"
                    }`}
                  />
                )}
                <button
                  type="button"
                  onClick={toggleDictation}
                  disabled={isTranscribing && !isDictating}
                  aria-pressed={isDictating}
                  data-no-sidebar-swipe
                  className={`relative z-10 flex h-9.5 w-9.5 sm:h-10 sm:w-10 items-center justify-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer active:scale-90 disabled:opacity-60 disabled:cursor-wait ${
                    isDictating
                      ? "bg-red-500 hover:bg-red-600 text-white shadow-sm shadow-red-500/30 scale-105"
                      : isDark
                      ? "bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700/70"
                      : "bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border border-zinc-200"
                  }`}
                  title={
                    isTranscribing && !isDictating
                      ? "Mengubah suara menjadi teks..."
                      : isDictating
                      ? "Hentikan dikte suara"
                      : "Dikte suara ke teks (Speech-to-Text)"
                  }
                  aria-label={isDictating ? "Hentikan dikte suara" : "Dikte suara ke teks"}
                >
                  {isTranscribing && !isDictating ? (
                    <Loader2 className="w-4.5 h-4.5 sm:w-5 sm:h-5 animate-spin" />
                  ) : isDictating ? (
                    <Square className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current transition-transform duration-200 ease-out scale-100" />
                  ) : (
                    <Mic className="w-4.5 h-4.5 sm:w-5 sm:h-5 transition-transform duration-200 ease-out" strokeWidth={2.1} />
                  )}
                </button>
              </div>
            )}
            {isStreaming ? (
              <button
                type="button"
                onClick={handleStop}
                className={`flex h-9.5 w-9.5 sm:h-10 sm:w-10 items-center justify-center rounded-full transition shadow-sm cursor-pointer ${
                  isDark
                    ? "bg-white/10 hover:bg-white/15 text-white"
                    : "bg-black/5 hover:bg-black/10 text-black"
                }`}
                title="Hentikan respons"
              >
                <div
                  className="w-4 h-4 bg-black dark:bg-white rounded-sm animate-spin transition duration-700"
                  style={{ animationDuration: "3s" }}
                />
              </button>
            ) : input.trim() || selectedImage || selectedFile ? (
              <button
                type="button"
                onClick={() => sendMessage()}
                className={`flex h-9.5 w-9.5 sm:h-10 sm:w-10 items-center justify-center rounded-full transition cursor-pointer shadow-xs ${
                  isDark
                    ? "bg-white hover:bg-zinc-200 text-black"
                    : "bg-black hover:bg-zinc-800 text-white"
                }`}
                title="Kirim pesan"
              >
                <svg className="w-5 h-5 sm:w-5 sm:h-5 transform rotate-90" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (isDictating) stopDictation();
                  if (typeof window !== "undefined") {
                    try {
                      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
                      if (AudioCtx) {
                        const dummy = new AudioCtx();
                        dummy.resume().then(() => dummy.close()).catch(() => {});
                      }
                    } catch {}
                  }
                  setShowVoiceModal(true);
                }}
                className={`flex h-9.5 w-9.5 sm:h-10 sm:w-10 items-center justify-center rounded-full transition cursor-pointer shadow-xs ${
                  isDark
                    ? "bg-white text-black hover:bg-zinc-200"
                    : "bg-black text-white hover:bg-zinc-800"
                }`}
                title="Mode Suara Real-time (Voice Assistant)"
                aria-label="Mode Suara Real-time"
              >
                <svg className="w-5 h-5 sm:w-5 sm:h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2.5}
                    d="M6 10.5v3M10 6.5v11M14 8v8M18 10.5v3"
                  />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  </div>
  );

  const renderSidebarSlotIcon = (slotId: MainNavSlotId, className: string) => {
    switch (slotId) {
      case "chat":
        return <ChatBubbleBottomCenterTextIcon className={className} />;
      case "code":
        return <CodeBracketIcon className={className} />;
      case "schedule":
        return <CalendarDaysIcon className={className} />;
      case "image":
        return <PhotoIcon className={className} />;
      case "messages":
        return <ChatBubbleLeftRightIcon className={className} />;
      case "music":
        return <MusicalNoteIcon className={className} />;
      case "emergency":
        return <ExclamationTriangleIcon className={className} />;
      case "game":
        return <PuzzlePieceIcon className={className} />;
      case "faith":
        return (
          <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 3v18M7 8h10" />
          </svg>
        );
      case "lainnya":
        return <EllipsisHorizontalIcon className={className} />;
    }
  };

  const isNavTabActive = (tabId: NavTabId): boolean => {
    switch (tabId) {
      case "chat":
        return activeView === "chats";
      case "code":
        return activeView === "code";
      case "schedule":
        return activeView === "schedule";
      case "image":
        return activeView === "image";
      case "messages":
        return activeView === "messages";
      case "music":
        return activeView === "music";
      case "emergency":
        return activeView === "emergency";
      case "game":
        return isHalamanActive && halamanSubTab === "game";
      case "faith":
        return isHalamanActive && halamanSubTab === "faith";
    }
  };

  const activateNavTab = (tabId: NavTabId) => {
    const isFreePlan = (subscription?.plan || "free") === "free";
    switch (tabId) {
      case "chat":
        setActiveView("chats");
        closeSidebarOnMobile();
        return;
      case "code":
        setActiveView("code");
        closeSidebarOnMobile();
        return;
      case "schedule":
        setActiveView("schedule");
        closeSidebarOnMobile();
        return;
      case "image":
        if (isFreePlan && !getFeatureMaintenance("image")) {
          setSelectedLockedModelName("Image Generator & Translator (Pro)");
          setShowUpgradeModal(true);
          return;
        }
        setActiveView("image");
        closeSidebarOnMobile();
        return;
      case "messages":
        if (isFreePlan && !getFeatureMaintenance("messages")) {
          setSelectedLockedModelName("Messages (Pro)");
          setShowUpgradeModal(true);
          return;
        }
        setActiveView("messages");
        setMessagesResetNonce((prev) => prev + 1);
        closeSidebarOnMobile();
        return;
      case "music":
        if (isFreePlan && !getFeatureMaintenance("music")) {
          setSelectedLockedModelName("Music One & Connect (Pro)");
          setShowUpgradeModal(true);
          return;
        }
        setActiveView("music");
        closeSidebarOnMobile();
        return;
      case "emergency":
        setActiveView("emergency");
        closeSidebarOnMobile();
        return;
      case "game":
        setActiveView("halaman");
        setHalamanSubTab("game");
        closeSidebarOnMobile();
        return;
      case "faith":
        if (isFreePlan && !getFeatureMaintenance("faith")) {
          setSelectedLockedModelName("Faith Space (Pro)");
          setShowUpgradeModal(true);
          return;
        }
        setActiveView("halaman");
        setHalamanSubTab("faith");
        closeSidebarOnMobile();
        return;
    }
  };

  const gameFaithInLainnya = navPrefs.lainnyaOrder.filter(
    (id): id is "game" | "faith" => id === "game" || id === "faith"
  );

  const halamanSubTabsBar =
    gameFaithInLainnya.length === 2 ? (
      <div
        className={`inline-flex items-center p-0.5 sm:p-1 rounded-full border shadow-sm ${
          isDark
            ? "bg-zinc-900 border-white/10 shadow-black/40"
            : "bg-white border-black/10 shadow-zinc-900/10"
        }`}
      >
        {gameFaithInLainnya.map((subId) => (
          <button
            key={subId}
            type="button"
            onClick={() => {
              if (subId === "faith" && (subscription?.plan || "free") === "free" && !getFeatureMaintenance("faith")) {
                setSelectedLockedModelName("Faith Space (Pro)");
                setShowUpgradeModal(true);
                return;
              }
              setHalamanSubTab(subId);
            }}
            className={`flex items-center gap-1.5 px-3 py-1 sm:px-3.5 sm:py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              halamanSubTab === subId
                ? (isDark ? "bg-white text-black shadow-xs" : "bg-black text-white shadow-xs")
                : (isDark ? "text-zinc-400 hover:text-white" : "text-zinc-600 hover:text-black")
            }`}
          >
            {renderSidebarSlotIcon(subId, "w-3.5 h-3.5 shrink-0")}
            <span>{NAV_TAB_METADATA[subId].sidebarLabel}</span>
          </button>
        ))}
      </div>
    ) : undefined;

  const renderDeviceSessionsList = (showTitle: boolean = true) => {
    return (
      <div className="space-y-4">
        {showTitle && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Perangkat Masuk</h2>
              <p className={`text-xs mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                Kelola perangkat mobile dan desktop yang sedang login ke akun Anda
              </p>
            </div>

            {user && deviceSessions.filter((s) => !s.isCurrent).length > 0 && (
              <button
                type="button"
                disabled={revokingAllOthers || Boolean(revokingSessionId)}
                onClick={handleRevokeAllOthers}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer shrink-0 flex items-center gap-2 ${
                  isDark
                    ? "border-zinc-700 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white"
                    : "border-zinc-300 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 hover:text-black"
                }`}
              >
                {revokingAllOthers ? (
                  <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                )}
                <span>Keluarkan Perangkat Lain</span>
              </button>
            )}
          </div>
        )}

        {!user ? (
          <div className={`p-5 rounded-2xl border text-center space-y-3 ${
            isDark ? "bg-zinc-900/30 border-zinc-800" : "bg-zinc-50/50 border-zinc-200"
          }`}>
            <p className={`text-xs ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
              Anda sedang menggunakan aplikasi sebagai tamu. Silakan masuk untuk melihat daftar perangkat.
            </p>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                setShowAuthModal(true);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
              }`}
            >
              Masuk ke Akun
            </button>
          </div>
        ) : loadingSessions && deviceSessions.length === 0 ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div
                key={i}
                className={`p-4 rounded-2xl border animate-pulse flex items-center justify-between ${
                  isDark ? "bg-zinc-900/30 border-zinc-800" : "bg-zinc-50/50 border-zinc-200"
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className={`w-10 h-10 rounded-xl ${isDark ? "bg-zinc-800" : "bg-zinc-200"}`} />
                  <div className="space-y-1.5">
                    <div className={`w-28 h-3.5 rounded ${isDark ? "bg-zinc-800" : "bg-zinc-200"}`} />
                    <div className={`w-40 h-2.5 rounded ${isDark ? "bg-zinc-800/60" : "bg-zinc-200/60"}`} />
                  </div>
                </div>
                <div className={`w-16 h-7 rounded-xl ${isDark ? "bg-zinc-800" : "bg-zinc-200"}`} />
              </div>
            ))}
          </div>
        ) : deviceSessions.length === 0 ? (
          <div className={`p-6 rounded-2xl border text-center ${
            isDark ? "bg-zinc-900/30 border-zinc-800 text-zinc-400" : "bg-zinc-50/50 border-zinc-200 text-zinc-600"
          }`}>
            <p className="text-xs">Tidak ada data perangkat yang terhubung.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {deviceSessions.map((sess) => {
              const isRevoking = revokingSessionId === sess.id;
              return (
                <div
                  key={sess.id}
                  className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 transition ${
                    isDark ? "bg-zinc-900/40 border-zinc-800" : "bg-zinc-50 border-zinc-200"
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border mt-0.5 sm:mt-0 ${
                      isDark ? "bg-zinc-800/80 border-zinc-700/80 text-zinc-200" : "bg-zinc-100 border-zinc-200 text-zinc-800"
                    }`}>
                      {sess.isMobile ? (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <rect x="5" y="2" width="14" height="20" rx="3" />
                          <line x1="12" y1="18" x2="12.01" y2="18" strokeWidth={2.5} strokeLinecap="round" />
                        </svg>
                      ) : (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <rect x="3" y="4" width="18" height="12" rx="2" />
                          <path d="M2 20h20" strokeLinecap="round" />
                        </svg>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className={`text-sm font-bold truncate ${isDark ? "text-zinc-100" : "text-zinc-900"}`}>
                          {sess.deviceType} · {sess.browserName}
                        </h3>
                        {sess.isCurrent && (
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            isDark ? "bg-zinc-800 text-zinc-200 border-zinc-700" : "bg-zinc-200 text-zinc-800 border-zinc-300"
                          }`}>
                            Perangkat Ini
                          </span>
                        )}
                      </div>

                      <div className={`text-xs mt-1 flex items-center gap-2 flex-wrap ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                        {(sess.city || sess.country) && (
                          <span className="flex items-center gap-1">
                            <svg className="w-3 h-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            <span>{[sess.city, sess.country].filter(Boolean).join(", ")}</span>
                          </span>
                        )}
                        {sess.ipAddress && (
                          <span>· {sess.ipAddress.includes(":") ? `${sess.ipAddress.slice(0, 16)}...` : sess.ipAddress}</span>
                        )}
                        <span>
                          · {sess.isCurrent ? "Aktif sekarang" : sess.lastActiveAt ? `Aktif ${new Date(sess.lastActiveAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : "Aktif"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center sm:self-center self-end mt-2 sm:mt-0">
                    <button
                      type="button"
                      disabled={isRevoking || revokingAllOthers}
                      onClick={() => handleRevokeSession(sess.id, sess.isCurrent)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer shrink-0 flex items-center gap-1.5 ${
                        isDark
                          ? "border-zinc-700 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white"
                          : "border-zinc-300 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 hover:text-black"
                      }`}
                    >
                      {isRevoking ? (
                        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                        </svg>
                      )}
                      <span>{sess.isCurrent ? "Keluar" : "Keluarkan"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // ─── AKSES DIBATASI: USER HOLD / MAINTENANCE MODE ────────────────────────
  // Sesuai brief: Jika pengguna terkena User Hold atau Maintenance Mode aktif (dan bukan admin),
  // tampilkan layar pembatasan murni berupa tulisan saja tanpa card/panel/tombol.
  if (systemAccess.loaded && !systemAccess.isAdmin && !isAdmin) {
    if (systemAccess.isHeld) {
      return (
        <div className="relative min-h-screen w-full overflow-hidden bg-[#fafafc] dark:bg-[#121215]">
          <MeshDriftBackground isDark={isDark} />
          <UserHoldScreen isDark={isDark} reason={systemAccess.reason} />
        </div>
      );
    }
    if (systemAccess.maintenance) {
      return (
        <div className="relative min-h-screen w-full overflow-hidden bg-[#fafafc] dark:bg-[#121215]">
          <MeshDriftBackground isDark={isDark} />
          <MaintenanceScreen
            isDark={isDark}
            title={systemAccess.global?.title}
            message={systemAccess.global?.message}
            estimatedEnd={systemAccess.global?.estimatedEnd}
          />
        </div>
      );
    }
  }

  // ─── STEP 1 & 2: UNREGISTERED / UNAUTHENTICATED VISITORS ──────────────────
  // Menampilkan Page 1 (halaman perkenalan murni tanpa panel dashboard sebelah kiri)
  // dan modal Sign Up / Sign In hanya ketika tombol Get Started / Sign In diklik.
  return (
    <>
      {!user ? (
        <>
          <main
            id="page-1-container"
            className="relative w-full min-h-screen overflow-x-hidden scroll-smooth bg-black text-white selection:bg-white/20 antialiased font-sans"
          >
            <PrismaHero
              isDark={isDark}
              onVideoReady={() => setHeroVideoReady(true)}
              onGetStarted={(targetMode) => {
                setAuthModalMode(targetMode || "signup");
                setShowAuthModal(true);
              }}
              onOpenPricing={() => setShowPricingModal(true)}
            />

            {/* ─── KEUNGGULAN ALL-IN-ONE (MOTION GRAPHIC CARDS, KHUSUS DESKTOP) ─── */}
            <div className="hidden md:block relative w-full bg-black z-10 border-b border-white/[0.06]">
              <HomeAdvantagesSection
                isDark={isDark}
                onGetStarted={(targetMode) => {
                  setAuthModalMode(targetMode || "signup");
                  setShowAuthModal(true);
                }}
                onOpenPricing={() => setShowPricingModal(true)}
              />
            </div>

            {/* ─── KETERANGAN FITUR (BG HITAM MURNI, MENYATU LANGSUNG DENGAN HERO & ADVANTAGES) ─── */}
            <div className="relative w-full bg-black z-10">
              <HomeFeatureSections
                isDark={isDark}
                onGetStarted={(targetMode) => {
                  setAuthModalMode(targetMode || "signup");
                  setShowAuthModal(true);
                }}
                onOpenPricing={() => setShowPricingModal(true)}
              />
            </div>

            {/* ─── FAQ SECTION (LATAR HITAM MURNI SELEPAS FITUR) ──────────────────── */}
            <div className="relative w-full bg-black z-10 py-16 sm:py-24 border-t border-white/[0.06]">
              <ScrollReveal
                id="section-faq"
                y={20}
                duration={0.65}
                className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6"
              >
                <FAQ
                  title="Pertanyaan Umum Seputar One Mind"
                  subtitle="FAQ & Pusat Bantuan"
                  className="max-w-6xl mx-auto"
                />
              </ScrollReveal>
            </div>

            {/* ─── FOOTER SECTION (LATAR HITAM MURNI) ─────────────────────────────── */}
            <div className="relative w-full z-10 bg-black border-t border-white/[0.06]">
              <ScrollReveal y={20} duration={0.7} className="bg-black">
                <Footer01
                  isDark={isDark}
                  onGetStarted={(targetMode) => {
                    setAuthModalMode(targetMode || "signup");
                    setShowAuthModal(true);
                  }}
                  onOpenPricing={() => setShowPricingModal(true)}
                />
              </ScrollReveal>
            </div>

            <AuthModal
              isOpen={showAuthModal}
              isDark={isDark}
              initialMode={authModalMode}
            onSuccess={() => {
              setShowAuthModal(false);
            }}
            onClose={() => setShowAuthModal(false)}
          />
        </main>

        {/* ─── FLOATING CREATOR ATTRIBUTION BADGE (POPS UP PAST HERO ON SCROLL) ─── */}
        <CreatorBadge />
      </>
      ) : (
        <>
          <MeshDriftBackground
            isDark={isDark}
            paused={isHalamanActive && halamanSubTab === "game" && (subscription?.plan || "free") !== "free"}
          />
          <div className={`relative z-10 flex h-[100dvh] min-h-[100dvh] w-full max-w-[100vw] overflow-x-clip overflow-y-hidden bg-transparent ${
            isDark ? "text-zinc-100" : "text-zinc-900"
          } font-sans antialiased p-0`}>
      {/* ─── SIDEBAR (Push-Drawer 1:1 ala Kimi/ChatGPT: GPU translate3d 60 FPS) ─── */}
      <aside
        ref={sidebarRef}
        onClick={(e) => e.stopPropagation()}
        className={`fixed inset-y-0 left-0 max-md:z-20 md:z-50 flex max-md:w-[78vw] max-md:max-w-[300px] md:max-w-none flex-col md:border-r ${
          isDark
            ? "border-neutral-800/90 bg-[#141414] md:bg-[#141414]/95 text-zinc-200"
            : "border-zinc-200/90 bg-white text-zinc-900"
        } md:shadow-none max-md:overflow-visible md:overflow-hidden max-md:transition-transform md:transition-[width,opacity] max-md:duration-[400ms] max-md:ease-[cubic-bezier(0.42,0,0.16,1)] md:duration-300 md:ease-[cubic-bezier(0.16,1,0.3,1)] max-md:will-change-transform max-md:[backface-visibility:hidden] max-md:[contain:layout_style] md:static md:shrink-0 ${
          sidebarOpen
            ? "max-md:[transform:translate3d(0,0,0)] opacity-100 pointer-events-auto md:w-72 lg:w-80 md:[transform:none]"
            : "max-md:[transform:translate3d(-100%,0,0)] max-md:opacity-100 pointer-events-none md:[transform:none] md:w-0 md:mr-0 md:opacity-0 md:pointer-events-none"
        }`}
      >
        {/* Jembatan anti-celah subpixel di belakang lengkungan halaman kanan */}
        <div
          ref={seamBridgeRef}
          data-drawer-seam-bridge="true"
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 -right-[1.5px] w-[2px] md:hidden ${
            isDark ? "bg-[#141414]" : "bg-white"
          } transition-opacity duration-[400ms] ease-[cubic-bezier(0.42,0,0.16,1)] ${sidebarOpen ? "opacity-100" : "opacity-0"}`}
        />
        <div className="w-full md:w-72 lg:w-80 flex flex-col h-full min-w-0 md:min-w-[18rem] lg:min-w-[20rem] overflow-hidden">
          {/* Brand & Logo Header */}
          <div className="flex items-center justify-between px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] md:px-4 md:py-4">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <div className="relative w-44 sm:w-40 h-11 sm:h-10 flex items-center font-[family-name:var(--font-geist-sans)]">
                <TechText
                  text="One Mind"
                  fontFamily="var(--font-geist-sans), Geist, -apple-system, BlinkMacSystemFont, sans-serif"
                  fontWeight={700}
                  fontSize={28}
                  letterSpacing={-0.03}
                  color={isDark ? "#ffffff" : "#09090b"}
                  accentColor={isDark ? "#ffffff" : "#09090b"}
                  align="left"
                  leftPadding={22}
                  reveal="letter"
                  dashLength={3}
                  dashGap={2}
                  strokeWidth={1.2}
                  specks={8}
                  sweep={true}
                  speed={0.9}
                  draggable={true}
                  labels={false}
                />
              </div>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowSearchModal(true)}
                className={`rounded-xl p-2.5 md:p-2 transition cursor-pointer ${
                  isDark ? "text-zinc-400 hover:bg-zinc-800 hover:text-white" : "text-zinc-500 hover:bg-zinc-100 hover:text-black"
                }`}
                title="Cari riwayat chat (Search chats)"
                aria-label="Cari riwayat chat"
              >
                <MagnifyingGlassIcon className="w-5.5 h-5.5 md:w-5 md:h-5" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                className={`hidden md:inline-flex items-center justify-center rounded-xl p-2 transition cursor-pointer ${
                  isDark ? "text-zinc-400 hover:bg-zinc-800 hover:text-white" : "text-zinc-500 hover:bg-zinc-100 hover:text-black"
                }`}
                title="Tutup panel samping"
                aria-label="Toggle sidebar"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <rect x="3" y="4" width="18" height="16" rx="3" />
                  <path strokeLinecap="round" d="M9 4v16" />
                </svg>
              </button>
            </div>
          </div>

          {/* Unified Scrollable Sidebar Body: Feature tabs + History all scroll together */}
          <div className="flex-1 min-h-0 overflow-y-auto px-2.5 md:px-3 py-2 md:py-2 overscroll-contain">
            {/* ─── SECTION ADMIN (Paling atas di atas Chats, khusus akun berlabel admin OneMind) ─── */}
            {isAdmin && (
              <div className={`pb-4 mb-5 md:pb-4 md:mb-6 space-y-0.5 md:space-y-0 border-b ${isDark ? "border-white/10" : "border-zinc-200/80"}`}>
                <div className="px-3 md:px-3 py-1 md:py-0.5 mb-0.5 md:mb-1 text-xs md:text-xs font-semibold md:font-bold tracking-wider text-zinc-500 uppercase flex items-center justify-between">
                  <span>Admin</span>
                </div>

                <div
                  onClick={() => {
                    setActiveView("admin");
                    closeSidebarOnMobile();
                  }}
                  className={`flex items-center justify-between rounded-xl px-3 md:px-3 py-2 md:py-1.5 cursor-pointer transition text-[16px] leading-snug md:text-[15.5px] ${
                    activeView === "admin"
                      ? (isDark ? "bg-zinc-800/90 text-white font-semibold" : "bg-zinc-100 text-black font-semibold")
                      : (isDark ? "hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200" : "hover:bg-zinc-100/90 text-zinc-600 hover:text-zinc-950 font-medium")
                  }`}
                >
                  <div className="flex items-center gap-3.5 md:gap-3 min-w-0">
                    <ShieldCheckIcon className="w-[21px] h-[21px] md:w-[20.5px] md:h-[20.5px] shrink-0" />
                    <span className="truncate">Admin OneMind</span>
                  </div>
                </div>

                <div
                  onClick={() => {
                    setActiveView("videographer_admin");
                    closeSidebarOnMobile();
                  }}
                  className={`flex items-center justify-between rounded-xl px-3 md:px-3 py-2 md:py-1.5 cursor-pointer transition text-[16px] leading-snug md:text-[15.5px] ${
                    activeView === "videographer_admin"
                      ? (isDark ? "bg-zinc-800/90 text-white font-semibold" : "bg-zinc-100 text-black font-semibold")
                      : (isDark ? "hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200" : "hover:bg-zinc-100/90 text-zinc-600 hover:text-zinc-950 font-medium")
                  }`}
                >
                  <div className="flex items-center gap-3.5 md:gap-3 min-w-0">
                    <VideoCameraIcon className="w-[21px] h-[21px] md:w-[20.5px] md:h-[20.5px] shrink-0" />
                    <span className="truncate">Admin videographer.mov</span>
                  </div>
                </div>
              </div>
            )}

            {/* Quick Navigation Sections (Dynamic Per-User Order & Lainnya Grouping) */}
            <div className="space-y-0.5 md:space-y-0 text-[16px] md:text-[15.5px] font-medium pb-1">
              {navPrefs.mainOrder.map((slotId) => {
                if (slotId === LAINNYA_GROUP_SLOT_ID) {
                  if (navPrefs.lainnyaOrder.length === 0) {
                    return null;
                  }
                  const isFreePlanGroup = (subscription?.plan || "free") === "free";
                  const isLainnyaGroupActive = navPrefs.lainnyaOrder.some((subId) =>
                    isNavTabActive(subId)
                  );
                  const hasHiddenUnreadInLainnya =
                    !lainnyaExpanded &&
                    !isFreePlanGroup &&
                    unreadMessagesCount > 0 &&
                    navPrefs.lainnyaOrder.includes("messages");
                  return (
                    <div key="lainnya" className="space-y-0.5 md:space-y-0">
                      <div
                        onClick={() => {
                          setLainnyaExpanded((prev) => !prev);
                        }}
                        className={`flex items-center justify-between rounded-xl px-3 md:px-3 py-2 md:py-1.5 cursor-pointer transition text-[16px] leading-snug md:text-[15.5px] ${
                          isLainnyaGroupActive
                            ? (isDark ? "bg-zinc-800/90 text-white font-semibold" : "bg-zinc-100 text-black font-semibold")
                            : (isDark ? "hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200" : "hover:bg-zinc-100/90 text-zinc-600 hover:text-zinc-950 font-medium")
                        }`}
                      >
                        <div className="flex items-center gap-3.5 md:gap-3">
                          {renderSidebarSlotIcon("lainnya", "w-[21px] h-[21px] md:w-[20.5px] md:h-[20.5px] shrink-0")}
                          <span>Lainnya</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {hasHiddenUnreadInLainnya && (
                            <span
                              className={`inline-flex items-center justify-center min-w-[18px] h-4.5 px-1.5 rounded-full text-[10px] font-bold ${
                                isDark ? "bg-white text-black" : "bg-black text-white"
                              }`}
                            >
                              {unreadMessagesCount > 99 ? "99+" : unreadMessagesCount}
                            </span>
                          )}
                          <svg
                            className={`w-4 h-4 transition-transform duration-200 ${
                              lainnyaExpanded ? "rotate-180 text-zinc-400" : "text-zinc-500"
                            }`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>

                      {lainnyaExpanded && (
                        <div className="pl-6 pr-1 space-y-0.5 md:space-y-0 pt-0.5">
                          {navPrefs.lainnyaOrder.map((subId) => {
                            const isSubActive = isNavTabActive(subId);
                            const isSubProLocked =
                              isFreePlanGroup && NAV_TAB_METADATA[subId].isProBadgeTab;
                            const showSubUnreadBadge =
                              subId === "messages" && !isFreePlanGroup && unreadMessagesCount > 0;
                            return (
                              <div
                                key={subId}
                                onClick={() => activateNavTab(subId)}
                                className={`flex items-center justify-between rounded-lg px-3 md:px-3 py-1.5 md:py-[5px] cursor-pointer transition text-[15px] md:text-[14.5px] ${
                                  isSubActive
                                    ? (isDark ? "bg-zinc-800 text-white font-medium" : "bg-zinc-200 text-black font-medium")
                                    : (isDark ? "hover:bg-zinc-800/50 text-zinc-400 hover:text-zinc-200" : "hover:bg-zinc-100 text-zinc-600 hover:text-zinc-900")
                                }`}
                              >
                                <div className="flex items-center gap-2.5">
                                  {renderSidebarSlotIcon(subId, "w-[18px] h-[18px] md:w-[18px] md:h-[18px] shrink-0")}
                                  <span>{NAV_TAB_METADATA[subId].sidebarLabel}</span>
                                </div>
                                {isSubProLocked ? (
                                  <span
                                    className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-md border flex items-center gap-1 ${
                                      isDark
                                        ? "bg-zinc-800 text-zinc-300 border-zinc-700/80"
                                        : "bg-zinc-100 text-zinc-700 border-zinc-300"
                                    }`}
                                  >
                                    <svg className="w-2.5 h-2.5 opacity-70 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                    </svg>
                                    PRO
                                  </span>
                                ) : showSubUnreadBadge ? (
                                  <span
                                    className={`inline-flex items-center justify-center min-w-[16px] h-4 px-1.5 rounded-full text-[9.5px] font-bold ${
                                      isDark ? "bg-white text-black" : "bg-black text-white"
                                    }`}
                                  >
                                    {unreadMessagesCount > 99 ? "99+" : unreadMessagesCount}
                                  </span>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                const isActive = isNavTabActive(slotId);
                const isFreePlan = (subscription?.plan || "free") === "free";
                const showProLock = isFreePlan && NAV_TAB_METADATA[slotId].isProBadgeTab;
                const showUnreadBadge =
                  slotId === "messages" && !isFreePlan && unreadMessagesCount > 0;

                return (
                  <div
                    key={slotId}
                    onClick={() => activateNavTab(slotId)}
                    className={`flex items-center justify-between rounded-xl px-3 md:px-3 py-2 md:py-1.5 cursor-pointer transition text-[16px] leading-snug md:text-[15.5px] ${
                      isActive
                        ? (isDark ? "bg-zinc-800/90 text-white font-semibold" : "bg-zinc-100 text-black font-semibold")
                        : (isDark ? "hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200" : "hover:bg-zinc-100/90 text-zinc-600 hover:text-zinc-950 font-medium")
                    }`}
                  >
                    <div className="flex items-center gap-3.5 md:gap-3">
                      {renderSidebarSlotIcon(slotId, "w-[21px] h-[21px] md:w-[20.5px] md:h-[20.5px] shrink-0")}
                      <span>{NAV_TAB_METADATA[slotId].sidebarLabel}</span>
                    </div>
                    {showProLock ? (
                      <span
                        className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-md border flex items-center gap-1 ${
                          isDark
                            ? "bg-zinc-800 text-zinc-300 border-zinc-700/80"
                            : "bg-zinc-100 text-zinc-700 border-zinc-300"
                        }`}
                      >
                        <svg className="w-2.5 h-2.5 opacity-70 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                        PRO
                      </span>
                    ) : showUnreadBadge ? (
                      <span
                        className={`inline-flex items-center justify-center min-w-[18px] h-4.5 px-1.5 rounded-full text-[10px] font-bold ${
                          isDark ? "bg-white text-black" : "bg-black text-white"
                        }`}
                      >
                        {unreadMessagesCount > 99 ? "99+" : unreadMessagesCount}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>

          {/* ─── SECTION CATATAN (Dipisah dengan gap jelas di mobile & desktop) ─── */}
          <div className="mt-6 pt-1 pb-1 md:mt-7 md:pt-0 space-y-0.5 md:space-y-0">
            <div className="px-3 md:px-3 py-1 md:py-0.5 mb-0.5 md:mb-1 text-xs md:text-xs font-semibold md:font-bold tracking-wider text-zinc-500 uppercase flex items-center justify-between">
              <span>Catatan</span>
            </div>

            {/* Catatan */}
            <div
              onClick={() => {
                setActiveView("notebook");
                closeSidebarOnMobile();
              }}
              className={`flex items-center gap-3.5 md:gap-3 rounded-xl px-3 md:px-3 py-2 md:py-1.5 cursor-pointer transition text-[16px] leading-snug md:text-[15.5px] ${
                activeView === "notebook"
                  ? (isDark ? "bg-zinc-800/90 text-white font-semibold" : "bg-zinc-100 text-black font-semibold")
                  : (isDark ? "hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200" : "hover:bg-zinc-100/90 text-zinc-600 hover:text-zinc-950 font-medium")
              }`}
            >
              <BookOpenIcon className="w-[21px] h-[21px] md:w-[20.5px] md:h-[20.5px] shrink-0" />
              <span>Catatan</span>
            </div>
          </div>

            {/* History / Recent Threads */}
            <div className="mt-6 md:mt-7">
              <div className={`flex items-center justify-between px-3 md:px-3 mb-1.5 md:mb-1 text-xs md:text-xs font-semibold md:font-bold tracking-wider uppercase ${
              isDark ? "text-zinc-500" : "text-zinc-500"
            }`}>
              <span>Recent</span>
            </div>

            {sessions.length === 0 ? (
              <div className={`px-2 py-6 text-center text-sm md:text-xs ${isDark ? "text-zinc-500" : "text-zinc-600 font-medium"}`}>
                Belum ada percakapan.
              </div>
            ) : (
              <div className="space-y-0.5 md:space-y-0">
                {[...sessions]
                  .sort((a, b) => {
                    if (a.pinned && !b.pinned) return -1;
                    if (!a.pinned && b.pinned) return 1;
                    return 0;
                  })
                  .map((sess) => {
                    const isActive = !isTemporaryChat && sess.id === activeSessionId;
                    const isMenuOpen = sessionMenuId === sess.id;
                    return (
                      <div
                        key={sess.id}
                        onTouchStart={(e) => {
                          const touch = e.touches[0];
                          touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
                          startLongPress(sess.id);
                        }}
                        onTouchMove={(e) => {
                          if (touchStartPosRef.current) {
                            const touch = e.touches[0];
                            const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
                            const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
                            if (dx > 10 || dy > 10) {
                              cancelLongPress();
                            }
                          }
                        }}
                        onTouchEnd={() => {
                          cancelLongPress();
                        }}
                        onTouchCancel={() => {
                          cancelLongPress();
                        }}
                        onMouseDown={() => {
                          startLongPress(sess.id);
                        }}
                        onMouseUp={() => {
                          cancelLongPress();
                        }}
                        onMouseLeave={() => {
                          cancelLongPress();
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          cancelLongPress();
                          setSessionMenuId((prev) => (prev === sess.id ? null : sess.id));
                        }}
                        onClick={() => {
                          if (isLongPressTriggeredRef.current) {
                            isLongPressTriggeredRef.current = false;
                            return;
                          }
                          switchSession(sess.id);
                        }}
                        className={`group relative flex items-center justify-between rounded-xl px-3 md:px-3 py-2 md:py-1.5 text-[15.5px] leading-snug md:text-[15px] cursor-pointer transition select-none ${
                          isActive
                            ? (isDark
                                ? "bg-zinc-800/90 text-zinc-200 font-semibold"
                                : "bg-zinc-100 text-black font-semibold")
                            : (isDark
                                ? "hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200"
                                : "hover:bg-zinc-100/90 text-zinc-600 hover:text-zinc-950 font-medium")
                        }`}
                      >
                        <div className="truncate pr-2 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {sess.pinned && (
                              <span title="Chat disematkan" className="inline-flex shrink-0">
                                <svg
                                  className={`w-3.5 h-3.5 shrink-0 ${isDark ? "text-zinc-300" : "text-zinc-800"}`}
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                >
                                  <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
                                </svg>
                              </span>
                            )}
                            <p className={`truncate ${
                              isActive
                                ? (isDark ? "text-zinc-200 font-semibold" : "text-black font-semibold")
                                : (isDark ? "text-zinc-300 group-hover:text-zinc-200" : "text-zinc-800 group-hover:text-black font-medium")
                            }`}>
                              {sess.title || "Percakapan"}
                            </p>
                          </div>
                        </div>

                        {/* Dropdown Menu Tekan Tahan (Pin & Hapus) */}
                        {isMenuOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`absolute right-2 top-full mt-1 w-36 rounded-xl border p-1 shadow-2xl z-40 animate-in fade-in-0 zoom-in-95 duration-150 backdrop-blur-xl ${
                              isDark
                                ? "bg-[#171717] border-neutral-800 text-zinc-200 shadow-black/80"
                                : "bg-white border-zinc-200 text-zinc-900 shadow-xl"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                togglePinSession(sess.id);
                              }}
                              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer text-left ${
                                isDark
                                  ? "text-zinc-200 hover:text-white hover:bg-zinc-800"
                                  : "text-zinc-800 hover:text-black hover:bg-zinc-100"
                              }`}
                            >
                              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill={sess.pinned ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
                              </svg>
                              <span>{sess.pinned ? "Lepas Pin" : "Pin Chat"}</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSessionMenuId(null);
                                if (!user) {
                                  setShowAuthModal(true);
                                  return;
                                }
                                setSharingSession(sess);
                                setShowShareModal(true);
                              }}
                              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer text-left ${
                                isDark
                                  ? "text-zinc-200 hover:text-white hover:bg-zinc-800"
                                  : "text-zinc-800 hover:text-black hover:bg-zinc-100"
                              }`}
                            >
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                              </svg>
                              <span>Bagikan</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteSession(sess.id);
                                setSessionMenuId(null);
                              }}
                              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition cursor-pointer text-left ${
                                isDark
                                  ? "text-zinc-300 hover:text-white hover:bg-zinc-800"
                                  : "text-zinc-700 hover:text-black hover:bg-zinc-100"
                              }`}
                            >
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                              <span>Hapus</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>

          {/* Bottom User Card / Status */}
          <div className="p-3 md:p-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-transparent">

            <div className="flex items-center justify-between px-2 py-1.5 transition-colors">
              <div className="flex items-center gap-3 md:gap-2.5 min-w-0 pr-1">
                {/* Avatar Icon: Khusus Admin, menampilkan foto kustom dan dapat diklik untuk mengkustomisasi tampilan */}
                <div
                  onClick={isAdmin ? () => setShowAdminAvatarModal(true) : undefined}
                  className={`group relative flex h-10 w-10 md:h-8.5 md:w-8.5 shrink-0 items-center justify-center overflow-hidden text-sm md:text-xs font-bold shadow-sm transition-all duration-200 select-none ${
                    isAdmin && adminAvatarConfig?.imageUrl
                      ? adminAvatarConfig.shape === "circle"
                        ? "rounded-full"
                        : adminAvatarConfig.shape === "squircle"
                        ? "rounded-2xl"
                        : "rounded-xl"
                      : "rounded-full"
                  } ${
                    isAdmin && adminAvatarConfig?.imageUrl
                      ? adminAvatarConfig.borderStyle === "minimal"
                        ? isDark ? "ring-1 ring-white/30" : "ring-1 ring-black/25"
                        : adminAvatarConfig.borderStyle === "glow"
                        ? isDark
                          ? "ring-2 ring-white/70 shadow-[0_0_12px_rgba(255,255,255,0.4)]"
                          : "ring-2 ring-black/60 shadow-[0_0_12px_rgba(0,0,0,0.25)]"
                        : adminAvatarConfig.borderStyle === "double"
                        ? isDark
                          ? "ring-2 ring-white ring-offset-2 ring-offset-zinc-950"
                          : "ring-2 ring-black ring-offset-2 ring-offset-white"
                        : ""
                      : isDark ? "bg-white text-black" : "bg-black text-white"
                  } ${isAdmin ? "cursor-pointer hover:scale-105" : ""}`}
                  title={isAdmin ? "Kustomisasi Foto Profil (Khusus Admin)" : undefined}
                >
                  {isAdmin && adminAvatarConfig?.imageUrl ? (
                    <>
                      <img
                        src={adminAvatarConfig.imageUrl}
                        alt="Foto Profil Admin"
                        style={{
                          transform: `scale(${adminAvatarConfig.zoom || 1})`,
                          filter:
                            adminAvatarConfig.filter === "grayscale"
                              ? "grayscale(100%)"
                              : adminAvatarConfig.filter === "contrast"
                              ? "grayscale(100%) contrast(140%)"
                              : "none",
                        }}
                        className="h-full w-full object-cover transition-transform duration-200"
                      />
                      {/* Overlay Edit Kamera saat hover untuk Admin */}
                      <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity duration-200">
                        <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      </div>
                    </>
                  ) : (
                    <>
                      <span>{userInitial}</span>
                      {isAdmin && (
                        <div
                          className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-zinc-900 border border-white/30 flex items-center justify-center text-white shadow-xs group-hover:bg-white group-hover:text-black transition-colors"
                          title="Tambah Foto Profil Admin"
                        >
                          <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                          </svg>
                        </div>
                      )}
                    </>
                  )}
                </div>
                <div className="truncate">
                  <div
                    title={user?.email || "Belum Masuk"}
                    className={`text-[13.5px] md:text-xs font-semibold truncate ${isDark ? "text-zinc-100" : "text-black"}`}
                  >
                    {user ? (user.email || userDisplayName) : "Belum Masuk"}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {user ? (
                      <span
                        className={`inline-flex items-center text-[9.5px] md:text-[9px] font-bold px-1.5 py-0.5 rounded-md border leading-none tracking-wide ${
                          isProPlan
                            ? isDark
                              ? "bg-white text-black border-white"
                              : "bg-black text-white border-black"
                            : isDark
                              ? "bg-zinc-800 text-zinc-300 border-zinc-700/80"
                              : "bg-zinc-100 text-zinc-700 border-zinc-300"
                        }`}
                      >
                        {isProPlan ? "PRO" : "Free"}
                      </span>
                    ) : (
                      <span className={`text-xs md:text-[11px] font-medium truncate ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                        Akun Diperlukan
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 md:gap-1 shrink-0">
                {!user && (
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(true)}
                    title="Masuk / Daftar"
                    className={`rounded-xl px-3.5 md:px-3 py-1.5 md:py-1 text-xs md:text-xs font-bold transition cursor-pointer ${
                      isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
                    }`}
                  >
                    Masuk
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    refreshSubscription();
                    setSettingsOpen(true);
                  }}
                  title="Pengaturan"
                  aria-label="Buka Pengaturan"
                  className={`group relative rounded-xl p-2.5 md:p-1.5 transition-all duration-200 cursor-pointer ${
                    isDark ? "text-zinc-400 hover:bg-zinc-800 hover:text-white" : "text-zinc-600 hover:bg-zinc-100 hover:text-black"
                  }`}
                >
                  <Cog6ToothIcon className="w-5.5 h-5.5 md:w-4.5 md:h-4.5 transition-transform duration-300 group-hover:rotate-45" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* ─── MAIN WORKSPACE ───────────────────────────────────────────────── */}
      <main
        ref={mainRef}
        data-sidebar-open={sidebarOpen ? "true" : "false"}
        className={`relative max-md:z-30 flex flex-1 flex-col h-full w-full min-w-0 overflow-x-clip overflow-y-hidden bg-transparent border-0 shadow-none max-md:transition-transform max-md:duration-[400ms] max-md:ease-[cubic-bezier(0.42,0,0.16,1)] max-md:will-change-transform max-md:[backface-visibility:hidden] max-md:[contain:layout_paint_style] ${
          sidebarOpen ? "max-md:[transform:translate3d(min(78vw,300px),0,0)]" : "max-md:[transform:translate3d(0,0,0)]"
        }`}
      >
        {/* Masker sudut lengkung luar 38px sewarna panel (ber-morph halus 0px <-> 38px) */}
        <div
          ref={cornerMasksWrapRef}
          data-drawer-corner-masks="true"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-50 md:hidden"
        >
          <div
            ref={cornerLineRef}
            className={`absolute inset-y-0 left-0 w-px transition-opacity duration-[400ms] ease-[cubic-bezier(0.42,0,0.16,1)] ${
              isDark ? "bg-white/[0.16]" : "bg-black/[0.12]"
            } ${sidebarOpen ? "opacity-100" : "opacity-0"}`}
          />
          <svg
            ref={topCornerMaskRef}
            viewBox="0 0 38 38"
            className={`absolute top-0 left-0 z-10 w-[38px] h-[38px] origin-top-left will-change-transform transition-transform duration-[400ms] ease-[cubic-bezier(0.42,0,0.16,1)] ${
              sidebarOpen ? "scale-100" : "scale-0"
            }`}
            fill="none"
          >
            <path d="M0 0H38A38 38 0 0 0 0 38Z" fill={isDark ? "#141414" : "#ffffff"} />
            <path
              d="M38 0.5A37.5 37.5 0 0 0 0.5 38"
              stroke={isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.12)"}
              strokeWidth="1"
            />
          </svg>
          <svg
            ref={bottomCornerMaskRef}
            viewBox="0 0 38 38"
            className={`absolute bottom-0 left-0 z-10 w-[38px] h-[38px] origin-bottom-left will-change-transform transition-transform duration-[400ms] ease-[cubic-bezier(0.42,0,0.16,1)] ${
              sidebarOpen ? "scale-100" : "scale-0"
            }`}
            fill="none"
          >
            <path d="M0 38H38A38 38 0 0 1 0 0Z" fill={isDark ? "#141414" : "#ffffff"} />
            <path
              d="M38 37.5A37.5 37.5 0 0 1 0.5 0"
              stroke={isDark ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.12)"}
              strokeWidth="1"
            />
          </svg>
        </div>

        {/* Overlay ketuk-tutup di atas halaman utama */}
        <div
          ref={backdropRef}
          data-drawer-backdrop="true"
          onClick={(e) => {
            if (justDraggedRef.current) return;
            e.preventDefault();
            e.stopPropagation();
            if (snapResetTimerRef.current) {
              clearTimeout(snapResetTimerRef.current);
              snapResetTimerRef.current = null;
            }
            isSnapAnimatingRef.current = false;
            sidebarOpenRef.current = false;
            clearDragStyles();
            setSidebarOpen(false);
          }}
          className={`absolute inset-0 z-40 md:hidden cursor-pointer ${
            isDark ? "bg-black/30" : "bg-black/15"
          } transition-opacity duration-[400ms] ease-[cubic-bezier(0.42,0,0.16,1)] max-md:will-change-[opacity] ${
            sidebarOpen ? "visible opacity-100 pointer-events-auto" : "invisible opacity-0 pointer-events-none"
          }`}
          aria-hidden="true"
        />
        {/* CodeWorkspace dijaga tetap ter-mount di latar belakang setelah kunjungan pertama agar proses generate PRD / Estafet tidak ter-cancel saat berpindah tab */}
        {activeView === "code" || visitedViewsRef.current.code ? (
          <div className={`relative h-full w-full ${activeView === "code" ? "flex flex-col flex-1 animate-tab-switch" : "hidden"}`}>
            <CodeWorkspace
              key="code-workspace-instance"
              isDark={isDark}
              onClose={() => setActiveView("chats")}
              userId={user?.id}
              userName={chatAccountName}
              onTogglePanel={() => setSidebarOpen((prev) => !prev)}
            />
            {getFeatureMaintenance("code") && (
              <FeatureMaintenanceView
                featureName="Code Studio & PRD"
                title={getFeatureMaintenance("code")?.title}
                message={getFeatureMaintenance("code")?.message}
                estimatedEnd={getFeatureMaintenance("code")?.estimatedEnd}
                onBack={() => setActiveView("chats")}
                isDark={isDark}
              />
            )}
          </div>
        ) : null}

        {/* MusicWorkspace dijaga tetap ter-mount di latar belakang untuk pengguna Pro agar audio player & Music Connect tidak terputus saat beralih tab */}
        <div
          className={`h-full w-full ${
            activeView === "music"
              ? "flex flex-col flex-1 relative animate-tab-switch"
              : "absolute inset-0 pointer-events-none opacity-0 -z-50 overflow-hidden"
          }`}
        >
          {(subscription?.plan || "free") === "free" ? (
            <LockedFeatureView
              isDark={isDark}
              title="Music One & Connect (Eksklusif Pro)"
              description="Streaming lagu penuh berkualitas tinggi, lirik sinkron realtime, dan fitur dengar bersama (Music Connect) hanya tersedia pada paket Usick One Pro."
              onUpgrade={() => {
                setSelectedLockedModelName("Music One & Connect (Pro)");
                setShowUpgradeModal(true);
              }}
              onBack={() => setActiveView("chats")}
            />
          ) : (
            <MusicWorkspace
              key="music-workspace-instance"
              isDark={isDark}
              isVisible={activeView === "music"}
              onClose={() => setActiveView("chats")}
              onTogglePanel={() => setSidebarOpen((prev) => !prev)}
              userName={chatAccountName}
            />
          )}
          {getFeatureMaintenance("music") && (
            <FeatureMaintenanceView
              featureName="Music One & Connect"
              title={getFeatureMaintenance("music")?.title}
              message={getFeatureMaintenance("music")?.message}
              estimatedEnd={getFeatureMaintenance("music")?.estimatedEnd}
              onBack={() => setActiveView("chats")}
              isDark={isDark}
            />
          )}
        </div>

        {/* NotebookWorkspace dijaga tetap ter-mount di latar belakang setelah kunjungan pertama */}
        {activeView === "notebook" || visitedViewsRef.current.notebook ? (
          <div className={`relative h-full w-full ${activeView === "notebook" ? "flex flex-col flex-1 animate-tab-switch" : "hidden"}`}>
            <NotebookWorkspace
              key={user?.id || "guest-notebook"}
              isDark={isDark}
              onClose={() => setActiveView("chats")}
              user={user}
              setShowAuthModal={setShowAuthModal}
              onTogglePanel={() => setSidebarOpen((prev) => !prev)}
            />
            {getFeatureMaintenance("notebook") && (
              <FeatureMaintenanceView
                featureName="Notebook"
                title={getFeatureMaintenance("notebook")?.title}
                message={getFeatureMaintenance("notebook")?.message}
                estimatedEnd={getFeatureMaintenance("notebook")?.estimatedEnd}
                onBack={() => setActiveView("chats")}
                isDark={isDark}
              />
            )}
          </div>
        ) : null}

        {/* EmergencyWorkspace */}
        <div className={`relative h-full w-full ${activeView === "emergency" ? "flex flex-col flex-1 animate-tab-switch" : "hidden"}`}>
          <EmergencyWorkspace
            key="emergency-workspace-instance"
            isDark={isDark}
            onClose={() => setActiveView("chats")}
            onTogglePanel={() => setSidebarOpen((prev) => !prev)}
          />
          {getFeatureMaintenance("emergency") && (
            <FeatureMaintenanceView
              featureName="Emergency Contact"
              title={getFeatureMaintenance("emergency")?.title}
              message={getFeatureMaintenance("emergency")?.message}
              estimatedEnd={getFeatureMaintenance("emergency")?.estimatedEnd}
              onBack={() => setActiveView("chats")}
              isDark={isDark}
            />
          )}
        </div>

        {/* FaithWorkspace (Sub-tab Faith di dalam Halaman) dijaga tetap ter-mount di latar belakang setelah kunjungan pertama */}
        <div className={`relative h-full w-full ${isHalamanActive && halamanSubTab === "faith" ? "flex flex-col flex-1 animate-tab-switch" : "hidden"}`}>
          {(subscription?.plan || "free") === "free" ? (
            <LockedFeatureView
              isDark={isDark}
              title="Faith Space (Eksklusif Pro)"
              description="Eksplorasi renungan batin, panduan rohani, dan ayat harian interaktif ini hanya tersedia untuk pengguna paket Usick One Pro."
              onUpgrade={() => {
                setSelectedLockedModelName("Faith Space (Pro)");
                setShowUpgradeModal(true);
              }}
              onBack={() => setActiveView("chats")}
            />
          ) : (isHalamanActive && halamanSubTab === "faith") || visitedViewsRef.current.faith ? (
            <FaithWorkspace
              key="faith-workspace-instance"
              isDark={isDark}
              onClose={() => setActiveView("chats")}
              onTogglePanel={() => setSidebarOpen((prev) => !prev)}
              subTabsElement={halamanSubTabsBar}
              userAvatarUrl={isAdmin && adminAvatarConfig?.imageUrl ? adminAvatarConfig.imageUrl : undefined}
            />
          ) : null}
          {getFeatureMaintenance("faith") && (
            <FeatureMaintenanceView
              featureName="Faith Space"
              title={getFeatureMaintenance("faith")?.title}
              message={getFeatureMaintenance("faith")?.message}
              estimatedEnd={getFeatureMaintenance("faith")?.estimatedEnd}
              onBack={() => setActiveView("chats")}
              isDark={isDark}
            />
          )}
        </div>

        {/* MessagesWorkspace dijaga tetap ter-mount di latar belakang agar koneksi realtime & notifikasi pesan tetap aktif dan instan tanpa loading ulang */}
        <div className={`relative h-full w-full ${activeView === "messages" ? "flex flex-col flex-1 animate-tab-switch" : "hidden"}`}>
          {(subscription?.plan || "free") === "free" ? (
            <LockedFeatureView
              isDark={isDark}
              title="Messages (Eksklusif Pro)"
              description="Fitur pertemanan dan percakapan pribadi antar pengguna secara realtime hanya dapat diakses pada paket Usick One Pro."
              onUpgrade={() => {
                setSelectedLockedModelName("Messages (Pro)");
                setShowUpgradeModal(true);
              }}
              onBack={() => setActiveView("chats")}
            />
          ) : (
            <MessagesWorkspace
              key="messages-workspace-instance"
              isDark={isDark}
              userId={user?.id}
              userAvatarUrl={isAdmin && adminAvatarConfig?.imageUrl ? adminAvatarConfig.imageUrl : undefined}
              isVisible={activeView === "messages"}
              resetNonce={messagesResetNonce}
              onTogglePanel={() => setSidebarOpen((prev) => !prev)}
              onRequireAuth={() => setShowAuthModal(true)}
              onUnreadCountChange={setUnreadMessagesCount}
              onNavigateToMessages={() => setActiveView("messages")}
            />
          )}
          {getFeatureMaintenance("messages") && (
            <FeatureMaintenanceView
              featureName="Messages"
              title={getFeatureMaintenance("messages")?.title}
              message={getFeatureMaintenance("messages")?.message}
              estimatedEnd={getFeatureMaintenance("messages")?.estimatedEnd}
              onBack={() => setActiveView("chats")}
              isDark={isDark}
            />
          )}
        </div>

        {/* GameHub (Game Center: Chess Arena & Neon Drift — Offline-First) */}
        <div className={`relative h-full w-full ${isHalamanActive && halamanSubTab === "game" ? "flex flex-col flex-1 animate-tab-switch" : "hidden"}`}>
          {(isHalamanActive && halamanSubTab === "game") || visitedViewsRef.current.game ? (
            <GameHub
              key="game-hub-instance"
              isDark={isDark}
              isVisible={isHalamanActive && halamanSubTab === "game"}
              onClose={() => setActiveView("chats")}
              onTogglePanel={() => setSidebarOpen((prev) => !prev)}
              subTabsElement={halamanSubTabsBar}
            />
          ) : null}
          {getFeatureMaintenance("game") && (
            <FeatureMaintenanceView
              featureName="Game Center"
              title={getFeatureMaintenance("game")?.title}
              message={getFeatureMaintenance("game")?.message}
              estimatedEnd={getFeatureMaintenance("game")?.estimatedEnd}
              onBack={() => setActiveView("chats")}
              isDark={isDark}
            />
          )}
        </div>

        {/* Admin videographer.mov (minisoccerdocs) dijaga tetap ter-mount setelah kunjungan pertama khusus Admin agar sesi iframe tidak reset saat berpindah tab */}
        {isAdmin && (activeView === "videographer_admin" || visitedViewsRef.current.videographer_admin) ? (
          <div className={`relative h-full w-full ${activeView === "videographer_admin" ? "flex flex-col flex-1 animate-tab-switch" : "hidden"}`}>
            <VideographerAdminWorkspace
              key="videographer-admin-workspace-instance"
              isDark={isDark}
              onClose={() => setActiveView("chats")}
              onTogglePanel={() => setSidebarOpen((prev) => !prev)}
            />
          </div>
        ) : null}

        {activeView === "schedule" ? (
          <div className="relative h-full w-full flex flex-col flex-1 animate-tab-switch">
            <ScheduleWorkspace
              key={user?.id || "guest"}
              isDark={isDark}
              onClose={() => setActiveView("chats")}
              user={user}
              setShowAuthModal={setShowAuthModal}
              onTogglePanel={() => setSidebarOpen((prev) => !prev)}
            />
            {getFeatureMaintenance("schedule") && (
              <FeatureMaintenanceView
                featureName="Schedule & Kalender"
                title={getFeatureMaintenance("schedule")?.title}
                message={getFeatureMaintenance("schedule")?.message}
                estimatedEnd={getFeatureMaintenance("schedule")?.estimatedEnd}
                onBack={() => setActiveView("chats")}
                isDark={isDark}
              />
            )}
          </div>
        ) : activeView === "image" ? (
          <div className="relative h-full w-full flex flex-col flex-1 animate-tab-switch">
            {(subscription?.plan || "free") === "free" ? (
              <LockedFeatureView
                isDark={isDark}
                title="Image Generator & Translator (Eksklusif Pro)"
                description="Fitur kreasi gambar AI kualitas tinggi dan penerjemahan visual inteligensi hanya dapat diakses pada paket Usick One Pro."
                onUpgrade={() => {
                  setSelectedLockedModelName("Image Generator & Translator (Pro)");
                  setShowUpgradeModal(true);
                }}
                onBack={() => setActiveView("chats")}
              />
            ) : (
              <ImageWorkspace
                key={user?.id || "guest"}
                isDark={isDark}
                onClose={() => setActiveView("chats")}
                userId={user?.id}
                userName={chatAccountName}
                onTogglePanel={() => setSidebarOpen((prev) => !prev)}
              />
            )}
            {getFeatureMaintenance("image") && (
              <FeatureMaintenanceView
                featureName="Image Studio"
                title={getFeatureMaintenance("image")?.title}
                message={getFeatureMaintenance("image")?.message}
                estimatedEnd={getFeatureMaintenance("image")?.estimatedEnd}
                onBack={() => setActiveView("chats")}
                isDark={isDark}
              />
            )}
          </div>
        ) : isAdmin && activeView === "admin" ? (
          <div className="h-full w-full flex flex-col flex-1 animate-tab-switch">
            <AdminWorkspace
              key="admin-workspace-instance"
              isDark={isDark}
              onClose={() => setActiveView("chats")}
              onTogglePanel={() => setSidebarOpen((prev) => !prev)}
              onOpenAvatarModal={() => setShowAdminAvatarModal(true)}
            />
          </div>
        ) : activeView === "code" || activeView === "messages" || activeView === "music" || activeView === "notebook" || activeView === "emergency" || activeView === "videographer_admin" || isHalamanActive ? null : (
          <div className="relative flex flex-1 flex-col h-full w-full min-w-0 overflow-hidden animate-tab-switch">
            {/* Top App Bar (Melayang di atas scroll container agar teks chat terus lanjut melewati belakang tombol, nol blur) */}
            <header className={`absolute inset-x-0 top-0 w-full z-20 pointer-events-none flex items-center justify-between px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-2 bg-transparent ${
              isDark ? "text-zinc-300" : "text-zinc-900"
            }`}>
              <div className="flex items-center gap-2.5 pointer-events-auto">
                {/* Sidebar panel toggle button on the LEFT (tajam, solid, tanpa blur/bayangan kabur) */}
                <button
                  onClick={() => setSidebarOpen((prev) => !prev)}
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 active:scale-95 ${
                    isDark
                      ? "bg-zinc-900 hover:bg-zinc-800 border border-white/25 text-zinc-300"
                      : "bg-white hover:bg-zinc-100 border border-black/15 text-zinc-950"
                  }`}
                  title="Menu Panel"
                  aria-label="Menu Panel"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                    <path strokeLinecap="round" d="M4 9h16M4 15h10" />
                  </svg>
                </button>
              </div>

              <div className="flex items-center gap-2.5 pointer-events-auto">
                {/* Share Project Button (disembunyikan saat Obrolan Sementara aktif) */}
                {messages.length > 0 && !isTemporaryChat && (
                  <button
                    onClick={() => {
                      if (!user) {
                        setShowAuthModal(true);
                        return;
                      }
                      const activeSess = sessions.find((s) => s.id === activeSessionId);
                      const cur: ChatSession = activeSess
                        ? activeSess
                        : {
                            id: activeSessionId || "current-session",
                            title: messages[0]?.content ? messages[0].content.slice(0, 40) : "Percakapan Usick One",
                            messages: messages,
                            updatedAt: Date.now(),
                          };
                      setSharingSession(cur);
                      setShowShareModal(true);
                    }}
                    className={`flex h-11 sm:h-12 px-3.5 sm:px-4 items-center justify-center gap-1.5 rounded-full transition-colors cursor-pointer shrink-0 active:scale-95 animate-in fade-in-0 duration-200 ${
                      isDark
                        ? "bg-zinc-900 hover:bg-zinc-800 border border-white/25 text-zinc-300"
                        : "bg-white hover:bg-zinc-100 border border-black/15 text-zinc-950"
                    }`}
                    title="Bagikan Project (Share)"
                    aria-label="Bagikan Project"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                    </svg>
                    <span className="text-xs sm:text-[13px] font-medium hidden sm:inline">Share</span>
                  </button>
                )}

                {/* Only show the Plus (New Chat) button when there is chat content in normal mode */}
                {messages.length > 0 && !isTemporaryChat && (
                  <button
                    onClick={newChat}
                    className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 active:scale-95 animate-in fade-in-0 duration-200 ${
                      isDark
                        ? "bg-zinc-900 hover:bg-zinc-800 border border-white/25 text-zinc-300"
                        : "bg-white hover:bg-zinc-100 border border-black/15 text-zinc-950"
                    }`}
                    title="New Chat"
                    aria-label="New Chat"
                  >
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
                    </svg>
                  </button>
                )}

                {/* Obrolan Sementara Toggle Button (Khusus saat chat masih baru / kosong) */}
                {messages.length === 0 && (
                  <button
                    type="button"
                    onClick={toggleTemporaryChat}
                    aria-pressed={isTemporaryChat}
                    title={isTemporaryChat ? "Tutup Obrolan Sementara" : "Obrolan Sementara"}
                    aria-label={isTemporaryChat ? "Tutup Obrolan Sementara" : "Obrolan Sementara"}
                    className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 active:scale-95 ${
                      isTemporaryChat
                        ? isDark
                          ? "bg-zinc-200 text-black hover:bg-zinc-300 border border-zinc-200"
                          : "bg-black text-white hover:bg-zinc-800 border border-black"
                        : isDark
                        ? "bg-zinc-900 hover:bg-zinc-800 border border-white/25 text-zinc-300"
                        : "bg-white hover:bg-zinc-100 border border-black/15 text-zinc-950"
                    }`}
                  >
                    <HatGlasses className="w-6 h-6" strokeWidth={2} />
                  </button>
                )}
              </div>
            </header>

            {/* Bottom-only fade above prompt input (tanpa top fade/blur di bagian atas) */}
                {/* ─── SCROLLABLE CHAT CONTENT ─── */}
                <div
                  ref={scrollContainerRef}
          onScroll={handleScroll}
          style={
            messages.length > 0
              ? {
                  maskImage:
                    "linear-gradient(to bottom, black 0%, black calc(100% - 2.5rem), transparent 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to bottom, black 0%, black calc(100% - 2.5rem), transparent 100%)",
                }
              : undefined
          }
          className={`flex-1 w-full overflow-y-auto overflow-x-hidden min-h-0 px-3.5 sm:px-6 flex flex-col ${
            messages.length === 0
              ? "pt-2 sm:pt-3 pb-32 sm:pb-36"
              : "pt-[calc(max(1rem,env(safe-area-inset-top))+4.25rem)] sm:pt-[calc(max(1rem,env(safe-area-inset-top))+4.5rem)] pb-36 sm:pb-40"
          }`}
        >
          <div className={`mx-auto max-w-3xl w-full ${messages.length === 0 ? "flex-1 flex flex-col items-center justify-center my-auto" : "space-y-4 sm:space-y-6"}`}>

            {/* Error Notice */}
            {error && (
              <div className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3.5 sm:p-4 text-xs text-red-700 dark:text-red-400 shadow-sm animate-in fade-in-0 w-full mb-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <svg className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <div>
                      <p className="font-bold text-red-900 dark:text-red-300">Terjadi Kendala</p>
                      <p className="mt-0.5 text-red-700 dark:text-red-400 leading-relaxed">{error}</p>
                    </div>
                  </div>
                  <button onClick={() => setError(null)} className="text-red-500 hover:text-red-900 dark:hover:text-red-200 text-base font-bold px-1">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
            )}

            {/* ─── BANNER OBROLAN SEMENTARA (SAAT ADA PESAN - PURE TEXT) ─── */}
            {isTemporaryChat && messages.length > 0 && (
              <div className="flex justify-center pt-1 pb-1 animate-in fade-in-0 duration-200 select-none text-center">
                <p className={`text-xs leading-relaxed ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                  <strong className={`font-bold ${isDark ? "text-zinc-300" : "text-zinc-900"}`}>
                    Obrolan Sementara
                  </strong>
                  {" · "}
                  <button
                    type="button"
                    onClick={toggleTemporaryChat}
                    className={`underline underline-offset-2 font-semibold cursor-pointer ${
                      isDark ? "text-zinc-300 hover:text-zinc-200" : "text-zinc-800 hover:text-black"
                    }`}
                  >
                    Tutup
                  </button>
                </p>
              </div>
            )}

            {/* ─── HERO / EMPTY STATE (Animated Avatar without Box, Centered) ─── */}
            {messages.length === 0 && (
              <AnimatePresence mode="wait" initial={false}>
                {isTemporaryChat ? (
                  <motion.div
                    key="hero-temporary"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeInOut" }}
                    className="flex flex-col items-center justify-center text-center select-none py-2 sm:py-4 w-full max-w-md mx-auto my-auto translate-y-5 sm:translate-y-6 md:translate-y-7 px-4"
                  >
                    <div className="relative mb-3.5 sm:mb-4 flex items-center justify-center select-none pointer-events-auto">
                      <Avatar
                        size="md"
                        shape="circle"
                        blinking={false}
                        lookAround={false}
                        isDark={isDark}
                        color="theme"
                        cowboyHat={true}
                        sunglasses={true}
                        hideEyes={true}
                        className="hover:scale-105 transition-transform select-none"
                      />
                    </div>
                    <p className={`text-2xl sm:text-3xl font-bold tracking-tight ${isDark ? "text-zinc-300" : "text-zinc-900"}`}>
                      Obrolan Sementara
                    </p>
                    <p className={`mt-2 text-xs sm:text-sm leading-relaxed ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                      Obrolan tidak disimpan dan langsung hilang saat ditutup.
                    </p>
                  </motion.div>
                ) : (() => {
                  const desktopHero = getHeroGreeting(heroGreetingIndex, chatAccountName);
                  const mobileGreetingTitle = `${getTimeGreeting()}, ${chatAccountName}`;
                  const mobileGreetingSubtitle = "What would you like to build or explore today?";

                  return (
                    <motion.div
                      key="hero-standard"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2, ease: "easeInOut" }}
                      className="flex flex-col items-center justify-center text-center select-none py-2 sm:py-4 w-full max-w-2xl mx-auto my-auto translate-y-5 sm:translate-y-6 md:translate-y-7"
                    >
                      {/* Usick One Animated Avatar Icon (Pure White in Dark Mode, Obsidian in Light Mode) */}
                      <div className="relative mb-3.5 sm:mb-4 flex items-center justify-center select-none pointer-events-auto">
                        <Avatar
                          size="md"
                          shape="circle"
                          blinking={true}
                          isDark={isDark}
                          color="theme"
                          className="hover:scale-105 transition-transform select-none"
                        />
                      </div>

                      {/* ─── MOBILE ONLY (sm:hidden): Salam Waktu Standar ─── */}
                      <div className="block sm:hidden select-none w-full">
                        <h1 className={`text-2xl font-extrabold tracking-tight select-none ${isDark ? "text-zinc-300" : "text-zinc-900"}`}>
                          {mobileGreetingTitle}
                        </h1>
                        <p className={`mt-1.5 mb-2 text-sm font-medium max-w-md px-2 mx-auto select-none min-h-[2.25rem] ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                          <TypewriterText text={mobileGreetingSubtitle} speed={36} delay={800} enabled={!isInitializing} />
                        </p>
                      </div>

                      {/* ─── DESKTOP ONLY (hidden sm:block): 10 Variasi Bergulir ─── */}
                      <div className="hidden sm:block select-none w-full">
                        <h1 className={`sm:text-4xl font-extrabold tracking-tight select-none ${isDark ? "text-zinc-300" : "text-zinc-900"}`}>
                          {desktopHero.title}
                        </h1>
                        <p className={`mt-1.5 mb-2 sm:text-base font-medium max-w-md px-2 mx-auto select-none min-h-[1.75rem] ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                          <TypewriterText text={desktopHero.subtitle} speed={36} delay={800} enabled={!isInitializing} />
                        </p>
                      </div>
                    </motion.div>
                  );
                })()}
              </AnimatePresence>
            )}

            {/* ─── ACTIVE CHAT MESSAGES ─────────────────────────────────────── */}
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"} w-full animate-in fade-in-0 slide-in-from-bottom-2 duration-200`}
                >
                  {isUser ? (
                    /* User Message: Tetap pakai bubble */
                    <div className="flex flex-col items-end gap-1 max-w-[85%] sm:max-w-[75%]">
                      <div
                        className={`relative w-fit max-w-full rounded-[22px] px-4 py-2.5 sm:py-3 text-[14px] sm:text-[14.5px] ${
                          isDark
                            ? "bg-zinc-800 border border-zinc-700/80 text-zinc-300 shadow-sm font-normal"
                            : "bg-zinc-900 border border-zinc-800 text-zinc-200 shadow-sm font-normal"
                        }`}
                      >
                        {msg.image && (
                          <div className="mb-2.5 overflow-hidden rounded-xl border border-white/20 dark:border-white/10 shadow-sm max-w-xs sm:max-w-sm">
                            <img
                              src={msg.image}
                              alt="Foto terlampir"
                              className="max-h-64 sm:max-h-80 w-auto rounded-xl object-contain cursor-pointer hover:opacity-90 transition bg-black/20"
                              onClick={() => setPreviewImage(msg.image || null)}
                              title="Klik untuk melihat ukuran penuh"
                            />
                          </div>
                        )}
                        {msg.fileName && (
                          <div className="mb-2.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/10 border border-white/15 text-zinc-200 shadow-xs">
                            <svg className="w-4 h-4 shrink-0 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <span className="truncate max-w-[200px]">{msg.fileName}</span>
                          </div>
                        )}
                        {editingMessageId === msg.id ? (
                          <div className="w-full min-w-[220px] sm:min-w-[320px] py-1">
                            <textarea
                              value={editingContent}
                              onChange={(e) => setEditingContent(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                  e.preventDefault();
                                  handleSaveEdit(msg.id);
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  handleCancelEdit();
                                }
                              }}
                              rows={Math.min(8, Math.max(2, editingContent.split("\n").length))}
                              className={`w-full rounded-xl p-2.5 text-[14px] leading-relaxed resize-none border focus:outline-none focus:ring-1 transition ${
                                isDark
                                  ? "bg-[#18181c] border-zinc-700/80 text-zinc-300 placeholder-zinc-500 focus:ring-white/40"
                                  : "bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:ring-black/30"
                              }`}
                              placeholder="Edit pesan Anda..."
                              autoFocus
                            />
                            <div className="mt-2 flex items-center justify-end gap-2 text-xs">
                              <button
                                type="button"
                                onClick={handleCancelEdit}
                                className={`px-3 py-1.5 rounded-lg font-medium transition cursor-pointer ${
                                  isDark
                                    ? "text-zinc-400 hover:text-zinc-200 hover:bg-white/10"
                                    : "text-zinc-600 hover:text-black hover:bg-black/10"
                                }`}
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(msg.id)}
                                disabled={!editingContent.trim() || isStreaming}
                                className={`px-3.5 py-1.5 rounded-lg font-semibold transition cursor-pointer shadow-xs ${
                                  isDark
                                    ? "bg-white text-black hover:bg-zinc-200 disabled:opacity-40"
                                    : "bg-black text-white hover:bg-zinc-800 disabled:opacity-40"
                                }`}
                              >
                                Kirim
                              </button>
                            </div>
                          </div>
                        ) : (
                          msg.content && (
                            <p className="whitespace-pre-wrap leading-relaxed font-normal">{msg.content}</p>
                          )
                        )}
                      </div>

                      {/* Tombol Aksi di Bawah Bubble User (Gambar 1: Reload, Edit, Copy) */}
                      {msg.content && editingMessageId !== msg.id && (
                        <div className="flex items-center gap-0.5 sm:gap-1 px-1">
                          {/* 1. Reload / Kirim ulang prompt */}
                          <button
                            type="button"
                            onClick={() => handleRegenerateUser(msg.id)}
                            disabled={isStreaming}
                            title="Kirim ulang prompt"
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              isStreaming ? "opacity-35 cursor-not-allowed" : ""
                            } ${
                              isDark
                                ? "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80"
                                : "text-zinc-500 hover:text-black hover:bg-zinc-200/80"
                            }`}
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 1 1-9-9c2.52 0 4.9 1 6.7 2.7L21 8" />
                              <path strokeLinecap="round" strokeLinejoin="round" d="M21 3v5h-5" />
                            </svg>
                          </button>

                          {/* 2. Edit pesan */}
                          <button
                            type="button"
                            onClick={() => handleStartEdit(msg.id, msg.content)}
                            disabled={isStreaming}
                            title="Edit pesan"
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              isStreaming ? "opacity-35 cursor-not-allowed" : ""
                            } ${
                              isDark
                                ? "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80"
                                : "text-zinc-500 hover:text-black hover:bg-zinc-200/80"
                            }`}
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                              <path strokeLinecap="round" strokeLinejoin="round" d="m15 5 4 4" />
                            </svg>
                          </button>

                          {/* 3. Salin pesan */}
                          <button
                            type="button"
                            onClick={() => copyMessage(msg.id, msg.content)}
                            title={copiedId === msg.id ? "Tersalin!" : "Salin pesan"}
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              copiedId === msg.id
                                ? isDark
                                  ? "text-white bg-white/10"
                                  : "text-black bg-black/10"
                                : isDark
                                ? "text-zinc-400 hover:text-white hover:bg-zinc-800/80"
                                : "text-zinc-500 hover:text-black hover:bg-zinc-200/80"
                            }`}
                          >
                            {copiedId === msg.id ? (
                              <svg className="w-4 h-4 text-current" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                            ) : (
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                                <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                              </svg>
                            )}
                          </button>

                          {/* 4. Hapus pesan */}
                          <button
                            type="button"
                            onClick={() => deleteMessage(msg.id)}
                            disabled={isStreaming}
                            title="Hapus pesan ini"
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              isStreaming ? "opacity-35 cursor-not-allowed" : ""
                            } ${
                              isDark
                                ? "text-zinc-400 hover:text-red-400 hover:bg-zinc-800/80"
                                : "text-zinc-500 hover:text-red-600 hover:bg-zinc-200/80"
                            }`}
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* AI Message: Tanpa bubble, rata kiri di dalam kolom tengah */
                    <div className="w-full text-left py-1 text-[14px] sm:text-[15px] leading-relaxed">
                      {!msg.content && isStreaming && (
                          <div className="flex items-center gap-2 py-0.5">
                            <div className={`h-1.5 w-1.5 rounded-full animate-ping shrink-0 ${isDark ? "bg-white" : "bg-black"}`} />
                            <ShiningText className="text-xs sm:text-[12.5px]" text={`${msg.model || cleanModelLabel(activeModelObj.label)} is thinking...`} />
                          </div>
                        )}

                        <div className="relative">
                          <MarkdownMessage content={msg.content} isDark={isDark} />
                          {isStreaming && msg.content && msg.id === messages[messages.length - 1]?.id && (
                            <span className={`inline-block w-1.5 h-4 ml-1 align-middle animate-pulse rounded-xs ${isDark ? "bg-zinc-300" : "bg-black"}`} />
                          )}
                        </div>

                        {msg.searchError && (
                          <div className={`mt-3 flex items-start gap-2 rounded-xl border p-2.5 text-xs ${
                            isDark
                              ? "border-amber-900/50 bg-amber-950/30 text-amber-300"
                              : "border-amber-200 bg-amber-50 text-amber-900 font-medium"
                          }`}>
                            <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                            <span>Catatan pencarian: {msg.searchError}</span>
                          </div>
                        )}

                        {/* Sources Citations */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className={`mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t ${isDark ? "border-zinc-800" : "border-zinc-200/70"}`}>
                            <div className={`flex items-center gap-1.5 text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider mb-2 ${
                              isDark ? "text-zinc-200" : "text-black"
                            }`}>
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                              </svg>
                              <span>Sumber Referensi Web ({msg.sources.length})</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {msg.sources.map((src, idx) => {
                                let domain = "";
                                try {
                                    domain = new URL(src.url).hostname.replace("www.", "");
                                } catch {
                                  domain = src.url;
                                }
                                return (
                                  <a
                                    key={idx}
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`flex items-center gap-2 rounded-xl p-2 text-xs transition group shadow-2xs border ${
                                      isDark
                                        ? "bg-[#141417] hover:bg-zinc-800 border-zinc-800 text-zinc-200"
                                        : "bg-white hover:bg-zinc-100 border-zinc-200 text-black font-medium"
                                    }`}
                                  >
                                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
                                      isDark ? "bg-zinc-200 text-black" : "bg-black text-white"
                                    }`}>
                                      {idx + 1}
                                    </span>
                                    <div className="truncate">
                                      <p className={`truncate font-semibold text-[11.5px] sm:text-[12px] transition ${
                                        isDark ? "text-zinc-300 group-hover:text-zinc-200" : "text-black group-hover:text-black"
                                      }`}>
                                        {src.title || domain}
                                      </p>
                                      <p className={`text-[10px] truncate ${isDark ? "text-zinc-500" : "text-zinc-600"}`}>{domain}</p>
                                    </div>
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Tombol Aksi di Bawah Jawaban AI (Gambar 2: Salin, Baca Suara, Like, Dislike, Regenerate) */}
                        {msg.content && (!isStreaming || msg.id !== messages[messages.length - 1]?.id) && (
                          <div className="mt-2.5 flex items-center justify-start gap-0.5 sm:gap-1 pt-1">
                            {/* 1. Salin / Copy */}
                            <button
                              type="button"
                              onClick={() => copyMessage(msg.id, msg.content)}
                              title={copiedId === msg.id ? "Tersalin!" : "Salin jawaban"}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                copiedId === msg.id
                                  ? isDark
                                    ? "text-zinc-200 bg-white/10"
                                    : "text-black bg-black/10"
                                  : isDark
                                  ? "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80"
                                  : "text-zinc-500 hover:text-black hover:bg-zinc-200/80"
                              }`}
                            >
                              {copiedId === msg.id ? (
                                <svg className="w-4 h-4 text-current" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                              ) : (
                                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                                  <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                                </svg>
                              )}
                            </button>

                            {/* 2. Baca Suara / Read aloud */}
                            <button
                              type="button"
                              onClick={() => handleToggleSpeech(msg.id, msg.content)}
                              title={speakingMessageId === msg.id ? "Hentikan suara" : "Baca dengan suara"}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                speakingMessageId === msg.id
                                  ? isDark
                                    ? "text-zinc-200 bg-white/15 animate-pulse"
                                    : "text-black bg-black/10 animate-pulse"
                                  : isDark
                                  ? "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80"
                                  : "text-zinc-500 hover:text-black hover:bg-zinc-200/80"
                              }`}
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                              </svg>
                            </button>

                            {/* 3. Thumbs Up / Suka */}
                            <button
                              type="button"
                              onClick={() => handleToggleFeedback(msg.id, "like")}
                              title={messageFeedback[msg.id] === "like" ? "Batal suka" : "Jawaban bagus"}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                messageFeedback[msg.id] === "like"
                                  ? isDark
                                    ? "text-zinc-200 bg-white/15"
                                    : "text-black bg-black/10"
                                  : isDark
                                  ? "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80"
                                  : "text-zinc-500 hover:text-black hover:bg-zinc-200/80"
                              }`}
                            >
                              <svg
                                className="w-4 h-4"
                                viewBox="0 0 24 24"
                                fill={messageFeedback[msg.id] === "like" ? "currentColor" : "none"}
                                stroke="currentColor"
                                strokeWidth={1.8}
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M7 10v12" />
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"
                                />
                              </svg>
                            </button>

                            {/* 4. Thumbs Down / Tidak Suka */}
                            <button
                              type="button"
                              onClick={() => handleToggleFeedback(msg.id, "dislike")}
                              title={messageFeedback[msg.id] === "dislike" ? "Batal tidak suka" : "Jawaban kurang bagus"}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                messageFeedback[msg.id] === "dislike"
                                  ? isDark
                                    ? "text-zinc-200 bg-white/15"
                                    : "text-black bg-black/10"
                                  : isDark
                                  ? "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80"
                                  : "text-zinc-500 hover:text-black hover:bg-zinc-200/80"
                              }`}
                            >
                              <svg
                                className="w-4 h-4"
                                viewBox="0 0 24 24"
                                fill={messageFeedback[msg.id] === "dislike" ? "currentColor" : "none"}
                                stroke="currentColor"
                                strokeWidth={1.8}
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M17 14V2" />
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"
                                />
                              </svg>
                            </button>

                            {/* 5. Buat Ulang Respons / Regenerate */}
                            <button
                              type="button"
                              onClick={() => handleRegenerateAssistant(msg.id)}
                              disabled={isStreaming}
                              title="Buat ulang respons"
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isStreaming ? "opacity-35 cursor-not-allowed" : ""
                              } ${
                                isDark
                                  ? "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80"
                                  : "text-zinc-500 hover:text-black hover:bg-zinc-200/70"
                              }`}
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 1 1-9-9c2.52 0 4.9 1 6.7 2.7L21 8" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M21 3v5h-5" />
                              </svg>
                            </button>

                            {/* 6. Bagikan ke Pesan / Share to Messages */}
                            <button
                              type="button"
                              onClick={() => setShareAIContent(msg.content)}
                              disabled={isStreaming}
                              title="Bagikan ke Pesan"
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isStreaming ? "opacity-35 cursor-not-allowed" : ""
                              } ${
                                isDark
                                  ? "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/80"
                                  : "text-zinc-500 hover:text-black hover:bg-zinc-200/70"
                              }`}
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                                <circle cx="18" cy="5" r="3" />
                                <circle cx="6" cy="12" r="3" />
                                <circle cx="18" cy="19" r="3" />
                                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                              </svg>
                            </button>

                            {/* 7. Hapus jawaban / Delete assistant response */}
                            <button
                              type="button"
                              onClick={() => deleteMessage(msg.id)}
                              disabled={isStreaming}
                              title="Hapus jawaban ini"
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isStreaming ? "opacity-35 cursor-not-allowed" : ""
                              } ${
                                isDark
                                  ? "text-zinc-400 hover:text-red-400 hover:bg-zinc-800/80"
                                  : "text-zinc-500 hover:text-red-600 hover:bg-zinc-200/70"
                              }`}
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </div>
                        )}
                    </div>
                  )}
                </div>
              );
            })}

            <div ref={bottomRef} className="h-4" />
          </div>
        </div>

        {/* ─── FLOATING ELEVATED INPUT BAR (Melayang di atas bagian bawah chat) ─── */}
        <div className="absolute inset-x-0 bottom-0 z-20 pointer-events-none px-2.5 sm:px-6 pb-[max(1.75rem,calc(env(safe-area-inset-bottom)+1rem))] bg-transparent flex flex-col items-center">
          {/* Floating pop-up saat user scroll ke atas sementara AI masih generate */}
          {isStreaming && isUserScrolledUp && (
            <div className="pointer-events-auto mb-2 px-4 animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
              <button
                type="button"
                onClick={() => {
                  setIsUserScrolledUp(false);
                  const el = scrollContainerRef.current;
                  if (el) {
                    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
                  } else {
                    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
                  }
                }}
                className={`group flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold shadow-xl backdrop-blur-md border transition-all hover:scale-105 active:scale-95 cursor-pointer ${
                  isDark
                    ? "bg-[#18181c]/95 border-zinc-700 text-white shadow-black/80"
                    : "bg-white/95 border-zinc-200 text-black shadow-zinc-900/15"
                }`}
              >
                <div className={`h-2 w-2 rounded-full animate-ping ${isDark ? "bg-white" : "bg-black"}`} />
                <span>Sedang merumuskan jawaban...</span>
                <svg className="w-3.5 h-3.5 transition-transform group-hover:translate-y-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                </svg>
              </button>
            </div>
          )}

          <div className="mx-auto max-w-3xl w-full pointer-events-auto">
            {renderChatInputCard()}
          </div>
        </div>

        {getFeatureMaintenance("chat") && (
          <FeatureMaintenanceView
            featureName="Chat AI"
            title={getFeatureMaintenance("chat")?.title}
            message={getFeatureMaintenance("chat")?.message}
            estimatedEnd={getFeatureMaintenance("chat")?.estimatedEnd}
            isDark={isDark}
          />
        )}
          </div>
    )}
  </main>

      {/* ─── SETTINGS FULL PAGE ───────────────────────────────────────────── */}
      {settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Halaman Pengaturan"
          data-no-sidebar-swipe="true"
          className={`fixed inset-0 z-50 flex flex-col animate-in fade-in-0 duration-200 select-none md:select-auto ${
            isDark ? "bg-[#121215] text-zinc-100" : "bg-[#fafafc] text-zinc-900"
          }`}
        >
          {/* Top Navigation Bar */}
          <header className={`flex items-center justify-between px-4 sm:px-6 md:px-8 py-3.5 border-b shrink-0 ${
            isDark ? "border-zinc-800/80 bg-[#121215]" : "border-zinc-200/80 bg-[#fafafc]"
          }`}>
            <div className="flex items-center gap-3">
              {/* Custom Bespoke Gear Icon (tanpa kotakan di belakang) */}
              <svg
                className={`w-6 h-6 shrink-0 ${isDark ? "text-zinc-100" : "text-zinc-900"}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 15a3 3 0 100-6 3 3 0 000 6z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
              </svg>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">Pengaturan</h1>
                <p className={`text-xs truncate ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                  Kelola akun, preferensi tampilan, dan kuota pemakaian
                </p>
              </div>
            </div>

            {/* Tombol X Lingkaran di Pojok Kanan */}
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer border shrink-0 ${
                isDark
                  ? "bg-zinc-900/80 border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800"
                  : "bg-zinc-100 border-zinc-200 text-zinc-500 hover:text-black hover:bg-zinc-200"
              }`}
              title="Tutup (Esc)"
              aria-label="Tutup Pengaturan"
            >
              <svg className="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </header>

          {/* Full Settings Body: Accordion Sidebar + Content */}
          <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden">
            {/* Left Column: Settings Sidebar */}
            <aside className={`w-full md:w-64 lg:w-72 border-b md:border-b-0 md:border-r p-4 sm:p-5 overflow-y-auto shrink-0 ${
              isDark ? "border-zinc-800/80 bg-zinc-900/20" : "border-zinc-200/80 bg-zinc-50/50"
            }`}>
              <SettingsSidebarAccordion
                activeValue={settingsTab}
                onSelectSection={(val) => setSettingsTab(val as any)}
                className="w-full"
              />
            </aside>

            {/* Right Column: Setting Detail Content Area */}
            <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8">
              <div className="max-w-2xl mx-auto space-y-6">
                {/* ─── TAB: ACCOUNT ─── */}
                {settingsTab === "account" && (
                  <div className="space-y-6 animate-in fade-in-0 duration-150">
                    <div>
                      <h2 className="text-lg font-bold tracking-tight">Akun Pengguna</h2>
                      <p className={`text-xs mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                        Informasi profil dan identitas login Anda
                      </p>
                    </div>

                    {/* Profile Card */}
                    <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isDark ? "bg-zinc-900/60 border-zinc-800" : "bg-zinc-50 border-zinc-200"
                    }`}>
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-base shrink-0 border ${
                          isDark ? "bg-white text-black border-zinc-200" : "bg-black text-white border-zinc-800"
                        }`}>
                          {user ? (userDisplayName.charAt(0).toUpperCase() || "U") : "?"}
                        </div>
                        <div className="min-w-0">
                          <h3 className={`text-sm font-bold truncate ${isDark ? "text-white" : "text-black"}`}>
                            {user ? userDisplayName : "Tamu (Belum Masuk)"}
                          </h3>
                          <p className={`text-xs truncate ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                            {user ? user.email : "Masuk untuk menyinkronkan data Anda"}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                              user
                                ? (isDark ? "bg-zinc-800 text-zinc-200 border-zinc-700" : "bg-zinc-200 text-zinc-800 border-zinc-300")
                                : (isDark ? "bg-zinc-900 text-zinc-400 border-zinc-800" : "bg-zinc-100 text-zinc-500 border-zinc-200")
                            }`}>
                              {user ? "Sesi Terhubung" : "Mode Tamu"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {user ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSettingsOpen(false);
                              handleSignOut();
                            }}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                              isDark
                                ? "border-zinc-700 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white"
                                : "border-zinc-300 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 hover:text-black"
                            }`}
                          >
                            Keluar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setSettingsOpen(false);
                              setShowAuthModal(true);
                            }}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer shadow-xs ${
                              isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
                            }`}
                          >
                            Masuk / Daftar
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Account Details Box */}
                    {user && (
                      <div className={`p-4 rounded-2xl border space-y-3 ${
                        isDark ? "bg-zinc-900/30 border-zinc-800" : "bg-zinc-50/50 border-zinc-200"
                      }`}>
                        <div className="flex items-center justify-between text-xs">
                          <span className={isDark ? "text-zinc-400" : "text-zinc-500"}>Email Terdaftar</span>
                          <span className={`font-medium ${isDark ? "text-zinc-200" : "text-zinc-800"}`}>{user.email}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-2 border-t border-zinc-200/50 dark:border-zinc-800/50">
                          <span className={isDark ? "text-zinc-400" : "text-zinc-500"}>ID Akun</span>
                          <span className="font-mono text-[11px] text-zinc-500 truncate max-w-[200px]">{user.id}</span>
                        </div>
                      </div>
                    )}

                    {/* Perangkat Masuk Quick Card */}
                    {user && (
                      <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                        isDark ? "bg-zinc-900/40 border-zinc-800" : "bg-zinc-50 border-zinc-200"
                      }`}>
                        <div className="min-w-0">
                          <span className={`text-xs font-bold block ${isDark ? "text-zinc-200" : "text-zinc-800"}`}>
                            Perangkat Masuk {deviceSessions.length > 0 ? `(${deviceSessions.length} perangkat)` : ""}
                          </span>
                          <span className={`text-[11px] mt-0.5 block ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                            Kelola perangkat mobile dan desktop yang sedang aktif
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSettingsTab("devices")}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer shrink-0 ${
                            isDark
                              ? "border-zinc-700 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white"
                              : "border-zinc-300 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 hover:text-black"
                          }`}
                        >
                          Lihat Perangkat
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* ─── TAB: DEVICES ─── */}
                {settingsTab === "devices" && (
                  <div className="space-y-6 animate-in fade-in-0 duration-150">
                    {renderDeviceSessionsList(true)}
                  </div>
                )}

                {/* ─── TAB: APPEARANCE ─── */}
                {settingsTab === "appearance" && (
                  <div className="space-y-6 animate-in fade-in-0 duration-150">
                    <div>
                      <h2 className="text-lg font-bold tracking-tight">Tema Tampilan</h2>
                      <p className={`text-xs mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                        Sesuaikan preferensi tampilan antarmuka visual
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Dark Mode Card */}
                      <button
                        type="button"
                        onClick={() => setTheme("dark")}
                        className={`flex flex-col items-start rounded-2xl p-4 border transition cursor-pointer text-left ${
                          theme === "dark"
                            ? (isDark
                                ? "border-white bg-zinc-800/90 shadow-md ring-1 ring-white/30 text-white"
                                : "border-black bg-zinc-900 text-white shadow-md")
                            : (isDark
                                ? "border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800/40 text-zinc-400 hover:text-zinc-200"
                                : "border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-black")
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-3.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-black border border-zinc-700 text-white shadow-xs">
                            <svg className="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                            </svg>
                          </div>
                          {theme === "dark" && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-black shadow-xs">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            </span>
                          )}
                        </div>
                        <span className="text-sm font-bold block">Dark Mode</span>
                        <span className={`text-xs mt-1 ${isDark ? "text-zinc-400" : "text-zinc-600 font-medium"}`}>
                          Obsidian & gelap (Default)
                        </span>
                      </button>

                      {/* Light Mode Card */}
                      <button
                        type="button"
                        onClick={() => setTheme("light")}
                        className={`flex flex-col items-start rounded-2xl p-4 border transition cursor-pointer text-left ${
                          theme === "light"
                            ? (isDark
                                ? "border-white bg-zinc-800/90 shadow-md ring-1 ring-white/30 text-white"
                                : "border-black bg-white text-black shadow-md ring-1 ring-black/15")
                            : (isDark
                                ? "border-zinc-800 bg-zinc-900/50 hover:bg-zinc-800/40 text-zinc-400 hover:text-zinc-200"
                                : "border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-black")
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-3.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-100 border border-zinc-200 text-black shadow-xs">
                            <svg className="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                            </svg>
                          </div>
                          {theme === "light" && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black text-white shadow-xs">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            </span>
                          )}
                        </div>
                        <span className="text-sm font-bold block">Light Mode</span>
                        <span className={`text-xs mt-1 ${isDark ? "text-zinc-400" : "text-zinc-600 font-medium"}`}>
                          Monochrome & terang
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* ─── TAB: CUSTOMIZE TAB ─── */}
                {settingsTab === "customize-tab" && (
                  <CustomizeTabSettings
                    key={user?.id || "guest"}
                    isDark={isDark}
                    isAuthenticated={Boolean(user)}
                    isLoadingCloud={navPrefsLoadingCloud}
                    savedPreferences={navPrefs}
                    onSavePreferences={handleSaveNavPreferences}
                    onResetPreferences={handleResetNavPreferences}
                    onRequireAuth={() => {
                      setSettingsOpen(false);
                      setShowAuthModal(true);
                    }}
                  />
                )}

                {/* ─── TAB: BILLING & USAGE ─── */}
                {settingsTab === "billing" && (
                  <div className="space-y-5 animate-in fade-in-0 duration-150">
                    <div>
                      <h2 className="text-lg font-bold tracking-tight">Langganan & Kuota</h2>
                      <p className={`text-xs mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                        Pantau kuota dan riwayat pemakaian kredit
                      </p>
                    </div>

                    {/* Plan status card */}
                    <div className={`p-4 sm:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isDark ? "bg-zinc-900/60 border-zinc-800" : "bg-zinc-50 border-zinc-200"
                    }`}>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-bold uppercase tracking-wider ${isDark ? "text-white" : "text-black"}`}>
                            {(subscription?.plan || "free") === "pro" ? "Usick One Pro" : "Usick One Free"}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            (subscription?.plan || "free") === "pro"
                              ? (isDark ? "bg-white text-black" : "bg-black text-white")
                              : (isDark ? "bg-zinc-800 text-zinc-300 border border-zinc-700" : "bg-zinc-200 text-zinc-800 border border-zinc-300")
                          }`}>
                            {(subscription?.plan || "free").toUpperCase()}
                          </span>
                        </div>
                        <div className={`text-xs mt-1.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                          {subscription?.resetsInHours ? `Reset harian dalam ~${subscription.resetsInHours} jam` : "Reset harian setiap 24 jam"} • Tanpa akumulasi sisa
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          setShowPricingModal(true);
                        }}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
                          (subscription?.plan || "free") === "pro"
                            ? (isDark ? "bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700" : "bg-zinc-200 hover:bg-zinc-300 text-black")
                            : (isDark ? "bg-white hover:bg-zinc-200 text-black font-bold shadow-sm" : "bg-black hover:bg-zinc-800 text-white font-bold shadow-sm")
                        }`}
                      >
                        {(subscription?.plan || "free") === "pro" ? "Kelola Paket" : "Upgrade to Pro"}
                      </button>
                    </div>

                    {/* AI Credits Meter */}
                    <div className={`p-4 rounded-2xl border space-y-2.5 ${
                      isDark ? "bg-zinc-900/40 border-zinc-800" : "bg-zinc-50/70 border-zinc-200"
                    }`}>
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className={`font-semibold ${isDark ? "text-zinc-200" : "text-zinc-800"}`}>
                          AI Credits
                        </span>
                        <span className="font-mono text-xs">
                          {formatCreditNumber(subscription?.aiCredits ?? 10000)} / {formatCreditNumber(subscription?.aiCreditLimit ?? 10000)}
                        </span>
                      </div>
                      {/* Progress Bar */}
                      <div className={`w-full h-2 rounded-full overflow-hidden ${
                        isDark ? "bg-zinc-800" : "bg-zinc-200"
                      }`}>
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isDark ? "bg-white" : "bg-black"
                          }`}
                          style={{
                            width: `${Math.max(0, Math.min(100, Math.round(((subscription?.aiCredits ?? 10000) / (subscription?.aiCreditLimit ?? 10000)) * 100)))}%`
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span>Digunakan untuk chat AI, model analisis, dan percakapan</span>
                        <span className="font-medium">
                          {Math.max(0, Math.min(100, Math.round(((subscription?.aiCredits ?? 10000) / (subscription?.aiCreditLimit ?? 10000)) * 100)))}%
                        </span>
                      </div>
                    </div>

                    {/* Code Credits Meter */}
                    <div className={`p-4 rounded-2xl border space-y-2.5 ${
                      isDark ? "bg-zinc-900/40 border-zinc-800" : "bg-zinc-50/70 border-zinc-200"
                    }`}>
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className={`font-semibold ${isDark ? "text-zinc-200" : "text-zinc-800"}`}>
                          Code Credits
                        </span>
                        <span className="font-mono text-xs">
                          {formatCreditNumber(subscription?.codeCredits ?? 50)} / {formatCreditNumber(subscription?.codeCreditLimit ?? 50)}
                        </span>
                      </div>
                      {/* Progress Bar */}
                      <div className={`w-full h-2 rounded-full overflow-hidden ${
                        isDark ? "bg-zinc-800" : "bg-zinc-200"
                      }`}>
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isDark ? "bg-zinc-300" : "bg-zinc-700"
                          }`}
                          style={{
                            width: `${Math.max(0, Math.min(100, Math.round(((subscription?.codeCredits ?? 50) / (subscription?.codeCreditLimit ?? 50)) * 100)))}%`
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-zinc-500">
                        <span>Digunakan khusus untuk PRD, requirement, dan task generator</span>
                        <span className="font-medium">
                          {Math.max(0, Math.min(100, Math.round(((subscription?.codeCredits ?? 50) / (subscription?.codeCreditLimit ?? 50)) * 100)))}%
                        </span>
                      </div>
                    </div>

                    {/* Schedule Limit */}
                    <div className={`p-3.5 rounded-2xl border flex items-center justify-between text-xs ${
                      isDark ? "bg-zinc-900/30 border-zinc-800" : "bg-zinc-50/50 border-zinc-200"
                    }`}>
                      <span className={`font-medium ${isDark ? "text-zinc-300" : "text-zinc-700"}`}>
                        Schedules Aktif
                      </span>
                      <span className="font-semibold">
                        {subscription?.activeSchedulesCount ?? 0} / {subscription?.scheduleLimit ?? 3}
                      </span>
                    </div>

                    {/* Link to Usage History Modal */}
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          setShowUsageHistoryModal(true);
                        }}
                        className={`text-xs font-semibold underline underline-offset-4 transition cursor-pointer ${
                          isDark ? "text-zinc-400 hover:text-white" : "text-zinc-600 hover:text-black"
                        }`}
                      >
                        Lihat Riwayat Pemakaian Kredit →
                      </button>
                    </div>
                  </div>
                )}

                {/* ─── TAB: PRICING ─── */}
                {settingsTab === "pricing" && (
                  <div className="space-y-6 animate-in fade-in-0 duration-150">
                    <div>
                      <h2 className="text-lg font-bold tracking-tight">Paket & Harga (Pricing)</h2>
                      <p className={`text-xs mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                        Pilih paket langganan untuk menikmati seluruh benefit ekosistem produktivitas, kreativitas & hiburan One Mind
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Free Plan Card */}
                      <div className={`p-5 rounded-2xl border flex flex-col justify-between ${
                        isDark ? "bg-zinc-900/50 border-zinc-800 text-zinc-200" : "bg-zinc-50 border-zinc-200 text-zinc-900"
                      }`}>
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                              Free
                            </span>
                            {(subscription?.plan || "free") === "free" && (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                isDark ? "bg-zinc-800 text-zinc-300 border-zinc-700" : "bg-zinc-200 text-zinc-700 border-zinc-300"
                              }`}>
                                Paket Saat Ini
                              </span>
                            )}
                          </div>
                          <div className="text-2xl font-bold tracking-tight mb-1">
                            Rp 0 <span className="text-xs font-normal text-zinc-500">/ selamanya</span>
                          </div>
                          <p className={`text-xs mb-4 ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                            Cocok untuk eksplorasi AI harian, asisten suara, catatan pintar, dan penjadwalan dasar.
                          </p>

                          <ul className="space-y-2 text-xs">
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>Usick One AI Flagship & Voice Assistant</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>10.000 AI Credits (Reset Harian)</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>50 Code Credits Studio PRD (Reset Harian)</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>Upaya Penalaran: Faster & Balanced</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>Smart Schedule (Maksimal 3 Jadwal Aktif)</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>Catatan Pintar (AI Notebook)</span>
                            </li>
                            <li className="flex items-center gap-2 text-zinc-400 dark:text-zinc-500 line-through">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              <span>Upaya Penalaran: Mode Max (Mendalam)</span>
                            </li>
                            <li className="flex items-center gap-2 text-zinc-400 dark:text-zinc-500 line-through">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              <span>Model Eksternal (Gemini, Claude, GPT, DeepSeek, Qwen)</span>
                            </li>
                            <li className="flex items-center gap-2 text-zinc-400 dark:text-zinc-500 line-through">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              <span>Tab Image: Studio Generator & Terjemahan Gambar</span>
                            </li>
                            <li className="flex items-center gap-2 text-zinc-400 dark:text-zinc-500 line-through">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              <span>Tab Messages: Chat Pribadi Realtime Antar Teman</span>
                            </li>
                            <li className="flex items-center gap-2 text-zinc-400 dark:text-zinc-500 line-through">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                              <span>Tab Music: Streaming Musik Penuh, Lirik & Music Connect</span>
                            </li>
                          </ul>
                        </div>

                        <div className="pt-5 mt-4 border-t border-zinc-200/60 dark:border-zinc-800/60">
                          {(subscription?.plan || "free") === "free" ? (
                            <button
                              type="button"
                              disabled
                              className="w-full py-2 rounded-xl text-xs font-semibold bg-zinc-200/50 dark:bg-zinc-800/50 text-zinc-400 cursor-default text-center"
                            >
                              Paket Saat Ini
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                if (!confirm("Apakah Anda yakin ingin beralih kembali ke Paket Free?")) return;
                                try {
                                  const res = await fetch("/api/subscription", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ action: "downgrade", userId: user?.id || "guest" }),
                                  });
                                  const data = await res.json();
                                  if (data.subscription) {
                                    handleSubscriptionUpdated(data.subscription);
                                  }
                                } catch {}
                              }}
                              className={`w-full py-2 rounded-xl text-xs font-bold transition text-center cursor-pointer border ${
                                isDark
                                  ? "bg-zinc-800 hover:bg-zinc-750 text-white border-zinc-700 hover:border-zinc-500"
                                  : "bg-zinc-100 hover:bg-zinc-200 text-black border-zinc-300"
                              }`}
                            >
                              Pilih Paket Free
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Pro Plan Card */}
                      <div className={`p-5 rounded-2xl border flex flex-col justify-between relative ${
                        isDark
                          ? "bg-zinc-900 border-zinc-700 text-white shadow-lg shadow-black/40 ring-1 ring-white/10"
                          : "bg-white border-black text-black shadow-lg shadow-zinc-900/10 ring-1 ring-black/10"
                      }`}>
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold uppercase tracking-wider">
                              Usick One Pro
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isDark ? "bg-white text-black" : "bg-black text-white"
                            }`}>
                              {(subscription?.plan || "free") === "pro" ? "Aktif" : "Rekomendasi"}
                            </span>
                          </div>
                          <div className="text-2xl font-bold tracking-tight mb-1">
                            Rp 49.000 <span className="text-xs font-normal text-zinc-500">/ bulan</span>
                          </div>
                          <p className={`text-xs mb-4 ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                            Akses penuh seluruh ekosistem: 10+ Model AI Dunia, Code Studio PRD, Image Studio, Messages Realtime, serta Music One & Connect.
                          </p>

                          <ul className="space-y-2 text-xs">
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span><strong>Semua Fitur di Paket Free</strong> (Voice, Catatan, dll.)</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span><strong>100.000 AI Credits</strong> (Reset Harian)</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span><strong>200 Code Credits</strong> Studio PRD & Estafet (Reset Harian)</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>Upaya Penalaran: <strong>Akses Penuh Mode Max</strong></span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span><strong>Semua Model AI Eksternal</strong> (Gemini, Claude, GPT, DeepSeek, Qwen)</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span><strong>Tab Image:</strong> Studio Generator & Terjemahan Gambar AI</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span><strong>Tab Messages:</strong> Chat Pribadi Realtime Antar Teman</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span><strong>Tab Music:</strong> Streaming Musik Penuh, Lirik Sinkron & Music Connect</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>Smart Schedule (Maksimal <strong>50 Jadwal Aktif</strong>)</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                              <span>Prioritas kecepatan respons & akses fitur baru</span>
                            </li>
                          </ul>
                        </div>

                        <div className="pt-5 mt-4 border-t border-zinc-200/60 dark:border-zinc-800/60">
                          {(subscription?.plan || "free") === "pro" ? (
                            <button
                              type="button"
                              disabled
                              className="w-full py-2 rounded-xl text-xs font-semibold bg-zinc-200/50 dark:bg-zinc-800/50 text-zinc-400 cursor-default text-center"
                            >
                              Paket Anda Saat Ini
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSettingsOpen(false);
                                setShowPricingModal(true);
                              }}
                              className={`w-full py-2 rounded-xl text-xs font-bold transition cursor-pointer text-center shadow-xs ${
                                isDark
                                  ? "bg-white text-black hover:bg-zinc-200"
                                  : "bg-black text-white hover:bg-zinc-800"
                              }`}
                            >
                              Upgrade ke Pro
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ─── TAB: SECURITY ─── */}
                {settingsTab === "security" && (
                  <div className="space-y-5 animate-in fade-in-0 duration-150">
                    <div>
                      <h2 className="text-lg font-bold tracking-tight">Keamanan & Sesi</h2>
                      <p className={`text-xs mt-0.5 ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                        Kelola status sesi login Anda dan tindakan akun penting
                      </p>
                    </div>

                    {user ? (
                      <>
                        {/* Daftar Perangkat Terhubung */}
                        {renderDeviceSessionsList(true)}

                        {/* Sesi Akun: Keluar (Logout) */}
                        <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                          isDark ? "bg-zinc-900/40 border-zinc-800" : "bg-zinc-50 border-zinc-200"
                        }`}>
                          <div className="min-w-0">
                            <span className={`text-xs font-semibold block ${isDark ? "text-zinc-200" : "text-zinc-800"}`}>
                              Keluar dari Akun
                            </span>
                            <span className={`text-[11px] mt-0.5 block ${isDark ? "text-zinc-500" : "text-zinc-500"}`}>
                              Akhiri sesi login Anda saat ini
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSettingsOpen(false);
                              handleSignOut();
                            }}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer shrink-0 flex items-center gap-1.5 ${
                              isDark
                                ? "border-zinc-700 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white"
                                : "border-zinc-300 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 hover:text-black"
                            }`}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                            </svg>
                            <span>Keluar</span>
                          </button>
                        </div>

                        {/* Hapus Akun & Logout */}
                        <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                          isDark ? "bg-zinc-900/40 border-zinc-800" : "bg-zinc-50 border-zinc-200"
                        }`}>
                          <div className="min-w-0">
                            <span className={`text-xs font-bold block ${isDark ? "text-zinc-300" : "text-zinc-800"}`}>
                              Hapus Akun & Logout
                            </span>
                            <span className={`text-[11px] mt-0.5 block ${isDark ? "text-zinc-500" : "text-zinc-500"}`}>
                              Hapus permanen semua data chat, jadwal, kredit & langsung keluar
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowDeleteModal(true)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer shrink-0 ${
                              isDark
                                ? "border-zinc-700/80 bg-zinc-900/60 hover:bg-zinc-800 text-zinc-300 hover:text-white"
                                : "border-zinc-300 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 hover:text-black"
                            }`}
                          >
                            Hapus Akun
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className={`p-5 rounded-2xl border text-center space-y-3 ${
                        isDark ? "bg-zinc-900/30 border-zinc-800" : "bg-zinc-50/50 border-zinc-200"
                      }`}>
                        <p className={`text-xs ${isDark ? "text-zinc-400" : "text-zinc-500"}`}>
                          Anda sedang menggunakan aplikasi sebagai tamu. Silakan masuk untuk mengelola keamanan akun Anda.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsOpen(false);
                            setShowAuthModal(true);
                          }}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                            isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
                          }`}
                        >
                          Masuk ke Akun
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* ─── TAB: SHARED LINKS ─── */}
                {settingsTab === "shared-links" && (
                  <SharedLinksManager
                    isDark={isDark}
                    onNavigateToChat={() => {
                      setSettingsOpen(false);
                      setActiveView("chats");
                    }}
                  />
                )}
              </div>
            </main>
          </div>
        </div>
      )}

      {/* ─── MODAL KONFIRMASI HAPUS AKUN & LOGOUT ───────────────────────── */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in-0 duration-200">
          <div
            className={`w-full max-w-md rounded-3xl p-6 border shadow-2xl relative ${
              isDark ? "bg-zinc-950 border-zinc-800 text-white" : "bg-white border-zinc-200 text-black"
            }`}
          >
            <div className="flex items-start gap-3.5 mb-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-500/10 text-red-500 border border-red-500/20">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold">Hapus Akun Permanen?</h3>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? "text-zinc-400" : "text-zinc-600"}`}>
                  Tindakan ini tidak dapat dibatalkan. Seluruh riwayat percakapan, jadwal aktif, sisa kredit, dan akun Anda akan dihapus secara total dari sistem dan Anda akan langsung keluar (logout).
                </p>
              </div>
            </div>

            <div className={`p-3 rounded-2xl border text-xs mb-5 ${
              isDark ? "bg-red-500/5 border-red-500/20 text-red-400" : "bg-red-50 border-red-200 text-red-700"
            }`}>
              ⚠️ Seluruh data lokal dan cloud akan dibersihkan secara permanen.
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={() => setShowDeleteModal(false)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition border cursor-pointer ${
                  isDark
                    ? "border-zinc-800 hover:bg-zinc-900 text-zinc-300"
                    : "border-zinc-200 hover:bg-zinc-100 text-zinc-700"
                } disabled:opacity-50`}
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeletingAccount}
                onClick={handleDeleteAccount}
                className="px-4 py-2 rounded-xl text-xs font-semibold transition bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
              >
                {isDeletingAccount ? (
                  <>
                    <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                    <span>Menghapus...</span>
                  </>
                ) : (
                  <span>Ya, Hapus Akun & Logout</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MANDATORY AUTH MODAL (Login & Register via Supabase) ────────── */}
      <AuthModal
        isOpen={showAuthModal}
        isDark={isDark}
        initialMode={authModalMode}
        onSuccess={() => setShowAuthModal(false)}
        onClose={() => setShowAuthModal(false)}
      />

      {/* ─── MANDATORY SETUP MODAL FOR NEW ACCOUNTS (USERNAME & PASSWORD) ─── */}
      {needsProfileSetup && clerkUser ? (
        <CompleteProfileModal
          isDark={isDark}
          userId={clerkUser.id}
          email={clerkUser.primaryEmailAddress?.emailAddress || ""}
          onSuccess={(newUsername) => {
            setUser((prev) => prev ? {
              ...prev,
              user_metadata: {
                ...prev.user_metadata,
                username: newUsername,
                full_name: newUsername,
              }
            } : null);
            window.location.reload();
          }}
        />
      ) : null}

      {/* ─── PRICING & SUBSCRIPTION MODALS ──────────────────────────────── */}
      {showPricingModal || openedModalsRef.current.pricing ? (
        <PricingModal
          isOpen={showPricingModal}
          onClose={() => setShowPricingModal(false)}
          subscription={subscription}
          onSubscriptionUpdated={(updated) => handleSubscriptionUpdated(updated)}
          isDark={isDark}
          userId={user?.id || "guest"}
          onOpenUsageHistory={() => {
            setShowPricingModal(false);
            setShowUsageHistoryModal(true);
          }}
        />
      ) : null}

      {showUpgradeModal || openedModalsRef.current.upgrade ? (
        <UpgradePromptModal
          isOpen={showUpgradeModal}
          onClose={() => setShowUpgradeModal(false)}
          targetModelName={selectedLockedModelName}
          userId={user?.id || "guest"}
          isDark={isDark}
          onUpgradeSuccess={(updated) => {
            handleSubscriptionUpdated(updated);
            if (selectedLockedModelName) {
              const match = models.find((m) => cleanModelLabel(m.label) === selectedLockedModelName);
              if (match) setModel(match.id);
            }
          }}
          onOpenPricingPlans={() => {
            setShowUpgradeModal(false);
            setShowPricingModal(true);
          }}
        />
      ) : null}

      {showUsageHistoryModal || openedModalsRef.current.usageHistory ? (
        <UsageHistoryModal
          isOpen={showUsageHistoryModal}
          onClose={() => setShowUsageHistoryModal(false)}
          userId={user?.id || "guest"}
          isDark={isDark}
        />
      ) : null}

      {/* ─── CHAT SEARCH MODAL (ChatGPT-Style Search Chats) ───────────────── */}
      {showSearchModal || openedModalsRef.current.search ? (
        <ChatSearchModal
          isOpen={showSearchModal}
          onClose={() => setShowSearchModal(false)}
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={switchSession}
          isDark={isDark}
        />
      ) : null}

      {/* ─── REALTIME VOICE ASSISTANT MODAL (Gemini Voice Powered Orb) ───── */}
      {showVoiceModal || openedModalsRef.current.voice ? (
        <VoiceAssistantModal
          isOpen={showVoiceModal}
          onClose={() => setShowVoiceModal(false)}
          isDark={isDark}
        />
      ) : null}

      {/* ─── SHARE AI RESPONSE TO MESSAGE MODAL ─────────────────────────── */}
      {shareAIContent || openedModalsRef.current.shareAI ? (
        <ShareAIResponseModal
          isOpen={!!shareAIContent}
          onClose={() => setShareAIContent(null)}
          content={shareAIContent || ""}
          isDark={isDark}
          userId={user?.id}
          onOpenMessages={() => {
            setActiveView("messages");
            setShareAIContent(null);
          }}
          onRequireAuth={() => setShowAuthModal(true)}
        />
      ) : null}

      {/* ─── SHARE PROJECT MODAL ─────────────────────────────────────────── */}
      {showShareModal || openedModalsRef.current.shareProject ? (
        <ShareProjectModal
          isOpen={showShareModal}
          onClose={() => {
            setShowShareModal(false);
            setSharingSession(null);
          }}
          isDark={isDark}
          session={sharingSession}
          onOpenSharedLinks={() => {
            setSettingsTab("shared-links");
            setSettingsOpen(true);
          }}
        />
      ) : null}


      {/* ─── FULLSCREEN IMAGE PREVIEW LIGHTBOX ───────────────────────────── */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in-0 duration-200 cursor-pointer"
          onClick={() => setPreviewImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="absolute -top-11 right-0 p-2 text-white/80 hover:text-white transition cursor-pointer"
              title="Tutup"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <img
              src={previewImage}
              alt="Pratinjau Foto"
              className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl cursor-default"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}

        </div>
        </>
      )}

      {/* ─── MODAL KUSTOMISASI FOTO PROFIL ADMIN (KHUSUS ADMIN) ─── */}
      {isAdmin && showAdminAvatarModal && (
        <AdminAvatarModal
          isOpen={showAdminAvatarModal}
          onClose={() => setShowAdminAvatarModal(false)}
          isDark={isDark}
          currentConfig={adminAvatarConfig}
          onSave={handleSaveAdminAvatar}
          clerkImageUrl={clerkUser?.imageUrl}
          userInitial={userInitial}
          userEmail={user?.email || clerkUser?.primaryEmailAddress?.emailAddress}
        />
      )}

      {/* ─── ONE MIND: INTRO LOADING ANIMATION (Awakening Screen) ──────── */}
      {isInitializing && (
        <IntroLoader
          state={introState === "exiting" ? "exiting" : "visible"}
        />
      )}
    </>
  );
}
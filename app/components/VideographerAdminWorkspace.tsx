"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Video,
  RotateCw,
  Settings2,
  ExternalLink,
  ArrowLeft,
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  X,
  AlertTriangle,
  Link2,
  Sparkles,
} from "lucide-react";

interface VideographerAdminWorkspaceProps {
  isDark?: boolean;
  onClose: () => void;
  onTogglePanel?: () => void;
}

interface SsoConfigResponse {
  success: boolean;
  configured: boolean;
  targetUrl: string;
  embedUrl: string;
  ssoEnabled: boolean;
  secretSource: "env" | "saved" | "none";
  ssoParamName: string;
  token: string | null;
  expiresAt: number | null;
  adminEmail?: string;
  updatedAt?: string | null;
  updatedBy?: string | null;
  generatedSecret?: string | null;
  error?: string;
}

const MINISOCCERDOCS_INTEGRATION_SNIPPET = `// 1. next.config.ts (di repo minisoccerdocs) — Izinkan embed dari OneMind:
async headers() {
  return [{
    source: "/:path*",
    headers: [{
      key: "Content-Security-Policy",
      value: "frame-ancestors 'self' https://onemind.web.id https://*.onemind.web.id http://localhost:3000;"
    }]
  }];
}

// 2. Verifikasi Token SSO di minisoccerdocs (Node.js / Next.js):
// Simpan secret dari OneMind ke env: ONEMIND_SSO_SECRET
import crypto from "crypto";

export function verifyOneMindSsoToken(token: string, secret: string) {
  const [header, body, sig] = token.split(".");
  if (!header || !body || !sig) return null;
  const expected = crypto.createHmac("sha256", secret).update(\`\${header}.\${body}\`).digest("base64url");
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (payload.iss !== "onemind" || payload.role !== "admin" || payload.exp * 1000 < Date.now()) return null;
  return payload; // { sub, email, name, role: "admin" }
  // Tips: simpan status sesi di sessionStorage / Bearer header (bukan third-party cookie saja)
  // agar di Safari iOS maupun Chrome tidak pernah diminta login ulang!
}`;

export function VideographerAdminWorkspace({
  isDark = true,
  onClose,
  onTogglePanel,
}: VideographerAdminWorkspaceProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<SsoConfigResponse | null>(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeSlowWarning, setIframeSlowWarning] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);

  // Settings / Setup Form State
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [formUrl, setFormUrl] = useState("");
  const [formSsoParam, setFormSsoParam] = useState("sso");
  const [formCustomSecret, setFormCustomSecret] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<"secret" | "snippet" | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const fetchConfig = useCallback(async (forceReloadFrame = false) => {
    setError(null);
    try {
      const res = await fetch("/api/admin/videographer-sso", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as SsoConfigResponse;
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal memuat konfigurasi Admin videographer.mov.");
      }
      setConfig(data);
      setFormUrl(data.targetUrl || "");
      setFormSsoParam(data.ssoParamName || "sso");
      if (forceReloadFrame) {
        setIframeLoaded(false);
        setIframeSlowWarning(false);
        setIframeKey((prev) => prev + 1);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat memuat panel.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchConfig(false);
  }, [fetchConfig]);

  // Monitor iframe load timeout to show non-intrusive fallback hint
  useEffect(() => {
    if (!config?.embedUrl || iframeLoaded) {
      setIframeSlowWarning(false);
      return;
    }
    const timer = setTimeout(() => {
      setIframeSlowWarning(true);
    }, 6000);
    return () => clearTimeout(timer);
  }, [config?.embedUrl, iframeLoaded, iframeKey]);

  // Strict origin-validated postMessage bridge for silent SSO token renewal
  useEffect(() => {
    if (!config?.targetUrl) return;
    let targetOrigin = "";
    try {
      targetOrigin = new URL(config.targetUrl).origin;
    } catch {
      return;
    }

    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== targetOrigin) return;
      if (!event.data || typeof event.data !== "object") return;

      if (event.data.type === "ONEMIND_REQUEST_SSO_TOKEN") {
        try {
          const res = await fetch("/api/admin/videographer-sso", { cache: "no-store" });
          const fresh = (await res.json().catch(() => ({}))) as SsoConfigResponse;
          if (res.ok && fresh.success && fresh.token && iframeRef.current?.contentWindow) {
            iframeRef.current.contentWindow.postMessage(
              {
                type: "ONEMIND_SSO_TOKEN",
                token: fresh.token,
                expiresAt: fresh.expiresAt,
              },
              targetOrigin
            );
          }
        } catch {
          // Silent failure; admin can click refresh button manually
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [config?.targetUrl]);

  const handleSaveConfig = async (opts?: { generateSecret?: boolean; clearSecret?: boolean }) => {
    setIsSaving(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const res = await fetch("/api/admin/videographer-sso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUrl: formUrl.trim(),
          ssoParamName: formSsoParam.trim() || "sso",
          ...(formCustomSecret.trim() ? { ssoSecret: formCustomSecret.trim() } : {}),
          ...(opts?.generateSecret ? { generateSecret: true } : {}),
          ...(opts?.clearSecret ? { clearSecret: true } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as SsoConfigResponse;
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menyimpan konfigurasi.");
      }
      setConfig(data);
      setFormUrl(data.targetUrl || "");
      setFormSsoParam(data.ssoParamName || "sso");
      setFormCustomSecret("");
      if (data.generatedSecret) {
        setRevealedSecret(data.generatedSecret);
      }
      setIframeLoaded(false);
      setIframeSlowWarning(false);
      setIframeKey((prev) => prev + 1);
      setSaveMessage(
        opts?.generateSecret
          ? "SSO Secret baru berhasil dibuat dan konfigurasi disimpan."
          : "Konfigurasi berhasil disimpan."
      );
      if (!opts?.generateSecret && !opts?.clearSecret && data.configured) {
        setShowSettingsModal(false);
      }
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : "Gagal menyimpan konfigurasi.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopy = async (text: string, type: "secret" | "snippet") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(type);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {}
  };

  const handleOpenExternalTab = async () => {
    try {
      const res = await fetch("/api/admin/videographer-sso", { cache: "no-store" });
      const fresh = (await res.json().catch(() => ({}))) as SsoConfigResponse;
      const urlToOpen = fresh?.embedUrl || config?.embedUrl || config?.targetUrl;
      if (urlToOpen) {
        window.open(urlToOpen, "_blank", "noopener,noreferrer");
      }
    } catch {
      const fallback = config?.embedUrl || config?.targetUrl;
      if (fallback) {
        window.open(fallback, "_blank", "noopener,noreferrer");
      }
    }
  };

  const surfaceBg = isDark ? "bg-[#121215] text-zinc-100" : "bg-[#fafafc] text-zinc-900";
  const headerBg = isDark ? "bg-zinc-950/85 border-white/10" : "bg-white/85 border-black/10";
  const cardBg = isDark ? "bg-zinc-900/75 border-white/10" : "bg-white border-black/10 shadow-sm";
  const mutedText = isDark ? "text-zinc-400" : "text-zinc-500";
  const inputCls = isDark
    ? "bg-zinc-950 border-white/15 text-white placeholder:text-zinc-500 focus:border-white/40"
    : "bg-zinc-50 border-black/15 text-zinc-900 placeholder:text-zinc-400 focus:border-black/40";

  return (
    <div className={`flex flex-col h-full w-full min-h-0 overflow-hidden ${surfaceBg}`}>
      {/* Header Bar */}
      <header
        className={`px-3.5 sm:px-5 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] border-b shrink-0 flex items-center justify-between gap-2 backdrop-blur-md ${headerBg}`}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {onTogglePanel && (
            <button
              type="button"
              onClick={onTogglePanel}
              className={`md:hidden flex h-9 w-9 items-center justify-center rounded-xl border transition cursor-pointer shrink-0 ${
                isDark
                  ? "border-white/10 bg-zinc-900/80 text-zinc-200 hover:bg-zinc-800"
                  : "border-black/10 bg-zinc-100 text-zinc-800 hover:bg-zinc-200"
              }`}
              title="Buka Menu Panel"
              aria-label="Buka Menu Panel"
            >
              <svg className="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border transition cursor-pointer shrink-0 ${
              isDark
                ? "border-white/10 bg-zinc-900/70 text-zinc-300 hover:text-white hover:bg-zinc-800"
                : "border-black/10 bg-zinc-100 text-zinc-700 hover:text-black hover:bg-zinc-200"
            }`}
            title="Kembali ke Chats"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isDark
                  ? "bg-zinc-900 border-white/15 text-white"
                  : "bg-zinc-900 border-black/10 text-white"
              }`}
            >
              <Video className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight truncate">
                  Admin videographer.mov
                </h1>
                {config?.configured && (
                  <span
                    className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${
                      config.ssoEnabled
                        ? isDark
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : isDark
                          ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {config.ssoEnabled ? "SSO Aktif" : "Direct Embed"}
                  </span>
                )}
              </div>
              <p className={`text-[11px] truncate ${mutedText}`}>
                minisoccerdocs • Khusus Admin OneMind
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {config?.configured && (
            <button
              type="button"
              onClick={() => void fetchConfig(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                isDark
                  ? "border-white/10 bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
                  : "border-black/10 bg-white hover:bg-zinc-100 text-zinc-800"
              }`}
              title="Muat ulang dengan token SSO baru"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Refresh SSO</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSaveMessage(null);
              setSaveError(null);
              setShowSettingsModal(true);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
              isDark
                ? "border-white/10 bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
                : "border-black/10 bg-white hover:bg-zinc-100 text-zinc-800"
            }`}
            title="Pengaturan URL & SSO minisoccerdocs"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pengaturan</span>
          </button>

          {config?.configured && (
            <button
              type="button"
              onClick={() => void handleOpenExternalTab()}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                isDark
                  ? "bg-white text-black hover:bg-zinc-200"
                  : "bg-black text-white hover:bg-zinc-800"
              }`}
              title="Buka admin minisoccerdocs di tab baru"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Tab Baru</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6">
            <div className="w-8 h-8 rounded-full border-2 border-zinc-500/30 border-t-current animate-spin" />
            <p className={`text-xs font-medium ${mutedText}`}>
              Menyiapkan sesi Admin videographer.mov...
            </p>
          </div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
            <div className={`max-w-md w-full rounded-2xl border p-6 text-center space-y-4 ${cardBg}`}>
              <div className="mx-auto w-11 h-11 rounded-2xl bg-red-500/15 text-red-400 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold">Gagal Memuat Panel</h2>
                <p className={`text-xs leading-relaxed ${mutedText}`}>{error}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void fetchConfig(false);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
                }`}
              >
                Coba Lagi
              </button>
            </div>
          </div>
        ) : !config?.configured || !config.embedUrl ? (
          /* First-time Setup Card */
          <div className="flex-1 overflow-y-auto flex items-center justify-center p-4 sm:p-6">
            <div className={`max-w-xl w-full rounded-2xl border p-5 sm:p-7 space-y-5 ${cardBg}`}>
              <div className="flex items-start gap-3.5">
                <div className="h-11 w-11 rounded-2xl bg-zinc-800 text-white flex items-center justify-center shrink-0 border border-white/10">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold tracking-tight">
                    Hubungkan Admin minisoccerdocs
                  </h2>
                  <p className={`text-xs mt-1 leading-relaxed ${mutedText}`}>
                    Masukkan URL halaman admin <span className="font-semibold">minisoccerdocs</span> agar bisa langsung dibuka dari OneMind. Panel ini hanya terlihat dan dapat diakses oleh akun berlabel <span className="font-semibold">Admin OneMind</span>.
                  </p>
                </div>
              </div>

              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold">
                    URL Admin minisoccerdocs
                  </label>
                  <input
                    type="url"
                    value={formUrl}
                    onChange={(e) => setFormUrl(e.target.value)}
                    placeholder="https://minisoccerdocs.vercel.app/admin"
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${inputCls}`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold">
                    SSO Secret (Opsional — untuk Auto-Login sekali masuk tanpa login ulang)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={formCustomSecret}
                      onChange={(e) => setFormCustomSecret(e.target.value)}
                      placeholder="Kosongkan atau klik Generate Secret"
                      className={`flex-1 rounded-xl border px-3.5 py-2.5 text-xs font-mono outline-none transition ${inputCls}`}
                    />
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleSaveConfig({ generateSecret: true })}
                      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer shrink-0 ${
                        isDark
                          ? "border-white/15 bg-zinc-800 hover:bg-zinc-700 text-white"
                          : "border-black/15 bg-zinc-100 hover:bg-zinc-200 text-black"
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Generate Secret & Simpan</span>
                    </button>
                  </div>
                </div>
              </div>

              {saveError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                  {saveError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(true)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                    isDark
                      ? "border-white/10 hover:bg-zinc-800 text-zinc-300"
                      : "border-black/10 hover:bg-zinc-100 text-zinc-700"
                  }`}
                >
                  Panduan Anti-Login Ulang (SSO)
                </button>
                <button
                  type="button"
                  disabled={isSaving || !formUrl.trim()}
                  onClick={() => void handleSaveConfig()}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                    isDark
                      ? "bg-white text-black hover:bg-zinc-200"
                      : "bg-black text-white hover:bg-zinc-800"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isSaving ? "Menyimpan..." : "Simpan & Buka Dashboard"}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Embedded Admin View */
          <div className="relative flex-1 min-h-0 flex flex-col">
            {!iframeLoaded && (
              <div
                className={`absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-6 ${
                  isDark ? "bg-[#121215]" : "bg-[#fafafc]"
                }`}
              >
                <div className="w-8 h-8 rounded-full border-2 border-zinc-500/30 border-t-current animate-spin" />
                <p className={`text-xs font-medium ${mutedText}`}>
                  Menghubungkan ke minisoccerdocs...
                </p>
              </div>
            )}

            {iframeSlowWarning && (
              <div
                className={`shrink-0 px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs z-20 ${
                  isDark
                    ? "bg-amber-500/10 border-amber-500/20 text-amber-200"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <span>
                  Jika halaman terlihat kosong/diblokir, pastikan header <code className="font-mono">frame-ancestors</code> di minisoccerdocs sudah mengizinkan <code className="font-mono">onemind.web.id</code>.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(true)}
                    className="underline font-semibold cursor-pointer"
                  >
                    Lihat Snippet Setup
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenExternalTab()}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-black font-semibold cursor-pointer"
                  >
                    Buka di Tab Baru
                  </button>
                </div>
              </div>
            )}

            <iframe
              key={`${iframeKey}-${config.targetUrl}`}
              ref={iframeRef}
              src={config.embedUrl}
              title="Admin videographer.mov — minisoccerdocs"
              onLoad={() => {
                setIframeLoaded(true);
                setIframeSlowWarning(false);
              }}
              className="w-full flex-1 min-h-0 border-0 bg-white dark:bg-[#121215]"
              allow="clipboard-read; clipboard-write; fullscreen; camera; microphone"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        )}
      </div>

      {/* Modal Pengaturan URL & Integrasi SSO minisoccerdocs */}
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div
            className={`w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl border p-5 sm:p-6 space-y-5 ${
              isDark ? "bg-zinc-950 border-white/15 text-zinc-100" : "bg-white border-black/15 text-zinc-900"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-tight">
                  Pengaturan Admin videographer.mov (minisoccerdocs)
                </h2>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  Konfigurasi URL & token Signed SSO agar cukup login sekali di OneMind.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className={`p-2 rounded-xl transition cursor-pointer ${
                  isDark ? "hover:bg-zinc-800 text-zinc-400" : "hover:bg-zinc-100 text-zinc-500"
                }`}
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold">URL Admin minisoccerdocs</label>
                <input
                  type="url"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder="https://minisoccerdocs.vercel.app/admin"
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${inputCls}`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold">Nama Query Param Token</label>
                  <input
                    type="text"
                    value={formSsoParam}
                    onChange={(e) => setFormSsoParam(e.target.value)}
                    placeholder="sso"
                    className={`w-full rounded-xl border px-3.5 py-2 text-xs font-mono outline-none transition ${inputCls}`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold">
                    Status SSO ({config?.secretSource === "env" ? "Env Server" : config?.secretSource === "saved" ? "Tersimpan" : "Belum Aktif"})
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleSaveConfig({ generateSecret: true })}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        isDark
                          ? "border-white/15 bg-zinc-900 hover:bg-zinc-800 text-white"
                          : "border-black/15 bg-zinc-100 hover:bg-zinc-200 text-black"
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Generate Secret</span>
                    </button>
                    {config?.secretSource === "saved" && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleSaveConfig({ clearSecret: true })}
                        className="px-3 py-2 rounded-xl text-xs font-medium border border-red-500/30 text-red-400 hover:bg-red-500/10 transition cursor-pointer"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold">
                  Atau Isi SSO Secret Manual (opsional)
                </label>
                <input
                  type="password"
                  value={formCustomSecret}
                  onChange={(e) => setFormCustomSecret(e.target.value)}
                  placeholder="Biarkan kosong jika tidak ingin mengganti secret"
                  className={`w-full rounded-xl border px-3.5 py-2 text-xs font-mono outline-none transition ${inputCls}`}
                />
              </div>

              {revealedSecret && (
                <div
                  className={`rounded-xl border p-3.5 space-y-2 ${
                    isDark ? "bg-emerald-500/10 border-emerald-500/30" : "bg-emerald-50 border-emerald-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-400">
                      SSO Secret Baru (Salin & pasang di minisoccerdocs sebagai ONEMIND_SSO_SECRET)
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(revealedSecret, "secret")}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500 text-black cursor-pointer"
                    >
                      {copiedKey === "secret" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === "secret" ? "Tersalin" : "Salin"}</span>
                    </button>
                  </div>
                  <code className="block text-[11px] font-mono break-all select-all">
                    {revealedSecret}
                  </code>
                </div>
              )}

              {/* Snippet Integrasi minisoccerdocs */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    Snippet Verifikasi SSO & Iframe di Repo minisoccerdocs
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(MINISOCCERDOCS_INTEGRATION_SNIPPET, "snippet")}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                      isDark
                        ? "border-white/15 hover:bg-zinc-800 text-zinc-200"
                        : "border-black/15 hover:bg-zinc-100 text-zinc-800"
                    }`}
                  >
                    {copiedKey === "snippet" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === "snippet" ? "Tersalin" : "Salin Snippet"}</span>
                  </button>
                </div>
                <pre
                  className={`rounded-xl border p-3 text-[11px] font-mono overflow-x-auto leading-relaxed ${
                    isDark ? "bg-zinc-900 border-white/10 text-zinc-300" : "bg-zinc-100 border-black/10 text-zinc-800"
                  }`}
                >
                  {MINISOCCERDOCS_INTEGRATION_SNIPPET}
                </pre>
              </div>
            </div>

            {saveError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                {saveError}
              </div>
            )}
            {saveMessage && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-400">
                {saveMessage}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className={`px-4 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                  isDark
                    ? "border-white/10 hover:bg-zinc-800 text-zinc-300"
                    : "border-black/10 hover:bg-zinc-100 text-zinc-700"
                }`}
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSaveConfig()}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                  isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
                }`}
              >
                {isSaving ? "Menyimpan..." : "Simpan Pengaturan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

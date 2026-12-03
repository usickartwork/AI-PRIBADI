"use client";

import { useEffect, useRef, useState, useCallback, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  StartAudio,
  VideoTrack,
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useRoomContext,
  useTracks,
  isTrackReference,
  type TrackReference,
} from "@livekit/components-react";
import {
  ConnectionState,
  DisconnectReason,
  MediaDeviceFailure,
  Room,
  RoomEvent,
  Track,
  type RoomConnectOptions,
  type RoomOptions,
} from "livekit-client";

const AUDIO_CAPTURE_DEFAULTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
} as const;

const ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  disconnectOnPageLeave: false,
  stopLocalTrackOnUnpublish: true,
  audioCaptureDefaults: AUDIO_CAPTURE_DEFAULTS,
};

const DIRECT_CONNECT_OPTIONS: RoomConnectOptions = {
  autoSubscribe: true,
  peerConnectionTimeout: 15000,
  websocketTimeout: 15000,
  maxRetries: 3,
};

const RELAY_CONNECT_OPTIONS: RoomConnectOptions = {
  autoSubscribe: true,
  peerConnectionTimeout: 15000,
  websocketTimeout: 15000,
  maxRetries: 3,
  rtcConfig: { iceTransportPolicy: "relay" },
};
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Phone,
  PhoneOff,
  Volume2,
  VolumeX,
  SwitchCamera,
  AlertCircle,
  Maximize2,
  ChevronDown,
  GripVertical,
} from "lucide-react";

const MeshDriftBackground = dynamic(
  () => import("@/components/ui/mesh-drift-background").then((m) => m.MeshDriftBackground),
  { ssr: false }
);

export type CallStatus =
  | "memanggil"
  | "menghubungkan"
  | "tersambung"
  | "ditolak"
  | "dibatalkan"
  | "tidak_terjawab"
  | "gagal"
  | "berakhir";

export interface CallPublicUser {
  id: string;
  username: string | null;
  name: string;
  avatarUrl: string | null;
}

interface LiveKitCallModalProps {
  isDark: boolean;
  isOpen: boolean;
  callType: "audio" | "video";
  mode: "outgoing" | "incoming" | "connected";
  peerUser: CallPublicUser;
  callStatus: CallStatus;
  statusMessage?: string | null;
  livekitUrl?: string | null;
  livekitToken?: string | null;
  roomName?: string | null;
  onAcceptCall?: () => void;
  onRejectCall?: () => void;
  onEndCall?: (reason?: string) => void;
  onConnected?: () => void;
  onConnectionFailed?: (reason?: string) => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${String(hrs).padStart(2, "0")}:${String(remMins).padStart(2, "0")}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/* ─── Web Audio Tone Synthesizer ─────────────────────────────────────────── */
class TonePlayer {
  private ctx: AudioContext | null = null;
  private interval: NodeJS.Timeout | null = null;

  startOutgoingRing() {
    this.stop();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx || this.ctx.state === "closed") {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      const playTone = () => {
        if (!this.ctx || this.ctx.state === "closed") return;
        const now = this.ctx.currentTime;
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc1.frequency.value = 440;
        osc2.frequency.value = 480;
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.ctx.destination);
        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 1.2);
        osc2.stop(now + 1.2);
      };
      playTone();
      this.interval = setInterval(playTone, 3000);
    } catch {}
  }

  startIncomingRing() {
    this.stop();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx || this.ctx.state === "closed") {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      const playChime = () => {
        if (!this.ctx || this.ctx.state === "closed") return;
        const now = this.ctx.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const start = now + idx * 0.15;
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.06, start);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(start);
          osc.stop(start + 0.35);
        });
      };
      playChime();
      this.interval = setInterval(playChime, 2400);
    } catch {}
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    if (this.ctx) {
      try {
        if (this.ctx.state !== "closed") {
          this.ctx.close().catch(() => {});
        }
      } catch {}
      this.ctx = null;
    }
  }
}

interface CallShellProps {
  isDark: boolean;
  callType: "audio" | "video";
  mode: "outgoing" | "incoming" | "connected";
  peerUser: CallPublicUser;
  callStatus: CallStatus;
  displayStatus: string;
  duration: number;
  deviceError: string | null;
  isMicMuted: boolean;
  isCameraOff: boolean;
  isSpeakerOn: boolean;
  hasMultipleCameras: boolean;
  cameraFacing: "user" | "environment";
  isMinimized: boolean;
  isAccepting: boolean;
  minimizedPos: { x: number; y: number };
  widgetRef: React.RefObject<HTMLDivElement | null>;
  onPointerDown: (e: React.PointerEvent) => void;
  setIsMinimized: (v: boolean) => void;
  remoteVideoNode: ReactNode;
  miniRemoteVideoNode: ReactNode;
  localVideoNode: ReactNode;
  hasRemoteVideo: boolean;
  startAudioButton?: ReactNode;
  onAcceptClick: (e: React.MouseEvent) => void;
  onRejectCall?: () => void;
  onEndCall?: (reason?: string) => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleSpeaker: () => void;
  onSwitchCamera: () => void;
}

function LiveKitCallShell({
  isDark,
  callType,
  mode,
  peerUser,
  callStatus,
  displayStatus,
  duration,
  deviceError,
  isMicMuted,
  isCameraOff,
  isSpeakerOn,
  hasMultipleCameras,
  isMinimized,
  isAccepting,
  minimizedPos,
  widgetRef,
  onPointerDown,
  setIsMinimized,
  remoteVideoNode,
  miniRemoteVideoNode,
  localVideoNode,
  hasRemoteVideo,
  startAudioButton,
  onAcceptClick,
  onRejectCall,
  onEndCall,
  onToggleMic,
  onToggleCamera,
  onToggleSpeaker,
  onSwitchCamera,
}: CallShellProps) {
  if (isMinimized) {
    return (
      <div
        ref={widgetRef}
        onPointerDown={onPointerDown}
        style={{
          transform: `translate3d(${minimizedPos.x}px, ${minimizedPos.y}px, 0)`,
          touchAction: "none",
        }}
        className="fixed top-0 left-0 z-[9999] select-none touch-none cursor-grab active:cursor-grabbing"
      >
        {callType === "video" ? (
          <div
            style={{ touchAction: "none" }}
            className="group relative w-44 h-28 sm:w-52 sm:h-32 rounded-2xl overflow-hidden border border-black/10 dark:border-white/20 shadow-2xl bg-zinc-950 backdrop-blur-md transition-shadow hover:shadow-black/50"
          >
            {miniRemoteVideoNode}
            {!hasRemoteVideo && (
              <div className="absolute inset-0 flex items-center justify-center bg-zinc-900 text-white font-bold text-lg pointer-events-none">
                {peerUser.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    draggable={false}
                    src={peerUser.avatarUrl}
                    alt={peerUser.name}
                    className="w-10 h-10 rounded-full object-cover pointer-events-none"
                  />
                ) : (
                  <span>{(peerUser.name || "?").charAt(0).toUpperCase()}</span>
                )}
              </div>
            )}

            <div className="absolute top-2 inset-x-2 flex items-center justify-between text-white drop-shadow-md pointer-events-none">
              <span className="text-[11px] font-semibold truncate max-w-[100px] px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md">
                {peerUser.name}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMinimized(false);
                }}
                title="Perbesar Panggilan"
                className="w-6 h-6 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white hover:text-white pointer-events-auto transition-transform hover:scale-110 active:scale-95 cursor-pointer"
              >
                <Maximize2 size={12} />
              </button>
            </div>

            <div className="absolute bottom-2 inset-x-2 flex items-center justify-between pointer-events-none">
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white">
                {callStatus === "tersambung" ? formatDuration(duration) : displayStatus}
              </span>
              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMic();
                  }}
                  title={isMicMuted ? "Unmute" : "Mute"}
                  className="w-7 h-7 rounded-full bg-black/60 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/80 transition-transform active:scale-90 cursor-pointer"
                >
                  {isMicMuted ? <MicOff size={12} /> : <Mic size={12} />}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEndCall?.("Panggilan diakhiri oleh pengguna.");
                  }}
                  title="Akhiri Panggilan"
                  className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center hover:bg-zinc-200 transition-transform active:scale-90 shadow-md font-bold cursor-pointer"
                >
                  <PhoneOff size={12} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{ touchAction: "none" }}
            className={`group flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full border shadow-2xl backdrop-blur-2xl transition-colors ${
              isDark
                ? "bg-zinc-900/90 hover:bg-zinc-800/90 border-white/15 text-white shadow-black/60"
                : "bg-white/90 hover:bg-white/95 border-black/10 text-zinc-900 shadow-zinc-900/15"
            }`}
          >
            <div className="opacity-30 group-hover:opacity-75 transition-opacity -mr-1 pointer-events-none">
              <GripVertical size={14} />
            </div>

            <div className="relative shrink-0 pointer-events-none">
              <div className="w-8 h-8 rounded-full overflow-hidden border border-black/10 dark:border-white/20 bg-zinc-800 flex items-center justify-center font-bold text-xs text-white">
                {peerUser.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    draggable={false}
                    src={peerUser.avatarUrl}
                    alt={peerUser.name}
                    className="w-full h-full object-cover pointer-events-none"
                  />
                ) : (
                  <span>{(peerUser.name || "?").charAt(0).toUpperCase()}</span>
                )}
              </div>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 ${
                  isDark ? "bg-white border-zinc-900" : "bg-black border-white"
                } animate-pulse`}
              />
            </div>

            <div className="flex flex-col text-left min-w-[70px] pointer-events-none">
              <span className="text-xs font-semibold max-w-[120px] truncate leading-tight">
                {peerUser.name}
              </span>
              <span className="text-[10px] font-mono opacity-70 leading-tight">
                {callStatus === "tersambung" ? formatDuration(duration) : displayStatus}
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMic();
              }}
              title={isMicMuted ? "Nyalakan Mikrofon" : "Matikan Mikrofon"}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                isMicMuted
                  ? "bg-zinc-800 text-zinc-400 border border-zinc-700"
                  : isDark
                    ? "bg-white/10 hover:bg-white/20 text-white"
                    : "bg-black/5 hover:bg-black/10 text-zinc-800"
              }`}
            >
              {isMicMuted ? <MicOff size={13} /> : <Mic size={13} />}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEndCall?.("Panggilan diakhiri oleh pengguna.");
              }}
              title="Akhiri Panggilan"
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                isDark ? "bg-white text-black hover:bg-zinc-200" : "bg-black text-white hover:bg-zinc-800"
              }`}
            >
              <PhoneOff size={12} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsMinimized(false);
              }}
              title="Perbesar Panggilan"
              className="pl-1 border-l border-current/15 opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
            >
              <Maximize2 size={13} />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Panggilan Langsung"
      className={`fixed inset-0 z-[9999] flex flex-col justify-between select-none overflow-hidden animate-in fade-in-0 duration-200 ${
        callType === "video"
          ? "bg-black text-white"
          : isDark
            ? "bg-[#121215] text-white"
            : "bg-[#fafafc] text-zinc-900"
      }`}
    >
      {callType === "audio" && <MeshDriftBackground isDark={isDark} />}

      {callType === "video" && (
        <div className="absolute inset-0 z-0 bg-black flex items-center justify-center overflow-hidden">
          {remoteVideoNode}

          {!hasRemoteVideo && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-zinc-950 text-center p-6 z-0">
              <div className="relative mb-3">
                {(callStatus === "memanggil" || callStatus === "menghubungkan") && (
                  <>
                    <div className="absolute -inset-4 rounded-full border border-white/20 animate-ping opacity-30" />
                    <div className="absolute -inset-8 rounded-full border border-white/10 animate-pulse" />
                  </>
                )}
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full border-2 border-white/20 bg-zinc-900 flex items-center justify-center text-3xl font-bold shadow-2xl overflow-hidden">
                  {peerUser.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={peerUser.avatarUrl}
                      alt={peerUser.name}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <span>{(peerUser.name || "?").charAt(0).toUpperCase()}</span>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-center">
                <p className="text-xs font-mono text-zinc-400 mb-1.5 font-medium">
                  {callStatus === "memanggil"
                    ? mode === "incoming"
                      ? "Panggilan video masuk..."
                      : "Memanggil..."
                    : callStatus === "menghubungkan"
                    ? displayStatus
                    : callStatus === "tersambung"
                    ? "Kamera lawan bicara dinonaktifkan"
                    : displayStatus}
                </p>
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white">{peerUser.name}</h3>
                {deviceError && (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>{deviceError}</span>
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="absolute top-20 right-5 z-20 w-28 h-38 sm:w-32 sm:h-44 rounded-2xl overflow-hidden border border-white/20 shadow-2xl bg-zinc-950/80 backdrop-blur-md">
            {localVideoNode}
            {isCameraOff && (
              <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-900 text-zinc-400 p-2 text-center">
                <VideoOff size={18} className="mb-1 text-zinc-400" />
                <span className="text-[10px] font-medium tracking-tight">Kamera Mati</span>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="relative z-10 flex flex-col justify-between h-full w-full max-w-lg mx-auto pointer-events-auto">
        <header className="flex items-center justify-between px-6 py-5 pt-[max(1.25rem,env(safe-area-inset-top))] bg-transparent">
          <button
            type="button"
            onClick={() => setIsMinimized(true)}
            title="Minimize panggilan (Buka tab lain)"
            className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition-all cursor-pointer shrink-0 shadow-sm hover:scale-105 active:scale-95 ${
              callType === "video" || isDark
                ? "bg-zinc-900/60 hover:bg-zinc-800/80 border border-white/10 text-zinc-200 hover:text-white shadow-black/40"
                : "bg-white/70 hover:bg-white/90 border border-black/10 text-zinc-800 hover:text-black shadow-zinc-900/10"
            }`}
          >
            <ChevronDown size={22} />
          </button>

          <div className="w-11 h-11 flex items-center justify-center">
            {callType === "video" && hasMultipleCameras && !isCameraOff ? (
              <button
                type="button"
                onClick={onSwitchCamera}
                title="Ganti Kamera Depan / Belakang"
                className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-white flex items-center justify-center hover:scale-105 active:scale-95 transition-all cursor-pointer shadow-sm"
              >
                <SwitchCamera size={19} />
              </button>
            ) : (
              <div className="w-11 h-11 pointer-events-none" />
            )}
          </div>
        </header>

        {startAudioButton ? (
          <div className="px-4 pt-1 pb-2 flex justify-center animate-in fade-in-0 duration-200">
            {startAudioButton}
          </div>
        ) : null}

        {callType === "audio" && (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-4">
            <div className="relative mb-6">
              {(callStatus === "memanggil" || callStatus === "menghubungkan") && (
                <>
                  <div
                    className={`absolute -inset-4 rounded-full border animate-ping opacity-25 ${
                      isDark ? "border-white/20" : "border-black/15"
                    }`}
                  />
                  <div
                    className={`absolute -inset-8 rounded-full border animate-pulse ${
                      isDark ? "border-white/10" : "border-black/10"
                    }`}
                  />
                </>
              )}
              <div
                className={`w-32 h-32 sm:w-36 sm:h-36 rounded-full border-2 shadow-2xl flex items-center justify-center text-4xl font-bold overflow-hidden ${
                  isDark
                    ? "border-white/20 bg-zinc-800 text-white"
                    : "border-black/10 bg-zinc-100 text-zinc-900"
                }`}
              >
                {peerUser.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={peerUser.avatarUrl} alt={peerUser.name} className="w-full h-full object-cover" />
                ) : (
                  <span>{(peerUser.name || "?").charAt(0).toUpperCase()}</span>
                )}
              </div>
            </div>

            <p
              className={`text-sm sm:text-base font-mono tracking-wide font-medium mb-1.5 ${
                callStatus === "tersambung"
                  ? isDark
                    ? "text-zinc-300"
                    : "text-zinc-600"
                  : isDark
                    ? "text-zinc-400"
                    : "text-zinc-500"
              }`}
            >
              {callStatus === "tersambung" ? formatDuration(duration) : displayStatus}
            </p>

            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight drop-shadow-sm">
              {peerUser.name}
            </h2>
            {peerUser.username && (
              <p className={`text-xs mt-1 font-medium ${isDark ? "text-zinc-500" : "text-zinc-400"}`}>
                @{peerUser.username}
              </p>
            )}

            {isMicMuted && (
              <p
                className={`mt-4 inline-flex items-center gap-1.5 text-xs font-medium ${
                  isDark ? "text-zinc-400" : "text-zinc-500"
                }`}
              >
                <MicOff size={13} className="shrink-0" />
                <span>Mikrofon Anda sedang dinonaktifkan</span>
              </p>
            )}

            {deviceError && (
              <p
                className={`mt-4 inline-flex items-center gap-1.5 text-xs font-medium ${
                  isDark ? "text-zinc-400" : "text-zinc-500"
                }`}
              >
                <AlertCircle size={14} className="shrink-0" />
                <span>{deviceError}</span>
              </p>
            )}
          </div>
        )}

        <footer className="p-6 pb-[max(2.5rem,calc(env(safe-area-inset-bottom)+1.5rem))] flex items-center justify-center">
          {mode === "incoming" && callStatus === "memanggil" ? (
            <div className="flex items-center justify-center gap-10 sm:gap-14">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={onRejectCall}
                  title="Tolak Panggilan"
                  className={`w-16 h-16 sm:w-18 sm:h-18 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-lg ${
                    callType === "video" || isDark
                      ? "bg-white/10 hover:bg-white/20 border border-white/20 text-white"
                      : "bg-black/5 hover:bg-black/10 border border-black/10 text-zinc-800"
                  }`}
                >
                  <PhoneOff size={24} />
                </button>
                <span className="text-xs font-medium opacity-70">Tolak</span>
              </div>

              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  disabled={isAccepting}
                  onClick={onAcceptClick}
                  title="Terima Panggilan"
                  className={`w-16 h-16 sm:w-18 sm:h-18 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-xl font-bold disabled:opacity-60 ${
                    callType === "video" || isDark
                      ? "bg-white hover:bg-zinc-200 text-black shadow-white/20"
                      : "bg-black hover:bg-zinc-800 text-white shadow-black/20"
                  }`}
                >
                  {callType === "video" ? <Video size={24} /> : <Phone size={24} />}
                </button>
                <span className="text-xs font-semibold">Terima</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-6 sm:gap-8">
              <button
                type="button"
                onClick={onToggleMic}
                title={isMicMuted ? "Nyalakan Mikrofon" : "Matikan Mikrofon"}
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-md border ${
                  isMicMuted
                    ? isDark
                      ? "bg-zinc-800 border-zinc-700 text-zinc-400"
                      : "bg-zinc-200 border-zinc-300 text-zinc-600"
                    : isDark
                      ? "bg-white/10 hover:bg-white/20 border-white/15 text-white"
                      : "bg-black/5 hover:bg-black/10 border-black/10 text-zinc-900"
                }`}
              >
                {isMicMuted ? <MicOff size={22} /> : <Mic size={22} />}
              </button>

              <button
                type="button"
                onClick={() => onEndCall?.("Panggilan diakhiri oleh pengguna.")}
                title="Akhiri Panggilan"
                className={`w-16 h-16 sm:w-18 sm:h-18 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-xl ${
                  callType === "video" || isDark
                    ? "bg-white text-black hover:bg-zinc-200 shadow-white/20"
                    : "bg-black text-white hover:bg-zinc-800 shadow-black/20"
                }`}
              >
                <PhoneOff size={24} />
              </button>

              {callType === "video" ? (
                <button
                  type="button"
                  onClick={onToggleCamera}
                  title={isCameraOff ? "Nyalakan Kamera" : "Matikan Kamera"}
                  className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-md border ${
                    isCameraOff
                      ? "bg-zinc-800 border-zinc-700 text-zinc-400"
                      : "bg-white/10 hover:bg-white/20 border-white/15 text-white"
                  }`}
                >
                  {isCameraOff ? <VideoOff size={22} /> : <Video size={22} />}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onToggleSpeaker}
                  title={isSpeakerOn ? "Matikan Speaker" : "Nyalakan Speaker"}
                  className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 shadow-md border ${
                    !isSpeakerOn
                      ? isDark
                        ? "bg-zinc-800 border-zinc-700 text-zinc-400"
                        : "bg-zinc-200 border-zinc-300 text-zinc-600"
                      : isDark
                        ? "bg-white/10 hover:bg-white/20 border-white/15 text-white"
                        : "bg-black/5 hover:bg-black/10 border-black/10 text-zinc-900"
                  }`}
                >
                  {isSpeakerOn ? <Volume2 size={22} /> : <VolumeX size={22} />}
                </button>
              )}
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}

interface RoomBridgeProps {
  isDark: boolean;
  callType: "audio" | "video";
  mode: "outgoing" | "incoming" | "connected";
  peerUser: CallPublicUser;
  callStatus: CallStatus;
  statusMessage?: string | null;
  statusLabels: Record<CallStatus, string>;
  duration: number;
  deviceError: string | null;
  relayMode: boolean;
  isSpeakerOn: boolean;
  hasMultipleCameras: boolean;
  cameraFacing: "user" | "environment";
  setCameraFacing: (v: "user" | "environment") => void;
  isMinimized: boolean;
  isAccepting: boolean;
  minimizedPos: { x: number; y: number };
  widgetRef: React.RefObject<HTMLDivElement | null>;
  onPointerDown: (e: React.PointerEvent) => void;
  setIsMinimized: (v: boolean) => void;
  onAcceptClick: (e: React.MouseEvent) => void;
  onRejectCall?: () => void;
  onEndCall?: (reason?: string) => void;
  onToggleSpeaker: () => void;
  onConnectedRef: React.MutableRefObject<(() => void) | undefined>;
  onEndCallRef: React.MutableRefObject<((reason?: string) => void) | undefined>;
  onDeviceError: (msg: string | null) => void;
  onRequestRelayFallback: () => void;
}

function LiveKitRoomBridge({
  isDark,
  callType,
  mode,
  peerUser,
  callStatus,
  statusMessage,
  statusLabels,
  duration,
  deviceError,
  relayMode,
  isSpeakerOn,
  hasMultipleCameras,
  cameraFacing,
  setCameraFacing,
  isMinimized,
  isAccepting,
  minimizedPos,
  widgetRef,
  onPointerDown,
  setIsMinimized,
  onAcceptClick,
  onRejectCall,
  onEndCall,
  onToggleSpeaker,
  onConnectedRef,
  onEndCallRef,
  onDeviceError,
  onRequestRelayFallback,
}: RoomBridgeProps) {
  const room = useRoomContext();
  const connectionState = useConnectionState(room);
  const remoteParticipants = useRemoteParticipants({ room });
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } = useLocalParticipant({ room });
  const trackRefs = useTracks([{ source: Track.Source.Camera, withPlaceholder: false }], {
    room,
    onlySubscribed: false,
  });

  const mediaPublishedRoomRef = useRef<Room | null>(null);
  const hadRemotePeerRef = useRef(false);

  useEffect(() => {
    hadRemotePeerRef.current = false;
  }, [room]);

  // Publish mic & camera independently ONCE after room connects so media errors never kill the room
  useEffect(() => {
    if (connectionState !== ConnectionState.Connected) return;
    room.startAudio().catch(() => {});

    if (mediaPublishedRoomRef.current === room) return;
    mediaPublishedRoomRef.current = room;

    let cancelled = false;
    void (async () => {
      try {
        await localParticipant.setMicrophoneEnabled(true, AUDIO_CAPTURE_DEFAULTS);
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          const isPerm = /NotAllowedError|Permission/i.test(msg);
          onDeviceError(
            isPerm
              ? "Izin mikrofon belum diberikan pada browser ini."
              : "Mikrofon tidak dapat diakses."
          );
        }
      }

      if (callType === "video" && !cancelled) {
        try {
          await localParticipant.setCameraEnabled(true);
        } catch (err) {
          if (!cancelled) {
            const msg = err instanceof Error ? err.message : String(err);
            const isPerm = /NotAllowedError|Permission/i.test(msg);
            onDeviceError(
              isPerm
                ? "Izin kamera belum diberikan pada browser ini."
                : "Kamera tidak dapat diakses."
            );
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [connectionState, room, localParticipant, callType, onDeviceError]);

  // Watchdog: switch to TURN/TLS relay if direct connection hangs > 12s
  useEffect(() => {
    if (connectionState === ConnectionState.Connected || relayMode) return;
    const isTerminalStatus =
      callStatus === "ditolak" ||
      callStatus === "dibatalkan" ||
      callStatus === "berakhir" ||
      callStatus === "gagal" ||
      callStatus === "tidak_terjawab";
    if (isTerminalStatus) return;

    const timer = setTimeout(() => {
      onRequestRelayFallback();
    }, 12000);
    return () => clearTimeout(timer);
  }, [connectionState, relayMode, callStatus, onRequestRelayFallback]);

  // Sinkronisasi status tersambung otomatis segera setelah room & lawan bicara aktif
  useEffect(() => {
    const syncConnected = () => {
      if (
        room.state === ConnectionState.Connected &&
        (remoteParticipants.length > 0 || room.remoteParticipants.size > 0)
      ) {
        hadRemotePeerRef.current = true;
        onConnectedRef.current?.();
        room.startAudio().catch(() => {});
      }
    };
    syncConnected();
    room.on(RoomEvent.ParticipantConnected, syncConnected);
    return () => {
      room.off(RoomEvent.ParticipantConnected, syncConnected);
    };
  }, [connectionState, remoteParticipants.length, onConnectedRef, room]);

  // Auto-end gracefully if remote peer leaves and does not return within 4s
  useEffect(() => {
    if (
      !hadRemotePeerRef.current ||
      connectionState !== ConnectionState.Connected ||
      callStatus !== "tersambung" ||
      remoteParticipants.length > 0 ||
      room.remoteParticipants.size > 0
    ) {
      return;
    }
    const timer = setTimeout(() => {
      if (room.state === ConnectionState.Connected && room.remoteParticipants.size === 0) {
        onEndCallRef.current?.("Lawan bicara mengakhiri panggilan.");
      }
    }, 4000);
    return () => clearTimeout(timer);
  }, [connectionState, callStatus, remoteParticipants.length, room, onEndCallRef]);

  const handleToggleMic = useCallback(async () => {
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch {}
  }, [localParticipant, isMicrophoneEnabled]);

  const handleToggleCamera = useCallback(async () => {
    if (callType !== "video") return;
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } catch {}
  }, [callType, localParticipant, isCameraEnabled]);

  const handleSwitchCamera = useCallback(async () => {
    if (callType !== "video") return;
    try {
      const nextFacing = cameraFacing === "user" ? "environment" : "user";
      setCameraFacing(nextFacing);
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter((d) => d.kind === "videoinput");
      if (videoDevices.length > 1) {
        const currentTrack = localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
        const currentDeviceId = currentTrack?.mediaStreamTrack.getSettings().deviceId;
        const nextDevice = videoDevices.find((d) => d.deviceId !== currentDeviceId) || videoDevices[0];
        if (nextDevice) {
          await room.switchActiveDevice("videoinput", nextDevice.deviceId);
        }
      }
    } catch {}
  }, [callType, cameraFacing, setCameraFacing, localParticipant, room]);

  // Media Session API untuk prioritas audio di background OS
  useEffect(() => {
    if (
      callStatus !== "tersambung" ||
      typeof navigator === "undefined" ||
      !("mediaSession" in navigator)
    ) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `Panggilan dengan ${peerUser.name || "Teman"}`,
        artist: "Usick One",
        album: callType === "video" ? "Video Call" : "Voice Call",
        artwork: peerUser.avatarUrl
          ? [{ src: peerUser.avatarUrl, sizes: "192x192", type: "image/jpeg" }]
          : [],
      });
      navigator.mediaSession.playbackState = "playing";
      try {
        navigator.mediaSession.setActionHandler("hangup" as any, () => {
          onEndCallRef.current?.("Panggilan diakhiri dari media session.");
        });
      } catch {}
      try {
        navigator.mediaSession.setActionHandler("togglemicrophone" as any, () => {
          void handleToggleMic();
        });
      } catch {}
    } catch {}

    return () => {
      try {
        navigator.mediaSession.playbackState = "none";
        try {
          navigator.mediaSession.setActionHandler("hangup" as any, null);
        } catch {}
        try {
          navigator.mediaSession.setActionHandler("togglemicrophone" as any, null);
        } catch {}
      } catch {}
    };
  }, [callStatus, peerUser.name, peerUser.avatarUrl, callType, handleToggleMic, onEndCallRef]);

  const localCamTrack: TrackReference | undefined = trackRefs.find(
    (t): t is TrackReference =>
      isTrackReference(t) && t.participant.isLocal && Boolean(t.publication?.track) && !t.publication.isMuted
  );

  const remoteCamTrack: TrackReference | undefined = trackRefs.find(
    (t): t is TrackReference =>
      isTrackReference(t) &&
      !t.participant.isLocal &&
      Boolean(t.publication?.track) &&
      !t.publication.isMuted &&
      t.publication.isSubscribed
  );

  let stageHint: string | null = null;
  if (callStatus === "menghubungkan") {
    if (relayMode && connectionState !== ConnectionState.Connected) {
      stageHint = "Mencoba jalur cadangan...";
    } else if (connectionState === ConnectionState.Connecting) {
      stageHint = "Menghubungkan server...";
    } else if (connectionState === ConnectionState.Reconnecting) {
      stageHint = "Menyambungkan ulang...";
    } else if (connectionState === ConnectionState.Connected && remoteParticipants.length === 0) {
      stageHint = "Menunggu lawan bicara...";
    }
  }

  const displayStatus = stageHint || statusMessage || statusLabels[callStatus] || "Memanggil...";

  return (
    <>
      <RoomAudioRenderer volume={isSpeakerOn ? 1 : 0} />
      <LiveKitCallShell
        isDark={isDark}
        callType={callType}
        mode={mode}
        peerUser={peerUser}
        callStatus={callStatus}
        displayStatus={displayStatus}
        duration={duration}
        deviceError={deviceError}
        isMicMuted={!isMicrophoneEnabled}
        isCameraOff={!isCameraEnabled}
        isSpeakerOn={isSpeakerOn}
        hasMultipleCameras={hasMultipleCameras}
        cameraFacing={cameraFacing}
        isMinimized={isMinimized}
        isAccepting={isAccepting}
        minimizedPos={minimizedPos}
        widgetRef={widgetRef}
        onPointerDown={onPointerDown}
        setIsMinimized={setIsMinimized}
        hasRemoteVideo={Boolean(remoteCamTrack)}
        remoteVideoNode={
          remoteCamTrack ? (
            <VideoTrack
              trackRef={remoteCamTrack}
              className="w-full h-full object-cover transition-opacity duration-300 opacity-100"
            />
          ) : null
        }
        miniRemoteVideoNode={
          remoteCamTrack ? (
            <VideoTrack
              trackRef={remoteCamTrack}
              className="w-full h-full object-cover pointer-events-none"
            />
          ) : null
        }
        localVideoNode={
          localCamTrack && isCameraEnabled ? (
            <VideoTrack
              trackRef={localCamTrack}
              className={`w-full h-full object-cover ${cameraFacing === "user" ? "-scale-x-100" : ""}`}
            />
          ) : null
        }
        startAudioButton={
          <StartAudio
            label="Ketuk untuk mengaktifkan suara"
            className={`px-4 py-2 rounded-full border backdrop-blur-xl font-medium text-xs flex items-center gap-2 shadow-lg cursor-pointer transition-all active:scale-95 ${
              isDark
                ? "bg-white/10 hover:bg-white/20 border-white/20 text-white"
                : "bg-black/5 hover:bg-black/10 border-black/15 text-zinc-900"
            }`}
          />
        }
        onAcceptClick={onAcceptClick}
        onRejectCall={onRejectCall}
        onEndCall={onEndCall}
        onToggleMic={() => void handleToggleMic()}
        onToggleCamera={() => void handleToggleCamera()}
        onToggleSpeaker={onToggleSpeaker}
        onSwitchCamera={() => void handleSwitchCamera()}
      />
    </>
  );
}

export default function LiveKitCallModal({
  isDark,
  isOpen,
  callType,
  mode,
  peerUser,
  callStatus,
  statusMessage,
  livekitUrl,
  livekitToken,
  onAcceptCall,
  onRejectCall,
  onEndCall,
  onConnected,
  onConnectionFailed,
}: LiveKitCallModalProps) {
  const [mounted, setMounted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);
  const [relayMode, setRelayMode] = useState(false);

  const [minimizedPos, setMinimizedPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window !== "undefined") {
      const widgetWidth = 280;
      const widgetHeight = 60;
      return {
        x: Math.max(16, window.innerWidth - widgetWidth - 24),
        y: Math.max(16, window.innerHeight - widgetHeight - 32),
      };
    }
    return { x: 24, y: 120 };
  });

  const dragInfoRef = useRef({
    isDragging: false,
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0,
    hasMoved: false,
  });
  const widgetRef = useRef<HTMLDivElement | null>(null);
  const tonePlayerRef = useRef<TonePlayer | null>(null);
  const retryingRelayRef = useRef(false);

  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;
  const onEndCallRef = useRef(onEndCall);
  onEndCallRef.current = onEndCall;
  const onConnectionFailedRef = useRef(onConnectionFailed);
  onConnectionFailedRef.current = onConnectionFailed;
  const relayModeRef = useRef(relayMode);
  relayModeRef.current = relayMode;

  const isTerminal =
    callStatus === "ditolak" ||
    callStatus === "dibatalkan" ||
    callStatus === "berakhir" ||
    callStatus === "gagal" ||
    callStatus === "tidak_terjawab";
  const isTerminalRef = useRef(isTerminal);
  isTerminalRef.current = isTerminal;

  if (!tonePlayerRef.current) {
    tonePlayerRef.current = new TonePlayer();
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || callStatus !== "memanggil") {
      setIsAccepting(false);
    }
    if (!isOpen || isTerminal) {
      setRelayMode(false);
      retryingRelayRef.current = false;
      setDeviceError(null);
    }
  }, [isOpen, callStatus, isTerminal]);

  useEffect(() => {
    const handleResize = () => {
      if (typeof window === "undefined") return;
      const el = widgetRef.current;
      const width = el?.offsetWidth || 280;
      const height = el?.offsetHeight || 60;
      const maxX = Math.max(12, window.innerWidth - width - 12);
      const maxY = Math.max(12, window.innerHeight - height - 12);
      setMinimizedPos((prev) => ({
        x: Math.min(Math.max(12, prev.x), maxX),
        y: Math.min(Math.max(12, prev.y), maxY),
      }));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const target = e.target as HTMLElement;
    if (target.closest("button")) return;
    e.preventDefault();

    const el = widgetRef.current;
    if (!el) return;

    dragInfoRef.current = {
      isDragging: true,
      startX: e.clientX,
      startY: e.clientY,
      initialX: minimizedPos.x,
      initialY: minimizedPos.y,
      hasMoved: false,
    };

    let currentX = minimizedPos.x;
    let currentY = minimizedPos.y;

    const onPointerMove = (moveEvt: PointerEvent) => {
      if (!dragInfoRef.current.isDragging) return;
      const deltaX = moveEvt.clientX - dragInfoRef.current.startX;
      const deltaY = moveEvt.clientY - dragInfoRef.current.startY;
      if (!dragInfoRef.current.hasMoved && (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4)) {
        dragInfoRef.current.hasMoved = true;
      }
      if (dragInfoRef.current.hasMoved) {
        const width = el.offsetWidth || 280;
        const height = el.offsetHeight || 60;
        const maxX = Math.max(8, window.innerWidth - width - 8);
        const maxY = Math.max(8, window.innerHeight - height - 8);
        currentX = Math.min(Math.max(8, dragInfoRef.current.initialX + deltaX), maxX);
        currentY = Math.min(Math.max(8, dragInfoRef.current.initialY + deltaY), maxY);
        el.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
      }
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      if (!dragInfoRef.current.isDragging) return;
      dragInfoRef.current.isDragging = false;
      if (dragInfoRef.current.hasMoved) {
        setMinimizedPos({ x: currentX, y: currentY });
      } else {
        setIsMinimized(false);
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          setHasMultipleCameras(devices.filter((d) => d.kind === "videoinput").length > 1);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    const tone = tonePlayerRef.current;
    if (!tone) return;
    if (isOpen && callStatus === "memanggil") {
      if (mode === "outgoing") tone.startOutgoingRing();
      else if (mode === "incoming") tone.startIncomingRing();
      else tone.stop();
    } else {
      tone.stop();
    }
    return () => {
      tone.stop();
    };
  }, [isOpen, mode, callStatus]);

  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (isOpen && callStatus === "tersambung") {
      timer = setInterval(() => {
        setDuration((prev) => prev + 1);
      }, 1000);
    } else if (callStatus !== "tersambung") {
      setDuration(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isOpen, callStatus]);

  useEffect(() => {
    if (!isOpen || callStatus !== "tersambung") return;
    let wakeLockSentinel: any = null;
    const requestWakeLock = async () => {
      if (
        typeof navigator !== "undefined" &&
        "wakeLock" in navigator &&
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        try {
          wakeLockSentinel = await (navigator as any).wakeLock.request("screen");
        } catch {}
      }
    };
    void requestWakeLock();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void requestWakeLock();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (wakeLockSentinel) {
        try {
          wakeLockSentinel.release();
        } catch {}
      }
    };
  }, [isOpen, callStatus]);

  const handleAcceptClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (isAccepting) return;
      setIsAccepting(true);
      tonePlayerRef.current?.stop();
      onAcceptCall?.();
    },
    [isAccepting, onAcceptCall]
  );

  const handleToggleSpeaker = useCallback(() => {
    setIsSpeakerOn((prev) => !prev);
  }, []);

  const handleRequestRelayFallback = useCallback(() => {
    if (!relayModeRef.current && !isTerminalRef.current) {
      retryingRelayRef.current = true;
      setRelayMode(true);
      setTimeout(() => {
        retryingRelayRef.current = false;
      }, 1500);
    }
  }, []);

  const handleRoomError = useCallback((err: Error) => {
    console.error("[livekit-room] error:", err);
    const errName = (err as { name?: string })?.name || "";
    const errMsg = err?.message || "";
    const isMediaErr =
      /NotAllowedError|NotFoundError|NotReadableError|OverconstrainedError|AbortError|PermissionDenied/i.test(
        errName
      ) || /permission|microphone|camera|device|getUserMedia/i.test(errMsg);
    if (isMediaErr) {
      setDeviceError(
        /NotAllowedError|Permission/i.test(`${errName} ${errMsg}`)
          ? "Izin mikrofon/kamera belum diberikan pada browser ini."
          : "Perangkat audio/kamera tidak dapat diakses."
      );
      return;
    }

    if (/already connected|Client initiated|cancelled/i.test(errMsg)) {
      return;
    }

    if (!relayModeRef.current && !isTerminalRef.current) {
      retryingRelayRef.current = true;
      setRelayMode(true);
      setTimeout(() => {
        retryingRelayRef.current = false;
      }, 1500);
    } else if (!isTerminalRef.current) {
      const msg = errMsg || "Gagal menyambung ke server panggilan.";
      setDeviceError(msg);
      onConnectionFailedRef.current?.(msg);
    }
  }, []);

  const handleRoomDisconnected = useCallback((reason?: DisconnectReason) => {
    if (retryingRelayRef.current || isTerminalRef.current) return;
    if (reason === DisconnectReason.CLIENT_INITIATED) return;
    onEndCallRef.current?.("Koneksi terputus dari room.");
  }, []);

  const handleMediaDeviceFailure = useCallback((failure?: MediaDeviceFailure, kind?: MediaDeviceKind) => {
    const isPermission = failure === MediaDeviceFailure.PermissionDenied;
    if (kind === "videoinput") {
      setDeviceError(
        isPermission
          ? "Izin kamera belum diberikan pada browser ini."
          : "Kamera tidak dapat diakses."
      );
    } else {
      setDeviceError(
        isPermission
          ? "Izin mikrofon belum diberikan pada browser ini."
          : "Mikrofon tidak dapat diakses."
      );
    }
  }, []);

  const statusLabels: Record<CallStatus, string> = {
    memanggil: mode === "incoming" ? "Panggilan Masuk..." : "Memanggil...",
    menghubungkan: "Menghubungkan...",
    tersambung: formatDuration(duration),
    ditolak: "Panggilan Ditolak",
    dibatalkan: "Panggilan Dibatalkan",
    tidak_terjawab: "Tidak Terjawab",
    gagal: "Panggilan Gagal",
    berakhir: "Panggilan Berakhir",
  };

  if (!isOpen || !mounted) return null;

  const canConnectRoom = Boolean(livekitUrl && livekitToken && !isTerminal);

  const content = canConnectRoom ? (
    <LiveKitRoom
      key={`${livekitUrl}:${livekitToken}:${relayMode ? "relay" : "direct"}`}
      serverUrl={livekitUrl!}
      token={livekitToken!}
      connect={true}
      audio={false}
      video={false}
      options={ROOM_OPTIONS}
      connectOptions={relayMode ? RELAY_CONNECT_OPTIONS : DIRECT_CONNECT_OPTIONS}
      onError={handleRoomError}
      onDisconnected={handleRoomDisconnected}
      onMediaDeviceFailure={handleMediaDeviceFailure}
      className="contents"
    >
      <LiveKitRoomBridge
        isDark={isDark}
        callType={callType}
        mode={mode}
        peerUser={peerUser}
        callStatus={callStatus}
        statusMessage={statusMessage}
        statusLabels={statusLabels}
        duration={duration}
        deviceError={deviceError}
        relayMode={relayMode}
        isSpeakerOn={isSpeakerOn}
        hasMultipleCameras={hasMultipleCameras}
        cameraFacing={cameraFacing}
        setCameraFacing={setCameraFacing}
        isMinimized={isMinimized}
        isAccepting={isAccepting}
        minimizedPos={minimizedPos}
        widgetRef={widgetRef}
        onPointerDown={handlePointerDown}
        setIsMinimized={setIsMinimized}
        onAcceptClick={handleAcceptClick}
        onRejectCall={onRejectCall}
        onEndCall={onEndCall}
        onToggleSpeaker={handleToggleSpeaker}
        onConnectedRef={onConnectedRef}
        onEndCallRef={onEndCallRef}
        onDeviceError={setDeviceError}
        onRequestRelayFallback={handleRequestRelayFallback}
      />
    </LiveKitRoom>
  ) : (
    <LiveKitCallShell
      isDark={isDark}
      callType={callType}
      mode={mode}
      peerUser={peerUser}
      callStatus={callStatus}
      displayStatus={statusMessage || statusLabels[callStatus] || "Memanggil..."}
      duration={duration}
      deviceError={deviceError}
      isMicMuted={false}
      isCameraOff={callType !== "video"}
      isSpeakerOn={isSpeakerOn}
      hasMultipleCameras={hasMultipleCameras}
      cameraFacing={cameraFacing}
      isMinimized={isMinimized}
      isAccepting={isAccepting}
      minimizedPos={minimizedPos}
      widgetRef={widgetRef}
      onPointerDown={handlePointerDown}
      setIsMinimized={setIsMinimized}
      remoteVideoNode={null}
      miniRemoteVideoNode={null}
      localVideoNode={null}
      hasRemoteVideo={false}
      onAcceptClick={handleAcceptClick}
      onRejectCall={onRejectCall}
      onEndCall={onEndCall}
      onToggleMic={() => {}}
      onToggleCamera={() => {}}
      onToggleSpeaker={handleToggleSpeaker}
      onSwitchCamera={() => {}}
    />
  );

  return createPortal(content, document.body);
}

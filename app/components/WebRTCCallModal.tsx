"use client";

import { useEffect, useRef, useState, useCallback, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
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

export interface WebRTCSignalItem {
  signalId: string;
  action: "offer" | "answer" | "ice";
  callId: string;
  sdp?: RTCSessionDescriptionInit;
  candidates?: RTCIceCandidateInit[];
  createdAt?: number;
}

interface WebRTCCallModalProps {
  isDark: boolean;
  isOpen: boolean;
  callType: "audio" | "video";
  mode: "outgoing" | "incoming" | "connected";
  peerUser: CallPublicUser;
  callStatus: CallStatus;
  statusMessage?: string | null;
  callId: string | null;
  isCaller: boolean;
  iceServers?: RTCIceServer[];
  incomingSignals: WebRTCSignalItem[];
  onSendWebRTCSignal: (
    action: "offer" | "answer" | "ice",
    payload: {
      sdp?: RTCSessionDescriptionInit;
      candidates?: RTCIceCandidateInit[];
    }
  ) => void;
  onAcceptCall?: () => void;
  onRejectCall?: () => void;
  onEndCall?: (reason?: string) => void;
  onConnected?: () => void;
  onConnectionFailed?: (reason?: string) => void;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
      "stun:stun2.l.google.com:19302",
      "stun:stun.cloudflare.com:3478",
    ],
  },
];

const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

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

export default function WebRTCCallModal({
  isDark,
  isOpen,
  callType,
  mode,
  peerUser,
  callStatus,
  statusMessage,
  callId,
  isCaller,
  iceServers,
  incomingSignals,
  onSendWebRTCSignal,
  onAcceptCall,
  onRejectCall,
  onEndCall,
  onConnected,
  onConnectionFailed,
}: WebRTCCallModalProps) {
  const [mounted, setMounted] = useState(false);
  const [duration, setDuration] = useState(0);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(callType !== "video");
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const [stageHint, setStageHint] = useState<string | null>(null);
  const [iceConnState, setIceConnState] = useState<string>("new");
  const [pcReadyVersion, setPcReadyVersion] = useState(0);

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

  // Media & WebRTC refs
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const miniRemoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const activePcCallIdRef = useRef<string | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const iceOutboxRef = useRef<RTCIceCandidateInit[]>([]);
  const iceFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedSignalIdsRef = useRef<Set<string>>(new Set());
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const signalQueueRef = useRef<Promise<void>>(Promise.resolve());
  const didIceRestartRef = useRef(false);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;
  const onEndCallRef = useRef(onEndCall);
  onEndCallRef.current = onEndCall;
  const onConnectionFailedRef = useRef(onConnectionFailed);
  onConnectionFailedRef.current = onConnectionFailed;
  const onSendSignalRef = useRef(onSendWebRTCSignal);
  onSendSignalRef.current = onSendWebRTCSignal;

  const isTerminal =
    callStatus === "ditolak" ||
    callStatus === "dibatalkan" ||
    callStatus === "berakhir" ||
    callStatus === "gagal" ||
    callStatus === "tidak_terjawab";
  const isTerminalRef = useRef(isTerminal);
  isTerminalRef.current = isTerminal;

  const isSpeakerOnRef = useRef(isSpeakerOn);
  isSpeakerOnRef.current = isSpeakerOn;

  const isCallerRef = useRef(isCaller);
  isCallerRef.current = isCaller;

  const iceServersRef = useRef<RTCIceServer[]>(
    iceServers && iceServers.length > 0 ? iceServers : DEFAULT_ICE_SERVERS
  );
  if (iceServers && iceServers.length > 0) {
    iceServersRef.current = iceServers;
  }

  if (!tonePlayerRef.current) {
    tonePlayerRef.current = new TonePlayer();
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setIsCameraOff(callType !== "video");
  }, [callType, callId]);

  const attachStreamsToElements = useCallback(() => {
    const localStream = localStreamRef.current;
    if (localVideoRef.current && localStream && localVideoRef.current.srcObject !== localStream) {
      localVideoRef.current.srcObject = localStream;
      localVideoRef.current.play().catch(() => {});
    }

    const remoteStream = remoteStreamRef.current;
    if (remoteAudioRef.current && remoteStream) {
      if (remoteAudioRef.current.srcObject !== remoteStream) {
        remoteAudioRef.current.srcObject = remoteStream;
      }
      remoteAudioRef.current.muted = !isSpeakerOnRef.current;
      remoteAudioRef.current.volume = isSpeakerOnRef.current ? 1 : 0;
      remoteAudioRef.current
        .play()
        .then(() => setNeedsAudioUnlock(false))
        .catch(() => {
          if (remoteStream.getAudioTracks().length > 0) {
            setNeedsAudioUnlock(true);
          }
        });
    }

    if (remoteVideoRef.current && remoteStream) {
      if (remoteVideoRef.current.srcObject !== remoteStream) {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      remoteVideoRef.current.play().catch(() => {});
    }

    if (miniRemoteVideoRef.current && remoteStream) {
      if (miniRemoteVideoRef.current.srcObject !== remoteStream) {
        miniRemoteVideoRef.current.srcObject = remoteStream;
      }
      miniRemoteVideoRef.current.play().catch(() => {});
    }
  }, []);

  const cleanupPeerConnection = useCallback(() => {
    if (iceFlushTimerRef.current) {
      clearTimeout(iceFlushTimerRef.current);
      iceFlushTimerRef.current = null;
    }
    if (disconnectTimerRef.current) {
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
    if (connectWatchdogRef.current) {
      clearTimeout(connectWatchdogRef.current);
      connectWatchdogRef.current = null;
    }
    iceOutboxRef.current = [];
    pendingIceRef.current = [];
    processedSignalIdsRef.current.clear();
    signalQueueRef.current = Promise.resolve();
    didIceRestartRef.current = false;

    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    if (typeof window !== "undefined") {
      try {
        delete (window as unknown as { __lastCallPeerConnection?: RTCPeerConnection })
          .__lastCallPeerConnection;
      } catch {}
    }

    if (localStreamRef.current) {
      for (const t of localStreamRef.current.getTracks()) {
        try {
          t.stop();
        } catch {}
      }
      localStreamRef.current = null;
    }

    if (remoteStreamRef.current) {
      for (const t of remoteStreamRef.current.getTracks()) {
        try {
          t.stop();
        } catch {}
      }
      remoteStreamRef.current = null;
    }

    activePcCallIdRef.current = null;
    setHasRemoteVideo(false);
    setNeedsAudioUnlock(false);
    setStageHint(null);
    setIceConnState("new");
    setPcReadyVersion(0);
  }, []);

  useEffect(() => {
    if (!isOpen || callStatus !== "memanggil") {
      setIsAccepting(false);
    }
    if (!isOpen || isTerminal) {
      cleanupPeerConnection();
      setDeviceError(null);
      setIsMicMuted(false);
    }
  }, [isOpen, callStatus, isTerminal, cleanupPeerConnection]);

  useEffect(() => {
    return () => {
      cleanupPeerConnection();
    };
  }, [cleanupPeerConnection]);

  // Flush ICE candidate batch helper
  const flushIceOutbox = useCallback(() => {
    if (iceFlushTimerRef.current) {
      clearTimeout(iceFlushTimerRef.current);
      iceFlushTimerRef.current = null;
    }
    if (iceOutboxRef.current.length === 0) return;
    const batch = iceOutboxRef.current.splice(0, 50);
    onSendSignalRef.current("ice", { candidates: batch });
  }, []);

  // Re-attach streams whenever layout / minimization / video availability updates
  useEffect(() => {
    attachStreamsToElements();
  }, [isMinimized, hasRemoteVideo, callStatus, isCameraOff, isSpeakerOn, attachStreamsToElements]);

  // Initialize native RTCPeerConnection when transitioning to menghubungkan/tersambung
  const canStartWebRTC =
    isOpen && Boolean(callId) && (callStatus === "menghubungkan" || callStatus === "tersambung");

  useEffect(() => {
    if (!canStartWebRTC || !callId) return;
    if (pcRef.current && activePcCallIdRef.current === callId) return;

    let cancelled = false;
    cleanupPeerConnection();
    activePcCallIdRef.current = callId;

    const startEngine = async () => {
      try {
        setStageHint("Menyiapkan media...");
        const remoteStream = new MediaStream();
        remoteStreamRef.current = remoteStream;

        const pc = new RTCPeerConnection({
          iceServers:
            iceServersRef.current.length > 0 ? iceServersRef.current : DEFAULT_ICE_SERVERS,
          iceCandidatePoolSize: 4,
        });
        pcRef.current = pc;
        if (typeof window !== "undefined") {
          (window as unknown as { __lastCallPeerConnection?: RTCPeerConnection })
            .__lastCallPeerConnection = pc;
        }

        const updateRemoteVideoState = () => {
          const liveRemoteVideo = remoteStream
            .getVideoTracks()
            .some((t) => t.readyState === "live" && !t.muted);
          setHasRemoteVideo(liveRemoteVideo);
        };

        pc.ontrack = (event) => {
          if (cancelled) return;
          const track = event.track;
          if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
            remoteStream.addTrack(track);
          }
          if (track.kind === "video") {
            updateRemoteVideoState();
            track.onunmute = () => updateRemoteVideoState();
            track.onmute = () => updateRemoteVideoState();
            track.onended = () => updateRemoteVideoState();
          }
          attachStreamsToElements();
        };

        pc.onicecandidate = (event) => {
          if (cancelled || pcRef.current !== pc) return;
          if (event.candidate) {
            iceOutboxRef.current.push(event.candidate.toJSON());
            if (iceOutboxRef.current.length >= 8) {
              flushIceOutbox();
            } else if (!iceFlushTimerRef.current) {
              iceFlushTimerRef.current = setTimeout(() => {
                flushIceOutbox();
              }, 200);
            }
          } else {
            flushIceOutbox();
          }
        };

        const handleStateEval = () => {
          if (cancelled || pcRef.current !== pc || isTerminalRef.current) return;
          const iceState = pc.iceConnectionState;
          const connState = pc.connectionState;
          setIceConnState(`${iceState}/${connState}`);

          if (iceState === "checking") {
            setStageHint("Menegosiasikan jaringan...");
          }

          if (iceState === "connected" || iceState === "completed" || connState === "connected") {
            if (disconnectTimerRef.current) {
              clearTimeout(disconnectTimerRef.current);
              disconnectTimerRef.current = null;
            }
            if (connectWatchdogRef.current) {
              clearTimeout(connectWatchdogRef.current);
              connectWatchdogRef.current = null;
            }
            setStageHint(null);
            onConnectedRef.current?.();
            attachStreamsToElements();
            return;
          }

          if (iceState === "disconnected") {
            setStageHint("Menyambungkan ulang...");
            if (!disconnectTimerRef.current) {
              disconnectTimerRef.current = setTimeout(async () => {
                disconnectTimerRef.current = null;
                if (cancelled || pcRef.current !== pc || isTerminalRef.current) return;
                const s = pc.iceConnectionState;
                if (s === "connected" || s === "completed") return;
                if (isCallerRef.current && !didIceRestartRef.current) {
                  didIceRestartRef.current = true;
                  try {
                    const offer = await pc.createOffer({ iceRestart: true });
                    await pc.setLocalDescription(offer);
                    onSendSignalRef.current("offer", {
                      sdp: { type: offer.type, sdp: offer.sdp || "" },
                    });
                  } catch {}
                  disconnectTimerRef.current = setTimeout(() => {
                    if (
                      !cancelled &&
                      pcRef.current === pc &&
                      !isTerminalRef.current &&
                      pc.iceConnectionState !== "connected" &&
                      pc.iceConnectionState !== "completed"
                    ) {
                      onConnectionFailedRef.current?.("Koneksi jaringan terputus.");
                    }
                  }, 10000);
                } else {
                  onConnectionFailedRef.current?.("Koneksi jaringan terputus.");
                }
              }, 6000);
            }
            return;
          }

          if (iceState === "failed" || connState === "failed") {
            if (isCallerRef.current && !didIceRestartRef.current) {
              didIceRestartRef.current = true;
              setStageHint("Mencoba rute jaringan lain...");
              void (async () => {
                try {
                  const offer = await pc.createOffer({ iceRestart: true });
                  await pc.setLocalDescription(offer);
                  onSendSignalRef.current("offer", {
                    sdp: { type: offer.type, sdp: offer.sdp || "" },
                  });
                } catch {}
              })();
            }
            if (!disconnectTimerRef.current) {
              disconnectTimerRef.current = setTimeout(() => {
                if (
                  !cancelled &&
                  pcRef.current === pc &&
                  !isTerminalRef.current &&
                  pc.iceConnectionState !== "connected" &&
                  pc.iceConnectionState !== "completed"
                ) {
                  onConnectionFailedRef.current?.(
                    "Gagal terhubung ke lawan bicara (jaringan terbatas)."
                  );
                }
              }, 4500);
            }
          }
        };

        pc.oniceconnectionstatechange = handleStateEval;
        pc.onconnectionstatechange = handleStateEval;

        // 1. Acquire local audio/video gracefully (never abort the call if devices fail)
        let acquiredStream: MediaStream | null = null;
        if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
          if (callType === "video") {
            try {
              acquiredStream = await navigator.mediaDevices.getUserMedia({
                audio: AUDIO_CONSTRAINTS,
                video: {
                  facingMode: "user",
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                },
              });
            } catch (vidErr) {
              const errMsg = vidErr instanceof Error ? vidErr.message : String(vidErr);
              const isPerm = /NotAllowedError|Permission/i.test(errMsg);
              setDeviceError(
                isPerm
                  ? "Izin kamera/mikrofon ditolak; mencoba audio saja..."
                  : "Kamera gagal diakses; mencoba audio saja..."
              );
              setIsCameraOff(true);
              try {
                acquiredStream = await navigator.mediaDevices.getUserMedia({
                  audio: AUDIO_CONSTRAINTS,
                  video: false,
                });
              } catch (audErr) {
                const audMsg = audErr instanceof Error ? audErr.message : String(audErr);
                setDeviceError(
                  /NotAllowedError|Permission/i.test(audMsg)
                    ? "Izin mikrofon belum diberikan pada browser ini."
                    : "Mikrofon & kamera tidak dapat diakses."
                );
                setIsMicMuted(true);
              }
            }
          } else {
            try {
              acquiredStream = await navigator.mediaDevices.getUserMedia({
                audio: AUDIO_CONSTRAINTS,
                video: false,
              });
            } catch (audErr) {
              const audMsg = audErr instanceof Error ? audErr.message : String(audErr);
              setDeviceError(
                /NotAllowedError|Permission/i.test(audMsg)
                  ? "Izin mikrofon belum diberikan pada browser ini."
                  : "Mikrofon tidak dapat diakses."
              );
              setIsMicMuted(true);
            }
          }
        }

        if (cancelled || pcRef.current !== pc) {
          acquiredStream?.getTracks().forEach((t) => t.stop());
          return;
        }

        if (acquiredStream && acquiredStream.getTracks().length > 0) {
          localStreamRef.current = acquiredStream;
          setIsMicMuted(acquiredStream.getAudioTracks().length === 0);
          if (callType === "video") {
            setIsCameraOff(acquiredStream.getVideoTracks().length === 0);
          }
          for (const track of acquiredStream.getTracks()) {
            pc.addTrack(track, acquiredStream);
          }
          attachStreamsToElements();
        } else {
          // Ensure recvonly m-lines so SDP negotiation succeeds even without local mic/cam
          pc.addTransceiver("audio", { direction: "recvonly" });
          if (callType === "video") {
            pc.addTransceiver("video", { direction: "recvonly" });
          }
        }

        // If caller was expecting video but only got audio, still allow receiving remote video
        if (
          callType === "video" &&
          acquiredStream &&
          acquiredStream.getVideoTracks().length === 0 &&
          !pc.getTransceivers().some((t) => t.receiver.track?.kind === "video")
        ) {
          pc.addTransceiver("video", { direction: "recvonly" });
        }

        // 2. Caller initiates SDP offer; Callee waits for incoming offer
        if (isCallerRef.current) {
          setStageHint("Mengirim koneksi...");
          const offer = await pc.createOffer();
          if (cancelled || pcRef.current !== pc) return;
          await pc.setLocalDescription(offer);
          onSendSignalRef.current("offer", {
            sdp: { type: offer.type, sdp: offer.sdp || "" },
          });
        } else {
          setStageHint("Menunggu sinyal lawan bicara...");
        }

        // Watchdog if ICE fails to reach connected within 22s
        connectWatchdogRef.current = setTimeout(() => {
          if (
            !cancelled &&
            pcRef.current === pc &&
            !isTerminalRef.current &&
            pc.iceConnectionState !== "connected" &&
            pc.iceConnectionState !== "completed" &&
            pc.connectionState !== "connected"
          ) {
            onConnectionFailedRef.current?.("Waktu koneksi habis. Periksa jaringan lalu coba lagi.");
          }
        }, 22000);

        setPcReadyVersion((v) => v + 1);
      } catch (err) {
        if (!cancelled) {
          console.error("[webrtc] startEngine error:", err);
          onConnectionFailedRef.current?.(
            err instanceof Error ? err.message : "Gagal memulai koneksi WebRTC."
          );
        }
      }
    };

    void startEngine();

    return () => {
      cancelled = true;
    };
  }, [canStartWebRTC, callId, callType, cleanupPeerConnection, attachStreamsToElements, flushIceOutbox]);

  // Process incoming WebRTC SDP & ICE signals strictly sequentially
  useEffect(() => {
    const pc = pcRef.current;
    if (!pc || pcReadyVersion === 0 || incomingSignals.length === 0) return;

    for (const sig of incomingSignals) {
      if (!sig?.signalId || processedSignalIdsRef.current.has(sig.signalId)) continue;
      if (sig.callId && callId && sig.callId !== callId) continue;

      processedSignalIdsRef.current.add(sig.signalId);

      signalQueueRef.current = signalQueueRef.current
        .then(async () => {
          const currentPc = pcRef.current;
          if (!currentPc || isTerminalRef.current) return;

          if (sig.action === "offer" && sig.sdp?.sdp) {
            // Avoid glare if both happened to be in have-local-offer unexpectedly
            if (currentPc.signalingState === "have-local-offer" && isCallerRef.current) {
              return;
            }
            setStageHint("Menerima sinyal panggilan...");
            await currentPc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
            while (pendingIceRef.current.length > 0) {
              const cand = pendingIceRef.current.shift()!;
              await currentPc.addIceCandidate(cand).catch(() => {});
            }
            const answer = await currentPc.createAnswer();
            await currentPc.setLocalDescription(answer);
            onSendSignalRef.current("answer", {
              sdp: { type: answer.type, sdp: answer.sdp || "" },
            });
          } else if (sig.action === "answer" && sig.sdp?.sdp) {
            if (currentPc.signalingState === "have-local-offer") {
              setStageHint("Menegosiasikan jaringan...");
              await currentPc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
              while (pendingIceRef.current.length > 0) {
                const cand = pendingIceRef.current.shift()!;
                await currentPc.addIceCandidate(cand).catch(() => {});
              }
            }
          } else if (sig.action === "ice" && Array.isArray(sig.candidates)) {
            for (const cand of sig.candidates) {
              if (!cand) continue;
              if (currentPc.remoteDescription) {
                await currentPc.addIceCandidate(cand).catch(() => {});
              } else {
                pendingIceRef.current.push(cand);
              }
            }
          }
        })
        .catch((err) => {
          console.warn("[webrtc] signal queue error:", err);
        });
    }
  }, [incomingSignals, pcReadyVersion, callId]);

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

  const handleToggleMic = useCallback(async () => {
    const stream = localStreamRef.current;
    const audioTracks = stream?.getAudioTracks() || [];
    if (audioTracks.length > 0) {
      const nextEnabled = !audioTracks[0].enabled;
      audioTracks.forEach((t) => {
        t.enabled = nextEnabled;
      });
      setIsMicMuted(!nextEnabled);
      return;
    }

    try {
      const newAud = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS, video: false });
      const newTrack = newAud.getAudioTracks()[0];
      if (!newTrack) return;
      if (!localStreamRef.current) localStreamRef.current = new MediaStream();
      localStreamRef.current.addTrack(newTrack);
      const pc = pcRef.current;
      if (pc) {
        const sender = pc.getSenders().find((s) => s.track?.kind === "audio" || s.track === null);
        if (sender) {
          await sender.replaceTrack(newTrack);
        } else {
          pc.addTrack(newTrack, localStreamRef.current);
        }
      }
      setIsMicMuted(false);
      setDeviceError(null);
    } catch {
      setDeviceError("Izin mikrofon belum diberikan pada browser ini.");
    }
  }, []);

  const handleToggleCamera = useCallback(() => {
    if (callType !== "video") return;
    const videoTracks = localStreamRef.current?.getVideoTracks() || [];
    if (videoTracks.length === 0) return;
    const nextEnabled = !videoTracks[0].enabled;
    videoTracks.forEach((t) => {
      t.enabled = nextEnabled;
    });
    setIsCameraOff(!nextEnabled);
  }, [callType]);

  const handleSwitchCamera = useCallback(async () => {
    if (callType !== "video") return;
    const nextFacing = cameraFacing === "user" ? "environment" : "user";
    setCameraFacing(nextFacing);
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;

      const pc = pcRef.current;
      const sender = pc?.getSenders().find((s) => s.track?.kind === "video");
      if (sender) {
        await sender.replaceTrack(newTrack);
      }

      const stream = localStreamRef.current || new MediaStream();
      localStreamRef.current = stream;
      for (const oldTrack of stream.getVideoTracks()) {
        stream.removeTrack(oldTrack);
        oldTrack.stop();
      }
      stream.addTrack(newTrack);
      setIsCameraOff(false);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play().catch(() => {});
      }
    } catch {
      setDeviceError("Gagal mengganti kamera.");
    }
  }, [callType, cameraFacing]);

  const handleToggleSpeaker = useCallback(() => {
    setIsSpeakerOn((prev) => {
      const next = !prev;
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = !next;
        remoteAudioRef.current.volume = next ? 1 : 0;
      }
      return next;
    });
  }, []);

  const handleUnlockAudio = useCallback(() => {
    if (!remoteAudioRef.current) return;
    remoteAudioRef.current.muted = !isSpeakerOnRef.current;
    remoteAudioRef.current.volume = isSpeakerOnRef.current ? 1 : 0;
    remoteAudioRef.current
      .play()
      .then(() => setNeedsAudioUnlock(false))
      .catch(() => {});
  }, []);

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

  // Wake Lock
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
  }, [callStatus, peerUser.name, peerUser.avatarUrl, callType, handleToggleMic]);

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

  const displayStatus =
    (callStatus === "menghubungkan" && stageHint) ||
    statusMessage ||
    statusLabels[callStatus] ||
    "Memanggil...";

  const startAudioButton: ReactNode = needsAudioUnlock ? (
    <button
      type="button"
      onClick={handleUnlockAudio}
      className={`px-4 py-2 rounded-full border backdrop-blur-xl font-medium text-xs flex items-center gap-2 shadow-lg cursor-pointer transition-all active:scale-95 ${
        isDark
          ? "bg-white/10 hover:bg-white/20 border-white/20 text-white"
          : "bg-black/5 hover:bg-black/10 border-black/15 text-zinc-900"
      }`}
    >
      <Volume2 size={14} />
      <span>Ketuk untuk mengaktifkan suara</span>
    </button>
  ) : null;

  const content = (
    <>
      {/* Persistent audio element stays mounted across full-screen & PiP transitions */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {isMinimized ? (
        <div
          ref={widgetRef}
          onPointerDown={handlePointerDown}
          data-call-status={callStatus}
          data-ice-state={iceConnState}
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
              <video
                ref={miniRemoteVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover pointer-events-none ${
                  hasRemoteVideo ? "opacity-100" : "opacity-0"
                }`}
              />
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
                      void handleToggleMic();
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
                  void handleToggleMic();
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
      ) : (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Panggilan Langsung"
          data-call-status={callStatus}
          data-ice-state={iceConnState}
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
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover transition-opacity duration-300 ${
                  hasRemoteVideo ? "opacity-100" : "opacity-0"
                }`}
              />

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
                    <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                      {peerUser.name}
                    </h3>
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
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraFacing === "user" ? "-scale-x-100" : ""} ${
                    isCameraOff ? "hidden" : ""
                  }`}
                />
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
                    onClick={() => void handleSwitchCamera()}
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
                      onClick={handleAcceptClick}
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
                    onClick={() => void handleToggleMic()}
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
                      onClick={handleToggleCamera}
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
                      onClick={handleToggleSpeaker}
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
      )}
    </>
  );

  return createPortal(content, document.body);
}

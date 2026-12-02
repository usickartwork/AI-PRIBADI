"use client";

import { useEffect, useId, useRef } from "react";
import { motion } from "motion/react";

export type AvatarColor =
  | "white"
  | "theme"
  | "mono"
  | "dark"
  | "light"
  | "blue"
  | "orange"
  | "red"
  | "green"
  | "purple"
  | "yellow"
  | "cyan"
  | "pink"
  | "indigo"
  | "lime"
  | "turquoise"
  | "violet";

export type AvatarSize = "sm" | "md" | "lg" | "xl";
export type AvatarShape = "circle" | "square" | "squircle";

export interface AvatarProps {
  blinking?: boolean;
  color?: AvatarColor;
  size?: AvatarSize;
  shape?: AvatarShape;
  className?: string;
  isDark?: boolean;
  lookAround?: boolean;
  cowboyHat?: boolean;
}

const BLINK_KEYFRAMES = `
@keyframes av-blink {
  0%, 88%, 100% { transform: scaleY(1); }
  93%            { transform: scaleY(0.07); }
  97%            { transform: scaleY(0.07); }
}
`;

const PRESETS: Record<
  AvatarColor,
  {
    gradient: string;
    boxShadow: string;
    iris: string;
    shine: string;
  }
> = {
  white: {
    gradient:
      "radial-gradient(circle at 50% 38%, #ffffff 0%, #fafafa 45%, #f4f4f5 75%, #e4e4e7 100%)",
    boxShadow: "none",
    iris: "linear-gradient(135deg, #09090b 0%, #18181b 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,1) 0%, rgba(255,255,255,0.35) 45%, transparent 68%)",
  },
  theme: {
    gradient:
      "radial-gradient(circle at 50% 38%, #ffffff 0%, #fafafa 45%, #f4f4f5 75%, #e4e4e7 100%)",
    boxShadow: "none",
    iris: "linear-gradient(135deg, #09090b 0%, #18181b 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,1) 0%, rgba(255,255,255,0.35) 45%, transparent 68%)",
  },
  mono: {
    gradient:
      "radial-gradient(circle at 50% 38%, #ffffff 0%, #fafafa 45%, #f4f4f5 75%, #e4e4e7 100%)",
    boxShadow: "none",
    iris: "linear-gradient(135deg, #09090b 0%, #18181b 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,1) 0%, rgba(255,255,255,0.35) 45%, transparent 68%)",
  },
  dark: {
    gradient:
      "radial-gradient(circle at 50% 38%, #27272a 0%, #18181b 45%, #121215 75%, #09090b 100%)",
    boxShadow:
      "0 4px 16px -2px rgba(0,0,0,0.22), 0 2px 6px -1px rgba(0,0,0,0.12), inset 0 0 0 1px rgba(255,255,255,0.08)",
    iris: "linear-gradient(135deg, #ffffff 0%, #e4e4e7 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.12) 45%, transparent 68%)",
  },
  light: {
    gradient:
      "radial-gradient(circle at 50% 38%, #27272a 0%, #18181b 45%, #121215 75%, #09090b 100%)",
    boxShadow:
      "0 4px 16px -2px rgba(0,0,0,0.22), 0 2px 6px -1px rgba(0,0,0,0.12), inset 0 0 0 1px rgba(255,255,255,0.08)",
    iris: "linear-gradient(135deg, #ffffff 0%, #e4e4e7 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.12) 45%, transparent 68%)",
  },
  blue: {
    gradient:
      "radial-gradient(circle at 50% 45%, #0d4d9a 0%, #3d7dd8 40%, #6fb3ff 68%, #e0eeff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(20,102,216,.35), 0 0 16px 6px rgba(20,102,216,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #d4ecff 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  orange: {
    gradient:
      "radial-gradient(circle at 50% 45%, #a63e10 0%, #e27a2a 40%, #ffb46a 68%, #ffe8cc 100%)",
    boxShadow:
      "0 0 4px 0px rgba(232,100,0,.35), 0 0 16px 6px rgba(232,100,0,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #ffd9b8 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  red: {
    gradient:
      "radial-gradient(circle at 50% 45%, #a60033 0%, #e74668 40%, #ff8aaa 68%, #ffd6e8 100%)",
    boxShadow:
      "0 0 4px 0px rgba(223,24,92,.35), 0 0 16px 6px rgba(223,24,92,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #ffcde4 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  green: {
    gradient:
      "radial-gradient(circle at 50% 45%, #0d6632 0%, #2a9d5f 40%, #6dd187 68%, #d1fadd 100%)",
    boxShadow:
      "0 0 4px 0px rgba(12,168,82,.35), 0 0 16px 6px rgba(12,168,82,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #c5f5d8 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  purple: {
    gradient:
      "radial-gradient(circle at 50% 45%, #4a0080 0%, #8b3fd1 40%, #c896ff 68%, #e8d4ff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(110,46,224,.35), 0 0 16px 6px rgba(110,46,224,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #e0c9ff 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  yellow: {
    gradient:
      "radial-gradient(circle at 50% 45%, #8a5500 0%, #d4a000 40%, #ffc93a 68%, #fff5cc 100%)",
    boxShadow:
      "0 0 4px 0px rgba(214,142,0,.35), 0 0 16px 6px rgba(214,142,0,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #fff0a8 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  cyan: {
    gradient:
      "radial-gradient(circle at 50% 45%, #003d66 0%, #0a8fb5 40%, #5dd4ff 68%, #cdf5ff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(10,143,181,.35), 0 0 16px 6px rgba(10,143,181,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #d0f0ff 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  pink: {
    gradient:
      "radial-gradient(circle at 50% 45%, #7a0055 0%, #d63384 40%, #ff6bb3 68%, #ffe5f5 100%)",
    boxShadow:
      "0 0 4px 0px rgba(214,51,132,.35), 0 0 16px 6px rgba(214,51,132,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #ffd6ed 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  indigo: {
    gradient:
      "radial-gradient(circle at 50% 45%, #2d157a 0%, #4f46e5 40%, #8b7eff 68%, #ddd6ff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(79,70,229,.35), 0 0 16px 6px rgba(79,70,229,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #e0d9ff 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  lime: {
    gradient:
      "radial-gradient(circle at 50% 45%, #4a5910 0%, #84cc16 40%, #bef264 68%, #ecfccf 100%)",
    boxShadow:
      "0 0 4px 0px rgba(132,204,22,.35), 0 0 16px 6px rgba(132,204,22,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #f7fee8 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  turquoise: {
    gradient:
      "radial-gradient(circle at 50% 45%, #1a5555 0%, #0d9488 40%, #2dd4bf 68%, #ccfbf1 100%)",
    boxShadow:
      "0 0 4px 0px rgba(13,148,136,.35), 0 0 16px 6px rgba(13,148,136,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #c0fdf5 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
  violet: {
    gradient:
      "radial-gradient(circle at 50% 45%, #4a2a7a 0%, #a855f7 40%, #d8b4fe 68%, #f3e8ff 100%)",
    boxShadow:
      "0 0 4px 0px rgba(168,85,247,.35), 0 0 16px 6px rgba(168,85,247,.18), inset 0 0 0 1px rgba(255,255,255,.05)",
    iris: "linear-gradient(135deg, #ffffff 0%, #ede9fe 100%)",
    shine:
      "radial-gradient(ellipse at 30% 24%, rgba(255,255,255,.75) 0%, rgba(255,255,255,.1) 50%, transparent 70%)",
  },
};

const SIZE: Record<
  AvatarSize,
  {
    orb: string;
    eye: string;
    eyeGap: string;
    eyeY: string;
  }
> = {
  sm: {
    orb: "size-8",
    eye: "w-1 h-1.5",
    eyeGap: "gap-1.5",
    eyeY: "-translate-y-0.5",
  },
  md: {
    orb: "size-12",
    eye: "w-1.5 h-2.5",
    eyeGap: "gap-2.5",
    eyeY: "-translate-y-0.5",
  },
  lg: {
    orb: "size-16",
    eye: "w-2 h-3",
    eyeGap: "gap-3.5",
    eyeY: "-translate-y-1",
  },
  xl: {
    orb: "size-20",
    eye: "w-2.5 h-3.5",
    eyeGap: "gap-4",
    eyeY: "-translate-y-1.5",
  },
};

const SHAPE_RADIUS: Record<AvatarShape, string> = {
  circle: "rounded-full",
  square: "rounded-[0%]",
  squircle: "rounded-[40%]",
};

const LOOK_LIMITS: Record<AvatarSize, { maxX: number; maxY: number }> = {
  sm: { maxX: 3.5, maxY: 2.5 },
  md: { maxX: 6, maxY: 4.5 },
  lg: { maxX: 9, maxY: 6.5 },
  xl: { maxX: 12, maxY: 8.5 },
};

interface EyeProps {
  blinking: boolean;
  delayMs?: number;
  irisGradient: string;
  sizeClass: string;
}

function Eye({ blinking, delayMs = 0, irisGradient, sizeClass }: EyeProps) {
  return (
    <div
      className={["rounded-full", sizeClass].filter(Boolean).join(" ")}
      style={{
        background: irisGradient,
        ...(blinking
          ? { animation: `av-blink 3.6s ease-in-out ${delayMs}ms infinite` }
          : {}),
      }}
    />
  );
}

export function Avatar({
  blinking = true,
  color = "theme",
  size = "md",
  shape = "circle",
  className = "",
  isDark = true,
  lookAround = true,
  cowboyHat = false,
}: AvatarProps) {
  const uid = useId();
  const noiseId = `av-n${uid.replace(/\W/g, "")}`;
  const avatarRef = useRef<HTMLDivElement>(null);
  const eyesRef = useRef<HTMLDivElement>(null);

  // Dynamic Theme Resolution:
  // - Dark Mode (isDark = true): Pure white avatar with crisp dark eyes (clean, no glow)
  // - Light Mode (isDark = false): Sleek obsidian avatar with luminous white eyes (high contrast, doesn't clash with light bg)
  let preset = PRESETS.white;
  if (!color || color === "theme" || color === "mono" || color === "white") {
    preset = isDark ? PRESETS.white : PRESETS.dark;
  } else if (color === "dark" || color === "light") {
    preset = PRESETS.dark;
  } else {
    preset = PRESETS[color] ?? PRESETS.white;
  }
  const dims = SIZE[size] ?? SIZE.md;

  useEffect(() => {
    if (!lookAround) return;

    const limits = LOOK_LIMITS[size] ?? LOOK_LIMITS.md;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let lastInteraction = Date.now();
    let animId: number;
    let isTrackingTypewriter = false;

    const handlePointerCoord = (clientX: number, clientY: number) => {
      lastInteraction = Date.now();
      if (!avatarRef.current) return;
      const rect = avatarRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const dx = clientX - centerX;
      const dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);

      if (dist < 4) {
        targetX = 0;
        targetY = 0;
        return;
      }

      const angle = Math.atan2(dy, dx);
      // Smooth saturation based on distance
      const intensity = Math.min(1, Math.max(0.25, dist / 220));
      targetX = Math.cos(angle) * limits.maxX * intensity;
      targetY = Math.sin(angle) * limits.maxY * intensity;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isTrackingTypewriter) return;
      handlePointerCoord(e.clientX, e.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isTrackingTypewriter) return;
      handlePointerCoord(e.clientX, e.clientY);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (isTrackingTypewriter) return;
      if (e.touches && e.touches.length > 0) {
        handlePointerCoord(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (isTrackingTypewriter) return;
      if (e.touches && e.touches.length > 0) {
        handlePointerCoord(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onMouseLeave = () => {
      if (isTrackingTypewriter) return;
      targetX = 0;
      targetY = 0;
    };

    // Follow typewriter text animation
    const onEyeTrack = (e: Event) => {
      const customEvent = e as CustomEvent<{
        x?: number;
        y?: number;
        progress?: number;
        active: boolean;
      }>;
      const detail = customEvent.detail;
      if (!detail) return;

      if (detail.active) {
        isTrackingTypewriter = true;

        if (!avatarRef.current) return;
        const rect = avatarRef.current.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;

        let horizontalSpan = 0;
        if (typeof detail.x === "number" && rect.width > 0) {
          const dx = detail.x - centerX;
          // Subtitle width is approx 280px-340px; clamp to [-1, 1]
          horizontalSpan = Math.max(-1, Math.min(1, dx / 140));
        } else if (typeof detail.progress === "number") {
          horizontalSpan = Math.max(-1, Math.min(1, (detail.progress - 0.5) * 2));
        }

        // Eyes clearly look down at the text and track left-to-right as it types
        targetX = horizontalSpan * limits.maxX * 0.88;
        targetY = limits.maxY * 0.82;
      } else {
        // Typing finished: langsung kembali ke posisi semula (tengah), idle & mouse tracking aktif kembali
        isTrackingTypewriter = false;
        targetX = 0;
        targetY = 0;
        lastInteraction = Date.now();
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave, { passive: true });
    window.addEventListener("avatar-eye-track", onEyeTrack as EventListener);

    // Idle look-around interval
    const idleInterval = setInterval(() => {
      if (isTrackingTypewriter) return;
      // If user recently interacted (within 2.2s), skip idle movement
      if (Date.now() - lastInteraction < 2200) return;

      // 30% chance to return to center, 70% chance to glance in random direction
      if (Math.random() < 0.3) {
        targetX = 0;
        targetY = 0;
      } else {
        const angle = Math.random() * Math.PI * 2;
        const intensity = 0.4 + Math.random() * 0.6;
        targetX = Math.cos(angle) * limits.maxX * intensity;
        targetY = Math.sin(angle) * limits.maxY * intensity;
      }
    }, 2500);

    // Animation frame loop with smooth lerping
    const loop = () => {
      currentX += (targetX - currentX) * 0.14;
      currentY += (targetY - currentY) * 0.14;

      if (eyesRef.current) {
        eyesRef.current.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0)`;
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("mouseleave", onMouseLeave);
      window.removeEventListener("avatar-eye-track", onEyeTrack as EventListener);
      clearInterval(idleInterval);
      cancelAnimationFrame(animId);
    };
  }, [lookAround, size]);

  const hatSizes: Record<AvatarSize, string> = {
    sm: "-top-3.5 w-11 h-6",
    md: "-top-5 w-[66px] h-[36px]",
    lg: "-top-6 w-[86px] h-[47px]",
    xl: "-top-7 w-[106px] h-[58px]",
  };
  const hatGradId = `av-hat-${uid.replace(/\W/g, "")}`;
  const brimGradId = `av-brim-${uid.replace(/\W/g, "")}`;

  return (
    <>
      <style>{BLINK_KEYFRAMES}</style>
      <motion.div
        ref={avatarRef}
        aria-label="AI Avatar"
        role="img"
        whileTap={{ scaleX: 1.15, scaleY: 1.3 }}
        transition={{
          type: "tween",
          duration: 0.8,
          ease: [0.34, 1.56, 0.64, 1],
        }}
        className={[
          "relative inline-flex cursor-pointer items-center justify-center shrink-0 select-none",
          dims.orb,
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div
          className={[
            "relative flex h-full w-full items-center justify-center overflow-hidden",
            SHAPE_RADIUS[shape],
          ].join(" ")}
          style={{
            background: preset.gradient,
            boxShadow: preset.boxShadow,
          }}
        >
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.2] mix-blend-overlay"
          width="100%"
          height="100%"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <filter id={noiseId} x="0%" y="0%" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.72"
                numOctaves="4"
                stitchTiles="stitch"
              />
              <feColorMatrix type="saturate" values="0" />
            </filter>
          </defs>
          <rect width="100%" height="100%" filter={`url(#${noiseId})`} />
        </svg>

        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.2] mix-blend-overlay"
          width="100%"
          height="100%"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <filter
              id={`grain-${uid.replace(/\W/g, "")}`}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="3.2"
                numOctaves="1"
                stitchTiles="stitch"
              />
              <feColorMatrix type="saturate" values="0" />
            </filter>
          </defs>
          <rect
            width="100%"
            height="100%"
            filter={`url(#grain-${uid.replace(/\W/g, "")})`}
          />
        </svg>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: preset.shine }}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 blur-xs"
          style={{
            background:
              "radial-gradient(circle at 62% 68%, rgba(0,0,0,0.18) 0%, transparent 55%)",
          }}
        />

        <div
          className={[
            "relative z-10 flex items-center justify-center",
            dims.eyeY,
          ].join(" ")}
        >
          <div
            ref={eyesRef}
            className={["flex items-center will-change-transform", dims.eyeGap].join(" ")}
          >
            <Eye
              blinking={blinking}
              delayMs={0}
              irisGradient={preset.iris}
              sizeClass={dims.eye}
            />
            <Eye
              blinking={blinking}
              delayMs={60}
              irisGradient={preset.iris}
              sizeClass={dims.eye}
            />
          </div>
        </div>
        </div>

        {cowboyHat && (
          <svg
            aria-hidden="true"
            viewBox="0 0 80 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={[
              "pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 animate-in fade-in-0 zoom-in-95 duration-200",
              hatSizes[size] ?? hatSizes.md,
            ].join(" ")}
            style={{
              filter: isDark
                ? "drop-shadow(0 3px 5px rgba(0,0,0,0.55))"
                : "drop-shadow(0 3px 5px rgba(0,0,0,0.28))",
            }}
          >
            <defs>
              <linearGradient id={hatGradId} x1="40" y1="4" x2="40" y2="30" gradientUnits="userSpaceOnUse">
                {isDark ? (
                  <>
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="65%" stopColor="#f4f4f5" />
                    <stop offset="100%" stopColor="#d4d4d8" />
                  </>
                ) : (
                  <>
                    <stop offset="0%" stopColor="#3f3f46" />
                    <stop offset="65%" stopColor="#18181b" />
                    <stop offset="100%" stopColor="#09090b" />
                  </>
                )}
              </linearGradient>
              <linearGradient id={brimGradId} x1="6" y1="20" x2="74" y2="34" gradientUnits="userSpaceOnUse">
                {isDark ? (
                  <>
                    <stop offset="0%" stopColor="#e4e4e7" />
                    <stop offset="50%" stopColor="#ffffff" />
                    <stop offset="100%" stopColor="#d4d4d8" />
                  </>
                ) : (
                  <>
                    <stop offset="0%" stopColor="#18181b" />
                    <stop offset="50%" stopColor="#27272a" />
                    <stop offset="100%" stopColor="#09090b" />
                  </>
                )}
              </linearGradient>
            </defs>

            {/* Crown dengan lekuk tengah khas topi cowboy */}
            <path
              d="M21 27 C22 18 24.5 9.5 29 7.2 C32.8 5.3 36.8 8.8 40 8.8 C43.2 8.8 47.2 5.3 51 7.2 C55.5 9.5 58 18 59 27 Z"
              fill={`url(#${hatGradId})`}
              stroke={isDark ? "rgba(9,9,11,0.2)" : "rgba(255,255,255,0.16)"}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Crease highlight halus */}
            <path
              d="M30.5 9.5 C34 11 46 11 49.5 9.5"
              stroke={isDark ? "rgba(9,9,11,0.16)" : "rgba(255,255,255,0.18)"}
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            {/* Pita topi kontras */}
            <path
              d="M21.4 23.2 Q40 27.6 58.6 23.2 L59.1 27.2 Q40 31.6 20.9 27.2 Z"
              fill={isDark ? "#18181b" : "#f4f4f5"}
            />
            {/* Gesper pita tipis */}
            <rect
              x="36.5"
              y="24.2"
              width="7"
              height="4.4"
              rx="1.2"
              fill="none"
              stroke={isDark ? "#d4d4d8" : "#27272a"}
              strokeWidth="1.1"
            />
            {/* Brim melengkung ke atas di kedua sisi */}
            <path
              d="M5.5 20.2 C11.5 30.2 23.5 34.4 40 34.4 C56.5 34.4 68.5 30.2 74.5 20.2 C72.8 18.2 70.2 19.6 67.8 22 C61.2 28.2 51.8 29.8 40 29.8 C28.2 29.8 18.8 28.2 12.2 22 C9.8 19.6 7.2 18.2 5.5 20.2 Z"
              fill={`url(#${brimGradId})`}
              stroke={isDark ? "rgba(9,9,11,0.24)" : "rgba(255,255,255,0.18)"}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </motion.div>
    </>
  );
}

export default Avatar;


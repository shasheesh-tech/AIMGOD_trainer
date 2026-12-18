import React, { useId, useState } from 'react';

export type AimyState = 'idle' | 'thinking' | 'responding';

interface AimyAvatarProps {
  state?: AimyState;
  size?: number;
  lookOffset?: { x: number; y: number };
  onPoke?: () => void;
  className?: string;
}

/**
 * AIMY — AimGODLabX Personal AI Coach Animated Identity.
 * Glossy, translucent cyan-and-obsidian slime/jelly companion with organic
 * breathing squish/stretch, cursor pupil tracking, hover shine, and click burst.
 */
export const AimyAvatar: React.FC<AimyAvatarProps> = ({
  state = 'idle',
  size = 64,
  lookOffset = { x: 0, y: 0 },
  onPoke,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const [hovered, setHovered] = useState(false);
  const [burstTick, setBurstTick] = useState(0);

  const clampedX = Math.max(-3.6, Math.min(3.6, lookOffset.x));
  const clampedY = Math.max(-2.6, Math.min(2.6, lookOffset.y));

  const stateAnimClass =
    burstTick > 0 && state !== 'thinking'
      ? 'aimy-squish-burst'
      : state === 'thinking'
        ? 'aimy-thinking'
        : state === 'responding'
          ? 'aimy-responding'
          : 'aimy-idle';

  const handleClick = () => {
    setBurstTick((t) => t + 1);
    onPoke?.();
  };

  const haloOpacity =
    state === 'thinking'
      ? 0.48
      : state === 'responding'
        ? 0.52
        : hovered
          ? 0.42
          : 0.28;

  return (
    <button
      type="button"
      onClick={handleClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label={`AIMY AI Coach (${state}) — click to interact`}
      title="AIMY — Interactive AI Coach"
      style={{ width: size, height: size }}
      className={`group relative inline-flex items-center justify-center shrink-0 rounded-xl cursor-pointer select-none focus:outline-none console-focus transition-transform duration-200 hover:scale-105 active:scale-95 ${className}`}
    >
      {/* Ambient translucent cyan subsurface aura */}
      <span
        aria-hidden="true"
        style={{ opacity: haloOpacity }}
        className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(0,240,255,0.65)_0%,rgba(0,240,255,0.16)_50%,transparent_76%)] blur-[7px] transition-opacity duration-300"
      />

      <svg
        key={`${state}-${burstTick}`}
        viewBox="0 0 80 80"
        width={size}
        height={size}
        className={`relative z-10 overflow-visible ${stateAnimClass}`}
      >
        <defs>
          {/* Obsidian-to-translucent-cyan slimy body fill */}
          <radialGradient id={`${uid}_gelBody`} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#1B3C46" stopOpacity="0.92" />
            <stop offset="48%" stopColor="#0A1419" stopOpacity="0.94" />
            <stop offset="82%" stopColor="#041E26" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#00F0FF" stopOpacity="0.62" />
          </radialGradient>

          {/* Outer luminous cyan membrane rim */}
          <linearGradient id={`${uid}_rim`} x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#E6FDFF" stopOpacity="0.95" />
            <stop offset="38%" stopColor="#00F0FF" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#0891B2" stopOpacity="0.7" />
          </linearGradient>

          {/* Wet specular sheen crescent */}
          <linearGradient id={`${uid}_sheen`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.78" />
            <stop offset="55%" stopColor="#A5F3FC" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#00F0FF" stopOpacity="0" />
          </linearGradient>

          {/* Inner floating gel glow */}
          <radialGradient id={`${uid}_core`} cx="50%" cy="62%" r="48%">
            <stop offset="0%" stopColor="#00F0FF" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#00F0FF" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ground contact reflection shadow */}
        <ellipse
          cx="40"
          cy="71"
          rx={state === 'thinking' ? 21 : 19}
          ry="3.6"
          fill="#00F0FF"
          fillOpacity={state === 'thinking' ? 0.24 : 0.14}
        />

        {/* Trailing tiny slime droplet beside AIMY */}
        <circle
          cx="64"
          cy="60"
          r="3.2"
          fill={`url(#${uid}_gelBody)`}
          stroke="#00F0FF"
          strokeOpacity="0.75"
          strokeWidth="1"
          className="aimy-bubble-2"
        />
        <circle cx="63.1" cy="58.9" r="0.9" fill="#FFFFFF" fillOpacity="0.75" className="aimy-bubble-2" />

        {/* Organic liquid jelly silhouette */}
        <path
          d="M40 12 C54 12 64 22 65 37 C66 49 69 57 62 63 C55 68 25 68 18 63 C11 57 14 49 15 37 C16 22 26 12 40 12 Z"
          fill={`url(#${uid}_gelBody)`}
          stroke={`url(#${uid}_rim)`}
          strokeWidth={hovered || state !== 'idle' ? 2.1 : 1.7}
        />

        {/* Subtle inner cyan nucleus luminescence */}
        <ellipse cx="40" cy="48" rx="18" ry="13" fill={`url(#${uid}_core)`} />

        {/* Internal floating gel micro-bubbles */}
        <circle cx="24" cy="52" r="1.9" fill="#7DF9FF" fillOpacity="0.55" className="aimy-bubble-1" />
        <circle cx="55" cy="49" r="1.4" fill="#A5F3FC" fillOpacity="0.5" className="aimy-bubble-2" />

        {/* Glossy liquid specular highlight arc on top-left membrane */}
        <path
          d="M23 28 C25 19 32 15 41 16 C35 19 29 24 27 32 C25 35 21 32 23 28 Z"
          fill={`url(#${uid}_sheen)`}
        />
        <ellipse
          cx="51.5"
          cy="20.5"
          rx="2.6"
          ry="1.2"
          transform="rotate(24 51.5 20.5)"
          fill="#FFFFFF"
          fillOpacity="0.62"
        />

        {/* Interactive Cursor-Tracking Expressive Optics / Eyes */}
        <g
          style={{
            transform: `translate(${clampedX}px, ${clampedY}px)`,
            transition: 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Left glowing eye */}
          <g className={state === 'thinking' ? '' : 'aimy-eye-blink'}>
            <rect
              x="27.5"
              y={state === 'responding' ? 35 : 36}
              width="6.5"
              height={state === 'responding' ? 9 : 7.5}
              rx="3.2"
              fill="#E6FDFF"
            />
            <rect
              x="28.6"
              y={state === 'responding' ? 36.2 : 37}
              width="4.2"
              height="4.6"
              rx="2.1"
              fill="#00F0FF"
              fillOpacity="0.55"
            />
            <circle cx="29.6" cy="38.2" r="1.15" fill="#FFFFFF" />
          </g>

          {/* Right glowing eye */}
          <g className={state === 'thinking' ? '' : 'aimy-eye-blink'}>
            <rect
              x="46"
              y={state === 'responding' ? 35 : 36}
              width="6.5"
              height={state === 'responding' ? 9 : 7.5}
              rx="3.2"
              fill="#E6FDFF"
            />
            <rect
              x="47.1"
              y={state === 'responding' ? 36.2 : 37}
              width="4.2"
              height="4.6"
              rx="2.1"
              fill="#00F0FF"
              fillOpacity="0.55"
            />
            <circle cx="48.1" cy="38.2" r="1.15" fill="#FFFFFF" />
          </g>

          {/* Tiny happy/focused wave mouth cue */}
          {state === 'responding' ? (
            <path
              d="M36 47.5 Q40 51 44 47.5"
              fill="none"
              stroke="#7DF9FF"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          ) : state === 'thinking' ? (
            <circle cx="40" cy="48.5" r="1.6" fill="#00F0FF" fillOpacity="0.85" />
          ) : (
            <path
              d="M37 47.8 Q40 49.4 43 47.8"
              fill="none"
              stroke="#7DF9FF"
              strokeOpacity="0.72"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          )}
        </g>

        {/* Orbiting energy dots when thinking */}
        {state === 'thinking' && (
          <g>
            <circle cx="22" cy="14" r="2.1" fill="#00F0FF" className="aimy-think-dot-1" />
            <circle cx="40" cy="8" r="2.3" fill="#A5F3FC" className="aimy-think-dot-2" />
            <circle cx="58" cy="14" r="2.1" fill="#00F0FF" className="aimy-think-dot-3" />
          </g>
        )}
      </svg>
    </button>
  );
};

export default AimyAvatar;

import React, { useId } from 'react';

interface OperativeAvatarProps {
  size?: number;
  isRegistered?: boolean;
  className?: string;
}

/**
 * Futuristic glowing FPS operative emblem featuring an armored helmet visor
 * and tactical carbine silhouette in a cyan orbital bezel.
 */
export const OperativeAvatar: React.FC<OperativeAvatarProps> = ({
  size = 36,
  isRegistered = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const ringGradId = `op-ring-${uid}`;
  const bgGradId = `op-bg-${uid}`;
  const armorGradId = `op-armor-${uid}`;
  const visorGlowId = `op-visor-${uid}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 select-none ${className}`}
      style={{
        width: size,
        height: size,
        boxShadow: isRegistered
          ? '0 0 18px rgba(0, 240, 255, 0.35), inset 0 0 10px rgba(0, 240, 255, 0.16)'
          : '0 0 12px rgba(0, 240, 255, 0.18), inset 0 0 8px rgba(0, 240, 255, 0.08)',
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="w-full h-full rounded-full overflow-hidden"
      >
        <defs>
          <linearGradient id={bgGradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0E1B24" />
            <stop offset="55%" stopColor="#070B10" />
            <stop offset="100%" stopColor="#030508" />
          </linearGradient>
          <linearGradient id={ringGradId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00F0FF" />
            <stop offset="50%" stopColor="#22D3EE" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#00F0FF" />
          </linearGradient>
          <linearGradient id={armorGradId} x1="16" y1="14" x2="46" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#27323F" />
            <stop offset="55%" stopColor="#161C24" />
            <stop offset="100%" stopColor="#0D1117" />
          </linearGradient>
          <radialGradient id={visorGlowId} cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#67F8FF" />
            <stop offset="65%" stopColor="#00F0FF" />
            <stop offset="100%" stopColor="#0891B2" />
          </radialGradient>
        </defs>

        {/* Backdrop Sphere */}
        <circle cx="32" cy="32" r="30.5" fill={`url(#${bgGradId})`} />

        {/* Subtle Cyan Holographic Aura Behind Operative */}
        <circle
          cx="29"
          cy="28"
          r="18"
          fill="#00F0FF"
          opacity={isRegistered ? 0.14 : 0.08}
        />

        {/* Tactical Shoulder Pauldrons & Chest Rig */}
        <path
          d="M11 60 C11 47 18 40 28 39 L33 39 C42 40 48 46 50 60 Z"
          fill={`url(#${armorGradId})`}
          stroke="#475569"
          strokeWidth="1.1"
        />
        {/* Collar & Tactical Chest Plate Linework */}
        <path
          d="M21 43 L28 48 L36 43 M25 51 L33 51"
          stroke="#00F0FF"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* FPS Tactical Helmet Silhouette */}
        <path
          d="M20 26 C20 16.8 25.4 11.5 31.8 11.5 C38.5 11.5 43.2 16.8 43.2 25.2 L42.4 33.5 C41.8 36.8 38.6 39 32 39.2 C25.2 39 21.6 36.5 20.6 32.8 Z"
          fill={`url(#${armorGradId})`}
          stroke="#64748B"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Helmet Crown Crest */}
        <path
          d="M26 14 L32 12 L37.5 14"
          stroke="#00F0FF"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeOpacity="0.7"
        />
        {/* Glowing Cyan Tactical Visor Slit */}
        <path
          d="M24 23.5 L33.5 24.4 L40.5 23 L39.8 27.6 L33 28.4 L24.6 27.4 Z"
          fill={`url(#${visorGlowId})`}
        />
        <path
          d="M25.5 24.6 L33 25.3"
          stroke="#E0FFFF"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.85"
        />

        {/* Sleek Futuristic Carbine Held Across Ready Position */}
        <g transform="translate(15 41) rotate(-14)">
          {/* Stock */}
          <path d="M0 5 L8 4.2 L8 9 L1.5 10 Z" fill="#1E293B" stroke="#64748B" strokeWidth="0.9" />
          {/* Receiver Body */}
          <rect x="7.5" y="3.5" width="22" height="5.5" rx="1.2" fill="#27323F" stroke="#94A3B8" strokeWidth="0.9" />
          {/* Top Optic / Holographic Sight */}
          <rect x="14" y="0.8" width="7.5" height="2.6" rx="0.7" fill="#0F172A" stroke="#00F0FF" strokeWidth="0.85" />
          <circle cx="17.8" cy="2.1" r="0.9" fill="#00F0FF" />
          {/* Handguard & Cyan Energy Core Slot */}
          <rect x="29.5" y="4.2" width="11" height="4" rx="0.8" fill="#1E293B" stroke="#64748B" strokeWidth="0.9" />
          <line x1="12" y1="6.2" x2="27" y2="6.2" stroke="#00F0FF" strokeWidth="1.2" strokeLinecap="round" opacity="0.9" />
          {/* Barrel & Muzzle Brake */}
          <rect x="40.5" y="5.1" width="7.5" height="2.1" rx="0.6" fill="#94A3B8" />
          <circle cx="48.5" cy="6.1" r="1.4" fill="#00F0FF" opacity="0.85" />
          {/* Magazine + Grip */}
          <path d="M18.5 9 L21 15 L17.6 15.6 L15.4 9 Z" fill="#1E293B" stroke="#64748B" strokeWidth="0.85" />
          <path d="M10.5 9 L9 14.5 L12 14.8 L13.2 9 Z" fill="#0F172A" stroke="#475569" strokeWidth="0.8" />
        </g>

        {/* Outer Cyan Precision Perimeter Ring */}
        <circle
          cx="32"
          cy="32"
          r="30.2"
          stroke={`url(#${ringGradId})`}
          strokeWidth={isRegistered ? 2 : 1.5}
        />
      </svg>
    </div>
  );
};

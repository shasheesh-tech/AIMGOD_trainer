import React, { useId } from 'react';

interface AimGodMarkProps {
  size?: number;
  animated?: boolean;
  className?: string;
}

/**
 * Hexagon-Free 3D-Faceted AimGOD 'A' Emblem:
 * Sculpted metallic two-tone bevels (bright chrome left facet, gunmetal slate right facet),
 * illuminated cyan rim highlights, and a luminous plasma core bridge.
 */
export const AimGodMark: React.FC<AimGodMarkProps> = ({
  size = 36,
  animated = false,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const leftMetalId = `agLeft${uid}`;
  const rightMetalId = `agRight${uid}`;
  const bridgeGradId = `agBridge${uid}`;
  const auraGradId = `agAura${uid}`;
  const rimGradId = `agRim${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 overflow-visible ${className}`}
    >
      <defs>
        {/* Left wing: bright brushed titanium-chrome highlight */}
        <linearGradient id={leftMetalId} x1="16" y1="8" x2="42" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>

        {/* Right wing: shadowed metallic slate bevel for 3D chisel depth */}
        <linearGradient id={rightMetalId} x1="40" y1="8" x2="66" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#CBD5E1" />
          <stop offset="45%" stopColor="#64748B" />
          <stop offset="100%" stopColor="#1E293B" />
        </linearGradient>

        {/* Crossbar: plasma light-blue / cyan energy bridge */}
        <linearGradient id={bridgeGradId} x1="24" y1="46" x2="56" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0891B2" />
          <stop offset="50%" stopColor="#8AEBFF" />
          <stop offset="100%" stopColor="#0891B2" />
        </linearGradient>

        {/* Rim highlight along outer flanks */}
        <linearGradient id={rimGradId} x1="40" y1="6" x2="40" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F9FF" />
          <stop offset="45%" stopColor="#22D3EE" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#0E7490" stopOpacity="0.35" />
        </linearGradient>

        {/* Soft ambient cyan aura behind 'A' */}
        <radialGradient id={auraGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#8AEBFF" stopOpacity="0.48" />
          <stop offset="52%" stopColor="#22D3EE" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ambient plasma glow halo behind the 'A' */}
      <circle
        cx="40"
        cy="42"
        r="34"
        fill={`url(#${auraGradId})`}
        className={animated ? 'ag-mark-halo' : ''}
      />

      {/* Sculpted 3D 'A' silhouette (no outer container/hexagon) */}
      <g className={animated ? 'ag-mark-apex' : ''}>
        {/* Left illuminated metallic flank */}
        <path
          d="M40 7L12.5 70H25.5L40 34.5V7Z"
          fill={`url(#${leftMetalId})`}
        />

        {/* Right beveled slate flank */}
        <path
          d="M40 7L67.5 70H54.5L40 34.5V7Z"
          fill={`url(#${rightMetalId})`}
        />

        {/* Inner apex shadow cut */}
        <path
          d="M40 24L31.5 47.5L40 42.5L48.5 47.5L40 24Z"
          fill="#090F11"
          fillOpacity="0.82"
        />

        {/* Luminous chevron plasma crossbar */}
        <path
          d="M23.5 50.5L40 43.2L56.5 50.5L52.8 57.5L40 52L27.2 57.5L23.5 50.5Z"
          fill={`url(#${bridgeGradId})`}
        />

        {/* Razor specular cyan rim outline on outer 'A' slopes */}
        <path
          d="M40 7L12.5 70H25.5L31.5 55.5L40 52L48.5 55.5L54.5 70H67.5L40 7Z"
          stroke={`url(#${rimGradId})`}
          strokeWidth="1.25"
          strokeLinejoin="round"
        />

        {/* Crisp center ridge specular line */}
        <line
          x1="40"
          y1="8"
          x2="40"
          y2="25"
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeOpacity="0.85"
          strokeLinecap="round"
        />
      </g>

      {/* Shining focal zeroing spark */}
      <circle
        cx="40"
        cy="38.5"
        r="6"
        fill={`url(#${auraGradId})`}
        className={animated ? 'ag-mark-halo' : ''}
      />
      <circle
        cx="40"
        cy="38.5"
        r="2.4"
        fill="#8AEBFF"
        className={animated ? 'ag-mark-core' : ''}
      />
      <circle cx="40" cy="38.5" r="1" fill="#FFFFFF" />
    </svg>
  );
};

interface AimGodLogoProps {
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  showSubtitle?: boolean;
  subtitle?: string;
  className?: string;
}

/**
 * Horizontal AimGOD Brand Lockup (Hexagon-Free 3D 'A' Emblem + Typography Wordmark).
 */
export const AimGodLogo: React.FC<AimGodLogoProps> = ({
  size = 'md',
  animated = false,
  showSubtitle = true,
  subtitle = '3D PRECISION PLATFORM',
  className = '',
}) => {
  const iconSize = size === 'sm' ? 32 : size === 'lg' ? 54 : 40;
  const wordSizeClass =
    size === 'sm'
      ? 'text-base tracking-[0.12em]'
      : size === 'lg'
        ? 'text-2xl sm:text-3xl tracking-[0.16em]'
        : 'text-lg tracking-[0.14em]';

  const tagClass = size === 'lg' ? 'px-2 py-0.5 text-[10px]' : 'px-1.5 py-0.5 text-[9px]';

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <div className="relative flex items-center justify-center drop-shadow-[0_0_10px_rgba(34,211,238,0.4)]">
        <AimGodMark size={iconSize} animated={animated} />
      </div>

      <div className="min-w-0 text-left">
        <div className="flex items-center gap-2">
          <span className={`font-display font-black uppercase leading-none ${wordSizeClass}`}>
            <span className="title-chrome">AIM</span>
            <span className="title-cyan-chrome">GOD</span>
          </span>
          <span
            className={`rounded border border-console-cyan/40 bg-[#090F11]/90 font-mono font-bold uppercase tracking-[0.18em] text-console-cyan ${tagClass}`}
          >
            LABX
          </span>
        </div>
        {showSubtitle && (
          <p className="mt-1 text-[10px] font-mono uppercase tracking-[0.24em] text-console-text/75 truncate">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
};

import React, { useId } from 'react';
import { ArenaTheme, TargetShape } from '../../types';
import {
  ARENA_THEMES,
  ArenaThemeDefinition,
  getArenaThemeDefinition,
} from '../../engine/arenas';

export { ARENA_THEMES, getArenaThemeDefinition as getArenaThemeSpec };
export type { ArenaThemeDefinition as ArenaThemeVisualSpec };

export interface TargetShapeSpec {
  id: TargetShape;
  label: string;
  geometryType: string;
  desc: string;
}

export const TARGET_SHAPE_SPECS: TargetShapeSpec[] = [
  {
    id: 'sphere',
    label: 'Sphere',
    geometryType: '3D Volumetric Orb',
    desc: 'Classic omnidirectional FPS hitbox silhouette.',
  },
  {
    id: 'box',
    label: 'Cube',
    geometryType: '3D Faceted Block',
    desc: 'Crisp planar edges for clean edge alignment.',
  },
  {
    id: 'cylinder',
    label: 'Disc',
    geometryType: 'Low-Profile Plate',
    desc: 'Flat shooting-range plate with clean depth read.',
  },
  {
    id: 'torus',
    label: 'Ring',
    geometryType: '3D Hollow Torus',
    desc: 'Open-center ring profile for precision tracking.',
  },
  {
    id: 'diamond',
    label: 'Diamond',
    geometryType: 'Octahedral Crystal',
    desc: 'Sharp angular vertices for rapid center acquisition.',
  },
  {
    id: 'triangle',
    label: 'Tri',
    geometryType: 'Triangular Prism',
    desc: 'Geometric wedge profile for varied hitbox reading.',
  },
  {
    id: 'custom',
    label: 'Custom PNG',
    geometryType: 'Uploaded Image Plane',
    desc: 'Use any transparent PNG sprite or custom target decal.',
  },
];

export function getTargetShapeSpec(id: TargetShape): TargetShapeSpec {
  return TARGET_SHAPE_SPECS.find((s) => s.id === id) ?? TARGET_SHAPE_SPECS[0];
}

/**
 * Crisp SVG preview of a 3D target shape (or custom PNG thumbnail when uploaded).
 * Sanitizes React useId() colons so CSS url(#...) gradient references always resolve.
 */
export const TargetShapePreviewGraphic: React.FC<{
  shape: TargetShape;
  sizePx?: number;
  customUrl?: string;
  targetColor?: string;
  lightBg?: boolean;
  active?: boolean;
  interactive?: boolean;
}> = React.memo(({ shape, sizePx = 44, customUrl, targetColor, lightBg = false, active = false, interactive = true }) => {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradId = `tgtGrad${lightBg ? 'L' : 'D'}${rawId}`;
  const hasCustomColor = Boolean(targetColor && /^#[0-9a-fA-F]{6}$/.test(targetColor));
  const isDarkCustom = Boolean(
    hasCustomColor &&
      targetColor &&
      parseInt(targetColor.slice(1, 3), 16) * 0.2126 +
        parseInt(targetColor.slice(3, 5), 16) * 0.7152 +
        parseInt(targetColor.slice(5, 7), 16) * 0.0722 <
        42
  );
  const stroke = isDarkCustom
    ? '#cbd5e1'
    : hasCustomColor
      ? targetColor
      : active && !lightBg
        ? '#00F0FF'
        : lightBg
          ? '#0f172a'
          : '#E4E2E3';
  const fillLight = hasCustomColor ? targetColor : lightBg ? 'rgba(15, 23, 42, 0.25)' : active ? 'rgba(0, 240, 255, 0.35)' : 'rgba(190, 199, 215, 0.35)';
  const fillMid = hasCustomColor ? targetColor : lightBg ? 'rgba(30, 41, 59, 0.45)' : active ? 'rgba(56, 189, 248, 0.28)' : 'rgba(143, 145, 150, 0.25)';
  const motionClass = interactive
    ? active
      ? 'symbol-shape-hover symbol-active-float'
      : 'symbol-shape-hover'
    : '';

  if (shape === 'custom' && customUrl) {
    return (
      <img
        src={customUrl}
        alt="Custom target"
        style={{ width: sizePx, height: sizePx }}
        className={`object-contain drop-shadow ${motionClass}`}
      />
    );
  }

  return (
    <svg
      width={sizePx}
      height={sizePx}
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={`shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)] ${motionClass}`}
    >
      <defs>
        <radialGradient id={gradId} cx="35%" cy="32%" r="65%">
          <stop offset="0%" stopColor={hasCustomColor ? '#ffffff' : lightBg ? '#475569' : '#f1f5f9'} />
          <stop offset="55%" stopColor={hasCustomColor ? targetColor : lightBg ? '#1e293b' : '#94a3b8'} />
          <stop offset="100%" stopColor={hasCustomColor ? '#0f172a' : lightBg ? '#0f172a' : '#334155'} />
        </radialGradient>
      </defs>

      {shape === 'sphere' && (
        <circle
          cx="24"
          cy="24"
          r="17"
          fill={`url(#${gradId})`}
          stroke={stroke}
          strokeWidth="1.5"
        />
      )}

      {shape === 'box' && (
        <g>
          <polygon
            points="24,7 39,15 24,23 9,15"
            fill={fillLight}
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <polygon
            points="9,15 24,23 24,41 9,33"
            fill={fillMid}
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <polygon
            points="39,15 24,23 24,41 39,33"
            fill={`url(#${gradId})`}
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {shape === 'cylinder' && (
        <g>
          <circle
            cx="24"
            cy="24"
            r="17"
            fill={`url(#${gradId})`}
            stroke={stroke}
            strokeWidth="1.5"
          />
          <circle
            cx="24"
            cy="24"
            r="10.5"
            fill="none"
            stroke={stroke}
            strokeOpacity="0.65"
            strokeWidth="1.3"
          />
          <circle cx="24" cy="24" r="3.5" fill={stroke} />
        </g>
      )}

      {shape === 'torus' && (
        <circle
          cx="24"
          cy="24"
          r="13.5"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="7"
        />
      )}

      {shape === 'diamond' && (
        <g>
          <polygon
            points="24,5 40,24 24,43 8,24"
            fill={`url(#${gradId})`}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <line
            x1="24"
            y1="5"
            x2="24"
            y2="43"
            stroke={stroke}
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <line
            x1="8"
            y1="24"
            x2="40"
            y2="24"
            stroke={stroke}
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
        </g>
      )}

      {shape === 'triangle' && (
        <polygon
          points="24,7 41,38 7,38"
          fill={`url(#${gradId})`}
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      )}

      {shape === 'custom' && (
        <g>
          <rect
            x="9"
            y="9"
            width="30"
            height="30"
            rx="5"
            fill={fillMid}
            stroke={stroke}
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
          <path d="M16 30 L22 22 L27 27 L31 23 L35 30 Z" fill={stroke} fillOpacity="0.85" />
          <circle cx="19" cy="17" r="2.3" fill={stroke} />
        </g>
      )}
    </svg>
  );
});

/**
 * Displays the real rendered WebP preview for any 3D Arena Theme,
 * optionally overlaying the active crosshair reticle or custom target badge.
 */
export const ArenaViewportPreview: React.FC<{
  theme: ArenaThemeDefinition | ArenaTheme;
  targetShape?: TargetShape;
  targetColor?: string;
  customTargetUrl?: string;
  heightClass?: string;
  children?: React.ReactNode;
}> = React.memo(({ theme, targetShape, targetColor, customTargetUrl, heightClass = 'h-36', children }) => {
  const spec = typeof theme === 'string' ? getArenaThemeDefinition(theme) : theme;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-md border ${
        spec.isLightBackdrop ? 'border-[#94a3b8]/65' : 'border-[#35383E]/90'
      } bg-[#06080d] ${heightClass}`}
    >
      <img
        src={spec.previewPng}
        alt={`${spec.label} 3D shooting bay`}
        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        loading="lazy"
        decoding="async"
      />

      {/* Subtle edge vignette so overlaid HUD labels stay crisp */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, transparent 45%, rgba(4, 6, 10, 0.42) 100%)',
        }}
      />

      {/* Optional live target shape & color overlay */}
      <div className="relative z-10 w-full h-full flex items-center justify-center">
        {targetShape && (targetShape !== 'sphere' || Boolean(targetColor)) && (
          <div className="pointer-events-none -mt-3 opacity-95">
            <TargetShapePreviewGraphic
              shape={targetShape}
              sizePx={30}
              targetColor={targetColor}
              customUrl={customTargetUrl}
              lightBg={spec.isLightBackdrop}
            />
          </div>
        )}
        {children}
      </div>
    </div>
  );
});

import React from 'react';
import {
  CROSSHAIR_SIZE_MAX_PX,
  CROSSHAIR_SIZE_MIN_PX,
  CROSSHAIR_SIZE_PRESETS,
  CrosshairSize,
  CrosshairStyle,
  DEFAULT_CROSSHAIR_COLOR,
  DEFAULT_CROSSHAIR_SIZE,
  DEFAULT_CROSSHAIR_SIZE_PX,
  SessionConfig,
} from '../types';

export function clampCrosshairSizePx(px: number): number {
  const safe = Number.isFinite(px) ? px : DEFAULT_CROSSHAIR_SIZE_PX;
  const clamped = Math.max(CROSSHAIR_SIZE_MIN_PX, Math.min(CROSSHAIR_SIZE_MAX_PX, safe));
  // Snap to nearest even integer so (size / 2) hotspot sits on exact center pixel
  return Math.max(CROSSHAIR_SIZE_MIN_PX, Math.min(CROSSHAIR_SIZE_MAX_PX, Math.round(clamped / 2) * 2));
}

export function getEffectiveCrosshairSizePx(
  config?: Pick<SessionConfig, 'crosshairSize' | 'crosshairSizePx'>
): number {
  if (!config) return DEFAULT_CROSSHAIR_SIZE_PX;
  const preset: CrosshairSize = config.crosshairSize ?? DEFAULT_CROSSHAIR_SIZE;
  if (preset === 'custom') {
    return clampCrosshairSizePx(config.crosshairSizePx ?? DEFAULT_CROSSHAIR_SIZE_PX);
  }
  return CROSSHAIR_SIZE_PRESETS[preset];
}

export interface CrosshairOption {
  id: CrosshairStyle;
  label: string;
  desc: string;
}

export const CROSSHAIR_OPTIONS: CrosshairOption[] = [
  { id: 'dot', label: 'Dot', desc: 'Center point' },
  { id: 'plus', label: 'Plus', desc: 'Cross with center dot' },
  { id: 'diamond', label: 'Diamond', desc: 'Hollow 4-point frame' },
  { id: 'open_plus', label: 'Open Plus', desc: 'Tight open center' },
  { id: 'plus_no_center', label: 'Plus Without Center', desc: 'Wide center gap' },
];

export function getCrosshairLabel(style: CrosshairStyle): string {
  return CROSSHAIR_OPTIONS.find((o) => o.id === style)?.label ?? 'Plus';
}

/**
 * Shared SVG body on a 32x32 grid with exact center at (16, 16).
 * Dark outer outline ensures crisp visibility on both Void Space and Arctic White.
 */
function buildCrosshairSvgInner(style: CrosshairStyle, color: string): string {
  const outline = '#06070a';

  switch (style) {
    case 'dot':
      return `<circle cx="16" cy="16" r="3.4" fill="${outline}"/><circle cx="16" cy="16" r="2.3" fill="${color}"/>`;

    case 'plus':
      return [
        `<line x1="16" y1="6" x2="16" y2="26" stroke="${outline}" stroke-width="3.8" stroke-linecap="round"/>`,
        `<line x1="6" y1="16" x2="26" y2="16" stroke="${outline}" stroke-width="3.8" stroke-linecap="round"/>`,
        `<line x1="16" y1="6" x2="16" y2="26" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`,
        `<line x1="6" y1="16" x2="26" y2="16" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`,
        `<circle cx="16" cy="16" r="2.2" fill="${color}"/>`,
      ].join('');

    case 'diamond':
      return [
        `<polygon points="16,6 26,16 16,26 6,16" fill="none" stroke="${outline}" stroke-width="3.8" stroke-linejoin="round"/>`,
        `<polygon points="16,6 26,16 16,26 6,16" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>`,
      ].join('');

    case 'open_plus':
      // Tight 4px center opening (arms reach 14 and 18) with thicker classic arms
      return [
        `<line x1="16" y1="6" x2="16" y2="13.5" stroke="${outline}" stroke-width="4" stroke-linecap="butt"/>`,
        `<line x1="16" y1="18.5" x2="16" y2="26" stroke="${outline}" stroke-width="4" stroke-linecap="butt"/>`,
        `<line x1="6" y1="16" x2="13.5" y2="16" stroke="${outline}" stroke-width="4" stroke-linecap="butt"/>`,
        `<line x1="18.5" y1="16" x2="26" y2="16" stroke="${outline}" stroke-width="4" stroke-linecap="butt"/>`,
        `<line x1="16" y1="6" x2="16" y2="13.5" stroke="${color}" stroke-width="2" stroke-linecap="butt"/>`,
        `<line x1="16" y1="18.5" x2="16" y2="26" stroke="${color}" stroke-width="2" stroke-linecap="butt"/>`,
        `<line x1="6" y1="16" x2="13.5" y2="16" stroke="${color}" stroke-width="2" stroke-linecap="butt"/>`,
        `<line x1="18.5" y1="16" x2="26" y2="16" stroke="${color}" stroke-width="2" stroke-linecap="butt"/>`,
      ].join('');

    case 'plus_no_center':
      // Wide 12px center gap (arms 4..10 and 22..28) with crisp slim arms and no center dot
      return [
        `<line x1="16" y1="4" x2="16" y2="10" stroke="${outline}" stroke-width="3.6" stroke-linecap="round"/>`,
        `<line x1="16" y1="22" x2="16" y2="28" stroke="${outline}" stroke-width="3.6" stroke-linecap="round"/>`,
        `<line x1="4" y1="16" x2="10" y2="16" stroke="${outline}" stroke-width="3.6" stroke-linecap="round"/>`,
        `<line x1="22" y1="16" x2="28" y2="16" stroke="${outline}" stroke-width="3.6" stroke-linecap="round"/>`,
        `<line x1="16" y1="4" x2="16" y2="10" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`,
        `<line x1="16" y1="22" x2="16" y2="28" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`,
        `<line x1="4" y1="16" x2="10" y2="16" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`,
        `<line x1="22" y1="16" x2="28" y2="16" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`,
      ].join('');
  }
}

const CURSOR_CSS_CACHE: Record<string, string> = {};

/**
 * Returns a CSS `cursor` value centered at exact hotspot (half, half)
 * so the crosshair's visual center matches the exact raycast aiming point
 * across all crosshair styles, custom sizes, and custom PNG reticles.
 */
export function getCrosshairCursorCss(
  style: CrosshairStyle = 'plus',
  sizePx: number = DEFAULT_CROSSHAIR_SIZE_PX,
  customUrl?: string,
  color: string = DEFAULT_CROSSHAIR_COLOR
): string {
  const clampedPx = clampCrosshairSizePx(sizePx);
  const hotspot = Math.floor(clampedPx / 2);
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : DEFAULT_CROSSHAIR_COLOR;
  const cacheKey = `${style}:${clampedPx}:${safeColor}:${customUrl ?? ''}`;
  const cached = CURSOR_CSS_CACHE[cacheKey];
  if (cached) return cached;

  let svg: string;
  if (customUrl) {
    const safeHref = customUrl.replace(/"/g, '&quot;');
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${clampedPx}" height="${clampedPx}" viewBox="0 0 ${clampedPx} ${clampedPx}"><image href="${safeHref}" x="0" y="0" width="${clampedPx}" height="${clampedPx}" preserveAspectRatio="xMidYMid meet"/></svg>`;
  } else {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${clampedPx}" height="${clampedPx}" viewBox="0 0 32 32">${buildCrosshairSvgInner(
      style,
      safeColor
    )}</svg>`;
  }
  const css = `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotspot} ${hotspot}, crosshair`;
  CURSOR_CSS_CACHE[cacheKey] = css;
  return css;
}

interface CrosshairPreviewProps {
  style: CrosshairStyle;
  size?: number;
  active?: boolean;
  interactive?: boolean;
  customUrl?: string;
  color?: string;
}

export const CrosshairPreview: React.FC<CrosshairPreviewProps> = ({
  style,
  size = 32,
  active = false,
  interactive = true,
  customUrl,
  color: customColor,
}) => {
  const color = active ? (customColor || DEFAULT_CROSSHAIR_COLOR) : '#CBD5E1';
  const motionClass = interactive
    ? active
      ? 'symbol-spin-hover symbol-reticle-live'
      : 'symbol-spin-hover opacity-85 group-hover:opacity-100'
    : '';

  if (customUrl) {
    return (
      <img
        src={customUrl}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`shrink-0 object-contain ${motionClass}`}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={`shrink-0 ${motionClass}`}
      dangerouslySetInnerHTML={{ __html: buildCrosshairSvgInner(style, color) }}
    />
  );
};

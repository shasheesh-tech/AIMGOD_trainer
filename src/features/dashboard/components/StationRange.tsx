import React from 'react';
import { ChevronRight, Maximize2, Sliders, Upload } from 'lucide-react';
import {
  CROSSHAIR_SIZE_MAX_PX,
  CROSSHAIR_SIZE_MIN_PX,
  CROSSHAIR_SIZE_PRESETS,
  CrosshairSize,
  CUSTOM_SIZE_DEFAULT_MM,
  CUSTOM_SIZE_MAX_MM,
  CUSTOM_SIZE_MIN_MM,
  DEFAULT_CROSSHAIR_COLOR,
  DEFAULT_CROSSHAIR_SIZE,
  DEFAULT_CROSSHAIR_SIZE_PX,
  DEFAULT_FPS_SENSITIVITY,
  DEFAULT_TARGET_COLOR,
  FPS_SENSITIVITY_MAX,
  FPS_SENSITIVITY_MIN,
  FPS_SENSITIVITY_STEP,
  clampFpsSensitivity,
  MM_TO_SCENE,
  SessionConfig,
  SIZE_PRESETS,
  TargetSize,
  VISUAL_COLOR_PRESETS,
} from '../../../types';
import {
  CROSSHAIR_OPTIONS,
  CrosshairPreview,
  getCrosshairLabel,
  getEffectiveCrosshairSizePx,
} from '../../../utils/crosshair';
import { Button } from '../../../components/ui/Button';
import { BracketChip } from '../../../components/ui/BracketChip';
import { InstrumentPanel } from '../../../components/ui/InstrumentPanel';
import { StyledTooltip } from '../../../components/ui/StyledTooltip';
import { evaluateRankedEligibility } from '../../../engine/ranked';
import {
  ARENA_THEMES,
  ArenaViewportPreview,
  getArenaThemeSpec,
  getTargetShapeSpec,
  TARGET_SHAPE_SPECS,
  TargetShapePreviewGraphic,
} from '../ArenaVisualMetadata';
import { StationHeader } from './StationHeader';

interface StationRangeProps {
  config: SessionConfig;
  customFilePreview: string | null;
  effectiveDiameterMm: number;
  previewPx: number;
  onUpdateConfig: (partial: Partial<SessionConfig>) => void;
  onOpenGallery: (gallery: 'environment' | 'target' | 'crosshair') => void;
  onUploadCustomPng: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

const PRESET_SIZES: { id: Exclude<TargetSize, 'custom'>; label: string; desc?: string }[] = [
  { id: 'small', label: 'Small', desc: `${SIZE_PRESETS.small}mm` },
  { id: 'medium', label: 'Standard' },
  { id: 'large', label: 'Large', desc: `${SIZE_PRESETS.large}mm` },
];

const CROSSHAIR_PRESET_SIZES: { id: Exclude<CrosshairSize, 'custom'>; label: string; desc: string }[] = [
  { id: 'small', label: 'Small', desc: `${CROSSHAIR_SIZE_PRESETS.small}px` },
  { id: 'medium', label: 'Medium', desc: `${CROSSHAIR_SIZE_PRESETS.medium}px` },
  { id: 'large', label: 'Large', desc: `${CROSSHAIR_SIZE_PRESETS.large}px` },
];

/**
 * Station 03 — Range Calibration.
 * Cinematic Environment showcase with full untruncated 10-range filmstrip, paired below/beside
 * with dedicated Target Geometry & Aiming Reticle calibration instruments and full labels.
 */
export const StationRange: React.FC<StationRangeProps> = React.memo(({
  config,
  customFilePreview,
  effectiveDiameterMm,
  previewPx,
  onUpdateConfig,
  onOpenGallery,
  onUploadCustomPng,
}) => {
  const activeThemeSpec = getArenaThemeSpec(config.arenaTheme);
  const activeShapeSpec = getTargetShapeSpec(config.targetShape);
  const activeCrosshair = CROSSHAIR_OPTIONS.find((o) => o.id === config.crosshair);
  const activeCrosshairSize: CrosshairSize = config.crosshairSize ?? DEFAULT_CROSSHAIR_SIZE;
  const effectiveCrosshairPx = getEffectiveCrosshairSizePx(config);
  const activeTargetColor = config.targetColor ?? DEFAULT_TARGET_COLOR;
  const activeCrosshairColor = config.crosshairColor ?? DEFAULT_CROSSHAIR_COLOR;
  const activeFpsSensitivity = config.fpsSensitivity ?? DEFAULT_FPS_SENSITIVITY;
  const rankedReport = evaluateRankedEligibility(config, false);

  return (
    <InstrumentPanel variant="surface" className="overflow-hidden">
      <StationHeader
        eyebrow="03 / RANGE CALIBRATION"
        title="Environment, Target & Aiming Reticle"
        description="Select a 3D shooting bay, calibrate target hitbox diameter and geometry, and align your reticle."
        statusLabel="ARENA"
        statusValue={activeThemeSpec.label}
      />

      <div className="p-5 space-y-5">
        {/* ── SECTION A: CINEMATIC 3D ENVIRONMENT BAY + FULL-LABEL 10-RANGE FILMSTRIP ── */}
        <section
          aria-label="Arena Environment"
          className="p-4 rounded-md lab-surface-hairline space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-lab-rule">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-console-cyan">
                3D Environment
              </div>
              <h3 className="font-display font-bold text-base uppercase tracking-wide text-lab-peak">
                Arena Background &amp; Lighting Bay
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-xs font-mono text-lab-label">
                {activeThemeSpec.archetypeLabel} &middot; {activeThemeSpec.lightingProfile}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpenGallery('environment')}
                className="whitespace-nowrap shrink-0"
              >
                {ARENA_THEMES.length} Ranges
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Cinematic Viewport Bay */}
            <div className="lg:col-span-5">
              <button
                type="button"
                onClick={() => onOpenGallery('environment')}
                className="group relative w-full h-full min-h-[210px] text-left rounded-md overflow-hidden console-focus cursor-pointer"
              >
                <ArenaViewportPreview
                  theme={activeThemeSpec}
                  targetShape={config.targetShape}
                  targetColor={activeTargetColor}
                  customTargetUrl={config.customTargetUrl}
                  heightClass="h-full min-h-[210px]"
                >
                  <div className="pointer-events-none -mt-3 absolute flex items-center justify-center">
                    <CrosshairPreview
                      style={config.crosshair}
                      size={Math.max(12, Math.min(48, Math.round(effectiveCrosshairPx * 0.78)))}
                      active
                      interactive={false}
                      customUrl={config.customCrosshairUrl}
                      color={activeCrosshairColor}
                    />
                  </div>

                  <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-lab-void/92 border border-lab-bevel">
                    <span className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
                    <span className="text-[11px] font-mono uppercase tracking-wider text-lab-peak">
                      {activeThemeSpec.label}
                    </span>
                  </div>

                  <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-sm bg-lab-chassis/95 border border-lab-bevel text-[11px] font-mono uppercase tracking-wider text-lab-peak group-hover:bg-lab-peak group-hover:text-lab-void transition-colors flex items-center gap-1">
                    <span>Full 3D Gallery</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </ArenaViewportPreview>
              </button>
            </div>

            {/* 10-Theme Selector Strip with FULL UNTRUNCATED Titles */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-5 gap-2">
              {ARENA_THEMES.map((t) => {
                const sel = config.arenaTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateConfig({ arenaTheme: t.id })}
                    aria-pressed={sel}
                    className={`group lock-on-card apple-hover rounded-sm border overflow-hidden text-left cursor-pointer flex flex-col console-focus ${
                      sel
                        ? 'apple-tab-shiny'
                        : 'border-lab-rule bg-lab-void hover:border-lab-bevel'
                    }`}
                  >
                    <div className="relative h-14 w-full overflow-hidden bg-lab-void">
                      <img
                        src={t.previewPng}
                        alt={t.label}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                      />
                      {sel && (
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-console-cyan" />
                      )}
                    </div>
                    <div className="p-2 flex-1 flex items-center">
                      <span
                        className={`text-[11px] font-sans font-medium leading-tight ${
                          sel ? 'text-lab-peak font-semibold' : 'text-lab-ink/85'
                        }`}
                      >
                        {t.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── SECTION B: CALIBRATION INSTRUMENTS (TARGET GEOMETRY + AIMING RETICLE) ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {/* Instrument 1: Target Geometry & Scale */}
          <section
            aria-label="Target Geometry and Scale"
            className="p-4 rounded-md lab-surface-hairline flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-lab-rule">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-console-cyan">
                  Mesh &amp; Scale
                </div>
                <h3 className="font-display font-bold text-base uppercase tracking-wide text-lab-peak">
                  Target Geometry
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <BracketChip tone="ok">Ranked Eligible</BracketChip>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenGallery('target')}
                  className="whitespace-nowrap shrink-0"
                >
                  Shape Studio
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-stretch gap-3">
                <button
                  type="button"
                  onClick={() => onOpenGallery('target')}
                  className="group interactive-tile w-28 shrink-0 rounded-sm console-well hover:border-console-cyan/60 flex flex-col items-center justify-center p-2.5 cursor-pointer console-focus"
                >
                  <div className="w-12 h-12 flex items-center justify-center">
                    <TargetShapePreviewGraphic
                      shape={config.targetShape}
                      sizePx={Math.min(48, previewPx)}
                      targetColor={activeTargetColor}
                      customUrl={customFilePreview ?? undefined}
                      active
                    />
                  </div>
                  <span className="mt-1.5 font-mono font-semibold text-[11px] uppercase text-lab-peak text-center leading-tight">
                    {activeShapeSpec.label}
                  </span>
                </button>

                <div className="flex-1 min-w-0 p-3 rounded-sm console-well flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-lab-label flex items-center gap-1">
                      <Maximize2 className="w-3.5 h-3.5 text-lab-label shrink-0" />
                      <span>Diameter</span>
                      <StyledTooltip
                        label="Virtual Target Diameter"
                        content={`Controls hitbox diameter inside the 3D arena (1 virtual mm = 0.003 scene units). Ranked Standard requires ${rankedReport.standardDiameterMm}mm for the selected drill.`}
                      />
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded-sm border ${
                        rankedReport.activeDiameterMm === rankedReport.standardDiameterMm
                          ? 'border-signal-ok/40 text-signal-ok bg-signal-ok/10'
                          : 'border-signal-warn/40 text-signal-warn bg-signal-warn/10'
                      }`}>
                        {rankedReport.activeDiameterMm === rankedReport.standardDiameterMm ? 'Ranked' : 'Unranked'}
                      </span>
                      <span className="font-mono font-bold text-sm text-lab-peak tabular-nums">
                        {effectiveDiameterMm}mm
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      min={CUSTOM_SIZE_MIN_MM}
                      max={CUSTOM_SIZE_MAX_MM}
                      step={5}
                      value={effectiveDiameterMm}
                      onChange={(e) =>
                        onUpdateConfig({ targetSize: 'custom', customSizeMm: Number(e.target.value) })
                      }
                      aria-label="Virtual target diameter"
                      className="flex-1 min-w-0 h-1.5 rounded-full appearance-none cursor-pointer bg-lab-bevel [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-lab-peak [&::-webkit-slider-thumb]:cursor-pointer console-focus"
                    />
                    <span className="text-[11px] font-mono text-lab-label tabular-nums shrink-0">
                      {((effectiveDiameterMm / 2) * MM_TO_SCENE).toFixed(2)}u
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {PRESET_SIZES.map((s) => {
                  const sel = config.targetSize === s.id;
                  const presetMm = s.id === 'medium' ? rankedReport.standardDiameterMm : SIZE_PRESETS[s.id];
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        onUpdateConfig({ targetSize: s.id, customSizeMm: presetMm })
                      }
                      aria-pressed={sel}
                      className={`lock-on-card tactile-press py-2 px-1.5 rounded-sm border text-center cursor-pointer console-focus ${
                        sel
                          ? 'bg-lab-chassis border-lab-peak text-lab-peak'
                          : 'bg-lab-void border-lab-rule text-lab-ink hover:border-lab-bevel'
                      }`}
                    >
                      <div className="font-mono font-semibold text-xs">{s.label}</div>
                      <div className="text-[11px] font-mono text-lab-label tabular-nums">{presetMm}mm</div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      targetSize: 'custom',
                      customSizeMm: config.customSizeMm ?? CUSTOM_SIZE_DEFAULT_MM,
                    })
                  }
                  aria-pressed={config.targetSize === 'custom'}
                  className={`group lock-on-card tactile-press py-2 px-1.5 rounded-sm border text-center cursor-pointer flex flex-col items-center justify-center console-focus ${
                    config.targetSize === 'custom'
                      ? 'bg-lab-chassis border-lab-peak text-lab-peak'
                      : 'bg-lab-void border-lab-rule text-lab-ink hover:border-lab-bevel'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5 mb-0.5" />
                  <div className="font-mono font-semibold text-xs">Custom</div>
                </button>
              </div>
            </div>

            {/* 7 Sample Target Shapes — full untruncated labels */}
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {TARGET_SHAPE_SPECS.map((sp) => {
                const sel = config.targetShape === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => onUpdateConfig({ targetShape: sp.id })}
                    aria-pressed={sel}
                    aria-label={`${sp.label}: ${sp.desc}`}
                    className={`group lock-on-card interactive-tile py-2 px-1 rounded-sm border flex flex-col items-center gap-1.5 cursor-pointer console-focus ${
                      sel
                        ? 'bg-lab-chassis border-lab-peak'
                        : 'bg-lab-void border-lab-rule hover:border-lab-bevel'
                    }`}
                  >
                    <TargetShapePreviewGraphic
                      shape={sp.id}
                      sizePx={20}
                      targetColor={activeTargetColor}
                      customUrl={sp.id === 'custom' ? customFilePreview ?? undefined : undefined}
                      active={sel}
                    />
                    <span
                      className={`text-[11px] font-mono leading-tight text-center ${
                        sel ? 'text-console-cyan font-semibold' : 'text-lab-ink/85'
                      }`}
                    >
                      {sp.id === 'custom' ? 'PNG' : sp.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Target Color Picker + Live Background Contrast Preview */}
            <div className="p-3 rounded-sm console-well space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
                  Target Color <span className="text-signal-ok">(Ranked Eligible)</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {VISUAL_COLOR_PRESETS.map((c) => {
                    const sel = activeTargetColor.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={`rng-tc-${c.id}`}
                        type="button"
                        onClick={() => onUpdateConfig({ targetColor: c.hex })}
                        aria-label={`Target color: ${c.label}`}
                        title={c.label}
                        className={`w-5 h-5 rounded-full border cursor-pointer transition-transform console-focus ${
                          sel ? 'border-white scale-110 ring-1 ring-console-cyan' : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                  <label className="inline-flex items-center cursor-pointer ml-1" title="Custom hex target color">
                    <input
                      type="color"
                      value={activeTargetColor}
                      onChange={(e) => onUpdateConfig({ targetColor: e.target.value })}
                      aria-label="Custom target hex color"
                      className="w-6 h-5 rounded-sm bg-transparent border border-lab-rule cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              <ArenaViewportPreview
                theme={activeThemeSpec}
                targetShape={config.targetShape}
                targetColor={activeTargetColor}
                customTargetUrl={customFilePreview ?? undefined}
                heightClass="h-20"
              >
                <div className="pointer-events-none -mt-3 absolute flex items-center justify-center">
                  <CrosshairPreview
                    style={config.crosshair}
                    size={Math.max(12, Math.min(28, Math.round(effectiveCrosshairPx * 0.72)))}
                    active
                    interactive={false}
                    customUrl={config.customCrosshairUrl}
                    color={activeCrosshairColor}
                  />
                </div>
                <span className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded-sm bg-lab-void/85 border border-lab-rule text-[10px] font-mono uppercase text-lab-ink">
                  Live Contrast vs {activeThemeSpec.label}
                </span>
              </ArenaViewportPreview>
            </div>

            <div className="pt-2.5 border-t border-lab-rule flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-sans text-lab-label">
                {config.targetShape === 'custom'
                  ? customFilePreview
                    ? 'Active: Custom PNG Decal'
                    : 'Upload transparent PNG'
                  : `${activeShapeSpec.label} · ${activeShapeSpec.geometryType}`}
              </span>
              <label className="cursor-pointer shrink-0">
                <input
                  type="file"
                  accept="image/png"
                  onChange={onUploadCustomPng}
                  className="hidden"
                />
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-lab-void hover:bg-lab-chassis border border-lab-rule hover:border-lab-bevel text-[11px] font-mono uppercase text-lab-peak transition-colors">
                  <Upload className="w-3.5 h-3.5" /> Upload PNG
                </span>
              </label>
            </div>
          </section>

          {/* Instrument 2: Aiming Reticle */}
          <section
            aria-label="Aiming Reticle"
            className="p-4 rounded-md lab-surface-hairline flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-lab-rule">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-console-cyan">
                  Optical Alignment
                </div>
                <h3 className="font-display font-bold text-base uppercase tracking-wide text-lab-peak">
                  Aiming Reticle
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <BracketChip tone="ok">Ranked Eligible</BracketChip>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenGallery('crosshair')}
                  className="whitespace-nowrap shrink-0"
                >
                  Reticle Gallery
                </Button>
              </div>
            </div>

            {/* Dedicated Optical Reticle Calibration Scope */}
            <button
              type="button"
              onClick={() => onOpenGallery('crosshair')}
              className="group interactive-tile relative w-full h-40 rounded-sm console-well hover:border-console-cyan/60 overflow-hidden flex items-center justify-center cursor-pointer console-focus"
              style={{
                backgroundImage:
                  'radial-gradient(circle at center, rgba(0,240,255,0.07) 0%, rgba(12,12,12,0.96) 72%)',
              }}
            >
              <div
                aria-hidden="true"
                className="symbol-orbit-slow absolute w-24 h-24 rounded-full border border-dashed border-console-cyan/30 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute w-12 h-12 rounded-full border border-lab-bevel pointer-events-none group-hover:scale-110 transition-transform duration-300"
              />

              <div className="relative z-10 flex items-center justify-center">
                <CrosshairPreview
                  style={config.crosshair}
                  size={effectiveCrosshairPx}
                  active
                  customUrl={config.customCrosshairUrl}
                  color={activeCrosshairColor}
                />
              </div>

              <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-lab-chassis border border-lab-rule">
                <span className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
                <span className="text-[11px] font-mono uppercase text-lab-peak">
                  {getCrosshairLabel(config.crosshair)} &middot; {effectiveCrosshairPx}px
                </span>
              </div>

              <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-sm bg-lab-chassis border border-lab-bevel text-[11px] font-mono uppercase tracking-wider text-lab-peak group-hover:bg-lab-peak group-hover:text-lab-void transition-colors flex items-center gap-1">
                <span>Reticle Studio</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </button>

            {/* Crosshair Size Slider + Small / Medium / Large / Custom Presets */}
            <div className="space-y-2.5">
              <div className="p-3 rounded-sm console-well flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-lab-label flex items-center gap-1.5">
                    <Maximize2 className="w-3.5 h-3.5 text-lab-label shrink-0" />
                    <span>Reticle Size</span>
                  </span>
                  <span className="font-mono font-bold text-sm text-lab-peak tabular-nums">
                    {effectiveCrosshairPx}px
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={CROSSHAIR_SIZE_MIN_PX}
                    max={CROSSHAIR_SIZE_MAX_PX}
                    step={2}
                    value={effectiveCrosshairPx}
                    onChange={(e) =>
                      onUpdateConfig({
                        crosshairSize: 'custom',
                        crosshairSizePx: Number(e.target.value),
                      })
                    }
                    aria-label="Crosshair size in pixels"
                    className="flex-1 min-w-0 h-1.5 rounded-full appearance-none cursor-pointer bg-lab-bevel [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-console-cyan [&::-webkit-slider-thumb]:cursor-pointer console-focus"
                  />
                  <span className="text-[11px] font-mono text-lab-label tabular-nums shrink-0">
                    {CROSSHAIR_SIZE_MIN_PX}-{CROSSHAIR_SIZE_MAX_PX}px
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {CROSSHAIR_PRESET_SIZES.map((s) => {
                  const sel = activeCrosshairSize === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        onUpdateConfig({
                          crosshairSize: s.id,
                          crosshairSizePx: CROSSHAIR_SIZE_PRESETS[s.id],
                        })
                      }
                      aria-pressed={sel}
                      className={`lock-on-card tactile-press py-2 px-1.5 rounded-sm border text-center cursor-pointer console-focus ${
                        sel
                          ? 'bg-lab-chassis border-lab-peak text-lab-peak'
                          : 'bg-lab-void border-lab-rule text-lab-ink hover:border-lab-bevel'
                      }`}
                    >
                      <div className="font-mono font-semibold text-xs">{s.label}</div>
                      <div className="text-[11px] font-mono text-lab-label tabular-nums">{s.desc}</div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      crosshairSize: 'custom',
                      crosshairSizePx: config.crosshairSizePx ?? DEFAULT_CROSSHAIR_SIZE_PX,
                    })
                  }
                  aria-pressed={activeCrosshairSize === 'custom'}
                  className={`group lock-on-card tactile-press py-2 px-1.5 rounded-sm border text-center cursor-pointer flex flex-col items-center justify-center console-focus ${
                    activeCrosshairSize === 'custom'
                      ? 'bg-lab-chassis border-lab-peak text-lab-peak'
                      : 'bg-lab-void border-lab-rule text-lab-ink hover:border-lab-bevel'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5 mb-0.5" />
                  <div className="font-mono font-semibold text-xs">Custom</div>
                </button>
              </div>
            </div>

            {/* FPS Pointer-Lock Sensitivity Control (Ranked-Safe) */}
            <div className="p-2.5 rounded-sm console-well space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
                  FPS Camera Sensitivity <span className="text-signal-ok">(Ranked-Safe)</span>
                </span>
                <span className="font-mono font-bold text-xs text-console-cyan tabular-nums">
                  {activeFpsSensitivity.toFixed(1)}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <input
                  type="range"
                  min={FPS_SENSITIVITY_MIN}
                  max={FPS_SENSITIVITY_MAX}
                  step={FPS_SENSITIVITY_STEP}
                  value={activeFpsSensitivity}
                  onChange={(e) =>
                    onUpdateConfig({ fpsSensitivity: clampFpsSensitivity(Number(e.target.value)) })
                  }
                  aria-label="First-person mouse sensitivity"
                  className="flex-1 min-w-0 h-1.5 rounded-full appearance-none cursor-pointer bg-lab-bevel [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-console-cyan [&::-webkit-slider-thumb]:cursor-pointer console-focus"
                />
                <span className="text-[11px] font-mono text-lab-label tabular-nums shrink-0">
                  {FPS_SENSITIVITY_MIN.toFixed(1)}-{FPS_SENSITIVITY_MAX.toFixed(1)}
                </span>
              </div>
            </div>

            {/* Crosshair Color Picker + 5 Quick Crosshair Buttons */}
            <div className="p-2.5 rounded-sm console-well flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
                Reticle Color <span className="text-signal-ok">(Ranked Eligible)</span>
              </span>
              <div className="flex items-center gap-1.5">
                {VISUAL_COLOR_PRESETS.map((c) => {
                  const sel = activeCrosshairColor.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={`rng-cc-${c.id}`}
                      type="button"
                      onClick={() => onUpdateConfig({ crosshairColor: c.hex })}
                      aria-label={`Crosshair color: ${c.label}`}
                      title={c.label}
                      className={`w-5 h-5 rounded-full border cursor-pointer transition-transform console-focus ${
                        sel ? 'border-white scale-110 ring-1 ring-console-cyan' : 'border-white/25 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
                <label className="inline-flex items-center cursor-pointer ml-1" title="Custom hex crosshair color">
                  <input
                    type="color"
                    value={activeCrosshairColor}
                    onChange={(e) => onUpdateConfig({ crosshairColor: e.target.value })}
                    aria-label="Custom crosshair hex color"
                    className="w-6 h-5 rounded-sm bg-transparent border border-lab-rule cursor-pointer"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {CROSSHAIR_OPTIONS.map((c) => {
                const sel = (config.crosshair ?? 'plus') === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdateConfig({ crosshair: c.id })}
                    aria-pressed={sel}
                    aria-label={`${c.label}: ${c.desc}`}
                    className={`group lock-on-card interactive-tile py-2.5 px-2 rounded-sm border flex flex-col items-center justify-center gap-1.5 cursor-pointer console-focus ${
                      sel
                        ? 'bg-lab-chassis border-lab-peak'
                        : 'bg-lab-void border-lab-rule hover:border-lab-bevel'
                    }`}
                  >
                    <CrosshairPreview style={c.id} size={22} active={sel} color={activeCrosshairColor} />
                    <span
                      className={`text-[11px] font-mono leading-tight text-center ${
                        sel ? 'text-console-cyan font-semibold' : 'text-lab-ink/85'
                      }`}
                    >
                      {c.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2.5 border-t border-lab-rule flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-sans text-lab-label">
                {activeCrosshair?.desc ?? 'Precision center aiming reticle'}
              </span>
              <span className="font-mono text-[11px] uppercase text-lab-ink shrink-0">
                Contrast: {activeThemeSpec.label}
              </span>
            </div>
          </section>
        </div>
      </div>
    </InstrumentPanel>
  );
});

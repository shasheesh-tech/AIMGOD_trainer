import React from 'react';
import { ChevronRight, Maximize2, Sliders, Upload } from 'lucide-react';
import {
  CUSTOM_SIZE_DEFAULT_MM,
  CUSTOM_SIZE_MAX_MM,
  CUSTOM_SIZE_MIN_MM,
  MM_TO_SCENE,
  SessionConfig,
  SIZE_PRESETS,
  TargetSize,
} from '../../../types';
import { CROSSHAIR_OPTIONS, CrosshairPreview, getCrosshairLabel } from '../../../utils/crosshair';
import { Button } from '../../../components/ui/Button';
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

const PRESET_SIZES: { id: Exclude<TargetSize, 'custom'>; label: string; desc: string }[] = [
  { id: 'small', label: 'Small', desc: `${SIZE_PRESETS.small}mm` },
  { id: 'medium', label: 'Medium', desc: `${SIZE_PRESETS.medium}mm` },
  { id: 'large', label: 'Large', desc: `${SIZE_PRESETS.large}mm` },
];

/**
 * Station 03 — Range Calibration Bento (Arena Environment, Target Geometry & Scale, Aiming Reticle).
 * 3 balanced columns at >=1440px, 2+1 on medium viewports, 1 col on mobile.
 * Differentiates Arena (16:9 scenic bay) vs Target (calibrated cube well) vs Reticle (tight optical grid).
 */
export const StationRange: React.FC<StationRangeProps> = ({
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

  return (
    <div className="lab-panel console-panel rounded-lg overflow-hidden">
      <StationHeader
        eyebrow="03 / RANGE CALIBRATION"
        title="Environment, Target & Aiming Reticle"
        titleClassName="title-cyan-chrome"
        description="Configure your 3D arena bay, target shape and virtual scale, and aiming crosshair."
        statusLabel="ARENA"
        statusValue={activeThemeSpec.label}
      />

      <div className="p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 [@media(min-width:1440px)]:grid-cols-3 gap-4 items-stretch">
          {/* ── COLUMN 1: ARENA ENVIRONMENT (Wide 16:9 Scenic Bay + 10 PNG Tray) ── */}
          <section
            aria-label="Arena Environment"
            className="p-4 rounded-lg console-card flex flex-col justify-between gap-3.5"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-console-raised">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-console-cyan/80">
                  3D ENVIRONMENT
                </div>
                <h3 className="font-display font-bold text-sm uppercase title-chrome">
                  Arena Background
                </h3>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpenGallery('environment')}
                className="whitespace-nowrap shrink-0"
              >
                {ARENA_THEMES.length} Ranges
              </Button>
            </div>

            <button
              type="button"
              onClick={() => onOpenGallery('environment')}
              className="group relative w-full text-left rounded-md overflow-hidden console-focus cursor-pointer"
            >
              <ArenaViewportPreview
                theme={activeThemeSpec}
                targetShape={config.targetShape}
                customTargetUrl={config.customTargetUrl}
                heightClass="aspect-[16/9]"
              >
                <div className="pointer-events-none -mt-3 absolute flex items-center justify-center">
                  <CrosshairPreview style={config.crosshair} size={24} active interactive={false} />
                </div>

                <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-console-base/88 border border-console-raised backdrop-blur-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
                  <span className="text-[10px] font-mono uppercase tracking-wider text-console-bright">
                    {activeThemeSpec.label}
                  </span>
                </div>

                <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded bg-console-panel/95 border border-console-muted text-[10px] font-mono uppercase tracking-wider text-console-bright group-hover:bg-console-bright group-hover:text-console-base transition-colors flex items-center gap-1">
                  <span>Full 3D Gallery</span>
                  <ChevronRight className="w-3 h-3" />
                </div>
              </ArenaViewportPreview>
            </button>

            {/* Preserved 10-theme PNG thumbnail grid */}
            <div className="grid grid-cols-5 gap-1.5">
              {ARENA_THEMES.map((t) => {
                const sel = config.arenaTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateConfig({ arenaTheme: t.id })}
                    aria-pressed={sel}
                    aria-label={t.label}
                    className={`group interactive-tile rounded border overflow-hidden text-left cursor-pointer flex flex-col console-focus ${
                      sel
                        ? 'border-console-bright ring-1 ring-console-cyan/60 bg-console-panel shadow-[0_0_12px_rgba(0,240,255,0.16)]'
                        : 'border-console-raised bg-console-base hover:border-console-muted'
                    }`}
                  >
                    <div className="relative h-9 w-full overflow-hidden bg-console-base">
                      <img
                        src={t.previewPng}
                        alt={t.label}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                      />
                      {sel && (
                        <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-console-cyan shadow" />
                      )}
                    </div>
                    <div
                      className={`px-1 py-0.5 text-[8px] font-mono uppercase truncate ${
                        sel ? 'text-console-bright font-semibold' : 'text-console-text/80'
                      }`}
                    >
                      {t.label.replace(' Range', '').replace(' Proving Ground', '')}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] font-mono text-console-text/80 pt-1 border-t border-console-raised flex items-center justify-between gap-2">
              <span className="truncate">{activeThemeSpec.archetypeLabel}</span>
              <span className="text-console-text shrink-0">{activeThemeSpec.lightingProfile}</span>
            </div>
          </section>

          {/* ── COLUMN 2: TARGET GEOMETRY & SCALE ── */}
          <section
            aria-label="Target Geometry and Scale"
            className="p-4 rounded-lg console-card flex flex-col justify-between gap-3.5"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-console-raised">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-console-cyan/80">
                  MESH &amp; SCALE
                </div>
                <h3 className="font-display font-bold text-sm uppercase title-chrome">
                  Target Geometry
                </h3>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpenGallery('target')}
                className="whitespace-nowrap shrink-0"
              >
                Shape Studio
              </Button>
            </div>

            {/* Compact Calibrated Preview + Diameter Controls (vertical-safe for 3-col bento) */}
            <div className="space-y-2.5">
              <div className="flex items-stretch gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenGallery('target')}
                  className="group interactive-tile w-24 shrink-0 rounded-md console-well hover:border-console-cyan/60 flex flex-col items-center justify-center p-2 cursor-pointer console-focus"
                >
                  <div className="w-12 h-12 flex items-center justify-center">
                    <TargetShapePreviewGraphic
                      shape={config.targetShape}
                      sizePx={Math.min(48, previewPx)}
                      customUrl={customFilePreview ?? undefined}
                      active
                    />
                  </div>
                  <span className="mt-1 font-display font-bold text-[10px] uppercase title-cyan-chrome truncate max-w-full">
                    {activeShapeSpec.label}
                  </span>
                </button>

                <div className="flex-1 min-w-0 p-2.5 rounded-md console-well flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-console-text/80 flex items-center gap-1">
                      <Maximize2 className="w-3 h-3 text-console-muted shrink-0" /> Diameter
                    </span>
                    <span className="font-mono font-bold text-xs text-console-bright">
                      {effectiveDiameterMm}mm
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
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
                      className="flex-1 min-w-0 h-1.5 rounded-full appearance-none cursor-pointer bg-console-raised [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-console-bright [&::-webkit-slider-thumb]:cursor-pointer console-focus"
                    />
                    <span className="text-[10px] font-mono text-console-text/80 tabular-nums shrink-0">
                      {((effectiveDiameterMm / 2) * MM_TO_SCENE).toFixed(2)}u
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {PRESET_SIZES.map((s) => {
                  const sel = config.targetSize === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        onUpdateConfig({ targetSize: s.id, customSizeMm: SIZE_PRESETS[s.id] })
                      }
                      className={`tactile-press py-1.5 px-1 rounded border text-center cursor-pointer console-focus ${
                        sel
                          ? 'bg-console-raised/75 border-console-bright text-console-bright shadow-[0_0_12px_rgba(0,240,255,0.16)]'
                          : 'bg-console-base border-console-raised text-console-text hover:border-console-muted'
                      }`}
                    >
                      <div className="font-display font-bold text-[10px] uppercase">{s.label}</div>
                      <div className="text-[9px] font-mono text-console-text/80">{s.desc}</div>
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
                  className={`group tactile-press py-1.5 px-1 rounded border text-center cursor-pointer flex flex-col items-center justify-center console-focus ${
                    config.targetSize === 'custom'
                      ? 'bg-console-raised/75 border-console-bright text-console-bright shadow-[0_0_12px_rgba(0,240,255,0.16)]'
                      : 'bg-console-base border-console-raised text-console-text hover:border-console-muted'
                  }`}
                >
                  <Sliders className="symbol-interactive w-2.5 h-2.5 mb-0.5" />
                  <div className="font-display font-bold text-[10px] uppercase">Custom</div>
                </button>
              </div>
            </div>

            {/* 7 Sample Target Shapes (No floating title tooltips that overlap neighboring controls) */}
            <div className="grid grid-cols-7 gap-1.5">
              {TARGET_SHAPE_SPECS.map((sp) => {
                const sel = config.targetShape === sp.id;
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => onUpdateConfig({ targetShape: sp.id })}
                    aria-pressed={sel}
                    aria-label={`${sp.label}: ${sp.desc}`}
                    className={`group interactive-tile py-2 px-1 rounded border flex flex-col items-center gap-1 cursor-pointer console-focus ${
                      sel
                        ? 'bg-console-raised/70 border-console-bright shadow-[0_0_12px_rgba(0,240,255,0.18)]'
                        : 'bg-console-base border-console-raised hover:border-console-muted'
                    }`}
                  >
                    <TargetShapePreviewGraphic
                      shape={sp.id}
                      sizePx={20}
                      customUrl={sp.id === 'custom' ? customFilePreview ?? undefined : undefined}
                      active={sel}
                    />
                    <span
                      className={`text-[9px] font-mono uppercase truncate max-w-full ${
                        sel ? 'text-console-cyan font-semibold' : 'text-console-text/80'
                      }`}
                    >
                      {sp.id === 'custom' ? 'PNG' : sp.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Upload PNG Strip + Active Shape Summary */}
            <div className="pt-2 border-t border-console-raised flex items-center justify-between gap-2">
              <div className="text-[11px] font-mono text-console-text/85 truncate">
                {config.targetShape === 'custom'
                  ? customFilePreview
                    ? 'Active: Custom PNG Decal'
                    : 'Upload transparent PNG'
                  : `${activeShapeSpec.label} · ${activeShapeSpec.geometryType}`}
              </div>
              <label className="cursor-pointer shrink-0">
                <input
                  type="file"
                  accept="image/png"
                  onChange={onUploadCustomPng}
                  className="hidden"
                />
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-console-base hover:bg-console-raised border border-console-raised hover:border-console-muted text-[10px] font-mono uppercase text-console-bright transition-colors">
                  <Upload className="w-3 h-3" /> Upload PNG
                </span>
              </label>
            </div>
          </section>

          {/* ── COLUMN 3: AIMING RETICLE (Optical Calibration Box, distinct from Arena) ── */}
          <section
            aria-label="Aiming Reticle"
            className="md:col-span-2 [@media(min-width:1440px)]:col-span-1 p-4 rounded-lg console-card flex flex-col justify-between gap-3.5"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-console-raised">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-console-cyan/80">
                  OPTICAL ALIGNMENT
                </div>
                <h3 className="font-display font-bold text-sm uppercase title-chrome">
                  Aiming Reticle
                </h3>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpenGallery('crosshair')}
                className="whitespace-nowrap shrink-0"
              >
                Reticle Gallery
              </Button>
            </div>

            {/* Dedicated Tight Optical Reticle Calibration Scope (Distinct from 16:9 Arena Bay) */}
            <button
              type="button"
              onClick={() => onOpenGallery('crosshair')}
              className="group interactive-tile relative w-full h-36 rounded-md console-well hover:border-console-cyan/60 overflow-hidden flex items-center justify-center cursor-pointer console-focus"
              style={{
                backgroundImage:
                  'radial-gradient(circle at center, rgba(0,240,255,0.08) 0%, rgba(11,11,11,0.96) 72%)',
              }}
            >
              {/* Subtle optical calibration rings */}
              <div
                aria-hidden="true"
                className="symbol-orbit-slow absolute w-24 h-24 rounded-full border border-dashed border-console-cyan/35 pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute w-12 h-12 rounded-full border border-console-muted/45 pointer-events-none group-hover:scale-110 transition-transform duration-300"
              />

              <div className="relative z-10 flex items-center justify-center">
                <CrosshairPreview style={config.crosshair} size={52} active />
              </div>

              <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-console-panel/95 border border-console-raised">
                <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                <span className="text-[10px] font-mono uppercase text-console-bright">
                  {getCrosshairLabel(config.crosshair)}
                </span>
              </div>

              <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded bg-console-panel/95 border border-console-muted text-[10px] font-mono uppercase tracking-wider text-console-bright group-hover:bg-console-bright group-hover:text-console-base transition-colors flex items-center gap-1">
                <span>Reticle Studio</span>
                <ChevronRight className="w-3 h-3" />
              </div>
            </button>

            {/* 5 Quick Crosshair Buttons */}
            <div className="grid grid-cols-5 gap-1.5">
              {CROSSHAIR_OPTIONS.map((c) => {
                const sel = (config.crosshair ?? 'plus') === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onUpdateConfig({ crosshair: c.id })}
                    aria-pressed={sel}
                    aria-label={`${c.label}: ${c.desc}`}
                    className={`group interactive-tile py-2.5 px-1 rounded border flex flex-col items-center gap-1.5 cursor-pointer console-focus ${
                      sel
                        ? 'bg-console-raised/70 border-console-bright shadow-[0_0_12px_rgba(0,240,255,0.18)]'
                        : 'bg-console-base border-console-raised hover:border-console-muted'
                    }`}
                  >
                    <CrosshairPreview style={c.id} size={22} active={sel} />
                    <span
                      className={`text-[9px] font-mono uppercase truncate max-w-full ${
                        sel ? 'text-console-cyan font-semibold' : 'text-console-text/80'
                      }`}
                    >
                      {c.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] font-mono text-console-text/80 pt-1 border-t border-console-raised flex items-center justify-between gap-2">
              <span className="truncate">
                {CROSSHAIR_OPTIONS.find((o) => o.id === config.crosshair)?.desc ?? 'Center reticle'}
              </span>
              <span className="text-console-text shrink-0 uppercase">
                Contrast: {activeThemeSpec.label}
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

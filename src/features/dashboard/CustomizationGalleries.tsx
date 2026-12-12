import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Upload, RotateCcw, Sliders } from 'lucide-react';
import {
  ArenaTheme,
  CrosshairStyle,
  CUSTOM_SIZE_DEFAULT_MM,
  CUSTOM_SIZE_MAX_MM,
  CUSTOM_SIZE_MIN_MM,
  MM_TO_SCENE,
  SessionConfig,
  SIZE_PRESETS,
  TargetSize,
} from '../../types';
import { CROSSHAIR_OPTIONS, CrosshairPreview } from '../../utils/crosshair';
import {
  ARENA_THEMES,
  ArenaViewportPreview,
  getArenaThemeSpec,
  TARGET_SHAPE_SPECS,
  TargetShapePreviewGraphic,
} from './ArenaVisualMetadata';

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  badgeText: string;
  children: React.ReactNode;
}

const ConfigGalleryModal: React.FC<ModalShellProps> = ({
  open,
  onClose,
  title,
  subtitle,
  badgeText,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 bg-[#020305]/85 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="lab-panel w-full max-w-5xl max-h-[88vh] flex flex-col rounded-xl bg-[#090c12]/98 border border-[#4a5160]/90 shadow-2xl overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#35383E]/80 bg-[#0d1118]/95 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="px-2 py-0.5 rounded bg-[#181C22] border border-[#35383E] text-[10px] font-mono uppercase tracking-widest text-[#BEC7D7]">
                {badgeText}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold uppercase tracking-wide text-[#E4E2E3]">
              {title}
            </h2>
            <p className="text-xs text-[#9FA4AE]">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close selector"
            className="p-2 rounded-md border border-[#35383E] bg-[#141821] text-[#9FA4AE] hover:text-[#E4E2E3] hover:border-[#8F9196] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Gallery Content */}
        <div className="flex-1 min-h-0 p-5 sm:p-6 overflow-y-auto space-y-5">{children}</div>
      </div>
    </div>,
    document.body
  );
};

/* ═════════════════════════════════════════════════════════════════════════════
   1. ARENA ENVIRONMENT GALLERY
   ═════════════════════════════════════════════════════════════════════════════ */

export const ArenaThemeGalleryModal: React.FC<{
  open: boolean;
  onClose: () => void;
  config: SessionConfig;
  onSelectTheme: (theme: ArenaTheme) => void;
}> = ({ open, onClose, config, onSelectTheme }) => {
  return (
    <ConfigGalleryModal
      open={open}
      onClose={onClose}
      badgeText={`ENVIRONMENT GALLERY // ${ARENA_THEMES.length} 3D RANGES`}
      title="Select Full-3D Arena Environment"
      subtitle={`Preview real 3D architectural shooting bays with lighting, tiled depth, and live target contrast across all ${ARENA_THEMES.length} ranges.`}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {ARENA_THEMES.map((spec) => {
          const isSelected = config.arenaTheme === spec.id;
          return (
            <button
              key={spec.id}
              type="button"
              onClick={() => {
                onSelectTheme(spec.id);
                onClose();
              }}
              aria-pressed={isSelected}
              className={`group text-left rounded-lg border p-3 transition-all duration-150 cursor-pointer flex flex-col gap-3 ${
                isSelected
                  ? 'bg-[#171c26]/95 border-[#BEC7D7] shadow-[0_0_24px_rgba(190,199,215,0.12)]'
                  : 'bg-[#0b0e14]/90 border-[#35383E]/85 hover:bg-[#121620] hover:border-[#8F9196]'
              }`}
            >
              <ArenaViewportPreview
                theme={spec}
                targetShape={config.targetShape}
                customTargetUrl={config.customTargetUrl}
                heightClass="h-36"
              >
                {/* Show user's actual crosshair centered right over the live target preview */}
                <div className="pointer-events-none -mt-4 absolute flex items-center justify-center">
                  <CrosshairPreview style={config.crosshair} size={26} active />
                </div>

                {/* Color swatches pill */}
                <div className="absolute bottom-2 left-2.5 flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#050608]/80 border border-[#35383E]/80 backdrop-blur-sm">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/25"
                    style={{ backgroundColor: spec.room.tileColorA }}
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/25"
                    style={{ backgroundColor: spec.room.tileLineColor }}
                  />
                  <span className="text-[9px] font-mono uppercase text-[#C5C6CC]">
                    {spec.contrastRating}
                  </span>
                </div>

                {isSelected && (
                  <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#BEC7D7] text-[#181C22] font-mono font-bold text-[9px] uppercase">
                    <Check className="w-2.5 h-2.5" /> ACTIVE
                  </div>
                )}
              </ArenaViewportPreview>

              <div className="space-y-1 px-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[9px] font-mono uppercase tracking-widest text-[#8F9196]">
                    {spec.archetypeLabel}
                  </span>
                  <span className="text-[10px] font-mono text-[#9FA4AE]">
                    {spec.lightingProfile}
                  </span>
                </div>
                <div className="font-display font-bold text-sm uppercase tracking-wide text-[#E4E2E3]">
                  {spec.label}
                </div>
                <p className="text-xs text-[#9FA4AE] leading-relaxed">{spec.tagline}</p>
              </div>
            </button>
          );
        })}
      </div>
    </ConfigGalleryModal>
  );
};

/* ═════════════════════════════════════════════════════════════════════════════
   2. TARGET GEOMETRY & CALIBRATION GALLERY
   ═════════════════════════════════════════════════════════════════════════════ */

const PRESET_SIZES: { id: Exclude<TargetSize, 'custom'>; label: string; desc: string }[] = [
  { id: 'small', label: 'Small', desc: `${SIZE_PRESETS.small}mm` },
  { id: 'medium', label: 'Medium', desc: `${SIZE_PRESETS.medium}mm` },
  { id: 'large', label: 'Large', desc: `${SIZE_PRESETS.large}mm` },
];

export const TargetShapeGalleryModal: React.FC<{
  open: boolean;
  onClose: () => void;
  config: SessionConfig;
  customFilePreview: string | null;
  onUpdateConfig: (partial: Partial<SessionConfig>) => void;
  onUploadCustomPng: (e: React.ChangeEvent<HTMLInputElement>) => void;
}> = ({
  open,
  onClose,
  config,
  customFilePreview,
  onUpdateConfig,
  onUploadCustomPng,
}) => {
  const effectiveDiameterMm =
    config.targetSize === 'custom'
      ? config.customSizeMm ?? CUSTOM_SIZE_DEFAULT_MM
      : SIZE_PRESETS[config.targetSize as Exclude<TargetSize, 'custom'>];

  return (
    <ConfigGalleryModal
      open={open}
      onClose={onClose}
      badgeText="TARGET STUDIO // SHAPE & CALIBRATION"
      title="Customize Target Geometry & Scale"
      subtitle="Choose a 3D target mesh or upload a transparent PNG decal, and calibrate its virtual diameter."
    >
      {/* Shape cards gallery */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {TARGET_SHAPE_SPECS.map((spec) => {
          const isSelected = config.targetShape === spec.id;
          return (
            <button
              key={spec.id}
              type="button"
              onClick={() => onUpdateConfig({ targetShape: spec.id })}
              aria-pressed={isSelected}
              className={`text-left p-3.5 rounded-lg border flex flex-col gap-3 transition-all duration-150 cursor-pointer ${
                isSelected
                  ? 'bg-[#171c26]/95 border-[#BEC7D7] shadow-[0_0_20px_rgba(190,199,215,0.10)]'
                  : 'bg-[#0b0e14]/90 border-[#35383E]/85 hover:bg-[#121620] hover:border-[#8F9196]'
              }`}
            >
              <div className="h-24 rounded-md bg-[#0d1118] border border-[#35383E]/80 flex items-center justify-center relative">
                <TargetShapePreviewGraphic
                  shape={spec.id}
                  sizePx={52}
                  customUrl={spec.id === 'custom' ? customFilePreview ?? undefined : undefined}
                />
                {isSelected && (
                  <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#BEC7D7] text-[#181C22] font-mono font-bold text-[9px] uppercase">
                    <Check className="w-2.5 h-2.5" /> ON
                  </span>
                )}
              </div>
              <div className="space-y-0.5">
                <div className="text-[9px] font-mono uppercase tracking-widest text-[#9FA4AE]">
                  {spec.geometryType}
                </div>
                <div className="font-display font-bold text-sm uppercase text-[#E4E2E3]">
                  {spec.label}
                </div>
                <p className="text-[11px] text-[#9FA4AE] leading-snug">{spec.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom PNG uploader banner (shown cleanly whenever Custom PNG selected or ready to load) */}
      <div className="p-4 rounded-lg border border-[#3d4554]/85 bg-[#0b0e14] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-md bg-[#121722] border border-[#35383E] flex items-center justify-center overflow-hidden shrink-0">
            <TargetShapePreviewGraphic
              shape="custom"
              sizePx={40}
              customUrl={customFilePreview ?? undefined}
            />
          </div>
          <div>
            <div className="text-xs font-display font-bold uppercase text-[#E4E2E3]">
              Custom Target PNG Texture
            </div>
            <div className="text-[11px] text-[#9FA4AE] mt-0.5">
              {customFilePreview
                ? 'Custom transparent PNG loaded and active when Custom PNG is selected.'
                : 'Upload any transparent PNG image to replace the 3D target mesh in-game.'}
            </div>
          </div>
        </div>
        <label className="cursor-pointer shrink-0">
          <input
            type="file"
            accept="image/png"
            onChange={onUploadCustomPng}
            className="hidden"
          />
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#1a202c] hover:bg-[#252c3b] text-[#E4E2E3] text-xs font-display font-semibold uppercase tracking-wide border border-[#8F9196]/65 transition-colors">
            <Upload className="w-3.5 h-3.5" />
            {customFilePreview ? 'Replace PNG' : 'Upload PNG'}
          </span>
        </label>
      </div>

      {/* Size Calibration Panel inside modal too */}
      <div className="p-4 rounded-lg border border-[#3d4554]/85 bg-[#0b0e14] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-display font-bold uppercase text-[#E4E2E3]">
              Virtual Target Diameter Calibration
            </div>
            <div className="text-[11px] font-mono text-[#9FA4AE]">
              Active: {effectiveDiameterMm}mm ({((effectiveDiameterMm / 2) * MM_TO_SCENE).toFixed(4)} scene radius)
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESET_SIZES.map((p) => {
              const sel = config.targetSize === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ targetSize: p.id, customSizeMm: SIZE_PRESETS[p.id] })
                  }
                  className={`px-3 py-1.5 rounded text-[11px] font-mono uppercase border transition-colors cursor-pointer ${
                    sel
                      ? 'bg-[#2A2B2F] border-[#BEC7D7] text-[#E4E2E3]'
                      : 'bg-[#080a0f] border-[#35383E] text-[#9FA4AE] hover:text-[#E4E2E3]'
                  }`}
                >
                  {p.label} ({p.desc})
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
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded text-[11px] font-mono uppercase border transition-colors cursor-pointer ${
                config.targetSize === 'custom'
                  ? 'bg-[#2A2B2F] border-[#BEC7D7] text-[#E4E2E3]'
                  : 'bg-[#080a0f] border-[#35383E] text-[#9FA4AE] hover:text-[#E4E2E3]'
              }`}
            >
              <Sliders className="w-3 h-3" /> Custom
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 pt-1">
          <span className="text-[10px] font-mono text-[#8F9196] w-10">{CUSTOM_SIZE_MIN_MM}mm</span>
          <input
            type="range"
            min={CUSTOM_SIZE_MIN_MM}
            max={CUSTOM_SIZE_MAX_MM}
            step={5}
            value={effectiveDiameterMm}
            onChange={(e) =>
              onUpdateConfig({ targetSize: 'custom', customSizeMm: Number(e.target.value) })
            }
            className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer bg-[#2A2B2F] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#BEC7D7] [&::-webkit-slider-thumb]:cursor-pointer"
          />
          <span className="text-[10px] font-mono text-[#8F9196] w-12 text-right">
            {CUSTOM_SIZE_MAX_MM}mm
          </span>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2 text-[10px] font-mono text-[#9FA4AE]">
            <RotateCcw className="w-3 h-3" />
            <span>Scale presets reset custom override automatically.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-[#BEC7D7] text-[#181C22] font-display font-bold text-xs uppercase tracking-wider hover:bg-[#E4E2E3] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </ConfigGalleryModal>
  );
};

/* ═════════════════════════════════════════════════════════════════════════════
   3. CROSSHAIR RETICLE GALLERY
   ═════════════════════════════════════════════════════════════════════════════ */

export const CrosshairGalleryModal: React.FC<{
  open: boolean;
  onClose: () => void;
  config: SessionConfig;
  onSelectCrosshair: (style: CrosshairStyle) => void;
}> = ({ open, onClose, config, onSelectCrosshair }) => {
  const activeThemeSpec = getArenaThemeSpec(config.arenaTheme);

  return (
    <ConfigGalleryModal
      open={open}
      onClose={onClose}
      badgeText="RETICLE STUDIO // 5 OPTIC PATTERNS"
      title="Select Aiming Crosshair"
      subtitle={`Previewing center clarity against your active ${activeThemeSpec.label} backdrop and target geometry.`}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {CROSSHAIR_OPTIONS.map((opt) => {
          const isSelected = (config.crosshair ?? 'plus') === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                onSelectCrosshair(opt.id);
                onClose();
              }}
              aria-pressed={isSelected}
              className={`text-left rounded-lg border p-3.5 transition-all duration-150 cursor-pointer flex flex-col gap-3 ${
                isSelected
                  ? 'bg-[#171c26]/95 border-[#BEC7D7] shadow-[0_0_22px_rgba(190,199,215,0.12)]'
                  : 'bg-[#0b0e14]/90 border-[#35383E]/85 hover:bg-[#121620] hover:border-[#8F9196]'
              }`}
            >
              <ArenaViewportPreview
                theme={activeThemeSpec}
                targetShape={config.targetShape}
                customTargetUrl={config.customTargetUrl}
                heightClass="h-32"
              >
                <div className="pointer-events-none -mt-4 absolute flex items-center justify-center">
                  <CrosshairPreview style={opt.id} size={44} active />
                </div>

                {isSelected && (
                  <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#BEC7D7] text-[#181C22] font-mono font-bold text-[9px] uppercase">
                    <Check className="w-2.5 h-2.5" /> ACTIVE
                  </div>
                )}
              </ArenaViewportPreview>

              <div className="space-y-0.5 px-0.5">
                <div className="font-display font-bold text-sm uppercase tracking-wide text-[#E4E2E3]">
                  {opt.label}
                </div>
                <div className="text-xs font-mono text-[#9FA4AE]">{opt.desc}</div>
              </div>
            </button>
          );
        })}
      </div>
    </ConfigGalleryModal>
  );
};

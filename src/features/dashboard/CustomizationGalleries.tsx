import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Upload, RotateCcw, Sliders } from 'lucide-react';
import { BracketChip } from '../../components/ui/BracketChip';
import {
  ArenaTheme,
  CROSSHAIR_SIZE_MAX_PX,
  CROSSHAIR_SIZE_MIN_PX,
  CROSSHAIR_SIZE_PRESETS,
  CrosshairSize,
  CrosshairStyle,
  CUSTOM_SIZE_DEFAULT_MM,
  CUSTOM_SIZE_MAX_MM,
  CUSTOM_SIZE_MIN_MM,
  DEFAULT_CROSSHAIR_COLOR,
  DEFAULT_TARGET_COLOR,
  MM_TO_SCENE,
  SessionConfig,
  SIZE_PRESETS,
  TargetSize,
  VISUAL_COLOR_PRESETS,
} from '../../types';
import {
  CROSSHAIR_OPTIONS,
  CrosshairPreview,
  getEffectiveCrosshairSizePx,
} from '../../utils/crosshair';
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

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const ConfigGalleryModal: React.FC<ModalShellProps> = ({
  open,
  onClose,
  title,
  subtitle,
  badgeText,
  children,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const prevFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Move focus inside dialog on open
    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !dialogRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus();
      }
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 bg-[#0B0B0B]/88 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="lab-hero-frame bg-[#0E0E0E] w-full max-w-5xl max-h-[88vh] flex flex-col rounded-md overflow-hidden animate-station-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-lab-rule lab-header-ruler bg-[#121212] flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <BracketChip tone="cyan">{badgeText}</BracketChip>
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold uppercase tracking-wide text-lab-peak pt-0.5">
              {title}
            </h2>
            <p className="text-[13px] font-sans text-lab-ink/85">{subtitle}</p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close selector"
            className="p-2 rounded-md border border-lab-bevel bg-console-well text-lab-label hover:text-lab-peak hover:border-console-cyan/60 transition-colors cursor-pointer shrink-0 console-focus"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Gallery Content */}
        <div className="flex-1 min-h-0 p-5 sm:p-6 overflow-y-auto space-y-5 bg-[#0B0B0B]">
          {children}
        </div>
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
  if (!open) return null;

  return (
    <ConfigGalleryModal
      open={open}
      onClose={onClose}
      badgeText={`ENVIRONMENT GALLERY // ${ARENA_THEMES.length} 3D RANGES`}
      title="Select Full-3D Arena Environment"
      subtitle={`Preview real 3D architectural shooting bays with lighting, surface texture, and live target contrast across all ${ARENA_THEMES.length} ranges.`}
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
              className={`group lock-on-card tactile-press text-left rounded-md p-3 cursor-pointer flex flex-col gap-3 console-focus ${
                isSelected
                  ? 'console-card-selected'
                  : 'lab-surface-hairline hover:border-lab-bevel'
              }`}
            >
              <ArenaViewportPreview
                theme={spec}
                targetShape={config.targetShape}
                targetColor={config.targetColor}
                customTargetUrl={config.customTargetUrl}
                heightClass="h-36"
              >
                <div className="pointer-events-none -mt-3 absolute flex items-center justify-center">
                  <CrosshairPreview
                    style={config.crosshair}
                    size={Math.max(12, Math.min(44, Math.round(getEffectiveCrosshairSizePx(config) * 0.78)))}
                    active
                    interactive={false}
                    customUrl={config.customCrosshairUrl}
                    color={config.crosshairColor}
                  />
                </div>

                {/* Swatches pill */}
                <div className="absolute bottom-2 left-2.5 flex items-center gap-1.5 px-2 py-0.5 rounded bg-console-base/88 border border-console-raised backdrop-blur-sm">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/25"
                    style={{ backgroundColor: spec.room.tileColorA }}
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/25"
                    style={{ backgroundColor: spec.room.tileLineColor }}
                  />
                  <span className="text-[11px] font-mono uppercase text-lab-ink">
                    {spec.contrastRating}
                  </span>
                </div>

                {isSelected && (
                  <div className="absolute top-2.5 right-2.5">
                    <BracketChip tone="cyan" dot>
                      <Check className="w-2.5 h-2.5" /> ACTIVE
                    </BracketChip>
                  </div>
                )}
              </ArenaViewportPreview>

              <div className="space-y-1 px-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-widest text-lab-label">
                    {spec.archetypeLabel}
                  </span>
                  <span className="text-[11px] font-mono text-lab-label">
                    {spec.lightingProfile}
                  </span>
                </div>
                <div className={`font-display font-bold text-sm uppercase tracking-wide ${isSelected ? 'text-console-cyan' : 'text-lab-peak'}`}>
                  {spec.label}
                </div>
                <p className="text-xs font-sans text-lab-ink/85 leading-relaxed">{spec.tagline}</p>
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
  if (!open) return null;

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
              className={`group lock-on-card tactile-press text-left rounded-md p-3.5 cursor-pointer flex flex-col gap-3 console-focus ${
                isSelected
                  ? 'console-card-selected'
                  : 'lab-surface-hairline hover:border-lab-bevel'
              }`}
            >
              <div className="h-24 rounded-md console-well flex items-center justify-center relative">
                <TargetShapePreviewGraphic
                  shape={spec.id}
                  sizePx={52}
                  targetColor={config.targetColor}
                  customUrl={spec.id === 'custom' ? customFilePreview ?? undefined : undefined}
                  active={isSelected}
                />
                {isSelected && (
                  <span className="absolute top-2 right-2">
                    <BracketChip tone="cyan" dot>
                      <Check className="w-2.5 h-2.5" /> ON
                    </BracketChip>
                  </span>
                )}
              </div>
              <div className="space-y-0.5">
                <div className="text-[11px] font-mono uppercase tracking-widest text-lab-label">
                  {spec.geometryType}
                </div>
                <div className={`font-display font-bold text-sm uppercase ${isSelected ? 'text-console-cyan' : 'text-lab-peak'}`}>
                  {spec.label}
                </div>
                <p className="text-xs font-sans text-lab-ink/85 leading-snug">{spec.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom PNG uploader banner */}
      <div className="p-4 rounded-lg console-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-md console-well flex items-center justify-center overflow-hidden shrink-0">
            <TargetShapePreviewGraphic
              shape="custom"
              sizePx={40}
              customUrl={customFilePreview ?? undefined}
            />
          </div>
          <div>
            <div className="text-xs font-display font-bold uppercase text-console-bright">
              Custom Target PNG Texture
            </div>
            <div className="text-[11px] text-console-text/85 mt-0.5">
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
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-console-raised/60 hover:bg-console-raised text-console-bright text-xs font-display font-semibold uppercase tracking-wide border border-console-muted transition-colors">
            <Upload className="w-3.5 h-3.5" />
            {customFilePreview ? 'Replace PNG' : 'Upload PNG'}
          </span>
        </label>
      </div>

      {/* Target Color Picker + Live Arena Background Preview */}
      <div className="p-4 rounded-lg console-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-display font-bold uppercase text-console-bright">
              Target Color &amp; Live Background Contrast
            </div>
            <div className="text-[11px] font-mono text-signal-ok">
              Visual customization only — stays Ranked Leaderboard Eligible
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {VISUAL_COLOR_PRESETS.map((c) => {
              const sel = (config.targetColor ?? DEFAULT_TARGET_COLOR).toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={`mdl-tc-${c.id}`}
                  type="button"
                  onClick={() => onUpdateConfig({ targetColor: c.hex })}
                  title={c.label}
                  className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                    sel ? 'border-white scale-110 ring-1 ring-console-cyan' : 'border-white/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
            <input
              type="color"
              value={config.targetColor ?? DEFAULT_TARGET_COLOR}
              onChange={(e) => onUpdateConfig({ targetColor: e.target.value })}
              aria-label="Custom target hex color"
              className="w-7 h-6 rounded-sm bg-transparent border border-lab-rule cursor-pointer ml-1"
            />
          </div>
        </div>

        <ArenaViewportPreview
          theme={getArenaThemeSpec(config.arenaTheme)}
          targetShape={config.targetShape}
          targetColor={config.targetColor}
          customTargetUrl={customFilePreview ?? undefined}
          heightClass="h-28"
        >
          <div className="pointer-events-none -mt-3 absolute flex items-center justify-center">
            <CrosshairPreview
              style={config.crosshair}
              size={Math.max(14, Math.min(34, Math.round(getEffectiveCrosshairSizePx(config) * 0.78)))}
              active
              interactive={false}
              customUrl={config.customCrosshairUrl}
              color={config.crosshairColor}
            />
          </div>
        </ArenaViewportPreview>
      </div>

      {/* Size Calibration Panel inside modal */}
      <div className="p-4 rounded-lg console-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-display font-bold uppercase text-console-bright">
              Virtual Target Diameter Calibration
            </div>
            <div className="text-[11px] font-mono text-console-text/85">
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
                  className={`px-3 py-1.5 rounded text-[11px] font-mono uppercase border transition-colors cursor-pointer console-focus ${
                    sel
                      ? 'bg-console-raised text-console-bright border-console-bright'
                      : 'bg-console-base border-console-raised text-console-text hover:text-console-bright hover:border-console-muted'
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
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded text-[11px] font-mono uppercase border transition-colors cursor-pointer console-focus ${
                config.targetSize === 'custom'
                  ? 'bg-console-raised text-console-bright border-console-bright'
                  : 'bg-console-base border-console-raised text-console-text hover:text-console-bright hover:border-console-muted'
              }`}
            >
              <Sliders className="w-3 h-3" /> Custom
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 pt-1">
          <span className="text-[10px] font-mono text-console-text/80 w-10">
            {CUSTOM_SIZE_MIN_MM}mm
          </span>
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
            className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer bg-console-raised [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-console-bright [&::-webkit-slider-thumb]:cursor-pointer console-focus"
          />
          <span className="text-[10px] font-mono text-console-text/80 w-12 text-right">
            {CUSTOM_SIZE_MAX_MM}mm
          </span>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2 text-[10px] font-mono text-console-text/80">
            <RotateCcw className="w-3 h-3" />
            <span>Scale presets reset custom override automatically.</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded console-cta-primary font-display font-bold text-xs uppercase tracking-wider cursor-pointer console-focus"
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
  onUpdateConfig: (partial: Partial<SessionConfig>) => void;
}> = ({ open, onClose, config, onSelectCrosshair, onUpdateConfig }) => {
  if (!open) return null;

  const activeThemeSpec = getArenaThemeSpec(config.arenaTheme);
  const activeSize: CrosshairSize = config.crosshairSize ?? 'medium';
  const effectiveCrosshairPx = getEffectiveCrosshairSizePx(config);

  return (
    <ConfigGalleryModal
      open={open}
      onClose={onClose}
      badgeText="RETICLE STUDIO // 5 OPTIC PATTERNS"
      title="Select Aiming Crosshair"
      subtitle={`Previewing reticle pattern and ${effectiveCrosshairPx}px scale against your active ${activeThemeSpec.label} backdrop.`}
    >
      {/* Inline Crosshair Size Bar inside Reticle Gallery */}
      <div className="mb-4 p-3.5 rounded-md console-well flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono uppercase tracking-wider text-console-cyan font-semibold">
              Reticle Size:
            </span>
            <span className="font-mono font-bold text-sm text-lab-peak tabular-nums">
              {effectiveCrosshairPx}px
            </span>
          </div>

          <div className="flex-1 flex items-center gap-3">
            <input
              type="range"
              min={CROSSHAIR_SIZE_MIN_PX}
              max={CROSSHAIR_SIZE_MAX_PX}
              step={2}
              value={effectiveCrosshairPx}
              onChange={(e) =>
                onUpdateConfig({ crosshairSize: 'custom', crosshairSizePx: Number(e.target.value) })
              }
              aria-label="Gallery crosshair size slider"
              className="flex-1 min-w-0 h-1.5 rounded-full appearance-none cursor-pointer bg-lab-bevel [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-console-cyan [&::-webkit-slider-thumb]:cursor-pointer console-focus"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              {(['small', 'medium', 'large'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      crosshairSize: preset,
                      crosshairSizePx: CROSSHAIR_SIZE_PRESETS[preset],
                    })
                  }
                  aria-pressed={activeSize === preset}
                  className={`px-2.5 py-1 rounded-sm text-[11px] font-mono uppercase border cursor-pointer ${
                    activeSize === preset
                      ? 'bg-lab-chassis border-console-cyan text-console-cyan font-semibold'
                      : 'bg-lab-void border-lab-rule text-lab-label hover:text-lab-peak'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-2.5 border-t border-lab-rule flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
            Reticle Color <span className="text-signal-ok">(Ranked Eligible)</span>
          </span>
          <div className="flex items-center gap-1.5">
            {VISUAL_COLOR_PRESETS.map((c) => {
              const sel = (config.crosshairColor ?? DEFAULT_CROSSHAIR_COLOR).toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={`mdl-cc-${c.id}`}
                  type="button"
                  onClick={() => onUpdateConfig({ crosshairColor: c.hex })}
                  title={c.label}
                  className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
                    sel ? 'border-white scale-110 ring-1 ring-console-cyan' : 'border-white/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
            <input
              type="color"
              value={config.crosshairColor ?? DEFAULT_CROSSHAIR_COLOR}
              onChange={(e) => onUpdateConfig({ crosshairColor: e.target.value })}
              aria-label="Custom crosshair hex color"
              className="w-6 h-5 rounded-sm bg-transparent border border-lab-rule cursor-pointer ml-1"
            />
          </div>
        </div>
      </div>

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
              className={`group lock-on-card tactile-press text-left rounded-md p-3.5 cursor-pointer flex flex-col gap-3 console-focus ${
                isSelected
                  ? 'console-card-selected'
                  : 'lab-surface-hairline hover:border-lab-bevel'
              }`}
            >
              <ArenaViewportPreview
                theme={activeThemeSpec}
                targetShape={config.targetShape}
                targetColor={config.targetColor}
                customTargetUrl={config.customTargetUrl}
                heightClass="h-32"
              >
                <div className="pointer-events-none -mt-3 absolute flex items-center justify-center">
                  <CrosshairPreview
                    style={opt.id}
                    size={effectiveCrosshairPx}
                    active={isSelected || true}
                    customUrl={config.customCrosshairUrl}
                    color={config.crosshairColor}
                  />
                </div>

                {isSelected && (
                  <div className="absolute top-2.5 right-2.5">
                    <BracketChip tone="cyan" dot>
                      <Check className="w-2.5 h-2.5" /> ACTIVE
                    </BracketChip>
                  </div>
                )}
              </ArenaViewportPreview>

              <div className="space-y-0.5 px-0.5">
                <div className={`font-display font-bold text-sm uppercase tracking-wide ${isSelected ? 'text-console-cyan' : 'text-lab-peak'}`}>
                  {opt.label}
                </div>
                <div className="text-xs font-mono text-lab-label">{opt.desc}</div>
              </div>
            </button>
          );
        })}
      </div>
    </ConfigGalleryModal>
  );
};

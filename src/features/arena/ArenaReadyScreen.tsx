import React, { useEffect } from 'react';
import {
  Activity,
  ArrowLeft,
  Clock,
  Crosshair,
  Maximize2,
  Palette,
  Play,
  Sliders,
  Target,
} from 'lucide-react';
import {
  ArenaTheme,
  AudioThemeId,
  CROSSHAIR_SIZE_MAX_PX,
  CROSSHAIR_SIZE_MIN_PX,
  DEFAULT_AUDIO_THEME_ID,
  DEFAULT_CROSSHAIR_COLOR,
  DEFAULT_TARGET_COLOR,
  SessionConfig,
  VISUAL_COLOR_PRESETS,
} from '../../types';
import { Button } from '../../components/ui/Button';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { BracketChip } from '../../components/ui/BracketChip';
import { InteractiveParticleObject } from '../../components/three/InteractiveParticleObject';
import { AudioSettingsCard } from '../../components/audio/AudioSettingsCard';
import type { AudioVolumeSettings } from '../../audio/types';
import {
  clampCrosshairSizePx,
  CrosshairPreview,
  getCrosshairLabel,
  getEffectiveCrosshairSizePx,
} from '../../utils/crosshair';
import { getCategoryDefinition, getModeDefinition } from '../../engine/modes';
import { evaluateRankedEligibility, resolveConfiguredDiameterMm } from '../../engine/ranked';
import { getWeaponDefinition } from '../../engine/weapons';
import { ARENA_THEMES, getArenaThemeDefinition } from '../../engine/arenas';
import { preloadWeaponModels } from './WeaponMeshes';
import { preloadEnvironmentAssets } from './ArenaGLBProps';

interface ArenaReadyScreenProps {
  config: SessionConfig;
  playlistStatus?: {
    name: string;
    stepIndex: number;
    totalSteps: number;
  } | null;
  audioVolumeSettings: AudioVolumeSettings;
  onSelectAudioTheme: (themeId: AudioThemeId) => void;
  onUpdateAudioVolume: (partial: Partial<AudioVolumeSettings>) => void;
  onUpdateConfig?: (partial: Partial<SessionConfig>) => void;
  onStartSession: () => void;
  onBackToDashboard: () => void;
}

export const ArenaReadyScreen: React.FC<ArenaReadyScreenProps> = ({
  config,
  playlistStatus = null,
  audioVolumeSettings,
  onSelectAudioTheme,
  onUpdateAudioVolume,
  onUpdateConfig,
  onStartSession,
  onBackToDashboard,
}) => {
  const modeDef = getModeDefinition(config.mode);
  const categoryDef = getCategoryDefinition(modeDef.category);
  const themeDef = getArenaThemeDefinition(config.arenaTheme);
  const weaponDef = getWeaponDefinition(config.weapon);
  const rankedReport = evaluateRankedEligibility(config, false);

  // Preload active weapon & biome GLB props during Pre-Flight Staging so countdown/play starts stutter-free
  useEffect(() => {
    preloadWeaponModels(config.weapon);
    preloadEnvironmentAssets(config.arenaTheme);
  }, [config.arenaTheme, config.weapon]);

  const diameterMm = resolveConfiguredDiameterMm(config);
  const effectiveMm = Math.round(diameterMm * modeDef.radiusScale);
  const effectiveCrosshairPx = getEffectiveCrosshairSizePx(config);
  const activeTargetColor = config.targetColor ?? DEFAULT_TARGET_COLOR;
  const activeCrosshairColor = config.crosshairColor ?? DEFAULT_CROSSHAIR_COLOR;

  const sizeLabel =
    modeDef.radiusScale !== 1
      ? `${effectiveMm}mm (${config.targetSize})`
      : config.targetSize === 'custom'
        ? `Custom — ${diameterMm}mm`
        : `${config.targetSize.charAt(0).toUpperCase() + config.targetSize.slice(1)} — ${diameterMm}mm`;

  const shapeLabel =
    config.targetShape === 'custom'
      ? 'Custom PNG'
      : config.targetShape.charAt(0).toUpperCase() + config.targetShape.slice(1);

  return (
    <div className="w-full animate-fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch xl:min-h-[calc(100vh-9.5rem)]">
        {/* ── COL 1 (4/12 on xl): SELECTED DRILL, 3D BULLET PREVIEW & START ACTION ── */}
        <InstrumentPanel
          variant="hero"
          className="lg:col-span-5 xl:col-span-4 p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-lab-rule">
              <span className="text-xs font-mono uppercase tracking-[0.2em] text-console-cyan flex items-center gap-2 font-semibold">
                <span className="w-2 h-2 rounded-full bg-console-cyan animate-pulse" />
                Pre-Flight Staging
              </span>
              <span className="text-xs font-mono uppercase text-lab-label">
                {(config.difficulty ?? 'standard').toUpperCase()}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <BracketChip tone="neutral">{categoryDef.label}</BracketChip>
              <BracketChip tone={rankedReport.eligible ? 'ok' : 'warn'} dot>
                {rankedReport.eligible ? 'Ranked Eligible' : 'Unranked Session'}
              </BracketChip>
              {config.isBenchmark && <BracketChip tone="warn">60s Benchmark</BracketChip>}
              {playlistStatus && (
                <BracketChip tone="ok">
                  {playlistStatus.name} &bull; {playlistStatus.stepIndex + 1}/{playlistStatus.totalSteps}
                </BracketChip>
              )}
            </div>

            <div>
              <h1 className="text-3xl sm:text-4xl font-display font-bold uppercase tracking-wide text-lab-peak leading-tight">
                {modeDef.name}
              </h1>
              <p className="text-sm sm:text-base font-sans text-lab-ink/90 mt-2 leading-relaxed">
                {modeDef.objective}
              </p>
              {!rankedReport.eligible && (
                <div className="mt-3 p-2.5 rounded-sm bg-signal-warn/10 border border-signal-warn/35 text-xs font-mono text-signal-warn leading-relaxed">
                  Unranked: {rankedReport.reasons.join(' · ')}. Full results, history &amp; AIMY coaching stay active.
                </div>
              )}
            </div>
          </div>

          {/* 3D Ballistic Projectile (Bullet) Bay scaling cleanly to fill available vertical space */}
          <div className="relative w-full flex-1 min-h-[200px] sm:min-h-[235px] rounded-sm console-well overflow-hidden">
            <InteractiveParticleObject
              variant="projectile"
              scale={1.22}
              className="w-full h-full"
              hint="DRAG 3D PROJECTILE"
            />
            <div className="pointer-events-none absolute top-2.5 left-3 flex items-center gap-2 px-2.5 py-1 rounded-sm bg-lab-void/85 border border-lab-rule text-xs font-mono uppercase text-lab-ink">
              <span
                className="w-3 h-3 rounded-full border border-white/35 shrink-0"
                style={{ backgroundColor: activeTargetColor }}
              />
              <span>
                {shapeLabel} &bull; {effectiveMm}mm
              </span>
            </div>
          </div>

          {/* Primary Launch CTA */}
          <div className="space-y-2.5 pt-1">
            <Button
              variant="primary"
              size="lg"
              icon={<Play className="w-5 h-5 fill-current" />}
              onClick={onStartSession}
              fullWidth
              className="py-3.5 text-base"
            >
              Start Session
            </Button>
            <Button
              variant="outline"
              size="md"
              icon={<ArrowLeft className="w-4 h-4" />}
              onClick={onBackToDashboard}
              fullWidth
              className="py-2.5 text-sm"
            >
              Back to Dashboard
            </Button>
            <p className="text-center text-xs font-mono text-lab-label uppercase tracking-wider pt-0.5">
              First-Person Pointer Lock &bull; Center Ray &bull; Esc to Pause
            </p>
          </div>
        </InstrumentPanel>

        {/* ── COL 2 (4/12 on xl): MISSION PARAMETERS & QUICK CUSTOMIZATION ── */}
        <InstrumentPanel
          variant="surface"
          className="lg:col-span-7 xl:col-span-4 overflow-hidden flex flex-col justify-between"
        >
          <div className="flex-1 flex flex-col justify-between">
            <div>
              <SectionHeader
                index="PRE"
                eyebrow="Mission Parameters"
                title="Arena & Reticle Setup"
                statusLabel="DURATION"
                statusValue={`${config.duration}s`}
                ruler
              />

              {/* Readable Parameter Readout Grid */}
              <div className="grid grid-cols-2 divide-x divide-y divide-lab-rule border-b border-lab-rule">
                <div className="p-3.5 sm:p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-mono text-lab-label uppercase tracking-wider">
                    <Target className="w-4 h-4 text-console-cyan shrink-0" /> Mode &amp; Timer
                  </div>
                  <div className="text-sm font-display font-bold text-lab-peak uppercase leading-snug">
                    {modeDef.name} &bull; {config.duration}s
                  </div>
                </div>

                <div className="p-3.5 sm:p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-mono text-lab-label uppercase tracking-wider">
                    <Clock className="w-4 h-4 text-console-cyan shrink-0" /> Weapon
                  </div>
                  <div className="text-sm font-display font-bold text-lab-peak uppercase leading-snug">
                    {weaponDef.name}
                  </div>
                </div>

                <div className="p-3.5 sm:p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-mono text-lab-label uppercase tracking-wider">
                    <Maximize2 className="w-4 h-4 shrink-0" /> Target Profile
                  </div>
                  <div className="text-sm font-mono font-semibold text-lab-peak leading-snug tabular-nums">
                    {shapeLabel} &bull; {sizeLabel}
                  </div>
                </div>

                <div className="p-3.5 sm:p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-mono text-lab-label uppercase tracking-wider">
                    <Sliders className="w-4 h-4 shrink-0" /> Reticle
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-sm console-well flex items-center justify-center shrink-0 overflow-hidden">
                      <CrosshairPreview
                        style={config.crosshair ?? 'plus'}
                        size={Math.max(12, Math.min(26, Math.round(effectiveCrosshairPx * 0.85)))}
                        active
                        interactive={false}
                        customUrl={config.customCrosshairUrl}
                        color={activeCrosshairColor}
                      />
                    </div>
                    <span className="text-sm font-mono font-semibold text-lab-peak tabular-nums truncate">
                      {getCrosshairLabel(config.crosshair ?? 'plus')} &bull; {effectiveCrosshairPx}px
                    </span>
                  </div>
                </div>

                <div className="col-span-2 p-3.5 sm:p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-mono text-lab-label uppercase tracking-wider">
                    <Activity className="w-4 h-4 text-console-cyan shrink-0" /> Target Behaviour
                  </div>
                  <div className="text-sm font-sans text-lab-ink/90 leading-relaxed">
                    {modeDef.targetBehavior}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Ranked-Safe Visual Customization Controls */}
            <div className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col justify-center">
              {/* Arena Background Selector with larger preview thumbnail */}
              <div className="flex items-center gap-3.5">
                <img
                  src={themeDef.previewPng}
                  alt={themeDef.label}
                  className="w-28 h-16 rounded-sm object-cover border border-lab-bevel shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <label
                    htmlFor="briefing-arena-select"
                    className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-lab-label"
                  >
                    <Palette className="w-3.5 h-3.5 text-console-cyan" />
                    <span>Background Arena</span>
                  </label>
                  {onUpdateConfig ? (
                    <select
                      id="briefing-arena-select"
                      value={config.arenaTheme}
                      onChange={(e) =>
                        onUpdateConfig({ arenaTheme: e.target.value as ArenaTheme })
                      }
                      className="w-full px-3 py-2 rounded-sm bg-lab-void border border-lab-rule hover:border-lab-bevel focus:border-console-cyan text-sm font-mono text-lab-peak outline-none console-focus cursor-pointer"
                    >
                      {ARENA_THEMES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="text-sm font-display font-bold uppercase text-lab-peak truncate">
                      {themeDef.label}
                    </div>
                  )}
                </div>
              </div>

              {/* Target Color & Crosshair Color Pickers */}
              {onUpdateConfig && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-sm console-well space-y-2">
                    <span className="block text-xs font-mono uppercase tracking-wider text-lab-label">
                      Target Color
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {VISUAL_COLOR_PRESETS.map((c) => {
                        const sel = activeTargetColor.toLowerCase() === c.hex.toLowerCase();
                        return (
                          <button
                            key={`br-tc-${c.id}`}
                            type="button"
                            onClick={() => onUpdateConfig({ targetColor: c.hex })}
                            aria-label={`Target color: ${c.label}`}
                            title={c.label}
                            className={`w-5 h-5 rounded-full border cursor-pointer transition-transform console-focus ${
                              sel
                                ? 'border-white scale-115 ring-2 ring-console-cyan'
                                : 'border-white/25 hover:scale-105'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-3 rounded-sm console-well space-y-2">
                    <span className="block text-xs font-mono uppercase tracking-wider text-lab-label">
                      Crosshair Color
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {VISUAL_COLOR_PRESETS.map((c) => {
                        const sel = activeCrosshairColor.toLowerCase() === c.hex.toLowerCase();
                        return (
                          <button
                            key={`br-cc-${c.id}`}
                            type="button"
                            onClick={() => onUpdateConfig({ crosshairColor: c.hex })}
                            aria-label={`Crosshair color: ${c.label}`}
                            title={c.label}
                            className={`w-5 h-5 rounded-full border cursor-pointer transition-transform console-focus ${
                              sel
                                ? 'border-white scale-115 ring-2 ring-console-cyan'
                                : 'border-white/25 hover:scale-105'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Crosshair Size Control (12px–64px, defaults to 16px) */}
              {onUpdateConfig && (
                <div className="p-3.5 rounded-sm console-well space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-lab-label flex items-center gap-2">
                      <Crosshair className="w-4 h-4 text-console-cyan" />
                      <span>Crosshair Size</span>
                    </span>
                    <span className="text-sm font-mono font-bold text-console-cyan tabular-nums">
                      {effectiveCrosshairPx}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={CROSSHAIR_SIZE_MIN_PX}
                    max={CROSSHAIR_SIZE_MAX_PX}
                    step={2}
                    value={effectiveCrosshairPx}
                    onChange={(e) =>
                      onUpdateConfig({
                        crosshairSize: 'custom',
                        crosshairSizePx: clampCrosshairSizePx(Number(e.target.value)),
                      })
                    }
                    aria-label="Briefing crosshair size in pixels"
                    className="w-full h-2 rounded-full appearance-none cursor-pointer bg-lab-bevel [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-console-cyan [&::-webkit-slider-thumb]:cursor-pointer console-focus"
                  />
                </div>
              )}

              {config.targetShape === 'custom' && config.customTargetUrl && (
                <div className="p-3 rounded-sm console-well flex items-center justify-between gap-3">
                  <span className="text-xs font-mono text-lab-label uppercase tracking-wider">
                    Custom PNG Decal
                  </span>
                  <div className="flex items-center gap-2.5">
                    <img
                      src={config.customTargetUrl}
                      alt="Custom target preview"
                      className="w-9 h-9 rounded-sm object-contain bg-lab-void border border-lab-rule"
                    />
                    <BracketChip tone="ok">Loaded</BracketChip>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Compact 3-Step Execution Brief */}
          <div className="grid grid-cols-3 divide-x divide-lab-rule border-t border-lab-rule bg-lab-void/65">
            {[
              { idx: '01', label: 'Aim', desc: 'Clean acquisition' },
              {
                idx: '02',
                label: modeDef.isTracking ? 'Track' : 'Shoot',
                desc: modeDef.isTracking ? 'Stay centered' : 'Confirm center',
              },
              {
                idx: '03',
                label: 'Score',
                desc: modeDef.isTracking ? 'Time on target' : 'Pace & precision',
              },
            ].map((tip) => (
              <div key={tip.label} className="p-3 sm:p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-mono font-semibold uppercase tracking-wider text-lab-peak">
                  <span className="text-console-cyan">{tip.idx}</span>
                  <span>{tip.label}</span>
                </div>
                <p className="text-xs font-sans text-lab-label leading-snug">{tip.desc}</p>
              </div>
            ))}
          </div>
        </InstrumentPanel>

        {/* ── COL 3 (4/12 on xl): SESSION AUDIO THEMES, PREVIEWS & VOLUME MIX ── */}
        <InstrumentPanel
          variant="surface"
          className="lg:col-span-12 xl:col-span-4 overflow-hidden flex flex-col"
        >
          <AudioSettingsCard
            selectedThemeId={config.audioTheme ?? DEFAULT_AUDIO_THEME_ID}
            activeWeaponId={config.weapon}
            volumeSettings={audioVolumeSettings}
            onSelectTheme={onSelectAudioTheme}
            onUpdateVolume={onUpdateAudioVolume}
            compactLayout
          />
        </InstrumentPanel>
      </div>
    </div>
  );
};

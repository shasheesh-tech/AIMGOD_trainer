import React from 'react';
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
  SessionConfig,
} from '../../types';
import { Button } from '../../components/ui/Button';
import { PageFrame } from '../../components/ui/PageFrame';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { BracketChip } from '../../components/ui/BracketChip';
import { InteractiveParticleObject } from '../../components/three/InteractiveParticleObject';
import {
  CrosshairPreview,
  getCrosshairLabel,
  getEffectiveCrosshairSizePx,
} from '../../utils/crosshair';
import { getCategoryDefinition, getModeDefinition } from '../../engine/modes';
import { evaluateRankedEligibility, resolveConfiguredDiameterMm } from '../../engine/ranked';
import { getWeaponDefinition } from '../../engine/weapons';
import { getArenaThemeDefinition } from '../../engine/arenas';

interface ArenaReadyScreenProps {
  config: SessionConfig;
  playlistStatus?: {
    name: string;
    stepIndex: number;
    totalSteps: number;
  } | null;
  onStartSession: () => void;
  onBackToDashboard: () => void;
}

export const ArenaReadyScreen: React.FC<ArenaReadyScreenProps> = ({
  config,
  playlistStatus = null,
  onStartSession,
  onBackToDashboard,
}) => {
  const modeDef = getModeDefinition(config.mode);
  const categoryDef = getCategoryDefinition(modeDef.category);
  const themeDef = getArenaThemeDefinition(config.arenaTheme);
  const weaponDef = getWeaponDefinition(config.weapon);
  const rankedReport = evaluateRankedEligibility(config, false);

  const diameterMm = resolveConfiguredDiameterMm(config);

  const effectiveMm = Math.round(diameterMm * modeDef.radiusScale);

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
    <PageFrame tier="briefing" className="py-3 sm:py-5 animate-fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* ── LEFT 5 COLS: PRE-FLIGHT HERO BAY & PRIMARY LAUNCH ── */}
        <InstrumentPanel
          variant="hero"
          className="lg:col-span-5 p-5 flex flex-col justify-between gap-4"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-lab-rule">
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-console-cyan flex items-center gap-1.5 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                Pre-Flight Staging
              </span>
              <span className="text-[11px] font-mono uppercase text-lab-label">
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
              <h1 className="text-2xl sm:text-3xl font-display font-bold uppercase tracking-wide text-lab-peak leading-tight">
                {modeDef.name}
              </h1>
              <p className="text-[13px] font-sans text-lab-ink/85 mt-1.5 leading-relaxed">
                {modeDef.objective}
              </p>
              {!rankedReport.eligible && (
                <div className="mt-2.5 p-2.5 rounded-sm bg-signal-warn/10 border border-signal-warn/35 text-[11px] font-mono text-signal-warn">
                  Unranked Mode: {rankedReport.reasons.join(' · ')}. Full results, history &amp; AIMY coaching remain enabled, without leaderboard submission.
                </div>
              )}
            </div>
          </div>

          {/* 3D Ballistic Optical Bay */}
          <div className="w-full h-44 sm:h-48 rounded-sm console-well overflow-hidden">
            <InteractiveParticleObject
              variant="projectile"
              scale={1.14}
              className="w-full h-full"
              hint="DRAG 3D PROJECTILE"
            />
          </div>

          {/* Pre-flight CTA dock cleanly above fold */}
          <div className="space-y-2.5 pt-1">
            <Button
              variant="primary"
              size="lg"
              icon={<Play className="w-5 h-5 fill-current" />}
              onClick={onStartSession}
              fullWidth
            >
              Start Session
            </Button>
            <Button
              variant="outline"
              size="md"
              icon={<ArrowLeft className="w-4 h-4" />}
              onClick={onBackToDashboard}
              fullWidth
            >
              Back to Dashboard
            </Button>
            <p className="text-center text-[11px] font-mono text-lab-label uppercase tracking-wider pt-0.5">
              Free Cursor Aim &bull; Raycast Hit Engine &bull; Esc to Pause
            </p>
          </div>
        </InstrumentPanel>

        {/* ── RIGHT 7 COLS: MISSION PARAMETERS INSTRUMENT & PROTOCOL ── */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-4">
          <InstrumentPanel variant="surface" className="overflow-hidden flex-1 flex flex-col">
            <SectionHeader
              index="PRE"
              eyebrow="Mission Parameters"
              title="Arena Instrument Readout"
              statusLabel="DURATION"
              statusValue={`${config.duration}s`}
              ruler
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y divide-lab-rule flex-1">
              <div className="p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-lab-label uppercase tracking-wider">
                  <Target className="w-3.5 h-3.5 text-console-cyan" /> Mode
                </div>
                <div className="text-xs font-display font-bold text-lab-peak uppercase leading-snug">
                  {modeDef.name}
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-lab-label uppercase tracking-wider">
                  <Clock className="w-3.5 h-3.5 text-console-cyan" /> Duration
                </div>
                <div className="text-xl font-display font-bold text-lab-peak tabular-nums">
                  {config.duration}s
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-lab-label uppercase tracking-wider">
                  <Sliders className="w-3.5 h-3.5" /> Target
                </div>
                <div className="text-xs font-display font-bold text-lab-peak uppercase">
                  {shapeLabel}
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-lab-label uppercase tracking-wider">
                  <Maximize2 className="w-3.5 h-3.5" /> Size
                </div>
                <div className="text-xs font-mono font-semibold text-lab-peak leading-snug tabular-nums">
                  {sizeLabel}
                </div>
              </div>

              <div className="col-span-2 sm:col-span-3 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-lab-label uppercase tracking-wider">
                  <Activity className="w-3.5 h-3.5 text-console-cyan" /> Target Behaviour
                </div>
                <div className="text-[13px] font-sans text-lab-ink/90 leading-relaxed">
                  {modeDef.targetBehavior}
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 p-4 space-y-1">
                <div className="text-[11px] font-mono text-lab-label uppercase tracking-wider">
                  Weapon
                </div>
                <div className="text-xs font-display font-bold text-lab-peak uppercase leading-tight">
                  {weaponDef.name}
                </div>
                <div className="text-[11px] font-mono text-lab-label uppercase">
                  {weaponDef.category}
                </div>
              </div>

              <div className="col-span-2 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-lab-label uppercase tracking-wider">
                  <Palette className="w-3.5 h-3.5" /> Arena
                </div>
                <div className="flex items-center gap-3">
                  <img
                    src={themeDef.previewPng}
                    alt={themeDef.label}
                    className="w-14 h-8 rounded-sm object-cover border border-lab-bevel shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-display font-bold uppercase text-lab-peak">
                      {themeDef.label}
                    </div>
                    <div className="text-[11px] font-mono text-lab-label">
                      {themeDef.lightingProfile}
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-span-2 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-lab-label uppercase tracking-wider">
                  <Crosshair className="w-3.5 h-3.5" /> Crosshair
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-sm console-well flex items-center justify-center shrink-0 overflow-hidden">
                    <CrosshairPreview
                      style={config.crosshair ?? 'plus'}
                      size={Math.max(12, Math.min(30, Math.round(getEffectiveCrosshairSizePx(config) * 0.65)))}
                      active
                      customUrl={config.customCrosshairUrl}
                      color={config.crosshairColor}
                    />
                  </div>
                  <span className="text-xs font-mono font-semibold uppercase text-lab-peak">
                    {getCrosshairLabel(config.crosshair ?? 'plus')} ({getEffectiveCrosshairSizePx(config)}px)
                  </span>
                </div>
              </div>

              {config.targetShape === 'custom' && config.customTargetUrl && (
                <div className="col-span-2 sm:col-span-4 p-4 flex items-center justify-between gap-3">
                  <span className="text-[11px] font-mono text-lab-label uppercase tracking-wider">
                    Custom PNG Decal
                  </span>
                  <div className="flex items-center gap-2">
                    <img
                      src={config.customTargetUrl}
                      alt="Custom target preview"
                      className="w-8 h-8 rounded-sm object-contain console-well"
                    />
                    <BracketChip tone="ok">Loaded</BracketChip>
                  </div>
                </div>
              )}
            </div>
          </InstrumentPanel>

          {/* 3-Step Execution Brief */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                idx: '01',
                label: 'Aim',
                desc: 'Acquire targets cleanly with minimal overshoot.',
              },
              {
                idx: '02',
                label: modeDef.isTracking ? 'Track' : 'Shoot',
                desc: modeDef.isTracking
                  ? 'Keep the reticle centered continuously across turns.'
                  : 'Confirm core placement before clicking to eliminate.',
              },
              {
                idx: '03',
                label: 'Score',
                desc: modeDef.isTracking
                  ? 'Time-on-target continuity drives score output.'
                  : 'Decision speed and precision build score & rating.',
              },
            ].map((tip) => (
              <div
                key={tip.label}
                className="lab-surface-hairline rounded-md p-3.5 space-y-1"
              >
                <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-lab-peak">
                  <span className="text-console-cyan">{tip.idx}</span>
                  <span>{tip.label}</span>
                </div>
                <p className="text-[13px] font-sans text-lab-label leading-snug">{tip.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageFrame>
  );
};

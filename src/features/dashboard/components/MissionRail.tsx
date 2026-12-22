import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  History,
  Play,
  Shield,
} from 'lucide-react';
import {
  SessionConfig,
  SessionDuration,
  TrainingCategory,
} from '../../../types';
import { getCategoryDefinition, getModeDefinition } from '../../../engine/modes';
import { evaluateRankedEligibility } from '../../../engine/ranked';
import { getWeaponDefinition } from '../../../engine/weapons';
import { getArenaThemeDefinition } from '../../../engine/arenas';
import {
  CrosshairPreview,
  getCrosshairLabel,
  getEffectiveCrosshairSizePx,
} from '../../../utils/crosshair';
import { InteractiveParticleObject } from '../../../components/three/InteractiveParticleObject';
import { Button } from '../../../components/ui/Button';
import { BracketChip } from '../../../components/ui/BracketChip';

export type DashboardStationId = 'drill' | 'armory' | 'range';

interface MissionRailProps {
  config: SessionConfig;
  activeBestScore?: number;
  effectiveDiameterMm: number;
  onUpdateConfig: (partial: Partial<SessionConfig>) => void;
  onSelectStation: (station: DashboardStationId) => void;
  onOpenGallery: (gallery: 'environment' | 'target' | 'crosshair') => void;
  onStartTraining: () => void;
  onViewHistory: () => void;
}

const DURATION_OPTIONS: { value: SessionDuration; label: string; desc: string }[] = [
  { value: 15, label: '15s', desc: 'Blitz' },
  { value: 30, label: '30s', desc: 'Short' },
  { value: 60, label: '60s', desc: 'Ranked' },
  { value: 90, label: '90s', desc: '1.5m' },
  { value: 120, label: '2m', desc: 'Long' },
  { value: 150, label: '2.5m', desc: 'Ext' },
  { value: 180, label: '3m', desc: 'Max' },
];

function getCategoryMetricsList(cat: TrainingCategory): string[] {
  switch (cat) {
    case 'flick':
      return ['Total Score', 'Accuracy %', 'Hit Interval', 'Acquisition Speed'];
    case 'tracking':
      return ['Track Accuracy %', 'Time on Target', 'Sustained Score', 'Streak'];
    case 'switching':
      return ['Switch Speed (ms)', 'Transition Acc', 'Wrong Clicks', 'Score'];
    case 'reaction':
      return ['Avg Reaction (ms)', 'Fastest Hit', 'Missed Windows', 'Hit Ratio'];
    case 'survival':
      return ['Eliminated', 'Escaped', 'Peak Speed', 'Survival Score'];
  }
}

/**
 * Sticky Mission Command Rail:
 * Hero registration brackets framing live loadout, 3D optic stage, duration, and primary CTA.
 */
export const MissionRail: React.FC<MissionRailProps> = ({
  config,
  activeBestScore,
  effectiveDiameterMm,
  onUpdateConfig,
  onSelectStation,
  onOpenGallery,
  onStartTraining,
  onViewHistory,
}) => {
  const modeDef = getModeDefinition(config.mode);
  const categoryDef = getCategoryDefinition(modeDef.category);
  const weaponDef = getWeaponDefinition(config.weapon);
  const themeDef = getArenaThemeDefinition(config.arenaTheme);
  const crosshairPx = getEffectiveCrosshairSizePx(config);
  const rankedReport = evaluateRankedEligibility(config, false);
  const metrics = getCategoryMetricsList(modeDef.category);

  const [telemetryOpen, setTelemetryOpen] = useState(false);

  type RailRowKey = 'drill' | 'weapon' | 'env' | 'reticle';
  const [pulseKey, setPulseKey] = useState<Partial<Record<RailRowKey, number>>>({});
  const prevVals = useRef<Record<RailRowKey, string>>({
    drill: `${config.mode}-${config.duration}`,
    weapon: config.weapon,
    env: config.arenaTheme,
    reticle: `${config.crosshair}-${crosshairPx}-${config.targetShape}-${effectiveDiameterMm}`,
  });

  useEffect(() => {
    const next: Record<RailRowKey, string> = {
      drill: `${config.mode}-${config.duration}`,
      weapon: config.weapon,
      env: config.arenaTheme,
      reticle: `${config.crosshair}-${crosshairPx}-${config.targetShape}-${effectiveDiameterMm}`,
    };
    const updates: Partial<Record<RailRowKey, number>> = {};
    (['drill', 'weapon', 'env', 'reticle'] as const).forEach((k) => {
      if (prevVals.current[k] !== next[k]) {
        prevVals.current[k] = next[k];
        updates[k] = Date.now();
      }
    });
    if (Object.keys(updates).length > 0) {
      setPulseKey((prev) => ({ ...prev, ...updates }));
    }
  }, [
    config.mode,
    config.duration,
    config.weapon,
    config.arenaTheme,
    config.crosshair,
    crosshairPx,
    config.targetShape,
    effectiveDiameterMm,
  ]);

  const loadoutRows: {
    id: keyof typeof prevVals.current;
    label: string;
    value: string;
    onClick: () => void;
    prefix?: React.ReactNode;
  }[] = [
    {
      id: 'drill',
      label: 'DRILL / TIMER',
      value: `${config.duration}s · ${modeDef.name}`,
      onClick: () => onSelectStation('drill'),
    },
    {
      id: 'weapon',
      label: 'WEAPON',
      value: weaponDef.shortName,
      onClick: () => onSelectStation('armory'),
    },
    {
      id: 'env',
      label: 'ENVIRONMENT',
      value: themeDef.label,
      onClick: () => onOpenGallery('environment'),
      prefix: (
        <span
          className="w-2 h-2 rounded-full border border-white/30 shrink-0"
          style={{ backgroundColor: themeDef.room.tileLineColor }}
        />
      ),
    },
    {
      id: 'reticle',
      label: 'RETICLE / TARGET',
      value: `${getCrosshairLabel(config.crosshair)} (${crosshairPx}px) · ${effectiveDiameterMm}mm`,
      onClick: () => onOpenGallery('crosshair'),
      prefix: (
        <CrosshairPreview
          style={config.crosshair}
          size={Math.max(12, Math.min(18, Math.round(crosshairPx * 0.44)))}
          active
          customUrl={config.customCrosshairUrl}
          color={config.crosshairColor}
        />
      ),
    },
  ];

  return (
    <>
      {/* ── COMPACT TOP COMMAND BAND FOR <1280px (Tablet & Mobile) ───────── */}
      <section
        aria-label="Mission summary"
        className="xl:hidden lab-hero-frame rounded-md p-4 space-y-3.5"
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-lab-label">
                MISSION COMMAND
              </span>
              <BracketChip tone="neutral">{categoryDef.label}</BracketChip>
              <BracketChip tone="neutral">{modeDef.difficulty}</BracketChip>
              {activeBestScore !== undefined && (
                <BracketChip tone="ok">PB {activeBestScore.toLocaleString()}</BracketChip>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold uppercase tracking-wide text-lab-peak">
              {modeDef.name}
            </h1>
            <p className="text-[13px] font-sans text-lab-ink/85 line-clamp-2">{modeDef.objective}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {DURATION_OPTIONS.map((d) => {
              const sel = config.duration === d.value;
              return (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => onUpdateConfig({ duration: d.value })}
                  aria-pressed={sel}
                  className={`lock-on-card tactile-press px-2.5 py-1.5 rounded-sm text-[11px] font-mono uppercase border cursor-pointer console-focus ${
                    sel
                      ? 'bg-lab-chassis border-lab-peak text-lab-peak font-semibold'
                      : 'bg-lab-void border-lab-rule text-lab-label hover:text-lab-peak hover:border-lab-bevel'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {loadoutRows.map((row) => (
            <button
              key={`${row.id}-${pulseKey[row.id] ?? 0}`}
              type="button"
              onClick={row.onClick}
              className={`group px-3 py-2 rounded-sm console-well hover:border-lab-bevel text-left cursor-pointer console-focus ${
                pulseKey[row.id] ? 'animate-rail-pulse' : ''
              }`}
            >
              <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
                {row.label}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs font-mono font-semibold text-lab-peak truncate">
                <span className="inline-flex shrink-0">{row.prefix}</span>
                <span className="truncate">{row.value}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ── DESKTOP STICKY RIGHT MISSION RAIL (>=1280px) ─────────────────── */}
      <aside
        aria-label="Mission Command Rail"
        className="hidden xl:flex xl:w-[368px] min-[1800px]:w-[396px] shrink-0 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] lab-hero-frame rounded-md flex-col overflow-hidden"
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
          {/* Identity & Active Drill */}
          <div className="space-y-2 pb-2.5 border-b border-lab-rule lab-header-ruler">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-console-cyan flex items-center gap-1.5 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
                MISSION COMMAND
              </span>
              {activeBestScore !== undefined && (
                <BracketChip tone="ok">PB {activeBestScore.toLocaleString()}</BracketChip>
              )}
            </div>

            <h1 className={`text-xl sm:text-2xl font-display font-bold uppercase tracking-wide leading-tight title-${categoryDef.id}`}>
              {modeDef.name}
            </h1>

            <div className="flex flex-wrap items-center gap-1.5">
              <BracketChip tone="neutral">{categoryDef.label}</BracketChip>
              <BracketChip tone={rankedReport.eligible ? 'ok' : 'warn'} dot>
                {rankedReport.eligible ? 'Ranked' : 'Unranked'}
              </BracketChip>
            </div>
            {!rankedReport.eligible && (
              <div className="px-2 py-1.5 rounded-sm bg-signal-warn/10 border border-signal-warn/30 text-[11px] font-mono text-signal-warn leading-snug">
                Unranked: {rankedReport.reasons[0]} (Visuals stay Ranked-safe; Results &amp; AIMY remain active).
              </div>
            )}

            <p className="text-[13px] font-sans text-lab-ink/85 leading-snug line-clamp-2">
              {modeDef.objective}
            </p>
          </div>

          {/* Preserved Interactive 3D Optic in Calibrated Optical Well */}
          <div className="w-full h-32 rounded-sm console-well overflow-hidden">
            <InteractiveParticleObject
              variant="scope"
              scale={1.0}
              className="w-full h-full"
              hint="DRAG 3D OPTIC"
            />
          </div>

          {/* LIVE LOADOUT Summary */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-lab-label px-0.5">
              Live Loadout
            </div>
            <div className="space-y-1.5">
              {loadoutRows.map((row) => (
                <button
                  key={`${row.id}-${pulseKey[row.id] ?? 0}`}
                  type="button"
                  onClick={row.onClick}
                  className={`group apple-hover w-full px-3 py-2 rounded-sm console-well hover:border-lab-bevel text-left flex items-center justify-between gap-2 cursor-pointer console-focus ${
                    pulseKey[row.id] ? 'animate-rail-pulse' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
                      {row.label}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-mono font-semibold text-lab-peak truncate">
                      <span className="inline-flex shrink-0">{row.prefix}</span>
                      <span className="truncate">{row.value}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-lab-label group-hover:text-console-cyan group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Session Duration & Telemetry Protocol */}
          <div className="space-y-2.5 pt-2.5 border-t border-lab-rule">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-lab-label flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-console-cyan" />
                Session Duration
              </span>
              <span className="text-xs font-mono font-bold text-console-cyan tabular-nums">
                {config.duration}s {config.duration === 60 ? '(Ranked)' : '(Unranked)'}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {DURATION_OPTIONS.map((d) => {
                const sel = config.duration === d.value;
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => onUpdateConfig({ duration: d.value })}
                    aria-pressed={sel}
                    className={`lock-on-card apple-hover py-1.5 px-0.5 rounded-sm border text-center cursor-pointer console-focus ${
                      sel
                        ? 'apple-tab-shiny text-lab-peak font-semibold'
                        : 'bg-lab-void border-lab-rule text-lab-label hover:text-lab-peak hover:border-lab-bevel'
                    }`}
                  >
                    <div className="font-mono text-[11px] tabular-nums">{d.label}</div>
                  </button>
                );
              })}
            </div>

            {/* Collapsible Telemetry Disclosure */}
            <div className="rounded-sm console-well overflow-hidden">
              <button
                type="button"
                onClick={() => setTelemetryOpen((v) => !v)}
                aria-expanded={telemetryOpen}
                className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-lab-label hover:text-lab-peak cursor-pointer console-focus"
              >
                <span className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-lab-label" />
                  Telemetry ({categoryDef.label})
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-lab-label transition-transform duration-150 ${
                    telemetryOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {telemetryOpen && (
                <div className="px-3 pb-2.5 pt-1.5 border-t border-lab-rule flex flex-wrap gap-1.5">
                  {metrics.map((m) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 rounded-sm bg-lab-chassis border border-lab-rule text-[11px] font-mono text-lab-ink"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pinned White Primary Launch CTA */}
        <div className="shrink-0 p-4 border-t border-lab-rule bg-[#101010] space-y-2">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Play className="w-4 h-4 fill-current" />}
            onClick={onStartTraining}
          >
            Enter Arena Briefing
          </Button>
          <Button
            variant="secondary"
            size="sm"
            fullWidth
            icon={<History className="w-3.5 h-3.5" />}
            onClick={onViewHistory}
          >
            Session History
          </Button>
        </div>
      </aside>

      {/* ── STICKY BOTTOM ACTION BAR FOR <1280px (Tablet & Mobile) ───────── */}
      <div className="xl:hidden fixed bottom-0 inset-x-0 z-40 border-t border-lab-rule bg-[#0B0B0B]/95 backdrop-blur-md px-4 py-3">
        <div className="max-w-[1440px] mx-auto flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            icon={<History className="w-4 h-4" />}
            onClick={onViewHistory}
            className="shrink-0"
          >
            <span className="hidden sm:inline">History</span>
          </Button>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            icon={<Play className="w-4 h-4 fill-current" />}
            onClick={onStartTraining}
          >
            Enter Arena Briefing
          </Button>
        </div>
      </div>
    </>
  );
};

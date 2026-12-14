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
import { getWeaponDefinition } from '../../../engine/weapons';
import { getArenaThemeDefinition } from '../../../engine/arenas';
import { CrosshairPreview, getCrosshairLabel } from '../../../utils/crosshair';
import { InteractiveParticleObject } from '../../../components/three/InteractiveParticleObject';
import { Button } from '../../../components/ui/Button';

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
  { value: 30, label: '30s', desc: 'Std' },
  { value: 60, label: '60s', desc: '1m' },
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
 * - Desktop (>=1280px): 360px sticky right column with scrollable interior & pinned CTA.
 * - Tablet/Mobile (<1280px): compact top summary band + sticky bottom action bar.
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
  const metrics = getCategoryMetricsList(modeDef.category);

  const [telemetryOpen, setTelemetryOpen] = useState(false);

  // Subtle ~340ms pulse per row when its underlying value updates
  type RailRowKey = 'drill' | 'weapon' | 'env' | 'reticle';
  const [pulseKey, setPulseKey] = useState<Partial<Record<RailRowKey, number>>>({});
  const prevVals = useRef<Record<RailRowKey, string>>({
    drill: `${config.mode}-${config.duration}`,
    weapon: config.weapon,
    env: config.arenaTheme,
    reticle: `${config.crosshair}-${config.targetShape}-${effectiveDiameterMm}`,
  });

  useEffect(() => {
    const next: Record<RailRowKey, string> = {
      drill: `${config.mode}-${config.duration}`,
      weapon: config.weapon,
      env: config.arenaTheme,
      reticle: `${config.crosshair}-${config.targetShape}-${effectiveDiameterMm}`,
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
      value: `${getCrosshairLabel(config.crosshair)} · ${effectiveDiameterMm}mm`,
      onClick: () => onOpenGallery('crosshair'),
      prefix: <CrosshairPreview style={config.crosshair} size={13} active />,
    },
  ];

  return (
    <>
      {/* ── COMPACT TOP COMMAND BAND FOR <1280px (Tablet & Mobile) ───────── */}
      <section
        aria-label="Mission summary"
        className="xl:hidden lab-panel console-panel rounded-lg p-4 space-y-3"
      >
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-console-text/80">
                MISSION COMMAND
              </span>
              <span className="px-2 py-0.5 rounded bg-console-base border border-console-raised text-[10px] font-mono uppercase text-console-text">
                {categoryDef.label}
              </span>
              <span className="px-2 py-0.5 rounded bg-console-base border border-console-raised text-[10px] font-mono uppercase text-console-text">
                {modeDef.difficulty}
              </span>
              {activeBestScore !== undefined && (
                <span className="px-2 py-0.5 rounded bg-console-base border border-console-bright/50 text-[10px] font-mono uppercase text-console-bright">
                  PB {activeBestScore.toLocaleString()}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold uppercase tracking-wide title-cyan-chrome truncate">
              {modeDef.name}
            </h1>
            <p className="text-xs text-console-text/85 line-clamp-2">{modeDef.objective}</p>
          </div>

          {/* Duration quick pills on compact top band */}
          <div className="flex flex-wrap items-center gap-1">
            {DURATION_OPTIONS.map((d) => {
              const sel = config.duration === d.value;
              return (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => onUpdateConfig({ duration: d.value })}
                  className={`tactile-press px-2 py-1 rounded text-[10px] font-mono uppercase border cursor-pointer console-focus ${
                    sel
                      ? 'bg-console-raised border-console-bright text-console-bright font-bold shadow-[0_0_12px_rgba(0,240,255,0.18)]'
                      : 'bg-console-base border-console-raised text-console-text hover:border-console-muted'
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 compact loadout summary chips */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {loadoutRows.map((row) => (
            <button
              key={`${row.id}-${pulseKey[row.id] ?? 0}`}
              type="button"
              onClick={row.onClick}
              className={`group interactive-tile px-2.5 py-2 rounded console-well hover:border-console-muted text-left cursor-pointer console-focus ${
                pulseKey[row.id] ? 'animate-rail-pulse' : ''
              }`}
            >
              <div className="text-[9px] font-mono uppercase tracking-widest text-console-text/75">
                {row.label}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-display font-bold uppercase text-console-bright truncate">
                <span className="symbol-interactive inline-flex shrink-0">{row.prefix}</span>
                <span className="truncate">{row.value}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ── DESKTOP STICKY RIGHT MISSION RAIL (>=1280px) ─────────────────── */}
      <aside
        aria-label="Mission Command Rail"
        className="hidden xl:flex xl:w-[360px] shrink-0 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] lab-panel console-panel rounded-lg flex-col overflow-hidden"
      >
        {/* Independently scrollable interior on short viewports */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {/* Identity & Active Drill */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-console-cyan/85 flex items-center gap-1.5 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
                MISSION COMMAND
              </span>
              {activeBestScore !== undefined && (
                <span className="px-2 py-0.5 rounded bg-console-base border border-console-bright/55 text-[10px] font-mono uppercase title-emerald-chrome font-bold">
                  PB {activeBestScore.toLocaleString()}
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-display font-extrabold uppercase tracking-wide title-cyan-chrome leading-tight">
              {modeDef.name}
            </h1>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-console-base border border-console-raised text-[10px] font-mono uppercase text-console-text">
                {categoryDef.label}
              </span>
              <span className="px-2 py-0.5 rounded bg-console-base border border-console-raised text-[10px] font-mono uppercase text-console-text">
                {modeDef.difficulty}
              </span>
            </div>

            <p className="text-xs text-console-text/85 leading-snug line-clamp-2">
              {modeDef.objective}
            </p>
          </div>

          {/* Preserved Interactive 3D Optic in Compact 4:3 Well */}
          <div className="w-full h-28 rounded-md console-well overflow-hidden">
            <InteractiveParticleObject
              variant="scope"
              scale={1.02}
              className="w-full h-full"
              hint="DRAG 3D OPTIC"
            />
          </div>

          {/* LIVE LOADOUT Summary (4 clickable rows with change pulse) */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-console-text/80 px-0.5">
              LIVE LOADOUT
            </div>
            <div className="space-y-1">
              {loadoutRows.map((row) => (
                <button
                  key={`${row.id}-${pulseKey[row.id] ?? 0}`}
                  type="button"
                  onClick={row.onClick}
                  className={`group interactive-tile w-full px-3 py-1.5 rounded-md console-well hover:border-console-muted text-left flex items-center justify-between gap-2 cursor-pointer console-focus ${
                    pulseKey[row.id] ? 'animate-rail-pulse' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[9px] font-mono uppercase tracking-widest text-console-text/75">
                      {row.label}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-display font-bold uppercase text-console-bright truncate">
                      <span className="symbol-interactive inline-flex shrink-0">{row.prefix}</span>
                      <span className="truncate">{row.value}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-console-muted group-hover:text-console-cyan group-hover:translate-x-1 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Session Block: Duration Selector + Collapsible Telemetry Protocol */}
          <div className="space-y-2 pt-2 border-t border-console-raised">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-console-text/80 flex items-center gap-1.5">
                <Clock className="w-3 h-3 text-console-cyan/80" />
                SESSION DURATION
              </span>
              <span className="text-[11px] font-mono font-bold text-console-cyan">
                {config.duration}s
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
                    className={`tactile-press py-1.5 px-0.5 rounded border text-center cursor-pointer console-focus ${
                      sel
                        ? 'bg-console-raised/75 border-console-bright text-console-bright shadow-[0_0_12px_rgba(0,240,255,0.2)]'
                        : 'bg-console-base border-console-raised text-console-text hover:border-console-muted'
                    }`}
                  >
                    <div className="font-mono font-bold text-[10px] tabular-nums">{d.label}</div>
                  </button>
                );
              })}
            </div>

            {/* Collapsible Telemetry Disclosure */}
            <div className="rounded-md console-well overflow-hidden">
              <button
                type="button"
                onClick={() => setTelemetryOpen((v) => !v)}
                aria-expanded={telemetryOpen}
                className="w-full px-3 py-2 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-console-text hover:text-console-bright cursor-pointer console-focus"
              >
                <span className="flex items-center gap-1.5">
                  <Shield className="w-3 h-3 text-console-muted" />
                  TELEMETRY ({categoryDef.label})
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-console-muted transition-transform duration-150 ${
                    telemetryOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {telemetryOpen && (
                <div className="px-3 pb-2.5 pt-1 border-t border-console-raised/70 flex flex-wrap gap-1.5">
                  {metrics.map((m) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 rounded bg-console-panel border border-console-raised text-[10px] font-mono text-console-text"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pinned Launch Footer (always visible inside desktop rail) */}
        <div className="shrink-0 p-4 border-t border-console-raised bg-[#121212] space-y-2">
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
      <div className="xl:hidden fixed bottom-0 inset-x-0 z-40 border-t border-console-raised bg-[#0B0B0B]/95 backdrop-blur-md px-4 py-3">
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

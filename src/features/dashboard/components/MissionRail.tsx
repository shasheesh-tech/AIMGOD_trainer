import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  History,
  Layers,
  Play,
  Shield,
  SlidersHorizontal,
  Swords,
} from 'lucide-react';
import {
  DifficultyPreset,
  SessionConfig,
  SessionDuration,
  TrainingCategory,
  VISUAL_COLOR_PRESETS,
} from '../../../types';
import { getCategoryDefinition, getModeDefinition } from '../../../engine/modes';
import { evaluateRankedEligibility } from '../../../engine/ranked';
import { getWeaponDefinition, WEAPON_LIST } from '../../../engine/weapons';
import { getArenaThemeDefinition } from '../../../engine/arenas';
import {
  CrosshairPreview,
  getCrosshairLabel,
  getEffectiveCrosshairSizePx,
} from '../../../utils/crosshair';
import { ARENA_THEMES, getArenaThemeSpec } from '../ArenaVisualMetadata';
import { TargetSwitchingPreviewCanvas } from '../../auth/TargetSwitchingPreviewCanvas';
import { Button } from '../../../components/ui/Button';
import { BracketChip } from '../../../components/ui/BracketChip';

export type DashboardStationId = 'drill' | 'armory' | 'range';
export type LoadoutSectionKey = 'drill' | 'weapon' | 'env' | 'reticle';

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

const DIFFICULTY_OPTIONS: { id: DifficultyPreset; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'standard', label: 'Standard' },
  { id: 'hard', label: 'Hard' },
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
 * Sticky Mission Command Rail (and responsive <1280px Mission Command Card):
 * Features focal drill identity, interactive 3D Target-Switching preview,
 * clearly separated accordion Live Loadout subsections, telemetry summary,
 * and pinned primary/history navigation actions.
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
  const themeSpec = getArenaThemeSpec(config.arenaTheme);
  const crosshairPx = getEffectiveCrosshairSizePx(config);
  const rankedReport = evaluateRankedEligibility(config, false);
  const metrics = getCategoryMetricsList(modeDef.category);
  const activeDifficulty: DifficultyPreset = config.difficulty ?? 'standard';
  const activeTargetColor = config.targetColor ?? '#0b0d13';

  const [activeSection, setActiveSection] = useState<LoadoutSectionKey | null>('drill');
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [previewHits, setPreviewHits] = useState(0);
  const [pulseKey, setPulseKey] = useState<Partial<Record<LoadoutSectionKey, number>>>({});

  const prevVals = useRef<Record<LoadoutSectionKey, string>>({
    drill: `${config.mode}-${config.duration}-${activeDifficulty}`,
    weapon: config.weapon,
    env: config.arenaTheme,
    reticle: `${config.crosshair}-${crosshairPx}-${config.targetShape}-${effectiveDiameterMm}-${activeTargetColor}`,
  });

  useEffect(() => {
    const next: Record<LoadoutSectionKey, string> = {
      drill: `${config.mode}-${config.duration}-${activeDifficulty}`,
      weapon: config.weapon,
      env: config.arenaTheme,
      reticle: `${config.crosshair}-${crosshairPx}-${config.targetShape}-${effectiveDiameterMm}-${activeTargetColor}`,
    };
    const updates: Partial<Record<LoadoutSectionKey, number>> = {};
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
    activeDifficulty,
    config.weapon,
    config.arenaTheme,
    config.crosshair,
    crosshairPx,
    config.targetShape,
    effectiveDiameterMm,
    activeTargetColor,
  ]);

  const toggleSection = (key: LoadoutSectionKey) => {
    setActiveSection((prev) => (prev === key ? null : key));
  };

  const cycleArena = (delta: number) => {
    const idx = ARENA_THEMES.findIndex((t) => t.id === config.arenaTheme);
    const cur = idx >= 0 ? idx : 0;
    const next = ARENA_THEMES[(cur + delta + ARENA_THEMES.length) % ARENA_THEMES.length];
    onUpdateConfig({ arenaTheme: next.id });
  };

  const loadoutSections: {
    id: LoadoutSectionKey;
    code: string;
    label: string;
    value: string;
    subValue?: string;
    icon: React.ReactNode;
    prefix?: React.ReactNode;
  }[] = [
    {
      id: 'drill',
      code: '01',
      label: 'Drill & Timer',
      value: `${modeDef.name} \u00b7 ${config.duration}s`,
      subValue: `${activeDifficulty.toUpperCase()} \u2022 ${config.duration === 60 ? 'Ranked' : 'Unranked'}`,
      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
    },
    {
      id: 'weapon',
      code: '02',
      label: 'Weapon',
      value: weaponDef.shortName,
      subValue: weaponDef.category,
      icon: <Swords className="w-3.5 h-3.5" />,
    },
    {
      id: 'env',
      code: '03',
      label: 'Environment',
      value: themeDef.label,
      icon: <Layers className="w-3.5 h-3.5" />,
      prefix: (
        <span
          className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
          style={{ backgroundColor: themeDef.room.tileLineColor }}
        />
      ),
    },
    {
      id: 'reticle',
      code: '04',
      label: 'Reticle & Target',
      value: `${getCrosshairLabel(config.crosshair)} \u00b7 ${crosshairPx}px`,
      subValue: `${effectiveDiameterMm}mm Target`,
      icon: <Crosshair className="w-3.5 h-3.5" />,
      prefix: (
        <CrosshairPreview
          style={config.crosshair}
          size={Math.max(14, Math.min(18, Math.round(crosshairPx * 0.48)))}
          active
          customUrl={config.customCrosshairUrl}
          color={config.crosshairColor}
        />
      ),
    },
  ];

  const renderSectionBody = (id: LoadoutSectionKey) => {
    switch (id) {
      case 'drill':
        return (
          <div className="space-y-2.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="uppercase tracking-wider text-[#b7c4d4]">Session Duration</span>
                <span className="text-console-cyan font-semibold tabular-nums">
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
                      title={`${d.label} (${d.desc})`}
                      className={`py-1.5 px-0.5 rounded-sm border text-center cursor-pointer transition-colors console-focus ${
                        sel
                          ? 'bg-console-cyan/18 border-console-cyan text-lab-peak font-semibold'
                          : 'bg-[#0b0e13] border-[#29313d] text-[#a9b7c8] hover:text-lab-peak hover:border-[#4b5665]'
                      }`}
                    >
                      <span className="font-mono text-[11px] tabular-nums">{d.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1e2733]">
              <div className="inline-flex items-center gap-1" role="group" aria-label="Difficulty preset">
                {DIFFICULTY_OPTIONS.map((diff) => {
                  const sel = activeDifficulty === diff.id;
                  return (
                    <button
                      key={diff.id}
                      type="button"
                      onClick={() => onUpdateConfig({ difficulty: diff.id, isBenchmark: false })}
                      aria-pressed={sel}
                      className={`px-2 py-1 rounded-sm border text-[11px] font-mono uppercase cursor-pointer transition-colors console-focus ${
                        sel
                          ? 'bg-console-cyan/15 border-console-cyan/70 text-console-cyan font-semibold'
                          : 'bg-[#0b0e13] border-[#29313d] text-[#a9b7c8] hover:text-lab-peak'
                      }`}
                    >
                      {diff.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onSelectStation('drill')}
                className="text-[11px] font-mono uppercase tracking-wider text-console-cyan hover:text-[#a5f3fc] inline-flex items-center gap-1 cursor-pointer console-focus"
              >
                <span>Drill Library</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );

      case 'weapon':
        return (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              {WEAPON_LIST.map((w) => {
                const sel = config.weapon === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onUpdateConfig({ weapon: w.id })}
                    aria-pressed={sel}
                    className={`px-2.5 py-2 rounded-sm border text-left cursor-pointer transition-colors console-focus ${
                      sel
                        ? 'bg-console-cyan/15 border-console-cyan/70 text-lab-peak'
                        : 'bg-[#0b0e13] border-[#29313d] text-[#c2cddb] hover:border-[#4b5665] hover:text-lab-peak'
                    }`}
                  >
                    <div className="font-display text-xs font-bold uppercase tracking-wide truncate">
                      {w.shortName}
                    </div>
                    <div className="text-[11px] font-mono text-[#90a2b6] truncate">
                      {w.category}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end pt-1 border-t border-[#1e2733]">
              <button
                type="button"
                onClick={() => onSelectStation('armory')}
                className="text-[11px] font-mono uppercase tracking-wider text-console-cyan hover:text-[#a5f3fc] inline-flex items-center gap-1 cursor-pointer console-focus"
              >
                <span>Inspect 3D Model in 02 Armory</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );

      case 'env':
        return (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 p-2 rounded-sm bg-[#0b0e13] border border-[#262f3b]">
              {themeSpec.previewPng && (
                <img
                  src={themeSpec.previewPng}
                  alt={themeDef.label}
                  className="w-16 h-10 rounded-sm object-cover border border-white/15 shrink-0"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-display font-bold uppercase tracking-wide text-lab-peak truncate">
                  {themeDef.label}
                </div>
                <div className="text-[11px] font-mono text-[#9fb0c4] truncate">
                  Visual Range &bull; Ranked-safe
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => cycleArena(-1)}
                  aria-label="Previous environment"
                  className="p-1.5 rounded-sm border border-[#2d3644] bg-[#12161e] text-[#cbd5e1] hover:text-console-cyan hover:border-console-cyan/60 cursor-pointer console-focus"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => cycleArena(1)}
                  aria-label="Next environment"
                  className="p-1.5 rounded-sm border border-[#2d3644] bg-[#12161e] text-[#cbd5e1] hover:text-console-cyan hover:border-console-cyan/60 cursor-pointer console-focus"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1e2733]">
              <button
                type="button"
                onClick={() => onSelectStation('range')}
                className="text-[11px] font-mono uppercase tracking-wider text-[#c5d1df] hover:text-lab-peak cursor-pointer console-focus"
              >
                03 Range Station
              </button>
              <button
                type="button"
                onClick={() => onOpenGallery('environment')}
                className="text-[11px] font-mono uppercase tracking-wider text-console-cyan hover:text-[#a5f3fc] inline-flex items-center gap-1 cursor-pointer console-focus"
              >
                <span>All 10 Ranges</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );

      case 'reticle':
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#b7c4d4]">
                Target Color
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {VISUAL_COLOR_PRESETS.map((c) => {
                  const sel = activeTargetColor.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={`rail-tc-${c.id}`}
                      type="button"
                      onClick={() => onUpdateConfig({ targetColor: c.hex })}
                      aria-label={`Target color: ${c.label}`}
                      title={c.label}
                      className={`w-4 h-4 rounded-full border cursor-pointer transition-transform console-focus ${
                        sel
                          ? 'border-white scale-115 ring-2 ring-console-cyan'
                          : 'border-white/30 hover:scale-110'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[#1e2733]">
              <button
                type="button"
                onClick={() => onOpenGallery('crosshair')}
                className="px-2.5 py-1.5 rounded-sm border border-[#2d3644] bg-[#0b0e13] hover:border-console-cyan/60 text-[11px] font-mono uppercase tracking-wider text-[#dce4ee] hover:text-console-cyan cursor-pointer transition-colors console-focus"
              >
                Customize Reticle
              </button>
              <button
                type="button"
                onClick={() => onOpenGallery('target')}
                className="px-2.5 py-1.5 rounded-sm border border-[#2d3644] bg-[#0b0e13] hover:border-console-cyan/60 text-[11px] font-mono uppercase tracking-wider text-[#dce4ee] hover:text-console-cyan cursor-pointer transition-colors console-focus"
              >
                Target Shape &amp; Size
              </button>
            </div>
          </div>
        );
    }
  };

  const renderLoadoutSections = (gridOnTablet = false) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#a3b3c6] font-semibold">
          Live Loadout
        </span>
        <span className="text-[11px] font-mono text-[#899bb0]">
          Select a section to edit
        </span>
      </div>

      <div className={gridOnTablet ? 'grid grid-cols-1 md:grid-cols-2 gap-2 items-start' : 'space-y-2'}>
        {loadoutSections.map((section) => {
          const isActive = activeSection === section.id;
          return (
            <div
              key={`${section.id}-${pulseKey[section.id] ?? 0}`}
              data-loadout-section={section.id}
              data-active={isActive ? 'true' : 'false'}
              className={`rounded-sm border transition-colors ${
                pulseKey[section.id] ? 'animate-rail-pulse' : ''
              } ${
                isActive
                  ? 'bg-[#0b1922]/85 border-console-cyan/65 border-l-2 border-l-console-cyan shadow-[inset_0_1px_0_rgba(103,232,249,0.12)]'
                  : 'bg-[#101319]/85 border-[#29313d] hover:border-[#465161]'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleSection(section.id)}
                aria-expanded={isActive}
                className="w-full px-3 py-2 text-left flex items-center justify-between gap-2.5 cursor-pointer console-focus rounded-sm"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={
                        isActive ? 'text-console-cyan' : 'text-[#8ea0b5]'
                      }
                    >
                      {section.icon}
                    </span>
                    <span
                      className={`text-[11px] font-mono uppercase tracking-[0.14em] font-semibold ${
                        isActive ? 'text-console-cyan' : 'text-[#9fb0c4]'
                      }`}
                    >
                      {section.code} &middot; {section.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[13.5px] font-display font-semibold tracking-wide text-[#f8fafc] truncate">
                    {section.prefix && <span className="inline-flex shrink-0">{section.prefix}</span>}
                    <span className="truncate">{section.value}</span>
                  </div>
                  {section.subValue && !isActive && (
                    <div className="text-[11px] font-mono text-[#90a2b6] truncate">
                      {section.subValue}
                    </div>
                  )}
                </div>

                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                    isActive
                      ? 'rotate-180 text-console-cyan'
                      : 'text-[#8ea0b5]'
                  }`}
                />
              </button>

              {isActive && (
                <div className="px-3 pb-3 pt-2.5 border-t border-[#1c323e] bg-[#080c12]/70">
                  {renderSectionBody(section.id)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderPreviewFrame = (heightClass: string) => (
    <div className="rounded-md border border-[#2c3846] bg-[#070a0f]/95 overflow-hidden shadow-[inset_0_2px_12px_rgba(0,0,0,0.8)]">
      <TargetSwitchingPreviewCanvas
        category={modeDef.category}
        caption="CLICK TARGETS • AUTO-FLICK ACTIVE"
        onUserHit={() => setPreviewHits((h) => h + 1)}
        className={heightClass}
      />
      <div className="px-3 py-1.5 border-t border-[#1d2633] bg-[#0d1117]/95 flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider">
        <span className="text-[#7ceeff] font-semibold truncate">
          {modeDef.name} &middot; {categoryDef.shortLabel} Arena
        </span>
        <span className="inline-flex items-center gap-1.5 text-console-cyan shrink-0">
          {previewHits > 0 && (
            <span className="px-1.5 py-0.2 rounded-sm bg-console-cyan/15 border border-console-cyan/40 text-[#a5f3fc] tabular-nums">
              {previewHits} HIT{previewHits === 1 ? '' : 'S'}
            </span>
          )}
          <span className="w-1.5 h-1.5 rounded-full bg-console-cyan animate-pulse" />
          <span>LIVE 3D</span>
        </span>
      </div>
    </div>
  );

  const renderIdentityHeader = (compact = false) => (
    <div className="space-y-2.5 pb-3 border-b border-[#262e3a] lab-header-ruler">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-console-cyan flex items-center gap-1.5 font-semibold">
          <span className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
          MISSION COMMAND
        </span>
        {activeBestScore !== undefined ? (
          <BracketChip tone="ok">PB {activeBestScore.toLocaleString()}</BracketChip>
        ) : (
          <BracketChip tone="neutral">NO PB YET</BracketChip>
        )}
      </div>

      <h1
        className={`font-display font-extrabold uppercase tracking-wide leading-[1.08] title-${categoryDef.id} ${
          compact ? 'text-2xl sm:text-3xl' : 'text-[26px] min-[1800px]:text-[28px]'
        }`}
      >
        {modeDef.name}
      </h1>

      <div className="flex flex-wrap items-center gap-1.5">
        <BracketChip tone="neutral">{categoryDef.label}</BracketChip>
        <BracketChip tone="neutral">{modeDef.difficulty}</BracketChip>
        <BracketChip tone={rankedReport.eligible ? 'ok' : 'warn'} dot>
          {rankedReport.eligible ? 'Ranked Eligible' : 'Unranked'}
        </BracketChip>
      </div>

      {!rankedReport.eligible && (
        <div className="px-2.5 py-2 rounded-sm bg-signal-warn/12 border border-signal-warn/40 flex items-center justify-between gap-2">
          <span className="text-xs font-mono text-amber-200 leading-snug">
            {rankedReport.reasons[0]} (Visuals &amp; AIMY stay active)
          </span>
          {config.duration !== 60 && (
            <button
              type="button"
              onClick={() => onUpdateConfig({ duration: 60 })}
              className="px-2 py-0.5 rounded-sm bg-amber-300/15 border border-amber-300/45 text-[11px] font-mono uppercase font-semibold text-amber-200 hover:bg-amber-300/25 shrink-0 cursor-pointer console-focus"
            >
              Set 60s
            </button>
          )}
        </div>
      )}

      <p className="text-[13.5px] font-sans text-[#dce4ee] leading-relaxed">
        {modeDef.objective}
      </p>
    </div>
  );

  return (
    <>
      {/* ── RESPONSIVE COMMAND PANEL FOR <1280px (Tablet & Mobile) ───────── */}
      <section
        aria-label="Mission summary"
        className="xl:hidden lab-hero-frame rounded-md p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          <div className="md:col-span-7">{renderIdentityHeader(true)}</div>
          <div className="md:col-span-5 flex flex-col justify-center">
            {renderPreviewFrame('h-40 sm:h-44')}
          </div>
        </div>

        {renderLoadoutSections(true)}
      </section>

      {/* ── DESKTOP STICKY RIGHT MISSION COMMAND PANEL (>=1280px) ────────── */}
      <aside
        aria-label="Mission Command Rail"
        className="hidden xl:flex xl:w-[392px] min-[1600px]:w-[416px] min-[1800px]:w-[436px] shrink-0 xl:sticky xl:top-20 xl:max-h-[calc(100vh-5.75rem)] lab-hero-frame rounded-md flex-col overflow-hidden"
      >
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-4.5 space-y-3">
          {renderIdentityHeader(false)}

          {/* Interactive 3D Target-Switching Arena Preview */}
          {renderPreviewFrame('h-[154px] min-[1600px]:h-[170px] min-[1800px]:h-[184px]')}

          {/* Separated Live Loadout Accordion Sections */}
          {renderLoadoutSections(false)}

          {/* Compact Telemetry Disclosure */}
          <div className="rounded-sm border border-[#29313d] bg-[#101319]/85 overflow-hidden">
            <button
              type="button"
              onClick={() => setTelemetryOpen((v) => !v)}
              aria-expanded={telemetryOpen}
              className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-[#b7c4d4] hover:text-lab-peak cursor-pointer console-focus"
            >
              <span className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-console-cyan/80" />
                Telemetry ({categoryDef.label})
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#9fb0c4] transition-transform duration-150 ${
                  telemetryOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {telemetryOpen && (
              <div className="px-3 pb-2.5 pt-2 border-t border-[#1e2733] flex flex-wrap gap-1.5 bg-[#080c12]/70">
                {metrics.map((m) => (
                  <span
                    key={m}
                    className="px-2 py-0.5 rounded-sm bg-[#141922] border border-[#2c3543] text-xs font-mono text-[#e2e8f0]"
                  >
                    {m}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Pinned Primary CTA & History Footer */}
        <div className="shrink-0 p-4 border-t border-[#262e3a] bg-[#0e1116]/95 space-y-2">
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
            className="!text-[#dce4ee] hover:!text-white"
          >
            Session History
          </Button>
        </div>
      </aside>

      {/* ── STICKY BOTTOM ACTION BAR FOR <1280px (Tablet & Mobile) ───────── */}
      <div className="xl:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#262e3a] bg-[#0B0B0B]/95 backdrop-blur-md px-4 py-3">
        <div className="max-w-[1440px] mx-auto flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            icon={<History className="w-4 h-4" />}
            onClick={onViewHistory}
            className="shrink-0 !text-[#dce4ee]"
          >
            <span>History</span>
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

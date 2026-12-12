import React, { useState, useEffect } from 'react';
import {
  Play,
  Target,
  Clock,
  Palette,
  Maximize2,
  Shield,
  Sparkles,
  Crosshair,
  Activity,
  GitBranch,
  Zap,
  Flame,
  Grid3x3,
  MoveHorizontal,
  ShieldAlert,
  ArrowDown,
  Radar,
  ChevronRight,
  History,
  Sliders,
  Upload,
} from 'lucide-react';
import { CROSSHAIR_OPTIONS, CrosshairPreview, getCrosshairLabel } from '../../utils/crosshair';
import {
  SessionConfig,
  SessionDuration,
  ShootingMode,
  TrainingCategory,
  TargetSize,
  SIZE_PRESETS,
  CUSTOM_SIZE_MIN_MM,
  CUSTOM_SIZE_MAX_MM,
  CUSTOM_SIZE_DEFAULT_MM,
  MM_TO_SCENE,
} from '../../types';
import {
  TRAINING_CATEGORIES,
  getModesByCategory,
  getModeDefinition,
  getCategoryDefinition,
  DifficultyTier,
} from '../../engine/modes';
import { WEAPON_LIST, getWeaponDefinition } from '../../engine/weapons';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { InteractiveParticleObject } from '../../components/three/InteractiveParticleObject';
import { WeaponPreview, WeaponSilhouette } from '../arena/WeaponPreview';
import {
  ARENA_THEMES,
  ArenaViewportPreview,
  getArenaThemeSpec,
  getTargetShapeSpec,
  TARGET_SHAPE_SPECS,
  TargetShapePreviewGraphic,
} from './ArenaVisualMetadata';
import {
  ArenaThemeGalleryModal,
  CrosshairGalleryModal,
  TargetShapeGalleryModal,
} from './CustomizationGalleries';

interface DashboardScreenProps {
  config: SessionConfig;
  bestScoresByMode?: Partial<Record<ShootingMode, number>>;
  onUpdateConfig: (newConfig: Partial<SessionConfig>) => void;
  onStartTraining: () => void;
  onViewHistory: () => void;
}

type GalleryType = 'environment' | 'target' | 'crosshair' | null;

const DURATION_OPTIONS: { value: SessionDuration; label: string; desc: string }[] = [
  { value: 15, label: '15s', desc: 'Blitz' },
  { value: 30, label: '30s', desc: 'Standard' },
  { value: 60, label: '60s', desc: '1 min' },
  { value: 90, label: '90s', desc: '1.5 min' },
  { value: 120, label: '2m', desc: 'Endurance' },
  { value: 150, label: '2.5m', desc: 'Extended' },
  { value: 180, label: '3m', desc: 'Marathon' },
];

const PRESET_SIZES: { id: Exclude<TargetSize, 'custom'>; label: string; desc: string }[] = [
  { id: 'small', label: 'Small', desc: `${SIZE_PRESETS.small}mm` },
  { id: 'medium', label: 'Medium', desc: `${SIZE_PRESETS.medium}mm` },
  { id: 'large', label: 'Large', desc: `${SIZE_PRESETS.large}mm` },
];

function CategoryIcon({ id }: { id: TrainingCategory }) {
  switch (id) {
    case 'flick':
      return <Crosshair className="w-3.5 h-3.5" />;
    case 'tracking':
      return <Activity className="w-3.5 h-3.5" />;
    case 'switching':
      return <GitBranch className="w-3.5 h-3.5" />;
    case 'reaction':
      return <Zap className="w-3.5 h-3.5" />;
    case 'survival':
      return <Flame className="w-3.5 h-3.5" />;
  }
}

function ModeIcon({ id }: { id: ShootingMode }) {
  switch (id) {
    case 'gridshot':
      return <Grid3x3 className="w-4 h-4" />;
    case 'strafeshot':
      return <MoveHorizontal className="w-4 h-4" />;
    case 'motionshot':
    case 'reactive_tracking':
      return <Activity className="w-4 h-4" />;
    case 'sequential_switching':
    case 'multi_target_switching':
    case 'priority_switching':
      return <GitBranch className="w-4 h-4" />;
    case 'reactionshot':
    case 'reflexshot':
    case 'popup_reaction':
      return <Zap className="w-4 h-4" />;
    case 'survivalshot':
      return <ShieldAlert className="w-4 h-4" />;
    case 'falling_targets':
      return <ArrowDown className="w-4 h-4" />;
    case 'incoming_targets':
      return <Radar className="w-4 h-4" />;
    default:
      return <Target className="w-4 h-4" />;
  }
}

function difficultyColor(tier: DifficultyTier): string {
  switch (tier) {
    case 'Extreme':
      return 'text-[#E4E2E3] border-[#8F9196]/80 bg-[#2A2B2F]/70';
    case 'High Speed':
      return 'text-[#BEC7D7] border-[#8F9196]/55 bg-[#1F2023]/60';
    case 'Precision':
      return 'text-[#C5C6CC] border-[#8F9196]/50 bg-[#1F2023]/50';
    default:
      return 'text-[#9FA4AE] border-[#35383E] bg-transparent';
  }
}

function getCategoryMetricsList(cat: TrainingCategory): string[] {
  switch (cat) {
    case 'flick':
      return ['Total Score', 'Accuracy %', 'Avg Hit Interval', 'Target Acquisition Speed'];
    case 'tracking':
      return ['Tracking Accuracy %', 'Continuous Time on Target', 'Sustained Score', 'Streak'];
    case 'switching':
      return ['Switching Speed (ms)', 'Transition Accuracy', 'Wrong Selection Penalties', 'Score'];
    case 'reaction':
      return ['Average Reaction (ms)', 'Fastest Single Hit', 'Missed Windows', 'Hit Ratio'];
    case 'survival':
      return ['Targets Eliminated', 'Targets Escaped', 'Peak Threat Speed', 'Survival Score'];
  }
}

function scrollToSection(id: string): void {
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  config,
  bestScoresByMode = {},
  onUpdateConfig,
  onStartTraining,
  onViewHistory,
}) => {
  const activeModeDef = getModeDefinition(config.mode);
  const activeCategoryDef = getCategoryDefinition(activeModeDef.category);
  const activeThemeSpec = getArenaThemeSpec(config.arenaTheme);
  const activeShapeSpec = getTargetShapeSpec(config.targetShape);
  const activeWeaponDef = getWeaponDefinition(config.weapon);
  const activeBestScore = bestScoresByMode[config.mode];

  const [selectedCategory, setSelectedCategory] = useState<TrainingCategory>(
    activeModeDef.category
  );
  const [customFilePreview, setCustomFilePreview] = useState<string | null>(
    config.customTargetUrl || null
  );
  const [openGallery, setOpenGallery] = useState<GalleryType>(null);

  // Keep category tab synchronized if mode changes externally
  useEffect(() => {
    setSelectedCategory(activeModeDef.category);
  }, [activeModeDef.category]);

  const categoryDef = getCategoryDefinition(selectedCategory);
  const categoryModes = getModesByCategory(selectedCategory);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const previewUrl = URL.createObjectURL(file);
      setCustomFilePreview(previewUrl);
      onUpdateConfig({ targetShape: 'custom', customTargetUrl: previewUrl });
    }
  };

  const effectiveDiameterMm =
    config.targetSize === 'custom'
      ? config.customSizeMm ?? CUSTOM_SIZE_DEFAULT_MM
      : SIZE_PRESETS[config.targetSize as Exclude<typeof config.targetSize, 'custom'>];

  const effectiveScaledMm = Math.round(effectiveDiameterMm * activeModeDef.radiusScale);

  const previewPx = Math.round(
    18 + ((effectiveDiameterMm - CUSTOM_SIZE_MIN_MM) / (CUSTOM_SIZE_MAX_MM - CUSTOM_SIZE_MIN_MM)) * 54
  );

  const handleSliderChange = (value: number) => {
    onUpdateConfig({ targetSize: 'custom', customSizeMm: value });
  };

  const handleResetToPreset = (preset: Exclude<TargetSize, 'custom'>) => {
    onUpdateConfig({ targetSize: preset, customSizeMm: SIZE_PRESETS[preset] });
  };

  const activeMetrics = getCategoryMetricsList(activeModeDef.category);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* ═══════════════════════════════════════════════════════════════════════
          BAND 1 — COMMAND LAUNCH DECK (Active Loadout Summary + Launch Controls)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section aria-labelledby="arena-briefing-title">
        <div className="lab-panel rounded-xl bg-[#080b10]/92 border border-[#3f4654]/85 backdrop-blur-md p-5 sm:p-7 shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left 7 Cols: Active Scenario Title + 4 Quick-Inspect Configuration Pills */}
            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="cyan" size="md">
                    MISSION COMMAND
                  </Badge>
                  <span className="px-2.5 py-0.5 rounded bg-[#141922] border border-[#35383E] text-[10px] font-mono uppercase tracking-widest text-[#BEC7D7]">
                    {activeCategoryDef.label}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase tracking-wider ${difficultyColor(
                      activeModeDef.difficulty
                    )}`}
                  >
                    {activeModeDef.difficulty}
                  </span>
                  {activeBestScore !== undefined && (
                    <span className="px-2.5 py-0.5 rounded bg-[#181C22] border border-[#8F9196]/55 text-[10px] font-mono uppercase tracking-wider text-[#E4E2E3]">
                      PB {activeBestScore.toLocaleString()}
                    </span>
                  )}
                </div>

                <h1
                  id="arena-briefing-title"
                  className="text-3xl sm:text-4xl lg:text-[2.65rem] font-display font-bold tracking-wide text-[#E4E2E3] uppercase leading-tight"
                >
                  {activeModeDef.name}
                </h1>

                <p className="text-sm text-[#A9AFBA] max-w-2xl leading-relaxed">
                  {activeModeDef.objective}{' '}
                  <span className="text-[#8F9196]">
                    &bull; {activeModeDef.targetBehavior}
                  </span>
                </p>
              </div>

              {/* Quick-Inspect Configuration Summary Strip (Click any tile to jump or open gallery) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => scrollToSection('section-training-library')}
                  className="group p-3 rounded-lg bg-[#0d1118] border border-[#35383E]/85 hover:border-[#BEC7D7]/75 text-left transition-all cursor-pointer"
                >
                  <div className="text-[9px] font-mono uppercase tracking-widest text-[#8F9196] flex items-center justify-between">
                    <span>DRILL / TIMER</span>
                    <ChevronRight className="w-3 h-3 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="mt-1 font-display font-bold text-xs uppercase text-[#E4E2E3] truncate">
                    {config.duration}s &middot; {activeModeDef.name}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('section-weapon-armory')}
                  className="group p-3 rounded-lg bg-[#0d1118] border border-[#35383E]/85 hover:border-[#BEC7D7]/75 text-left transition-all cursor-pointer"
                >
                  <div className="text-[9px] font-mono uppercase tracking-widest text-[#8F9196] flex items-center justify-between">
                    <span>ARMORY WEAPON</span>
                    <ChevronRight className="w-3 h-3 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="mt-1 font-display font-bold text-xs uppercase text-[#E4E2E3] truncate">
                    {activeWeaponDef.shortName}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenGallery('environment')}
                  className="group p-3 rounded-lg bg-[#0d1118] border border-[#35383E]/85 hover:border-[#BEC7D7]/75 text-left transition-all cursor-pointer"
                >
                  <div className="text-[9px] font-mono uppercase tracking-widest text-[#8F9196] flex items-center justify-between">
                    <span>ENVIRONMENT</span>
                    <ChevronRight className="w-3 h-3 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                      style={{ backgroundColor: activeThemeSpec.room.tileLineColor }}
                    />
                    <span className="font-display font-bold text-xs uppercase text-[#E4E2E3] truncate">
                      {activeThemeSpec.label}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenGallery('crosshair')}
                  className="group p-3 rounded-lg bg-[#0d1118] border border-[#35383E]/85 hover:border-[#BEC7D7]/75 text-left transition-all cursor-pointer"
                >
                  <div className="text-[9px] font-mono uppercase tracking-widest text-[#8F9196] flex items-center justify-between">
                    <span>RETICLE / TARGET</span>
                    <ChevronRight className="w-3 h-3 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <CrosshairPreview style={config.crosshair} size={14} active />
                    <span className="font-display font-bold text-xs uppercase text-[#E4E2E3] truncate">
                      {getCrosshairLabel(config.crosshair)} &middot; {effectiveDiameterMm}mm
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Right 5 Cols: 3D Optic Stage + Primary Session Actions */}
            <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-4">
              <div className="w-full sm:w-52 lg:w-full xl:w-52 h-44 rounded-lg border border-[#3d4554]/85 bg-[#06080c] shadow-[inset_0_0_32px_rgba(148,163,184,0.06)] shrink-0 overflow-hidden">
                <InteractiveParticleObject
                  variant="scope"
                  scale={1.04}
                  className="w-full h-full"
                  hint="DRAG 3D OPTIC"
                />
              </div>

              <div className="flex-1 flex flex-col gap-2.5 justify-center">
                <Button
                  variant="primary"
                  size="lg"
                  icon={<Play className="w-4 h-4 fill-current" />}
                  onClick={onStartTraining}
                  className="w-full py-3.5 text-sm shadow-lg"
                >
                  Enter Arena Briefing
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  icon={<History className="w-4 h-4" />}
                  onClick={onViewHistory}
                  className="w-full"
                >
                  Session History
                </Button>
                <div className="pt-1 text-center text-[10px] font-mono text-[#8F9196] uppercase tracking-wider">
                  Free-Cursor Raycast &bull; 3D Engine Ready
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          BAND 2 — TRAINING MODE LIBRARY (5 Categories · 17 Modes + 3D Carbine)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="section-training-library" aria-label="Training Mode Library" className="scroll-mt-20">
        <Card
          title="TRAINING MODE LIBRARY"
          subtitle="Browse 5 specialized training categories and 17 real-time 3D scenarios"
          icon={<Target className="w-4 h-4" />}
          surface="solid"
          headerAction={
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-[10px] font-mono uppercase tracking-wider text-[#9FA4AE]">
                ACTIVE DRILL:
              </span>
              <Badge variant="neutral">{activeModeDef.name}</Badge>
            </div>
          }
        >
          <div className="space-y-5">
            {/* Segmented Category Selector Rail */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {TRAINING_CATEGORIES.map((cat) => {
                const isCatActive = selectedCategory === cat.id;
                const hasSelectedMode = activeModeDef.category === cat.id;
                const modeCount = getModesByCategory(cat.id).length;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3.5 py-3 rounded-lg border text-left transition-all duration-150 cursor-pointer flex flex-col justify-between gap-1.5 ${
                      isCatActive
                        ? 'bg-[#1a202c] border-[#BEC7D7] text-[#E4E2E3] shadow-[0_0_16px_rgba(190,199,215,0.08)]'
                        : 'bg-[#0b0e14] border-[#35383E]/80 text-[#9FA4AE] hover:bg-[#131720] hover:border-[#8F9196]/70 hover:text-[#E4E2E3]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span
                        className={`p-1.5 rounded border ${
                          isCatActive
                            ? 'bg-[#0d1118] border-[#8F9196]/60 text-[#E4E2E3]'
                            : 'bg-[#080a0f] border-[#35383E] text-[#9FA4AE]'
                        }`}
                      >
                        <CategoryIcon id={cat.id} />
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-[#8F9196]">
                          {modeCount} DRILLS
                        </span>
                        {hasSelectedMode && (
                          <span
                            className="w-2 h-2 rounded-full bg-[#BEC7D7]"
                            title="Currently equipped scenario category"
                          />
                        )}
                      </div>
                    </div>
                    <div className="font-display font-bold text-xs uppercase tracking-wider truncate">
                      {cat.label}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Category Modes Grid + Active Drill Telemetry & Carbine Stage */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-7 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <span className="text-xs font-display font-bold uppercase tracking-wider text-[#E4E2E3]">
                    {categoryDef.label} Scenarios
                  </span>
                  <span className="text-[11px] font-mono text-[#9FA4AE]">
                    {categoryDef.tagline}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                  {categoryModes.map((mode) => {
                    const isSelected = config.mode === mode.id;
                    const pb = bestScoresByMode[mode.id];
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => onUpdateConfig({ mode: mode.id })}
                        aria-pressed={isSelected}
                        className={`p-4 rounded-lg border text-left flex flex-col justify-between gap-3 transition-all duration-150 cursor-pointer ${
                          isSelected
                            ? 'bg-[#1a202c] border-[#BEC7D7] shadow-[0_0_20px_rgba(190,199,215,0.10)]'
                            : 'bg-[#0b0e14] border-[#35383E]/85 hover:bg-[#131721] hover:border-[#8F9196]/70'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`p-2 rounded-md border shrink-0 ${
                                  isSelected
                                    ? 'bg-[#0d1118] border-[#8F9196] text-[#E4E2E3]'
                                    : 'bg-[#080a0f] border-[#35383E] text-[#9FA4AE]'
                                }`}
                              >
                                <ModeIcon id={mode.id} />
                              </span>
                              <span
                                className={`font-display font-bold text-xs sm:text-sm uppercase tracking-wide truncate ${
                                  isSelected ? 'text-[#E4E2E3]' : 'text-[#C5C6CC]'
                                }`}
                              >
                                {mode.name}
                              </span>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded border font-mono text-[9px] uppercase tracking-wider shrink-0 ${difficultyColor(
                                mode.difficulty
                              )}`}
                            >
                              {mode.difficulty}
                            </span>
                          </div>

                          <p className="text-xs text-[#9FA4AE] leading-relaxed">
                            {mode.shortDesc}
                          </p>
                        </div>

                        <div className="pt-2.5 border-t border-[#35383E]/60 flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span className="text-[#8F9196] truncate">
                            {mode.targetBehavior}
                          </span>
                          {pb !== undefined ? (
                            <span className="text-[#BEC7D7] shrink-0 font-semibold">
                              PB {pb.toLocaleString()}
                            </span>
                          ) : isSelected ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#BEC7D7] text-[#181C22] font-bold uppercase shrink-0">
                              ACTIVE
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right 5 Cols: Active Scenario Dossier + MK-X Rail Carbine Bay */}
              <div className="lg:col-span-5 flex flex-col gap-3.5">
                <div className="p-4 rounded-lg border border-[#454c5a]/85 bg-[#0c1018] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-[#E4E2E3] uppercase tracking-wide">
                      {activeModeDef.name}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#181C22] border border-[#35383E] text-[#BEC7D7] font-mono text-[9px] uppercase tracking-wider">
                      SELECTED SCENARIO
                    </span>
                  </div>
                  <p className="text-xs text-[#C5C6CC] leading-relaxed">
                    {activeModeDef.objective}
                  </p>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-[10px] font-mono">
                    <div className="p-2 rounded bg-[#07090e] border border-[#35383E]/70">
                      <span className="text-[#8F9196] block uppercase">BEHAVIOUR</span>
                      <span className="text-[#E4E2E3]">{activeModeDef.targetBehavior}</span>
                    </div>
                    <div className="p-2 rounded bg-[#07090e] border border-[#35383E]/70">
                      <span className="text-[#8F9196] block uppercase">EFFECTIVE SIZE</span>
                      <span className="text-[#E4E2E3]">
                        {effectiveScaledMm}mm ({activeModeDef.radiusScale}x scale)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Isolated 3D Rail Carbine Hologram Bay */}
                <div className="relative flex-1 min-h-[245px] rounded-lg border border-[#454b58]/80 bg-[#080a0f] shadow-[inset_0_0_34px_rgba(148,163,184,0.06)] overflow-hidden flex flex-col">
                  <InteractiveParticleObject
                    variant="weapon"
                    scale={0.98}
                    className="w-full h-full flex-1"
                  />
                  <div className="pointer-events-none px-4 pb-2.5 flex items-center justify-between text-[10px] font-mono uppercase tracking-widest">
                    <span className="text-[#9FA4AE]">MK-X RAIL CARBINE</span>
                    <span className="text-[#BEC7D7]">DRAG TO INSPECT</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          BAND 3 — ARMORY & FIRST-PERSON WEAPON LOADOUT
         ═══════════════════════════════════════════════════════════════════════ */}
      <section id="section-weapon-armory" aria-label="Weapon Loadout" className="scroll-mt-20">
        <Card
          title="ARMORY & WEAPON LOADOUT"
          subtitle="Equip your 3D first-person viewmodel & tactical arms rig — mode selection always remains open"
          icon={<Shield className="w-4 h-4" />}
          surface="solid"
          headerAction={
            <span className="px-2.5 py-1 rounded bg-[#181C22] border border-[#35383E] text-[10px] font-mono text-[#BEC7D7] uppercase tracking-wider">
              EQUIPPED: {activeWeaponDef.shortName}
            </span>
          }
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 5 Cols: Large Studio 3D Interactive Weapon Stage */}
            <div className="lg:col-span-5 flex flex-col gap-2.5">
              <WeaponPreview
                weaponId={config.weapon}
                className="w-full h-64 lg:flex-1 min-h-[250px]"
              />
              <div className="px-3.5 py-2.5 rounded-md bg-[#0b0e14] border border-[#35383E]/80 flex items-center justify-between gap-3 text-[11px] font-mono">
                <span className="text-[#9FA4AE] truncate">
                  {activeWeaponDef.assetNote}
                </span>
                <span className="text-[#BEC7D7] uppercase shrink-0">
                  {activeWeaponDef.category}
                </span>
              </div>
            </div>

            {/* Right 7 Cols: 2x2 Spacious Armory Selector Cards */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {WEAPON_LIST.map((w) => {
                const selected = activeWeaponDef.id === w.id;
                const isRecommended = w.recommendedModes.includes(config.mode);

                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onUpdateConfig({ weapon: w.id })}
                    aria-pressed={selected}
                    className={`text-left p-4 rounded-lg border flex flex-col justify-between gap-3 transition-all duration-150 cursor-pointer ${
                      selected
                        ? 'bg-[#1a1f29] border-[#BEC7D7] shadow-[0_0_20px_rgba(190,199,215,0.10)]'
                        : 'bg-[#0b0e14] border-[#35383E]/85 hover:bg-[#141821] hover:border-[#8F9196]/75'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-mono uppercase tracking-widest text-[#9FA4AE]">
                            {w.category}
                          </div>
                          <div
                            className={`font-display font-bold text-sm uppercase tracking-wide ${
                              selected ? 'text-[#E4E2E3]' : 'text-[#C5C6CC]'
                            }`}
                          >
                            {w.name}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isRecommended && (
                            <span className="px-1.5 py-0.5 rounded bg-[#181C22] border border-[#35383E] text-[9px] font-mono uppercase text-[#BEC7D7]">
                              SYNERGY
                            </span>
                          )}
                          {selected && (
                            <span className="px-2 py-0.5 rounded-full bg-[#BEC7D7] text-[#181C22] font-mono font-bold text-[9px] uppercase">
                              EQUIPPED
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="h-14 rounded-md bg-[#121722] border border-[#3d4554]/80 shadow-inner flex items-center justify-center">
                        <WeaponSilhouette weaponId={w.id} active={selected} />
                      </div>

                      <p className="text-xs leading-relaxed text-[#9FA4AE]">
                        {w.description}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[#35383E]/60 flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="text-[#8F9196] uppercase">
                        SUGGESTED: {w.recommendedLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </Card>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          BAND 4 — VISUAL CONFIGURATION STUDIO (4 Spacious Dedicated Stations)
         ═══════════════════════════════════════════════════════════════════════ */}
      <section aria-label="Visual Range Configuration Studio" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 px-1">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-[#8F9196]">
              RANGE CALIBRATION STUDIO
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold uppercase tracking-wide text-[#E4E2E3]">
              Environment, Target, Reticle &amp; Session Protocol
            </h2>
          </div>
          <span className="text-xs font-mono text-[#9FA4AE]">
            Click any visual preview bay to open its interactive selection gallery
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {/* ── STATION 01: ARENA ENVIRONMENT ─────────────────────────────── */}
          <Card
            title="ARENA ENVIRONMENT"
            subtitle={`Full 3D architectural shooting bays (${ARENA_THEMES.length} themes with PNG previews)`}
            icon={<Palette className="w-4 h-4" />}
            surface="solid"
            headerAction={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setOpenGallery('environment')}
              >
                Browse {ARENA_THEMES.length} Ranges
              </Button>
            }
          >
            <div className="flex-1 flex flex-col justify-between gap-3.5">
              {/* Clickable Live Mini 3D Range PNG Preview */}
              <button
                type="button"
                onClick={() => setOpenGallery('environment')}
                className="group relative w-full text-left rounded-lg focus:outline-none focus:ring-2 focus:ring-[#BEC7D7]/60 cursor-pointer"
              >
                <ArenaViewportPreview
                  theme={activeThemeSpec}
                  targetShape={config.targetShape}
                  customTargetUrl={config.customTargetUrl}
                  heightClass="h-40"
                >
                  <div className="pointer-events-none -mt-3 absolute flex items-center justify-center">
                    <CrosshairPreview style={config.crosshair} size={28} active />
                  </div>

                  <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded bg-[#050608]/80 border border-[#35383E]/85 backdrop-blur-sm">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#E4E2E3]">
                      ACTIVE: {activeThemeSpec.label}
                    </span>
                  </div>

                  <div className="absolute bottom-2.5 right-2.5 px-3 py-1 rounded bg-[#0c1018]/90 border border-[#8F9196]/60 text-[10px] font-mono uppercase tracking-wider text-[#BEC7D7] group-hover:bg-[#BEC7D7] group-hover:text-[#181C22] transition-colors flex items-center gap-1">
                    <span>Full 3D Gallery</span>
                    <ChevronRight className="w-3 h-3" />
                  </div>
                </ArenaViewportPreview>
              </button>

              {/* Inline PNG Thumbnail Grid for all 10 3D Background Themes */}
              <div className="grid grid-cols-5 gap-2">
                {ARENA_THEMES.map((t) => {
                  const sel = config.arenaTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateConfig({ arenaTheme: t.id })}
                      aria-pressed={sel}
                      title={`${t.label} — ${t.tagline}`}
                      className={`group rounded-md border overflow-hidden text-left transition-all cursor-pointer flex flex-col ${
                        sel
                          ? 'border-[#BEC7D7] ring-1 ring-[#BEC7D7]/60 bg-[#1a202c]'
                          : 'border-[#35383E]/80 bg-[#0b0e14] hover:border-[#8F9196]'
                      }`}
                    >
                      <div className="relative h-10 w-full overflow-hidden bg-[#06080d]">
                        <img
                          src={t.previewPng}
                          alt={t.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-150"
                        />
                        {sel && (
                          <span className="absolute top-0.5 right-0.5 px-1 rounded bg-[#BEC7D7] text-[#181C22] font-mono font-bold text-[8px] uppercase">
                            ON
                          </span>
                        )}
                      </div>
                      <div
                        className={`px-1.5 py-1 text-[9px] font-mono uppercase truncate ${
                          sel ? 'text-[#E4E2E3] font-semibold' : 'text-[#9FA4AE]'
                        }`}
                      >
                        {t.label.replace(' Range', '').replace(' Proving Ground', '')}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[#9FA4AE] truncate">{activeThemeSpec.tagline}</span>
                <span className="font-mono text-[10px] text-[#BEC7D7] uppercase shrink-0">
                  {activeThemeSpec.lightingProfile}
                </span>
              </div>
            </div>
          </Card>

          {/* ── STATION 02: TARGET GEOMETRY & CALIBRATION ─────────────────── */}
          <Card
            title="TARGET GEOMETRY & SCALE"
            subtitle="7 selectable 3D/PNG target shapes & virtual diameter calibration"
            icon={<Sparkles className="w-4 h-4" />}
            surface="solid"
            headerAction={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setOpenGallery('target')}
              >
                Shape &amp; PNG Studio
              </Button>
            }
          >
            <div className="flex-1 flex flex-col justify-between gap-3.5">
              {/* Visual Target Stage + Diameter Preview */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                {/* Clickable Shape Preview Bay */}
                <button
                  type="button"
                  onClick={() => setOpenGallery('target')}
                  className="sm:col-span-5 group relative h-36 rounded-lg border border-[#3d4554]/80 bg-[#0c1018] hover:border-[#BEC7D7]/80 transition-colors flex flex-col items-center justify-center p-3 cursor-pointer"
                >
                  <TargetShapePreviewGraphic
                    shape={config.targetShape}
                    sizePx={previewPx}
                    customUrl={customFilePreview ?? undefined}
                  />
                  <div className="mt-2 text-center">
                    <div className="font-display font-bold text-xs uppercase text-[#E4E2E3]">
                      {activeShapeSpec.label}
                    </div>
                    <div className="text-[10px] font-mono text-[#8F9196]">
                      Open Shape Studio
                    </div>
                  </div>
                </button>

                {/* Inline Scale Calibration Controls */}
                <div className="sm:col-span-7 p-3 rounded-lg bg-[#0b0e14] border border-[#35383E]/85 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[#9FA4AE] flex items-center gap-1.5">
                      <Maximize2 className="w-3 h-3" /> Virtual Diameter
                    </span>
                    <span className="font-mono font-bold text-xs text-[#E4E2E3]">
                      {effectiveDiameterMm}mm
                    </span>
                  </div>

                  {/* Quick Size Presets */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {PRESET_SIZES.map((s) => {
                      const sel = config.targetSize === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleResetToPreset(s.id)}
                          className={`py-1.5 px-1 rounded border text-center transition-colors cursor-pointer ${
                            sel
                              ? 'bg-[#1f2532] border-[#BEC7D7] text-[#E4E2E3]'
                              : 'bg-[#080a0f] border-[#35383E]/75 text-[#9FA4AE] hover:border-[#8F9196]'
                          }`}
                        >
                          <div className="font-display font-bold text-[10px] uppercase">
                            {s.label}
                          </div>
                          <div className="text-[9px] font-mono text-[#9FA4AE]">{s.desc}</div>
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
                      className={`py-1.5 px-1 rounded border text-center transition-colors cursor-pointer flex flex-col items-center justify-center ${
                        config.targetSize === 'custom'
                          ? 'bg-[#1f2532] border-[#BEC7D7] text-[#E4E2E3]'
                          : 'bg-[#080a0f] border-[#35383E]/75 text-[#9FA4AE] hover:border-[#8F9196]'
                      }`}
                    >
                      <Sliders className="w-3 h-3 mb-0.5" />
                      <div className="font-display font-bold text-[10px] uppercase">Custom</div>
                    </button>
                  </div>

                  {/* Always-available Live Diameter Slider */}
                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      min={CUSTOM_SIZE_MIN_MM}
                      max={CUSTOM_SIZE_MAX_MM}
                      step={5}
                      value={effectiveDiameterMm}
                      onChange={(e) => handleSliderChange(Number(e.target.value))}
                      aria-label="Virtual target diameter"
                      className="flex-1 h-1.5 rounded-full appearance-none cursor-pointer bg-[#2A2B2F] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#BEC7D7] [&::-webkit-slider-thumb]:cursor-pointer"
                    />
                    <span className="text-[10px] font-mono text-[#8F9196] tabular-nums w-14 text-right">
                      {((effectiveDiameterMm / 2) * MM_TO_SCENE).toFixed(3)}u
                    </span>
                  </div>
                </div>
              </div>

              {/* Direct 7-Sample Target Shape Selector Bar */}
              <div className="grid grid-cols-7 gap-1.5">
                {TARGET_SHAPE_SPECS.map((sp) => {
                  const sel = config.targetShape === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onUpdateConfig({ targetShape: sp.id })}
                      aria-pressed={sel}
                      title={`${sp.label} — ${sp.desc}`}
                      className={`py-2 px-1 rounded-md border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        sel
                          ? 'bg-[#1a202c] border-[#BEC7D7]'
                          : 'bg-[#0b0e14] border-[#35383E]/80 hover:border-[#8F9196]'
                      }`}
                    >
                      <TargetShapePreviewGraphic
                        shape={sp.id}
                        sizePx={22}
                        customUrl={sp.id === 'custom' ? customFilePreview ?? undefined : undefined}
                      />
                      <span
                        className={`text-[9px] font-mono uppercase truncate max-w-full ${
                          sel ? 'text-[#E4E2E3] font-semibold' : 'text-[#9FA4AE]'
                        }`}
                      >
                        {sp.id === 'custom' ? 'PNG' : sp.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Custom PNG Quick Upload Strip */}
              <div className="px-3.5 py-2 rounded-md bg-[#0b0e14] border border-[#35383E]/75 flex items-center justify-between gap-3">
                <div className="text-[11px] text-[#9FA4AE] truncate">
                  {config.targetShape === 'custom'
                    ? customFilePreview
                      ? 'Active Target: Uploaded Custom PNG Decal'
                      : 'Custom PNG mode active — upload a PNG file'
                    : `${activeShapeSpec.geometryType} — ${activeShapeSpec.desc}`}
                </div>
                <label className="cursor-pointer shrink-0">
                  <input
                    type="file"
                    accept="image/png"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#181C22] hover:bg-[#232934] border border-[#8F9196]/60 text-[10px] font-mono uppercase text-[#E4E2E3] transition-colors">
                    <Upload className="w-3 h-3" /> Upload PNG
                  </span>
                </label>
              </div>
            </div>
          </Card>

          {/* ── STATION 03: AIMING RETICLE ────────────────────────────────── */}
          <Card
            title="AIMING RETICLE"
            subtitle="Magnified crosshair preview against your active arena contrast"
            icon={<Crosshair className="w-4 h-4" />}
            surface="solid"
            headerAction={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setOpenGallery('crosshair')}
              >
                Visual Reticle Gallery
              </Button>
            }
          >
            <div className="flex-1 flex flex-col justify-between gap-4">
              {/* Clickable Live Crosshair Stage over Active Arena Theme */}
              <button
                type="button"
                onClick={() => setOpenGallery('crosshair')}
                className="group relative w-full text-left rounded-lg focus:outline-none focus:ring-2 focus:ring-[#BEC7D7]/60 cursor-pointer"
              >
                <ArenaViewportPreview
                  theme={activeThemeSpec}
                  targetShape={config.targetShape}
                  customTargetUrl={config.customTargetUrl}
                  heightClass="h-40"
                >
                  <div className="pointer-events-none -mt-4 absolute flex items-center justify-center">
                    <CrosshairPreview style={config.crosshair} size={46} active />
                  </div>
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-[#050608]/80 border border-[#35383E]/85 backdrop-blur-sm">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#E4E2E3]">
                      {getCrosshairLabel(config.crosshair)}
                    </span>
                  </div>
                  <div className="absolute bottom-3 right-3 px-3 py-1 rounded bg-[#0c1018]/90 border border-[#8F9196]/60 text-[10px] font-mono uppercase tracking-wider text-[#BEC7D7] group-hover:bg-[#BEC7D7] group-hover:text-[#181C22] transition-colors flex items-center gap-1">
                    <span>Open Reticle Studio</span>
                    <ChevronRight className="w-3 h-3" />
                  </div>
                </ArenaViewportPreview>
              </button>

              {/* Quick 5-Crosshair Instant Selector Row */}
              <div className="grid grid-cols-5 gap-2">
                {CROSSHAIR_OPTIONS.map((c) => {
                  const sel = (config.crosshair ?? 'plus') === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onUpdateConfig({ crosshair: c.id })}
                      aria-pressed={sel}
                      title={`${c.label} — ${c.desc}`}
                      className={`py-2.5 px-1.5 rounded-md border flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                        sel
                          ? 'bg-[#1a202c] border-[#BEC7D7]'
                          : 'bg-[#0b0e14] border-[#35383E]/80 hover:border-[#8F9196]'
                      }`}
                    >
                      <CrosshairPreview style={c.id} size={22} active={sel} />
                      <span
                        className={`text-[9px] font-mono uppercase truncate max-w-full ${
                          sel ? 'text-[#E4E2E3] font-semibold' : 'text-[#9FA4AE]'
                        }`}
                      >
                        {c.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>

          {/* ── STATION 04: SESSION PACING & ENGINE PROTOCOL ──────────────── */}
          <Card
            title="SESSION TIMER & TELEMETRY PROTOCOL"
            subtitle="Configure drill duration and review active performance tracking"
            icon={<Clock className="w-4 h-4" />}
            surface="solid"
            headerAction={
              <span className="px-2.5 py-1 rounded bg-[#181C22] border border-[#35383E] text-[10px] font-mono text-[#E4E2E3] uppercase tracking-wider">
                {config.duration} SECONDS
              </span>
            }
          >
            <div className="flex-1 flex flex-col justify-between gap-4">
              {/* Clean 7-Duration Picker */}
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {DURATION_OPTIONS.map((d) => {
                  const sel = config.duration === d.value;
                  return (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => onUpdateConfig({ duration: d.value })}
                      className={`py-3 px-2 rounded-lg border text-center transition-all cursor-pointer ${
                        sel
                          ? 'bg-[#1a202c] border-[#BEC7D7] text-[#E4E2E3] shadow-[0_0_16px_rgba(190,199,215,0.08)]'
                          : 'bg-[#0b0e14] border-[#35383E]/80 text-[#9FA4AE] hover:bg-[#131721] hover:border-[#8F9196]'
                      }`}
                    >
                      <div className="font-mono font-bold text-sm tabular-nums text-[#E4E2E3]">
                        {d.label}
                      </div>
                      <div className="text-[9px] font-mono text-[#9FA4AE] mt-0.5 uppercase">
                        {d.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Mode-Specific Live Telemetry Preview */}
              <div className="p-4 rounded-lg bg-[#0b0e14] border border-[#35383E]/85 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-[#9FA4AE]">
                  <span>CAPTURED TELEMETRY ({activeCategoryDef.label})</span>
                  <span className="text-[#BEC7D7]">POST-SESSION ANALYTICS</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {activeMetrics.map((metric) => (
                    <div
                      key={metric}
                      className="px-3 py-2 rounded bg-[#07090e] border border-[#35383E]/65 text-xs font-mono text-[#C5C6CC] flex items-center gap-2"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#BEC7D7] shrink-0" />
                      <span className="truncate">{metric}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Engine Guarantee Strip + Quick Launch */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2 text-[11px] font-mono text-[#9FA4AE]">
                  <Shield className="w-3.5 h-3.5 text-[#BEC7D7]" />
                  <span>FREE-CURSOR RAYCAST &bull; 1MM = {MM_TO_SCENE} SCENE UNITS</span>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Play className="w-3.5 h-3.5 fill-current" />}
                  onClick={onStartTraining}
                >
                  Launch {activeModeDef.name}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* Interactive Configurator Gallery Modals */}
      <ArenaThemeGalleryModal
        open={openGallery === 'environment'}
        onClose={() => setOpenGallery(null)}
        config={config}
        onSelectTheme={(arenaTheme) => onUpdateConfig({ arenaTheme })}
      />

      <TargetShapeGalleryModal
        open={openGallery === 'target'}
        onClose={() => setOpenGallery(null)}
        config={config}
        customFilePreview={customFilePreview}
        onUpdateConfig={onUpdateConfig}
        onUploadCustomPng={handleFileUpload}
      />

      <CrosshairGalleryModal
        open={openGallery === 'crosshair'}
        onClose={() => setOpenGallery(null)}
        config={config}
        onSelectCrosshair={(crosshair) => onUpdateConfig({ crosshair })}
      />
    </div>
  );
};

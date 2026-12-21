import React, { useEffect, useRef, useState } from 'react';
import {
  CUSTOM_SIZE_DEFAULT_MM,
  CUSTOM_SIZE_MAX_MM,
  CUSTOM_SIZE_MIN_MM,
  DifficultyPreset,
  SessionConfig,
  ShootingMode,
  SIZE_PRESETS,
  TrainingCategory,
} from '../../types';
import { getModeDefinition } from '../../engine/modes';
import { getWeaponDefinition } from '../../engine/weapons';
import { preloadWeaponModels } from '../arena/WeaponMeshes';
import type { PlaylistStep, TrainingPlaylist } from '../../engine/playlists';
import { ARENA_THEMES, getArenaThemeSpec } from './ArenaVisualMetadata';
import {
  ArenaThemeGalleryModal,
  CrosshairGalleryModal,
  TargetShapeGalleryModal,
} from './CustomizationGalleries';
import { DashboardStationId, MissionRail } from './components/MissionRail';
import { StationDrill } from './components/StationDrill';
import { StationArmory } from './components/StationArmory';
import { StationRange } from './components/StationRange';
import { BenchmarkPlaylistModal } from './components/BenchmarkPlaylistModal';
import { ScenarioInspectorModal } from './components/ScenarioInspectorModal';

interface DashboardScreenProps {
  config: SessionConfig;
  bestScoresByMode?: Partial<Record<ShootingMode, number>>;
  onUpdateConfig: (newConfig: Partial<SessionConfig>) => void;
  onStartTraining: () => void;
  onStartBenchmark?: (mode: ShootingMode) => void;
  onStartPlaylist?: (playlist: TrainingPlaylist, queue: PlaylistStep[]) => void;
  onViewHistory: () => void;
}

type GalleryType = 'environment' | 'target' | 'crosshair' | null;

const STATION_ORDER: DashboardStationId[] = ['drill', 'armory', 'range'];

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  config,
  bestScoresByMode = {},
  onUpdateConfig,
  onStartTraining,
  onStartBenchmark,
  onStartPlaylist,
  onViewHistory,
}) => {
  const activeModeDef = getModeDefinition(config.mode);
  const activeWeaponDef = getWeaponDefinition(config.weapon);
  const activeThemeSpec = getArenaThemeSpec(config.arenaTheme);
  const activeBestScore = bestScoresByMode[config.mode];

  const [activeStation, setActiveStation] = useState<DashboardStationId>('drill');
  const [selectedCategory, setSelectedCategory] = useState<TrainingCategory>(
    activeModeDef.category
  );
  const [customFilePreview, setCustomFilePreview] = useState<string | null>(
    config.customTargetUrl || null
  );
  const [openGallery, setOpenGallery] = useState<GalleryType>(null);
  const [benchmarksOpen, setBenchmarksOpen] = useState<boolean>(false);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);

  const tabRefs = useRef<Record<DashboardStationId, HTMLButtonElement | null>>({
    drill: null,
    armory: null,
    range: null,
  });

  // Synchronize category tab when mode updates externally
  useEffect(() => {
    setSelectedCategory(activeModeDef.category);
  }, [activeModeDef.category]);

  // Warm up 3D weapon GLBs and arena WebP thumbnails while Dashboard settles
  useEffect(() => {
    let cancelled = false;
    const warmAssets = () => {
      if (cancelled) return;
      preloadWeaponModels();
      ARENA_THEMES.forEach((theme) => {
        if (!theme.previewPng) return;
        const img = new Image();
        img.decoding = 'async';
        img.src = theme.previewPng;
      });
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(warmAssets, { timeout: 900 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(idleId);
      };
    }

    const timerId = window.setTimeout(warmAssets, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, []);

  // Optional 1-3 keyboard shortcuts when not typing in inputs or inside a modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (openGallery !== null) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '1') setActiveStation('drill');
      else if (e.key === '2') setActiveStation('armory');
      else if (e.key === '3') setActiveStation('range');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openGallery]);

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
    18 + ((effectiveDiameterMm - CUSTOM_SIZE_MIN_MM) / (CUSTOM_SIZE_MAX_MM - CUSTOM_SIZE_MIN_MM)) * 40
  );

  const stations: { id: DashboardStationId; code: string; label: string; sub: string }[] = [
    {
      id: 'drill',
      code: '01',
      label: 'DRILL',
      sub: activeModeDef.name,
    },
    {
      id: 'armory',
      code: '02',
      label: 'ARMORY',
      sub: activeWeaponDef.shortName,
    },
    {
      id: 'range',
      code: '03',
      label: 'RANGE',
      sub: activeThemeSpec.label,
    },
  ];

  const handleStationTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const delta = e.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (idx + delta + STATION_ORDER.length) % STATION_ORDER.length;
    const nextId = STATION_ORDER[nextIdx];
    setActiveStation(nextId);
    tabRefs.current[nextId]?.focus();
  };

  return (
    <div className="pb-20 xl:pb-0">
      <div className="flex flex-col xl:flex-row gap-5 items-stretch xl:items-start">
        {/* ── COMPACT TOP SUMMARY BAND (<1280px) + DESKTOP RIGHT RAIL (>=1280px) ── */}
        <div className="xl:order-2">
          <MissionRail
            config={config}
            activeBestScore={activeBestScore}
            effectiveDiameterMm={effectiveDiameterMm}
            onUpdateConfig={onUpdateConfig}
            onSelectStation={setActiveStation}
            onOpenGallery={setOpenGallery}
            onStartTraining={onStartTraining}
            onViewHistory={onViewHistory}
          />
        </div>

        {/* ── LEFT WORKSPACE: STATION NAVIGATOR + SINGLE FRAMED PANEL ── */}
        <div className="flex-1 min-w-0 xl:order-1 space-y-4">
          {/* Station Navigator */}
          <nav aria-label="Dashboard stations">
            <div
              role="tablist"
              aria-label="Mission configuration stations"
              className="grid grid-cols-3 gap-1.5 sm:gap-2.5"
            >
              {stations.map((st, idx) => {
                const isActive = activeStation === st.id;
                return (
                  <button
                    key={st.id}
                    ref={(el) => {
                      tabRefs.current[st.id] = el;
                    }}
                    role="tab"
                    id={`station-tab-${st.id}`}
                    aria-selected={isActive}
                    aria-controls={`station-panel-${st.id}`}
                    tabIndex={isActive ? 0 : -1}
                    type="button"
                    onClick={() => setActiveStation(st.id)}
                    onKeyDown={(e) => handleStationTabKeyDown(e, idx)}
                    className={`group lock-on-card apple-hover min-w-0 px-2.5 sm:px-4 py-2.5 sm:py-3 rounded-md text-left cursor-pointer flex items-center justify-between gap-2 sm:gap-3 console-focus ${
                      isActive
                        ? 'console-card-selected apple-tab-shiny'
                        : 'console-card hover:border-lab-bevel'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[11px] font-bold transition-colors ${
                            isActive ? 'text-console-cyan' : 'text-lab-label group-hover:text-lab-peak'
                          }`}
                        >
                          {st.code}
                        </span>
                        <span
                          className={`font-display font-bold text-xs sm:text-sm uppercase tracking-wider ${
                            isActive ? 'text-lab-peak' : 'text-lab-ink'
                          }`}
                        >
                          {st.label}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono text-lab-label truncate">
                        {st.sub}
                      </div>
                    </div>

                    <span
                      className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                        isActive
                          ? 'bg-console-cyan'
                          : 'bg-lab-bevel group-hover:bg-lab-muted'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Active Station Container (mounts/unmounts WeaponPreview cleanly for WebGL safety) */}
          <div
            key={activeStation}
            id={`station-panel-${activeStation}`}
            role="tabpanel"
            aria-labelledby={`station-tab-${activeStation}`}
            className="animate-station-enter"
          >
            {activeStation === 'drill' && (
              <StationDrill
                config={config}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                onSelectMode={(mode) =>
                  onUpdateConfig({ mode, isBenchmark: false, playlistId: undefined, seed: undefined })
                }
                onSelectDifficulty={(difficulty: DifficultyPreset) =>
                  onUpdateConfig({ difficulty, isBenchmark: false })
                }
                onOpenBenchmarks={() => setBenchmarksOpen(true)}
                onOpenInspector={() => setInspectorOpen(true)}
                bestScoresByMode={bestScoresByMode}
                effectiveScaledMm={effectiveScaledMm}
              />
            )}

            {activeStation === 'armory' && (
              <StationArmory
                config={config}
                onUpdateConfig={onUpdateConfig}
              />
            )}

            {activeStation === 'range' && (
              <StationRange
                config={config}
                customFilePreview={customFilePreview}
                effectiveDiameterMm={effectiveDiameterMm}
                previewPx={previewPx}
                onUpdateConfig={onUpdateConfig}
                onOpenGallery={setOpenGallery}
                onUploadCustomPng={handleFileUpload}
              />
            )}
          </div>
        </div>
      </div>

      {/* Preserved Interactive Configurator Gallery Modals */}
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
        onUpdateConfig={onUpdateConfig}
      />

      <BenchmarkPlaylistModal
        open={benchmarksOpen}
        onClose={() => setBenchmarksOpen(false)}
        bestScoresByMode={bestScoresByMode}
        activeDifficulty={config.difficulty ?? 'standard'}
        onStartBenchmark={(mode) => {
          if (onStartBenchmark) {
            onStartBenchmark(mode);
          } else {
            onUpdateConfig({
              mode,
              duration: 60,
              difficulty: 'standard',
              isBenchmark: true,
            });
            onStartTraining();
          }
        }}
        onStartPlaylist={(playlist, queue) => {
          if (onStartPlaylist) {
            onStartPlaylist(playlist, queue);
          } else if (queue[0]) {
            onUpdateConfig({
              mode: queue[0].mode,
              duration: queue[0].duration,
              difficulty: queue[0].difficulty,
              playlistId: playlist.id,
              isBenchmark: false,
            });
            onStartTraining();
          }
        }}
      />

      {import.meta.env.DEV && (
        <ScenarioInspectorModal
          open={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          currentMode={config.mode}
          currentDifficulty={config.difficulty ?? 'standard'}
          onLaunchScenario={(mode, difficulty, seed) => {
            onUpdateConfig({ mode, difficulty, seed, isBenchmark: false });
            onStartTraining();
          }}
        />
      )}
    </div>
  );
};

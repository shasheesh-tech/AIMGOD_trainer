import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import {
  SessionConfig,
  SessionResult,
  SIZE_PRESETS,
  MM_TO_SCENE,
  CUSTOM_SIZE_DEFAULT_MM,
} from '../../types';
import { ArenaScene } from './ArenaScene';
import { ArenaHUD } from './ArenaHUD';
import { getCrosshairCursorCss, getEffectiveCrosshairSizePx } from '../../utils/crosshair';
import {
  AimSimulation,
  EngineTarget,
  DyingTarget,
  SimulationHudSnapshot,
} from '../../engine/simulation';
import { getModeDefinition } from '../../engine/modes';
import type { WeaponShotEvent } from './WeaponEffects';
import { WebGLErrorBoundary } from '../../components/ui/WebGLErrorBoundary';

interface ArenaScreenProps {
  config: SessionConfig;
  onFinishSession: (result: SessionResult) => void;
  onExit: () => void;
}

const CANVAS_CAMERA = { position: [0, 0, 7.5] as [number, number, number], fov: 50 };
const CANVAS_GL = { antialias: true, toneMapping: THREE.ACESFilmicToneMapping };
const CANVAS_DPR: [number, number] = [1, 2];
const HIT_TRANSITION_MS = 105;

function configToBaseRadius(config: SessionConfig): number {
  const diameterMm =
    config.targetSize === 'custom'
      ? config.customSizeMm ?? CUSTOM_SIZE_DEFAULT_MM
      : SIZE_PRESETS[config.targetSize];
  return (diameterMm / 2) * MM_TO_SCENE;
}

export const ArenaScreen: React.FC<ArenaScreenProps> = ({
  config,
  onFinishSession,
  onExit,
}) => {
  const baseRadius = configToBaseRadius(config);
  const modeDef = useMemo(() => getModeDefinition(config.mode), [config.mode]);

  // HUD & Pause State
  const [countdown, setCountdown] = useState<number | null>(3);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [restartNonce, setRestartNonce] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(config.duration);
  const [hud, setHud] = useState<SimulationHudSnapshot>({
    score: 0,
    hits: 0,
    misses: 0,
    accuracy: 100,
    avgReactionMs: 0,
  });
  const [lastFeedback, setLastFeedback] = useState<{
    type: 'hit' | 'miss' | 'wrong';
    time: number;
  } | null>(null);

  // Active & transient dying targets
  const [targets, setTargets] = useState<EngineTarget[]>([]);
  const [dyingTargets, setDyingTargets] = useState<DyingTarget[]>([]);
  const [effectiveRadius, setEffectiveRadius] = useState<number>(
    baseRadius * modeDef.radiusScale
  );

  const simulationRef = useRef<AimSimulation | null>(null);
  const isPlayingRef = useRef(false);
  const isPausedRef = useRef(false);
  const hasEndedRef = useRef(false);
  const dyingTimeoutsRef = useRef<Set<number>>(new Set());
  const shotEventRef = useRef<WeaponShotEvent | null>(null);
  const shotCounterRef = useRef(0);

  isPlayingRef.current = isPlaying;
  isPausedRef.current = isPaused;

  // Initialize reusable simulation engine for this session (or restart)
  useEffect(() => {
    const timeouts = dyingTimeoutsRef.current;
    hasEndedRef.current = false;
    setIsPaused(false);
    setIsPlaying(false);
    setCountdown(3);
    setTimeLeft(config.duration);
    setDyingTargets([]);

    const sim = new AimSimulation(config, baseRadius, {
      onTargetsChanged: (nextTargets) => {
        setTargets(nextTargets);
      },
      onTargetKilled: (dying) => {
        setDyingTargets((prev) => [...prev, dying]);
        const tid = window.setTimeout(() => {
          setDyingTargets((prev) => prev.filter((d) => d.id !== dying.id));
          timeouts.delete(tid);
        }, HIT_TRANSITION_MS);
        timeouts.add(tid);
      },
      onFeedback: (type, timeMs) => {
        setLastFeedback({ type, time: timeMs });
      },
    });

    simulationRef.current = sim;
    setEffectiveRadius(sim.getEffectiveRadius());
    sim.init();
    setHud(sim.getHudSnapshot());

    return () => {
      timeouts.forEach((tid) => window.clearTimeout(tid));
      timeouts.clear();
      simulationRef.current = null;
    };
  }, [config, baseRadius, restartNonce]);

  // Pre-match countdown
  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev === null) return null;
        if (prev > 1) return prev - 1;
        window.clearInterval(id);
        simulationRef.current?.resetInitialSpawnTimers();
        setIsPlaying(true);
        return null;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restartNonce]);

  // Escape & Tab-Blur / Visibility Pause Guard (prevents timer & reaction drift)
  useEffect(() => {
    const triggerPause = (reason: 'manual' | 'blur' | 'visibility') => {
      simulationRef.current?.markPauseStart(performance.now(), reason);
      setIsPaused(true);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isPlayingRef.current && !hasEndedRef.current) {
        if (isPausedRef.current) {
          simulationRef.current?.markPauseEnd(performance.now());
          setIsPaused(false);
        } else {
          triggerPause('manual');
        }
      }
    };
    const handleVisibility = () => {
      if (document.hidden && isPlayingRef.current && !hasEndedRef.current) {
        triggerPause('visibility');
      }
    };
    const handleBlur = () => {
      if (isPlayingRef.current && !hasEndedRef.current) {
        triggerPause('blur');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Pause-safe countdown synced strictly to simulation's activeTimeMs
  useEffect(() => {
    if (!isPlaying || isPaused) return;

    const durationMs = config.duration * 1000;

    const id = window.setInterval(() => {
      const sim = simulationRef.current;
      const elapsed = sim ? sim.activeTimeMs : 0;
      const remaining = Math.max(0, (durationMs - elapsed) / 1000);
      setTimeLeft(remaining);

      if (sim) {
        setHud(sim.getHudSnapshot());
      }

      if (remaining <= 0 && !hasEndedRef.current) {
        hasEndedRef.current = true;
        window.clearInterval(id);
        setIsPlaying(false);

        const result = sim
          ? sim.buildResult()
          : {
              id: 'drill_' + Date.now().toString(36),
              createdAt: new Date().toISOString(),
              config,
              category: modeDef.category,
              difficulty: config.difficulty ?? 'standard',
              score: 0,
              accuracy: 0,
              hits: 0,
              misses: 0,
              totalShots: 0,
              avgReactionTimeMs: 0,
            };
        onFinishSession(result);
      }
    }, 50);

    return () => window.clearInterval(id);
  }, [isPlaying, isPaused, config, modeDef.category, onFinishSession]);

  const handleTargetHit = useCallback(
    (
      hitId: string,
      pointerNdc?: [number, number],
      targetNdc?: [number, number]
    ) => {
      if (
        !isPlayingRef.current ||
        isPausedRef.current ||
        hasEndedRef.current ||
        !simulationRef.current
      ) {
        return;
      }
      const now = performance.now();
      const hitPos = simulationRef.current.positions.get(hitId);
      shotCounterRef.current += 1;
      shotEventRef.current = {
        id: shotCounterRef.current,
        timeMs: now,
        hit: true,
        targetPoint: hitPos ? ([...hitPos] as [number, number, number]) : undefined,
      };
      simulationRef.current.handleHit(hitId, undefined, pointerNdc, targetNdc);
      setHud(simulationRef.current.getHudSnapshot());
    },
    []
  );

  const handleMissClick = useCallback(
    (pointerNdc?: [number, number], nearestTargetNdc?: [number, number]) => {
      if (
        !isPlayingRef.current ||
        isPausedRef.current ||
        hasEndedRef.current ||
        !simulationRef.current
      ) {
        return;
      }
      const now = performance.now();
      shotCounterRef.current += 1;
      shotEventRef.current = {
        id: shotCounterRef.current,
        timeMs: now,
        hit: false,
      };
      simulationRef.current.handleMiss(undefined, pointerNdc, nearestTargetNdc);
      setHud(simulationRef.current.getHudSnapshot());
    },
    []
  );

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  const handleRestart = useCallback(() => {
    setRestartNonce((n) => n + 1);
  }, []);

  return (
    <div
      className="relative w-full h-[calc(100vh-8.5rem)] rounded-2xl overflow-hidden bg-dark-950 border border-[#35383E] shadow-2xl select-none"
      onContextMenu={handleContextMenu}
      onPointerDownCapture={(e) => {
        if (e.pointerType) {
          simulationRef.current?.setPointerType(e.pointerType);
        }
      }}
    >
      <ArenaHUD
        mode={config.mode}
        difficulty={config.difficulty ?? 'standard'}
        weaponId={config.weapon}
        timeLeft={timeLeft}
        score={hud.score}
        hits={hud.hits}
        misses={hud.misses}
        accuracy={hud.accuracy}
        avgReactionTime={hud.avgReactionMs}
        modeStatLabel={hud.modeStatLabel}
        modeStatValue={hud.modeStatValue}
        countdown={countdown}
        isPaused={isPaused}
        lastFeedback={lastFeedback}
        onPause={() => {
          simulationRef.current?.markPauseStart(performance.now(), 'manual');
          setIsPaused(true);
        }}
        onResume={() => {
          simulationRef.current?.markPauseEnd(performance.now());
          setIsPaused(false);
        }}
        onRestart={handleRestart}
        onAbort={() => {
          simulationRef.current?.markInterrupted();
          onExit();
        }}
      />

      <div
        className="w-full h-full"
        style={{
          cursor: isPaused
            ? 'default'
            : getCrosshairCursorCss(
                config.crosshair,
                getEffectiveCrosshairSizePx(config),
                config.customCrosshairUrl
              ),
        }}
      >
        <WebGLErrorBoundary
          fallback={
            <div className="w-full h-full flex flex-col items-center justify-center bg-[#06080c] text-center px-6 space-y-4">
              <div className="font-display font-bold text-xl uppercase tracking-wider text-lab-peak">
                3D Arena WebGL Context Unavailable
              </div>
              <p className="text-xs font-mono text-lab-label max-w-md">
                Enable hardware acceleration / WebGL in your browser settings to enter the live 3D shooting range.
              </p>
              <button
                type="button"
                onClick={onExit}
                className="px-4 py-2 rounded-sm bg-lab-chassis border border-console-cyan/50 text-xs font-mono uppercase text-console-cyan hover:bg-console-cyan/15 cursor-pointer"
              >
                Return to Briefing
              </button>
            </div>
          }
        >
          <Canvas camera={CANVAS_CAMERA} gl={CANVAS_GL} dpr={CANVAS_DPR}>
            <ArenaScene
              targets={targets}
              dyingTargets={dyingTargets}
              simulationRef={simulationRef}
              isPlayingRef={isPlayingRef}
              isPausedRef={isPausedRef}
              mode={config.mode}
              shape={config.targetShape}
              targetRadius={effectiveRadius}
              customUrl={config.customTargetUrl}
              theme={config.arenaTheme}
              weaponId={config.weapon}
              shotEventRef={shotEventRef}
              onTargetHit={handleTargetHit}
              onMissClick={handleMissClick}
            />
          </Canvas>
        </WebGLErrorBoundary>
      </div>
    </div>
  );
};

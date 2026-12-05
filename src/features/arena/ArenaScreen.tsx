import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import {
  SessionConfig,
  SessionResult,
  MM_TO_SCENE,
  SIZE_PRESETS,
  CUSTOM_SIZE_DEFAULT_MM,
} from '../../types';
import { ArenaScene } from './ArenaScene';
import { ArenaHUD } from './ArenaHUD';
import { getCrosshairCursorCss } from '../../utils/crosshair';
import {
  AimSimulation,
  EngineTarget,
  DyingTarget,
  SimulationHudSnapshot,
} from '../../engine/simulation';
import { getModeDefinition } from '../../engine/modes';
import type { WeaponShotEvent } from './WeaponEffects';

interface ArenaScreenProps {
  config: SessionConfig;
  onFinishSession: (result: SessionResult) => void;
  onExit: () => void;
}

const CANVAS_CAMERA = { position: [0, 0, 7.5] as [number, number, number], fov: 50 };
const CANVAS_GL = { antialias: true, alpha: false, powerPreference: 'high-performance' as const };
const CANVAS_DPR: [number, number] = [1, 2];
const HIT_TRANSITION_MS = 105;

/** Convert SessionConfig size settings to a Three.js scene radius */
function configToBaseRadius(config: SessionConfig): number {
  const diameterMm =
    config.targetSize === 'custom'
      ? (config.customSizeMm ?? CUSTOM_SIZE_DEFAULT_MM)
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
  const effectiveRadius = baseRadius * modeDef.radiusScale;

  // HUD State
  const [countdown, setCountdown] = useState<number | null>(3);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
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

  const simulationRef = useRef<AimSimulation | null>(null);
  const isPlayingRef = useRef(false);
  const sessionStartMsRef = useRef(0);
  const hasEndedRef = useRef(false);
  const dyingTimeoutsRef = useRef<Set<number>>(new Set());
  const shotEventRef = useRef<WeaponShotEvent | null>(null);
  const shotCounterRef = useRef(0);

  isPlayingRef.current = isPlaying;

  // Initialize reusable simulation engine for this session
  useEffect(() => {
    const timeouts = dyingTimeoutsRef.current;
    hasEndedRef.current = false;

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
    sim.init(performance.now());
    setHud(sim.getHudSnapshot());

    return () => {
      timeouts.forEach((tid) => window.clearTimeout(tid));
      timeouts.clear();
      simulationRef.current = null;
    };
  }, [config, baseRadius]);

  // Pre-match countdown
  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev === null) return null;
        if (prev > 1) return prev - 1;
        window.clearInterval(id);
        const now = performance.now();
        sessionStartMsRef.current = now;
        // Reset initial target spawnTime to actual match start so countdown doesn't inflate reaction time
        if (simulationRef.current) {
          for (const t of simulationRef.current.targets) {
            t.spawnTime = now;
            if (t.ttlMs !== undefined) {
              t.expiresAt = now + t.ttlMs;
            }
          }
        }
        setIsPlaying(true);
        return null;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Main precision session timer & throttled HUD snapshot sync (50ms)
  useEffect(() => {
    if (!isPlaying) return;

    const startTime = sessionStartMsRef.current || performance.now();
    const durationMs = config.duration * 1000;

    const id = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - startTime;
      const remaining = Math.max(0, (durationMs - elapsed) / 1000);
      setTimeLeft(remaining);

      if (simulationRef.current) {
        setHud(simulationRef.current.getHudSnapshot());
      }

      if (remaining <= 0 && !hasEndedRef.current) {
        hasEndedRef.current = true;
        window.clearInterval(id);
        setIsPlaying(false);

        const result = simulationRef.current
          ? simulationRef.current.buildResult()
          : {
              id: 'drill_' + Date.now().toString(36),
              createdAt: new Date().toISOString(),
              config,
              category: modeDef.category,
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
  }, [isPlaying, config, modeDef.category, onFinishSession]);

  const handleTargetHit = useCallback((hitId: string) => {
    if (!isPlayingRef.current || hasEndedRef.current || !simulationRef.current) return;
    const now = performance.now();
    const hitPos = simulationRef.current.positions.get(hitId);
    shotCounterRef.current += 1;
    shotEventRef.current = {
      id: shotCounterRef.current,
      timeMs: now,
      hit: true,
      targetPoint: hitPos ? ([...hitPos] as [number, number, number]) : undefined,
    };
    simulationRef.current.handleHit(hitId, now);
    setHud(simulationRef.current.getHudSnapshot());
  }, []);

  const handleMissClick = useCallback(() => {
    if (!isPlayingRef.current || hasEndedRef.current || !simulationRef.current) return;
    const now = performance.now();
    shotCounterRef.current += 1;
    shotEventRef.current = {
      id: shotCounterRef.current,
      timeMs: now,
      hit: false,
    };
    simulationRef.current.handleMiss(now);
    setHud(simulationRef.current.getHudSnapshot());
  }, []);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  return (
    <div
      className="relative w-full h-[calc(100vh-8.5rem)] rounded-2xl overflow-hidden bg-dark-950 border border-[#35383E] shadow-2xl select-none"
      onContextMenu={handleContextMenu}
    >
      <ArenaHUD
        mode={config.mode}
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
        lastFeedback={lastFeedback}
        onAbort={onExit}
      />

      <div
        className="w-full h-full"
        style={{ cursor: getCrosshairCursorCss(config.crosshair) }}
      >
        <Canvas
          camera={CANVAS_CAMERA}
          gl={CANVAS_GL}
          dpr={CANVAS_DPR}
        >
          <ArenaScene
            targets={targets}
            dyingTargets={dyingTargets}
            simulationRef={simulationRef}
            isPlayingRef={isPlayingRef}
            sessionStartMsRef={sessionStartMsRef}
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
      </div>
    </div>
  );
};

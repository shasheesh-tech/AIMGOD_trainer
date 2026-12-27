import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DEFAULT_FPS_SENSITIVITY,
  SessionConfig,
  SessionResult,
  MM_TO_SCENE,
} from '../../types';
import { isFirstPersonAimMode } from '../../config/analyticsConfig';
import { ArenaScene } from './ArenaScene';
import { ArenaHUD, ArenaHudLiveBridge } from './ArenaHUD';
import { getCrosshairCursorCss, getEffectiveCrosshairSizePx } from '../../utils/crosshair';
import {
  AimSimulation,
  EngineTarget,
  DyingTarget,
} from '../../engine/simulation';
import { getModeDefinition } from '../../engine/modes';
import { evaluateRankedEligibility, resolveConfiguredDiameterMm } from '../../engine/ranked';
import type { WeaponShotEvent } from './WeaponEffects';
import { WebGLErrorBoundary } from '../../components/ui/WebGLErrorBoundary';
import { audioEngine } from '../../audio/audioEngine';
import type { AudioVolumeSettings } from '../../audio/types';
import { preloadWeaponModels } from './WeaponMeshes';
import { preloadEnvironmentAssets } from './ArenaGLBProps';

interface ArenaScreenProps {
  config: SessionConfig;
  audioVolumeSettings?: AudioVolumeSettings;
  onUpdateAudioVolume?: (partial: Partial<AudioVolumeSettings>) => void;
  onUpdateVisualConfig?: (partial: Partial<SessionConfig>) => void;
  onFinishSession: (result: SessionResult) => void;
  onExit: () => void;
}

const CANVAS_CAMERA = { position: [0, 0, 7.5] as [number, number, number], fov: 50 };
const CANVAS_GL = {
  antialias: true,
  powerPreference: 'high-performance' as const,
  toneMapping: THREE.ACESFilmicToneMapping,
};
const CANVAS_DPR: [number, number] = [1, 1.5];

function configToBaseRadius(config: SessionConfig): number {
  const diameterMm = resolveConfiguredDiameterMm(config);
  return (diameterMm / 2) * MM_TO_SCENE;
}

export const ArenaScreen: React.FC<ArenaScreenProps> = ({
  config,
  audioVolumeSettings,
  onUpdateAudioVolume,
  onUpdateVisualConfig,
  onFinishSession,
  onExit,
}) => {
  const baseRadius = configToBaseRadius(config);
  const modeDef = useMemo(() => getModeDefinition(config.mode), [config.mode]);
  const isFpsMode = isFirstPersonAimMode(config.mode);
  const fpsSensitivity = config.fpsSensitivity ?? DEFAULT_FPS_SENSITIVITY;
  const crosshairSizePx = getEffectiveCrosshairSizePx(config);
  const rankedEligibility = useMemo(() => evaluateRankedEligibility(config, false), [
    config.mode,
    config.duration,
    config.difficulty,
    config.targetSize,
    config.customSizeMm,
    config.customTargetCount,
    config.customSpeedMult,
  ]);

  // HUD & Pause State
  const [countdown, setCountdown] = useState<number | null>(3);
  const [isSceneReady, setIsSceneReady] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [needsPointerLock, setNeedsPointerLock] = useState<boolean>(false);
  const [restartNonce, setRestartNonce] = useState<number>(1);

  // Active pooled targets & zero-re-render dying target queue
  const [targets, setTargets] = useState<EngineTarget[]>([]);
  const dyingQueueRef = useRef<DyingTarget[]>([]);
  const [effectiveRadius, setEffectiveRadius] = useState<number>(
    baseRadius * modeDef.radiusScale
  );

  const simulationRef = useRef<AimSimulation | null>(null);
  const hudBridgeRef = useRef<ArenaHudLiveBridge | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(false);
  const isPausedRef = useRef(false);
  const needsPointerLockRef = useRef(false);
  const resumeOnNextLockRef = useRef(false);
  const hasEndedRef = useRef(false);
  const shotEventRef = useRef<WeaponShotEvent | null>(null);
  const shotCounterRef = useRef(0);
  const prevCountdownRef = useRef<number | null>(null);
  const audioThemeRef = useRef(config.audioTheme);
  audioThemeRef.current = config.audioTheme;

  isPlayingRef.current = isPlaying;
  isPausedRef.current = isPaused;
  needsPointerLockRef.current = needsPointerLock;

  const requestFpsPointerLock = useCallback(() => {
    const el = canvasElRef.current;
    if (!el || typeof el.requestPointerLock !== 'function') return;

    const handleLockFailure = () => {
      if (resumeOnNextLockRef.current && !hasEndedRef.current) {
        resumeOnNextLockRef.current = false;
        setIsPaused(false);
        setIsPlaying(false);
        setNeedsPointerLock(true);
      }
    };

    try {
      // Request raw unadjusted hardware mouse motion (zero OS acceleration or DWM buffering)
      const res = (
        el.requestPointerLock as (opts?: { unadjustedMovement?: boolean }) => Promise<void> | void
      )({ unadjustedMovement: true });
      if (res && typeof res.catch === 'function') {
        res.catch((err: unknown) => {
          const msg = err instanceof Error ? err.name : '';
          if (msg === 'NotSupportedError') {
            try {
              const fallbackRes = el.requestPointerLock() as unknown;
              if (fallbackRes && typeof (fallbackRes as Promise<void>).catch === 'function') {
                (fallbackRes as Promise<void>).catch(handleLockFailure);
              }
            } catch {
              handleLockFailure();
            }
          } else {
            handleLockFailure();
          }
        });
      }
    } catch {
      try {
        el.requestPointerLock();
      } catch {
        handleLockFailure();
      }
    }
  }, []);

  // Initialize reusable simulation engine for this session (or restart)
  useEffect(() => {
    hasEndedRef.current = false;
    resumeOnNextLockRef.current = false;
    prevCountdownRef.current = null;
    audioEngine.resetHitCycle();
    void audioEngine.preloadTheme(config.audioTheme);
    preloadWeaponModels(config.weapon);
    preloadEnvironmentAssets(config.arenaTheme);
    setIsSceneReady(false);
    setIsPaused(false);
    setIsPlaying(false);
    setNeedsPointerLock(false);
    setCountdown(3);
    dyingQueueRef.current = [];

    const sim = new AimSimulation(config, baseRadius, {
      onTargetsChanged: (nextTargets) => {
        setTargets(nextTargets);
      },
      onTargetKilled: (dying) => {
        dyingQueueRef.current.push(dying);
      },
      onFeedback: (type) => {
        hudBridgeRef.current?.flashFeedback(type);
        if (type === 'hit') {
          audioEngine.playTargetHit(audioThemeRef.current);
        }
      },
    });

    simulationRef.current = sim;
    setEffectiveRadius(sim.getEffectiveRadius());
    if (typeof window !== 'undefined') {
      sim.setViewportSize(window.innerWidth, window.innerHeight);
    }
    sim.init();
    hudBridgeRef.current?.updateMetrics(config.duration, sim.getHudSnapshot());

    const onResize = () => {
      if (typeof window !== 'undefined') {
        simulationRef.current?.setViewportSize(window.innerWidth, window.innerHeight);
      }
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      dyingQueueRef.current = [];
      simulationRef.current = null;
    };
    // Visual customizations (targetColor, crosshair*, arenaTheme, weapon) are intentionally omitted
    // so changing visuals mid-session updates live without resetting simulation or leaderboard eligibility.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    config.mode,
    config.duration,
    config.difficulty,
    config.targetShape,
    config.seed,
    config.customTargetCount,
    config.customSpeedMult,
    baseRadius,
    restartNonce,
  ]);

  // Pre-match countdown ticks 3 -> 2 -> 1 -> 0 (then waits only if GLB/shader warmup is still finishing)
  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev === null) return null;
        if (prev > 1) return prev - 1;
        window.clearInterval(id);
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restartNonce]);

  // Safety guard so broken assets can never hold countdown at 0 indefinitely
  useEffect(() => {
    if (countdown !== 0 || isSceneReady) return;
    const guardId = window.setTimeout(() => {
      setIsSceneReady(true);
    }, 8000);
    return () => window.clearTimeout(guardId);
  }, [countdown, isSceneReady]);

  // Release into live gameplay strictly after countdown AND 3D GLB/shader warmup complete
  useEffect(() => {
    if (countdown !== 0 || !isSceneReady || hasEndedRef.current) return;
    setCountdown(null);
    if (!isFpsMode) {
      simulationRef.current?.resetInitialSpawnTimers();
      setIsPlaying(true);
      return;
    }
    const canvas = canvasElRef.current;
    if (canvas && document.pointerLockElement === canvas) {
      simulationRef.current?.resetInitialSpawnTimers();
      setNeedsPointerLock(false);
      setIsPlaying(true);
    } else {
      requestFpsPointerLock();
      setNeedsPointerLock(true);
    }
  }, [countdown, isSceneReady, isFpsMode, requestFpsPointerLock]);

  // Pre-match 3-2-1 countdown & distinct start cue (never changes timer math)
  useEffect(() => {
    const prev = prevCountdownRef.current;
    if (countdown === 3 || countdown === 2 || countdown === 1) {
      if (prev !== countdown) {
        void audioEngine.preloadTheme(config.audioTheme).then(() => {
          audioEngine.playCountdown(countdown);
        });
      }
    } else if (countdown === null && (prev === 1 || prev === 0) && !hasEndedRef.current) {
      audioEngine.playStartCue();
    }
    prevCountdownRef.current = countdown;
  }, [countdown, config.audioTheme]);

  // Escape, Pointer Lock exit & Tab-Blur / Visibility Pause Guard (excludes paused time cleanly)
  useEffect(() => {
    const triggerPause = (reason: 'manual' | 'blur' | 'visibility') => {
      simulationRef.current?.markPauseStart(performance.now(), reason);
      setIsPaused(true);
      if (isFpsMode && document.pointerLockElement) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore exit errors
        }
      }
    };
    const handlePointerLockChange = () => {
      if (!isFpsMode) return;
      const canvas = canvasElRef.current;
      const locked = Boolean(canvas && document.pointerLockElement === canvas);

      if (locked) {
        if (!isPlayingRef.current && !hasEndedRef.current && needsPointerLockRef.current) {
          if (simulationRef.current && simulationRef.current.activeTimeMs > 0) {
            simulationRef.current.markPauseEnd(performance.now());
          } else {
            simulationRef.current?.resetInitialSpawnTimers();
          }
          setNeedsPointerLock(false);
          setIsPaused(false);
          setIsPlaying(true);
          return;
        }
        if (isPausedRef.current && resumeOnNextLockRef.current && !hasEndedRef.current) {
          resumeOnNextLockRef.current = false;
          simulationRef.current?.markPauseEnd(performance.now());
          setNeedsPointerLock(false);
          setIsPaused(false);
          setIsPlaying(true);
        }
      } else if (isPlayingRef.current && !isPausedRef.current && !hasEndedRef.current) {
        triggerPause('manual');
      }
    };
    const handlePointerLockError = () => {
      if (!isFpsMode || hasEndedRef.current) return;
      if (resumeOnNextLockRef.current) {
        resumeOnNextLockRef.current = false;
        setIsPaused(false);
        setIsPlaying(false);
        setNeedsPointerLock(true);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isPlayingRef.current && !hasEndedRef.current) {
        if (isPausedRef.current) {
          if (isFpsMode) {
            resumeOnNextLockRef.current = true;
            requestFpsPointerLock();
          } else {
            simulationRef.current?.markPauseEnd(performance.now());
            setIsPaused(false);
          }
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
    document.addEventListener('pointerlockchange', handlePointerLockChange);
    document.addEventListener('pointerlockerror', handlePointerLockError);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerlockchange', handlePointerLockChange);
      document.removeEventListener('pointerlockerror', handlePointerLockError);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore
        }
      }
    };
  }, [isFpsMode, requestFpsPointerLock]);

  // Pause-safe countdown synced strictly to simulation activeTimeMs (no parent React re-renders)
  useEffect(() => {
    if (!isPlaying || isPaused) return;

    const durationMs = config.duration * 1000;

    const id = window.setInterval(() => {
      const sim = simulationRef.current;
      const elapsed = sim ? sim.activeTimeMs : 0;
      const remaining = Math.max(0, (durationMs - elapsed) / 1000);

      if (sim) {
        hudBridgeRef.current?.updateMetrics(remaining, sim.getHudSnapshot());
      }

      if (remaining <= 0 && !hasEndedRef.current) {
        hasEndedRef.current = true;
        window.clearInterval(id);
        setIsPlaying(false);
        if (document.pointerLockElement) {
          try {
            document.exitPointerLock?.();
          } catch {
            // ignore
          }
        }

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
      targetNdc?: [number, number],
      targetPoint?: [number, number, number]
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
      const resolvedPoint =
        targetPoint ?? (hitPos ? ([...hitPos] as [number, number, number]) : undefined);
      shotCounterRef.current += 1;
      shotEventRef.current = {
        id: shotCounterRef.current,
        timeMs: now,
        hit: true,
        targetPoint: resolvedPoint,
      };
      audioEngine.playWeaponFire(config.weapon, config.audioTheme);
      simulationRef.current.handleHit(hitId, undefined, pointerNdc, targetNdc);
      const sim = simulationRef.current;
      const rem = Math.max(0, (config.duration * 1000 - sim.activeTimeMs) / 1000);
      hudBridgeRef.current?.updateMetrics(rem, sim.getHudSnapshot());
    },
    [config.duration]
  );

  const handleMissClick = useCallback(
    (
      pointerNdc?: [number, number],
      nearestTargetNdc?: [number, number],
      targetPoint?: [number, number, number]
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
      shotCounterRef.current += 1;
      shotEventRef.current = {
        id: shotCounterRef.current,
        timeMs: now,
        hit: false,
        targetPoint,
      };
      audioEngine.playWeaponFire(config.weapon, config.audioTheme);
      simulationRef.current.handleMiss(undefined, pointerNdc, nearestTargetNdc);
      const sim = simulationRef.current;
      const rem = Math.max(0, (config.duration * 1000 - sim.activeTimeMs) / 1000);
      hudBridgeRef.current?.updateMetrics(rem, sim.getHudSnapshot());
    },
    [config.duration]
  );

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
  }, []);

  const handleRestart = useCallback(() => {
    setRestartNonce((n) => n + 1);
  }, []);

  const visualConfigProp = useMemo(
    () => ({
      targetColor: config.targetColor,
      crosshair: config.crosshair,
      crosshairColor: config.crosshairColor,
      arenaTheme: config.arenaTheme,
    }),
    [config.targetColor, config.crosshair, config.crosshairColor, config.arenaTheme]
  );

  const handlePauseHud = useCallback(() => {
    simulationRef.current?.markPauseStart(performance.now(), 'manual');
    setIsPaused(true);
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
  }, []);

  const handleResumeHud = useCallback(() => {
    if (isFpsMode) {
      const canvas = canvasElRef.current;
      if (canvas && document.pointerLockElement === canvas) {
        simulationRef.current?.markPauseEnd(performance.now());
        setIsPaused(false);
      } else {
        resumeOnNextLockRef.current = true;
        requestFpsPointerLock();
      }
    } else {
      simulationRef.current?.markPauseEnd(performance.now());
      setIsPaused(false);
    }
  }, [isFpsMode, requestFpsPointerLock]);

  const handleAbortHud = useCallback(() => {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
    simulationRef.current?.markInterrupted();
    onExit();
  }, [onExit]);

  const handleCanvasCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      canvasElRef.current = gl.domElement;
    },
    []
  );

  const handleSceneReady = useCallback(() => {
    setIsSceneReady(true);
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
        isFpsMode={isFpsMode}
        needsPointerLock={needsPointerLock}
        fpsSensitivity={fpsSensitivity}
        crosshairSizePx={crosshairSizePx}
        customCrosshairUrl={config.customCrosshairUrl}
        isRankedEligible={rankedEligibility.eligible}
        rankedReasons={rankedEligibility.reasons}
        visualConfig={visualConfigProp}
        onUpdateVisualConfig={onUpdateVisualConfig}
        audioVolumeSettings={audioVolumeSettings}
        onUpdateAudioVolume={onUpdateAudioVolume}
        onRequestPointerLock={requestFpsPointerLock}
        initialTimeLeft={config.duration}
        hudBridgeRef={hudBridgeRef}
        countdown={countdown}
        isPaused={isPaused}
        onPause={handlePauseHud}
        onResume={handleResumeHud}
        onRestart={handleRestart}
        onAbort={handleAbortHud}
      />

      <div
        className="w-full h-full"
        style={{
          cursor:
            isPaused || needsPointerLock || countdown !== null
              ? 'default'
              : isFpsMode
                ? 'none'
                : getCrosshairCursorCss(
                  config.crosshair,
                  crosshairSizePx,
                  config.customCrosshairUrl,
                  config.crosshairColor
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
          <Canvas
            camera={CANVAS_CAMERA}
            gl={CANVAS_GL}
            dpr={CANVAS_DPR}
            onCreated={handleCanvasCreated}
          >
            <ArenaScene
              targets={targets}
              dyingQueueRef={dyingQueueRef}
              simulationRef={simulationRef}
              isPlayingRef={isPlayingRef}
              isPausedRef={isPausedRef}
              isFpsMode={isFpsMode}
              fpsSensitivity={fpsSensitivity}
              resetAimNonce={restartNonce}
              mode={config.mode}
              shape={config.targetShape}
              targetRadius={effectiveRadius}
              customUrl={config.customTargetUrl}
              targetColor={config.targetColor}
              theme={config.arenaTheme}
              weaponId={config.weapon}
              shotEventRef={shotEventRef}
              isCountingDown={countdown !== null}
              onSceneReady={handleSceneReady}
              onTargetHit={handleTargetHit}
              onMissClick={handleMissClick}
            />
          </Canvas>
        </WebGLErrorBoundary>
      </div>
    </div>
  );
};

import React, { useEffect, useRef } from 'react';
import {
  Activity,
  ArrowLeft,
  Clock,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Target,
  Zap,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { BracketChip } from '../../components/ui/BracketChip';
import type { SimulationHudSnapshot } from '../../engine/simulation';
import {
  ArenaTheme,
  CrosshairStyle,
  DEFAULT_CROSSHAIR_COLOR,
  DEFAULT_CROSSHAIR_SIZE_PX,
  DEFAULT_FPS_SENSITIVITY,
  DEFAULT_TARGET_COLOR,
  DifficultyPreset,
  FPS_SENSITIVITY_MAX,
  FPS_SENSITIVITY_MIN,
  FPS_SENSITIVITY_STEP,
  clampFpsSensitivity,
  SessionConfig,
  ShootingMode,
  VISUAL_COLOR_PRESETS,
  WeaponId,
} from '../../types';
import { CROSSHAIR_OPTIONS, CrosshairPreview } from '../../utils/crosshair';
import { getModeDefinition } from '../../engine/modes';
import { getWeaponDefinition } from '../../engine/weapons';
import { AudioMixSliders } from '../../components/audio/AudioMixSliders';
import type { AudioVolumeSettings } from '../../audio/types';

export interface ArenaHudLiveBridge {
  updateMetrics: (timeLeftSec: number, snapshot: SimulationHudSnapshot) => void;
  flashFeedback: (type: 'hit' | 'miss' | 'wrong') => void;
}

interface ArenaHUDProps {
  mode: ShootingMode;
  difficulty?: DifficultyPreset;
  weaponId?: WeaponId;
  isFpsMode?: boolean;
  needsPointerLock?: boolean;
  fpsSensitivity?: number;
  crosshairSizePx?: number;
  customCrosshairUrl?: string;
  isRankedEligible?: boolean;
  rankedReasons?: string[];
  visualConfig?: {
    targetColor?: string;
    crosshair?: CrosshairStyle;
    crosshairColor?: string;
    arenaTheme?: ArenaTheme;
  };
  onUpdateVisualConfig?: (partial: Partial<SessionConfig>) => void;
  audioVolumeSettings?: AudioVolumeSettings;
  onUpdateAudioVolume?: (partial: Partial<AudioVolumeSettings>) => void;
  onRequestPointerLock?: () => void;
  initialTimeLeft: number;
  hudBridgeRef: React.MutableRefObject<ArenaHudLiveBridge | null>;
  countdown: number | null;
  isPaused?: boolean;
  onPause?: () => void;
  onResume?: () => void;
  onRestart?: () => void;
  onAbort: () => void;
}

/**
 * Lightweight Gameplay HUD Overlays:
 * Strictly avoids backdrop-filter, heavy drop-shadows, and full-screen animated layers
 * over the active WebGL canvas so Arena FPS stays uncompromised.
 */
export const ArenaHUD: React.FC<ArenaHUDProps> = React.memo(({
  mode,
  difficulty = 'standard',
  weaponId,
  isFpsMode = false,
  needsPointerLock = false,
  fpsSensitivity = DEFAULT_FPS_SENSITIVITY,
  crosshairSizePx = DEFAULT_CROSSHAIR_SIZE_PX,
  customCrosshairUrl,
  isRankedEligible = true,
  rankedReasons = [],
  visualConfig,
  onUpdateVisualConfig,
  audioVolumeSettings,
  onUpdateAudioVolume,
  onRequestPointerLock,
  initialTimeLeft,
  hudBridgeRef,
  countdown,
  isPaused = false,
  onPause,
  onResume,
  onRestart,
  onAbort,
}) => {
  const modeDef = getModeDefinition(mode);
  const weaponDef = getWeaponDefinition(weaponId);

  const timeElRef = useRef<HTMLDivElement>(null);
  const scoreElRef = useRef<HTMLDivElement>(null);
  const accElRef = useRef<HTMLDivElement>(null);
  const hitsElRef = useRef<HTMLSpanElement>(null);
  const missesElRef = useRef<HTMLSpanElement>(null);
  const statLabelElRef = useRef<HTMLSpanElement>(null);
  const statValueElRef = useRef<HTMLDivElement>(null);
  const feedbackElRef = useRef<HTMLDivElement>(null);
  const lastTimeRef = useRef<number>(initialTimeLeft);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    lastTimeRef.current = initialTimeLeft;
  }, [initialTimeLeft]);

  // Direct DOM bridge: 20Hz clock/score updates & shot border flashes trigger ZERO React re-renders
  useEffect(() => {
    hudBridgeRef.current = {
      updateMetrics: (timeLeftSec, snap) => {
        lastTimeRef.current = timeLeftSec;
        if (timeElRef.current) {
          timeElRef.current.textContent = `${timeLeftSec.toFixed(1)}s`;
          timeElRef.current.className = `text-lg sm:text-2xl font-bold ${
            timeLeftSec <= 5 ? 'text-signal-danger' : 'text-lab-peak'
          }`;
        }
        if (scoreElRef.current) {
          scoreElRef.current.textContent = String(snap.score);
        }
        if (accElRef.current) {
          accElRef.current.textContent = `${snap.accuracy.toFixed(1)}%`;
        }
        if (hitsElRef.current) {
          hitsElRef.current.textContent = String(snap.hits);
        }
        if (missesElRef.current) {
          missesElRef.current.textContent = String(snap.misses);
        }
        if (statLabelElRef.current) {
          statLabelElRef.current.textContent =
            snap.modeStatLabel ?? (modeDef.isTracking ? 'ON TARGET' : 'REACTION');
        }
        if (statValueElRef.current) {
          statValueElRef.current.textContent =
            snap.modeStatValue ?? (snap.avgReactionMs > 0 ? `${snap.avgReactionMs}ms` : '---');
        }
      },
      flashFeedback: (type) => {
        const el = feedbackElRef.current;
        if (!el) return;
        const borderClass =
          type === 'hit'
            ? 'border-2 border-console-cyan/45'
            : type === 'wrong'
              ? 'border-2 border-signal-warn/65'
              : 'border-2 border-signal-danger/55';
        el.className = `absolute inset-0 pointer-events-none opacity-100 ${borderClass}`;
        if (feedbackTimerRef.current !== null) {
          window.clearTimeout(feedbackTimerRef.current);
        }
        feedbackTimerRef.current = window.setTimeout(() => {
          if (feedbackElRef.current) {
            feedbackElRef.current.className = 'absolute inset-0 pointer-events-none opacity-0';
          }
          feedbackTimerRef.current = null;
        }, 95);
      },
    };
    return () => {
      hudBridgeRef.current = null;
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, [hudBridgeRef, modeDef.isTracking]);

  return (
    <div className="absolute inset-0 pointer-events-none select-none z-20 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Telemetry Bar (zero backdrop-filter, neutral pre-tinted surface) */}
      <div className="flex items-center justify-between bg-[#0B0B0B]/88 border border-lab-bevel rounded-sm px-4 sm:px-5 py-2 pointer-events-auto max-w-5xl mx-auto w-full">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            icon={<ArrowLeft className="w-4 h-4" />}
            onClick={onAbort}
          >
            Abort
          </Button>
          {countdown === null && onPause && (
            <Button
              variant="ghost"
              size="sm"
              icon={<Pause className="w-3.5 h-3.5" />}
              onClick={onPause}
              title="Pause Drill (Esc)"
            >
              Pause
            </Button>
          )}
          <div className="h-5 w-px bg-lab-rule hidden sm:block" />
          <div className="hidden sm:flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-console-cyan shrink-0" />
            <span className="font-display font-bold text-xs uppercase tracking-wider text-lab-peak">
              {modeDef.name}
            </span>
            {difficulty !== 'standard' && (
              <BracketChip tone="cyan">{difficulty}</BracketChip>
            )}
            <BracketChip tone={isRankedEligible ? 'ok' : 'warn'}>
              {isRankedEligible ? 'Ranked' : 'Unranked'}
            </BracketChip>
          </div>
        </div>

        {/* Live Telemetry Digits */}
        <div className="flex items-center gap-4 sm:gap-6 font-mono text-center tabular-nums">
          <div>
            <div className="text-[11px] text-lab-label uppercase tracking-wider flex items-center justify-center gap-1">
              <Clock className="w-3 h-3 text-lab-label" /> Time
            </div>
            <div ref={timeElRef} className="text-lg sm:text-2xl font-bold text-lab-peak">
              {initialTimeLeft.toFixed(1)}s
            </div>
          </div>

          <div className="h-7 w-px bg-lab-rule" />

          <div>
            <div className="text-[11px] text-lab-label uppercase tracking-wider flex items-center justify-center gap-1">
              <Zap className="w-3 h-3 text-signal-warn" /> Score
            </div>
            <div ref={scoreElRef} className="text-lg sm:text-2xl font-bold text-lab-peak">
              0
            </div>
          </div>

          <div className="h-7 w-px bg-lab-rule" />

          <div>
            <div className="text-[11px] text-lab-label uppercase tracking-wider flex items-center justify-center gap-1">
              <Target className="w-3 h-3 text-signal-ok" /> {modeDef.isTracking ? 'Track' : 'Accuracy'}
            </div>
            <div ref={accElRef} className="text-lg sm:text-2xl font-bold text-signal-ok">
              100.0%
            </div>
          </div>

          {!modeDef.isTracking && (
            <>
              <div className="h-7 w-px bg-lab-rule hidden md:block" />
              <div className="hidden md:block">
                <div className="text-[11px] text-lab-label uppercase tracking-wider">
                  Hits / Miss
                </div>
                <div className="text-sm sm:text-base font-bold text-lab-peak">
                  <span ref={hitsElRef} className="text-signal-ok">0</span> / <span ref={missesElRef} className="text-signal-danger">0</span>
                </div>
              </div>
            </>
          )}

          <div className="h-7 w-px bg-lab-rule hidden lg:block" />

          <div className="hidden lg:block">
            <div className="text-[11px] text-lab-label uppercase tracking-wider flex items-center justify-center gap-1">
              <Activity className="w-3 h-3 text-lab-label" />{' '}
              <span ref={statLabelElRef}>{modeDef.isTracking ? 'ON TARGET' : 'REACTION'}</span>
            </div>
            <div ref={statValueElRef} className="text-sm sm:text-base font-bold text-lab-ink">
              ---
            </div>
          </div>
        </div>
      </div>

      {/* Crisp 2px Perimeter Hit/Miss Feedback (static node driven by ref, zero React re-renders) */}
      <div
        ref={feedbackElRef}
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-0"
      />

      {/* Fixed Center Screen Crosshair in First-Person Pointer Lock Mode */}
      {isFpsMode && !isPaused && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none flex items-center justify-center z-20"
        >
          <CrosshairPreview
            style={visualConfig?.crosshair ?? 'plus'}
            size={crosshairSizePx}
            active
            interactive={false}
            customUrl={customCrosshairUrl}
            color={visualConfig?.crosshairColor ?? DEFAULT_CROSSHAIR_COLOR}
          />
        </div>
      )}

      {/* Ready Countdown Overlay (solid dark veil, no backdrop-filter) */}
      {countdown !== null && (
        <div
          onClick={() => {
            if (isFpsMode) onRequestPointerLock?.();
          }}
          className="absolute inset-0 bg-[#0B0B0B]/82 flex flex-col items-center justify-center pointer-events-auto z-30"
        >
          <div className="lab-hero-frame rounded-md px-8 py-7 text-center space-y-4 max-w-md mx-4">
            <BracketChip tone="cyan" dot>
              {modeDef.name} // {difficulty.toUpperCase()} // Commencing
            </BracketChip>
            <div className="text-6xl sm:text-8xl font-display font-bold text-lab-peak tabular-nums">
              {countdown > 0 ? countdown : 'ENGAGE'}
            </div>
            <p className="text-[13px] font-sans text-lab-ink/90">
              {modeDef.objective}
            </p>
            {isFpsMode && (
              <div className="text-[11px] font-mono uppercase tracking-wider text-console-cyan">
                First-Person Pointer Lock Active &bull; Click once to capture mouse early
              </div>
            )}
          </div>
        </div>
      )}

      {/* Click-to-Lock Pointer Veil when Countdown finishes without active browser Pointer Lock */}
      {isFpsMode && countdown === null && needsPointerLock && !isPaused && (
        <div
          onClick={() => {
            onRequestPointerLock?.();
          }}
          className="absolute inset-0 bg-[#0B0B0B]/74 flex flex-col items-center justify-center pointer-events-auto z-30 cursor-pointer"
        >
          <div className="lab-hero-frame rounded-md px-8 py-6 text-center space-y-3 max-w-md mx-4">
            <BracketChip tone="cyan" dot>
              First-Person Aiming Ready
            </BracketChip>
            <h2 className="text-2xl font-display font-bold uppercase tracking-wider text-lab-peak">
              Click Anywhere to Lock Cursor
            </h2>
            <p className="text-[13px] font-sans text-lab-ink/85">
              Center crosshair is locked at the screen center. Move your mouse to turn around the arena. Press <span className="font-mono text-console-cyan">ESC</span> anytime to pause.
            </p>
            <div className="text-[11px] font-mono text-lab-label">
              Session timer stays paused at {lastTimeRef.current.toFixed(1)}s until cursor locks.
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay (zero backdrop-filter over frozen canvas) */}
      {isPaused && countdown === null && (
        <div className="absolute inset-0 bg-[#0B0B0B]/86 flex flex-col items-center justify-center pointer-events-auto z-30 p-6">
          <div className="w-full max-w-sm lab-hero-frame rounded-md p-6 space-y-5 text-center">
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-console-cyan">
                Simulation Frozen
              </div>
              <h2 className="text-2xl font-display font-bold uppercase tracking-wider text-lab-peak">
                Drill Paused
              </h2>
              <p className="text-xs font-mono text-lab-label tabular-nums">
                {modeDef.name} &bull; {lastTimeRef.current.toFixed(1)}s remaining
              </p>
              <div className="pt-1 flex items-center justify-center gap-2 flex-wrap">
                <BracketChip tone={isRankedEligible ? 'ok' : 'warn'} dot>
                  {isRankedEligible ? 'Ranked Eligible Run' : 'Unranked Run'}
                </BracketChip>
                {!isRankedEligible && rankedReasons[0] && (
                  <span className="text-[11px] font-mono text-signal-warn">{rankedReasons[0]}</span>
                )}
              </div>
            </div>

            {onUpdateVisualConfig && visualConfig && (
              <div className="p-3 rounded-sm bg-lab-void/90 border border-lab-rule text-left space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider">
                  <span className="text-console-cyan">Live Visuals (Ranked-Safe)</span>
                  <span className="text-lab-label">No reset</span>
                </div>
                {isFpsMode && (
                  <div className="space-y-1 pb-1 border-b border-lab-rule/60">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-lab-ink">FPS Sensitivity</span>
                      <span className="text-console-cyan font-bold tabular-nums">
                        {fpsSensitivity.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={FPS_SENSITIVITY_MIN}
                      max={FPS_SENSITIVITY_MAX}
                      step={FPS_SENSITIVITY_STEP}
                      value={fpsSensitivity}
                      onChange={(e) =>
                        onUpdateVisualConfig({
                          fpsSensitivity: clampFpsSensitivity(Number(e.target.value)),
                        })
                      }
                      aria-label="First-person mouse sensitivity"
                      className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-lab-bevel [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-console-cyan"
                    />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-lab-ink">Target Color</span>
                  <div className="flex items-center gap-1.5">
                    {VISUAL_COLOR_PRESETS.map((c) => {
                      const active = (visualConfig.targetColor ?? DEFAULT_TARGET_COLOR).toLowerCase() === c.hex.toLowerCase();
                      return (
                        <button
                          key={`pause-tc-${c.id}`}
                          type="button"
                          onClick={() => onUpdateVisualConfig({ targetColor: c.hex })}
                          title={c.label}
                          className={`w-4 h-4 rounded-full border cursor-pointer ${
                            active ? 'border-white scale-125' : 'border-white/30'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-lab-ink">Crosshair Color</span>
                  <div className="flex items-center gap-1.5">
                    {VISUAL_COLOR_PRESETS.map((c) => {
                      const active = (visualConfig.crosshairColor ?? DEFAULT_CROSSHAIR_COLOR).toLowerCase() === c.hex.toLowerCase();
                      return (
                        <button
                          key={`pause-cc-${c.id}`}
                          type="button"
                          onClick={() => onUpdateVisualConfig({ crosshairColor: c.hex })}
                          title={c.label}
                          className={`w-4 h-4 rounded-full border cursor-pointer ${
                            active ? 'border-white scale-125' : 'border-white/30'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1 flex-wrap pt-0.5">
                  {CROSSHAIR_OPTIONS.map((opt) => {
                    const shortLabel =
                      opt.id === 'open_plus'
                        ? 'Open+'
                        : opt.id === 'plus_no_center'
                          ? 'Gap+'
                          : opt.label;
                    return (
                      <button
                        key={`pause-ch-${opt.id}`}
                        type="button"
                        title={opt.label}
                        onClick={() => onUpdateVisualConfig({ crosshair: opt.id })}
                        className={`px-1.5 py-0.5 rounded-sm text-[10px] font-mono uppercase border cursor-pointer ${
                          visualConfig.crosshair === opt.id
                            ? 'bg-lab-chassis border-console-cyan text-console-cyan'
                            : 'bg-lab-void border-lab-rule text-lab-label hover:text-lab-peak'
                        }`}
                      >
                        {shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {audioVolumeSettings && onUpdateAudioVolume && (
              <div className="p-3 rounded-sm bg-lab-void/90 border border-lab-rule text-left space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider">
                  <span className="text-console-cyan">Session Audio Mix</span>
                  <span className="text-lab-label">Live</span>
                </div>
                <AudioMixSliders
                  settings={audioVolumeSettings}
                  onChange={onUpdateAudioVolume}
                  compact
                />
              </div>
            )}
            <div className="space-y-2.5">
              {onResume && (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  icon={<Play className="w-4 h-4 fill-current" />}
                  onClick={onResume}
                >
                  Resume Drill
                </Button>
              )}
              {onRestart && (
                <Button
                  variant="outline"
                  size="md"
                  fullWidth
                  icon={<RotateCcw className="w-4 h-4" />}
                  onClick={onRestart}
                >
                  Restart Session
                </Button>
              )}
              <Button
                variant="ghost"
                size="md"
                fullWidth
                icon={<ArrowLeft className="w-4 h-4" />}
                onClick={onAbort}
              >
                Exit to Briefing
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Footer Aim Guidance & Equipped Weapon Pill */}
      <div className="flex items-center justify-between text-[11px] font-mono text-lab-ink/85 max-w-5xl mx-auto w-full gap-4">
        <div className="flex items-center gap-2 bg-[#0B0B0B]/80 px-2.5 py-1 rounded-sm border border-lab-rule">
          <Crosshair className="w-3.5 h-3.5 text-console-cyan" />
          <span>
            {isFpsMode
              ? `FIRST-PERSON POINTER LOCK • CENTER RAY • SENS ${fpsSensitivity.toFixed(1)}`
              : 'RAYCAST HIT ENGINE ACTIVE • FREE CURSOR'}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline bg-[#0B0B0B]/80 px-2.5 py-1 rounded-sm border border-lab-rule">
            {modeDef.hudHint}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-[#0B0B0B]/88 border border-lab-bevel text-lab-peak tracking-wider uppercase">
            <Shield className="w-3.5 h-3.5 text-console-cyan" />
            {weaponDef.shortName}
          </span>
        </div>
      </div>
    </div>
  );
});

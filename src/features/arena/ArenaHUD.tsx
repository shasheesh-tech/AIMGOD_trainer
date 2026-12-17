import React from 'react';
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
import { DifficultyPreset, ShootingMode, WeaponId } from '../../types';
import { getModeDefinition } from '../../engine/modes';
import { getWeaponDefinition } from '../../engine/weapons';

interface ArenaHUDProps {
  mode: ShootingMode;
  difficulty?: DifficultyPreset;
  weaponId?: WeaponId;
  timeLeft: number;
  score: number;
  hits: number;
  misses: number;
  accuracy: number;
  avgReactionTime: number;
  modeStatLabel?: string;
  modeStatValue?: string;
  countdown: number | null;
  isPaused?: boolean;
  lastFeedback: { type: 'hit' | 'miss' | 'wrong'; time: number } | null;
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
  timeLeft,
  score,
  hits,
  misses,
  accuracy,
  avgReactionTime,
  modeStatLabel,
  modeStatValue,
  countdown,
  isPaused = false,
  lastFeedback,
  onPause,
  onResume,
  onRestart,
  onAbort,
}) => {
  const modeDef = getModeDefinition(mode);
  const weaponDef = getWeaponDefinition(weaponId);
  const statLabel = modeStatLabel ?? (modeDef.isTracking ? 'ON TARGET' : 'REACTION');
  const statValue =
    modeStatValue ?? (avgReactionTime > 0 ? `${avgReactionTime}ms` : '---');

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
          </div>
        </div>

        {/* Live Telemetry Digits */}
        <div className="flex items-center gap-4 sm:gap-6 font-mono text-center tabular-nums">
          <div>
            <div className="text-[11px] text-lab-label uppercase tracking-wider flex items-center justify-center gap-1">
              <Clock className="w-3 h-3 text-lab-label" /> Time
            </div>
            <div className={`text-lg sm:text-2xl font-bold ${timeLeft <= 5 ? 'text-signal-danger' : 'text-lab-peak'}`}>
              {timeLeft.toFixed(1)}s
            </div>
          </div>

          <div className="h-7 w-px bg-lab-rule" />

          <div>
            <div className="text-[11px] text-lab-label uppercase tracking-wider flex items-center justify-center gap-1">
              <Zap className="w-3 h-3 text-signal-warn" /> Score
            </div>
            <div className="text-lg sm:text-2xl font-bold text-lab-peak">
              {score}
            </div>
          </div>

          <div className="h-7 w-px bg-lab-rule" />

          <div>
            <div className="text-[11px] text-lab-label uppercase tracking-wider flex items-center justify-center gap-1">
              <Target className="w-3 h-3 text-signal-ok" /> {modeDef.isTracking ? 'Track' : 'Accuracy'}
            </div>
            <div className="text-lg sm:text-2xl font-bold text-signal-ok">
              {accuracy.toFixed(1)}%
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
                  <span className="text-signal-ok">{hits}</span> / <span className="text-signal-danger">{misses}</span>
                </div>
              </div>
            </>
          )}

          <div className="h-7 w-px bg-lab-rule hidden lg:block" />

          <div className="hidden lg:block">
            <div className="text-[11px] text-lab-label uppercase tracking-wider flex items-center justify-center gap-1">
              <Activity className="w-3 h-3 text-lab-label" /> {statLabel}
            </div>
            <div className="text-sm sm:text-base font-bold text-lab-ink">
              {statValue}
            </div>
          </div>
        </div>
      </div>

      {/* Crisp 2px Perimeter Hit/Miss Feedback (zero blur or translucent wash) */}
      {lastFeedback && (
        <div
          key={`${lastFeedback.type}-${lastFeedback.time}`}
          className={`absolute inset-0 pointer-events-none animate-feedback-flash ${
            lastFeedback.type === 'hit'
              ? 'border-2 border-console-cyan/45'
              : lastFeedback.type === 'wrong'
                ? 'border-2 border-signal-warn/65'
                : 'border-2 border-signal-danger/55'
          }`}
        />
      )}

      {/* Ready Countdown Overlay (solid dark veil, no backdrop-filter) */}
      {countdown !== null && (
        <div className="absolute inset-0 bg-[#0B0B0B]/82 flex flex-col items-center justify-center pointer-events-auto z-30">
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
                {modeDef.name} &bull; {timeLeft.toFixed(1)}s remaining
              </p>
            </div>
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
          <span>RAYCAST HIT ENGINE ACTIVE &bull; FREE CURSOR</span>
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

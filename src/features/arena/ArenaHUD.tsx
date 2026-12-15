import React from 'react';
import { Clock, Zap, Target, ArrowLeft, Crosshair, Activity, Shield, Pause, Play, RotateCcw } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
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
  countdown: number | null; // 3, 2, 1, or null when active
  isPaused?: boolean;
  lastFeedback: { type: 'hit' | 'miss' | 'wrong'; time: number } | null;
  onPause?: () => void;
  onResume?: () => void;
  onRestart?: () => void;
  onAbort: () => void;
}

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
    <div className="absolute inset-0 pointer-events-none select-none z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Telemetry Header */}
      <div className="flex items-center justify-between bg-[#06080b]/85 border border-[#35383E]/85 rounded-xl px-4 sm:px-5 py-2.5 shadow-2xl backdrop-blur-md pointer-events-auto max-w-5xl mx-auto w-full">
        {/* Left: Abort, Pause & Active Mode */}
        <div className="flex items-center gap-2.5">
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
          <div className="h-6 w-px bg-[#35383E] hidden sm:block" />
          <div className="hidden sm:flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-brand-emerald animate-pulse" />
            <span className="font-display font-bold text-xs uppercase tracking-wider text-[#E4E2E3]">
              {modeDef.name}
            </span>
            {difficulty !== 'standard' && (
              <span className="px-1.5 py-0.5 rounded bg-console-base border border-console-cyan/40 text-[9px] font-mono uppercase text-console-cyan">
                {difficulty}
              </span>
            )}
          </div>
        </div>

        {/* Center/Right: Live Telemetry Digits */}
        <div className="flex items-center gap-4 sm:gap-6 font-mono text-center">
          {/* Time Remaining */}
          <div>
            <div className="text-[10px] text-[#9FA4AE] uppercase tracking-widest flex items-center justify-center gap-1">
              <Clock className="w-3 h-3 text-[#BEC7D7]" /> TIME
            </div>
            <div className={`text-lg sm:text-2xl font-bold ${timeLeft <= 5 ? 'text-brand-rose animate-pulse' : 'text-[#E4E2E3]'}`}>
              {timeLeft.toFixed(1)}s
            </div>
          </div>

          <div className="h-7 w-px bg-[#35383E]" />

          {/* Current Score */}
          <div>
            <div className="text-[10px] text-[#9FA4AE] uppercase tracking-widest flex items-center justify-center gap-1">
              <Zap className="w-3 h-3 text-brand-amber" /> SCORE
            </div>
            <div className="text-lg sm:text-2xl font-bold text-[#E4E2E3]">
              {score}
            </div>
          </div>

          <div className="h-7 w-px bg-[#35383E]" />

          {/* Live Accuracy / Tracking */}
          <div>
            <div className="text-[10px] text-[#9FA4AE] uppercase tracking-widest flex items-center justify-center gap-1">
              <Target className="w-3 h-3 text-brand-emerald" /> {modeDef.isTracking ? 'TRACK' : 'ACCURACY'}
            </div>
            <div className="text-lg sm:text-2xl font-bold text-brand-emerald">
              {accuracy.toFixed(1)}%
            </div>
          </div>

          {!modeDef.isTracking && (
            <>
              <div className="h-7 w-px bg-[#35383E] hidden md:block" />
              <div className="hidden md:block">
                <div className="text-[10px] text-[#9FA4AE] uppercase tracking-widest">
                  HITS / MISS
                </div>
                <div className="text-sm sm:text-base font-bold text-[#E4E2E3]">
                  <span className="text-brand-emerald">{hits}</span> / <span className="text-brand-rose">{misses}</span>
                </div>
              </div>
            </>
          )}

          <div className="h-7 w-px bg-[#35383E] hidden lg:block" />

          {/* Mode-Specific Metric */}
          <div className="hidden lg:block">
            <div className="text-[10px] text-[#9FA4AE] uppercase tracking-widest flex items-center justify-center gap-1">
              <Activity className="w-3 h-3 text-[#BEC7D7]" /> {statLabel}
            </div>
            <div className="text-sm sm:text-base font-bold text-[#BEC7D7]">
              {statValue}
            </div>
          </div>
        </div>
      </div>

      {/* Screen Edge Hit / Miss / Wrong Selection Feedback Flash */}
      {lastFeedback && (
        <div
          key={`${lastFeedback.type}-${lastFeedback.time}`}
          className={`absolute inset-0 pointer-events-none animate-feedback-flash ${
            lastFeedback.type === 'hit'
              ? 'border-2 border-brand-cyan/35'
              : lastFeedback.type === 'wrong'
                ? 'border-2 border-brand-amber/60 bg-brand-amber/10'
                : 'border-2 border-brand-rose/40 bg-brand-rose/5'
          }`}
        />
      )}

      {/* Ready Countdown Overlay */}
      {countdown !== null && (
        <div className="absolute inset-0 bg-[#030406]/80 backdrop-blur-sm flex flex-col items-center justify-center pointer-events-auto z-30">
          <div className="text-center space-y-4 animate-fade-in">
            <Badge variant="cyan" size="md">
              {modeDef.name} // {difficulty.toUpperCase()} // DRILL COMMENCING
            </Badge>
            <div className="text-7xl sm:text-9xl font-display font-bold text-[#E4E2E3]">
              {countdown > 0 ? countdown : 'ENGAGE!'}
            </div>
            <p className="text-xs font-mono text-[#9FA4AE] uppercase tracking-wider">
              {modeDef.objective}
            </p>
          </div>
        </div>
      )}

      {/* Pause Overlay (Pause-safe: freezes clock, target motion & TTL expiries) */}
      {isPaused && countdown === null && (
        <div className="absolute inset-0 bg-[#030406]/85 backdrop-blur-md flex flex-col items-center justify-center pointer-events-auto z-30 p-6">
          <div className="w-full max-w-sm rounded-xl bg-[#0B0B0B] border border-[#333333] p-6 space-y-5 text-center shadow-2xl">
            <div className="space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-console-cyan">
                Simulation Frozen
              </div>
              <h2 className="text-2xl font-display font-extrabold uppercase tracking-wider text-white">
                Drill Paused
              </h2>
              <p className="text-xs font-mono text-[#D9D9D9]/80">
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
      <div className="flex items-center justify-between text-[11px] font-mono text-[#9FA4AE]/85 max-w-5xl mx-auto w-full gap-4">
        <div className="flex items-center gap-2">
          <Crosshair className="w-3.5 h-3.5 text-[#BEC7D7]" />
          <span>RAYCAST HIT ENGINE ACTIVE &bull; FREE CURSOR MODE</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline">{modeDef.hudHint}</span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#06080b]/80 border border-[#35383E]/85 text-[#E4E2E3] tracking-wider uppercase text-[10px]">
            <Shield className="w-3 h-3 text-[#BEC7D7]" />
            {weaponDef.shortName}
          </span>
        </div>
      </div>
    </div>
  );
});

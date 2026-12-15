import React from 'react';
import { RotateCcw, LayoutDashboard, Target, Zap, Clock, Trophy, Flame, Play, Activity, Cloud, HardDrive, RefreshCw, ArrowRight } from 'lucide-react';
import { SessionResult } from '../../types';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { InteractiveParticleObject } from '../../components/three/InteractiveParticleObject';
import { getModeDefinition, getCategoryDefinition } from '../../engine/modes';

interface ResultsScreenProps {
  result: SessionResult | null;
  bestScoreForMode?: number;
  isSyncing?: boolean;
  syncError?: string | null;
  playlistProgress?: {
    playlistName: string;
    nextModeName?: string;
    currentStep: number;
    totalSteps: number;
  } | null;
  onNextPlaylistStep?: () => void;
  onRetrySync?: () => void;
  onRetry: () => void;
  onReturnDashboard: () => void;
  onViewHistory: () => void;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  result,
  bestScoreForMode = 0,
  isSyncing = false,
  syncError = null,
  playlistProgress = null,
  onNextPlaylistStep,
  onRetrySync,
  onRetry,
  onReturnDashboard,
  onViewHistory,
}) => {
  if (!result) {
    return (
      <div className="max-w-md mx-auto text-center py-20 space-y-5 animate-fade-in">
        <div className="w-16 h-16 rounded-lg bg-[#0a0b0e]/60 border border-[#35383E] flex items-center justify-center mx-auto text-console-cyan shadow-[0_0_20px_rgba(0,240,255,0.16)]">
          <Trophy className="w-8 h-8 symbol-active-float" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-display font-extrabold uppercase title-chrome">
            No Recent Performance Debrief
          </h2>
          <p className="text-xs text-[#9FA4AE]">
            Launch a training run in the arena to generate live performance statistics.
          </p>
        </div>
        <Button
          variant="primary"
          size="lg"
          icon={<Play className="w-4 h-4 fill-current" />}
          onClick={onReturnDashboard}
        >
          Go to Dashboard
        </Button>
      </div>
    );
  }

  const modeDef = getModeDefinition(result.config.mode);
  const categoryDef = getCategoryDefinition(result.category ?? modeDef.category);
  const metrics = result.modeMetrics ?? {};
  const isPersonalBest = result.score > 0 && result.score >= bestScoreForMode;

  const getRankBadge = (acc: number) => {
    if (acc >= 95) return { label: 'GODLIKE // S-TIER', variant: 'cyan' as const };
    if (acc >= 88) return { label: 'MASTER // A-TIER', variant: 'emerald' as const };
    if (acc >= 72) return { label: 'ELITE // B-TIER', variant: 'amber' as const };
    return { label: 'DRILL // C-TIER', variant: 'neutral' as const };
  };

  const rank = getRankBadge(result.accuracy);

  // Build category-specific secondary analytics
  const modeSpecificCards: { label: string; value: string; sub: string; color?: string }[] = [];
  if (categoryDef.id === 'flick') {
    modeSpecificCards.push(
      {
        label: 'Avg Hit Split',
        value: metrics.avgTimeBetweenHitsMs ? `${metrics.avgTimeBetweenHitsMs}ms` : '---',
        sub: 'Time between hits',
      },
      {
        label: 'Total Shots',
        value: String(result.totalShots),
        sub: 'Trigger clicks',
      }
    );
  } else if (categoryDef.id === 'tracking') {
    modeSpecificCards.push(
      {
        label: 'Time On Target',
        value: metrics.trackingTimeSec !== undefined ? `${metrics.trackingTimeSec}s` : '---',
        sub: `Out of ${result.config.duration}s`,
        color: 'text-brand-emerald',
      },
      {
        label: 'Tracking Accuracy',
        value: `${metrics.trackingAccuracy ?? result.accuracy}%`,
        sub: 'Crosshair alignment',
      }
    );
  } else if (categoryDef.id === 'switching') {
    modeSpecificCards.push(
      {
        label: 'Avg Switch Time',
        value: metrics.avgTimeBetweenHitsMs ? `${metrics.avgTimeBetweenHitsMs}ms` : '---',
        sub: 'Transfer cadence',
      },
      {
        label: 'Wrong Selections',
        value: String(metrics.wrongSelections ?? 0),
        sub: 'Order / priority errors',
        color: (metrics.wrongSelections ?? 0) > 0 ? 'text-brand-rose' : 'text-brand-emerald',
      }
    );
  } else if (categoryDef.id === 'reaction') {
    modeSpecificCards.push(
      {
        label: 'Fastest Reaction',
        value: metrics.fastestReactionMs ? `${metrics.fastestReactionMs}ms` : '---',
        sub: 'Peak response speed',
      },
      {
        label: 'Missed Windows',
        value: String(metrics.missedOpportunities ?? 0),
        sub: 'Expired targets',
        color: (metrics.missedOpportunities ?? 0) > 0 ? 'text-brand-rose' : 'text-brand-emerald',
      }
    );
  } else if (categoryDef.id === 'survival') {
    modeSpecificCards.push(
      {
        label: 'Targets Escaped',
        value: String(metrics.targetsEscaped ?? 0),
        sub: 'Breached / out of bounds',
        color: (metrics.targetsEscaped ?? 0) > 0 ? 'text-brand-rose' : 'text-brand-emerald',
      },
      {
        label: 'Peak Intensity',
        value: `${metrics.peakDifficulty ?? 1}x`,
        sub: 'Max wave speed',
      }
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in py-4">
      {/* Top Banner */}
      <div className="text-center space-y-3">
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <Badge variant={rank.variant} size="md" pulse>
            {rank.label}
          </Badge>
          {isPersonalBest && (
            <Badge variant="emerald" size="md">
              PERSONAL BEST
            </Badge>
          )}
          <span className="text-xs font-mono text-[#9FA4AE]">
            {categoryDef.label.toUpperCase()}
          </span>
        </div>
        <h1 className={`text-3xl sm:text-5xl font-display font-extrabold tracking-wider uppercase ${isPersonalBest ? 'title-emerald-chrome' : 'title-cyan-chrome'}`}>
          {modeDef.name} Debrief
        </h1>
        <p className="text-xs text-[#9FA4AE] font-mono">
          Session #{result.id.substring(0, 10)} &bull; {result.config.duration}s Drill &bull; {(result.difficulty ?? result.config.difficulty ?? 'standard').toUpperCase()} &bull; {result.config.targetShape.toUpperCase()} ({result.config.targetSize})
          {result.isBenchmark ? ' • BENCHMARK' : ''}
        </p>

        {/* Cloud / Guest Storage Status Pill */}
        <div className="flex items-center justify-center gap-2 flex-wrap pt-0.5">
          {isSyncing ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-console-base border border-console-cyan/40 text-[10px] font-mono uppercase tracking-wider text-console-cyan">
              <RefreshCw className="w-3 h-3 animate-spin" />
              Syncing to Supabase...
            </span>
          ) : result.syncStatus === 'synced' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-console-base border border-brand-emerald/40 text-[10px] font-mono uppercase tracking-wider text-brand-emerald">
              <Cloud className="w-3 h-3" />
              Cloud Saved
            </span>
          ) : result.syncStatus === 'pending_retry' ? (
            <span className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded bg-brand-rose/10 border border-brand-rose/50 text-[10px] font-mono uppercase tracking-wider text-brand-rose">
              <span>{syncError ?? 'Cloud sync failed'}</span>
              {onRetrySync && (
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="text-console-cyan underline underline-offset-2 hover:text-console-bright cursor-pointer"
                >
                  Retry
                </button>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-console-base border border-console-raised text-[10px] font-mono uppercase tracking-wider text-console-text/80">
              <HardDrive className="w-3 h-3 text-console-muted" />
              Guest Local Run (Not Cloud Synced)
            </span>
          )}
        </div>
      </div>

      {/* Primary Score Highlight */}
      <div className="lab-panel relative rounded-lg bg-[#0a0b0e]/55 border border-[#35383E]/75 backdrop-blur-[3px] p-6 sm:p-8 overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex-1 text-center md:text-left">
            <div className="text-xs font-mono uppercase tracking-widest text-console-cyan/85 flex items-center justify-center md:justify-start gap-1.5 mb-1 font-semibold">
              <Trophy className="w-4 h-4 symbol-active-float text-console-cyan" /> TOTAL SCORE
            </div>
            <div className="text-5xl sm:text-7xl font-display font-extrabold title-chrome tracking-tight">
              {result.score.toLocaleString()}
            </div>
            <div className="text-xs font-mono text-[#9FA4AE] mt-2">
              {modeDef.isTracking
                ? `${metrics.trackingTimeSec ?? 0}s on target • ${result.hits} eliminations`
                : `${result.hits} targets eliminated • ${result.avgReactionTimeMs > 0 ? `${result.avgReactionTimeMs}ms average reaction` : 'Instant execution'}`}
            </div>
            {bestScoreForMode > 0 && (
              <div className="text-[11px] font-mono text-[#8F9196] mt-1">
                Mode Best: <span className="text-[#BEC7D7]">{bestScoreForMode.toLocaleString()}</span>
              </div>
            )}
          </div>

          <div className="w-48 h-44 sm:w-56 sm:h-48 shrink-0 rounded-lg bg-[#050608]/50 border border-[#35383E]/75 overflow-hidden">
            <InteractiveParticleObject
              variant="precision_target"
              scale={1.16}
              className="w-full h-full"
              hint="DRAG PRECISION CORE"
            />
          </div>
        </div>
      </div>

      {/* Core 4 Stat Breakdown Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="text-center py-1">
          <div className="flex items-center justify-center gap-1 text-[11px] font-mono uppercase text-[#9FA4AE] mb-1">
            <Target className="w-3.5 h-3.5 text-brand-emerald" /> {modeDef.isTracking ? 'TRACKING' : 'ACCURACY'}
          </div>
          <div
            className={`text-2xl sm:text-3xl font-display font-bold ${
              result.accuracy >= 88
                ? 'text-brand-emerald'
                : result.accuracy >= 70
                ? 'text-brand-amber'
                : 'text-brand-rose'
            }`}
          >
            {result.accuracy}%
          </div>
          <div className="text-[10px] font-mono text-[#9FA4AE] mt-1">
            {modeDef.isTracking
              ? `${metrics.trackingTimeSec ?? 0}s aligned`
              : `${result.hits} / ${result.totalShots} on target`}
          </div>
        </Card>

        <Card className="text-center py-1">
          <div className="flex items-center justify-center gap-1 text-[11px] font-mono uppercase text-[#9FA4AE] mb-1">
            <Clock className="w-3.5 h-3.5 text-[#BEC7D7]" /> REACTION TIME
          </div>
          <div className="text-2xl sm:text-3xl font-display font-bold text-[#BEC7D7]">
            {result.avgReactionTimeMs > 0 ? `${result.avgReactionTimeMs}ms` : '---'}
          </div>
          <div className="text-[10px] font-mono text-[#9FA4AE] mt-1">
            Average time to hit
          </div>
        </Card>

        <Card className="text-center py-1">
          <div className="flex items-center justify-center gap-1 text-[11px] font-mono uppercase text-[#9FA4AE] mb-1">
            <Zap className="w-3.5 h-3.5 text-brand-amber" /> {modeDef.isTracking ? 'ELIMINATIONS' : 'TARGETS HIT'}
          </div>
          <div className="text-2xl sm:text-3xl font-display font-bold text-[#E4E2E3]">
            {result.hits}
          </div>
          <div className="text-[10px] font-mono text-[#9FA4AE] mt-1">
            Clean eliminations
          </div>
        </Card>

        <Card className="text-center py-1">
          <div className="flex items-center justify-center gap-1 text-[11px] font-mono uppercase text-[#9FA4AE] mb-1">
            <Flame className="w-3.5 h-3.5 text-brand-rose" /> MISSES
          </div>
          <div className="text-2xl sm:text-3xl font-display font-bold text-brand-rose">
            {result.misses}
          </div>
          <div className="text-[10px] font-mono text-[#9FA4AE] mt-1">
            Off-target / missed
          </div>
        </Card>
      </div>

      {/* Category-Specific Mode Analytics */}
      {modeSpecificCards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {modeSpecificCards.map((m) => (
            <Card key={m.label} className="py-1">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase text-[#9FA4AE]">
                    <Activity className="w-3.5 h-3.5 text-[#BEC7D7]" />
                    <span>{m.label}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#8F9196] mt-0.5">{m.sub}</div>
                </div>
                <div className={`text-2xl font-display font-bold ${m.color ?? 'text-[#E4E2E3]'}`}>
                  {m.value}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Extended Telemetry Strip (Streak / Overflick / Smoothness) */}
      {(metrics.peakStreak ||
        metrics.meanErrorUnits ||
        metrics.decoyHits ||
        metrics.trackingBreaks !== undefined) && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {metrics.peakStreak !== undefined && (
            <div className="p-3 rounded-lg bg-[#0a0b0e]/65 border border-[#35383E]/70">
              <div className="text-[10px] font-mono uppercase text-[#9FA4AE]">Peak Streak</div>
              <div className="text-lg font-display font-bold text-console-cyan mt-0.5">
                {metrics.peakStreak}
                {metrics.maxComboMultiplier && metrics.maxComboMultiplier > 1
                  ? ` (${metrics.maxComboMultiplier}×)`
                  : ''}
              </div>
            </div>
          )}
          {metrics.meanErrorUnits !== undefined && metrics.meanErrorUnits > 0 && (
            <div className="p-3 rounded-lg bg-[#0a0b0e]/65 border border-[#35383E]/70">
              <div className="text-[10px] font-mono uppercase text-[#9FA4AE]">Mean Aim Error</div>
              <div className="text-lg font-display font-bold text-[#E4E2E3] mt-0.5">
                {metrics.meanErrorUnits.toFixed(3)} NDC
              </div>
            </div>
          )}
          {metrics.overflickRatio !== undefined && metrics.overflickRatio > 0 && (
            <div className="p-3 rounded-lg bg-[#0a0b0e]/65 border border-[#35383E]/70">
              <div className="text-[10px] font-mono uppercase text-[#9FA4AE]">Overflick Share</div>
              <div className="text-lg font-display font-bold text-brand-amber mt-0.5">
                {Math.round(metrics.overflickRatio * 100)}%
              </div>
            </div>
          )}
          {metrics.decoyHits !== undefined && metrics.decoyHits > 0 && (
            <div className="p-3 rounded-lg bg-[#0a0b0e]/65 border border-[#35383E]/70">
              <div className="text-[10px] font-mono uppercase text-[#9FA4AE]">Decoy Hits</div>
              <div className="text-lg font-display font-bold text-brand-rose mt-0.5">
                {metrics.decoyHits}
              </div>
            </div>
          )}
          {metrics.trackingBreaks !== undefined && (
            <div className="p-3 rounded-lg bg-[#0a0b0e]/65 border border-[#35383E]/70">
              <div className="text-[10px] font-mono uppercase text-[#9FA4AE]">Tracking Breaks</div>
              <div className="text-lg font-display font-bold text-[#E4E2E3] mt-0.5">
                {metrics.trackingBreaks}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Action Footer Buttons */}
      <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
        {playlistProgress && playlistProgress.nextModeName && onNextPlaylistStep && (
          <Button
            variant="primary"
            size="lg"
            icon={<ArrowRight className="w-5 h-5" />}
            iconPosition="right"
            onClick={onNextPlaylistStep}
            className="w-full sm:w-auto"
          >
            Next ({playlistProgress.currentStep + 1}/{playlistProgress.totalSteps}): {playlistProgress.nextModeName}
          </Button>
        )}
        <Button
          variant={playlistProgress?.nextModeName ? 'secondary' : 'primary'}
          size="lg"
          icon={<RotateCcw className="w-5 h-5" />}
          onClick={onRetry}
          className="w-full sm:w-auto"
        >
          Retry Session
        </Button>
        <Button
          variant="secondary"
          size="lg"
          icon={<LayoutDashboard className="w-5 h-5" />}
          onClick={onReturnDashboard}
          className="w-full sm:w-auto"
        >
          Return to Dashboard
        </Button>
        <Button
          variant="outline"
          size="lg"
          onClick={onViewHistory}
          className="w-full sm:w-auto"
        >
          View History
        </Button>
      </div>
    </div>
  );
};

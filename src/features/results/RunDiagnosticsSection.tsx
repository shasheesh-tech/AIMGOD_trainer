import React from 'react';
import { BookOpen, Moon, Sparkles } from 'lucide-react';
import type { SessionCoachSummary } from '../../engine/coach/insightEngine';
import type { CoachServiceResponse } from '../../services/coachService';
import type { SessionResult } from '../../types';
import { Button } from '../../components/ui/Button';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { BracketChip } from '../../components/ui/BracketChip';

interface RunDiagnosticsSectionProps {
  result: SessionResult;
  metricsVersionLabel: string;
  coachSummary: SessionCoachSummary;
  enhancedState: CoachServiceResponse | null;
  isEnhancing: boolean;
  restingBanner: string | null;
  onEnhanceBriefing: () => void;
}

/**
 * Analytical Diagnostics & Mechanics Reference Cues relocated cleanly into the Analysis tab
 * so the AI Coach tab remains an uncluttered personal assistant workspace.
 */
export const RunDiagnosticsSection: React.FC<RunDiagnosticsSectionProps> = ({
  result,
  metricsVersionLabel,
  coachSummary,
  enhancedState,
  isEnhancing,
  restingBanner,
  onEnhanceBriefing,
}) => {
  const cm = result.computedMetrics;
  const leadFocus =
    coachSummary.insights.find((n) => n.kind === 'focus') ?? coachSummary.insights[0];

  const evidenceChips = [
    {
      label: 'Pace',
      value: `${(cm?.hitsPerSec ?? result.hits / Math.max(1, result.config.duration)).toFixed(2)} hits/s`,
    },
    { label: 'Accuracy', value: `${(cm?.accuracyPct ?? result.accuracy).toFixed(1)}%` },
    ...(cm?.overflickRatePct !== null && cm?.overflickRatePct !== undefined
      ? [{ label: 'Overflicks', value: `${cm.overflickRatePct.toFixed(0)}%` }]
      : []),
    ...(cm?.onTargetPct !== null && cm?.onTargetPct !== undefined
      ? [{ label: 'On-Target', value: `${cm.onTargetPct.toFixed(1)}%` }]
      : []),
    ...(cm?.reactionTimeMs !== null && cm?.reactionTimeMs !== undefined
      ? [{ label: 'Move React', value: `${cm.reactionTimeMs}ms` }]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* 1. Performance Diagnostics & AI Briefing Synthesis */}
      <InstrumentPanel variant="surface" className="overflow-hidden">
        <SectionHeader
          eyebrow="Performance Diagnostics"
          title={leadFocus ? leadFocus.title : 'Session Telemetry Diagnostics'}
          description={leadFocus?.detail}
          statusLabel="METRICS"
          statusValue={metricsVersionLabel}
          ruler
          headerAction={
            <Button
              variant={enhancedState && !enhancedState.fallbackUsed ? 'secondary' : 'primary'}
              size="sm"
              disabled={isEnhancing}
              icon={<Sparkles className="w-3.5 h-3.5" />}
              onClick={onEnhanceBriefing}
            >
              {isEnhancing
                ? 'Analyzing...'
                : enhancedState
                  ? enhancedState.fallbackUsed
                    ? 'Deterministic Active'
                    : `Enhanced (${enhancedState.provider})`
                  : 'Enhance Briefing'}
            </Button>
          }
        />

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {evidenceChips.map((chip) => (
                <div
                  key={chip.label}
                  className="px-3 py-1 rounded-sm console-well flex items-center gap-2 text-xs font-mono"
                >
                  <span className="text-lab-label uppercase">{chip.label}</span>
                  <span className="text-lab-peak font-semibold tabular-nums">{chip.value}</span>
                </div>
              ))}
            </div>
            <BracketChip tone="neutral">Provisional Calibration</BracketChip>
          </div>

          <p className="text-[13px] font-sans text-lab-label leading-relaxed">
            {coachSummary.calibrationNotice}
          </p>

          {restingBanner && (
            <div className="rounded-sm bg-signal-warn-dim border border-[var(--signal-warn-border)] px-4 py-2.5 text-xs font-sans text-signal-warn flex items-center gap-2.5">
              <Moon className="w-4 h-4 shrink-0" />
              <span>{restingBanner}</span>
            </div>
          )}

          {enhancedState && (
            <div className="p-4 rounded-md bg-lab-recess border border-console-cyan/45 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono uppercase">
                <span className="text-console-cyan flex items-center gap-1.5 font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  {enhancedState.fallbackUsed
                    ? 'Validated Fallback Synthesis'
                    : `AI Coach Synthesis (${enhancedState.provider} / ${enhancedState.model})`}
                </span>
                <span className="text-lab-label">
                  {enhancedState.cached
                    ? 'Cached (0 tokens)'
                    : enhancedState.fallbackReason
                      ? `${enhancedState.payloadHash} · ${enhancedState.fallbackReason}`
                      : `Hash ${enhancedState.payloadHash}`}
                </span>
              </div>
              <div className="text-base font-display font-bold uppercase tracking-wide text-lab-peak">
                {enhancedState.output.headline}
              </div>
              <p className="text-[13px] font-sans text-lab-ink leading-relaxed">
                {enhancedState.output.diagnosisSummary}
              </p>
              {enhancedState.output.actionCues.length > 0 && (
                <div className="pt-1 flex flex-wrap gap-2">
                  {enhancedState.output.actionCues.map((cue, idx) => (
                    <BracketChip key={idx} tone="cyan">
                      {cue}
                    </BracketChip>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {coachSummary.insights.map((note) => (
              <div
                key={note.id}
                className="p-4 rounded-md lab-surface-hairline flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-sans font-semibold text-lab-peak flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          note.kind === 'positive'
                            ? 'bg-console-cyan'
                            : note.kind === 'focus'
                              ? 'bg-signal-warn'
                              : 'bg-lab-muted'
                        }`}
                      />
                      <span>{note.title}</span>
                    </div>
                    {note.metricTag && (
                      <BracketChip tone={note.kind === 'focus' ? 'warn' : 'cyan'}>
                        {note.metricTag}
                      </BracketChip>
                    )}
                  </div>
                  <p className="text-[13px] font-sans text-lab-ink/85 leading-relaxed">
                    {note.detail}
                  </p>
                </div>
                {note.cue && (
                  <div className="text-xs font-mono text-console-cyan bg-lab-void border border-lab-rule rounded-sm px-3 py-2">
                    Cue: {note.cue}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </InstrumentPanel>

      {/* 2. Mechanics Reference Cues */}
      <InstrumentPanel variant="surface" className="p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-lab-peak font-semibold">
          <BookOpen className="w-4 h-4 text-console-cyan" />
          <span>Mechanics Reference Cues</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {coachSummary.matchedRules.map((rule) => (
            <div key={rule.id} className="p-3.5 rounded-sm console-well space-y-1.5">
              <div className="text-xs font-mono font-semibold text-lab-peak">{rule.title}</div>
              <p className="text-xs font-mono text-console-cyan">{rule.cue}</p>
              <p className="text-[13px] font-sans text-lab-label leading-snug">{rule.rationale}</p>
            </div>
          ))}
        </div>
      </InstrumentPanel>
    </div>
  );
};

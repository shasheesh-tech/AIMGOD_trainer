import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  MessageSquare,
  Moon,
  Play,
  Send,
  Sparkles,
  Target,
} from 'lucide-react';
import type { RollingBaselineResult } from '../../engine/baselines/computeBaselines';
import type { PlaylistStep, TrainingPlaylist } from '../../engine/playlists';
import type { SessionCoachSummary } from '../../engine/coach/insightEngine';
import type { PrescribedDrillSlot, PrescribedTrainingBlock } from '../../engine/coach/prescriptions';
import type { SkillProfileResult } from '../../engine/rating/skillProfile';
import type { RatingBreakdown, SessionResult } from '../../types';
import {
  CoachServiceResponse,
  loadSessionCoachMessages,
  requestAiCoachBriefingOrChat,
  saveLocalCoachMessages,
  StoredCoachChatEntry,
} from '../../services/coachService';
import { Button } from '../../components/ui/Button';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { SectionHeader } from '../../components/ui/SectionHeader';
import { BracketChip } from '../../components/ui/BracketChip';

interface CoachBriefingPanelProps {
  result: SessionResult;
  ratingBreakdown: RatingBreakdown;
  skillProfile: SkillProfileResult;
  baseline30d?: RollingBaselineResult | null;
  metricsVersionLabel: string;
  coachSummary: SessionCoachSummary;
  prescription: PrescribedTrainingBlock;
  onLaunchDrill?: (slot: PrescribedDrillSlot) => void;
  onStartPrescribedBlock?: (playlist: TrainingPlaylist, queue: PlaylistStep[]) => void;
}

const STARTER_PROMPTS = [
  'Why did my misses happen and how do I reduce them?',
  'Which drill in my prescribed block matters most right now?',
  'Should I speed up or focus on center confirmation next run?',
];

/**
 * Hero AI Coach Surface:
 * - Narrative diagnosis lead + evidence telemetry chips + prominent Enhance Briefing trigger.
 * - Actionable 3-drill prescription cards.
 * - Polished conversational Coach Chat dock with RLS disclosure & Gemini/Deterministic badges.
 */
export const CoachBriefingPanel: React.FC<CoachBriefingPanelProps> = ({
  result,
  ratingBreakdown,
  skillProfile,
  baseline30d,
  metricsVersionLabel,
  coachSummary,
  prescription,
  onLaunchDrill,
  onStartPrescribedBlock,
}) => {
  const [enhancedState, setEnhancedState] = useState<CoachServiceResponse | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false);

  const [chatMessages, setChatMessages] = useState<StoredCoachChatEntry[]>([]);
  const [runningSummary, setRunningSummary] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [restingBanner, setRestingBanner] = useState<string | null>(null);

  useEffect(() => {
    setEnhancedState(null);
    setRestingBanner(null);
    let mounted = true;
    void loadSessionCoachMessages(result.id).then(({ messages, runningSummary: sum }) => {
      if (!mounted) return;
      setChatMessages(messages);
      setRunningSummary(sum);
    });
    return () => {
      mounted = false;
    };
  }, [result.id]);

  const handleEnhanceBriefing = async () => {
    if (isEnhancing) return;
    setIsEnhancing(true);
    try {
      const res = await requestAiCoachBriefingOrChat({
        requestType: 'briefing',
        result,
        ratingBreakdown,
        coachSummary,
        prescription,
        skillProfile,
        baseline30d,
        runningSummary,
        recentMessages: chatMessages,
      });
      setEnhancedState(res);
      if (res.resting && res.restingMessage) {
        setRestingBanner(res.restingMessage);
      }
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleSendChat = async (questionOverride?: string) => {
    const q = (questionOverride ?? chatInput).trim();
    if (!q || isSendingChat) return;

    const userMsg: StoredCoachChatEntry = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: q,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    if (!questionOverride) setChatInput('');
    setIsSendingChat(true);

    try {
      const res = await requestAiCoachBriefingOrChat({
        requestType: 'chat',
        result,
        ratingBreakdown,
        coachSummary,
        prescription,
        skillProfile,
        baseline30d,
        runningSummary,
        recentMessages: chatMessages,
        userQuestion: q,
      });

      if (res.resting && res.restingMessage) {
        setRestingBanner(res.restingMessage);
      }

      const replyText =
        res.output.reply ??
        res.output.diagnosisSummary ??
        'Ask any question about your session telemetry or next drill.';
      const nextSummary = res.output.runningSummaryUpdate ?? runningSummary;
      const assistantMsg: StoredCoachChatEntry = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: replyText,
        provider: res.fallbackUsed ? 'deterministic' : res.provider,
        fallbackReason: res.fallbackReason,
        createdAt: new Date().toISOString(),
      };
      const finalMsgs = [...nextHistory, assistantMsg];
      setChatMessages(finalMsgs);
      setRunningSummary(nextSummary);
      saveLocalCoachMessages(result.id, finalMsgs, nextSummary);
    } finally {
      setIsSendingChat(false);
    }
  };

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
    <div className="space-y-5">
      {/* 1. HERO NARRATIVE BRIEFING + LAZY AI ENHANCE */}
      <InstrumentPanel variant="hero" className="overflow-hidden">
        <SectionHeader
          index="COACH"
          eyebrow="Performance Diagnostics"
          title={leadFocus ? leadFocus.title : 'Session Telemetry Briefing'}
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
              onClick={() => void handleEnhanceBriefing()}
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
          {/* Evidence chips + calibration note */}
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

          {/* AI Enhanced Synthesis Panel */}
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

          {/* Diagnostic Observation Grid */}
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

      {/* 2. PRESCRIBED 3-DRILL ACTION CARDS */}
      <InstrumentPanel variant="surface" className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lab-rule pb-3">
          <div className="space-y-0.5">
            <div className="text-xs font-mono uppercase tracking-wider text-lab-peak font-semibold flex items-center gap-2">
              <Target className="w-4 h-4 text-console-cyan" />
              {prescription.headline}
            </div>
            <p className="text-[13px] font-sans text-lab-label">{prescription.rationale}</p>
          </div>
          {onStartPrescribedBlock && (
            <Button
              variant="primary"
              size="sm"
              icon={<Play className="w-3.5 h-3.5 fill-current" />}
              onClick={() => onStartPrescribedBlock(prescription.playlist, prescription.queue)}
            >
              Start Prescribed Block (3 Drills)
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {prescription.slots.map((slot) => (
            <div
              key={slot.slotIndex}
              className="p-4 rounded-md console-well flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase">
                  <span className="text-console-cyan font-semibold">
                    0{slot.slotIndex} / {slot.role}
                  </span>
                  <span className="text-lab-label tabular-nums">
                    {slot.duration}s &bull; {slot.difficulty}
                  </span>
                </div>
                <div className="text-base font-display font-bold uppercase text-lab-peak">
                  {slot.modeName}
                </div>
                <p className="text-[13px] font-sans text-lab-ink/85 leading-snug">
                  {slot.reason}
                </p>
                <div className="text-xs font-mono text-lab-label pt-2 border-t border-lab-rule">
                  Goal: <span className="text-lab-ink">{slot.focusGoal}</span>
                </div>
              </div>

              {onLaunchDrill && (
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  icon={<Play className="w-3.5 h-3.5" />}
                  onClick={() => onLaunchDrill(slot)}
                >
                  Launch {slot.modeName}
                </Button>
              )}
            </div>
          ))}
        </div>
      </InstrumentPanel>

      {/* 3. INTERACTIVE COACH CHAT DOCK */}
      <InstrumentPanel variant="surface" className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-lab-rule pb-3">
          <span className="text-xs font-mono uppercase tracking-wider text-lab-peak font-semibold flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-console-cyan" />
            Ask Aim Coach About This Run
          </span>
          <span className="text-[11px] font-mono text-lab-label">
            Messages are user-isolated via Supabase Row-Level Security (not client-encrypted)
          </span>
        </div>

        {chatMessages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void handleSendChat(prompt)}
                className="px-3 py-1.5 rounded-sm bg-lab-void border border-lab-rule hover:border-console-cyan text-xs font-sans text-lab-ink hover:text-console-cyan cursor-pointer transition-colors console-focus"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {chatMessages.length > 0 && (
          <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`p-3.5 rounded-md ${
                  msg.role === 'user'
                    ? 'bg-lab-chassis border border-lab-bevel text-lab-peak ml-6 sm:ml-12'
                    : 'bg-lab-void border border-lab-rule text-lab-ink mr-6 sm:mr-12'
                }`}
              >
                <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label mb-1 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    {msg.role === 'assistant' && <Bot className="w-3.5 h-3.5 text-console-cyan" />}
                    {msg.role === 'user' ? 'You' : 'Aim Coach'}
                  </span>
                  {msg.provider && (
                    <span
                      className={
                        msg.provider !== 'deterministic' ? 'text-console-cyan' : 'text-signal-warn'
                      }
                    >
                      {msg.provider}
                      {msg.fallbackReason ? ` (${msg.fallbackReason})` : ''}
                    </span>
                  )}
                </div>
                <p className="text-[13px] font-sans leading-relaxed">{msg.content}</p>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSendChat();
          }}
          className="flex items-center gap-2.5"
        >
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            maxLength={400}
            aria-label="Ask Aim Coach a question"
            placeholder="Ask about your speed/accuracy tradeoff, misses, sensitivity, or next drill..."
            className="flex-1 bg-lab-void border border-lab-bevel focus:border-console-cyan rounded-sm px-3.5 py-2.5 text-[13px] font-sans text-lab-peak placeholder-lab-muted outline-none"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={isSendingChat || !chatInput.trim()}
            icon={<Send className="w-3.5 h-3.5" />}
          >
            {isSendingChat ? 'Sending...' : 'Ask'}
          </Button>
        </form>
      </InstrumentPanel>

      {/* 4. MECHANICS REFERENCE CUES */}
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

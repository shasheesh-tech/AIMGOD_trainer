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
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';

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

  return (
    <div className="space-y-4">
      {/* 1. Deterministic Diagnostics + Lazy Enhance Action */}
      <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2129] pb-3">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#22D3EE]" />
            <div>
              <h2 className="text-xs font-mono uppercase tracking-wider text-white">
                Deterministic Diagnostics Briefing
              </h2>
              <p className="text-[10px] font-mono text-[#6B6B6B]">
                Rule-based telemetry analysis renders immediately. Enhance lazily with your configured AI provider when needed.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#14161B] border border-[#333333] text-[10px] font-mono uppercase text-[#9FA4AE]">
              Metrics {metricsVersionLabel}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={isEnhancing}
              icon={<Sparkles className="w-3.5 h-3.5 text-[#22D3EE]" />}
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
          </div>
        </div>

        <div className="rounded bg-[#14161B] border border-[#262932] px-3.5 py-2 text-[11px] font-mono text-[#9FA4AE]">
          {coachSummary.calibrationNotice}
        </div>

        {restingBanner && (
          <div className="rounded bg-[#14161B] border border-amber-500/40 px-3.5 py-2 text-[11px] font-mono text-amber-300 flex items-center gap-2">
            <Moon className="w-3.5 h-3.5 shrink-0" />
            <span>{restingBanner}</span>
          </div>
        )}

        {/* AI Enhanced Summary Box (rendered only after user clicks Enhance) */}
        {enhancedState && (
          <div className="p-3.5 rounded-lg bg-[#14161B] border border-[#22D3EE]/40 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase">
              <span className="text-[#22D3EE] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {enhancedState.fallbackUsed
                  ? 'Validated Fallback Synthesis'
                  : `AI Coach Synthesis (${enhancedState.provider} / ${enhancedState.model})`}
              </span>
              <span className="text-[#6B6B6B]">
                {enhancedState.cached
                  ? 'Cached (0 tokens)'
                  : enhancedState.fallbackReason
                    ? `${enhancedState.payloadHash} · ${enhancedState.fallbackReason}`
                    : `Hash ${enhancedState.payloadHash}`}
              </span>
            </div>
            <div className="text-xs font-mono font-semibold text-white">
              {enhancedState.output.headline}
            </div>
            <p className="text-[11px] font-mono text-[#D9D9D9] leading-relaxed">
              {enhancedState.output.diagnosisSummary}
            </p>
            {enhancedState.output.actionCues.length > 0 && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {enhancedState.output.actionCues.map((cue, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-1 rounded bg-[#0B0B0B] border border-[#262932] text-[10px] font-mono text-[#22D3EE]"
                  >
                    {cue}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {coachSummary.insights.map((note) => (
            <div
              key={note.id}
              className="p-3.5 rounded-lg bg-[#14161B] border border-[#262932] flex flex-col justify-between space-y-2"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-mono font-semibold text-white flex items-center gap-2">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        note.kind === 'positive'
                          ? 'bg-[#22D3EE]'
                          : note.kind === 'focus'
                            ? 'bg-amber-400'
                            : 'bg-[#6B6B6B]'
                      }`}
                    />
                    {note.title}
                  </div>
                  {note.metricTag && (
                    <span className="px-1.5 py-0.5 rounded bg-[#0B0B0B] border border-[#262932] text-[10px] font-mono text-[#22D3EE] shrink-0">
                      {note.metricTag}
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono text-[#9FA4AE] leading-relaxed">
                  {note.detail}
                </p>
              </div>
              {note.cue && (
                <div className="text-[10px] font-mono text-[#D9D9D9] bg-[#0B0B0B] border border-[#22252D] rounded px-2.5 py-1.5">
                  Cue: {note.cue}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* 2. Personalized 3-Drill Prescribed Practice Block */}
      <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2129] pb-3">
          <div>
            <div className="text-xs font-mono uppercase tracking-wider text-white flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#22D3EE]" />
              {prescription.headline}
            </div>
            <p className="text-[11px] font-mono text-[#9FA4AE] mt-0.5">
              {prescription.rationale}
            </p>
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {prescription.slots.map((slot) => (
            <div
              key={slot.slotIndex}
              className="p-3.5 rounded-lg bg-[#14161B] border border-[#262932] flex flex-col justify-between space-y-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase">
                  <span className="text-[#22D3EE]">
                    0{slot.slotIndex} / {slot.role}
                  </span>
                  <span className="text-[#6B6B6B]">
                    {slot.duration}s • {slot.difficulty}
                  </span>
                </div>
                <div className="text-sm font-display font-bold uppercase text-white">
                  {slot.modeName}
                </div>
                <p className="text-[11px] font-mono text-[#9FA4AE] leading-snug">
                  {slot.reason}
                </p>
                <div className="text-[10px] font-mono text-[#D9D9D9] pt-1 border-t border-[#1E2129]">
                  Goal: {slot.focusGoal}
                </div>
              </div>

              {onLaunchDrill && (
                <button
                  type="button"
                  onClick={() => onLaunchDrill(slot)}
                  className="w-full py-1.5 px-2.5 rounded bg-[#0B0B0B] border border-[#333333] hover:border-[#22D3EE] text-[11px] font-mono uppercase text-[#D9D9D9] hover:text-[#22D3EE] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  Launch {slot.modeName}
                </button>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* 3. Interactive AI Coach Chat (Lazy, Grounded, RLS-Isolated in Supabase) */}
      <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2129] pb-2.5">
          <span className="text-[11px] font-mono uppercase tracking-wider text-white flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-[#22D3EE]" />
            Ask Aim Coach About This Run
          </span>
          <span className="text-[10px] font-mono text-[#6B6B6B]">
            Messages are user-isolated via Supabase Row-Level Security (not client-encrypted)
          </span>
        </div>

        {/* Starter Prompts */}
        {chatMessages.length === 0 && (
          <div className="flex flex-wrap gap-1.5">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void handleSendChat(prompt)}
                className="px-2.5 py-1 rounded bg-[#14161B] border border-[#262932] hover:border-[#22D3EE] text-[10px] font-mono text-[#D9D9D9] hover:text-[#22D3EE] cursor-pointer transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Chat Thread */}
        {chatMessages.length > 0 && (
          <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`p-2.5 rounded text-[11px] font-mono ${
                  msg.role === 'user'
                    ? 'bg-[#1A1A1A] border border-[#333333] text-white ml-8'
                    : 'bg-[#14161B] border border-[#262932] text-[#D9D9D9] mr-8'
                }`}
              >
                <div className="text-[9px] uppercase tracking-wider text-[#6B6B6B] mb-0.5 flex items-center justify-between">
                  <span>{msg.role === 'user' ? 'You' : 'Aim Coach'}</span>
                  {msg.provider && (
                    <span className={msg.provider !== 'deterministic' ? 'text-[#22D3EE]' : 'text-amber-300/80'}>
                      {msg.provider}
                      {msg.fallbackReason ? ` (${msg.fallbackReason})` : ''}
                    </span>
                  )}
                </div>
                <p className="leading-relaxed">{msg.content}</p>
              </div>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSendChat();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            maxLength={400}
            placeholder="Ask about your speed/accuracy tradeoff, misses, or next drill..."
            className="flex-1 bg-[#14161B] border border-[#333333] focus:border-[#22D3EE] rounded px-3 py-2 text-xs font-mono text-white placeholder-[#6B6B6B] outline-none"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isSendingChat || !chatInput.trim()}
            icon={<Send className="w-3.5 h-3.5" />}
          >
            {isSendingChat ? 'Sending...' : 'Ask'}
          </Button>
        </form>
      </Card>

      {/* 4. Matched Knowledge Rules */}
      <Card className="bg-[#0B0B0B]/85 border-[#262932] space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-mono uppercase tracking-wider text-white flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-[#22D3EE]" />
            Mechanics Reference Cues
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {coachSummary.matchedRules.map((rule) => (
            <div
              key={rule.id}
              className="p-3 rounded bg-[#14161B] border border-[#22252D] space-y-1"
            >
              <div className="text-[11px] font-mono font-semibold text-white">
                {rule.title}
              </div>
              <p className="text-[10px] font-mono text-[#22D3EE]">{rule.cue}</p>
              <p className="text-[10px] font-mono text-[#6B6B6B] leading-snug">
                {rule.rationale}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

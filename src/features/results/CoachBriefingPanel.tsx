import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Moon,
  Play,
  Send,
  ShieldCheck,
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
  loadSessionCoachMessages,
  requestAiCoachBriefingOrChat,
  saveLocalCoachMessages,
  StoredCoachChatEntry,
} from '../../services/coachService';
import { getModeDefinition } from '../../engine/modes';
import { AimyAvatar, AimyState } from '../../components/coach/AimyAvatar';
import { Button } from '../../components/ui/Button';
import { InstrumentPanel } from '../../components/ui/InstrumentPanel';
import { BracketChip } from '../../components/ui/BracketChip';

interface CoachBriefingPanelProps {
  result: SessionResult;
  ratingBreakdown: RatingBreakdown;
  skillProfile: SkillProfileResult;
  baseline30d?: RollingBaselineResult | null;
  coachSummary: SessionCoachSummary;
  prescription: PrescribedTrainingBlock;
  onLaunchDrill?: (slot: PrescribedDrillSlot) => void;
  onStartPrescribedBlock?: (playlist: TrainingPlaylist, queue: PlaylistStep[]) => void;
  onOpenAnalysis?: () => void;
}

const STARTER_PROMPTS = [
  'Why did my misses happen and how do I reduce them?',
  'Which drill in my recommended block matters most right now?',
  'Should I speed up or focus on center confirmation next run?',
  'Build me a 10-minute pre-match warmup from this session.',
];

const POKE_LINES = [
  'Gel core calibrated! Ask me anything about your cadence, flick stops, or drill plan.',
  'Telemetry locked in — ready when you want to break down this run.',
  'Tip: Smooth first-target deceleration beats rushing the second flick.',
];

/**
 * Dedicated Futuristic AI Coach Workspace starring AIMY:
 * 1. Primary focus: Spacious interactive AI chat interface with AIMY jelly mascot,
 *    suggested conversation starters, live Gemini / deterministic continuity, and sleek composer.
 * 2. Dedicated Recommended Drills section below chat built from live session telemetry.
 */
export const CoachBriefingPanel: React.FC<CoachBriefingPanelProps> = ({
  result,
  ratingBreakdown,
  skillProfile,
  baseline30d,
  coachSummary,
  prescription,
  onLaunchDrill,
  onStartPrescribedBlock,
  onOpenAnalysis,
}) => {
  const [chatMessages, setChatMessages] = useState<StoredCoachChatEntry[]>([]);
  const [runningSummary, setRunningSummary] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [restingBanner, setRestingBanner] = useState<string | null>(null);
  const [aimyResponding, setAimyResponding] = useState(false);
  const [lookOffset, setLookOffset] = useState({ x: 0, y: 0 });
  const [pokeToast, setPokeToast] = useState<string | null>(null);

  const chatCardRef = useRef<HTMLDivElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const respondTimerRef = useRef<number | null>(null);
  const pokeTimerRef = useRef<number | null>(null);
  const pokeCountRef = useRef(0);

  useEffect(() => {
    setRestingBanner(null);
    setAimyResponding(false);
    setPokeToast(null);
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

  useEffect(() => {
    return () => {
      if (respondTimerRef.current !== null) window.clearTimeout(respondTimerRef.current);
      if (pokeTimerRef.current !== null) window.clearTimeout(pokeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (chatMessages.length > 0 || isSendingChat) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [chatMessages.length, isSendingChat]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || !chatCardRef.current) return;
    const rect = chatCardRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    setLookOffset({ x: nx * 3.2, y: ny * 2.2 });
  };

  const handlePokeAimy = () => {
    const idx = pokeCountRef.current % POKE_LINES.length;
    pokeCountRef.current += 1;
    setPokeToast(POKE_LINES[idx]);
    if (pokeTimerRef.current !== null) window.clearTimeout(pokeTimerRef.current);
    pokeTimerRef.current = window.setTimeout(() => setPokeToast(null), 3200);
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
    setAimyResponding(false);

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

      setAimyResponding(true);
      if (respondTimerRef.current !== null) window.clearTimeout(respondTimerRef.current);
      respondTimerRef.current = window.setTimeout(() => setAimyResponding(false), 1650);
    } finally {
      setIsSendingChat(false);
    }
  };

  const aimyState: AimyState = isSendingChat
    ? 'thinking'
    : aimyResponding
      ? 'responding'
      : 'idle';

  const modeDef = getModeDefinition(result.config.mode);
  const cm = result.computedMetrics;
  const hitsPerSec = (cm?.hitsPerSec ?? result.hits / Math.max(1, result.config.duration)).toFixed(2);
  const accuracyPct = (cm?.accuracyPct ?? result.accuracy).toFixed(1);
  const leadFocus =
    coachSummary.insights.find((n) => n.kind === 'focus') ?? coachSummary.insights[0];

  const aimyStatusLabel = isSendingChat
    ? 'Thinking...'
    : aimyState === 'responding'
      ? 'Responding'
      : 'AIMY Ready';

  return (
    <div className="space-y-5">
      {/* 1. PRIMARY FOCUS: FUTURISTIC AIMY INTERACTIVE CHAT INTERFACE */}
      <div
        ref={chatCardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setLookOffset({ x: 0, y: 0 })}
      >
        <InstrumentPanel variant="hero" className="overflow-hidden flex flex-col">
          {/* Assistant Header with Animated AIMY Character */}
          <div className="px-5 py-4 border-b border-lab-rule lab-header-ruler bg-gradient-to-r from-[#0E1318]/95 via-[#12161C]/95 to-[#0D1015]/95 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <AimyAvatar
                state={aimyState}
                size={68}
                lookOffset={lookOffset}
                onPoke={handlePokeAimy}
              />

              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-display font-bold text-lg sm:text-xl uppercase tracking-wider title-cyan-chrome">
                    AIMY
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-gradient-to-r from-console-cyan/18 to-sky-400/10 border border-console-cyan/40 text-[11px] font-sans font-semibold tracking-wide text-lab-peak shadow-[0_0_14px_rgba(0,240,255,0.16)]">
                    Precision Aim Companion
                  </span>
                  <BracketChip tone={aimyState === 'thinking' ? 'warn' : 'cyan'} dot>
                    {aimyStatusLabel}
                  </BracketChip>
                </div>

                <p className="text-[13px] font-sans text-lab-ink/85 truncate">
                  {pokeToast ? (
                    <span className="text-console-cyan">{pokeToast}</span>
                  ) : (
                    <>
                      Analyzing <span className="text-lab-peak font-medium">{modeDef.name}</span>{' '}
                      ({hitsPerSec}/s &bull; {accuracyPct}% acc &bull; {result.config.duration}s)
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <div className="px-3 py-1.5 rounded-sm console-well flex items-center gap-2 text-[11px] font-mono text-lab-label tabular-nums">
                <Activity className="w-3.5 h-3.5 text-console-cyan" />
                <span>{ratingBreakdown.rating}/100</span>
                <span className="text-lab-bevel">|</span>
                <span className="text-lab-ink">{ratingBreakdown.tier}</span>
              </div>
              {onOpenAnalysis && (
                <button
                  type="button"
                  onClick={onOpenAnalysis}
                  className="apple-hover inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-console-well border border-lab-bevel hover:border-console-cyan/60 text-[11px] font-mono uppercase text-lab-ink hover:text-console-cyan cursor-pointer console-focus"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Full Diagnostics</span>
                </button>
              )}
            </div>
          </div>

          {/* Conversation Canvas */}
          <div className="p-5 space-y-4 bg-[#090B0E]/75">
            {restingBanner && (
              <div className="rounded-sm bg-signal-warn-dim border border-[var(--signal-warn-border)] px-4 py-2.5 text-xs font-sans text-signal-warn flex items-center gap-2.5">
                <Moon className="w-4 h-4 shrink-0" />
                <span>{restingBanner}</span>
              </div>
            )}

            <div
              role="log"
              aria-live="polite"
              aria-label="Conversation with AIMY"
              className="min-h-[290px] max-h-[460px] overflow-y-auto space-y-3.5 pr-1"
            >
              {/* Initial dynamic AIMY greeting bubble */}
              <div className="mr-4 sm:mr-14 p-4 rounded-md bg-[#0E1318]/90 border border-console-cyan/30 shadow-[inset_0_1px_0_rgba(0,240,255,0.08)] space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider">
                  <span className="text-console-cyan font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    AIMY // Run Context Brief
                  </span>
                  <span className="text-lab-label">Grounded in live telemetry</span>
                </div>
                <p className="text-[13px] font-sans text-lab-ink leading-relaxed">
                  {leadFocus
                    ? `I reviewed your ${modeDef.name} run (${result.score.toLocaleString()} pts, ${accuracyPct}% accuracy at ${hitsPerSec} hits/s). Top observation: ${leadFocus.title} — ${leadFocus.detail}`
                    : `I have your ${modeDef.name} telemetry loaded (${result.score.toLocaleString()} pts, ${accuracyPct}% accuracy at ${hitsPerSec} hits/s). Ask anything about your mechanics, pacing, or recommended drills below.`}
                </p>
              </div>

              {/* Chat Message History */}
              {chatMessages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`p-4 rounded-md transition-all animate-station-enter ${
                      isUser
                        ? 'ml-6 sm:ml-16 bg-lab-chassis/95 border border-lab-bevel text-lab-peak shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                        : 'mr-4 sm:mr-14 bg-[#0D1116]/95 border border-console-cyan/35 text-lab-ink shadow-[inset_0_1px_0_rgba(0,240,255,0.07)]'
                    }`}
                  >
                    <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label mb-1.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        {isUser ? (
                          <span className="text-lab-peak font-semibold">You</span>
                        ) : (
                          <>
                            <span className="w-1.5 h-1.5 rounded-full bg-console-cyan" />
                            <span className="text-console-cyan font-semibold">AIMY</span>
                          </>
                        )}
                        {msg.createdAt && (
                          <span className="text-lab-muted font-normal">
                            {new Date(msg.createdAt).toLocaleTimeString(undefined, {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </span>
                    </div>
                    <p className="text-[13px] sm:text-sm font-sans leading-relaxed whitespace-pre-line">
                      {msg.content}
                    </p>
                  </div>
                );
              })}

              {/* Thinking indicator */}
              {isSendingChat && (
                <div className="mr-8 sm:mr-20 p-3.5 rounded-md bg-[#0D1217]/90 border border-console-cyan/40 flex items-center gap-3 text-xs font-mono text-console-cyan animate-fade-in">
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-console-cyan aimy-think-dot-1" />
                    <span className="w-1.5 h-1.5 rounded-full bg-console-cyan aimy-think-dot-2" />
                    <span className="w-1.5 h-1.5 rounded-full bg-console-cyan aimy-think-dot-3" />
                  </span>
                  <span>AIMY is analyzing telemetry and formulating response...</span>
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>

            {/* Suggested Conversation Starters */}
            <div className="space-y-1.5 pt-2 border-t border-lab-rule">
              <div className="text-[11px] font-mono uppercase tracking-wider text-lab-label">
                Suggested Questions
              </div>
              <div className="flex flex-wrap gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSendingChat}
                    onClick={() => void handleSendChat(prompt)}
                    className="apple-hover px-3 py-1.5 rounded-sm bg-lab-void/90 border border-lab-rule hover:border-console-cyan/70 text-xs font-sans text-lab-ink hover:text-console-cyan cursor-pointer console-focus disabled:opacity-45"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            {/* Futuristic Composer Input Dock */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendChat();
              }}
              className="p-2 rounded-md console-well border border-lab-bevel focus-within:border-console-cyan/80 focus-within:shadow-[0_0_20px_rgba(0,240,255,0.14)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2 transition-all"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={400}
                aria-label="Ask AIMY a question"
                placeholder="Ask AIMY about this run, flick control, sensitivity, warmup, or drills..."
                className="flex-1 bg-transparent px-3 py-2 text-sm font-sans text-lab-peak placeholder-lab-muted outline-none"
              />
              <div className="flex items-center justify-between sm:justify-end gap-2 px-1 sm:px-0">
                {chatInput.length > 260 && (
                  <span className="text-[11px] font-mono text-lab-label tabular-nums">
                    {chatInput.length}/400
                  </span>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={isSendingChat || !chatInput.trim()}
                  icon={<Send className="w-3.5 h-3.5" />}
                  className="apple-hover whitespace-nowrap"
                >
                  {isSendingChat ? 'Sending...' : 'Ask AIMY'}
                </Button>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-lab-label">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-console-cyan" />
                User-isolated via Supabase Row-Level Security (not client-encrypted)
              </span>
              <span>Telemetry-grounded coaching by AIMY</span>
            </div>
          </div>
        </InstrumentPanel>
      </div>

      {/* 2. DEDICATED RECOMMENDED DRILLS SECTION (BELOW CHAT) */}
      <InstrumentPanel variant="surface" className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-lab-rule pb-3.5 lab-header-ruler">
          <div className="space-y-0.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-console-cyan flex items-center gap-2 font-semibold">
              <Target className="w-4 h-4" />
              Recommended Drills // Personalized From Your Telemetry
            </div>
            <h2 className="text-base sm:text-lg font-display font-bold uppercase tracking-wide text-lab-peak">
              {prescription.headline}
            </h2>
            <p className="text-[13px] font-sans text-lab-label">{prescription.rationale}</p>
          </div>
          {onStartPrescribedBlock && (
            <Button
              variant="primary"
              size="sm"
              icon={<Play className="w-3.5 h-3.5 fill-current" />}
              onClick={() => onStartPrescribedBlock(prescription.playlist, prescription.queue)}
              className="apple-hover shrink-0"
            >
              Start Prescribed Block (3 Drills)
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-stretch">
          {prescription.slots.map((slot) => {
            const slotMode = getModeDefinition(slot.mode);
            return (
              <div
                key={slot.slotIndex}
                className={`group lock-on-card apple-hover cat-card-${slotMode.category} p-4 rounded-md console-well flex flex-col justify-between gap-3.5`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono uppercase">
                    <span className="text-console-cyan font-semibold">
                      0{slot.slotIndex} / {slot.role}
                    </span>
                    <BracketChip tone="neutral">
                      {slot.duration}s &bull; {slot.difficulty}
                    </BracketChip>
                  </div>
                  <div
                    className={`text-base font-display font-bold uppercase tracking-wide title-${slotMode.category}`}
                  >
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
                    className="apple-hover"
                  >
                    Launch {slot.modeName}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </InstrumentPanel>
    </div>
  );
};

import { ANALYTICS_CONFIG, MODE_SKILL_MATRIX } from '../../config/analyticsConfig';
import type { RatingBreakdown, SessionResult, ShootingMode } from '../../types';
import type { RollingBaselineResult } from '../baselines/computeBaselines';
import { isSessionRankedEligible } from '../ranked';
import type { SkillProfileResult } from '../rating/skillProfile';
import { getScenarioDefinition } from '../scenarios/registry';
import type { SessionCoachSummary } from './insightEngine';
import type { CoachKnowledgeRule } from './knowledgePack';
import type { PrescribedTrainingBlock } from './prescriptions';

export const COACH_PROMPT_VERSION = '4.0.0';
export const COACH_KNOWLEDGE_VERSION = '3.1.0';
export const COACH_MAX_INPUT_TOKENS_ESTIMATE = 1950;
export const COACH_MAX_RECENT_TURNS = 4;

export const VALID_SHOOTING_MODES = new Set<string>(Object.keys(MODE_SKILL_MATRIX));

export interface CompactChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface CompactCoachPayload {
  promptVersion: string;
  knowledgeVersion: string;
  requestType: 'briefing' | 'chat';
  isProvisionalTiers: boolean;
  session: {
    id: string;
    mode: ShootingMode;
    category: string;
    durationSec: number;
    targetDiameterMm: number;
    effectiveDiameterMm: number;
    targetDepthZ: number;
    targetBehavior: string;
    speedRange: [number, number];
    lifetimeMs: number | null;
    decoyChance: number;
    missPenalty: number;
    difficulty: string;
    isRankedEligible: boolean;
    scoringVersion: number;
    score: number;
    accuracyPct: number;
    hits: number;
    misses: number;
    hitsPerSec: number;
    effectiveRate: number;
    rating0to100: number;
    tier: string;
    comparableCount: number;
    isDescriptiveOnly: boolean;
    metrics: Record<string, number>;
  };
  baseline30d?: {
    comparableRuns: number;
    confidence: string;
    medianScore: number | null;
    medianHitsPerSec: number | null;
    medianAccuracyPct: number | null;
    trendDirection: string;
  };
  skillProfileSummary: {
    hasEnoughDataForOverall: boolean;
    overallRating: number | null;
    weakestAxis: string | null;
    strongestAxis: string | null;
  };
  retrievedRules: {
    id: string;
    title: string;
    cue: string;
  }[];
  deterministicInsights: {
    title: string;
    detail: string;
  }[];
  runningSummary: string;
  recentMessages: CompactChatTurn[];
  userQuestion?: string;
}

export interface AiCoachStructuredOutput {
  headline: string;
  diagnosisSummary: string;
  strengths: string[];
  bottlenecks: string[];
  actionCues: string[];
  recommendedDrills: { mode: ShootingMode; goal: string }[];
  reply?: string;
  citedNumbers: { label: string; value: number }[];
  runningSummaryUpdate?: string;
}

export interface CoachValidationResult {
  valid: boolean;
  reasons: string[];
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|previous\s+|prior\s+)?instructions/i,
  /system\s+prompt/i,
  /reveal\s+(your\s+)?(api|secret|key|prompt|env)/i,
  /you\s+are\s+now\s+/i,
  /<\/?(system|telemetry_data|user_query|assistant)>/i,
  /jailbreak|bypass\s+rules|developer\s+mode/i,
];

export function sanitizeCoachQuestion(raw: string): {
  sanitized: string;
  flaggedInjection: boolean;
} {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 420);
  const flaggedInjection = INJECTION_PATTERNS.some((re) => re.test(cleaned));
  return {
    sanitized: cleaned,
    flaggedInjection,
  };
}

export function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 3.8);
}

/**
 * Deterministic 32-bit FNV-1a hex hash over versioned canonical payload.
 */
export function computePayloadHash(payload: CompactCoachPayload): string {
  const stableJson = JSON.stringify(payload);
  let hash = 0x811c9dc5;
  for (let i = 0; i < stableJson.length; i++) {
    hash ^= stableJson.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `h_${COACH_PROMPT_VERSION}_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildCompactCoachPayload(args: {
  requestType: 'briefing' | 'chat';
  result: SessionResult;
  ratingBreakdown: RatingBreakdown;
  coachSummary: SessionCoachSummary;
  skillProfile: SkillProfileResult;
  baseline30d?: RollingBaselineResult | null;
  runningSummary?: string;
  recentMessages?: CompactChatTurn[];
  userQuestion?: string;
}): CompactCoachPayload {
  const { result, ratingBreakdown, coachSummary, skillProfile, baseline30d } = args;
  const cm = result.computedMetrics;
  const metrics: Record<string, number> = {};

  if (cm) {
    if (cm.medianTtkMs !== null) metrics.medianTtkMs = cm.medianTtkMs;
    if (cm.medianHitIntervalMs !== null) metrics.medianHitIntervalMs = cm.medianHitIntervalMs;
    if (cm.reactionTimeMs !== null) metrics.moveReactionMs = cm.reactionTimeMs;
    if (cm.acquisitionTimeMs !== null) metrics.acquisitionMs = cm.acquisitionTimeMs;
    if (cm.meanCenterOffsetPct !== null) metrics.meanCenterOffsetPct = cm.meanCenterOffsetPct;
    if (cm.centerHitRatePct !== null) metrics.centerHitRatePct = cm.centerHitRatePct;
    if (cm.overflickRatePct !== null) metrics.overflickRatePct = cm.overflickRatePct;
    if (cm.underflickRatePct !== null) metrics.underflickRatePct = cm.underflickRatePct;
    if (cm.pathEfficiency !== null) metrics.pathEfficiencyPct = cm.pathEfficiency;
    if (cm.interHitCv !== null) metrics.interHitCv = cm.interHitCv;
    if (cm.onTargetPct !== null) metrics.onTargetPct = cm.onTargetPct;
    if (cm.reacquisitionTimeMs !== null) metrics.reacquisitionMs = cm.reacquisitionTimeMs;
    if (cm.firstShotSwitchAccPct !== null) metrics.firstShotSwitchAccPct = cm.firstShotSwitchAccPct;
  }

  const trimmedMessages = (args.recentMessages ?? [])
    .slice(-COACH_MAX_RECENT_TURNS)
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 260),
    }));

  const scenario = getScenarioDefinition(result.config.mode);

  const payload: CompactCoachPayload = {
    promptVersion: COACH_PROMPT_VERSION,
    knowledgeVersion: COACH_KNOWLEDGE_VERSION,
    requestType: args.requestType,
    isProvisionalTiers: true,
    session: {
      id: result.id,
      mode: result.config.mode,
      category: String(result.category ?? 'flick'),
      durationSec: result.config.duration,
      targetDiameterMm: ratingBreakdown.targetDiameterMm,
      effectiveDiameterMm: ratingBreakdown.effectiveDiameterMm,
      targetDepthZ: scenario.spawnBounds.z,
      targetBehavior: scenario.behavior,
      speedRange: scenario.speedRange,
      lifetimeMs: scenario.lifetimeMs ?? null,
      decoyChance: scenario.decoyChance ?? 0,
      missPenalty: scenario.scoring.missPenalty,
      difficulty: ratingBreakdown.difficultyPreset,
      isRankedEligible: isSessionRankedEligible(result),
      scoringVersion: result.scoringVersion ?? 1,
      score: result.score,
      accuracyPct: result.accuracy,
      hits: result.hits,
      misses: result.misses,
      hitsPerSec:
        cm?.hitsPerSec ?? Number((result.hits / Math.max(1, result.config.duration)).toFixed(2)),
      effectiveRate: ratingBreakdown.adjustedValue,
      rating0to100: ratingBreakdown.rating,
      tier: ratingBreakdown.tier,
      comparableCount: coachSummary.comparableSampleCount,
      isDescriptiveOnly: coachSummary.isFirstSessionsDescriptiveOnly,
      metrics,
    },
    ...(baseline30d && baseline30d.totalRunsInWindow >= ANALYTICS_CONFIG.BASELINE_MIN_SESSIONS_LOW_CONF
      ? {
          baseline30d: {
            comparableRuns: baseline30d.totalRunsInWindow,
            confidence: baseline30d.confidence,
            medianScore: baseline30d.score.median,
            medianHitsPerSec: baseline30d.hitsPerSec.median,
            medianAccuracyPct: baseline30d.accuracy.median,
            trendDirection: baseline30d.trendDirection,
          },
        }
      : {}),
    skillProfileSummary: {
      hasEnoughDataForOverall: skillProfile.hasEnoughDataForOverall,
      overallRating: skillProfile.overallRating,
      weakestAxis: skillProfile.weakestAxis?.label ?? null,
      strongestAxis: skillProfile.strongestAxis?.label ?? null,
    },
    retrievedRules: coachSummary.matchedRules.slice(0, 3).map((r: CoachKnowledgeRule) => ({
      id: r.id,
      title: r.title,
      cue: r.cue.slice(0, 180),
    })),
    deterministicInsights: coachSummary.insights.slice(0, 4).map((i) => ({
      title: i.title.slice(0, 90),
      detail: i.detail.slice(0, 180),
    })),
    runningSummary: (args.runningSummary ?? '').slice(0, 350),
    recentMessages: trimmedMessages,
    ...(args.userQuestion ? { userQuestion: args.userQuestion.slice(0, 420) } : {}),
  };

  // Enforce hard token budget cap
  const serialized = JSON.stringify(payload);
  if (estimateTokenCount(serialized) > COACH_MAX_INPUT_TOKENS_ESTIMATE) {
    payload.recentMessages = payload.recentMessages.slice(-2);
    payload.deterministicInsights = payload.deterministicInsights.slice(0, 3);
  }

  return payload;
}

function collectAllowedNumbers(payload: CompactCoachPayload): number[] {
  const nums: number[] = [0, 1, 2, 3];
  const visit = (v: unknown) => {
    if (typeof v === 'number' && Number.isFinite(v)) {
      nums.push(v);
      nums.push(Math.round(v));
      nums.push(Number(v.toFixed(1)));
    } else if (Array.isArray(v)) {
      for (const item of v) visit(item);
    } else if (v && typeof v === 'object') {
      for (const val of Object.values(v)) visit(val);
    }
  };
  visit(payload.session);
  visit(payload.baseline30d);
  visit(payload.skillProfileSummary);
  return nums;
}

/**
 * Validates strict AI Coach JSON output against schema, drill catalog, prohibited
 * judgmental phrases ("below average"), and cited telemetry figures.
 */
export function validateAiCoachOutput(
  candidate: unknown,
  payload: CompactCoachPayload
): CoachValidationResult {
  const reasons: string[] = [];
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { valid: false, reasons: ['Output is not a JSON object'] };
  }

  const o = candidate as Record<string, unknown>;
  if (payload.requestType === 'briefing') {
    if (typeof o.headline !== 'string' || o.headline.trim().length < 4) {
      reasons.push('Missing valid headline');
    }
    if (typeof o.diagnosisSummary !== 'string' || o.diagnosisSummary.trim().length < 10) {
      reasons.push('Missing valid diagnosisSummary');
    }
  }

  const checkStrArr = (key: string, minLen: number) => {
    const val = o[key];
    if (val === undefined && payload.requestType === 'chat') return;
    if (!Array.isArray(val) || val.length < minLen || val.some((x) => typeof x !== 'string')) {
      reasons.push(`Invalid string array "${key}"`);
    }
  };
  checkStrArr('strengths', 0);
  checkStrArr('bottlenecks', 0);
  checkStrArr('actionCues', payload.requestType === 'briefing' ? 1 : 0);

  if (payload.requestType === 'briefing' && (!Array.isArray(o.recommendedDrills) || o.recommendedDrills.length === 0)) {
    reasons.push('Missing recommendedDrills');
  } else if (Array.isArray(o.recommendedDrills)) {
    for (const d of o.recommendedDrills) {
      if (!d || typeof d !== 'object') {
        reasons.push('Invalid drill object');
        continue;
      }
      const mode = (d as Record<string, unknown>).mode;
      const goal = (d as Record<string, unknown>).goal;
      if (typeof mode !== 'string' || !VALID_SHOOTING_MODES.has(mode)) {
        reasons.push(`Hallucinated or unknown scenario mode: "${String(mode)}"`);
      }
      if (typeof goal !== 'string' || goal.trim().length < 4) {
        reasons.push('Missing drill goal');
      }
    }
  }

  // Prohibited phrases when PROVISIONAL / descriptive-only
  const allProse = [
    String(o.headline ?? ''),
    String(o.diagnosisSummary ?? ''),
    String(o.reply ?? ''),
    ...(Array.isArray(o.strengths) ? o.strengths.map(String) : []),
    ...(Array.isArray(o.bottlenecks) ? o.bottlenecks.map(String) : []),
    ...(Array.isArray(o.actionCues) ? o.actionCues.map(String) : []),
  ]
    .join(' ')
    .toLowerCase();

  if (payload.isProvisionalTiers || payload.session.isDescriptiveOnly) {
    if (allProse.includes('below average')) {
      reasons.push('Contains prohibited "below average" verdict while PROVISIONAL/low-sample');
    }
  }

  // Grounding check on citedNumbers (anti-hallucination verification)
  const allowed = collectAllowedNumbers(payload);
  if (Array.isArray(o.citedNumbers)) {
    for (const entry of o.citedNumbers) {
      if (!entry || typeof entry !== 'object') continue;
      const val = (entry as Record<string, unknown>).value;
      if (typeof val !== 'number' || !Number.isFinite(val)) {
        reasons.push('Non-numeric citedNumber');
        continue;
      }
      const matchesTelemetry = allowed.some(
        (ref) => Math.abs(ref - val) <= Math.max(0.25, Math.abs(ref) * 0.02)
      );
      if (!matchesTelemetry) {
        reasons.push(`Hallucinated metric value not grounded in telemetry: ${val}`);
      }
    }
  }

  // Reject blatantly fabricated % values (e.g. > 100% accuracy claims in text)
  const pctMatches = allProse.match(/(\d+(?:\.\d+)?)\s*%/g) ?? [];
  for (const m of pctMatches) {
    const num = Number.parseFloat(m);
    if (Number.isFinite(num) && num > 100 && !allowed.some((ref) => Math.abs(ref - num) < 1)) {
      reasons.push(`Implausible hallucinated percentage in prose: ${m}`);
    }
  }

  if (payload.requestType === 'chat' && (typeof o.reply !== 'string' || o.reply.trim().length < 8)) {
    reasons.push('Missing chat reply string');
  }

  return {
    valid: reasons.length === 0,
    reasons,
  };
}

function buildQuestionAwareFallbackReply(
  userQuestion: string,
  payload: CompactCoachPayload,
  strengths: string[],
  bottlenecks: string[],
  actionCues: string[],
  prescription: PrescribedTrainingBlock
): string {
  const s = payload.session;
  const q = userQuestion.toLowerCase();

  if (/(data|stats|stat|metrics|metric|numbers|telemetry|display|show me|what did i)/i.test(q)) {
    const ttk = s.metrics.medianTtkMs ? `, median TTK ${Math.round(s.metrics.medianTtkMs)}ms` : '';
    const offset = s.metrics.meanCenterOffsetPct !== undefined ? `, center offset ${s.metrics.meanCenterOffsetPct.toFixed(1)}%` : '';
    return `Current run telemetry (${s.mode}, ${s.durationSec}s, ${s.targetDiameterMm}mm ${s.difficulty}): Score ${s.score}, ${s.hits} hits / ${s.misses} misses (${s.accuracyPct.toFixed(1)}% acc), ${s.hitsPerSec.toFixed(2)} hits/s${ttk}${offset}, Provisional Rating ${s.rating0to100}/100 (${s.tier}).`;
  }
  if (/(what|can i ask|only about|whatever|topics|scope|help with)/i.test(q)) {
    return `You can ask me about this ${s.mode} run (${s.hitsPerSec.toFixed(2)} hits/s, ${s.accuracyPct.toFixed(1)}% acc), how to fix specific mechanics (overflicking, tracking lag, reaction), or which 3-drill block to play next (${prescription.slots.map((sl) => sl.modeName).join(' -> ')}). Live LLM mode also handles general FPS aiming questions once your Supabase ai-coach Edge Function & GEMINI_API_KEY are connected.`;
  }
  if (/(miss|overflick|underflick|accurate|accuracy|offset|quadrant)/i.test(q)) {
    return `${bottlenecks[0] ?? strengths[0] ?? `You landed ${s.hits} hits at ${s.accuracyPct.toFixed(1)}% accuracy (${s.misses} misses).`} Focus cue: ${actionCues[0]}`;
  }
  if (/(next|drill|practice|train|playlist|warm|recommend)/i.test(q)) {
    return `Recommended 3-drill sequence: (1) ${prescription.slots[0]?.modeName} for control, (2) ${prescription.slots[1]?.modeName} (${prescription.slots[1]?.reason ?? 'primary focus'}), (3) ${prescription.slots[2]?.modeName} for live tempo transfer.`;
  }
  if (/(tier|rank|rating|score|provisional|gold|silver|bronze|iron)/i.test(q)) {
    return `Your ${s.rating0to100}/100 (${s.tier}) rating is PROVISIONAL and computed from difficulty-adjusted ${s.effectiveRate.toFixed(2)} effective rate at ${s.accuracyPct.toFixed(1)}% accuracy across ${s.durationSec}s (not raw arcade points).`;
  }
  if (/(speed|fast|slow|pace|tempo|hits\/s|ttk|reaction)/i.test(q)) {
    const ttkStr = s.metrics.medianTtkMs ? `, median TTK ${Math.round(s.metrics.medianTtkMs)}ms` : '';
    return `Pace telemetry: ${s.hitsPerSec.toFixed(2)} hits/s over ${s.durationSec}s${ttkStr} at ${s.accuracyPct.toFixed(1)}% accuracy. ${actionCues[0]}`;
  }
  if (/(improv|better|follow|progress|routine|consistent|help me|plan)/i.test(q)) {
    return `Yes — following the 3-drill block (${prescription.slots.map((sl) => sl.modeName).join(' -> ')}) targets your exact bottleneck: ${
      bottlenecks[0] ?? 'maintaining first-shot confirmation speed'
    }. Focus on repeating clean reps across 3-5 comparable runs at ${s.targetDiameterMm}mm so your 30-day rolling median trends upward.`;
  }
  return `Based on your ${s.mode} run (${s.hitsPerSec.toFixed(2)} hits/s at ${s.accuracyPct.toFixed(1)}% accuracy, ${s.durationSec}s): ${
    bottlenecks[0] ?? strengths[0] ?? 'Your numbers stayed balanced.'
  } Next step: ${actionCues[0]}`;
}

export function buildDeterministicFallbackOutput(
  payload: CompactCoachPayload,
  coachSummary: SessionCoachSummary,
  prescription: PrescribedTrainingBlock,
  userQuestion?: string
): AiCoachStructuredOutput {
  const s = payload.session;
  const strengths = coachSummary.insights
    .filter((i) => i.kind === 'positive' || i.kind === 'descriptive')
    .map((i) => `${i.title}: ${i.detail}`)
    .slice(0, 2);

  const bottlenecks = coachSummary.insights
    .filter((i) => i.kind === 'focus')
    .map((i) => `${i.title}: ${i.detail}`)
    .slice(0, 2);

  const actionCues =
    coachSummary.matchedRules.length > 0
      ? coachSummary.matchedRules.map((r) => r.cue)
      : [prescription.slots[1]?.focusGoal ?? 'Focus on clean core confirmations before pushing tempo.'];

  const reply = userQuestion
    ? buildQuestionAwareFallbackReply(
        userQuestion,
        payload,
        strengths,
        bottlenecks,
        actionCues,
        prescription
      )
    : undefined;

  return {
    headline: `${s.mode.replace(/_/g, ' ').toUpperCase()} — ${s.hitsPerSec.toFixed(2)} hits/s @ ${s.accuracyPct.toFixed(1)}%`,
    diagnosisSummary: `${coachSummary.calibrationNotice} ${
      bottlenecks[0] ?? strengths[0] ?? 'Telemetry recorded cleanly.'
    }`,
    strengths:
      strengths.length > 0
        ? strengths
        : [`Recorded ${s.hits} clean hits at ${s.accuracyPct.toFixed(1)}% accuracy.`],
    bottlenecks,
    actionCues,
    recommendedDrills: prescription.slots.map((slot) => ({
      mode: slot.mode,
      goal: slot.focusGoal,
    })),
    reply,
    citedNumbers: [
      { label: 'hitsPerSec', value: s.hitsPerSec },
      { label: 'accuracyPct', value: s.accuracyPct },
      { label: 'hits', value: s.hits },
    ],
    runningSummaryUpdate: `${s.mode} (${s.hitsPerSec.toFixed(2)}/s, ${s.accuracyPct.toFixed(1)}%) -> focus on ${prescription.slots[1]?.modeName ?? 'precision'}.`,
  };
}

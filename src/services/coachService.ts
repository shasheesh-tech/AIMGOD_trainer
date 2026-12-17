import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  AiCoachStructuredOutput,
  buildCompactCoachPayload,
  buildDeterministicFallbackOutput,
  CompactChatTurn,
  computePayloadHash,
  sanitizeCoachQuestion,
  validateAiCoachOutput,
} from '../engine/coach/aiCoachContract';
import type { SessionCoachSummary } from '../engine/coach/insightEngine';
import type { PrescribedTrainingBlock } from '../engine/coach/prescriptions';
import type { RollingBaselineResult } from '../engine/baselines/computeBaselines';
import type { SkillProfileResult } from '../engine/rating/skillProfile';
import type { RatingBreakdown, SessionResult } from '../types';

export interface CoachServiceResponse {
  output: AiCoachStructuredOutput;
  provider: string;
  model: string;
  cached: boolean;
  fallbackUsed: boolean;
  fallbackReason?: string;
  resting: boolean;
  restingMessage?: string;
  payloadHash: string;
  validationErrors?: string[];
}

export interface StoredCoachChatEntry extends CompactChatTurn {
  id: string;
  createdAt: string;
  provider?: string;
  fallbackReason?: string;
}

const LOCAL_COACH_CHAT_PREFIX = 'aimgod_coach_chat_v1_';
const CLIENT_REPORT_CACHE = new Map<string, CoachServiceResponse>();
const MAX_BACKOFF_RETRIES = 2;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function loadSessionCoachMessages(
  sessionId: string
): Promise<{ messages: StoredCoachChatEntry[]; runningSummary: string }> {
  // Check Supabase coach_messages first if signed in
  if (isSupabaseConfigured && supabase) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.user) {
        const { data, error } = await supabase
          .from('coach_messages')
          .select('id, role, content, running_summary, provider, created_at')
          .eq('session_id', sessionId)
          .order('created_at', { ascending: true })
          .limit(20);
        if (!error && Array.isArray(data) && data.length > 0) {
          const lastSummary =
            [...data].reverse().find((m) => m.running_summary)?.running_summary ?? '';
          return {
            messages: data.map((row) => ({
              id: row.id,
              role: row.role as 'user' | 'assistant',
              content: row.content,
              provider: row.provider,
              createdAt: row.created_at,
            })),
            runningSummary: lastSummary,
          };
        }
      }
    } catch {
      // Fallback to localStorage seamlessly
    }
  }

  try {
    const raw = localStorage.getItem(`${LOCAL_COACH_CHAT_PREFIX}${sessionId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        messages: Array.isArray(parsed?.messages) ? parsed.messages : [],
        runningSummary: typeof parsed?.runningSummary === 'string' ? parsed.runningSummary : '',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { messages: [], runningSummary: '' };
}

export function saveLocalCoachMessages(
  sessionId: string,
  messages: StoredCoachChatEntry[],
  runningSummary: string
): void {
  try {
    localStorage.setItem(
      `${LOCAL_COACH_CHAT_PREFIX}${sessionId}`,
      JSON.stringify({ messages: messages.slice(-20), runningSummary })
    );
  } catch {
    // ignore quota errors
  }
}

export async function requestAiCoachBriefingOrChat(args: {
  requestType: 'briefing' | 'chat';
  result: SessionResult;
  ratingBreakdown: RatingBreakdown;
  coachSummary: SessionCoachSummary;
  prescription: PrescribedTrainingBlock;
  skillProfile: SkillProfileResult;
  baseline30d?: RollingBaselineResult | null;
  runningSummary?: string;
  recentMessages?: CompactChatTurn[];
  userQuestion?: string;
}): Promise<CoachServiceResponse> {
  const { coachSummary, prescription } = args;

  let cleanQuestion: string | undefined;
  if (args.requestType === 'chat' && args.userQuestion) {
    const check = sanitizeCoachQuestion(args.userQuestion);
    if (check.flaggedInjection) {
      const fallback = buildDeterministicFallbackOutput(
        buildCompactCoachPayload({
          ...args,
          userQuestion: 'Focus on aim mechanics feedback only.',
        }),
        coachSummary,
        prescription,
        'Focus on aim mechanics feedback only.'
      );
      fallback.reply =
        'I can only discuss your AimGODLabX session telemetry, aiming mechanics, and prescribed drills. Ask anything about your hits/sec, accuracy, overflicks, or next drill!';
      return {
        output: fallback,
        provider: 'guardrail',
        model: 'deterministic-sanitizer',
        cached: false,
        fallbackUsed: true,
        resting: false,
        payloadHash: 'guardrail_blocked',
      };
    }
    cleanQuestion = check.sanitized;
  }

  const payload = buildCompactCoachPayload({
    ...args,
    userQuestion: cleanQuestion,
  });
  const payloadHash = computePayloadHash(payload);
  const fallbackOutput = buildDeterministicFallbackOutput(
    payload,
    coachSummary,
    prescription,
    cleanQuestion
  );

  // Check client cache on lazy briefing re-requests
  if (args.requestType === 'briefing' && CLIENT_REPORT_CACHE.has(payloadHash)) {
    return CLIENT_REPORT_CACHE.get(payloadHash)!;
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      output: fallbackOutput,
      provider: 'deterministic',
      model: 'local-p3-engine',
      cached: false,
      fallbackUsed: true,
      fallbackReason: 'supabase_unconfigured',
      resting: false,
      payloadHash,
    };
  }

  const { data: authState } = await supabase.auth.getSession();
  if (!authState.session?.user) {
    return {
      output: fallbackOutput,
      provider: 'deterministic',
      model: 'guest-local-p3',
      cached: false,
      fallbackUsed: true,
      fallbackReason: 'not_signed_in',
      resting: false,
      payloadHash,
    };
  }

  let lastReason = 'edge_invocation_failed';

  // Edge Function invocation with exponential backoff for 429 rate-limits
  for (let attempt = 0; attempt <= MAX_BACKOFF_RETRIES; attempt++) {
    try {
      const { data, error } = await supabase.functions.invoke('ai-coach', {
        body: { payload, payloadHash },
      });

      if (error) {
        let msg = String(error.message ?? 'edge_error');
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.status === 'number') {
          try {
            const errJson = await ctx.clone().json().catch(() => null);
            const detail = errJson?.error ?? errJson?.message ?? errJson?.reason ?? ctx.statusText;
            msg = `http_${ctx.status}${detail ? `:${String(detail)}` : ''}`;
          } catch {
            msg = `http_${ctx.status}`;
          }
        }
        lastReason = msg;
        console.warn('[ai-coach] Edge Function error:', msg);
        if (/429|rate limit/i.test(msg) && attempt < MAX_BACKOFF_RETRIES) {
          await sleep(250 * Math.pow(2, attempt));
          continue;
        }
        return {
          output: fallbackOutput,
          provider: 'deterministic',
          model: 'fallback-p3',
          cached: false,
          fallbackUsed: true,
          fallbackReason: msg,
          resting: /429|rate|quota|rest/i.test(msg),
          restingMessage: /429|rate|quota|rest/i.test(msg)
            ? 'AI Coach is resting briefly due to rate limits. Deterministic diagnostics remain active.'
            : undefined,
          payloadHash,
        };
      }

      if (data?.resting || data?.fallbackUsed || !data?.output) {
        const reason = String(data?.reason ?? 'provider_fallback');
        if (/503|502|500|rate_limit/i.test(reason) && attempt < MAX_BACKOFF_RETRIES) {
          await sleep(450 * Math.pow(2, attempt));
          continue;
        }
        console.warn('[ai-coach] Edge Function fallback:', reason);
        return {
          output: fallbackOutput,
          provider: String(data?.provider ?? 'deterministic'),
          model: String(data?.model ?? 'fallback-p3'),
          cached: false,
          fallbackUsed: true,
          fallbackReason: reason,
          resting: Boolean(data?.resting),
          restingMessage: data?.message,
          payloadHash,
        };
      }

      // Strict client-side output & anti-hallucination verification
      const validation = validateAiCoachOutput(data.output, payload);
      if (!validation.valid) {
        const reason = `client_validation:${validation.reasons.join('; ')}`;
        console.warn('[ai-coach] Output validation rejected:', validation.reasons);
        return {
          output: fallbackOutput,
          provider: 'deterministic',
          model: 'fallback-p3-validated',
          cached: false,
          fallbackUsed: true,
          fallbackReason: reason,
          resting: false,
          payloadHash,
          validationErrors: validation.reasons,
        };
      }

      const res: CoachServiceResponse = {
        output: data.output as AiCoachStructuredOutput,
        provider: String(data.provider ?? 'ai-coach'),
        model: String(data.model ?? 'configured-model'),
        cached: Boolean(data.cached),
        fallbackUsed: false,
        resting: false,
        payloadHash,
      };
      if (args.requestType === 'briefing') {
        CLIENT_REPORT_CACHE.set(payloadHash, res);
      }
      return res;
    } catch (err) {
      lastReason = err instanceof Error ? err.message : 'network_error';
      if (attempt < MAX_BACKOFF_RETRIES) {
        await sleep(250 * Math.pow(2, attempt));
        continue;
      }
    }
  }

  console.warn('[ai-coach] Exhausted retries, reason:', lastReason);
  return {
    output: fallbackOutput,
    provider: 'deterministic',
    model: 'fallback-p3',
    cached: false,
    fallbackUsed: true,
    fallbackReason: lastReason,
    resting: false,
    payloadHash,
  };
}

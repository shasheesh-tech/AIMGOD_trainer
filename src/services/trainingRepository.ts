import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  ArenaTheme,
  CapturedTelemetrySummaryMeta,
  clampFpsSensitivity,
  ComputedMetricsSummary,
  CrosshairStyle,
  DEFAULT_ARENA_THEME,
  ModeMetrics,
  SessionConfig,
  SessionDuration,
  SessionResult,
  ShootingMode,
  SIZE_PRESETS,
  TargetShape,
  TargetSize,
  TrainingCategory,
  TrainingSummary,
  UserProfile,
  WeaponId,
} from '../types';

export interface RepositoryActionResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface HistoryPageResult {
  items: SessionResult[];
  totalCount: number;
  hasMore: boolean;
}

interface DbSessionMetricsRow {
  average_reaction_time_ms: number | null;
  fastest_reaction_ms: number | null;
  average_hit_interval_ms: number | null;
  target_acquisition_speed: number | null;
  tracking_accuracy: number | null;
  tracking_time_sec: number | null;
  wrong_selections: number | null;
  missed_opportunities: number | null;
  targets_eliminated: number | null;
  targets_escaped: number | null;
  peak_difficulty: number | null;
  extra_metrics?: Record<string, unknown> | null;
}

interface DbTrainingSessionRow {
  id: string;
  client_submission_id: string | null;
  training_mode: string;
  training_category: string;
  difficulty_preset?: string | null;
  is_benchmark?: boolean | null;
  seed?: number | null;
  weapon_type: string;
  arena_environment: string;
  target_shape: string;
  target_size: string;
  target_diameter_mm: number;
  crosshair_style: string;
  session_duration: number;
  total_score: number;
  accuracy: number | string;
  targets_hit: number;
  targets_missed: number;
  total_shots: number;
  completed_at: string;
  mode_rating?: number | string | null;
  mode_tier?: string | null;
  metrics_version?: string | null;
  scoring_version?: number | null;
  interrupted?: boolean | null;
  is_ranked_eligible?: boolean | null;
  target_color?: string | null;
  crosshair_color?: string | null;
  summary_metrics?: ComputedMetricsSummary | Record<string, unknown> | null;
  config_snapshot?: CapturedTelemetrySummaryMeta | Record<string, unknown> | null;
  session_metrics: DbSessionMetricsRow | DbSessionMetricsRow[] | null;
}

interface DbUserSettingsRow {
  preferred_mode: string;
  preferred_weapon: string;
  preferred_environment: string;
  preferred_crosshair: string;
  preferred_target_shape: string;
  preferred_target_size: string;
  preferred_custom_size_mm: number;
  preferred_duration: number;
  preferred_fps_sensitivity?: number | null;
  created_at?: string;
  updated_at?: string;
}

function resolveDiameterMm(config: SessionConfig): number {
  if (config.targetSize === 'custom') {
    return Math.min(400, Math.max(30, Math.round(config.customSizeMm)));
  }
  return SIZE_PRESETS[config.targetSize];
}

function normalizeMetricsRow(
  raw: DbTrainingSessionRow['session_metrics']
): DbSessionMetricsRow | null {
  if (!raw) return null;
  return Array.isArray(raw) ? (raw[0] ?? null) : raw;
}

function mapDbRowToSessionResult(row: DbTrainingSessionRow): SessionResult {
  const m = normalizeMetricsRow(row.session_metrics);
  const extra = (m?.extra_metrics ?? {}) as Record<string, unknown>;
  const modeMetrics: ModeMetrics = {};

  if (m) {
    if (m.average_hit_interval_ms !== null) {
      modeMetrics.avgTimeBetweenHitsMs = m.average_hit_interval_ms;
    }
    if (m.tracking_accuracy !== null) {
      modeMetrics.trackingAccuracy = Number(m.tracking_accuracy);
    }
    if (m.tracking_time_sec !== null) {
      modeMetrics.trackingTimeSec = Number(m.tracking_time_sec);
    }
    if (m.wrong_selections !== null) {
      modeMetrics.wrongSelections = m.wrong_selections;
    }
    if (m.fastest_reaction_ms !== null) {
      modeMetrics.fastestReactionMs = m.fastest_reaction_ms;
    }
    if (m.missed_opportunities !== null) {
      modeMetrics.missedOpportunities = m.missed_opportunities;
    }
    if (m.targets_eliminated !== null) {
      modeMetrics.targetsEliminated = m.targets_eliminated;
    }
    if (m.targets_escaped !== null) {
      modeMetrics.targetsEscaped = m.targets_escaped;
    }
    if (m.peak_difficulty !== null) {
      modeMetrics.peakDifficulty = Number(m.peak_difficulty);
    }
  }

  if (typeof extra.decoyHits === 'number') modeMetrics.decoyHits = extra.decoyHits;
  if (typeof extra.peakStreak === 'number') modeMetrics.peakStreak = extra.peakStreak;
  if (typeof extra.maxComboMultiplier === 'number') modeMetrics.maxComboMultiplier = extra.maxComboMultiplier;
  if (typeof extra.meanErrorUnits === 'number') modeMetrics.meanErrorUnits = extra.meanErrorUnits;
  if (typeof extra.overflickRatio === 'number') modeMetrics.overflickRatio = extra.overflickRatio;
  if (typeof extra.trackingMeanDeviation === 'number') modeMetrics.trackingDeviation = extra.trackingMeanDeviation;
  if (typeof extra.trackingBreaks === 'number') modeMetrics.trackingBreaks = extra.trackingBreaks;

  const resolvedDifficulty = (row.difficulty_preset ??
    (typeof extra.difficultyPreset === 'string' ? extra.difficultyPreset : 'standard')) as
    | 'easy'
    | 'standard'
    | 'hard';
  const resolvedSeed =
    row.seed ?? (typeof extra.seedUsed === 'number' ? extra.seedUsed : undefined);
  const resolvedBenchmark =
    row.is_benchmark ?? (typeof extra.isBenchmark === 'boolean' ? extra.isBenchmark : false);

  const summaryFromColumn =
    row.summary_metrics && typeof row.summary_metrics === 'object' && Object.keys(row.summary_metrics).length > 0
      ? (row.summary_metrics as ComputedMetricsSummary)
      : undefined;
  const summaryFromExtra =
    extra.computedMetrics && typeof extra.computedMetrics === 'object'
      ? (extra.computedMetrics as ComputedMetricsSummary)
      : undefined;
  const computedMetrics = summaryFromColumn ?? summaryFromExtra;

  const modeRatingRaw =
    row.mode_rating !== undefined && row.mode_rating !== null
      ? Number(row.mode_rating)
      : typeof extra.modeRating === 'number'
        ? extra.modeRating
        : undefined;
  const modeTier =
    row.mode_tier ?? (typeof extra.modeTier === 'string' ? extra.modeTier : undefined);
  const metricsVersion =
    row.metrics_version ??
    (typeof extra.metricsVersion === 'string' ? extra.metricsVersion : undefined) ??
    computedMetrics?.metricsVersion;
  const scoringVersion =
    row.scoring_version ??
    (typeof extra.scoringVersion === 'number' ? extra.scoringVersion : 1);
  const interrupted = Boolean(
    row.interrupted ?? (typeof extra.interrupted === 'boolean' ? extra.interrupted : false)
  );
  const isRankedEligible =
    typeof row.is_ranked_eligible === 'boolean'
      ? row.is_ranked_eligible
      : typeof extra.isRankedEligible === 'boolean'
        ? extra.isRankedEligible
        : undefined;
  const rankedReasons = Array.isArray(extra.rankedReasons)
    ? (extra.rankedReasons as string[])
    : undefined;
  const resolvedTargetColor =
    row.target_color ??
    (typeof extra.targetColor === 'string' ? extra.targetColor : undefined);
  const resolvedCrosshairColor =
    row.crosshair_color ??
    (typeof extra.crosshairColor === 'string' ? extra.crosshairColor : undefined);
  const telemetryMeta =
    row.config_snapshot && typeof row.config_snapshot === 'object' && Object.keys(row.config_snapshot).length > 0
      ? (row.config_snapshot as CapturedTelemetrySummaryMeta)
      : extra.telemetryMeta && typeof extra.telemetryMeta === 'object'
        ? (extra.telemetryMeta as CapturedTelemetrySummaryMeta)
        : undefined;
  const telemetrySnapshot =
    extra.telemetrySnapshot && typeof extra.telemetrySnapshot === 'object'
      ? (extra.telemetrySnapshot as SessionResult['telemetrySnapshot'])
      : undefined;

  return {
    id: row.id,
    clientSubmissionId: row.client_submission_id ?? undefined,
    createdAt: row.completed_at,
    category: row.training_category as TrainingCategory,
    difficulty: resolvedDifficulty,
    seed: resolvedSeed,
    isBenchmark: resolvedBenchmark,
    isRankedEligible,
    rankedReasons,
    interrupted,
    scoringVersion,
    modeRating: modeRatingRaw,
    modeTier,
    metricsVersion,
    computedMetrics,
    telemetryMeta,
    telemetrySnapshot,
    config: {
      mode: row.training_mode as ShootingMode,
      duration: row.session_duration as SessionDuration,
      targetShape: row.target_shape as TargetShape,
      targetColor: resolvedTargetColor,
      targetSize: row.target_size as TargetSize,
      customSizeMm: row.target_diameter_mm,
      arenaTheme: row.arena_environment as ArenaTheme,
      crosshair: row.crosshair_style as CrosshairStyle,
      crosshairColor: resolvedCrosshairColor,
      weapon: row.weapon_type as WeaponId,
      difficulty: resolvedDifficulty,
      seed: resolvedSeed,
      isBenchmark: resolvedBenchmark,
    },
    score: row.total_score,
    accuracy: Number(row.accuracy),
    hits: row.targets_hit,
    misses: row.targets_missed,
    totalShots: row.total_shots,
    avgReactionTimeMs: m?.average_reaction_time_ms ?? 0,
    modeMetrics: Object.keys(modeMetrics).length > 0 ? modeMetrics : undefined,
    syncStatus: 'synced',
  };
}

/**
 * Generates an RFC4122 UUID v4 for idempotent session submissions.
 */
export function createSubmissionUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Persist a completed training session atomically via the database RPC
 * `submit_training_session(...)`. Skips persistence for Guest/offline sessions.
 */
export async function submitTrainingSession(
  user: UserProfile,
  result: SessionResult
): Promise<RepositoryActionResult<{ sessionId: string; duplicate: boolean }>> {
  if (!user.isLoggedIn || user.authMode !== 'supabase') {
    return { ok: false, error: 'Guest sessions are stored locally and not synced to cloud.' };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase client is not configured.' };
  }

  const clientSubmissionId = result.clientSubmissionId ?? createSubmissionUuid();
  const diameterMm = resolveDiameterMm(result.config);
  const m = result.modeMetrics ?? {};

  const clampedAvgReaction =
    result.avgReactionTimeMs > 0
      ? Math.min(30000, Math.max(0, Math.round(result.avgReactionTimeMs)))
      : null;

  let clampedFastest =
    m.fastestReactionMs !== undefined
      ? Math.min(30000, Math.max(0, Math.round(m.fastestReactionMs)))
      : null;

  if (
    clampedFastest !== null &&
    clampedAvgReaction !== null &&
    clampedAvgReaction > 0 &&
    clampedFastest > clampedAvgReaction
  ) {
    clampedFastest = clampedAvgReaction;
  }

  const hits = Math.max(0, Math.round(result.hits));
  const misses = Math.max(0, Math.round(result.misses));
  const totalShots = hits + misses;

  const extraMetricsPayload: Record<string, unknown> = {
    difficultyPreset: result.difficulty ?? result.config.difficulty ?? 'standard',
    isBenchmark: Boolean(result.isBenchmark ?? result.config.isBenchmark),
    ...(result.isRankedEligible !== undefined ? { isRankedEligible: result.isRankedEligible } : {}),
    ...(result.rankedReasons ? { rankedReasons: result.rankedReasons } : {}),
    ...(result.config.targetColor ? { targetColor: result.config.targetColor } : {}),
    ...(result.config.crosshairColor ? { crosshairColor: result.config.crosshairColor } : {}),
    ...(result.seed !== undefined ? { seedUsed: result.seed } : {}),
    ...(result.telemetrySummary ?? {}),
    ...(result.interrupted ? { interrupted: true } : {}),
    ...(result.modeRating !== undefined ? { modeRating: result.modeRating } : {}),
    ...(result.modeTier ? { modeTier: result.modeTier } : {}),
    ...(result.metricsVersion ? { metricsVersion: result.metricsVersion } : {}),
    scoringVersion: result.scoringVersion ?? 2,
    ...(result.computedMetrics ? { computedMetrics: result.computedMetrics } : {}),
    ...(result.telemetryMeta ? { telemetryMeta: result.telemetryMeta } : {}),
    ...(result.telemetrySnapshot ? { telemetrySnapshot: result.telemetrySnapshot } : {}),
  };

  const baseRpcArgs = {
    p_client_submission_id: clientSubmissionId,
    p_training_mode: result.config.mode,
    p_weapon_type: result.config.weapon,
    p_arena_environment: result.config.arenaTheme,
    p_target_shape: result.config.targetShape,
    p_target_size: result.config.targetSize,
    p_target_diameter_mm: diameterMm,
    p_crosshair_style: result.config.crosshair,
    p_session_duration: result.config.duration,
    p_total_score: Math.max(0, Math.round(result.score)),
    p_accuracy: Math.min(100, Math.max(0, Number(result.accuracy.toFixed(2)))),
    p_targets_hit: hits,
    p_targets_missed: misses,
    p_total_shots: totalShots,
    p_completed_at: result.createdAt,
    p_average_reaction_time_ms: clampedAvgReaction,
    p_fastest_reaction_ms: clampedFastest,
    p_average_hit_interval_ms:
      m.avgTimeBetweenHitsMs !== undefined
        ? Math.min(30000, Math.max(0, Math.round(m.avgTimeBetweenHitsMs)))
        : null,
    p_tracking_accuracy:
      m.trackingAccuracy !== undefined
        ? Math.min(100, Math.max(0, Number(m.trackingAccuracy.toFixed(2))))
        : null,
    p_tracking_time_sec:
      m.trackingTimeSec !== undefined
        ? Math.min(result.config.duration, Math.max(0, Number(m.trackingTimeSec.toFixed(2))))
        : null,
    p_wrong_selections:
      m.wrongSelections !== undefined ? Math.max(0, Math.round(m.wrongSelections)) : null,
    p_missed_opportunities:
      m.missedOpportunities !== undefined
        ? Math.max(0, Math.round(m.missedOpportunities))
        : null,
    p_targets_eliminated:
      m.targetsEliminated !== undefined ? Math.max(0, Math.round(m.targetsEliminated)) : null,
    p_targets_escaped:
      m.targetsEscaped !== undefined ? Math.max(0, Math.round(m.targetsEscaped)) : null,
    p_peak_difficulty:
      m.peakDifficulty !== undefined
        ? Math.min(10, Math.max(1, Number(m.peakDifficulty.toFixed(2))))
        : null,
    p_extra_metrics: extraMetricsPayload,
  };

  const v2Args = {
    ...baseRpcArgs,
    p_difficulty_preset: result.difficulty ?? result.config.difficulty ?? 'standard',
    p_is_benchmark: Boolean(result.isBenchmark ?? result.config.isBenchmark),
    p_seed: result.seed ?? result.config.seed ?? null,
  };

  const telemetryJson = result.telemetrySnapshot
    ? {
        shotPoints: result.telemetrySnapshot.shotPoints.slice(0, 300),
        trackingTrace: result.telemetrySnapshot.trackingTrace?.slice(0, 240),
        survivalEvents: result.telemetrySnapshot.survivalEvents?.slice(0, 120),
      }
    : null;
  const telemetryByteSize = telemetryJson ? JSON.stringify(telemetryJson).length : 0;

  let { data, error } = await supabase.rpc('submit_training_session_v3', {
    ...v2Args,
    p_mode_rating: result.modeRating ?? null,
    p_mode_tier: result.modeTier ?? null,
    p_metrics_version: result.metricsVersion ?? null,
    p_interrupted: Boolean(result.interrupted),
    p_summary_metrics: (result.computedMetrics ?? {}) as Record<string, unknown>,
    p_config_snapshot: (result.telemetryMeta ?? {}) as Record<string, unknown>,
    p_compressed_telemetry: telemetryByteSize <= 240000 ? telemetryJson : null,
    p_telemetry_byte_size: telemetryByteSize <= 240000 ? telemetryByteSize : 0,
  });

  // Graceful fallback if migration 003 hasn't been executed in Supabase yet
  if (error && /submit_training_session_v3/i.test(error.message)) {
    const retryV2 = await supabase.rpc('submit_training_session', v2Args);
    data = retryV2.data;
    error = retryV2.error;
  }

  // Fallback for DBs where migration 002_scenario_engine.sql hasn't been executed yet
  if (error && /submit_training_session/i.test(error.message)) {
    const retry = await supabase.rpc('submit_training_session', baseRpcArgs);
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    return { ok: false, error: error.message };
  }

  const payload = (data ?? {}) as { session_id?: string; duplicate?: boolean };
  return {
    ok: true,
    data: {
      sessionId: payload.session_id ?? result.id,
      duplicate: Boolean(payload.duplicate),
    },
  };
}

/**
 * Fetch paginated training history joined with mode-specific metrics.
 * RLS restricts rows exclusively to the active authenticated user.
 */
export async function fetchTrainingHistoryPage(options?: {
  page?: number;
  pageSize?: number;
  categoryFilter?: TrainingCategory | 'all';
  modeFilter?: ShootingMode | 'all';
}): Promise<RepositoryActionResult<HistoryPageResult>> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase client is not configured.' };
  }

  const page = Math.max(0, options?.page ?? 0);
  const pageSize = Math.min(50, Math.max(5, options?.pageSize ?? 15));
  const from = page * pageSize;
  const to = from + pageSize - 1;

  const selectV3 = `
    id,
    client_submission_id,
    training_mode,
    training_category,
    difficulty_preset,
    is_benchmark,
    seed,
    weapon_type,
    arena_environment,
    target_shape,
    target_size,
    target_diameter_mm,
    crosshair_style,
    session_duration,
    total_score,
    accuracy,
    targets_hit,
    targets_missed,
    total_shots,
    completed_at,
    mode_rating,
    mode_tier,
    metrics_version,
    scoring_version,
    interrupted,
    summary_metrics,
    config_snapshot,
    session_metrics (
      average_reaction_time_ms,
      fastest_reaction_ms,
      average_hit_interval_ms,
      target_acquisition_speed,
      tracking_accuracy,
      tracking_time_sec,
      wrong_selections,
      missed_opportunities,
      targets_eliminated,
      targets_escaped,
      peak_difficulty,
      extra_metrics
    )
  `;

  const selectLegacy = `
    id,
    client_submission_id,
    training_mode,
    training_category,
    weapon_type,
    arena_environment,
    target_shape,
    target_size,
    target_diameter_mm,
    crosshair_style,
    session_duration,
    total_score,
    accuracy,
    targets_hit,
    targets_missed,
    total_shots,
    completed_at,
    session_metrics (
      average_reaction_time_ms,
      fastest_reaction_ms,
      average_hit_interval_ms,
      target_acquisition_speed,
      tracking_accuracy,
      tracking_time_sec,
      wrong_selections,
      missed_opportunities,
      targets_eliminated,
      targets_escaped,
      peak_difficulty,
      extra_metrics
    )
  `;

  const runHistoryQuery = (selectCols: string) => {
    let q = supabase!
      .from('training_sessions')
      .select(selectCols, { count: 'exact' })
      .order('completed_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);

    if (options?.categoryFilter && options.categoryFilter !== 'all') {
      q = q.eq('training_category', options.categoryFilter);
    }

    if (options?.modeFilter && options.modeFilter !== 'all') {
      q = q.eq('training_mode', options.modeFilter);
    }
    return q;
  };

  let { data, error, count } = await runHistoryQuery(selectV3);
  if (error && /scoring_version/i.test(error.message)) {
    const retryNoV4 = await runHistoryQuery(selectV3.replace(/\n\s*scoring_version,/, ''));
    data = retryNoV4.data;
    error = retryNoV4.error;
    count = retryNoV4.count;
  }
  if (error && /(mode_rating|summary_metrics|difficulty_preset)/i.test(error.message)) {
    const fallbackRes = await runHistoryQuery(selectLegacy);
    data = fallbackRes.data;
    error = fallbackRes.error;
    count = fallbackRes.count;
  }

  if (error) {
    return { ok: false, error: error.message };
  }

  const rows = (data ?? []) as unknown as DbTrainingSessionRow[];
  const items = rows.map(mapDbRowToSessionResult);
  const totalCount = count ?? items.length;

  return {
    ok: true,
    data: {
      items,
      totalCount,
      hasMore: from + items.length < totalCount,
    },
  };
}

/**
 * Fetch aggregated analytics & mode personal bests via `get_user_training_summary`.
 */
export async function fetchTrainingSummary(
  days = 90
): Promise<RepositoryActionResult<TrainingSummary>> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase client is not configured.' };
  }

  const { data, error } = await supabase.rpc('get_user_training_summary', {
    p_days: Math.min(365, Math.max(1, Math.round(days))),
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return {
    ok: true,
    data: (data ?? {
      window_days: days,
      total_sessions: 0,
      overall_avg_accuracy: null,
      overall_avg_reaction_ms: null,
      categories: [],
      modes: [],
    }) as TrainingSummary,
  };
}

/**
 * Delete a completed training session owned by the active authenticated user.
 */
export async function deleteTrainingSession(
  sessionId: string
): Promise<RepositoryActionResult<null>> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase client is not configured.' };
  }

  const { error } = await supabase
    .from('training_sessions')
    .delete()
    .eq('id', sessionId);

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true, data: null };
}

const BASE_USER_SETTINGS_SELECT =
  'preferred_mode, preferred_weapon, preferred_environment, preferred_crosshair, preferred_target_shape, preferred_target_size, preferred_custom_size_mm, preferred_duration, created_at, updated_at';

/**
 * Load persistent dashboard/arena preferences for the authenticated user.
 */
export async function fetchUserSettings(
  userId: string
): Promise<RepositoryActionResult<Partial<SessionConfig>>> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase client is not configured.' };
  }

  let { data, error } = await supabase
    .from('user_settings')
    .select(`${BASE_USER_SETTINGS_SELECT}, preferred_fps_sensitivity`)
    .eq('user_id', userId)
    .maybeSingle();

  // Safe fallback if migration 009 has not yet added preferred_fps_sensitivity
  if (error && error.message.toLowerCase().includes('preferred_fps_sensitivity')) {
    const fallbackRes = await supabase
      .from('user_settings')
      .select(BASE_USER_SETTINGS_SELECT)
      .eq('user_id', userId)
      .maybeSingle();
    data = fallbackRes.data as typeof data;
    error = fallbackRes.error;
  }

  if (error) {
    return { ok: false, error: error.message };
  }
  if (!data) {
    return { ok: true, data: {} };
  }

  const row = data as DbUserSettingsRow;
  const normalizedMode =
    row.preferred_mode === 'static_practice' ? 'gridshot' : (row.preferred_mode as ShootingMode);
  // Untouched Postgres default rows (created_at === updated_at with legacy 'cyber_dark')
  // resolve to the new default arena ('graybox_pro') without altering any user-saved choice.
  const isUntouchedDefault =
    Boolean(row.created_at && row.updated_at && row.created_at === row.updated_at);
  const resolvedArena: ArenaTheme =
    isUntouchedDefault && row.preferred_environment === 'cyber_dark'
      ? DEFAULT_ARENA_THEME
      : (row.preferred_environment as ArenaTheme);
  const parsed: Partial<SessionConfig> = {
    mode: normalizedMode,
    weapon: row.preferred_weapon as WeaponId,
    arenaTheme: resolvedArena,
    crosshair: row.preferred_crosshair as CrosshairStyle,
    targetShape: row.preferred_target_shape as TargetShape,
    targetSize: row.preferred_target_size as TargetSize,
    customSizeMm: row.preferred_custom_size_mm,
    duration: row.preferred_duration as SessionDuration,
  };
  if (
    typeof row.preferred_fps_sensitivity === 'number' &&
    Number.isFinite(row.preferred_fps_sensitivity)
  ) {
    parsed.fpsSensitivity = clampFpsSensitivity(row.preferred_fps_sensitivity);
  }
  return {
    ok: true,
    data: parsed,
  };
}

/**
 * Persist dashboard/arena preferences to `public.user_settings`.
 */
export async function saveUserSettings(
  userId: string,
  config: SessionConfig
): Promise<RepositoryActionResult<null>> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase client is not configured.' };
  }

  const basePayload = {
    user_id: userId,
    preferred_mode: config.mode,
    preferred_weapon: config.weapon,
    preferred_environment: config.arenaTheme,
    preferred_crosshair: config.crosshair,
    preferred_target_shape: config.targetShape,
    preferred_target_size: config.targetSize,
    preferred_custom_size_mm: Math.min(400, Math.max(30, Math.round(config.customSizeMm))),
    preferred_duration: config.duration,
  };

  let { error } = await supabase.from('user_settings').upsert(
    {
      ...basePayload,
      ...(config.fpsSensitivity !== undefined
        ? { preferred_fps_sensitivity: clampFpsSensitivity(config.fpsSensitivity) }
        : {}),
    },
    { onConflict: 'user_id' }
  );

  // Safe fallback if migration 009 has not yet added preferred_fps_sensitivity
  if (error && error.message.toLowerCase().includes('preferred_fps_sensitivity')) {
    const fallbackRes = await supabase
      .from('user_settings')
      .upsert(basePayload, { onConflict: 'user_id' });
    error = fallbackRes.error;
  }

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true, data: null };
}

export interface GlobalDrillLeaderboardEntry {
  rankPosition: number;
  totalPlayers: number;
  userId: string;
  playerName: string;
  bestScore: number;
  modeRating: number | null;
  modeTier: string;
  accuracy: number;
  completedAt: string;
  isCurrentUser: boolean;
}

export interface GlobalPlayerModePosition {
  trainingMode: ShootingMode;
  rankPosition: number;
  totalPlayers: number;
  yourBestScore: number;
  topScore: number;
}

/**
 * Fetch global ranked leaderboard for a specific drill (best ranked-eligible run per player).
 */
export async function fetchDrillLeaderboard(
  mode: ShootingMode,
  limit = 50
): Promise<RepositoryActionResult<{ entries: GlobalDrillLeaderboardEntry[]; available: boolean }>> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: true, data: { entries: [], available: false } };
  }

  const { data, error } = await supabase.rpc('get_drill_leaderboard', {
    p_mode: mode,
    p_limit: limit,
  });

  if (error) {
    if (/get_drill_leaderboard|does not exist|schema cache/i.test(error.message)) {
      return { ok: true, data: { entries: [], available: false } };
    }
    return { ok: false, error: error.message };
  }

  const entries: GlobalDrillLeaderboardEntry[] = Array.isArray(data)
    ? data.map((row: Record<string, unknown>) => ({
        rankPosition: Number(row.rank_position ?? 0),
        totalPlayers: Number(row.total_players ?? 0),
        userId: String(row.user_id ?? ''),
        playerName: String(row.player_name ?? 'Operative'),
        bestScore: Number(row.best_score ?? 0),
        modeRating: row.mode_rating !== null && row.mode_rating !== undefined ? Number(row.mode_rating) : null,
        modeTier: String(row.mode_tier ?? 'Unranked'),
        accuracy: Number(row.accuracy ?? 0),
        completedAt: String(row.completed_at ?? ''),
        isCurrentUser: Boolean(row.is_current_user),
      }))
    : [];

  return { ok: true, data: { entries, available: true } };
}

/**
 * Fetch the signed-in user's global rank position across every ranked drill.
 */
export async function fetchPlayerModePositions(): Promise<
  RepositoryActionResult<{ positions: Partial<Record<ShootingMode, GlobalPlayerModePosition>>; available: boolean }>
> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: true, data: { positions: {}, available: false } };
  }

  const { data, error } = await supabase.rpc('get_player_mode_positions');
  if (error) {
    if (/get_player_mode_positions|does not exist|schema cache/i.test(error.message)) {
      return { ok: true, data: { positions: {}, available: false } };
    }
    return { ok: false, error: error.message };
  }

  const positions: Partial<Record<ShootingMode, GlobalPlayerModePosition>> = {};
  if (Array.isArray(data)) {
    for (const row of data as Record<string, unknown>[]) {
      const m = row.training_mode as ShootingMode;
      positions[m] = {
        trainingMode: m,
        rankPosition: Number(row.rank_position ?? 0),
        totalPlayers: Number(row.total_players ?? 0),
        yourBestScore: Number(row.your_best_score ?? 0),
        topScore: Number(row.top_score ?? 0),
      };
    }
  }
  return { ok: true, data: { positions, available: true } };
}

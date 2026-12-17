-- =============================================================================
-- AimGODLabX — Stage 3 Migration 003: Rich Telemetry, Metrics & Skill Analytics
-- Strictly additive migration preserving 001 & 002 schemas and legacy sessions.
-- Execute in Supabase Dashboard -> SQL Editor (run AFTER 001 & 002).
-- =============================================================================

-- 1. Additive analytics & rating columns on public.training_sessions
alter table public.training_sessions
  add column if not exists mode_rating numeric(5,2)
    check (mode_rating is null or (mode_rating >= 0 and mode_rating <= 100)),
  add column if not exists mode_tier text,
  add column if not exists metrics_version text,
  add column if not exists interrupted boolean not null default false,
  add column if not exists summary_metrics jsonb not null default '{}'::jsonb,
  add column if not exists config_snapshot jsonb not null default '{}'::jsonb;

create index if not exists idx_training_sessions_comparable
  on public.training_sessions (user_id, training_mode, session_duration, completed_at desc);

-- 2. Compressed raw telemetry store (90-day retention, ownership-enforced via composite FK)
create table if not exists public.session_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null,
  metrics_version text not null default '3.0.0',
  compressed_telemetry jsonb not null default '{}'::jsonb,
  byte_size integer not null default 0 check (byte_size >= 0 and byte_size <= 250000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days'),
  constraint uq_session_events_session unique (session_id),
  constraint fk_session_events_session_owner
    foreign key (session_id, user_id)
    references public.training_sessions(id, user_id)
    on delete cascade
);

create index if not exists idx_session_events_user_created
  on public.session_events (user_id, created_at desc);

create index if not exists idx_session_events_expires
  on public.session_events (expires_at);

alter table public.session_events enable row level security;
alter table public.session_events force row level security;

revoke all on table public.session_events from public, anon, authenticated;
grant select, delete on table public.session_events to authenticated;

drop policy if exists "session_events_select_own" on public.session_events;
create policy "session_events_select_own"
  on public.session_events for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "session_events_delete_own" on public.session_events;
create policy "session_events_delete_own"
  on public.session_events for delete
  to authenticated
  using (auth.uid() = user_id);

-- 3. Longitudinal 6-axis skill snapshots (populated safely by client/backend per user)
create table if not exists public.user_skill_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  computed_at timestamptz not null default now(),
  window_days integer not null default 14 check (window_days between 1 and 90),
  overall_rating numeric(5,2) not null default 0 check (overall_rating >= 0 and overall_rating <= 100),
  axis_ratings jsonb not null default '{}'::jsonb,
  session_count integer not null default 0 check (session_count >= 0)
);

create index if not exists idx_user_skill_snapshots_user_time
  on public.user_skill_snapshots (user_id, computed_at desc);

alter table public.user_skill_snapshots enable row level security;
alter table public.user_skill_snapshots force row level security;

revoke all on table public.user_skill_snapshots from public, anon, authenticated;
grant select, insert, delete on table public.user_skill_snapshots to authenticated;

drop policy if exists "user_skill_snapshots_select_own" on public.user_skill_snapshots;
create policy "user_skill_snapshots_select_own"
  on public.user_skill_snapshots for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "user_skill_snapshots_insert_own" on public.user_skill_snapshots;
create policy "user_skill_snapshots_insert_own"
  on public.user_skill_snapshots for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_skill_snapshots_delete_own" on public.user_skill_snapshots;
create policy "user_skill_snapshots_delete_own"
  on public.user_skill_snapshots for delete
  to authenticated
  using (auth.uid() = user_id);

-- 4. Atomic v3 session submission RPC (preserves 002 submit_training_session untouched)
create or replace function public.submit_training_session_v3(
  p_client_submission_id uuid,
  p_training_mode text,
  p_weapon_type text,
  p_arena_environment text,
  p_target_shape text,
  p_target_size text,
  p_target_diameter_mm integer,
  p_crosshair_style text,
  p_session_duration integer,
  p_total_score integer,
  p_accuracy numeric,
  p_targets_hit integer,
  p_targets_missed integer,
  p_total_shots integer,
  p_completed_at timestamptz default null,
  p_average_reaction_time_ms integer default null,
  p_fastest_reaction_ms integer default null,
  p_average_hit_interval_ms integer default null,
  p_tracking_accuracy numeric default null,
  p_tracking_time_sec numeric default null,
  p_wrong_selections integer default null,
  p_missed_opportunities integer default null,
  p_targets_eliminated integer default null,
  p_targets_escaped integer default null,
  p_peak_difficulty numeric default null,
  p_extra_metrics jsonb default '{}'::jsonb,
  p_difficulty_preset text default 'standard',
  p_is_benchmark boolean default false,
  p_seed bigint default null,
  p_mode_rating numeric default null,
  p_mode_tier text default null,
  p_metrics_version text default null,
  p_interrupted boolean default false,
  p_summary_metrics jsonb default '{}'::jsonb,
  p_config_snapshot jsonb default '{}'::jsonb,
  p_compressed_telemetry jsonb default null,
  p_telemetry_byte_size integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_category text;
  v_existing_id uuid;
  v_session_id uuid;
  v_completed_at timestamptz;
  v_expected_accuracy numeric;
  v_acq_speed numeric(6,2);
  v_is_tracking boolean;
  v_preset text;
  v_clamped_rating numeric(5,2);
  v_byte_size integer;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required to store training sessions.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'Operative profile not provisioned for current account.' using errcode = '23503';
  end if;

  if p_client_submission_id is not null then
    select s.id into v_existing_id
    from public.training_sessions s
    where s.user_id = v_user_id
      and s.client_submission_id = p_client_submission_id;

    if v_existing_id is not null then
      return pg_catalog.jsonb_build_object(
        'session_id', v_existing_id,
        'duplicate', true
      );
    end if;
  end if;

  v_category := public.resolve_training_category(p_training_mode);
  if v_category is null then
    raise exception 'Invalid training_mode: %', coalesce(p_training_mode, '<null>') using errcode = '22023';
  end if;

  v_is_tracking := (p_training_mode in (
    'strafeshot', 'motionshot', 'reactive_tracking', 'strafe_track',
    'circle_track', 'smooth_precision_track', 'air_track', 'healthbar_track',
    'track_then_switch'
  ));

  v_preset := coalesce(nullif(p_difficulty_preset, ''), 'standard');
  if v_preset not in ('easy', 'standard', 'hard') then
    raise exception 'Invalid difficulty_preset: %', v_preset using errcode = '22023';
  end if;

  if p_session_duration not in (15, 30, 60, 90, 120, 150, 180) then
    raise exception 'Invalid session_duration: %', p_session_duration using errcode = '22023';
  end if;

  if p_targets_hit < 0 or p_targets_missed < 0 or p_total_shots <> (p_targets_hit + p_targets_missed) then
    raise exception 'Shot count mismatch: total_shots must equal targets_hit + targets_missed.' using errcode = '22023';
  end if;

  if p_total_shots > (p_session_duration * 25) then
    raise exception 'Implausible shot rate for session duration.' using errcode = '22023';
  end if;

  if p_total_score < 0 or p_total_score > (p_session_duration * 15000) then
    raise exception 'Implausible score for session duration.' using errcode = '22023';
  end if;

  if p_accuracy < 0 or p_accuracy > 100 then
    raise exception 'Accuracy out of range [0, 100].' using errcode = '22023';
  end if;

  if not v_is_tracking and p_total_shots > 0 then
    v_expected_accuracy := pg_catalog.round((p_targets_hit::numeric / p_total_shots::numeric) * 100, 1);
    if pg_catalog.abs(p_accuracy - v_expected_accuracy) > 0.5 then
      raise exception 'Accuracy (%) inconsistent with hits/shots (% / %).', p_accuracy, p_targets_hit, p_total_shots using errcode = '22023';
    end if;
  end if;

  if v_is_tracking and p_tracking_time_sec is not null and p_tracking_time_sec > (p_session_duration + 1.0) then
    raise exception 'tracking_time_sec cannot exceed session_duration.' using errcode = '22023';
  end if;

  if p_extra_metrics is null or pg_catalog.jsonb_typeof(p_extra_metrics) <> 'object' then
    raise exception 'extra_metrics must be a JSON object.' using errcode = '22023';
  end if;

  if p_summary_metrics is null or pg_catalog.jsonb_typeof(p_summary_metrics) <> 'object' then
    raise exception 'summary_metrics must be a JSON object.' using errcode = '22023';
  end if;

  if p_config_snapshot is null or pg_catalog.jsonb_typeof(p_config_snapshot) <> 'object' then
    raise exception 'config_snapshot must be a JSON object.' using errcode = '22023';
  end if;

  v_clamped_rating := case
    when p_mode_rating is null then null
    else least(100::numeric, greatest(0::numeric, pg_catalog.round(p_mode_rating, 2)))
  end;

  v_completed_at := coalesce(p_completed_at, pg_catalog.now());
  if v_completed_at > (pg_catalog.now() + interval '5 minutes') then
    v_completed_at := pg_catalog.now();
  end if;

  v_acq_speed := pg_catalog.round(p_targets_hit::numeric / p_session_duration::numeric, 2);

  begin
    insert into public.training_sessions (
      user_id,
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
      interrupted,
      summary_metrics,
      config_snapshot
    )
    values (
      v_user_id,
      p_client_submission_id,
      p_training_mode,
      v_category,
      v_preset,
      coalesce(p_is_benchmark, false),
      p_seed,
      p_weapon_type,
      p_arena_environment,
      p_target_shape,
      p_target_size,
      p_target_diameter_mm,
      p_crosshair_style,
      p_session_duration,
      p_total_score,
      p_accuracy,
      p_targets_hit,
      p_targets_missed,
      p_total_shots,
      v_completed_at,
      v_clamped_rating,
      p_mode_tier,
      p_metrics_version,
      coalesce(p_interrupted, false),
      p_summary_metrics,
      p_config_snapshot
    )
    returning id into v_session_id;
  exception when unique_violation then
    if p_client_submission_id is not null then
      select s.id into v_existing_id
      from public.training_sessions s
      where s.user_id = v_user_id
        and s.client_submission_id = p_client_submission_id;
      if v_existing_id is not null then
        return pg_catalog.jsonb_build_object(
          'session_id', v_existing_id,
          'duplicate', true
        );
      end if;
    end if;
    raise;
  end;

  insert into public.session_metrics (
    session_id,
    user_id,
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
  values (
    v_session_id,
    v_user_id,
    p_average_reaction_time_ms,
    p_fastest_reaction_ms,
    p_average_hit_interval_ms,
    v_acq_speed,
    p_tracking_accuracy,
    p_tracking_time_sec,
    p_wrong_selections,
    p_missed_opportunities,
    p_targets_eliminated,
    p_targets_escaped,
    p_peak_difficulty,
    p_extra_metrics
  );

  if p_compressed_telemetry is not null and pg_catalog.jsonb_typeof(p_compressed_telemetry) = 'object' then
    v_byte_size := coalesce(p_telemetry_byte_size, 0);
    if v_byte_size >= 0 and v_byte_size <= 250000 then
      insert into public.session_events (
        session_id,
        user_id,
        metrics_version,
        compressed_telemetry,
        byte_size
      )
      values (
        v_session_id,
        v_user_id,
        coalesce(p_metrics_version, '3.0.0'),
        p_compressed_telemetry,
        v_byte_size
      )
      on conflict (session_id) do nothing;
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'session_id', v_session_id,
    'duplicate', false
  );
end;
$$;

revoke all on function public.submit_training_session_v3(
  uuid, text, text, text, text, text, integer, text, integer,
  integer, numeric, integer, integer, integer, timestamptz,
  integer, integer, integer, numeric, numeric, integer, integer,
  integer, integer, numeric, jsonb, text, boolean, bigint,
  numeric, text, text, boolean, jsonb, jsonb, jsonb, integer
) from public, anon;

grant execute on function public.submit_training_session_v3(
  uuid, text, text, text, text, text, integer, text, integer,
  integer, numeric, integer, integer, integer, timestamptz,
  integer, integer, integer, numeric, numeric, integer, integer,
  integer, integer, numeric, jsonb, text, boolean, bigint,
  numeric, text, text, boolean, jsonb, jsonb, jsonb, integer
) to authenticated;

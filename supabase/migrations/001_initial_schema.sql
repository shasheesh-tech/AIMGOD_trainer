-- =============================================================================
-- AimGODLabX Stage 2 — Hardened PostgreSQL Schema, RLS, Composite FKs & RPCs
-- Execute this script in the Supabase Dashboard -> SQL Editor.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Hardened Trigger Helper & Authoritative Mode -> Category Resolver
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

create or replace function public.resolve_training_category(p_mode text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_mode
    when 'gridshot' then 'flick'
    when 'sixshot' then 'flick'
    when 'spidershot' then 'flick'
    when 'microshot' then 'flick'
    when 'static_practice' then 'flick'
    when 'strafeshot' then 'tracking'
    when 'motionshot' then 'tracking'
    when 'reactive_tracking' then 'tracking'
    when 'sequential_switching' then 'switching'
    when 'multi_target_switching' then 'switching'
    when 'priority_switching' then 'switching'
    when 'reactionshot' then 'reaction'
    when 'reflexshot' then 'reaction'
    when 'popup_reaction' then 'reaction'
    when 'survivalshot' then 'survival'
    when 'falling_targets' then 'survival'
    when 'incoming_targets' then 'survival'
    else null
  end;
$$;

revoke all on function public.resolve_training_category(text) from public, anon;
grant execute on function public.resolve_training_category(text) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. PROFILES (1:1 extension of auth.users; auto-provisioned by trigger)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (
    username is null or username ~ '^[A-Z0-9_-]{3,20}$'
  ),
  constraint profiles_display_name_len check (
    display_name is null or (char_length(display_name) between 1 and 40)
  ),
  constraint profiles_avatar_url_https check (
    avatar_url is null or (char_length(avatar_url) <= 512 and avatar_url ~ '^https://')
  )
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (username, display_name, avatar_url) on table public.profiles to authenticated;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
-- Profiles are provisioned strictly by the auth.users trigger; no direct client insert.

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
-- Profile deletion cascades automatically when auth.users is deleted.

-- -----------------------------------------------------------------------------
-- 3. USER SETTINGS (Persistent dashboard & arena preferences)
-- -----------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  preferred_mode text not null default 'gridshot'
    check (public.resolve_training_category(preferred_mode) is not null),
  preferred_weapon text not null default 'pistol'
    check (preferred_weapon in ('pistol', 'assault_rifle', 'sniper', 'dmr')),
  preferred_environment text not null default 'cyber_dark'
    check (preferred_environment in (
      'graybox_pro', 'void_space', 'orbital_deck', 'ember_forge', 'neon_grid',
      'solar_sandstone', 'cyber_dark', 'tactical_gray', 'arctic_white', 'deep_ocean'
    )),
  preferred_crosshair text not null default 'plus'
    check (preferred_crosshair in ('dot', 'plus', 'diamond', 'open_plus', 'plus_no_center')),
  preferred_target_shape text not null default 'sphere'
    check (preferred_target_shape in ('sphere', 'box', 'cylinder', 'torus', 'diamond', 'triangle', 'custom')),
  preferred_target_size text not null default 'medium'
    check (preferred_target_size in ('small', 'medium', 'large', 'custom')),
  preferred_custom_size_mm integer not null default 120
    check (preferred_custom_size_mm between 30 and 400),
  preferred_duration integer not null default 30
    check (preferred_duration in (15, 30, 60, 90, 120, 150, 180)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

alter table public.user_settings enable row level security;
alter table public.user_settings force row level security;

revoke all on table public.user_settings from public, anon, authenticated;
grant select, insert on table public.user_settings to authenticated;
grant update (
  preferred_mode,
  preferred_weapon,
  preferred_environment,
  preferred_crosshair,
  preferred_target_shape,
  preferred_target_size,
  preferred_custom_size_mm,
  preferred_duration
) on table public.user_settings to authenticated;

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own"
  on public.user_settings for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own"
  on public.user_settings for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own"
  on public.user_settings for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;

-- -----------------------------------------------------------------------------
-- 4. TRAINING SESSIONS (Immutable completed session records; written via RPC)
-- -----------------------------------------------------------------------------
create table if not exists public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_submission_id uuid,
  training_mode text not null
    check (public.resolve_training_category(training_mode) is not null),
  training_category text not null
    check (training_category in ('flick', 'tracking', 'switching', 'reaction', 'survival')),
  weapon_type text not null
    check (weapon_type in ('pistol', 'assault_rifle', 'sniper', 'dmr')),
  arena_environment text not null
    check (arena_environment in (
      'graybox_pro', 'void_space', 'orbital_deck', 'ember_forge', 'neon_grid',
      'solar_sandstone', 'cyber_dark', 'tactical_gray', 'arctic_white', 'deep_ocean'
    )),
  target_shape text not null default 'sphere'
    check (target_shape in ('sphere', 'box', 'cylinder', 'torus', 'diamond', 'triangle', 'custom')),
  target_size text not null default 'medium'
    check (target_size in ('small', 'medium', 'large', 'custom')),
  target_diameter_mm integer not null default 120
    check (target_diameter_mm between 30 and 400),
  crosshair_style text not null default 'plus'
    check (crosshair_style in ('dot', 'plus', 'diamond', 'open_plus', 'plus_no_center')),
  session_duration integer not null
    check (session_duration in (15, 30, 60, 90, 120, 150, 180)),
  total_score integer not null default 0
    check (total_score between 0 and 1000000),
  accuracy numeric(5,2) not null default 0
    check (accuracy >= 0 and accuracy <= 100),
  targets_hit integer not null default 0
    check (targets_hit >= 0),
  targets_missed integer not null default 0
    check (targets_missed >= 0),
  total_shots integer not null default 0
    check (total_shots >= 0),
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint training_sessions_mode_cat_match
    check (training_category = public.resolve_training_category(training_mode)),
  constraint training_sessions_shots_sum
    check (total_shots = targets_hit + targets_missed),
  constraint uq_training_sessions_id_user
    unique (id, user_id)
);

-- Idempotency index preventing duplicate submissions on double-click/retry
create unique index if not exists uq_training_sessions_user_submission
  on public.training_sessions (user_id, client_submission_id)
  where client_submission_id is not null;

-- Covering/composite indexes tailored for paginated History & AI Analytics
create index if not exists idx_training_sessions_user_completed
  on public.training_sessions (user_id, completed_at desc, id desc);

create index if not exists idx_training_sessions_user_mode
  on public.training_sessions (user_id, training_mode, completed_at desc);

create index if not exists idx_training_sessions_user_category
  on public.training_sessions (user_id, training_category, completed_at desc);

alter table public.training_sessions enable row level security;
alter table public.training_sessions force row level security;

-- Completed sessions cannot be inserted or edited arbitrarily via REST table endpoints
revoke all on table public.training_sessions from public, anon, authenticated;
grant select, delete on table public.training_sessions to authenticated;

drop policy if exists "training_sessions_select_own" on public.training_sessions;
create policy "training_sessions_select_own"
  on public.training_sessions for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "training_sessions_insert_own" on public.training_sessions;
drop policy if exists "training_sessions_update_own" on public.training_sessions;

drop policy if exists "training_sessions_delete_own" on public.training_sessions;
create policy "training_sessions_delete_own"
  on public.training_sessions for delete
  to authenticated
  using (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 5. SESSION METRICS (Immutable; composite FK strictly binds ownership)
-- -----------------------------------------------------------------------------
create table if not exists public.session_metrics (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique,
  user_id uuid not null,
  average_reaction_time_ms integer
    check (average_reaction_time_ms is null or average_reaction_time_ms between 0 and 30000),
  fastest_reaction_ms integer
    check (fastest_reaction_ms is null or fastest_reaction_ms between 0 and 30000),
  average_hit_interval_ms integer
    check (average_hit_interval_ms is null or average_hit_interval_ms between 0 and 30000),
  target_acquisition_speed numeric(6,2)
    check (target_acquisition_speed is null or target_acquisition_speed between 0 and 30),
  tracking_accuracy numeric(5,2)
    check (tracking_accuracy is null or (tracking_accuracy >= 0 and tracking_accuracy <= 100)),
  tracking_time_sec numeric(6,2)
    check (tracking_time_sec is null or tracking_time_sec between 0 and 185),
  wrong_selections integer
    check (wrong_selections is null or wrong_selections >= 0),
  missed_opportunities integer
    check (missed_opportunities is null or missed_opportunities >= 0),
  targets_eliminated integer
    check (targets_eliminated is null or targets_eliminated >= 0),
  targets_escaped integer
    check (targets_escaped is null or targets_escaped >= 0),
  peak_difficulty numeric(4,2)
    check (peak_difficulty is null or (peak_difficulty >= 1 and peak_difficulty <= 10)),
  extra_metrics jsonb not null default '{}'::jsonb
    check (jsonb_typeof(extra_metrics) = 'object'),
  created_at timestamptz not null default now(),
  constraint fk_session_metrics_session_owner
    foreign key (session_id, user_id)
    references public.training_sessions (id, user_id)
    on delete cascade,
  constraint session_metrics_reaction_order
    check (
      fastest_reaction_ms is null
      or average_reaction_time_ms is null
      or average_reaction_time_ms = 0
      or fastest_reaction_ms <= average_reaction_time_ms
    )
);

create index if not exists idx_session_metrics_user_created
  on public.session_metrics (user_id, created_at desc);

alter table public.session_metrics enable row level security;
alter table public.session_metrics force row level security;

revoke all on table public.session_metrics from public, anon, authenticated;
grant select on table public.session_metrics to authenticated;

drop policy if exists "session_metrics_select_own" on public.session_metrics;
create policy "session_metrics_select_own"
  on public.session_metrics for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "session_metrics_insert_own" on public.session_metrics;
drop policy if exists "session_metrics_update_own" on public.session_metrics;
drop policy if exists "session_metrics_delete_own" on public.session_metrics;

-- -----------------------------------------------------------------------------
-- 6. Hardened Auth Registration Trigger (Strict search_path & sanitization)
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_raw_name text;
  v_clean_username text;
  v_display_name text;
  v_avatar_url text;
begin
  v_raw_name := coalesce(
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    pg_catalog.split_part(coalesce(new.email, ''), '@', 1),
    'OPERATIVE'
  );

  v_clean_username := pg_catalog.upper(pg_catalog.regexp_replace(v_raw_name, '[^a-zA-Z0-9_-]', '', 'g'));
  if pg_catalog.char_length(v_clean_username) < 3 then
    v_clean_username := 'OP_' || pg_catalog.substr(pg_catalog.replace(new.id::text, '-', ''), 1, 6);
  end if;
  v_clean_username := pg_catalog.substr(v_clean_username, 1, 20);

  v_display_name := coalesce(
    nullif(pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(new.raw_user_meta_data ->> 'display_name', ''), '[[:cntrl:]]', '', 'g')), ''),
    v_clean_username
  );
  v_display_name := pg_catalog.substr(v_display_name, 1, 40);

  v_avatar_url := nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'avatar_url', '')), '');
  if v_avatar_url is not null and (pg_catalog.char_length(v_avatar_url) > 512 or v_avatar_url !~ '^https://') then
    v_avatar_url := null;
  end if;

  begin
    insert into public.profiles (id, username, display_name, avatar_url)
    values (new.id, v_clean_username, v_display_name, v_avatar_url)
    on conflict (id) do nothing;
  exception when unique_violation then
    insert into public.profiles (id, username, display_name, avatar_url)
    values (
      new.id,
      pg_catalog.substr(v_clean_username, 1, 14) || '_' || pg_catalog.substr(pg_catalog.replace(new.id::text, '-', ''), 1, 4),
      v_display_name,
      v_avatar_url
    )
    on conflict (id) do nothing;
  end;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- One-time safe backfill for any auth.users created before this migration ran
insert into public.profiles (id, username, display_name)
select
  u.id,
  'OP_' || substr(replace(u.id::text, '-', ''), 1, 6),
  coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(u.email, ''), '@', 1), 'OPERATIVE')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

insert into public.user_settings (user_id)
select p.id
from public.profiles p
where not exists (select 1 from public.user_settings s where s.user_id = p.id)
on conflict (user_id) do nothing;

-- -----------------------------------------------------------------------------
-- 7. Atomic, Validated, Idempotent Session Submission RPC
-- -----------------------------------------------------------------------------
create or replace function public.submit_training_session(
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
  p_extra_metrics jsonb default '{}'::jsonb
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
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required to store training sessions.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'Operative profile not provisioned for current account.' using errcode = '23503';
  end if;

  -- Idempotency check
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

  -- Authoritative server-side mode -> category resolution
  v_category := public.resolve_training_category(p_training_mode);
  if v_category is null then
    raise exception 'Invalid training_mode: %', coalesce(p_training_mode, '<null>') using errcode = '22023';
  end if;
  v_is_tracking := (v_category = 'tracking');

  -- Engine plausibility & mathematical consistency checks
  if p_session_duration not in (15, 30, 60, 90, 120, 150, 180) then
    raise exception 'Invalid session_duration: %', p_session_duration using errcode = '22023';
  end if;

  if p_targets_hit < 0 or p_targets_missed < 0 or p_total_shots <> (p_targets_hit + p_targets_missed) then
    raise exception 'Shot count mismatch: total_shots must equal targets_hit + targets_missed.' using errcode = '22023';
  end if;

  -- Max physical click/tick cap to reject obviously malformed/overflowed client payloads
  if p_total_shots > (p_session_duration * 25) then
    raise exception 'Implausible shot rate for session duration.' using errcode = '22023';
  end if;

  if p_total_score < 0 or p_total_score > (p_session_duration * 4000) then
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

  -- Clamp completed_at safely to avoid far-future backdating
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
      completed_at
    )
    values (
      v_user_id,
      p_client_submission_id,
      p_training_mode,
      v_category,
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
      v_completed_at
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

  return pg_catalog.jsonb_build_object(
    'session_id', v_session_id,
    'duplicate', false
  );
end;
$$;

revoke all on function public.submit_training_session(
  uuid, text, text, text, text, text, integer, text, integer,
  integer, numeric, integer, integer, integer, timestamptz,
  integer, integer, integer, numeric, numeric, integer, integer,
  integer, integer, numeric, jsonb
) from public, anon;

grant execute on function public.submit_training_session(
  uuid, text, text, text, text, text, integer, text, integer,
  integer, numeric, integer, integer, integer, timestamptz,
  integer, integer, integer, numeric, numeric, integer, integer,
  integer, integer, numeric, jsonb
) to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Analytics & AI Coach Aggregation RPC (SECURITY INVOKER; RLS-enforced)
-- -----------------------------------------------------------------------------
create or replace function public.get_user_training_summary(p_days integer default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with bounded as (
    select
      s.id,
      s.training_mode,
      s.training_category,
      s.total_score,
      s.accuracy,
      s.targets_hit,
      s.targets_missed,
      s.session_duration,
      s.completed_at,
      m.average_reaction_time_ms,
      m.fastest_reaction_ms,
      m.target_acquisition_speed
    from public.training_sessions s
    left join public.session_metrics m
      on m.session_id = s.id and m.user_id = s.user_id
    where s.user_id = auth.uid()
      and s.completed_at >= (pg_catalog.now() - pg_catalog.make_interval(days => greatest(1, least(coalesce(p_days, 30), 365))))
  ),
  by_category as (
    select
      training_category,
      count(*)::integer as sessions,
      pg_catalog.round(avg(total_score), 1) as avg_score,
      max(total_score)::integer as best_score,
      pg_catalog.round(avg(accuracy), 2) as avg_accuracy,
      pg_catalog.round(avg(nullif(average_reaction_time_ms, 0)), 1) as avg_reaction_ms
    from bounded
    group by training_category
  ),
  by_mode as (
    select
      training_mode,
      max(total_score)::integer as personal_best,
      count(*)::integer as sessions,
      pg_catalog.round(avg(accuracy), 2) as avg_accuracy
    from bounded
    group by training_mode
  )
  select pg_catalog.jsonb_build_object(
    'window_days', greatest(1, least(coalesce(p_days, 30), 365)),
    'total_sessions', (select count(*)::integer from bounded),
    'overall_avg_accuracy', (select pg_catalog.round(avg(accuracy), 2) from bounded),
    'overall_avg_reaction_ms', (select pg_catalog.round(avg(nullif(average_reaction_time_ms, 0)), 1) from bounded),
    'categories', coalesce((select pg_catalog.jsonb_agg(row_to_json(by_category)) from by_category), '[]'::jsonb),
    'modes', coalesce((select pg_catalog.jsonb_agg(row_to_json(by_mode)) from by_mode), '[]'::jsonb)
  );
$$;

revoke all on function public.get_user_training_summary(integer) from public, anon;
grant execute on function public.get_user_training_summary(integer) to authenticated;

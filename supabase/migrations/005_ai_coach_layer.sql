-- =============================================================================
-- AimGODLabX — Migration 005: AI Coach Persistence, Quotas & Kill Switch
-- Additive migration. Note: Row-Level Security (RLS) isolates user data per
-- authenticated account in Postgres; messages are NOT encrypted at rest by client.
-- =============================================================================

-- 1. Cached structured AI briefings (keyed by session + payload_hash)
create table if not exists public.coach_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  session_id uuid not null,
  payload_hash text not null,
  provider text not null,
  model text not null,
  prompt_version text not null,
  knowledge_version text not null,
  is_fallback boolean not null default false,
  report_json jsonb not null,
  created_at timestamptz not null default now(),
  constraint uq_coach_reports_cache unique (user_id, session_id, payload_hash),
  constraint fk_coach_reports_session_owner
    foreign key (session_id, user_id)
    references public.training_sessions(id, user_id)
    on delete cascade
);

create index if not exists idx_coach_reports_user_session
  on public.coach_reports (user_id, session_id, created_at desc);

alter table public.coach_reports enable row level security;
alter table public.coach_reports force row level security;

revoke all on table public.coach_reports from public, anon, authenticated;
grant select, insert, delete on table public.coach_reports to authenticated;

drop policy if exists "coach_reports_select_own" on public.coach_reports;
create policy "coach_reports_select_own"
  on public.coach_reports for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "coach_reports_insert_own" on public.coach_reports;
create policy "coach_reports_insert_own"
  on public.coach_reports for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "coach_reports_delete_own" on public.coach_reports;
create policy "coach_reports_delete_own"
  on public.coach_reports for delete
  to authenticated
  using (auth.uid() = user_id);

-- 2. Per-session Coach Chat history (RLS-isolated per user; NOT client-encrypted)
create table if not exists public.coach_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  session_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 2000),
  running_summary text not null default '',
  provider text not null default 'deterministic',
  created_at timestamptz not null default now(),
  constraint fk_coach_messages_session_owner
    foreign key (session_id, user_id)
    references public.training_sessions(id, user_id)
    on delete cascade
);

create index if not exists idx_coach_messages_session_time
  on public.coach_messages (user_id, session_id, created_at asc);

alter table public.coach_messages enable row level security;
alter table public.coach_messages force row level security;

revoke all on table public.coach_messages from public, anon, authenticated;
grant select, insert, delete on table public.coach_messages to authenticated;

drop policy if exists "coach_messages_select_own" on public.coach_messages;
create policy "coach_messages_select_own"
  on public.coach_messages for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "coach_messages_insert_own" on public.coach_messages;
create policy "coach_messages_insert_own"
  on public.coach_messages for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "coach_messages_delete_own" on public.coach_messages;
create policy "coach_messages_delete_own"
  on public.coach_messages for delete
  to authenticated
  using (auth.uid() = user_id);

-- 3. Per-user & global daily quota counters + runtime kill switch
create table if not exists public.coach_usage_daily (
  user_id uuid not null references public.profiles(id) on delete cascade,
  usage_date date not null default current_date,
  call_count integer not null default 0 check (call_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, usage_date)
);

alter table public.coach_usage_daily enable row level security;
alter table public.coach_usage_daily force row level security;

revoke all on table public.coach_usage_daily from public, anon, authenticated;
grant select on table public.coach_usage_daily to authenticated;

drop policy if exists "coach_usage_daily_select_own" on public.coach_usage_daily;
create policy "coach_usage_daily_select_own"
  on public.coach_usage_daily for select
  to authenticated
  using (auth.uid() = user_id);

create table if not exists public.coach_global_daily (
  usage_date date primary key default current_date,
  total_calls integer not null default 0 check (total_calls >= 0),
  updated_at timestamptz not null default now()
);

alter table public.coach_global_daily enable row level security;
alter table public.coach_global_daily force row level security;
revoke all on table public.coach_global_daily from public, anon, authenticated;

create table if not exists public.coach_config_flags (
  id text primary key,
  kill_switch boolean not null default false,
  resting_message text not null default 'AI Coach is resting right now to keep daily budgets balanced. Deterministic insights remain active.',
  updated_at timestamptz not null default now()
);

insert into public.coach_config_flags (id, kill_switch)
values ('global', false)
on conflict (id) do nothing;

alter table public.coach_config_flags enable row level security;
alter table public.coach_config_flags force row level security;
revoke all on table public.coach_config_flags from public, anon;
grant select on table public.coach_config_flags to authenticated;

drop policy if exists "coach_flags_read_auth" on public.coach_config_flags;
create policy "coach_flags_read_auth"
  on public.coach_config_flags for select
  to authenticated
  using (true);

-- 4. Atomic quota & kill-switch gatekeeper (hardened search_path)
create or replace function public.consume_coach_quota(
  p_user_cap integer default 25,
  p_global_cap integer default 2500
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_today date;
  v_kill boolean;
  v_resting_msg text;
  v_user_calls integer;
  v_global_calls integer;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required for AI Coach usage.' using errcode = '42501';
  end if;

  select kill_switch, resting_message
    into v_kill, v_resting_msg
  from public.coach_config_flags
  where id = 'global';

  if coalesce(v_kill, false) then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', 'kill_switch',
      'message', coalesce(v_resting_msg, 'AI Coach is resting right now.')
    );
  end if;

  v_today := pg_catalog.current_date;

  insert into public.coach_global_daily (usage_date, total_calls)
  values (v_today, 0)
  on conflict (usage_date) do nothing;

  select total_calls into v_global_calls
  from public.coach_global_daily
  where usage_date = v_today
  for update;

  if v_global_calls >= greatest(1, p_global_cap) then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', 'global_budget',
      'message', 'AI Coach reached today''s shared daily budget and is resting until tomorrow.'
    );
  end if;

  insert into public.coach_usage_daily (user_id, usage_date, call_count)
  values (v_user_id, v_today, 0)
  on conflict (user_id, usage_date) do nothing;

  select call_count into v_user_calls
  from public.coach_usage_daily
  where user_id = v_user_id and usage_date = v_today
  for update;

  if v_user_calls >= greatest(1, p_user_cap) then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'reason', 'user_cap',
      'message', 'You have reached your daily AI Coach message allowance. Deterministic insights remain active.'
    );
  end if;

  update public.coach_global_daily
     set total_calls = total_calls + 1, updated_at = pg_catalog.now()
   where usage_date = v_today;

  update public.coach_usage_daily
     set call_count = call_count + 1, updated_at = pg_catalog.now()
   where user_id = v_user_id and usage_date = v_today;

  return pg_catalog.jsonb_build_object(
    'allowed', true,
    'user_calls', v_user_calls + 1,
    'user_cap', p_user_cap
  );
end;
$$;

revoke all on function public.consume_coach_quota(integer, integer) from public, anon;
grant execute on function public.consume_coach_quota(integer, integer) to authenticated;

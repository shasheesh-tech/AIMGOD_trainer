-- =============================================================================
-- AimGODLabX — Migration 008: Scoring v4 First-Person Camera (Gridshot Pilot)
-- Separates new First-Person Pointer-Lock Gridshot scores (scoring_version = 4)
-- from legacy fixed-camera scores (v1..v3), while keeping fixed-camera drills
-- on Scoring v3. Execute in Supabase SQL Editor.
-- =============================================================================

create or replace function public.get_drill_leaderboard(
  p_mode text,
  p_limit integer default 50
)
returns table (
  rank_position bigint,
  total_players bigint,
  user_id uuid,
  player_name text,
  best_score integer,
  mode_rating numeric,
  mode_tier text,
  accuracy numeric,
  completed_at timestamptz,
  is_current_user boolean
)
language sql
security definer
set search_path = ''
as $$
  with per_player as (
    select distinct on (s.user_id)
      s.user_id,
      s.total_score as best_score,
      s.mode_rating,
      coalesce(s.mode_tier, 'Unranked') as mode_tier,
      s.accuracy,
      s.completed_at
    from public.training_sessions s
    where s.training_mode = p_mode
      and s.is_ranked_eligible = true
      and coalesce(s.scoring_version, 1) = (
        case
          when p_mode = 'gridshot' then 4
          else 3
        end
      )
    order by s.user_id, s.total_score desc, s.mode_rating desc nulls last, s.completed_at asc
  ),
  ranked as (
    select
      row_number() over (
        order by pp.best_score desc, pp.mode_rating desc nulls last, pp.completed_at asc
      ) as rank_position,
      count(*) over () as total_players,
      pp.user_id,
      coalesce(
        nullif(pg_catalog.btrim(p.display_name), ''),
        nullif(pg_catalog.btrim(p.username), ''),
        'Operative'
      ) as player_name,
      pp.best_score,
      pp.mode_rating,
      pp.mode_tier,
      pp.accuracy,
      pp.completed_at,
      (pp.user_id = auth.uid()) as is_current_user
    from per_player pp
    left join public.profiles p on p.id = pp.user_id
  )
  select
    r.rank_position,
    r.total_players,
    r.user_id,
    r.player_name,
    r.best_score,
    r.mode_rating,
    r.mode_tier,
    r.accuracy,
    r.completed_at,
    r.is_current_user
  from ranked r
  order by r.rank_position asc
  limit least(100, greatest(1, coalesce(p_limit, 50)));
$$;

grant execute on function public.get_drill_leaderboard(text, integer) to authenticated, anon;

create or replace function public.get_player_mode_positions()
returns table (
  training_mode text,
  rank_position bigint,
  total_players bigint,
  your_best_score integer,
  top_score integer
)
language sql
security definer
set search_path = ''
as $$
  with per_player as (
    select distinct on (s.training_mode, s.user_id)
      s.training_mode,
      s.user_id,
      s.total_score as best_score,
      s.mode_rating,
      s.completed_at
    from public.training_sessions s
    where s.is_ranked_eligible = true
      and coalesce(s.scoring_version, 1) = (
        case
          when s.training_mode = 'gridshot' then 4
          else 3
        end
      )
    order by s.training_mode, s.user_id, s.total_score desc, s.mode_rating desc nulls last, s.completed_at asc
  ),
  ranked as (
    select
      pp.training_mode,
      pp.user_id,
      pp.best_score,
      row_number() over (
        partition by pp.training_mode
        order by pp.best_score desc, pp.mode_rating desc nulls last, pp.completed_at asc
      ) as rank_position,
      count(*) over (partition by pp.training_mode) as total_players,
      max(pp.best_score) over (partition by pp.training_mode) as top_score
    from per_player pp
  )
  select
    r.training_mode,
    r.rank_position,
    r.total_players,
    r.best_score as your_best_score,
    r.top_score
  from ranked r
  where r.user_id = auth.uid();
$$;

grant execute on function public.get_player_mode_positions() to authenticated;

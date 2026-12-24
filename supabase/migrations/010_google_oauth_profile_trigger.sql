-- =============================================================================
-- AimGODLabX — Migration 010: Harden Google OAuth Profile Provisioning Trigger
-- Ensures Google OAuth sign-ups cleanly extract full_name / name / picture
-- metadata and never fail on username collisions or display_name length limits.
-- Safe, idempotent migration. Execute in Supabase SQL Editor.
-- =============================================================================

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
  v_id_suffix text;
begin
  v_raw_name := coalesce(
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'username'), ''),
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'name'), ''),
    pg_catalog.split_part(coalesce(new.email, ''), '@', 1),
    'OPERATIVE'
  );

  v_id_suffix := pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(new.id::text, '-', ''), 1, 6));
  v_clean_username := pg_catalog.upper(pg_catalog.regexp_replace(v_raw_name, '[^a-zA-Z0-9_-]', '', 'g'));
  if pg_catalog.char_length(v_clean_username) < 3 then
    v_clean_username := 'OP_' || v_id_suffix;
  end if;
  v_clean_username := pg_catalog.substr(v_clean_username, 1, 20);

  v_display_name := coalesce(
    nullif(
      pg_catalog.btrim(
        pg_catalog.regexp_replace(
          coalesce(
            new.raw_user_meta_data ->> 'display_name',
            new.raw_user_meta_data ->> 'full_name',
            new.raw_user_meta_data ->> 'name',
            ''
          ),
          '[[:cntrl:]]',
          '',
          'g'
        )
      ),
      ''
    ),
    v_clean_username
  );
  v_display_name := pg_catalog.substr(v_display_name, 1, 40);

  v_avatar_url := nullif(
    pg_catalog.btrim(
      coalesce(
        new.raw_user_meta_data ->> 'avatar_url',
        new.raw_user_meta_data ->> 'picture',
        ''
      )
    ),
    ''
  );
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
      pg_catalog.substr(v_clean_username, 1, 13) || '_' || pg_catalog.substr(v_id_suffix, 1, 6),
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

-- Backfill any existing auth.users rows that lack a profile or user_settings record
insert into public.profiles (id, username, display_name)
select
  u.id,
  'OP_' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(u.id::text, '-', ''), 1, 6)),
  pg_catalog.substr(
    coalesce(
      nullif(pg_catalog.btrim(u.raw_user_meta_data ->> 'display_name'), ''),
      nullif(pg_catalog.btrim(u.raw_user_meta_data ->> 'full_name'), ''),
      nullif(pg_catalog.btrim(u.raw_user_meta_data ->> 'name'), ''),
      nullif(pg_catalog.split_part(coalesce(u.email, ''), '@', 1), ''),
      'OPERATIVE'
    ),
    1,
    40
  )
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

insert into public.user_settings (user_id)
select p.id
from public.profiles p
where not exists (select 1 from public.user_settings s where s.user_id = p.id)
on conflict (user_id) do nothing;

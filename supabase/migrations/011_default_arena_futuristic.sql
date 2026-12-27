-- =============================================================================
-- AimGODLabX — Migration 011: Default Arena = Tactical Indoor Range
-- Sets preferred_environment default to 'graybox_pro' (Tactical Indoor Range)
-- for newly created accounts without modifying any existing saved rows.
-- =============================================================================

alter table public.user_settings
  alter column preferred_environment set default 'graybox_pro';

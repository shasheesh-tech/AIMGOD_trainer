-- =============================================================================
-- AimGODLabX — Migration 009: Profile Mouse / Touchpad Sensitivity Setting
-- Stores per-user FPS pointer-lock sensitivity (0.0 to 5.0 in 0.1 steps).
-- Safe, additive migration. Execute in Supabase SQL Editor.
-- =============================================================================

alter table public.user_settings
  add column if not exists preferred_fps_sensitivity numeric(4, 2)
  default 0.50
  check (preferred_fps_sensitivity >= 0 and preferred_fps_sensitivity <= 5);

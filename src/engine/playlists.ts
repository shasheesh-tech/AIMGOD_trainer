import type { DifficultyPreset, SessionDuration, ShootingMode } from '../types';
import { SeededRng } from './scenarios/prng';

export interface PlaylistStep {
  mode: ShootingMode;
  duration: SessionDuration;
  difficulty: DifficultyPreset;
}

export interface TrainingPlaylist {
  id: string;
  name: string;
  tagline: string;
  isCustom?: boolean;
  steps: PlaylistStep[];
}

const CUSTOM_PLAYLISTS_STORAGE_KEY = 'aimgod_custom_playlists_v1';

export const BUILTIN_PLAYLISTS: TrainingPlaylist[] = [
  {
    id: 'daily_warmup',
    name: 'Daily Warm-Up',
    tagline: 'Balanced 6-minute activation across static, tracking, switching & reflex.',
    steps: [
      { mode: 'gridshot', duration: 60, difficulty: 'standard' },
      { mode: 'smooth_precision_track', duration: 60, difficulty: 'standard' },
      { mode: 'speed_switch', duration: 60, difficulty: 'standard' },
      { mode: 'headshot_line', duration: 60, difficulty: 'standard' },
      { mode: 'decision_shot', duration: 60, difficulty: 'standard' },
      { mode: 'streak_mode', duration: 60, difficulty: 'standard' },
    ],
  },
  {
    id: 'flick_focus',
    name: 'Flick & Click Precision',
    tagline: 'Builds crisp stopping power, head-level placement, and micro corrections.',
    steps: [
      { mode: 'snap_tiles', duration: 60, difficulty: 'standard' },
      { mode: 'sixshot', duration: 60, difficulty: 'standard' },
      { mode: 'headshot_line', duration: 60, difficulty: 'standard' },
      { mode: 'long_range_micro', duration: 60, difficulty: 'standard' },
      { mode: 'reading_wall', duration: 60, difficulty: 'standard' },
      { mode: 'wide_flick', duration: 60, difficulty: 'standard' },
    ],
  },
  {
    id: 'tracking_focus',
    name: 'Tracking Smoothness & Reactivity',
    tagline: 'Pairs smooth orbital smoothness with mirror strafes and vertical air arcs.',
    steps: [
      { mode: 'circle_track', duration: 60, difficulty: 'standard' },
      { mode: 'smooth_precision_track', duration: 60, difficulty: 'standard' },
      { mode: 'strafe_track', duration: 60, difficulty: 'standard' },
      { mode: 'reactive_tracking', duration: 60, difficulty: 'standard' },
      { mode: 'air_track', duration: 60, difficulty: 'standard' },
      { mode: 'healthbar_track', duration: 60, difficulty: 'standard' },
    ],
  },
  {
    id: 'switching_focus',
    name: 'Switching Speed & Discipline',
    tagline: 'Eliminates hesitation between targets across static, dodging, and HP switches.',
    steps: [
      { mode: 'wall_cluster', duration: 60, difficulty: 'standard' },
      { mode: 'speed_switch', duration: 60, difficulty: 'standard' },
      { mode: 'sequential_switching', duration: 60, difficulty: 'standard' },
      { mode: 'evasive_switch', duration: 60, difficulty: 'standard' },
      { mode: 'track_then_switch', duration: 60, difficulty: 'standard' },
    ],
  },
  {
    id: 'reaction_focus',
    name: 'Reaction & Cognitive Sharpness',
    tagline: 'Sharpens raw click reaction, peripheral awareness, and Go/No-Go inhibition.',
    steps: [
      { mode: 'reactionshot', duration: 60, difficulty: 'standard' },
      { mode: 'flash_target', duration: 60, difficulty: 'standard' },
      { mode: 'peripheral_detection', duration: 60, difficulty: 'standard' },
      { mode: 'decision_shot', duration: 60, difficulty: 'standard' },
      { mode: 'bot_peek', duration: 60, difficulty: 'standard' },
    ],
  },
  {
    id: 'full_30m_routine',
    name: 'Full 30-Minute Complete Routine',
    tagline: 'Comprehensive Voltaic-inspired 30-minute development block across every skill pillar.',
    steps: [
      { mode: 'smooth_precision_track', duration: 180, difficulty: 'standard' },
      { mode: 'strafe_track', duration: 180, difficulty: 'standard' },
      { mode: 'air_track', duration: 180, difficulty: 'standard' },
      { mode: 'sixshot', duration: 180, difficulty: 'standard' },
      { mode: 'reading_wall', duration: 180, difficulty: 'standard' },
      { mode: 'microshot', duration: 180, difficulty: 'standard' },
      { mode: 'wide_flick', duration: 180, difficulty: 'standard' },
      { mode: 'speed_switch', duration: 180, difficulty: 'standard' },
      { mode: 'track_then_switch', duration: 180, difficulty: 'standard' },
      { mode: 'streak_mode', duration: 180, difficulty: 'standard' },
    ],
  },
];

/**
 * Returns a playlist's steps; when `shuffleSeed` is provided, rotates/shuffles
 * order deterministically to prevent pattern memorization across repeated sessions.
 */
export function buildPlaylistQueue(
  playlist: TrainingPlaylist,
  shuffle = false,
  shuffleSeed?: number
): PlaylistStep[] {
  const copy = playlist.steps.map((s) => ({ ...s }));
  if (!shuffle || copy.length <= 1) return copy;

  const rng = new SeededRng(shuffleSeed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function getPlaylistTotalMinutes(playlist: TrainingPlaylist): number {
  const totalSec = playlist.steps.reduce((acc, s) => acc + s.duration, 0);
  return Math.max(1, Math.round(totalSec / 60));
}

export function loadCustomPlaylists(): TrainingPlaylist[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PLAYLISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TrainingPlaylist[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPlaylists(lists: TrainingPlaylist[]): void {
  try {
    localStorage.setItem(CUSTOM_PLAYLISTS_STORAGE_KEY, JSON.stringify(lists));
  } catch {
    // ignore storage errors
  }
}

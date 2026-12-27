import type { AudioThemeId, WeaponId } from '../types';

export type AudioChannel = 'ui' | 'fire' | 'hit';

export type UiCueKey = 'select' | 'countdown_3' | 'countdown_2' | 'countdown_1' | 'start';

export type AudioCueOrigin =
  | 'procedural_dsp'
  | 'external_verified'
  | 'external_unverified'
  | 'missing_unverified';

export interface AudioCueSpec {
  /** Stable unique cue ID, e.g. "valorant:pistol" or "valorant:hit_1" */
  id: string;
  label: string;
  /** Tonal or asset reference note */
  reference: string;
  origin: AudioCueOrigin;
  license: string;
  /** True only for verified, redistributable cues */
  verified: boolean;
  /** Relative gain trim (default 1.0) for balancing weapons/hits */
  gainScale?: number;
  /** Optional external asset URL (WAV/OGG/MP3) */
  assetUrl?: string;
  /** Offline synthesizer generating a deterministic AudioBuffer when origin is 'procedural_dsp' */
  synthesize?: (sampleRate: number) => Promise<AudioBuffer>;
}

export interface AudioThemeDefinition {
  id: AudioThemeId;
  name: string;
  shortLabel: string;
  tagline: string;
  origin: AudioCueOrigin;
  license: string;
  verified: boolean;
  weapons: Record<WeaponId, AudioCueSpec>;
  /** Hit cues played sequentially in order (wrapping at length) */
  hits: AudioCueSpec[];
}

export interface FlaggedAudioCue {
  cueId: string;
  label: string;
  severity: 'missing' | 'unverified_license';
  reason: string;
}

export interface ThemePreloadReport {
  themeId: AudioThemeId;
  ready: boolean;
  totalCues: number;
  loadedCues: number;
  flaggedCues: FlaggedAudioCue[];
}

export interface AudioVolumeSettings {
  uiVolume: number;
  fireVolume: number;
  hitVolume: number;
  uiMuted: boolean;
  fireMuted: boolean;
  hitMuted: boolean;
}

export const DEFAULT_AUDIO_VOLUME_SETTINGS: AudioVolumeSettings = {
  uiVolume: 0.55,
  fireVolume: 0.78,
  hitVolume: 0.85,
  uiMuted: false,
  fireMuted: false,
  hitMuted: false,
};

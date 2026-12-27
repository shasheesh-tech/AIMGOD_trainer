import { DEFAULT_AUDIO_THEME_ID, type AudioThemeId } from '../../types';
import type { AudioThemeDefinition } from '../types';
import { VALORANT_AUDIO_THEME } from './valorant';
import { CS2_AUDIO_THEME } from './cs2';

const THEME_REGISTRY = new Map<AudioThemeId, AudioThemeDefinition>();

export function registerAudioTheme(theme: AudioThemeDefinition): void {
  THEME_REGISTRY.set(theme.id, theme);
}

export function getAudioTheme(id?: AudioThemeId): AudioThemeDefinition {
  if (id && THEME_REGISTRY.has(id)) {
    return THEME_REGISTRY.get(id)!;
  }
  return THEME_REGISTRY.get(DEFAULT_AUDIO_THEME_ID) ?? VALORANT_AUDIO_THEME;
}

export function getAllAudioThemes(): AudioThemeDefinition[] {
  return Array.from(THEME_REGISTRY.values());
}

export function hasAudioTheme(id?: AudioThemeId): boolean {
  return Boolean(id && THEME_REGISTRY.has(id));
}

// Built-in modular audio packs
registerAudioTheme(VALORANT_AUDIO_THEME);
registerAudioTheme(CS2_AUDIO_THEME);

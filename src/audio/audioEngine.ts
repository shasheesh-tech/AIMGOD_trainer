import { DEFAULT_AUDIO_THEME_ID, type AudioThemeId, type WeaponId } from '../types';
import {
  clampUnit,
  renderUiCountdownBuffer,
  renderUiSelectBuffer,
  renderUiStartBuffer,
} from './dsp';
import { getAudioTheme } from './themes/registry';
import {
  DEFAULT_AUDIO_VOLUME_SETTINGS,
  type AudioChannel,
  type AudioCueSpec,
  type AudioVolumeSettings,
  type FlaggedAudioCue,
  type ThemePreloadReport,
  type UiCueKey,
} from './types';

const AUDIO_SETTINGS_STORAGE_KEY = 'aimgod_audio_settings_v1';
const AUDIO_THEME_STORAGE_KEY = 'aimgod_audio_theme_v1';
const DEFAULT_SAMPLE_RATE = 44100;

interface ActiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const CHANNEL_MAX_VOICES: Record<AudioChannel, number> = {
  ui: 2,
  fire: 1,
  hit: 1,
};

const CHANNEL_MIN_GAP_MS: Record<AudioChannel, number> = {
  ui: 35,
  fire: 16,
  hit: 16,
};

export function loadSavedAudioVolumeSettings(): AudioVolumeSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_AUDIO_VOLUME_SETTINGS };
  try {
    const raw = localStorage.getItem(AUDIO_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_VOLUME_SETTINGS };
    const p = JSON.parse(raw) as Partial<AudioVolumeSettings>;
    return {
      uiVolume: p.uiVolume !== undefined ? clampUnit(p.uiVolume) : DEFAULT_AUDIO_VOLUME_SETTINGS.uiVolume,
      fireVolume:
        p.fireVolume !== undefined ? clampUnit(p.fireVolume) : DEFAULT_AUDIO_VOLUME_SETTINGS.fireVolume,
      hitVolume:
        p.hitVolume !== undefined ? clampUnit(p.hitVolume) : DEFAULT_AUDIO_VOLUME_SETTINGS.hitVolume,
      uiMuted: Boolean(p.uiMuted),
      fireMuted: Boolean(p.fireMuted),
      hitMuted: Boolean(p.hitMuted),
    };
  } catch {
    return { ...DEFAULT_AUDIO_VOLUME_SETTINGS };
  }
}

export function saveAudioVolumeSettings(settings: AudioVolumeSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadSavedAudioTheme(): AudioThemeId {
  if (typeof window === 'undefined') return DEFAULT_AUDIO_THEME_ID;
  try {
    const raw = localStorage.getItem(AUDIO_THEME_STORAGE_KEY);
    if (raw && raw.trim().length > 0) return raw.trim();
  } catch {
    // ignore
  }
  return DEFAULT_AUDIO_THEME_ID;
}

export function saveAudioTheme(themeId: AudioThemeId): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUDIO_THEME_STORAGE_KEY, themeId);
  } catch {
    // ignore
  }
}

class AimAudioEngine {
  private ctx: AudioContext | null = null;
  private busGains: Record<AudioChannel, GainNode | null> = {
    ui: null,
    fire: null,
    hit: null,
  };

  private volumeSettings: AudioVolumeSettings = loadSavedAudioVolumeSettings();
  private bufferCache = new Map<string, AudioBuffer>();
  private preloadPromises = new Map<AudioThemeId, Promise<ThemePreloadReport>>();
  private preloadReports = new Map<AudioThemeId, ThemePreloadReport>();
  private uiPreloadPromise: Promise<void> | null = null;

  private activeVoices: Record<AudioChannel, ActiveVoice[]> = {
    ui: [],
    fire: [],
    hit: [],
  };
  private lastTriggerMs: Record<AudioChannel, number> = {
    ui: -1000,
    fire: -1000,
    hit: -1000,
  };

  private hitCycleIndex = 0;
  private previewTimerIds = new Set<number>();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const AudioCtxClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return null;

    const ctx = new AudioCtxClass();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.attack.setValueAtTime(0.002, ctx.currentTime);
    compressor.release.setValueAtTime(0.12, ctx.currentTime);
    compressor.connect(ctx.destination);

    const uiGain = ctx.createGain();
    const fireGain = ctx.createGain();
    const hitGain = ctx.createGain();
    uiGain.connect(compressor);
    fireGain.connect(compressor);
    hitGain.connect(compressor);

    this.ctx = ctx;
    this.busGains = { ui: uiGain, fire: fireGain, hit: hitGain };
    this.applyVolumeGains();

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  private getSampleRate(): number {
    return this.ctx?.sampleRate ?? DEFAULT_SAMPLE_RATE;
  }

  private applyVolumeGains(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const uiTarget = this.volumeSettings.uiMuted ? 0 : this.volumeSettings.uiVolume;
    const fireTarget = this.volumeSettings.fireMuted ? 0 : this.volumeSettings.fireVolume;
    const hitTarget = this.volumeSettings.hitMuted ? 0 : this.volumeSettings.hitVolume;

    this.busGains.ui?.gain.setTargetAtTime(uiTarget, now, 0.015);
    this.busGains.fire?.gain.setTargetAtTime(fireTarget, now, 0.015);
    this.busGains.hit?.gain.setTargetAtTime(hitTarget, now, 0.015);
  }

  public getVolumeSettings(): AudioVolumeSettings {
    return { ...this.volumeSettings };
  }

  public updateVolumeSettings(partial: Partial<AudioVolumeSettings>): AudioVolumeSettings {
    const next: AudioVolumeSettings = {
      uiVolume:
        partial.uiVolume !== undefined ? clampUnit(partial.uiVolume) : this.volumeSettings.uiVolume,
      fireVolume:
        partial.fireVolume !== undefined
          ? clampUnit(partial.fireVolume)
          : this.volumeSettings.fireVolume,
      hitVolume:
        partial.hitVolume !== undefined
          ? clampUnit(partial.hitVolume)
          : this.volumeSettings.hitVolume,
      uiMuted: partial.uiMuted !== undefined ? partial.uiMuted : this.volumeSettings.uiMuted,
      fireMuted: partial.fireMuted !== undefined ? partial.fireMuted : this.volumeSettings.fireMuted,
      hitMuted: partial.hitMuted !== undefined ? partial.hitMuted : this.volumeSettings.hitMuted,
    };
    this.volumeSettings = next;
    saveAudioVolumeSettings(next);
    this.applyVolumeGains();
    return { ...next };
  }

  private async ensureUiPreloaded(): Promise<void> {
    if (this.uiPreloadPromise) return this.uiPreloadPromise;
    const sr = this.getSampleRate();
    this.uiPreloadPromise = Promise.all([
      renderUiSelectBuffer(sr).then((b) => this.bufferCache.set('ui:select', b)),
      renderUiCountdownBuffer(sr, 3).then((b) => this.bufferCache.set('ui:countdown_3', b)),
      renderUiCountdownBuffer(sr, 2).then((b) => this.bufferCache.set('ui:countdown_2', b)),
      renderUiCountdownBuffer(sr, 1).then((b) => this.bufferCache.set('ui:countdown_1', b)),
      renderUiStartBuffer(sr).then((b) => this.bufferCache.set('ui:start', b)),
    ])
      .then(() => undefined)
      .catch(() => {
        this.uiPreloadPromise = null;
      });
    return this.uiPreloadPromise;
  }

  private async decodeAssetBytes(arr: ArrayBuffer): Promise<AudioBuffer> {
    const liveCtx = this.ensureContext();
    if (liveCtx) {
      return liveCtx.decodeAudioData(arr);
    }
    const w = window as unknown as {
      OfflineAudioContext?: typeof OfflineAudioContext;
      webkitOfflineAudioContext?: typeof OfflineAudioContext;
    };
    const OfflineCtx = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
    if (!OfflineCtx) {
      throw new Error('Web Audio context unavailable to decode external asset');
    }
    const offline = new OfflineCtx(1, 1, DEFAULT_SAMPLE_RATE);
    return offline.decodeAudioData(arr);
  }

  private async loadCueBuffer(
    cue: AudioCueSpec,
    flagged: FlaggedAudioCue[]
  ): Promise<boolean> {
    if (this.bufferCache.has(cue.id)) return true;

    if (cue.origin === 'missing_unverified') {
      flagged.push({
        cueId: cue.id,
        label: cue.label,
        severity: 'missing',
        reason: 'Missing or unverified audio cue (not substituted)',
      });
      return false;
    }

    if (cue.origin === 'external_verified' || cue.origin === 'external_unverified') {
      if (!cue.verified || cue.origin === 'external_unverified') {
        flagged.push({
          cueId: cue.id,
          label: cue.label,
          severity: 'unverified_license',
          reason: cue.license || 'Unverified third-party license',
        });
      }
      if (!cue.assetUrl) {
        flagged.push({
          cueId: cue.id,
          label: cue.label,
          severity: 'missing',
          reason: 'Audio cue is missing its assetUrl',
        });
        return false;
      }
      try {
        const res = await fetch(cue.assetUrl);
        if (!res.ok) {
          flagged.push({
            cueId: cue.id,
            label: cue.label,
            severity: 'missing',
            reason: `Audio asset returned HTTP ${res.status}`,
          });
          return false;
        }
        const arr = await res.arrayBuffer();
        const decoded = await this.decodeAssetBytes(arr);
        this.bufferCache.set(cue.id, decoded);
        return true;
      } catch (err) {
        flagged.push({
          cueId: cue.id,
          label: cue.label,
          severity: 'missing',
          reason: err instanceof Error ? err.message : 'Failed to load/decode external audio asset',
        });
        return false;
      }
    }

    // Verified original procedural DSP cue
    if (!cue.synthesize) {
      flagged.push({
        cueId: cue.id,
        label: cue.label,
        severity: 'missing',
        reason: 'DSP synthesizer missing',
      });
      return false;
    }

    try {
      const buf = await cue.synthesize(this.getSampleRate());
      this.bufferCache.set(cue.id, buf);
      return true;
    } catch (err) {
      flagged.push({
        cueId: cue.id,
        label: cue.label,
        severity: 'missing',
        reason: err instanceof Error ? err.message : 'DSP render failure',
      });
      return false;
    }
  }

  public getCachedPreloadReport(themeId: AudioThemeId): ThemePreloadReport | null {
    const resolved = getAudioTheme(themeId);
    return this.preloadReports.get(resolved.id) ?? null;
  }

  /**
   * Preload all weapon + hit cues for the selected theme plus shared UI cues.
   * Safe to call repeatedly; caches loaded AudioBuffers and reports any flagged/missing cues honestly.
   */
  public preloadTheme(themeId?: AudioThemeId): Promise<ThemePreloadReport> {
    const theme = getAudioTheme(themeId);
    const existing = this.preloadPromises.get(theme.id);
    if (existing) return existing;

    const task = (async (): Promise<ThemePreloadReport> => {
      await this.ensureUiPreloaded();
      const cues: AudioCueSpec[] = [
        theme.weapons.pistol,
        theme.weapons.assault_rifle,
        theme.weapons.sniper,
        theme.weapons.dmr,
        ...theme.hits,
      ];
      const flaggedCues: FlaggedAudioCue[] = [];
      let loadedCues = 0;

      const results = await Promise.all(cues.map((c) => this.loadCueBuffer(c, flaggedCues)));
      for (const ok of results) {
        if (ok) loadedCues += 1;
      }

      const missingCount = flaggedCues.filter((f) => f.severity === 'missing').length;
      const report: ThemePreloadReport = {
        themeId: theme.id,
        ready: missingCount === 0 && loadedCues === cues.length,
        totalCues: cues.length,
        loadedCues,
        flaggedCues,
      };
      this.preloadReports.set(theme.id, report);
      return report;
    })();

    this.preloadPromises.set(theme.id, task);
    return task;
  }

  private playBufferedCue(channel: AudioChannel, cacheKey: string, gainMultiplier = 1): void {
    const ctx = this.ensureContext();
    const bus = this.busGains[channel];
    if (!ctx || !bus) return;

    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowPerf - this.lastTriggerMs[channel] < CHANNEL_MIN_GAP_MS[channel]) {
      return;
    }

    const buffer = this.bufferCache.get(cacheKey);
    if (!buffer) return;

    this.lastTriggerMs[channel] = nowPerf;
    const now = ctx.currentTime;

    // Voice stealing to prevent rapid bursts from creating muddy overlapping tails
    const voices = this.activeVoices[channel];
    const maxVoices = CHANNEL_MAX_VOICES[channel];
    while (voices.length >= maxVoices) {
      const oldest = voices.shift();
      if (oldest) {
        try {
          oldest.gain.gain.cancelScheduledValues(now);
          oldest.gain.gain.setTargetAtTime(0.0001, now, 0.006);
          oldest.source.stop(now + 0.024);
        } catch {
          // ignore already stopped voice
        }
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(gainMultiplier, now);

    source.connect(voiceGain).connect(bus);
    const entry: ActiveVoice = { source, gain: voiceGain };
    voices.push(entry);

    source.onended = () => {
      const idx = voices.indexOf(entry);
      if (idx !== -1) voices.splice(idx, 1);
      try {
        source.disconnect();
        voiceGain.disconnect();
      } catch {
        // ignore cleanup errors
      }
    };

    source.start(now);
  }

  /** Subtle UI selection feedback for mode / category / weapon / color / background */
  public playUiSelect(): void {
    this.ensureContext();
    if (this.bufferCache.has('ui:select')) {
      this.playBufferedCue('ui', 'ui:select', 0.9);
    } else {
      void this.ensureUiPreloaded().then(() => {
        this.playBufferedCue('ui', 'ui:select', 0.9);
      });
    }
  }

  /** Quiet 3-2-1 countdown pip */
  public playCountdown(step: 3 | 2 | 1): void {
    const key: UiCueKey = step === 3 ? 'countdown_3' : step === 2 ? 'countdown_2' : 'countdown_1';
    this.ensureContext();
    if (this.bufferCache.has(`ui:${key}`)) {
      this.playBufferedCue('ui', `ui:${key}`, 0.9);
    } else {
      void this.ensureUiPreloaded().then(() => {
        this.playBufferedCue('ui', `ui:${key}`, 0.9);
      });
    }
  }

  /** Distinct start-of-session cue when countdown finishes */
  public playStartCue(): void {
    this.ensureContext();
    if (this.bufferCache.has('ui:start')) {
      this.playBufferedCue('ui', 'ui:start', 1.0);
    } else {
      void this.ensureUiPreloaded().then(() => {
        this.playBufferedCue('ui', 'ui:start', 1.0);
      });
    }
  }

  /** Reset sequential target-hit cue index at session start / restart */
  public resetHitCycle(): void {
    this.hitCycleIndex = 0;
  }

  public getHitCycleIndex(): number {
    return this.hitCycleIndex;
  }

  /** Fire sound for pistol / assault_rifle / sniper / dmr in selected theme */
  public playWeaponFire(weapon: WeaponId, themeId?: AudioThemeId): void {
    const theme = getAudioTheme(themeId);
    const cue = theme.weapons[weapon];
    if (!cue) return;
    const gainScale = cue.gainScale ?? 1.0;
    this.ensureContext();
    if (this.bufferCache.has(cue.id)) {
      this.playBufferedCue('fire', cue.id, gainScale);
    } else {
      void this.preloadTheme(theme.id).then((report) => {
        if (report.loadedCues > 0 && this.bufferCache.has(cue.id)) {
          this.playBufferedCue('fire', cue.id, gainScale);
        }
      });
    }
  }

  /**
   * Play target hit confirmation cue for the selected theme.
   * For multi-cue themes (e.g. Valorant Reaver 5-cue kill progression), cycles 1->2->3->4->5->1
   * in strict order across every weapon.
   */
  public playTargetHit(themeId?: AudioThemeId): number {
    const theme = getAudioTheme(themeId);
    const hits = theme.hits;
    if (hits.length === 0) return -1;

    const idx = this.hitCycleIndex % hits.length;
    this.hitCycleIndex = (idx + 1) % hits.length;
    const cue = hits[idx];
    const gainScale = cue.gainScale ?? 1.0;

    this.ensureContext();
    if (this.bufferCache.has(cue.id)) {
      this.playBufferedCue('hit', cue.id, gainScale);
    } else {
      void this.preloadTheme(theme.id).then(() => {
        if (this.bufferCache.has(cue.id)) {
          this.playBufferedCue('hit', cue.id, gainScale);
        }
      });
    }
    return idx;
  }

  public cancelPreview(): void {
    for (const tid of this.previewTimerIds) {
      window.clearTimeout(tid);
    }
    this.previewTimerIds.clear();
  }

  /**
   * Preview a theme before session start:
   * Preloads the theme, then demonstrates the equipped weapon shot followed by its hit confirmation(s)
   * (stepping through all 5 Reaver-inspired cues for Valorant so players hear the full progression).
   */
  public async previewTheme(
    themeId: AudioThemeId,
    weapon: WeaponId,
    onStep?: (label: string | null) => void
  ): Promise<ThemePreloadReport> {
    this.cancelPreview();
    this.ensureContext();
    const theme = getAudioTheme(themeId);
    const report = await this.preloadTheme(theme.id);

    const schedule = (delayMs: number, fn: () => void) => {
      const id = window.setTimeout(() => {
        this.previewTimerIds.delete(id);
        fn();
      }, delayMs);
      this.previewTimerIds.add(id);
    };

    const weaponCue = theme.weapons[weapon];
    if (this.bufferCache.has(weaponCue.id)) {
      onStep?.(`Firing: ${weaponCue.label}`);
      this.playBufferedCue('fire', weaponCue.id, weaponCue.gainScale ?? 1.0);
    }

    const hitGapMs = 520;
    theme.hits.forEach((hitCue, idx) => {
      schedule(320 + idx * hitGapMs, () => {
        if (this.bufferCache.has(hitCue.id)) {
          onStep?.(hitCue.label);
          this.playBufferedCue('hit', hitCue.id, hitCue.gainScale ?? 1.0);
        }
      });
    });

    schedule(320 + theme.hits.length * hitGapMs + 500, () => {
      onStep?.(null);
    });

    return report;
  }

  public async previewWeaponCue(themeId: AudioThemeId, weapon: WeaponId): Promise<void> {
    this.cancelPreview();
    this.ensureContext();
    const theme = getAudioTheme(themeId);
    await this.preloadTheme(theme.id);
    const cue = theme.weapons[weapon];
    if (cue && this.bufferCache.has(cue.id)) {
      this.playBufferedCue('fire', cue.id, cue.gainScale ?? 1.0);
    }
  }

  public async previewHitCue(themeId: AudioThemeId, hitIndex: number): Promise<void> {
    this.cancelPreview();
    this.ensureContext();
    const theme = getAudioTheme(themeId);
    await this.preloadTheme(theme.id);
    const cue = theme.hits[hitIndex % theme.hits.length];
    if (cue && this.bufferCache.has(cue.id)) {
      this.playBufferedCue('hit', cue.id, cue.gainScale ?? 1.0);
    }
  }
}

export const audioEngine = new AimAudioEngine();

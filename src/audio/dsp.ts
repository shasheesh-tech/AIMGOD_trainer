/**
 * Deterministic Web Audio Offline DSP Primitives:
 * Generates 100% original, redistributable AudioBuffers upfront during theme preload
 * so live gameplay triggers zero runtime oscillator allocation and zero GC stutter.
 */

export function clampUnit(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function getOfflineContextClass(): typeof OfflineAudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    OfflineAudioContext?: typeof OfflineAudioContext;
    webkitOfflineAudioContext?: typeof OfflineAudioContext;
  };
  return w.OfflineAudioContext ?? w.webkitOfflineAudioContext ?? null;
}

/** Deterministic PRNG for noise buffers (identical waveform every preload) */
export function createSeededNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  seed: number
): AudioBuffer {
  const sr = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sr * durationSec));
  const buffer = ctx.createBuffer(1, length, sr);
  const data = buffer.getChannelData(0);
  let s = seed >>> 0 || 1;
  for (let i = 0; i < length; i += 1) {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    data[i] = ((s >>> 0) / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

export async function renderOfflineBuffer(
  durationSec: number,
  sampleRate: number,
  buildGraph: (ctx: OfflineAudioContext) => void
): Promise<AudioBuffer> {
  const OfflineCtx = getOfflineContextClass();
  if (!OfflineCtx) {
    throw new Error('OfflineAudioContext unavailable in this environment');
  }
  const frames = Math.max(1, Math.ceil(durationSec * sampleRate));
  const offline = new OfflineCtx(1, frames, sampleRate);
  buildGraph(offline);
  return offline.startRendering();
}

export function normalizePeak(buffer: AudioBuffer, targetPeak = 0.92): AudioBuffer {
  const data = buffer.getChannelData(0);
  let maxAbs = 0;
  for (let i = 0; i < data.length; i += 1) {
    const a = Math.abs(data[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs > 0.0001) {
    const scale = targetPeak / maxAbs;
    for (let i = 0; i < data.length; i += 1) {
      data[i] *= scale;
    }
  }
  return buffer;
}

/** Subtle premium precision click for mode / category / weapon / color / background selection */
export async function renderUiSelectBuffer(sampleRate: number): Promise<AudioBuffer> {
  const buf = await renderOfflineBuffer(0.055, sampleRate, (ctx) => {
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1240, 0);
    osc.frequency.exponentialRampToValueAtTime(760, 0.028);
    oscGain.gain.setValueAtTime(0.0001, 0);
    oscGain.gain.linearRampToValueAtTime(0.28, 0.0025);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, 0.036);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(0);
    osc.stop(0.042);

    const tickNoise = ctx.createBufferSource();
    tickNoise.buffer = createSeededNoiseBuffer(ctx, 0.014, 101);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3400, 0);
    hp.Q.setValueAtTime(2.6, 0);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.18, 0);
    nGain.gain.exponentialRampToValueAtTime(0.0001, 0.012);
    tickNoise.connect(hp).connect(nGain).connect(ctx.destination);
    tickNoise.start(0);
    tickNoise.stop(0.014);
  });
  return normalizePeak(buf, 0.55);
}

/** Quiet, focused 3-2-1 countdown pip */
export async function renderUiCountdownBuffer(
  sampleRate: number,
  step: 3 | 2 | 1
): Promise<AudioBuffer> {
  const freqMap: Record<3 | 2 | 1, number> = {
    3: 523.25, // C5
    2: 587.33, // D5
    1: 659.25, // E5
  };
  const baseFreq = freqMap[step];
  const buf = await renderOfflineBuffer(0.15, sampleRate, (ctx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, 0);
    g.gain.setValueAtTime(0.0001, 0);
    g.gain.linearRampToValueAtTime(0.32, 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, 0.13);
    osc.connect(g).connect(ctx.destination);
    osc.start(0);
    osc.stop(0.14);

    const harmonic = ctx.createOscillator();
    const hg = ctx.createGain();
    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(baseFreq * 2, 0);
    hg.gain.setValueAtTime(0.0001, 0);
    hg.gain.linearRampToValueAtTime(0.08, 0.004);
    hg.gain.exponentialRampToValueAtTime(0.0001, 0.07);
    harmonic.connect(hg).connect(ctx.destination);
    harmonic.start(0);
    harmonic.stop(0.08);
  });
  return normalizePeak(buf, 0.5);
}

/** Distinct start-of-session lock-in cue when 3-2-1 transitions into live play */
export async function renderUiStartBuffer(sampleRate: number): Promise<AudioBuffer> {
  const buf = await renderOfflineBuffer(0.32, sampleRate, (ctx) => {
    // Two-note precision lock chord (A5 -> E6)
    const tones = [
      { freq: 880, start: 0, dur: 0.22, gain: 0.34 },
      { freq: 1318.51, start: 0.032, dur: 0.26, gain: 0.38 },
      { freq: 1760, start: 0.032, dur: 0.22, gain: 0.14 },
    ];
    for (const t of tones) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(t.freq, t.start);
      g.gain.setValueAtTime(0.0001, t.start);
      g.gain.linearRampToValueAtTime(t.gain, t.start + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t.start + t.dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t.start);
      osc.stop(t.start + t.dur + 0.01);
    }

    // Crisp mechanical chamber readiness transient
    const click = ctx.createBufferSource();
    click.buffer = createSeededNoiseBuffer(ctx, 0.025, 404);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2600, 0);
    bp.Q.setValueAtTime(2.0, 0);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.24, 0);
    cg.gain.exponentialRampToValueAtTime(0.0001, 0.022);
    click.connect(bp).connect(cg).connect(ctx.destination);
    click.start(0);
    click.stop(0.025);
  });
  return normalizePeak(buf, 0.72);
}

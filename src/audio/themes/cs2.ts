import { createSeededNoiseBuffer, normalizePeak, renderOfflineBuffer } from '../dsp';
import type { AudioThemeDefinition } from '../types';

const DSP_LICENSE = 'Original Web Audio DSP Synthesis (Redistributable, AimGODLabX)';
const CS2_REF_LICENSE =
  'User-supplied CS2 Desert Eagle, AK-47 & AWP audio (third-party Valve IP; redistribution license unverified)';
const CS2_MIXED_LICENSE =
  'User-supplied CS2 Desert Eagle, AK-47 & AWP clips (third-party Valve IP; redistribution license unverified) + Original AimGODLabX DSP for DMR & hit cue';

/**
 * CS2 Ballistic weapon audio pack:
 * - Pistol: Desert Eagle (user-supplied WAV + natural tail)
 * - Rifle: AK-47 (user-supplied WAV + natural tail)
 * - Sniper: AWP (user-supplied WAV + natural tail, balanced gain)
 * - DMR: SCAR-20 / G3SG1 (sharp semi-auto battle rifle tonal DSP)
 */

async function renderCs2DmrFire(sampleRate: number): Promise<AudioBuffer> {
  const buf = await renderOfflineBuffer(0.29, sampleRate, (ctx) => {
    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(140, 0);
    body.frequency.exponentialRampToValueAtTime(48, 0.11);
    bg.gain.setValueAtTime(0.84, 0);
    bg.gain.exponentialRampToValueAtTime(0.0001, 0.14);
    body.connect(bg).connect(ctx.destination);
    body.start(0);
    body.stop(0.15);

    const crack = ctx.createBufferSource();
    crack.buffer = createSeededNoiseBuffer(ctx, 0.26, 2401);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, 0);
    bp.frequency.exponentialRampToValueAtTime(520, 0.2);
    bp.Q.setValueAtTime(0.85, 0);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.95, 0);
    cg.gain.exponentialRampToValueAtTime(0.0001, 0.24);
    crack.connect(bp).connect(cg).connect(ctx.destination);
    crack.start(0);
    crack.stop(0.25);
  });
  return normalizePeak(buf, 0.9);
}

/** Crisp CS2-inspired metallic helmet/body hit confirmation cue */
async function renderCs2HitCue(sampleRate: number): Promise<AudioBuffer> {
  const buf = await renderOfflineBuffer(0.14, sampleRate, (ctx) => {
    // Tight low impact punch
    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(150, 0);
    thud.frequency.exponentialRampToValueAtTime(62, 0.045);
    tg.gain.setValueAtTime(0.55, 0);
    tg.gain.exponentialRampToValueAtTime(0.0001, 0.055);
    thud.connect(tg).connect(ctx.destination);
    thud.start(0);
    thud.stop(0.06);

    // Crisp metallic dink ping
    const dinkA = ctx.createOscillator();
    const dgA = ctx.createGain();
    dinkA.type = 'sine';
    dinkA.frequency.setValueAtTime(2180, 0);
    dgA.gain.setValueAtTime(0.0001, 0);
    dgA.gain.linearRampToValueAtTime(0.42, 0.002);
    dgA.gain.exponentialRampToValueAtTime(0.0001, 0.11);
    dinkA.connect(dgA).connect(ctx.destination);
    dinkA.start(0);
    dinkA.stop(0.12);

    const dinkB = ctx.createOscillator();
    const dgB = ctx.createGain();
    dinkB.type = 'triangle';
    dinkB.frequency.setValueAtTime(3460, 0);
    dgB.gain.setValueAtTime(0.0001, 0);
    dgB.gain.linearRampToValueAtTime(0.24, 0.0015);
    dgB.gain.exponentialRampToValueAtTime(0.0001, 0.075);
    dinkB.connect(dgB).connect(ctx.destination);
    dinkB.start(0);
    dinkB.stop(0.085);
  });
  return normalizePeak(buf, 0.85);
}

export const CS2_AUDIO_THEME: AudioThemeDefinition = {
  id: 'cs2',
  name: 'CS2 Ballistic',
  shortLabel: 'CS2',
  tagline: 'Desert Eagle · AK-47 · AWP · DMR + Crisp Tactical Dink',
  origin: 'external_unverified',
  license: CS2_MIXED_LICENSE,
  verified: false,
  weapons: {
    pistol: {
      id: 'cs2:pistol',
      label: 'Desert Eagle',
      reference: 'User-supplied CS2 Desert Eagle single shot + natural tail',
      origin: 'external_unverified',
      license: CS2_REF_LICENSE,
      verified: false,
      gainScale: 0.96,
      assetUrl: '/audio/cs2/deagle.wav',
    },
    assault_rifle: {
      id: 'cs2:assault_rifle',
      label: 'AK-47',
      reference: 'User-supplied CS2 AK-47 single shot + natural tail',
      origin: 'external_unverified',
      license: CS2_REF_LICENSE,
      verified: false,
      gainScale: 0.96,
      assetUrl: '/audio/cs2/ak47.wav',
    },
    sniper: {
      id: 'cs2:sniper',
      label: 'AWP',
      reference: 'User-supplied CS2 AWP single shot + natural tail',
      origin: 'external_unverified',
      license: CS2_REF_LICENSE,
      verified: false,
      gainScale: 0.88,
      assetUrl: '/audio/cs2/awp.wav',
    },
    dmr: {
      id: 'cs2:dmr',
      label: 'CS2 DMR Reference',
      reference: 'Sharp semi-auto battle rifle (SCAR-20/DMR tonal DSP)',
      origin: 'procedural_dsp',
      license: DSP_LICENSE,
      verified: true,
      synthesize: renderCs2DmrFire,
    },
  },
  hits: [
    {
      id: 'cs2:hit_1',
      label: 'Tactical Hit Dink',
      reference: 'Crisp metallic headshot/body hit confirmation (CS2 tonal DSP)',
      origin: 'procedural_dsp',
      license: DSP_LICENSE,
      verified: true,
      synthesize: renderCs2HitCue,
    },
  ],
};

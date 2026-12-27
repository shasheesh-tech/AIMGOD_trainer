import type { AudioThemeDefinition } from '../types';

const THIRD_PARTY_LICENSE_NOTICE =
  'User-supplied Valorant reference audio & Myinstants Reaver 1-5 clips (third-party Riot Games IP; redistribution license unverified)';

/**
 * Valorant audio pack built from single-shot isolated audio slices
 * with natural tails and 5-step sequential Reaver kill confirmations.
 *
 * Volume balance: Operator (0.86) and Marshal (0.88, pre-trimmed lower peak)
 * sit slightly quieter than Ghost (1.00) and Phantom (0.96).
 */
export const VALORANT_AUDIO_THEME: AudioThemeDefinition = {
  id: 'valorant',
  name: 'Valorant Protocol',
  shortLabel: 'Valorant',
  tagline: 'Ghost · Phantom · Operator · Marshal + Reaver 1–5 Kill Loop',
  origin: 'external_unverified',
  license: THIRD_PARTY_LICENSE_NOTICE,
  verified: false,
  weapons: {
    pistol: {
      id: 'valorant:pistol',
      label: 'Ghost',
      reference: 'Isolated single Ghost shot + natural tail',
      origin: 'external_unverified',
      license: THIRD_PARTY_LICENSE_NOTICE,
      verified: false,
      gainScale: 1.0,
      assetUrl: '/audio/valorant/ghost.wav',
    },
    assault_rifle: {
      id: 'valorant:assault_rifle',
      label: 'Phantom',
      reference: 'Isolated single Phantom shot + natural tail',
      origin: 'external_unverified',
      license: THIRD_PARTY_LICENSE_NOTICE,
      verified: false,
      gainScale: 0.96,
      assetUrl: '/audio/valorant/phantom.wav',
    },
    sniper: {
      id: 'valorant:sniper',
      label: 'Operator',
      reference: 'Isolated single Operator shot + natural tail (balanced quieter)',
      origin: 'external_unverified',
      license: THIRD_PARTY_LICENSE_NOTICE,
      verified: false,
      gainScale: 0.86,
      assetUrl: '/audio/valorant/operator.wav',
    },
    dmr: {
      id: 'valorant:dmr',
      label: 'Marshal',
      reference: 'Isolated single Marshal shot + natural tail (balanced quieter)',
      origin: 'external_unverified',
      license: THIRD_PARTY_LICENSE_NOTICE,
      verified: false,
      gainScale: 0.88,
      assetUrl: '/audio/valorant/marshal.wav',
    },
  },
  hits: [1, 2, 3, 4, 5].map((num) => ({
    id: `valorant:hit_${num}`,
    label: `Reaver Kill ${num}${num === 5 ? '+' : ''}`,
    reference: `Reaver kill confirmation cue #${num} of 5`,
    origin: 'external_unverified',
    license: THIRD_PARTY_LICENSE_NOTICE,
    verified: false,
    gainScale: 0.94,
    assetUrl: `/audio/valorant/reaver-${num}.wav`,
  })),
};

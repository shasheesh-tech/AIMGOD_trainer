import type { ShootingMode, WeaponId } from '../types';

export type WeaponCategory = 'Sidearm' | 'Carbine / AR' | 'Precision Bolt' | 'Marksman Rifle';

export interface WeaponRecoilConfig {
  /** Backward Z impulse on shot (scene units) */
  kickBack: number;
  /** Vertical Y impulse on shot (scene units) */
  kickUp: number;
  /** Upward pitch rotation impulse (radians) */
  kickPitch: number;
  /** Slight roll twist impulse (radians) */
  kickRoll: number;
  /** Spring recovery damping rate */
  recoverySpeed: number;
  /** Subtle mouse/idle sway multiplier */
  swayAmount: number;
  /** Visual tracer beam color */
  tracerColor: string;
  /** Muzzle flash core color */
  muzzleColor: string;
  /** Muzzle flash radius scale */
  flashScale: number;
}

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  shortName: string;
  category: WeaponCategory;
  description: string;
  /** Primary GLB asset path under /public, or null when using our modular Three.js weapon */
  modelPath: string | null;
  /** Optional alternate GLB fallback path under /public */
  altModelPath?: string;
  assetStatus: 'glb' | 'modular_3d';
  assetNote: string;
  /** Normalized longest length in viewmodel space */
  targetLength: number;
  /** Euler rotation applied to GLB so barrel points down -Z and top points +Y */
  modelRotation: [number, number, number];
  /** Camera-relative position [x, y, z] in FPS view space */
  hipPosition: [number, number, number];
  /** Slight inward cant/angle in camera space */
  hipRotation: [number, number, number];
  /** Barrel tip offset in weapon-local space for muzzle flash & tracer origin */
  muzzleOffset: [number, number, number];
  /** Trigger / pistol-grip hand target in weapon-local space */
  rightHandAnchor: [number, number, number];
  /** Support hand target in weapon-local space */
  leftHandAnchor: [number, number, number];
  /** Support hand posture */
  gripStyle: 'pistol_cup' | 'rifle_underbarrel';
  /** Modes where this weapon shines (recommendations only — never locks modes) */
  recommendedModes: ShootingMode[];
  recommendedLabel: string;
  recoil: WeaponRecoilConfig;
}

export const DEFAULT_WEAPON_ID: WeaponId = 'assault_rifle';

export const WEAPON_CATALOG: Record<WeaponId, WeaponDefinition> = {
  pistol: {
    id: 'pistol',
    name: 'Tactical Pistol',
    shortName: 'USP-S TACTICAL',
    category: 'Sidearm',
    description:
      'Suppressed match-grade sidearm with crisp sight picture, fast visual recovery, and uncluttered lower-frame visibility.',
    modelPath: '/models/weapons/usp-s.glb',
    assetStatus: 'glb',
    assetNote: 'USP-S Tactical GLB (by Josby, CC BY 4.0) + modular PBR fallback',
    targetLength: 0.42,
    modelRotation: [0, -Math.PI / 2, 0],
    hipPosition: [0.22, -0.19, -0.51],
    hipRotation: [0.025, 0.12, -0.02],
    muzzleOffset: [0, 0.044, -0.215],
    rightHandAnchor: [0, -0.048, 0.088],
    leftHandAnchor: [-0.022, -0.064, 0.082],
    gripStyle: 'pistol_cup',
    recommendedModes: ['sixshot', 'microshot', 'reactionshot', 'reflexshot'],
    recommendedLabel: 'Sixshot · Microshot · Reaction',
    recoil: {
      kickBack: 0.036,
      kickUp: 0.016,
      kickPitch: 0.14,
      kickRoll: 0.03,
      recoverySpeed: 17,
      swayAmount: 0.85,
      tracerColor: '#f8fafc',
      muzzleColor: '#fde68a',
      flashScale: 0.075,
    },
  },
  assault_rifle: {
    id: 'assault_rifle',
    name: 'Assault Rifle',
    shortName: 'PP-19 CARBINE',
    category: 'Carbine / AR',
    description:
      'Balanced holographic-equipped tactical carbine tuned for rapid multi-target flicks, bursts, and continuous tracking.',
    modelPath: '/models/weapons/pp19.glb',
    altModelPath: '/models/weapons/ak74.glb',
    assetStatus: 'glb',
    assetNote: 'PP-19-01 Vityaz GLB model with holo optic + modular fallback',
    targetLength: 0.62,
    modelRotation: [0, Math.PI, 0],
    hipPosition: [0.23, -0.22, -0.58],
    hipRotation: [0.02, 0.11, -0.025],
    muzzleOffset: [0, 0.032, -0.315],
    rightHandAnchor: [0.004, -0.055, 0.075],
    leftHandAnchor: [-0.012, 0.005, -0.17],
    gripStyle: 'rifle_underbarrel',
    recommendedModes: ['gridshot', 'strafeshot', 'reactive_tracking', 'survivalshot'],
    recommendedLabel: 'Gridshot · Tracking · Switching',
    recoil: {
      kickBack: 0.032,
      kickUp: 0.011,
      kickPitch: 0.085,
      kickRoll: 0.024,
      recoverySpeed: 15,
      swayAmount: 1.0,
      tracerColor: '#e2e8f0',
      muzzleColor: '#fed7aa',
      flashScale: 0.095,
    },
  },
  sniper: {
    id: 'sniper',
    name: 'Sniper Rifle',
    shortName: 'AWP PRECISION',
    category: 'Precision Bolt',
    description:
      'Long-barrel precision bolt-action rifle with high-magnification glass optic and pronounced heavy recoil signature for single-shot clicks.',
    modelPath: '/models/weapons/awp.glb',
    assetStatus: 'glb',
    assetNote: 'AWP Precision GLB (by forestie, CC BY 4.0) + modular PBR fallback',
    targetLength: 0.88,
    modelRotation: [0, Math.PI, 0],
    hipPosition: [0.25, -0.24, -0.64],
    hipRotation: [0.018, 0.095, -0.02],
    muzzleOffset: [0, 0.032, -0.47],
    rightHandAnchor: [0.005, -0.048, 0.145],
    leftHandAnchor: [-0.012, -0.006, -0.155],
    gripStyle: 'rifle_underbarrel',
    recommendedModes: ['spidershot', 'reflexshot', 'popup_reaction', 'static_practice'],
    recommendedLabel: 'Spidershot · Reflex · Precision',
    recoil: {
      kickBack: 0.068,
      kickUp: 0.026,
      kickPitch: 0.19,
      kickRoll: 0.045,
      recoverySpeed: 9.5,
      swayAmount: 1.15,
      tracerColor: '#bae6fd',
      muzzleColor: '#fef08a',
      flashScale: 0.13,
    },
  },
  dmr: {
    id: 'dmr',
    name: 'Designated Marksman Rifle',
    shortName: 'M14 DMR-X',
    category: 'Marksman Rifle',
    description:
      'Semi-auto medium-to-long-range marksman build combining suppressed precision optics with brisk rhythmic follow-up cadence.',
    modelPath: '/models/weapons/dmr.glb',
    assetStatus: 'glb',
    assetNote: 'Scoped Marksman DMR GLB (Quaternius CC0) + modular PBR fallback',
    targetLength: 0.78,
    modelRotation: [0, Math.PI / 2, 0],
    hipPosition: [0.24, -0.225, -0.60],
    hipRotation: [0.02, 0.105, -0.022],
    muzzleOffset: [0, 0.028, -0.42],
    rightHandAnchor: [0.005, -0.054, 0.13],
    leftHandAnchor: [-0.014, -0.032, -0.16],
    gripStyle: 'rifle_underbarrel',
    recommendedModes: ['motionshot', 'sequential_switching', 'priority_switching', 'incoming_targets'],
    recommendedLabel: 'Motionshot · Priority Switch · Survival',
    recoil: {
      kickBack: 0.048,
      kickUp: 0.018,
      kickPitch: 0.125,
      kickRoll: 0.032,
      recoverySpeed: 12.5,
      swayAmount: 1.05,
      tracerColor: '#f1f5f9',
      muzzleColor: '#fde047',
      flashScale: 0.105,
    },
  },
};

export const WEAPON_LIST: WeaponDefinition[] = [
  WEAPON_CATALOG.pistol,
  WEAPON_CATALOG.assault_rifle,
  WEAPON_CATALOG.sniper,
  WEAPON_CATALOG.dmr,
];

export function isValidWeaponId(value: unknown): value is WeaponId {
  return (
    value === 'pistol' ||
    value === 'assault_rifle' ||
    value === 'sniper' ||
    value === 'dmr'
  );
}

export function getWeaponDefinition(id: WeaponId | undefined | null): WeaponDefinition {
  if (id && isValidWeaponId(id)) {
    return WEAPON_CATALOG[id];
  }
  return WEAPON_CATALOG[DEFAULT_WEAPON_ID];
}

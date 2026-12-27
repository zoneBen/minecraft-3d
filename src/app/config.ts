import type { QualitySetting } from '../core/save';

export type ResolvedQuality = 'high' | 'medium' | 'low';

export interface QualityProfile {
  pixelRatio: number;
  shadowMapSize: number;
  shadows: boolean;
  post: boolean;
  grassCount: number;
  grassTile: number;
  flowerCount: number;
  cloudCount: number;
  treeShadows: boolean;
  terrainDetail: number;
}

export const QUALITY_PROFILES: Record<ResolvedQuality, QualityProfile> = {
  high: {
    pixelRatio: 1.5,
    shadowMapSize: 2048,
    shadows: true,
    post: true,
    grassCount: 52000,
    grassTile: 90,
    flowerCount: 1100,
    cloudCount: 18,
    treeShadows: true,
    terrainDetail: 1,
  },
  medium: {
    pixelRatio: 1.2,
    shadowMapSize: 2048,
    shadows: true,
    post: true,
    grassCount: 30000,
    grassTile: 82,
    flowerCount: 650,
    cloudCount: 13,
    treeShadows: true,
    terrainDetail: 1,
  },
  low: {
    pixelRatio: 1,
    shadowMapSize: 1024,
    shadows: true,
    post: false,
    grassCount: 15000,
    grassTile: 66,
    flowerCount: 300,
    cloudCount: 9,
    treeShadows: false,
    terrainDetail: 0,
  },
};

export function resolveQuality(setting: QualitySetting): ResolvedQuality {
  if (setting !== 'auto') return setting;
  return 'high';
}

/** 所有影响手感的数值集中在这里，便于试玩后调整。 */
export const BALANCE = {
  walkSpeed: 4.2,
  runSpeed: 6.9,
  wadeSpeed: 2.5,
  jumpSpeed: 7.3,
  gravity: 20,
  playerRadius: 0.36,
  stepUp: 0.56,
  maxWalkSlope: 1.8,
  glideSpeed: 17,
  glideSpeedMin: 11.5,
  glideSpeedMax: 22,
  glideSinkBase: 1.12,
  glideSinkK: 0.07,
  glideTurn: 1.5,
  launchUp: 7.2,
  launchForward: 17.5,
  fragileImpact: 9,
  crateFallSpeed: 3.8,
  crateDropAltMin: 0,
  interactRadius: 2.7,
  cameraDistance: 6.4,
  cameraMinDistance: 3.2,
  cameraMaxDistance: 11,
  cameraPitch: 0.2,
  cameraPitchMin: -0.12,
  cameraPitchMax: 1.05,
  cameraTargetHeight: 1.3,
  autoSaveSeconds: 25,
};

export const COLORS = {
  sunDay: '#fff1c9',
  sunDusk: '#ffb36b',
  skyDayTop: '#4b9ee0',
  skyDayHorizon: '#f7e8bd',
  fogDay: '#cfe3e2',
  grassLight: '#9bc955',
  grassMid: '#62a046',
  grassDark: '#2f6c3d',
  dirt: '#cfae76',
  rock: '#8c8672',
  paper: '#f8f1dc',
  ink: '#3b3228',
  red: '#b8452f',
  jade: '#3f7d6a',
  indigo: '#3e567f',
} as const;

export const KEYBINDS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  interact: ['KeyE'],
  sheet: ['Tab', 'KeyC'],
  stamps: ['KeyB'],
  map: ['KeyM'],
  pause: ['Escape'],
} as const;

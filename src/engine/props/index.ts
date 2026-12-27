import * as THREE from 'three';
import { makeGlowTexture, GeoBatch, toonVertexMaterial } from '../materials';
import type { Heightfield } from '../../core/world/heightfield';
import {
  buildBunting,
  buildHook,
  buildLaunchPad,
  buildPostOffice,
  buildRidge,
  buildRing,
  buildSchool,
  buildStation,
  buildTinShop,
  buildWindmill,
  buildWorkshop,
  type HookVisual,
} from './landmarks';
import { addBench, PropContext, type Collider } from './shared';

export interface PropsResult {
  group: THREE.Group;
  colliders: Collider[];
  hooks: Map<string, HookVisual>;
  ringGroups: Map<string, THREE.Group>;
  sails: THREE.Group;
  bunting: THREE.Group;
  windowGlowMat: THREE.MeshBasicMaterial;
}

function addFenceWorld(
  b: GeoBatch,
  hf: Heightfield,
  pts: Array<[number, number]>,
  step = 2.4,
  height = 0.95,
  color = '#b39464',
): void {
  for (let s = 1; s < pts.length; s++) {
    const [x1, z1] = pts[s - 1]!;
    const [x2, z2] = pts[s]!;
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.round(len / step));
    const ry = Math.atan2(x2 - x1, z2 - z1);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      const y = hf.getHeight(x, z);
      b.box(0.14, height + 0.1, 0.14, color, x, y + (height + 0.1) / 2 - 0.05, z, ry);
    }
    // 横栏分成小段，逐段贴合地形起伏
    for (const frac of [0.36, 0.72]) {
      const segN = 6;
      for (let i = 0; i < segN; i++) {
        const tm = (i + 0.5) / segN;
        const px = x1 + (x2 - x1) * tm;
        const pz = z1 + (z2 - z1) * tm;
        const y = hf.getHeight(px, pz) - 0.05 + height * frac;
        b.box(0.07, 0.1, len / segN + 0.06, frac > 0.5 ? color : '#c8aa78', px, y, pz, ry);
      }
    }
  }
}

export function buildProps(hf: Heightfield): PropsResult {
  const lampGlowTexture = makeGlowTexture('rgba(255,205,120,1)', 'rgba(255,170,70,0)');
  const ctx = new PropContext(hf, lampGlowTexture);

  buildPostOffice(ctx);
  buildWorkshop(ctx);
  buildTinShop(ctx);
  buildStation(ctx);
  buildSchool(ctx);
  const { sails } = buildWindmill(ctx);
  buildRidge(ctx);

  const hooks = new Map<string, HookVisual>();
  for (const id of ['hook_post', 'hook_station', 'hook_school', 'hook_windmill']) {
    hooks.set(id, buildHook(ctx, id));
  }

  const ringGroups = new Map<string, THREE.Group>();
  for (const id of ['ring_field', 'ring_terrace', 'ring_lawn']) {
    ringGroups.set(id, buildRing(ctx, id));
  }

  buildLaunchPad(ctx, 'launch_windmill');
  buildLaunchPad(ctx, 'launch_ridge');

  // 草场围栏（留出入口）
  const fences = new GeoBatch();
  addFenceWorld(fences, hf, [
    [156, -204],
    [198, -206],
    [246, -203],
  ]);
  addFenceWorld(fences, hf, [
    [257, -194],
    [258, -160],
    [256, -122],
  ]);
  addFenceWorld(fences, hf, [
    [160, -108],
    [188, -108],
  ]);
  addFenceWorld(fences, hf, [
    [-128, 74],
    [-122, 96],
  ], 2.3);
  addFenceWorld(fences, hf, [
    [-98, 76],
    [-86, 98],
  ], 2.3);
  addBench(fences, -54, hf.getHeight(-54, 114.5) + 0.02, 114.5, 0.08);
  addFenceWorld(fences, hf, [
    [-70, 116],
    [-58, 117.5],
    [-42, 117],
  ], 2.2, 0.9);
  const fenceMesh = fences.build(toonVertexMaterial, true);
  if (fenceMesh) ctx.group.add(fenceMesh);

  const bunting = buildBunting(ctx);

  return {
    group: ctx.group,
    colliders: ctx.colliders,
    hooks,
    ringGroups,
    sails,
    bunting,
    windowGlowMat: ctx.windowGlowMat,
  };
}

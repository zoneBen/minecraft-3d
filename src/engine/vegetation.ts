import * as THREE from 'three';
import type { QualityProfile } from '../app/config';
import { fbm2D, smoothstep } from '../core/noise';
import { makeRng } from '../core/rng';
import {
  ANCHORS,
  CAVE,
  HERO_TREE_POSITIONS,
  PARK,
  PATHS,
  RAIL_POINTS,
  RAMP_WORKSHOP,
  WORLD,
} from '../core/world/blueprint';
import type { Heightfield } from '../core/world/heightfield';
import { GeoBatch, toonVertexMaterial } from './materials';
import { sampleSpline } from './terrain';

/* --------------------------- Tree geometries --------------------------- */

const TRUNK = '#765438';
const TRUNK_DARK = '#5f4530';

function buildBroadleafGeometry(variant: number): THREE.BufferGeometry {
  const b = new GeoBatch();
  b.cyl(0.24, 0.42, 4.2, TRUNK, 0, 2.1, 0, 0, 0, 0, 7);
  b.cyl(0.14, 0.24, 1.9, TRUNK_DARK, 0.55, 3.9, 0.15, 0.25, -0.65, 0, 6);
  b.cyl(0.12, 0.2, 1.6, TRUNK, -0.5, 3.7, -0.1, -0.2, 0.7, 0, 6);
  const blobs: Array<[number, number, number, number, number, number, number, string]> =
    variant === 0
      ? [
          [0.0, 5.7, 0.0, 2.55, 2.05, 2.55, 0.2, '#73ae49'],
          [-1.45, 4.95, 0.55, 1.65, 1.35, 1.65, 0.8, '#5f9c43'],
          [1.55, 5.05, -0.45, 1.75, 1.45, 1.75, 1.6, '#7db84f'],
          [0.25, 4.75, 1.5, 1.6, 1.3, 1.6, 0.3, '#68a347'],
          [0.45, 6.75, -0.35, 1.65, 1.35, 1.65, 1.1, '#8ec659'],
          [-0.9, 6.35, -1.0, 1.25, 1.05, 1.25, 2.0, '#84bd53'],
        ]
      : [
          [0.0, 6.0, 0.0, 2.35, 2.25, 2.35, 0.6, '#7bb54c'],
          [-1.5, 5.2, -0.3, 1.55, 1.5, 1.55, 1.2, '#659f44'],
          [1.35, 5.15, 0.65, 1.7, 1.35, 1.7, 0.1, '#70aa49'],
          [-0.2, 5.0, 1.4, 1.5, 1.2, 1.5, 1.9, '#8ac357'],
          [0.35, 7.15, 0.1, 1.5, 1.45, 1.5, 0.5, '#95cd5e'],
          [-1.0, 6.7, 0.8, 1.15, 1.0, 1.15, 2.4, '#86bf52'],
        ];
  for (const [x, y, z, sx, sy, sz, rot, color] of blobs) {
    b.ico(1, 1, color, x, y, z, [sx, sy, sz], [rot * 0.35, rot, rot * 0.2]);
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('broadleaf geometry failed');
  return geo;
}

function buildPineGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  b.cyl(0.16, 0.3, 4.2, TRUNK_DARK, 0, 2.1, 0, 0, 0, 0, 6);
  b.cone(2.05, 2.8, '#3c7c56', 0, 4.35, 0, 0, 0, 8);
  b.cone(1.65, 2.5, '#478a5d', 0, 5.9, 0, 0, 0, 8);
  b.cone(1.22, 2.25, '#529862', 0, 7.35, 0, 0, 0, 8);
  b.cone(0.8, 1.9, '#5da56a', 0, 8.65, 0, 0, 0, 8);
  const geo = b.toGeometry();
  if (!geo) throw new Error('pine geometry failed');
  return geo;
}

function buildShrubGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  b.ico(1, 1, '#64a048', 0, 0.7, 0, [1.1, 0.85, 1.1], [0.2, 0.4, 0.1]);
  b.ico(1, 1, '#74af4e', 0.85, 0.55, 0.25, [0.75, 0.6, 0.75], [0.6, 1.2, 0.3]);
  b.ico(1, 1, '#5b9544', -0.7, 0.5, -0.35, [0.7, 0.55, 0.7], [0.1, 2.1, 0.5]);
  b.cyl(0.07, 0.1, 0.5, TRUNK, 0, 0.25, 0, 0, 0, 0, 5);
  const geo = b.toGeometry();
  if (!geo) throw new Error('shrub geometry failed');
  return geo;
}

function buildRockGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  b.ico(1, 1, '#928c7b', 0, 0.45, 0, [1.0, 0.62, 0.9], [0.3, 0.7, 0.15]);
  b.ico(0.6, 1, '#7f7a6b', 0.65, 0.3, 0.3, [1.0, 0.7, 0.85], [1.2, 0.2, 0.5]);
  const geo = b.toGeometry();
  if (!geo) throw new Error('rock geometry failed');
  return geo;
}

/* ---------------------------- Exclusion check ---------------------------- */

interface Exclusion {
  anchors: Array<{ x: number; z: number; r: number }>;
  paths: Array<{ pts: Array<[number, number]>; r: number }>;
}

function distToPolyline(x: number, z: number, pts: Array<[number, number]>): number {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1]![0];
    const az = pts[i - 1]![1];
    const bx = pts[i]![0];
    const bz = pts[i]![1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    let t = ((x - ax) * dx + (z - az) * dz) / l2;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) best = d;
  }
  return best;
}

function buildExclusion(): Exclusion {
  const anchors: Exclusion['anchors'] = [];
  for (const a of ANCHORS) {
    anchors.push({ x: a.x, z: a.z, r: a.kind === 'ring' ? (a.radius ?? 6.5) + 5 : 5.5 });
  }
  anchors.push({ x: -112, z: 51, r: 12 });
  anchors.push({ x: -250, z: -122, r: 11 });
  anchors.push({ x: -288, z: 218, r: 10 });
  anchors.push({ x: 126, z: -148, r: 13 });
  anchors.push({ x: 346, z: 56, r: 9 });
  anchors.push({ x: -34, z: -315, r: 9 });
  anchors.push({ x: 205, z: -155, r: 54 });
  // 云轮乐园与溶洞：保持场地开阔，树石不挡游乐设施
  anchors.push({ x: PARK.x, z: PARK.z, r: 50 });
  anchors.push({ x: CAVE.center.x, z: CAVE.center.z, r: 27 });
  anchors.push({ x: CAVE.mouth.x, z: CAVE.mouth.z, r: 15 });
  anchors.push({ x: CAVE.dock.x, z: CAVE.dock.z, r: 15 });
  const paths: Exclusion['paths'] = PATHS.map((p) => ({
    pts: sampleSpline(p.points, 4),
    r: p.width * 0.5 + 2.2,
  }));
  paths.push({ pts: sampleSpline(RAIL_POINTS, 4), r: 6.2 });
  paths.push({
    pts: [
      [RAMP_WORKSHOP.ax, RAMP_WORKSHOP.az],
      [RAMP_WORKSHOP.bx, RAMP_WORKSHOP.bz],
    ],
    r: 4.2,
  });
  return { anchors, paths };
}

function isClearOfExclusions(ex: Exclusion, x: number, z: number, extra = 0): boolean {
  for (const a of ex.anchors) {
    const dx = x - a.x;
    const dz = z - a.z;
    if (dx * dx + dz * dz < (a.r + extra) * (a.r + extra)) return false;
  }
  for (const p of ex.paths) {
    if (distToPolyline(x, z, p.pts) < p.r + extra) return false;
  }
  return true;
}

/* ------------------------------ Instancing ------------------------------ */

const dummy = new THREE.Object3D();
const tintColor = new THREE.Color();

interface Placement {
  x: number;
  y: number;
  z: number;
  s: number;
  sy: number;
  ry: number;
  tint: number;
  warm: number;
}

type TreeKind = 'broad' | 'pine' | 'shrub';

function addInstancedChunks(
  geo: THREE.BufferGeometry,
  chunks: Map<number, Placement[]>,
  castShadow: boolean,
  name: string,
  group: THREE.Group,
): void {
  for (const [chunkId, items] of chunks) {
    if (items.length === 0) continue;
    const mesh = new THREE.InstancedMesh(geo, toonVertexMaterial, items.length);
    mesh.name = `${name}-chunk${chunkId}`;
    items.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.ry, 0);
      dummy.scale.set(t.s, t.s * t.sy, t.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      tintColor.setRGB(t.tint * (1 + t.warm * 0.12), t.tint, t.tint * (1 - t.warm * 0.1));
      mesh.setColorAt(i, tintColor);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
}

export interface VegetationResult {
  group: THREE.Group;
  treeCount: number;
  rockCount: number;
}

export function buildVegetation(hf: Heightfield, quality: QualityProfile): VegetationResult {
  const group = new THREE.Group();
  group.name = 'vegetation';
  const exclusion = buildExclusion();
  const rng = makeRng(20261226, 'vegetation');

  const geos = {
    broadA: buildBroadleafGeometry(0),
    broadB: buildBroadleafGeometry(1),
    pine: buildPineGeometry(),
    shrub: buildShrubGeometry(),
    rock: buildRockGeometry(),
  };

  const chunks = {
    broadA: new Map<number, Placement[]>(),
    broadB: new Map<number, Placement[]>(),
    pine: new Map<number, Placement[]>(),
    shrub: new Map<number, Placement[]>(),
    rock: new Map<number, Placement[]>(),
  };
  const caps = { broad: 720, pine: 430, shrub: 360, rock: 150 };
  const counts = { broad: 0, pine: 0, shrub: 0, rock: 0 };

  const chunkOf = (x: number, z: number): number => {
    const cx = Math.max(0, Math.min(2, Math.floor((x + 640) / 427)));
    const cz = Math.max(0, Math.min(2, Math.floor((z + 640) / 427)));
    return cz * 3 + cx;
  };
  const push = (bucket: Map<number, Placement[]>, p: Placement) => {
    const id = chunkOf(p.x, p.z);
    const list = bucket.get(id);
    if (list) list.push(p);
    else bucket.set(id, [p]);
  };

  const tryTree = (x: number, z: number): { kind: TreeKind; p: Placement } | null => {
    if (Math.hypot(x, z) > WORLD.playableRadius + 15) return null;
    const h = hf.getHeight(x, z);
    if (h < 2.0) return null;
    if (hf.getSlope(x, z) > 0.92) return null;
    if (!isClearOfExclusions(exclusion, x, z)) return null;

    const vista = 1 - smoothstep(55, 145, Math.hypot(x + 62, z - 132));
    const fieldClear = 1 - smoothstep(62, 92, Math.hypot(x - 205, z + 155));
    const ridgeDist = Math.hypot(x + 32, z + 310);
    const north = smoothstep(-170, -380, z);
    const pineChance = Math.min(0.94, 0.08 + north * 0.72 + (1 - smoothstep(50, 200, ridgeDist)) * 0.5 + (h > 86 ? 0.18 : 0));
    const kind: TreeKind = rng.next() < pineChance ? 'pine' : 'broad';

    const grove = fbm2D(x * 0.009 + 4, z * 0.009 - 6, 2, 55);
    let density =
      kind === 'pine'
        ? 0.3 + 0.58 * smoothstep(0.34, 0.62, grove)
        : 0.3 + 0.6 * smoothstep(0.42, 0.66, grove);
    density *= 1 - vista * 0.72;
    density *= 1 - fieldClear * 0.94;
    if (rng.next() > density) return null;

    if (kind === 'broad' && counts.broad >= caps.broad) return null;
    if (kind === 'pine' && counts.pine >= caps.pine) return null;
    counts[kind]++;

    if (kind === 'pine') {
      return {
        kind,
        p: {
          x,
          y: h - 0.12,
          z,
          s: rng.range(0.8, 1.32),
          sy: rng.range(0.92, 1.22),
          ry: rng.range(0, Math.PI * 2),
          tint: rng.range(0.84, 1.08),
          warm: rng.range(-0.5, 0.2),
        },
      };
    }
    return {
      kind,
      p: {
        x,
        y: h - 0.12,
        z,
        s: rng.range(0.86, 1.4),
        sy: rng.range(0.9, 1.2),
        ry: rng.range(0, Math.PI * 2),
        tint: rng.range(0.86, 1.12),
        warm: rng.range(-0.4, 0.7),
      },
    };
  };

  // 阔叶树与松树
  for (let i = 0; i < 10500; i++) {
    const x = rng.range(-605, 605);
    const z = rng.range(-605, 605);
    const res = tryTree(x, z);
    if (!res) continue;
    if (res.kind === 'pine') push(chunks.pine, res.p);
    else push(rng.chance(0.5) ? chunks.broadA : chunks.broadB, res.p);
  }

  // 灌木（路旁与林缘）
  for (let i = 0; i < 2600; i++) {
    if (counts.shrub >= caps.shrub) break;
    const x = rng.range(-600, 600);
    const z = rng.range(-600, 600);
    const h = hf.getHeight(x, z);
    if (h < 2.2 || hf.getSlope(x, z) > 0.82) continue;
    if (!isClearOfExclusions(exclusion, x, z, -1.2)) continue;
    const vista = 1 - smoothstep(55, 145, Math.hypot(x + 62, z - 132));
    const fieldClear = 1 - smoothstep(55, 88, Math.hypot(x - 205, z + 155));
    if (rng.next() > 0.42 * (1 - vista * 0.75) * (1 - fieldClear * 0.85)) continue;
    counts.shrub++;
    push(chunks.shrub, {
      x,
      z,
      y: h - 0.1,
      s: rng.range(0.7, 1.35),
      sy: rng.range(0.75, 1.15),
      ry: rng.range(0, Math.PI * 2),
      tint: rng.range(0.86, 1.1),
      warm: rng.range(-0.4, 0.6),
    });
  }

  // 手放主景树
  HERO_TREE_POSITIONS.forEach(([x, z, s], i) => {
    const h = hf.getHeight(x, z);
    const p: Placement = { x, y: h - 0.15, z, s, sy: 1.08, ry: i * 1.31 + 0.4, tint: 1.02, warm: 0.15 };
    push(i % 2 === 0 ? chunks.broadA : chunks.broadB, p);
  });

  addInstancedChunks(geos.broadA, chunks.broadA, quality.treeShadows, 'broadleafA', group);
  addInstancedChunks(geos.broadB, chunks.broadB, quality.treeShadows, 'broadleafB', group);
  addInstancedChunks(geos.pine, chunks.pine, quality.treeShadows, 'pine', group);
  addInstancedChunks(geos.shrub, chunks.shrub, quality.treeShadows, 'shrub', group);

  // 岩石
  for (let i = 0; i < 700; i++) {
    if (counts.rock >= caps.rock) break;
    const x = rng.range(-590, 590);
    const z = rng.range(-590, 590);
    const h = hf.getHeight(x, z);
    if (h < 1.2) continue;
    if (!isClearOfExclusions(exclusion, x, z, 0.6)) continue;
    const slope = hf.getSlope(x, z);
    const high = smoothstep(55, 110, h);
    if (rng.next() > 0.16 + high * 0.55 + smoothstep(0.35, 0.8, slope) * 0.3) continue;
    const s = rng.range(0.55, 1.7) * (0.75 + high * 0.55);
    counts.rock++;
    push(chunks.rock, {
      x,
      z,
      y: h - 0.3 * s,
      s,
      sy: rng.range(0.45, 0.85),
      ry: rng.range(0, Math.PI * 2),
      tint: rng.range(0.82, 1.08),
      warm: rng.range(-0.4, 0.3),
    });
  }
  const heroRocks: Array<[number, number, number]> = [
    [-45, -322, 2.7],
    [-23, -319, 2.1],
    [-50, -308, 1.7],
    [-12, -312, 1.6],
  ];
  for (const [x, z, s] of heroRocks) {
    counts.rock++;
    push(chunks.rock, { x, z, y: hf.getHeight(x, z) - 0.4 * s, s, sy: 0.75, ry: x * 0.7, tint: 1.0, warm: 0.1 });
  }
  addInstancedChunks(geos.rock, chunks.rock, quality.treeShadows, 'rocks', group);

  return { group, treeCount: counts.broad + counts.pine + counts.shrub, rockCount: counts.rock };
}

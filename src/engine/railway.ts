import * as THREE from 'three';
import { RAIL_POINTS } from '../core/world/blueprint';
import type { Heightfield } from '../core/world/heightfield';
import { getToonGradient, toon } from './materials';
import { sampleSpline } from './terrain';

export interface RailPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  s: number;
}

export interface RailwayResult {
  group: THREE.Group;
  deckY: number[];
  points: Array<[number, number]>;
  poses: RailPose[];
  totalLength: number;
  /** 沿轨道距离 dist 处的轨道面（轨顶下方）位置与朝向 */
  sampleAt(dist: number): RailPose;
  /** 距世界点 (x,z) 最近的轨道里程 */
  nearestDistance(x: number, z: number): number;
}

interface RailSample {
  x: number;
  z: number;
  tx: number;
  tz: number;
  y: number;
  ground: number;
  overWater: boolean;
}

/**
 * 铁路：道砟带 + 枕木 + 钢轨 + 湖上栈桥桩 + 电线杆与下垂电线。
 */
export function buildRailway(hf: Heightfield): RailwayResult {
  const group = new THREE.Group();
  group.name = 'railway';
  const raw = sampleSpline(RAIL_POINTS, 12);
  const n = raw.length;

  // 计算每点位置、切线与轨道面高度（平滑）
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    const [x, z] = raw[i]!;
    const g = hf.getHeight(x, z);
    ys.push(Math.max(g + 0.4, 2.55));
  }
  const smooth = ys.slice();
  for (let pass = 0; pass < 3; pass++) {
    const src = smooth.slice();
    for (let i = 1; i < n - 1; i++) {
      smooth[i] = (src[i - 1]! + src[i]! * 2 + src[i + 1]!) / 4;
    }
  }

  const samples: RailSample[] = [];
  for (let i = 0; i < n; i++) {
    const [x, z] = raw[i]!;
    const prev = raw[Math.max(0, i - 1)]!;
    const next = raw[Math.min(n - 1, i + 1)]!;
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    const ground = hf.getHeight(x, z);
    const y = Math.max(smooth[i]!, ground + 0.35);
    samples.push({ x, z, tx, tz, y, ground, overWater: ground < 1.2 });
  }

  // 道砟/桥面带
  group.add(buildDeck(samples));

  // 枕木
  const sleeperGeo = new THREE.BoxGeometry(2.35, 0.12, 0.24);
  const sleeperMat = toon('#5d4736');
  const sleeperPositions: Array<{ x: number; y: number; z: number; ry: number }> = [];
  let distAcc = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    let d = (1.15 - distAcc) % 1.15;
    distAcc = (distAcc + segLen) % 1.15;
    while (d < segLen) {
      const k = d / segLen;
      const x = a.x + (b.x - a.x) * k;
      const z = a.z + (b.z - a.z) * k;
      const y = a.y + (b.y - a.y) * k + 0.13;
      const ry = Math.atan2(b.tx, b.tz);
      sleeperPositions.push({ x, y, z, ry });
      d += 1.15;
    }
  }
  group.add(instancedBoxes(sleeperGeo, sleeperMat, sleeperPositions, 'sleepers'));

  // 钢轨：沿每段放置细长盒子
  const railMat = toon('#6f6459');
  const railGeo = new THREE.BoxGeometry(0.11, 0.14, 1);
  const railPositions: Array<{ x: number; y: number; z: number; ry: number; len: number; offset?: number }> = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    const segLen = Math.hypot(b.x - a.x, b.z - a.z) + 0.05;
    const ry = Math.atan2(b.tx, b.tz);
    const nx = -b.tz;
    const nz = b.tx;
    for (const side of [-0.72, 0.72]) {
      railPositions.push({
        x: (a.x + b.x) / 2 + nx * side,
        y: (a.y + b.y) / 2 + 0.26,
        z: (a.z + b.z) / 2 + nz * side,
        ry,
        len: segLen,
      });
    }
  }
  group.add(instancedBoxes(railGeo, railMat, railPositions, 'rails'));

  // 栈桥桩与横梁（仅临水/低洼段）
  const pierMat = toon('#5a4534');
  const pierPosts: Array<{ x: number; y: number; z: number; ry: number; sx: number; sy: number; sz: number }> = [];
  const crossbars: Array<{ x: number; y: number; z: number; ry: number; sx: number; sy: number; sz: number }> = [];
  let lastPier = -999;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    if (!s.overWater) continue;
    const along = i * 7.5;
    if (along - lastPier < 7.5) continue;
    lastPier = along;
    const nx = -s.tz;
    const nz = s.tx;
    for (const side of [-1.35, 1.35]) {
      const px = s.x + nx * side;
      const pz = s.z + nz * side;
      const top = s.y - 0.15;
      const bottom = -8.5;
      pierPosts.push({
        x: px,
        y: (top + bottom) / 2,
        z: pz,
        ry: Math.atan2(s.tx, s.tz),
        sx: 0.36,
        sy: top - bottom,
        sz: 0.36,
      });
    }
    crossbars.push({
      x: s.x,
      y: s.y - 0.55,
      z: s.z,
      ry: Math.atan2(s.tx, s.tz),
      sx: 3.2,
      sy: 0.28,
      sz: 0.3,
    });
    crossbars.push({
      x: s.x,
      y: 0.4,
      z: s.z,
      ry: Math.atan2(s.tx, s.tz),
      sx: 3.2,
      sy: 0.26,
      sz: 0.26,
    });
  }
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  group.add(scaledBoxes(unitBox, pierMat, pierPosts, 'trestle-posts'));
  group.add(scaledBoxes(unitBox, pierMat, crossbars, 'trestle-bars'));

  // 电线杆与电线
  const poleMat = toon('#59463a');
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.15, 1, 6);
  poleGeo.translate(0, 0.5, 0);
  const poles: Array<{ x: number; y: number; z: number; ry: number; sx: number; sy: number; sz: number }> = [];
  const armBoxes: Array<{ x: number; y: number; z: number; ry: number; sx: number; sy: number; sz: number }> = [];
  const poleTops: Array<{ x: number; y: number; z: number; ax: number; az: number }> = [];
  let nextPoleAt = 6;
  let acc = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!;
    const b = samples[i]!;
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    acc += segLen;
    if (acc < nextPoleAt) continue;
    nextPoleAt += 44;
    // 铁路北侧（-z 方向）
    const nx = b.tz;
    const nz = -b.tx;
    const px = b.x + nx * 4.8;
    const pz = b.z + nz * 4.8;
    const g = hf.getHeight(px, pz);
    if (g < 0.6) continue;
    const hgt = 7.4;
    const ry = Math.atan2(b.tx, b.tz);
    poles.push({ x: px, y: g + 0.1, z: pz, ry: 0, sx: 1, sy: hgt, sz: 1 });
    // 横担横跨轨道方向（本地 X 轴垂直于轨道）
    armBoxes.push({ x: px, y: g + hgt - 0.45, z: pz, ry, sx: 1.9, sy: 0.11, sz: 0.11 });
    const wx = Math.cos(ry);
    const wz = -Math.sin(ry);
    poleTops.push({ x: px, y: g + hgt - 0.35, z: pz, ax: wx, az: wz });
  }
  group.add(scaledBoxes(poleGeo, poleMat, poles, 'telegraph-poles'));
  group.add(scaledBoxes(unitBox, poleMat, armBoxes, 'telegraph-arms'));

  // 两根下垂电线
  for (const wireSide of [-0.72, 0.72]) {
    const pts: number[] = [];
    for (let i = 0; i < poleTops.length - 1; i++) {
      const a = poleTops[i]!;
      const b = poleTops[i + 1]!;
      const ax = a.x + a.ax * wireSide;
      const az = a.z + a.az * wireSide;
      const bx = b.x + b.ax * wireSide;
      const bz = b.z + b.az * wireSide;
      const span = Math.hypot(bx - ax, bz - az);
      if (span > 90) continue;
      const segs = 8;
      for (let k = 0; k <= segs; k++) {
        if (k === 0 && pts.length > 0) continue;
        const t = k / segs;
        const sag = Math.sin(t * Math.PI) * (0.7 + span * 0.012);
        pts.push(ax + (bx - ax) * t, a.y + (b.y - a.y) * t - sag, az + (bz - az) * t);
      }
    }
    if (pts.length >= 6) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x3b332d, transparent: true, opacity: 0.85 }));
      line.name = 'telegraph-wire';
      group.add(line);
    }
  }

  // 沿轨道里程的轨道面采样（供慢车运行）
  const poses: RailPose[] = [];
  let poseAcc = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    if (i > 0) {
      const p = samples[i - 1]!;
      poseAcc += Math.hypot(s.x - p.x, s.z - p.z);
    }
    poses.push({ x: s.x, y: s.y, z: s.z, yaw: Math.atan2(s.tx, s.tz), s: poseAcc });
  }
  const totalLength = poseAcc;

  const sampleAt = (dist: number): RailPose => {
    const d = Math.max(0, Math.min(totalLength, dist));
    let lo = 0;
    let hi = poses.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (poses[mid]!.s <= d) lo = mid;
      else hi = mid;
    }
    const a = poses[lo]!;
    const b = poses[hi]!;
    const span = b.s - a.s;
    const t = span > 1e-5 ? (d - a.s) / span : 0;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
      yaw: a.yaw + ((((b.yaw - a.yaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * t,
      s: d,
    };
  };

  const nearestDistance = (x: number, z: number): number => {
    let best = 0;
    let bestD = Infinity;
    for (const p of poses) {
      const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < bestD) {
        bestD = d;
        best = p.s;
      }
    }
    return best;
  };

  return { group, deckY: samples.map((s) => s.y), points: raw, poses, totalLength, sampleAt, nearestDistance };
}

function buildDeck(samples: RailSample[]): THREE.Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const center = new THREE.Color('#9b8a71');
  const edge = new THREE.Color('#7c6c59');
  const col = new THREE.Color();
  const halfW = 1.85;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    const nx = -s.tz;
    const nz = s.tx;
    const offs = [-halfW, -halfW * 0.82, 0, halfW * 0.82, halfW];
    for (let c = 0; c < 5; c++) {
      const o = offs[c]!;
      positions.push(s.x + nx * o, s.y + (c === 0 || c === 4 ? -0.06 : 0), s.z + nz * o);
      col.copy(c === 0 || c === 4 ? edge : center);
      col.offsetHSL(0, 0, 0.02 * Math.sin(i * 0.7 + c));
      colors.push(col.r, col.g, col.b);
    }
    if (i < samples.length - 1) {
      for (let c = 0; c < 4; c++) {
        const a = i * 5 + c;
        const b = a + 1;
        const d = a + 5;
        const e = d + 1;
        indices.push(a, b, d, b, e, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: getToonGradient() });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.name = 'rail-deck';
  return mesh;
}

const dummy = new THREE.Object3D();

function instancedBoxes(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  items: Array<{ x: number; y: number; z: number; ry: number; len?: number }>,
  name: string,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, it.ry, 0);
    dummy.scale.set(1, 1, it.len ?? 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = name;
  mesh.computeBoundingSphere();
  return mesh;
}

function scaledBoxes(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  items: Array<{ x: number; y: number; z: number; ry: number; sx: number; sy: number; sz: number }>,
  name: string,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, it.ry, 0);
    dummy.scale.set(it.sx, it.sy, it.sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.name = name;
  mesh.computeBoundingSphere();
  return mesh;
}

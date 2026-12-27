import * as THREE from 'three';
import type { Environment } from './sky';
import {
  CAROUSEL_RIDE_SECONDS,
  SLIDE_RIDE_SECONDS,
  SLIDE_PATH,
  SWING_RIDE_SECONDS,
  WHEEL_RIDE_SECONDS,
  carouselSeatPose,
  sampleSlide,
  swingSeatPose,
  wheelAngleAt,
  wheelCabinAngle,
  wheelSeatPose,
  type RidePose,
} from '../core/amusement';
import {
  PARK,
  RAMP_SLIDE,
  SLIDE_TOWER,
  type RampSurface,
} from '../core/world/blueprint';
import type { Heightfield } from '../core/world/heightfield';
import { GeoBatch, makeSignMesh, toonVertexMaterial } from './materials';
import { addBench, addFlowerBox, addHouseBody, type Collider } from './props/shared';

export type ParkEvent = 'wheelDone' | 'carouselDone' | 'swingDone' | 'slideDone';
export type ParkRide = 'wheel' | 'carousel' | 'swing' | 'slide';

const UP = new THREE.Vector3(0, 1, 0);
const WHEEL_COLORS = ['#e0604a', '#f0c14b', '#4f9c94', '#f1e3c8'];
const HORSE_COLORS = ['#f4ead4', '#e8a58a', '#9fc9c2', '#f0c66b'];
const RAINBOW = ['#e0604a', '#f0a23c', '#f0d24b', '#66b56a', '#4f9c94', '#5a86c4', '#9a6bc0'];
const BUNTING = ['#c14a37', '#e0a74f', '#5d9c8a', '#f6ecd4', '#e8883f', '#7a9b95'];

function addBeam(
  b: GeoBatch,
  a: [number, number, number],
  c: [number, number, number],
  thickness: number,
  color: string,
  depth = thickness,
): void {
  const dx = c[0] - a[0];
  const dy = c[1] - a[1];
  const dz = c[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const q = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(dx / len, dy / len, dz / len));
  const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
  b.add(new THREE.BoxGeometry(thickness, len, depth), color, {
    pos: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2],
    rot: [e.x, e.y, e.z],
  });
}

function addBuntingLine(
  b: GeoBatch,
  p0: [number, number, number],
  p1: [number, number, number],
  count: number,
  sag: number,
): void {
  let prev: [number, number, number] = p0;
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const cur: [number, number, number] = [
      p0[0] + (p1[0] - p0[0]) * t,
      p0[1] + (p1[1] - p0[1]) * t - Math.sin(t * Math.PI) * sag,
      p0[2] + (p1[2] - p0[2]) * t,
    ];
    addBeam(b, prev, cur, 0.035, '#6f5338');
    if (i < count) {
      const tm = (i - 0.5) / count;
      const mx = p0[0] + (p1[0] - p0[0]) * tm;
      const my = p0[1] + (p1[1] - p0[1]) * tm - Math.sin(tm * Math.PI) * sag;
      const mz = p0[2] + (p1[2] - p0[2]) * tm;
      b.cone(0.2, 0.44, BUNTING[i % BUNTING.length]!, mx, my - 0.26, mz, 0, 0, 3);
    }
    prev = cur;
  }
}

function makeWheelFrameGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  const R = PARK.wheel.radius;
  const cream = '#f1e3c8';
  const gold = '#d8ab4e';
  for (const z of [-0.72, 0.72]) {
    b.torus(R, 0.24, cream, 0, 0, z);
    b.torus(R * 0.56, 0.1, gold, 0, 0, z);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const mid = (1.15 + R) / 2;
      b.box(0.13, R - 1.15, 0.13, cream, Math.cos(a) * mid, Math.sin(a) * mid, z, 0, 0, a - Math.PI / 2);
    }
  }
  b.cyl(1.15, 1.15, 2.4, '#c65b3e', 0, 0, 0, Math.PI / 2, 0, 0, 14);
  for (const z of [-1.3, 1.3]) {
    b.cyl(0.82, 0.82, 0.32, gold, 0, 0, z, Math.PI / 2, 0, 0, 14);
    b.cyl(0.3, 0.3, 0.4, cream, 0, 0, z * 1.12, Math.PI / 2, 0, 0, 10);
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('ferris wheel geometry failed');
  return geo;
}

function makeWheelBulbGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  const R = PARK.wheel.radius;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const z of [-0.96, 0.96]) {
      b.sphere(0.17, '#ffffff', Math.cos(a) * R, Math.sin(a) * R, z, 1, 6);
    }
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('ferris bulbs failed');
  return geo;
}

function makeGondolaGeometry(color: string, accent: string): THREE.BufferGeometry {
  const b = new GeoBatch();
  addBeam(b, [0, 0, 0], [0, -1.16, 0], 0.1, '#5b5148');
  b.box(1.9, 0.16, 1.9, color, 0, -1.22, 0);
  b.box(1.98, 0.08, 1.98, accent, 0, -1.34, 0);
  b.box(1.7, 0.12, 1.7, '#8a6642', 0, -3.0, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) b.box(0.1, 1.7, 0.1, color, sx * 0.78, -2.1, sz * 0.78);
  }
  b.box(1.5, 1.45, 0.08, accent, 0, -2.24, -0.74);
  b.box(0.08, 0.7, 1.5, color, -0.78, -2.62, 0);
  b.box(0.08, 0.7, 1.5, color, 0.78, -2.62, 0);
  b.box(1.5, 0.08, 0.08, accent, 0, -2.3, 0.78);
  b.box(1.2, 0.14, 0.05, accent, 0, -1.55, 0.82);
  const geo = b.toGeometry();
  if (!geo) throw new Error('gondola geometry failed');
  return geo;
}

function addCanopyWedge(b: GeoBatch, a0: number, a1: number, color: string): void {
  const apex: [number, number, number] = [0, 6.55, 0];
  const r = 6.9;
  const yRim = 5.15;
  const p0: [number, number, number] = [Math.sin(a0) * r, yRim, Math.cos(a0) * r];
  const p1: [number, number, number] = [Math.sin(a1) * r, yRim, Math.cos(a1) * r];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([...apex, ...p0, ...p1, ...apex, ...p1, ...p0], 3),
  );
  geo.computeVertexNormals();
  b.add(geo, color);
}

function makeCarouselGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  b.cyl(6.35, 6.35, 0.12, '#c65b3e', 0, 0.06, 0, 0, 0, 0, 24);
  b.cyl(6.2, 6.2, 0.34, '#f1e3c8', 0, 0.17, 0, 0, 0, 0, 24);
  b.cyl(6.0, 6.0, 0.1, '#d8ab4e', 0, 0.39, 0, 0, 0, 0, 24);
  b.cyl(0.5, 0.62, 6.2, '#4f8b83', 0, 3.35, 0, 0, 0, 0, 12);
  for (const y of [1.5, 3.2, 4.8]) b.torus(0.62, 0.12, '#d8ab4e', 0, y, 0, Math.PI / 2);
  const wedges = 16;
  for (let i = 0; i < wedges; i++) {
    addCanopyWedge(b, (i / wedges) * Math.PI * 2, ((i + 1) / wedges) * Math.PI * 2, i % 2 === 0 ? '#e0604a' : '#f6ecd4');
    const a = ((i + 0.5) / wedges) * Math.PI * 2;
    b.box(2.45, 0.5, 0.08, i % 2 === 0 ? '#f0c14b' : '#4f8b83', Math.sin(a) * 6.82, 4.94, Math.cos(a) * 6.82, a);
  }
  b.torus(6.9, 0.14, '#d8ab4e', 0, 5.15, 0, Math.PI / 2);
  b.cyl(0.5, 0.9, 1.3, '#e0604a', 0, 7.15, 0, 0, 0, 0, 10);
  b.sphere(0.32, '#f0c14b', 0, 7.95, 0, 1, 8);
  b.box(0.06, 1.2, 0.06, '#d8ab4e', 0, 8.7, 0);
  b.cone(0.32, 0.7, '#c14a37', 0.34, 9.1, 0, 0, -Math.PI / 2, 4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.cyl(0.05, 0.05, 4.6, '#d8ab4e', Math.sin(a) * 4.2, 2.7, Math.cos(a) * 4.2, 0, 0, 0, 6);
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('carousel geometry failed');
  return geo;
}

function makeCarouselBulbGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    b.sphere(0.14, '#ffffff', Math.sin(a) * 6.88, 4.9, Math.cos(a) * 6.88, 1, 6);
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('carousel bulbs failed');
  return geo;
}

function makeHorseGeometry(color: string, saddle: string): THREE.BufferGeometry {
  const b = new GeoBatch();
  const dark = '#6b4a32';
  b.box(0.46, 0.5, 1.15, color, 0, 0.2, 0);
  b.box(0.3, 0.66, 0.3, color, 0, 0.62, 0.42, 0, 0.35);
  b.box(0.26, 0.26, 0.5, color, 0, 0.9, 0.6);
  b.box(0.2, 0.18, 0.26, dark, 0, 0.84, 0.86);
  for (const sx of [-0.08, 0.08]) b.cone(0.055, 0.18, color, sx, 1.08, 0.48, 0, 0, 5);
  for (const sx of [-1, 1]) {
    for (const sz of [-0.38, 0.38]) b.box(0.1, 0.58, 0.1, color, sx * 0.17, -0.24, sz, 0, sz > 0 ? 0.18 : -0.18);
  }
  b.box(0.52, 0.1, 0.5, saddle, 0, 0.5, 0);
  b.box(0.1, 0.62, 0.14, dark, 0, 0.62, 0.22, 0, 0.35);
  b.box(0.1, 0.55, 0.1, dark, 0, 0.22, -0.64, 0, -0.45);
  const geo = b.toGeometry();
  if (!geo) throw new Error('horse geometry failed');
  return geo;
}

function makeSwingStaticGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  b.cyl(2.9, 3.2, 0.42, '#f1e3c8', 0, 0.21, 0, 0, 0, 0, 20);
  b.cyl(3.0, 3.0, 0.12, '#c65b3e', 0, 0.46, 0, 0, 0, 0, 20);
  b.cyl(0.4, 0.55, 9.2, '#4f8b83', 0, 4.8, 0, 0, 0, 0, 12);
  for (const y of [1.4, 3.4, 5.4]) b.torus(0.56, 0.1, '#d8ab4e', 0, y, 0, Math.PI / 2);
  b.cone(4.7, 1.8, '#e0604a', 0, 10.2, 0, 0, 0, 16);
  b.cone(4.2, 1.5, '#f6ecd4', 0, 10.42, 0, 0, 0, 16);
  b.torus(4.65, 0.14, '#d8ab4e', 0, 9.32, 0, Math.PI / 2);
  b.cyl(0.34, 0.5, 0.9, '#e0604a', 0, 11.45, 0, 0, 0, 0, 10);
  b.sphere(0.26, '#f0c14b', 0, 12.05, 0, 1, 8);
  const geo = b.toGeometry();
  if (!geo) throw new Error('swing static geometry failed');
  return geo;
}

function makeSwingRotorGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  b.cyl(0.7, 0.7, 0.5, '#d8ab4e', 0, 0, 0, 0, 0, 0, 12);
  b.torus(5.2, 0.12, '#d8ab4e', 0, 0, 0, Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.box(0.16, 0.16, 5.2, '#4f8b83', Math.sin(a) * 2.6, 0, Math.cos(a) * 2.6, a);
    b.box(0.2, 0.2, 0.5, '#e0604a', Math.sin(a) * 5.0, 0, Math.cos(a) * 5.0, a);
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('swing rotor geometry failed');
  return geo;
}

function makeSwingChairGeometry(color: string): THREE.BufferGeometry {
  const b = new GeoBatch();
  addBeam(b, [0, 0, 0], [0.7, -6.1, 0.28], 0.05, '#d8ab4e');
  addBeam(b, [0, 0, 0], [0.7, -6.1, -0.28], 0.05, '#d8ab4e');
  b.box(0.72, 0.12, 0.74, color, 0.7, -6.15, 0);
  b.box(0.12, 0.72, 0.74, color, 0.98, -5.82, 0);
  b.box(0.74, 0.08, 0.08, '#d8ab4e', 0.66, -5.5, 0);
  const geo = b.toGeometry();
  if (!geo) throw new Error('swing chair geometry failed');
  return geo;
}

function makeSlideTowerGeometry(hf: Heightfield): THREE.BufferGeometry {
  const b = new GeoBatch();
  const lx = SLIDE_TOWER.x - PARK.x;
  const lz = SLIDE_TOWER.z - PARK.z;
  const top = SLIDE_TOWER.top - PARK.y;
  // 平台与四根立柱
  b.box(4.4, 0.18, 4.4, '#a47e52', lx, top - 0.09, lz);
  b.box(4.6, 0.12, 0.2, '#7d5c3e', lx, top - 0.05, lz - 2.15);
  b.box(4.6, 0.12, 0.2, '#7d5c3e', lx, top - 0.05, lz + 2.15);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(0.24, top - 0.1, 0.24, '#7b5b3c', lx + sx * 1.95, (top - 0.1) / 2, lz + sz * 1.95);
    }
    addBeam(b, [lx + sx * 1.95, 0.4, lz - 1.95], [lx + sx * 1.95, top - 0.8, lz + 1.95], 0.1, '#8a6a46');
    addBeam(b, [lx + sx * 1.95, 0.4, lz + 1.95], [lx + sx * 1.95, top - 0.8, lz - 1.95], 0.1, '#8a6a46');
  }
  // 顶层护栏（北侧 + 西/东两侧靠北一段，南侧留给楼梯与滑梯）
  const railH = 1.0;
  for (const sx of [-1, 1]) {
    b.box(0.09, railH, 0.09, '#7b5b3c', lx + sx * 2.05, top + railH / 2, lz - 2.05);
    b.box(0.09, railH, 0.09, '#7b5b3c', lx + sx * 2.05, top + railH / 2, lz - 0.6);
    addBeam(b, [lx + sx * 2.05, top + railH, lz - 2.05], [lx + sx * 2.05, top + railH, lz + 0.5], 0.08, '#d8ab4e');
  }
  addBeam(b, [lx - 2.05, top + railH, lz - 2.05], [lx + 2.05, top + railH, lz - 2.05], 0.08, '#d8ab4e');
  addBeam(b, [lx - 2.05, top + railH * 0.55, lz - 2.05], [lx + 2.05, top + railH * 0.55, lz - 2.05], 0.06, '#8a6a46');

  // 登塔楼梯：逐级踏步 + 两侧扶手
  const r: RampSurface = RAMP_SLIDE;
  const dx = r.bx - r.ax;
  const dz = r.bz - r.az;
  const len = Math.hypot(dx, dz);
  const ry = Math.atan2(dx, dz);
  const px = Math.cos(ry);
  const pz = -Math.sin(ry);
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const x = r.ax + dx * t;
    const z = r.az + dz * t;
    const y = r.ya + (r.yb - r.ya) * t - PARK.y;
    b.box(2.35, 0.11, len / steps + 0.06, i % 2 === 0 ? '#c9a26e' : '#bd9560', x - PARK.x, y - 0.055, z - PARK.z, ry);
  }
  for (const side of [-1, 1]) {
    const off = 1.22 * side;
    const a: [number, number, number] = [r.ax - PARK.x + px * off, r.ya - PARK.y + 0.95, r.az - PARK.z + pz * off];
    const c: [number, number, number] = [r.bx - PARK.x + px * off, r.yb - PARK.y + 0.95, r.bz - PARK.z + pz * off];
    addBeam(b, a, c, 0.08, '#d8ab4e');
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      const x = r.ax + dx * t - PARK.x + px * off;
      const z = r.az + dz * t - PARK.z + pz * off;
      const y = r.ya + (r.yb - r.ya) * t - PARK.y;
      b.box(0.08, 0.98, 0.08, '#7b5b3c', x, y + 0.49, z);
    }
  }
  // 滑梯底座与支撑
  const N = 44;
  for (let i = 0; i <= N; i += 6) {
    const p = SLIDE_PATH.sample(i / N);
    const gy = hf.getHeight(p.x, p.z) - PARK.y;
    if (p.y - PARK.y - gy > 0.7) {
      addBeam(b, [p.x - PARK.x, gy, p.z - PARK.z], [p.x - PARK.x, p.y - PARK.y - 0.12, p.z - PARK.z], 0.15, '#7b5b3c');
    }
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('slide tower geometry failed');
  return geo;
}

function makeSlideTroughGeometry(): THREE.BufferGeometry {
  const b = new GeoBatch();
  const N = 44;
  let prev = SLIDE_PATH.sample(0);
  for (let i = 1; i <= N; i++) {
    const cur = SLIDE_PATH.sample(i / N);
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    const dz = cur.z - prev.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.asin(Math.max(-1, Math.min(1, dy / len)));
    const mx = (prev.x + cur.x) / 2 - PARK.x;
    const my = (prev.y + cur.y) / 2 - PARK.y;
    const mz = (prev.z + cur.z) / 2 - PARK.z;
    const color = RAINBOW[(i - 1) % RAINBOW.length]!;
    b.box(1.35, 0.12, len + 0.14, color, mx, my - 0.06, mz, yaw, pitch);
    const px = Math.cos(yaw);
    const pz = -Math.sin(yaw);
    for (const side of [-1, 1]) {
      b.box(0.12, 0.52, len + 0.14, color, mx + px * 0.72 * side, my + 0.2, mz + pz * 0.72 * side, yaw, pitch);
    }
    prev = cur;
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('slide trough geometry failed');
  return geo;
}

function makeBooth(windowGlowMat: THREE.MeshBasicMaterial): THREE.Group {
  const g = new THREE.Group();
  g.name = 'park-booth';
  g.position.set(PARK.booth.x - PARK.x, 0, PARK.booth.z - PARK.z);
  const b = new GeoBatch();
  addHouseBody(b, 3.4, 2.5, 2.8, 0, '#f2e4c4', '#c65b3e', { roofHeight: 1.35, overhang: 0.42, stoneBase: 0.3 });
  b.box(1.7, 0.1, 0.5, '#c9a26e', 0, 1.02, 1.55);
  b.box(0.14, 0.9, 0.42, '#8a6642', -0.75, 0.55, 1.55);
  b.box(0.14, 0.9, 0.42, '#8a6642', 0.75, 0.55, 1.55);
  b.box(1.5, 0.9, 0.08, '#7397b2', 0, 1.75, 1.42);
  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.72), windowGlowMat);
  glow.position.set(0, 1.75, 1.48);
  glow.renderOrder = 2;
  g.add(glow);
  const sign = makeSignMesh('售票处', 1.8, 0.62, {
    bg: '#f6ecd4',
    fg: '#b8452f',
    border: '#3f7d6a',
    fontSize: 84,
  });
  sign.position.set(0, 3.45, 1.3);
  g.add(sign);
  return g;
}

export class AmusementPark {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];

  private readonly glowMat: THREE.SpriteMaterial;
  private readonly lampGlowMat: THREE.SpriteMaterial;
  private readonly wheelGlowMat: THREE.SpriteMaterial;
  private readonly bulbMat: THREE.MeshBasicMaterial;
  private readonly wheelLight: THREE.PointLight;
  private readonly carouselLight: THREE.PointLight;

  private readonly wheelPivot: THREE.Group;
  private readonly wheelFrame: THREE.Mesh;
  private readonly gondolas: THREE.Group[] = [];
  private readonly carouselGroup: THREE.Group;
  private readonly horses: THREE.Group[] = [];
  private readonly swingRotor: THREE.Group;

  private wheelRiding = false;
  private wheelT = 0;
  private wheelAngle = 0;

  private carouselRiding = false;
  private carouselT = 0;
  private carouselStart = 0;
  private carouselAngle = 0;

  private swingRiding = false;
  private swingT = 0;
  private swingStart = 0;
  private swingAngle = 0;

  private slideRiding = false;
  private slideT = 0;

  private events: ParkEvent[] = [];

  constructor(hf: Heightfield, opts: { glowTex: THREE.Texture; windowGlowMat: THREE.MeshBasicMaterial }) {
    this.group.name = 'amusement-park';
    this.group.position.set(PARK.x, PARK.y, PARK.z);

    this.glowMat = new THREE.SpriteMaterial({
      map: opts.glowTex,
      color: 0xffd98a,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    this.lampGlowMat = new THREE.SpriteMaterial({
      map: opts.glowTex,
      color: 0xffc56b,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    this.wheelGlowMat = this.glowMat.clone();
    this.bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe3a0'), toneMapped: false });

    const b = new GeoBatch();

    /* ------------------------------ 摩天轮 ------------------------------ */
    const hx = PARK.wheel.x - PARK.x;
    const hz = PARK.wheel.z - PARK.z;
    const hubH = PARK.wheel.hubHeight;
    for (const sz of [-1, 1]) {
      const bz = hz + sz * 2.1;
      addBeam(b, [hx - 8.5, 0.2, bz], [hx, hubH, hz + sz * 0.9], 0.42, '#c65b3e');
      addBeam(b, [hx + 8.5, 0.2, bz], [hx, hubH, hz + sz * 0.9], 0.42, '#c65b3e');
      addBeam(b, [hx - 4.8, 3.2, hz + sz * 1.7], [hx + 4.8, 3.2, hz + sz * 1.7], 0.2, '#d8ab4e');
    }
    b.box(19, 0.3, 7.2, '#9a9384', hx, 0.15, hz);
    b.box(15, 0.16, 5.2, '#f1e3c8', hx, 0.34, hz + 0.3);
    this.colliders.push({ x: PARK.wheel.x - 7.8, z: PARK.wheel.z, r: 1.0 });
    this.colliders.push({ x: PARK.wheel.x + 7.8, z: PARK.wheel.z, r: 1.0 });

    this.wheelPivot = new THREE.Group();
    this.wheelPivot.position.set(hx, hubH, hz);
    this.group.add(this.wheelPivot);
    this.wheelFrame = new THREE.Mesh(makeWheelFrameGeometry(), toonVertexMaterial);
    this.wheelFrame.castShadow = true;
    this.wheelFrame.receiveShadow = true;
    this.wheelPivot.add(this.wheelFrame);
    const wheelBulbs = new THREE.Mesh(makeWheelBulbGeometry(), this.bulbMat);
    this.wheelFrame.add(wheelBulbs);
    const wheelGlow = new THREE.Sprite(this.wheelGlowMat);
    wheelGlow.scale.setScalar(7);
    this.wheelPivot.add(wheelGlow);
    this.wheelLight = new THREE.PointLight(0xffd08a, 0, 42, 2);
    this.wheelLight.position.set(hx, hubH + 1, hz);
    this.group.add(this.wheelLight);

    for (let i = 0; i < PARK.wheel.cabins; i++) {
      const color = WHEEL_COLORS[i % WHEEL_COLORS.length]!;
      const accent = WHEEL_COLORS[(i + 2) % WHEEL_COLORS.length]!;
      const g = new THREE.Group();
      g.name = `gondola-${i}`;
      const mesh = new THREE.Mesh(makeGondolaGeometry(color, accent), toonVertexMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      this.wheelPivot.add(g);
      this.gondolas.push(g);
    }

    /* ------------------------------ 旋转木马 ------------------------------ */
    this.carouselGroup = new THREE.Group();
    this.carouselGroup.position.set(PARK.carousel.x - PARK.x, 0, PARK.carousel.z - PARK.z);
    this.group.add(this.carouselGroup);
    const carouselMesh = new THREE.Mesh(makeCarouselGeometry(), toonVertexMaterial);
    carouselMesh.castShadow = true;
    carouselMesh.receiveShadow = true;
    this.carouselGroup.add(carouselMesh);
    this.carouselGroup.add(new THREE.Mesh(makeCarouselBulbGeometry(), this.bulbMat));
    for (let i = 0; i < 8; i++) {
      const color = HORSE_COLORS[i % HORSE_COLORS.length]!;
      const saddle = i % 2 === 0 ? '#c14a37' : '#3f7d6a';
      const g = new THREE.Group();
      g.name = `carousel-horse-${i}`;
      const mesh = new THREE.Mesh(makeHorseGeometry(color, saddle), toonVertexMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      this.carouselGroup.add(g);
      this.horses.push(g);
    }
    this.carouselLight = new THREE.PointLight(0xffcf8a, 0, 28, 2);
    this.carouselLight.position.set(PARK.carousel.x - PARK.x, 4.9, PARK.carousel.z - PARK.z);
    this.group.add(this.carouselLight);
    this.colliders.push({ x: PARK.carousel.x, z: PARK.carousel.z, r: 6.4 });

    /* ------------------------------ 云朵飞椅 ------------------------------ */
    const sx = PARK.swing.x - PARK.x;
    const sz = PARK.swing.z - PARK.z;
    const swingStatic = new THREE.Mesh(makeSwingStaticGeometry(), toonVertexMaterial);
    swingStatic.position.set(sx, 0, sz);
    swingStatic.castShadow = true;
    swingStatic.receiveShadow = true;
    this.group.add(swingStatic);
    this.swingRotor = new THREE.Group();
    this.swingRotor.position.set(sx, 8.4, sz);
    this.group.add(this.swingRotor);
    const rotorMesh = new THREE.Mesh(makeSwingRotorGeometry(), toonVertexMaterial);
    rotorMesh.castShadow = true;
    this.swingRotor.add(rotorMesh);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const color = WHEEL_COLORS[i % WHEEL_COLORS.length]!;
      const chair = new THREE.Mesh(makeSwingChairGeometry(color), toonVertexMaterial);
      chair.castShadow = true;
      chair.position.set(Math.sin(a) * 5.2, 0, Math.cos(a) * 5.2);
      chair.rotation.y = a - Math.PI / 2;
      this.swingRotor.add(chair);
    }
    this.colliders.push({ x: PARK.swing.x, z: PARK.swing.z, r: 2.9 });

    /* ------------------------------ 彩虹滑梯 ------------------------------ */
    const towerMesh = new THREE.Mesh(makeSlideTowerGeometry(hf), toonVertexMaterial);
    towerMesh.castShadow = true;
    towerMesh.receiveShadow = true;
    this.group.add(towerMesh);
    const troughMesh = new THREE.Mesh(makeSlideTroughGeometry(), toonVertexMaterial);
    troughMesh.castShadow = true;
    troughMesh.receiveShadow = true;
    this.group.add(troughMesh);
    for (const px of [-2, 2]) this.colliders.push({ x: PARK.slide.x + px, z: PARK.slide.z - 2, r: 0.32 });
    const slideSign = makeSignMesh('彩虹滑梯', 2.1, 0.78, {
      bg: '#f6ecd4',
      fg: '#b8452f',
      border: '#5a86c4',
      fontSize: 80,
    });
    slideSign.position.set(PARK.slide.x - PARK.x, 6.5, PARK.slide.z - PARK.z - 2.26);
    slideSign.rotation.y = Math.PI;
    this.group.add(slideSign);

    /* --------------------------- 大门、售票处与装饰 --------------------------- */
    const gateDirX = 0.381;
    const gateDirZ = 0.925;
    const perpX = gateDirZ;
    const perpZ = -gateDirX;
    const gx = PARK.gate.x - PARK.x;
    const gz = PARK.gate.z - PARK.z;
    const postA: [number, number, number] = [gx - perpX * 2.5, 0, gz - perpZ * 2.5];
    const postB: [number, number, number] = [gx + perpX * 2.5, 0, gz + perpZ * 2.5];
    for (const p of [postA, postB]) {
      b.box(0.36, 4.5, 0.36, '#7b5b3c', p[0], 2.25, p[2]);
      b.box(0.62, 0.32, 0.62, '#9a9384', p[0], 0.16, p[2]);
      b.sphere(0.24, '#f0c14b', p[0], 4.72, p[2], 1, 8);
    }
    addBeam(b, [postA[0], 4.3, postA[2]], [postB[0], 4.3, postB[2]], 0.24, '#c65b3e');
    addBeam(b, [postA[0], 3.6, postA[2]], [postB[0], 3.6, postB[2]], 0.1, '#d8ab4e');
    this.colliders.push({ x: PARK.gate.x - perpX * 2.5, z: PARK.gate.z - perpZ * 2.5, r: 0.4 });
    this.colliders.push({ x: PARK.gate.x + perpX * 2.5, z: PARK.gate.z + perpZ * 2.5, r: 0.4 });

    const gateSign = makeSignMesh('云轮乐园', 4.2, 1.2, {
      sub: 'YUNLUN PARK',
      bg: '#f6ecd4',
      fg: '#b8452f',
      border: '#3f7d6a',
      fontSize: 96,
    });
    gateSign.position.set(gx, 4.95, gz);
    gateSign.rotation.y = Math.atan2(-gateDirX, -gateDirZ);
    this.group.add(gateSign);

    const booth = makeBooth(opts.windowGlowMat);
    this.group.add(booth);
    this.colliders.push({ x: 394.5, z: 242.5, r: 1.85 });

    // 长椅、花箱与气球
    addBench(b, 405 - PARK.x, 0, 226 - PARK.z, Math.PI);
    addBench(b, 431 - PARK.x, 0, 215 - PARK.z, -Math.PI / 2);
    addBench(b, 380 - PARK.x, 0, 224 - PARK.z, 0.8);
    addFlowerBox(b, 389 - PARK.x, 0, 237 - PARK.z, 2.2, ['#f7cf4e', '#fff6e3', '#e88f9a'], 0.35);
    addFlowerBox(b, 399 - PARK.x, 0, 234.5 - PARK.z, 2.0, ['#e88f9a', '#f7cf4e', '#bba0d8'], -0.3);
    addFlowerBox(b, 410 - PARK.x, 0, 226 - PARK.z, 2.0, ['#fff6e3', '#f0a23c', '#e88f9a'], 0);
    const balloonCols = ['#e0604a', '#f0c14b', '#4f9c94', '#9a6bc0', '#f1e3c8'];
    for (let i = 0; i < 5; i++) {
      const bx = 399.5 - PARK.x + Math.sin(i * 1.9) * 0.55;
      const bz = 243.5 - PARK.z + Math.cos(i * 1.3) * 0.4;
      const by = 4.1 + (i % 3) * 0.45;
      b.box(0.025, by - 0.4, 0.025, '#6f5338', bx, (by + 0.4) / 2, bz);
      b.sphere(0.32, balloonCols[i % balloonCols.length]!, bx, by, bz, [1, 1.18, 1], 8);
    }

    // 路灯
    const lampPositions: Array<[number, number]> = [
      [380, 228],
      [403, 230],
      [433, 207],
      [382, 203],
      [411, 196],
      [438, 222],
    ];
    const lampTops: Array<[number, number, number]> = [];
    for (const [lx, lz] of lampPositions) {
      const x = lx - PARK.x;
      const z = lz - PARK.z;
      b.cyl(0.26, 0.34, 0.3, '#9a9384', x, 0.15, z, 0, 0, 0, 8);
      b.box(0.14, 4.2, 0.14, '#4f8b83', x, 2.1, z);
      b.box(0.9, 0.1, 0.1, '#4f8b83', x + 0.36, 4.12, z);
      b.box(0.32, 0.42, 0.32, '#f0c66b', x + 0.78, 3.82, z);
      b.box(0.42, 0.08, 0.42, '#3f6f69', x + 0.78, 4.06, z);
      b.box(0.42, 0.08, 0.42, '#3f6f69', x + 0.78, 3.6, z);
      const glow = new THREE.Sprite(this.lampGlowMat);
      glow.position.set(x + 0.78, 3.84, z);
      glow.scale.setScalar(2.6);
      this.group.add(glow);
      lampTops.push([lx, PARK.y + 4.25, lz]);
      this.colliders.push({ x: lx, z: lz, r: 0.28 });
    }

    // 彩旗串
    const gateA: [number, number, number] = [PARK.gate.x - perpX * 2.5, PARK.y + 4.4, PARK.gate.z - perpZ * 2.5];
    const gateB: [number, number, number] = [PARK.gate.x + perpX * 2.5, PARK.y + 4.4, PARK.gate.z + perpZ * 2.5];
    const toLocal = (p: [number, number, number]): [number, number, number] => [p[0] - PARK.x, p[1] - PARK.y, p[2] - PARK.z];
    addBuntingLine(b, toLocal(gateA), toLocal(lampTops[0]!), 5, 0.4);
    addBuntingLine(b, toLocal(gateB), toLocal(lampTops[1]!), 12, 1.0);
    addBuntingLine(b, toLocal(lampTops[1]!), toLocal(lampTops[2]!), 12, 0.9);
    addBuntingLine(b, toLocal(lampTops[3]!), toLocal(lampTops[4]!), 10, 0.7);
    addBuntingLine(b, toLocal(lampTops[2]!), toLocal(lampTops[5]!), 6, 0.5);

    const staticMesh = b.build(toonVertexMaterial, true);
    if (staticMesh) this.group.add(staticMesh);

    this.updateVisuals(0, 0);
  }

  /* ------------------------------ 状态 ------------------------------ */

  get activeRide(): ParkRide | null {
    if (this.wheelRiding) return 'wheel';
    if (this.carouselRiding) return 'carousel';
    if (this.swingRiding) return 'swing';
    if (this.slideRiding) return 'slide';
    return null;
  }

  isWheelRiding(): boolean {
    return this.wheelRiding;
  }

  isCarouselRiding(): boolean {
    return this.carouselRiding;
  }

  isSwingRiding(): boolean {
    return this.swingRiding;
  }

  isSliding(): boolean {
    return this.slideRiding;
  }

  consumeEvents(): ParkEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  startWheelRide(): void {
    this.wheelRiding = true;
    this.wheelT = 0;
    this.wheelAngle = 0;
  }

  startCarouselRide(): void {
    this.carouselRiding = true;
    this.carouselT = 0;
    this.carouselStart = this.carouselAngle;
  }

  startSwingRide(): void {
    this.swingRiding = true;
    this.swingT = 0;
    this.swingStart = this.swingAngle;
  }

  startSlideRide(): void {
    this.slideRiding = true;
    this.slideT = 0;
  }

  cancelRides(): void {
    this.wheelRiding = false;
    this.carouselRiding = false;
    this.swingRiding = false;
    this.slideRiding = false;
    this.wheelT = 0;
    this.slideT = 0;
    this.wheelAngle = 0;
    this.events = [];
  }

  /** 调试/测试：把当前乘坐的设施直接推进到结束前一刻。 */
  skipToEnd(): void {
    if (this.wheelRiding) this.wheelT = WHEEL_RIDE_SECONDS - 0.04;
    if (this.carouselRiding) this.carouselT = CAROUSEL_RIDE_SECONDS - 0.04;
    if (this.swingRiding) this.swingT = SWING_RIDE_SECONDS - 0.04;
    if (this.slideRiding) this.slideT = SLIDE_RIDE_SECONDS - 0.04;
  }

  wheelSeat(): RidePose {
    return wheelSeatPose(Math.min(1, this.wheelT / WHEEL_RIDE_SECONDS));
  }

  carouselSeat(): RidePose {
    return carouselSeatPose(this.carouselAngle);
  }

  swingSeat(): RidePose {
    return swingSeatPose(this.swingAngle);
  }

  slideSeat(): RidePose {
    return sampleSlide(Math.min(1, this.slideT / SLIDE_RIDE_SECONDS));
  }

  debugState(): Record<string, number | boolean> {
    return {
      wheelRiding: this.wheelRiding,
      wheelAngle: Math.round(this.wheelAngle * 1000) / 1000,
      carouselRiding: this.carouselRiding,
      carouselAngle: Math.round(this.carouselAngle * 1000) / 1000,
      swingRiding: this.swingRiding,
      swingAngle: Math.round(this.swingAngle * 1000) / 1000,
      slideRiding: this.slideRiding,
      slideT: Math.round(this.slideT * 100) / 100,
    };
  }

  /* ------------------------------ 每帧更新 ------------------------------ */

  /** 模拟更新（暂停时不调用）：推进乘坐计时、转盘角度与木马上下起伏。 */
  update(dt: number, elapsed: number): void {
    if (this.wheelRiding) {
      this.wheelT += dt;
      const p = Math.min(1, this.wheelT / WHEEL_RIDE_SECONDS);
      this.wheelAngle = wheelAngleAt(p);
      if (p >= 1) {
        this.wheelRiding = false;
        this.wheelAngle = 0;
        this.events.push('wheelDone');
      }
    }
    if (this.carouselRiding) {
      this.carouselT += dt;
      const p = Math.min(1, this.carouselT / CAROUSEL_RIDE_SECONDS);
      this.carouselAngle = this.carouselStart + p * Math.PI * 4;
      if (p >= 1) {
        this.carouselRiding = false;
        this.carouselAngle = this.carouselStart % (Math.PI * 2);
        this.events.push('carouselDone');
      }
    } else {
      this.carouselAngle = (this.carouselAngle + dt * 0.2) % (Math.PI * 2);
    }
    if (this.swingRiding) {
      this.swingT += dt;
      const p = Math.min(1, this.swingT / SWING_RIDE_SECONDS);
      this.swingAngle = this.swingStart + p * Math.PI * 4;
      if (p >= 1) {
        this.swingRiding = false;
        this.swingAngle = this.swingStart % (Math.PI * 2);
        this.events.push('swingDone');
      }
    } else {
      this.swingAngle = (this.swingAngle + dt * 0.22) % (Math.PI * 2);
    }
    if (this.slideRiding) {
      this.slideT += dt;
      if (this.slideT >= SLIDE_RIDE_SECONDS) {
        this.slideRiding = false;
        this.events.push('slideDone');
      }
    }
    this.updateVisuals(dt, elapsed);
  }

  private updateVisuals(_dt: number, elapsed: number): void {
    this.wheelFrame.rotation.z = this.wheelAngle;
    const R = PARK.wheel.radius;
    for (let i = 0; i < this.gondolas.length; i++) {
      const a = wheelCabinAngle(i, this.wheelAngle);
      const g = this.gondolas[i]!;
      g.position.set(Math.sin(a) * R, -Math.cos(a) * R, 0);
      g.rotation.z = Math.sin(elapsed * 1.4 + i * 1.9) * 0.025;
    }
    this.carouselGroup.rotation.y = this.carouselAngle;
    for (let i = 0; i < this.horses.length; i++) {
      const a = (i / this.horses.length) * Math.PI * 2;
      const g = this.horses[i]!;
      g.position.set(Math.sin(a) * 4.2, 1.5 + Math.sin(elapsed * 3.2 + i * 1.7) * 0.18, Math.cos(a) * 4.2);
      g.rotation.y = a + Math.PI / 2;
    }
    this.swingRotor.rotation.y = this.swingAngle;
  }

  /** 只做灯光表现：夜里/阴雨天点亮灯泡与光晕。 */
  applyEnv(env: Environment): void {
    const dark = Math.min(1, Math.max(0, env.night + env.overcast * 0.35 + env.rain * 0.2));
    const k = Math.max(0, Math.min(1, dark * 1.3));
    this.bulbMat.color.setRGB(0.72 + 0.28 * k, 0.68 + 0.22 * k, 0.58 + 0.08 * k);
    this.lampGlowMat.opacity = 0.55 * k;
    this.wheelGlowMat.opacity = 0.42 * k;
    this.wheelLight.intensity = 20 * k;
    this.carouselLight.intensity = 14 * k;
  }
}

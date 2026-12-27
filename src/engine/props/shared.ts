import * as THREE from 'three';
import type { Heightfield } from '../../core/world/heightfield';
import { GeoBatch, makeSignMesh, type SignOptions } from '../materials';

export interface Collider {
  x: number;
  z: number;
  r: number;
}

export class PropContext {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];
  readonly windowGlowMat: THREE.MeshBasicMaterial;
  readonly hf: Heightfield;
  readonly lampGlowTexture: THREE.Texture;

  constructor(hf: Heightfield, lampGlowTexture: THREE.Texture) {
    this.group.name = 'props';
    this.hf = hf;
    this.lampGlowTexture = lampGlowTexture;
    this.windowGlowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd27a'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
  }

  addCollider(x: number, z: number, r: number): void {
    this.colliders.push({ x, z, r });
  }
}

export interface WindowOptions {
  ry?: number;
  frame?: string;
  glass?: string;
  glow?: boolean;
}

/** 在 GeoBatch 里加一扇彩色窗框的窗，并把夜光贴片加入 group（局部坐标）。 */
export function addWindow(
  b: GeoBatch,
  ctx: PropContext,
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  opts: WindowOptions = {},
): void {
  const ry = opts.ry ?? 0;
  const frame = opts.frame ?? '#4f7a58';
  const glass = opts.glass ?? '#6f96b2';
  b.box(w + 0.2, h + 0.2, 0.1, frame, x, y, z, ry);
  b.box(w, h, 0.12, glass, x, y, z, ry);
  b.box(w, 0.075, 0.15, frame, x, y, z, ry);
  b.box(0.075, h, 0.15, frame, x, y, z, ry);
  b.box(w + 0.34, 0.1, 0.24, frame, x, y - h / 2 - 0.13, z, ry);
  if (opts.glow !== false) {
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w, h), ctx.windowGlowMat);
    glow.position.set(x + Math.sin(ry) * 0.068, y, z + Math.cos(ry) * 0.068);
    glow.rotation.y = ry;
    glow.renderOrder = 2;
    group.add(glow);
  }
}

export interface SignPlacement {
  pos: [number, number, number];
  size: [number, number];
  ry?: number;
  rx?: number;
  rz?: number;
  opts?: SignOptions;
}

export function addSign(group: THREE.Object3D, text: string, p: SignPlacement): THREE.Mesh {
  const mesh = makeSignMesh(text, p.size[0], p.size[1], p.opts ?? {});
  mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
  mesh.rotation.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0);
  group.add(mesh);
  return mesh;
}

/** 花箱：木槽 + 几团花。 */
export function addFlowerBox(
  b: GeoBatch,
  x: number,
  y: number,
  z: number,
  w = 1.2,
  colors: string[] = ['#f7cf4e', '#fff6e3', '#e88f9a'],
  ry = 0,
): void {
  b.box(w, 0.22, 0.34, '#8c623f', x, y, z, ry);
  b.box(w + 0.05, 0.05, 0.38, '#6e4c32', x, y + 0.12, z, ry);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const n = Math.max(3, Math.round(w / 0.28));
  for (let i = 0; i < n; i++) {
    const lx = (i / (n - 1) - 0.5) * (w - 0.14);
    const px = x + lx * c;
    const pz = z - lx * s;
    const col = colors[i % colors.length]!;
    b.sphere(0.085, col, px, y + 0.26 + (i % 2) * 0.04, pz, [1, 0.85, 1], 6);
    b.sphere(0.075, '#5f9a45', px + 0.06, y + 0.2, pz + 0.03, [1, 0.7, 1], 5);
  }
}

/** 长椅：座板 + 靠背 + 椅脚（局部坐标，面向 +z 时人坐面朝 +z）。 */
export function addBench(b: GeoBatch, x: number, y: number, z: number, ry = 0, color = '#9a734c'): void {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const put = (lx: number, ly: number, lz: number, w: number, h: number, d: number, col = color) => {
    b.box(w, h, d, col, x + lx * c + lz * s, y + ly, z - lx * s + lz * c, ry);
  };
  put(0, 0.46, 0, 1.7, 0.08, 0.48, '#b0885a');
  put(0, 0.78, -0.22, 1.7, 0.34, 0.07);
  put(-0.72, 0.23, 0, 0.1, 0.46, 0.44, '#6f5035');
  put(0.72, 0.23, 0, 0.1, 0.46, 0.44, '#6f5035');
}

/** 木栅栏：从 (x1,z1) 到 (x2,z2)，高约 1m。 */
export function addFence(
  b: GeoBatch,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  opts: { step?: number; height?: number; color?: string; baseY?: number } = {},
): void {
  const step = opts.step ?? 2.2;
  const height = opts.height ?? 0.95;
  const color = opts.color ?? '#b39464';
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const ry = Math.atan2(dx, dz);
  const posts = Math.max(1, Math.round(len / step));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    b.box(0.13, height + 0.1, 0.13, color, x1 + dx * t, (opts.baseY ?? 0) + (height + 0.1) / 2, z1 + dz * t, ry);
  }
  const my = (opts.baseY ?? 0) + height * 0.72;
  b.box(0.07, 0.1, len, color, (x1 + x2) / 2, my, (z1 + z2) / 2, ry);
  b.box(0.07, 0.09, len, '#c8aa78', (x1 + x2) / 2, (opts.baseY ?? 0) + height * 0.4, (z1 + z2) / 2, ry);
}

/** 朝向 +z 的坡屋顶房屋主体 helper（不含窗与装饰）。 */
export function addHouseBody(
  b: GeoBatch,
  w: number,
  h: number,
  d: number,
  y0: number,
  wall: string,
  roof: string,
  opts: { roofHeight?: number; overhang?: number; stoneBase?: number; ridgeAlongX?: boolean } = {},
): void {
  const roofH = opts.roofHeight ?? Math.min(2.4, Math.max(1.5, w * 0.28));
  const overhang = opts.overhang ?? 0.5;
  const base = opts.stoneBase ?? 0.45;
  b.box(w, h, d, wall, 0, y0 + base + h / 2, 0);
  b.box(w + 0.16, base, d + 0.16, '#9a9384', 0, y0 + base / 2, 0);
  // 木构架竖梁
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(0.2, h, 0.2, '#7b5b3c', (sx * w) / 2, y0 + base + h / 2, (sz * d) / 2);
    }
  }
  // 檐下横梁
  b.box(w + 0.12, 0.18, d + 0.12, '#7b5b3c', 0, y0 + base + h, 0);
  // 屋顶（棱柱：屋脊沿 X 方向 → 旋转 π/2）
  const roofW = d + overhang * 2;
  const roofD = w + overhang * 2;
  const shape = new THREE.Shape();
  shape.moveTo(-roofW / 2, 0);
  shape.lineTo(roofW / 2, 0);
  shape.lineTo(0, roofH);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: roofD, bevelEnabled: false });
  geo.translate(0, 0, -roofD / 2);
  // 原棱柱：三角在 XY 平面、沿 Z 拉伸；旋转 y=π/2 后屋脊沿 X
  b.add(geo, roof, { pos: [0, y0 + base + h, 0], rot: [0, Math.PI / 2, 0] });
  // 屋脊压条
  b.box(w + overhang * 2 + 0.1, 0.13, 0.2, '#8a5a3c', 0, y0 + base + h + roofH + 0.02, 0);
  // 烟囱
  b.box(0.6, 1.4, 0.6, '#9a8a78', w * 0.24, y0 + base + h + roofH * 0.55 + 0.7, -d * 0.14);
  b.box(0.74, 0.14, 0.74, '#7d6c5a', w * 0.24, y0 + base + h + roofH * 0.55 + 1.42, -d * 0.14);
}

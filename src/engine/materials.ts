import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../core/rng';

/* ----------------------------- Toon gradient ----------------------------- */

let gradientTexture: THREE.DataTexture | null = null;

export function getToonGradient(): THREE.DataTexture {
  if (gradientTexture) return gradientTexture;
  const levels = [88, 165, 232, 255];
  const data = new Uint8Array(levels.length * 4);
  levels.forEach((v, i) => {
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  });
  const tex = new THREE.DataTexture(data, levels.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  gradientTexture = tex;
  return tex;
}

export const toonVertexMaterial = new THREE.MeshToonMaterial({
  color: 0xffffff,
  vertexColors: true,
  gradientMap: getToonGradient(),
});

const toonCache = new Map<string, THREE.MeshToonMaterial>();

export interface ToonOptions {
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  fog?: boolean;
}

export function toon(color: THREE.ColorRepresentation, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  const key = `${String(color)}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.side ?? 0}|${opts.transparent ? 1 : 0}|${opts.opacity ?? 1}|${opts.fog === false ? 0 : 1}`;
  const cached = toonCache.get(key);
  if (cached) return cached;
  const mat = new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: getToonGradient(),
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
  mat.fog = opts.fog !== false;
  toonCache.set(key, mat);
  return mat;
}

export function basic(
  color: THREE.ColorRepresentation,
  opts: { transparent?: boolean; opacity?: number; side?: THREE.Side; toneMapped?: boolean; depthWrite?: boolean } = {},
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    toneMapped: opts.toneMapped ?? true,
    depthWrite: opts.depthWrite ?? true,
  });
}

/* --------------------------- Canvas textures --------------------------- */

export function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export interface SignOptions {
  bg?: string;
  fg?: string;
  border?: string;
  sub?: string;
  width?: number;
  height?: number;
  fontSize?: number;
  vertical?: boolean;
  wood?: boolean;
  radius?: number;
}

/** 手绘木牌 / 纸质招牌贴图。中文标题使用系统楷体回退栈。 */
export function makeSignTexture(text: string, opts: SignOptions = {}): THREE.CanvasTexture {
  const W = opts.width ?? 512;
  const H = opts.height ?? 256;
  const vertical = opts.vertical ?? false;
  return makeCanvasTexture(W, H, (ctx) => {
    const bg = opts.bg ?? '#f2e2bc';
    const fg = opts.fg ?? '#3b3228';
    const border = opts.border ?? '#7a5a3a';
    ctx.clearRect(0, 0, W, H);
    const r = opts.radius ?? 22;
    roundRect(ctx, 6, 6, W - 12, H - 12, r);
    ctx.fillStyle = bg;
    ctx.fill();
    if (opts.wood) {
      // 木纹
      const rng = new Rng(421);
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = '#3b2a1a';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const y = 14 + i * (H / 14) + rng.range(-3, 3);
        ctx.beginPath();
        ctx.moveTo(10, y);
        ctx.bezierCurveTo(W * 0.3, y + rng.range(-5, 5), W * 0.7, y + rng.range(-5, 5), W - 10, y);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.lineWidth = vertical ? 12 : 10;
    ctx.strokeStyle = border;
    roundRect(ctx, 14, 14, W - 28, H - 28, Math.max(8, r - 8));
    ctx.stroke();
    ctx.lineWidth = 2.5;
    roundRect(ctx, 26, 26, W - 52, H - 52, Math.max(6, r - 14));
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontFamily = '"STKaiti","KaiTi","Kaiti SC","Songti SC","SimSun",serif';
    if (vertical) {
      const chars = [...text];
      const fs = opts.fontSize ?? Math.min((W - 90) / 1, ((H - 140) / chars.length) * 0.92);
      ctx.font = `700 ${Math.floor(fs)}px ${fontFamily}`;
      const gap = (H - 100) / chars.length;
      chars.forEach((ch, i) => {
        ctx.fillText(ch, W / 2, 58 + gap * (i + 0.5));
      });
    } else {
      const fs = opts.fontSize ?? Math.floor(Math.min((W - 110) / Math.max(2.2, text.length), H * 0.5));
      ctx.font = `700 ${fs}px ${fontFamily}`;
      const sub = opts.sub;
      const ty = sub ? H * 0.42 : H * 0.5;
      ctx.fillText(text, W / 2, ty);
      if (sub) {
        ctx.font = `600 ${Math.floor(fs * 0.34)}px Georgia,"Times New Roman",serif`;
        ctx.globalAlpha = 0.85;
        ctx.fillText(sub, W / 2, H * 0.72);
      }
    }
  });
}

export function makeSignMesh(
  text: string,
  width: number,
  height: number,
  opts: SignOptions = {},
): THREE.Mesh {
  const tex = makeSignTexture(text, opts);
  // 正反两面各放一张正面贴图，避免从背面看招牌时文字左右颠倒
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide, toneMapped: true });
  const geo = new THREE.PlaneGeometry(width, height);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `sign:${text}`;
  const back = new THREE.Mesh(geo, mat);
  back.rotation.y = Math.PI;
  back.position.z = -0.012;
  back.name = `sign:${text}:back`;
  mesh.add(back);
  return mesh;
}

export function makeGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)'): THREE.CanvasTexture {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

export function makePetalTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.5);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.7, 'rgba(255,248,235,0.95)');
    g.addColorStop(1, 'rgba(255,248,235,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function makeCloudTexture(seed: number): THREE.CanvasTexture {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    const rng = new Rng(seed);
    ctx.clearRect(0, 0, w, h);
    // 云底：偏蓝紫的阴影团
    for (let i = 0; i < 9; i++) {
      const x = rng.range(w * 0.2, w * 0.8);
      const y = rng.range(h * 0.6, h * 0.8);
      const r = rng.range(24, 40);
      const g = ctx.createRadialGradient(x, y + 5, 2, x, y, r);
      g.addColorStop(0, 'rgba(166,186,216,0.55)');
      g.addColorStop(0.7, 'rgba(166,186,216,0.25)');
      g.addColorStop(1, 'rgba(166,186,216,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // 上方轮廓清晰的暖白云团
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const x = w * (0.12 + t * 0.76) + rng.range(-10, 10);
      const mid = 1 - Math.abs(t - 0.5) * 1.4;
      const y = h * (0.56 - mid * 0.22) + rng.range(-8, 8);
      const r = rng.range(16, 30) * (0.7 + mid * 0.55);
      const g = ctx.createRadialGradient(x, y - r * 0.25, r * 0.15, x, y, r);
      g.addColorStop(0, 'rgba(255,253,247,0.99)');
      g.addColorStop(0.72, 'rgba(255,250,238,0.92)');
      g.addColorStop(1, 'rgba(255,248,234,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // 顶部提亮
    for (let i = 0; i < 8; i++) {
      const x = rng.range(w * 0.32, w * 0.68);
      const y = rng.range(h * 0.22, h * 0.4);
      const r = rng.range(14, 26);
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(255,255,252,0.95)');
      g.addColorStop(1, 'rgba(255,255,252,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/* ------------------------------ Geometry batch ------------------------------ */

export interface Transform {
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number] | number;
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpColor = new THREE.Color();

function preparedGeometry(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const c = tmpColor.set(color as THREE.ColorRepresentation);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3 + 0] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * 把一个建筑/道具里的所有纯色零件烘焙顶点色并合并成单个网格（共享 toonVertexMaterial），
 * 大幅降低 draw call；招牌等带贴图的单独挂。
 */
export class GeoBatch {
  private parts: THREE.BufferGeometry[] = [];

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, transform: Transform = {}): this {
    const g = preparedGeometry(geo, color);
    const pos = transform.pos ?? [0, 0, 0];
    const rot = transform.rot ?? [0, 0, 0];
    const sc = transform.scale ?? 1;
    tmpEuler.set(rot[0], rot[1], rot[2], 'XYZ');
    tmpQuat.setFromEuler(tmpEuler);
    tmpPos.set(pos[0], pos[1], pos[2]);
    if (typeof sc === 'number') tmpScale.set(sc, sc, sc);
    else tmpScale.set(sc[0], sc[1], sc[2]);
    tmpMatrix.compose(tmpPos, tmpQuat, tmpScale);
    g.applyMatrix4(tmpMatrix);
    this.parts.push(g);
    geo.dispose();
    return this;
  }

  box(
    w: number,
    h: number,
    d: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    ry = 0,
    rx = 0,
    rz = 0,
  ): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, { pos: [x, y, z], rot: [rx, ry, rz] });
  }

  cyl(
    rTop: number,
    rBottom: number,
    h: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    rx = 0,
    rz = 0,
    ry = 0,
    segments = 10,
  ): this {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, segments), color, {
      pos: [x, y, z],
      rot: [rx, ry, rz],
    });
  }

  sphere(
    r: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    scale: [number, number, number] | number = 1,
    segments = 10,
  ): this {
    return this.add(new THREE.SphereGeometry(r, segments, Math.max(6, segments - 2)), color, { pos: [x, y, z], scale });
  }

  ico(
    r: number,
    detail: number,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    scale: [number, number, number] | number = 1,
    rot: [number, number, number] = [0, 0, 0],
  ): this {
    return this.add(new THREE.IcosahedronGeometry(r, detail), color, { pos: [x, y, z], rot, scale });
  }

  cone(r: number, h: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, rx = 0, rz = 0, segments = 8): this {
    return this.add(new THREE.ConeGeometry(r, h, segments), color, { pos: [x, y, z], rot: [rx, 0, rz] });
  }

  torus(r: number, tube: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2): this {
    return this.add(new THREE.TorusGeometry(r, tube, 6, 16, arc), color, { pos: [x, y, z], rot: [rx, ry, rz] });
  }

  extrude(shape: THREE.Shape, depth: number, color: THREE.ColorRepresentation, transform: Transform = {}): this {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 });
    return this.add(geo, color, transform);
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.parts.length === 0) return null;
    const merged = mergeGeometries(this.parts, false);
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    if (!merged) throw new Error('GeoBatch merge failed');
    merged.computeBoundingSphere();
    return merged;
  }

  build(material: THREE.Material = toonVertexMaterial, shadows = true): THREE.Mesh | null {
    const merged = this.toGeometry();
    if (!merged) return null;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    return mesh;
  }
}

/** 三角屋顶棱柱：屋脊沿本地 Z 轴，底边在 y=0。 */
export function gableRoofGeometry(width: number, depth: number, height: number, overhang = 0.4): THREE.BufferGeometry {
  const w = width / 2 + overhang;
  const d = depth / 2 + overhang;
  const shape = new THREE.Shape();
  shape.moveTo(-w, 0);
  shape.lineTo(w, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d * 2, bevelEnabled: false });
  geo.translate(0, 0, -d);
  return geo;
}

/** 半圆/任意圆弧的点列表，用于拱门、彩虹等。 */
export function arcPoints(cx: number, cy: number, r: number, a0: number, a1: number, steps: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

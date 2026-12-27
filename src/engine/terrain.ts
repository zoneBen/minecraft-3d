import * as THREE from 'three';
import { fbm2D, lerp, smoothstep } from '../core/noise';
import { makeRng } from '../core/rng';
import {
  CAVE,
  FLAT_SURFACES,
  LAKE,
  PARK,
  PATHS,
  RAIL_POINTS,
  RAMP_WORKSHOP,
  WORLD,
} from '../core/world/blueprint';
import { Heightfield } from '../core/world/heightfield';
import { getToonGradient, makeCanvasTexture } from './materials';

export const MASK_RES = 512;
export const MASK_SIZE = 1280;

const C = {
  grassLight: new THREE.Color('#84ba50'),
  grassMid: new THREE.Color('#5c9a45'),
  grassDark: new THREE.Color('#387642'),
  grassYellow: new THREE.Color('#a5c25d'),
  dirt: new THREE.Color('#b99a63'),
  rock: new THREE.Color('#8f8975'),
  rockDark: new THREE.Color('#6c685d'),
  sand: new THREE.Color('#dcc892'),
  bedShallow: new THREE.Color('#6f9f95'),
  bedDeep: new THREE.Color('#2d5b6b'),
  flowerA: new THREE.Color('#e2c15a'),
  flowerB: new THREE.Color('#dc9a8c'),
  flowerC: new THREE.Color('#bba0d8'),
  dryGrass: new THREE.Color('#c9b768'),
};

/** 采样 Catmull-Rom 样条成折线（供路径、铁路、栅格化与摆放使用）。 */
export function sampleSpline(points: Array<[number, number]>, perSegment = 10): Array<[number, number]> {
  if (points.length < 2) return points.slice();
  const out: Array<[number, number]> = [];
  const p = (i: number): [number, number] => points[Math.max(0, Math.min(points.length - 1, i))]!;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = p(i - 1);
    const p1 = p(i);
    const p2 = p(i + 1);
    const p3 = p(i + 2);
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, z]);
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

/** 粗采样折线，用于撒点避让。 */
export function sampleSplineCoarse(points: Array<[number, number]>, perSegment = 4): Array<[number, number]> {
  return sampleSpline(points, perSegment);
}

export function lakeEllipseDist(x: number, z: number): number {
  const lx = (x - LAKE.cx) / LAKE.rx;
  const lz = (z - LAKE.cz) / LAKE.rz;
  return Math.hypot(lx, lz);
}

export interface TerrainTextures {
  heightTex: THREE.DataTexture;
  maskTex: THREE.DataTexture;
  detailTex: THREE.CanvasTexture;
}

function buildHeightTexture(hf: Heightfield): THREE.DataTexture {
  const n = hf.n + 1;
  // DataTexture 按行存储，ix 为 x，iz 为 z
  const data = new Float32Array(n * n);
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      data[iz * n + ix] = hf.data[iz * n + ix]!;
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.FloatType);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function drawExclusionMask(): { data: Uint8ClampedArray } {
  const N = MASK_RES;
  const canvas = document.createElement('canvas');
  canvas.width = N;
  canvas.height = N;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, N, N);
  const k = N / MASK_SIZE;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';

  const drawPath = (pts: Array<[number, number]>, widthMeters: number) => {
    ctx.lineWidth = Math.max(1.2, widthMeters * k);
    ctx.beginPath();
    pts.forEach(([x, z], i) => {
      const px = (x + 640) * k;
      const pz = (z + 640) * k;
      if (i === 0) ctx.moveTo(px, pz);
      else ctx.lineTo(px, pz);
    });
    ctx.stroke();
  };

  for (const path of PATHS) {
    drawPath(sampleSpline(path.points, 8), path.width + 1.6);
  }
  drawPath(sampleSpline(RAIL_POINTS, 8), 6.4);
  drawPath(
    [
      [RAMP_WORKSHOP.ax, RAMP_WORKSHOP.az],
      [RAMP_WORKSHOP.bx, RAMP_WORKSHOP.bz],
    ],
    4.6,
  );

  const circles: Array<[number, number, number]> = [
    [-112, 52, 8.5],
    [-250, -122, 9.5],
    [-288, 219, 7.5],
    [-20, 244, 9],
    [-34, -315, 8],
    [-46, -319, 5],
    [126, -148, 10.5],
    [346, 56, 7],
    [-270, -108, 4.6],
    [-252, -98, 4.2],
    // 云轮乐园的设施与入口
    [PARK.wheel.x, PARK.wheel.z, 9.5],
    [PARK.carousel.x, PARK.carousel.z, 8],
    [PARK.slide.x, PARK.slide.z, 5],
    [PARK.swing.x, PARK.swing.z, 7.5],
    [PARK.gate.x, PARK.gate.z, 5],
    [PARK.booth.x, PARK.booth.z, 4.5],
    // 溶洞山体与码头
    [CAVE.center.x, CAVE.center.z, 23],
    [CAVE.dock.x, CAVE.dock.z, 9],
    [CAVE.mouth.x, CAVE.mouth.z, 10],
  ];
  for (const [x, z, r] of circles) {
    ctx.beginPath();
    ctx.arc((x + 640) * k, (z + 640) * k, r * k, 0, Math.PI * 2);
    ctx.fill();
  }
  // 站台与瞭望台矩形
  for (const s of FLAT_SURFACES) {
    if (s.id === 'workshop_tower') continue;
    if (s.id === 'ridge_deck') continue;
    ctx.fillRect((s.x - s.hx + 640) * k, (s.z - s.hz + 640) * k, s.hx * 2 * k, s.hz * 2 * k);
  }
  const img = ctx.getImageData(0, 0, N, N);
  return { data: img.data };
}

function buildMaskTexture(hf: Heightfield): { tex: THREE.DataTexture; data: Uint8Array } {
  const N = MASK_RES;
  const ex = drawExclusionMask().data;
  const data = new Uint8Array(N * N * 4);
  const windmill = { x: 340, z: 70 };
  for (let iz = 0; iz < N; iz++) {
    const z = -640 + ((iz + 0.5) / N) * MASK_SIZE;
    for (let ix = 0; ix < N; ix++) {
      const x = -640 + ((ix + 0.5) / N) * MASK_SIZE;
      const i = iz * N + ix;
      const h = hf.getHeight(x, z);
      const slope = hf.getSlope(x, z);
      const excluded = ex[i * 4]! / 255;

      let grass = 1;
      if (h < 0.35) grass = 0;
      if (slope > 0.72) grass *= 1 - smoothstep(0.72, 1.0, slope);
      grass *= 1 - excluded;
      const gn = fbm2D(x * 0.02 + 3, z * 0.02 - 1, 2, 77);
      grass *= 0.8 + 0.2 * gn;
      grass *= 0.55 + 0.45 * fbm2D(x * 0.006 - 2, z * 0.006 + 8, 3, 78);
      grass = Math.max(0, Math.min(1, grass));

      const dField = Math.hypot(x - 205, z + 155);
      const dLawn = Math.hypot(x - 86, z - 216);
      const dWind = Math.hypot(x - windmill.x, z - windmill.z);
      const meadowNoise = fbm2D(x * 0.013 + 9, z * 0.013 + 1, 3, 89);
      let flower = 0.08 + smoothstep(0.48, 0.68, meadowNoise) * 0.95;
      const patchFine = fbm2D(x * 0.05 - 4, z * 0.05 + 6, 2, 93);
      flower *= 0.55 + 0.6 * patchFine;
      if (dField < 52) flower *= 0.6;
      if (dLawn < 24) flower = Math.max(flower, 0.75);
      const dPostVista = Math.hypot(x + 92, z - 112);
      if (dPostVista < 62) flower = Math.max(flower, (0.5 + 0.4 * patchFine) * (1 - smoothstep(30, 62, dPostVista) * 0.6));
      // 风车坡花田条带
      const windBand = 0.5 + 0.5 * Math.sin((x - windmill.x) * 0.16 + (z - windmill.z) * 0.075 + 1.1);
      const windZone = (1 - smoothstep(75, 138, dWind)) * (1 - smoothstep(0.55, 0.95, slope));
      const stripe = smoothstep(0.38, 0.82, windBand) * windZone;
      flower = Math.max(flower, stripe * 0.95);
      flower *= grass > 0.05 ? 1 : 0;
      flower = Math.max(0, Math.min(1, flower));

      const depth = h < 0 ? Math.min(10, -h) : 0;

      data[i * 4 + 0] = Math.round(grass * 255);
      data[i * 4 + 1] = Math.round(flower * 255);
      data[i * 4 + 2] = Math.round(stripe * 255);
      data[i * 4 + 3] = Math.round((depth / 10) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return { tex, data };
}

function buildDetailTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(0, 0, w, h);
    const rng = makeRng(909, 'terrain-detail');
    for (let i = 0; i < 160; i++) {
      const x = rng.range(0, w);
      const y = rng.range(0, h);
      const r = rng.range(4, 22);
      const bright = rng.range(200, 255);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${bright},${bright},${bright},0.6)`);
      g.addColorStop(1, `rgba(${bright},${bright},${bright},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = `rgba(150,150,150,${rng.range(0.06, 0.16)})`;
      ctx.lineWidth = rng.range(1, 3);
      const x = rng.range(0, w);
      const y = rng.range(0, h);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + rng.range(-20, 20), y + rng.range(6, 24), x + rng.range(-34, 34), y + rng.range(24, 46));
      ctx.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const tmpColor = new THREE.Color();
const tmpColor2 = new THREE.Color();

function terrainColor(x: number, z: number, h: number, ny: number, out: THREE.Color): void {
  const slope = Math.sqrt(Math.max(0, 1 - ny * ny)) / Math.max(0.2, ny);
  const n = fbm2D(x * 0.017 + 5, z * 0.017 - 3, 3, 101);
  const n2 = fbm2D(x * 0.045 - 8, z * 0.045 + 2, 2, 103);

  // 草地三色混合
  out.copy(C.grassDark).lerp(C.grassMid, smoothstep(0.25, 0.55, n));
  out.lerp(C.grassLight, smoothstep(0.5, 0.82, n));
  if (h > 52) out.lerp(C.grassYellow, smoothstep(52, 105, h) * 0.16);
  out.offsetHSL(0, 0, (n2 - 0.5) * 0.035);

  // 风车坡花田条带
  const dWind = Math.hypot(x - 340, z - 70);
  if (dWind < 140 && h > 0) {
    const band = 0.5 + 0.5 * Math.sin((x - 340) * 0.16 + (z - 70) * 0.075 + 1.1);
    const stripe = smoothstep(0.38, 0.82, band) * (1 - smoothstep(75, 140, dWind));
    const pick = n2 < 0.36 ? C.flowerA : n2 < 0.55 ? C.flowerB : n2 < 0.7 ? C.flowerC : C.flowerA;
    tmpColor.copy(pick);
    out.lerp(tmpColor, stripe * 0.24);
  }
  // 大草场与湖畔草坪更明亮
  if (Math.hypot(x - 205, z + 155) < 54) out.lerp(C.grassYellow, 0.22);
  if (Math.hypot(x - 86, z - 216) < 26) out.lerp(C.grassYellow, 0.18);
  // 邮局坡一带稍微偏暖
  if (Math.hypot(x + 112, z - 56) < 70) out.lerp(C.grassYellow, 0.1);

  // 陡坡与高山露岩
  let rockMix = smoothstep(0.55, 0.98, slope) * 0.82;
  if (h > 104) rockMix = Math.max(rockMix, smoothstep(104, 132, h) * 0.65 * (0.5 + n2));
  if (h > 130) rockMix = Math.max(rockMix, smoothstep(130, 165, h) * 0.7);
  if (rockMix > 0) {
    tmpColor.copy(C.rock).lerp(C.rockDark, n2);
    out.lerp(tmpColor, Math.min(1, rockMix));
  }

  // 湖岸沙地与湖底（含溶洞水道与洞厅水下）
  const ld = lakeEllipseDist(x, z);
  const nearCave = Math.hypot(x - CAVE.center.x, z - CAVE.center.z) < 40 || (x > 205 && x < 350 && Math.abs(z - 344) < 18);
  if (h < 2.4 && (ld < 1.16 || nearCave)) {
    const s = (1 - smoothstep(0.2, 2.4, h)) * (0.65 + 0.35 * n2);
    out.lerp(C.sand, Math.min(1, s));
    if (h < -0.1) {
      const depth = Math.min(1, -h / 7.5);
      tmpColor.copy(C.bedShallow).lerp(C.bedDeep, depth);
      out.lerp(tmpColor, smoothstep(0.05, 1.6, -h));
    }
  }
  // 远处边界变深
  const r = Math.hypot(x, z);
  if (r > 520) out.lerp(C.dryGrass, smoothstep(520, 660, r) * 0.25);
  // 高光处微暖
  tmpColor2.copy(out);
}

export interface TerrainResult {
  group: THREE.Group;
  textures: TerrainTextures;
  maskData: Uint8Array;
}

export function buildTerrain(hf: Heightfield): TerrainResult {
  const heightTex = buildHeightTexture(hf);
  const maskBuilt = buildMaskTexture(hf);
  const maskTex = maskBuilt.tex;
  const detailTex = buildDetailTexture();
  const material = new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: getToonGradient(),
    map: detailTex,
  });

  const group = new THREE.Group();
  group.name = 'terrain';
  const tiles = 8;
  const tileSize = (WORLD.extent * 2) / tiles;
  const segs = 32;
  const step = tileSize / segs;

  for (let tz = 0; tz < tiles; tz++) {
    for (let tx = 0; tx < tiles; tx++) {
      const x0 = -WORLD.extent + tx * tileSize;
      const z0 = -WORLD.extent + tz * tileSize;
      const n = segs + 1;
      const positions = new Float32Array(n * n * 3);
      const normals = new Float32Array(n * n * 3);
      const colors = new Float32Array(n * n * 3);
      const uvs = new Float32Array(n * n * 2);
      const indices: number[] = [];
      const col = new THREE.Color();
      for (let iz = 0; iz < n; iz++) {
        for (let ix = 0; ix < n; ix++) {
          const x = x0 + ix * step;
          const z = z0 + iz * step;
          const h = hf.getHeight(x, z);
          const [nx, ny, nz] = hf.getNormal(x, z);
          const idx = iz * n + ix;
          positions[idx * 3 + 0] = x;
          positions[idx * 3 + 1] = h;
          positions[idx * 3 + 2] = z;
          normals[idx * 3 + 0] = nx;
          normals[idx * 3 + 1] = ny;
          normals[idx * 3 + 2] = nz;
          terrainColor(x, z, h, ny, col);
          colors[idx * 3 + 0] = col.r;
          colors[idx * 3 + 1] = col.g;
          colors[idx * 3 + 2] = col.b;
          uvs[idx * 2 + 0] = x / 24;
          uvs[idx * 2 + 1] = z / 24;
        }
      }
      for (let iz = 0; iz < segs; iz++) {
        for (let ix = 0; ix < segs; ix++) {
          const a = iz * n + ix;
          const b = a + 1;
          const c = a + n;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.name = `terrain-${tx}-${tz}`;
      group.add(mesh);
    }
  }

  return { group, textures: { heightTex, maskTex, detailTex }, maskData: maskBuilt.data };
}

/** 读取草/花/花田条带/水深通道（0–1）。 */
export function sampleMask(
  data: Uint8Array,
  channel: 0 | 1 | 2 | 3,
  x: number,
  z: number,
): number {
  const fx = ((x + 640) / MASK_SIZE) * MASK_RES - 0.5;
  const fz = ((z + 640) / MASK_SIZE) * MASK_RES - 0.5;
  const ix = Math.max(0, Math.min(MASK_RES - 1, Math.round(fx)));
  const iz = Math.max(0, Math.min(MASK_RES - 1, Math.round(fz)));
  return data[(iz * MASK_RES + ix) * 4 + channel]! / 255;
}

/** 湖岸线/地表高度函数（供水的着色器 uniform 引用）。 */
export function worldToMaskUV(x: number, z: number): [number, number] {
  return [(x + 640) / MASK_SIZE, (z + 640) / MASK_SIZE];
}

export function terrainSampleAt(hf: Heightfield, x: number, z: number): { h: number; slope: number } {
  return { h: hf.getHeight(x, z), slope: hf.getSlope(x, z) };
}

export function _lerpExport(a: number, b: number, t: number): number {
  return lerp(a, b, t);
}

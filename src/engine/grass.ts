import * as THREE from 'three';
import { makeRng } from '../core/rng';
import type { Heightfield } from '../core/world/heightfield';
import type { Environment } from './sky';
import { GeoBatch, toonVertexMaterial } from './materials';
import { sampleMask } from './terrain';

/* --------------------------------- Grass --------------------------------- */

const GRASS_VERTEX = /* glsl */ `
uniform sampler2D uHeightTex;
uniform sampler2D uMaskTex;
uniform float uTime;
uniform vec2 uCamPos;
uniform float uTile;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform vec3 uColorLow;
uniform vec3 uColorHigh;
varying vec3 vColor;
varying float vFogDepth;

float hAt(vec2 xz) {
  vec2 g = (xz + 640.0) / 5.0;
  vec2 i = floor(g);
  vec2 f = g - i;
  vec2 t00 = (i + vec2(0.5)) / 257.0;
  vec2 dx = vec2(1.0 / 257.0, 0.0);
  vec2 dz = vec2(0.0, 1.0 / 257.0);
  float h00 = texture2D(uHeightTex, t00).r;
  float h10 = texture2D(uHeightTex, t00 + dx).r;
  float h01 = texture2D(uHeightTex, t00 + dz).r;
  float h11 = texture2D(uHeightTex, t00 + dx + dz).r;
  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
}

void main() {
  vec2 inst = instanceMatrix[3].xz;
  vec2 wrapped = mod(inst - uCamPos + 0.5 * uTile, uTile) - 0.5 * uTile + uCamPos;
  vec2 muv = (wrapped + 640.0) / 1280.0;
  float mask = texture2D(uMaskTex, muv).r;
  float rnd = fract(sin(dot(floor(inst), vec2(12.9898, 78.233))) * 43758.5453);
  float keep = step(rnd, clamp(mask * 1.12, 0.0, 1.0));

  float sy = max(0.05, length(instanceMatrix[1].xyz));
  vec3 off = mat3(instanceMatrix) * vec3(position.x, 0.0, position.z);

  float t = position.y;
  float phase = wrapped.x * 0.33 + wrapped.y * 0.27 + uTime * 1.7;
  float gust = 0.65 + 0.35 * sin(uTime * 0.45 + wrapped.x * 0.03 + wrapped.y * 0.02);
  float bend = (sin(phase) + 0.45 * sin(phase * 2.3 + 1.9)) * (0.09 + 0.2 * uWindStrength * gust) * t * t;
  vec3 sway = vec3(uWindDir.x, 0.0, uWindDir.y) * bend;
  vec2 flutter = vec2(cos(phase * 0.8), sin(phase * 0.7)) * 0.022 * t * t;
  vec2 baseXZ = wrapped + off.xz + sway.xz + flutter;
  float baseY = hAt(wrapped) - 0.07;
  float height = position.y * sy * (0.55 + 0.45 * clamp(mask * 1.35, 0.0, 1.0)) * keep;
  vec3 wp = vec3(baseXZ.x, baseY + height, baseXZ.y);

  #ifdef USE_INSTANCING_COLOR
    vec3 instCol = instanceColor;
  #else
    vec3 instCol = vec3(1.0);
  #endif

  vColor = mix(uColorLow, uColorHigh, smoothstep(0.0, 0.92, t)) * instCol;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vFogDepth = length(cameraPosition - wp);
  gl_Position = projectionMatrix * mv;
}
`;

const GRASS_FRAGMENT = /* glsl */ `
uniform vec3 uTint;
uniform vec3 uFogColor;
uniform float uFogDensity;
varying vec3 vColor;
varying float vFogDepth;
void main() {
  vec3 col = vColor * uTint;
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** 3 片叶的小草丛几何（本地高度 0..1）。 */
function makeTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let b = 0; b < 4; b++) {
    const ang = (b / 4) * Math.PI * 2 + 0.35 + b * 0.23;
    const ox = Math.cos(ang) * 0.1;
    const oz = Math.sin(ang) * 0.1;
    const hMul = 0.8 + (b % 3) * 0.1;
    const ca = Math.cos(ang + 0.9);
    const sa = Math.sin(ang + 0.9);
    const base = positions.length / 3;
    const rows: Array<[number, number, number, number]> = [
      // y, halfWidth, lean, side
      [0.0, 0.032, 0.0, 0],
      [0.52, 0.022, 0.06, 0],
      [1.0, 0.004, 0.24, 0],
    ];
    for (const [y, hw, lean, _side] of rows) {
      const rw = hw;
      for (const s of [-1, 1]) {
        const lx = rw * s * ca + lean * sa;
        const lz = rw * s * sa - lean * ca;
        positions.push(ox + lx, y * hMul, oz + lz);
      }
    }
    // 每行 2 个顶点，2 段四边形
    indices.push(base + 0, base + 1, base + 2, base + 1, base + 3, base + 2);
    indices.push(base + 2, base + 3, base + 4, base + 3, base + 5, base + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

export class GrassSystem {
  readonly mesh: THREE.InstancedMesh;
  private mat: THREE.ShaderMaterial;
  private tint = new THREE.Color();
  private tmpColor = new THREE.Color();
  readonly tile: number;

  constructor(
    count: number,
    tile: number,
    heightTex: THREE.Texture,
    maskTex: THREE.Texture,
  ) {
    this.tile = tile;
    const geo = makeTuftGeometry();
    this.mat = new THREE.ShaderMaterial({
      vertexShader: GRASS_VERTEX,
      fragmentShader: GRASS_FRAGMENT,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: {
        uHeightTex: { value: heightTex },
        uMaskTex: { value: maskTex },
        uTime: { value: 0 },
        uCamPos: { value: new THREE.Vector2() },
        uTile: { value: tile },
        uWindDir: { value: new THREE.Vector2(0.86, 0.5) },
        uWindStrength: { value: 0.9 },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uFogColor: { value: new THREE.Color('#c6e2e5') },
        uFogDensity: { value: 0.0012 },
        uColorLow: { value: new THREE.Color('#2a6436') },
        uColorHigh: { value: new THREE.Color('#86bb4e') },
      },
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, count);
    this.mesh.name = 'grass';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    const rng = makeRng(314159, 'grass');
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      dummy.position.set(rng.range(0, tile), 0, rng.range(0, tile));
      dummy.rotation.set(0, rng.range(0, Math.PI * 2), 0);
      const w = rng.range(0.78, 1.22);
      dummy.scale.set(w, rng.range(0.22, 0.48), w);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
      const warm = rng.next();
      col.setRGB(
        0.76 + warm * 0.26,
        0.86 + rng.range(0, 0.2),
        0.68 + rng.range(0, 0.2),
      );
      this.mesh.setColorAt(i, col);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(env: Environment, camPos: THREE.Vector3, time: number): void {
    const u = this.mat.uniforms;
    u.uTime!.value = time;
    (u.uCamPos!.value as THREE.Vector2).set(camPos.x, camPos.z);
    (u.uFogColor!.value as THREE.Color).copy(env.fogColor);
    u.uFogDensity!.value = env.fogDensity;
    // 草地受光近似：太阳 + 半球环境
    const dayK = Math.min(1.1, env.sunIntensity / 2.6);
    this.tint
      .copy(env.hemiSky)
      .multiplyScalar(0.45 * env.hemiIntensity)
      .add(this.tmpColor.copy(env.sunColor).multiplyScalar(0.52 * dayK));
    this.tint.r = Math.min(1.25, this.tint.r);
    this.tint.g = Math.min(1.25, this.tint.g);
    this.tint.b = Math.min(1.25, this.tint.b);
    (u.uTint!.value as THREE.Color).copy(this.tint);
    const w = 0.75 + 0.25 * Math.sin(time * 0.23) + env.weatherWind;
    (u.uWindStrength!.value as number) = w;
  }
}

/* --------------------------------- Flowers --------------------------------- */

function makeFlowerGeometry(): THREE.BufferGeometry {
  const batch = new GeoBatch();
  // 茎
  batch.cyl(0.012, 0.017, 0.34, '#4c8a3c', 0, 0.17, 0, 0, 0, 0, 5);
  // 叶
  batch.add(new THREE.SphereGeometry(0.05, 6, 4), '#589748', { pos: [0.055, 0.13, 0.01], scale: [1.5, 0.25, 0.7], rot: [0, 0, 0.5] });
  batch.add(new THREE.SphereGeometry(0.05, 6, 4), '#589748', { pos: [-0.05, 0.1, -0.02], scale: [1.4, 0.25, 0.65], rot: [0, 0.4, -0.55] });
  // 花瓣 6 片
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    batch.add(new THREE.SphereGeometry(0.062, 6, 4), '#fff7e8', {
      pos: [Math.cos(a) * 0.085, 0.36, Math.sin(a) * 0.085],
      scale: [1.45, 0.28, 0.82],
      rot: [0, -a, 0.18 * (i % 2 === 0 ? 1 : -1)],
    });
  }
  // 花心
  batch.add(new THREE.SphereGeometry(0.036, 6, 5), '#f4c542', { pos: [0, 0.375, 0], scale: [1, 0.8, 1] });
  const geo = batch.toGeometry();
  if (!geo) throw new Error('flower geometry failed');
  return geo;
}

const FLOWER_PALETTES = {
  white: ['#fff9ec', '#fff3d4', '#f7f2ff'],
  yellow: ['#f7cf4e', '#f5dc76', '#f0bd3c'],
  blue: ['#a9c9f2', '#b9d7f7', '#93b8ea'],
  warm: ['#ecb0c0', '#e2a0b5', '#d9a6e6'],
  purple: ['#c3a9e8', '#b79be0', '#d6b8ef'],
};

export class FlowerSystem {
  readonly mesh: THREE.InstancedMesh;
  private rng = makeRng(8888, 'flowers');
  private lastCam = new THREE.Vector2(9999, 9999);
  private refreshTimer = 0;
  private maskData: Uint8Array;
  private hf: Heightfield;
  private tile = 62;
  private dummy = new THREE.Object3D();
  private col = new THREE.Color();

  constructor(
    count: number,
    hf: Heightfield,
    maskData: Uint8Array,
    _maskTex: THREE.Texture,
  ) {
    this.hf = hf;
    this.maskData = maskData;
    this.mesh = new THREE.InstancedMesh(makeFlowerGeometry(), toonVertexMaterial, count);
    this.mesh.name = 'meadow-flowers';
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
  }

  /** 按镜头位置在周围重新撒花（带密度遮罩）。 */
  refresh(camPos: THREE.Vector3, env: Environment, force = false): void {
    const dx = camPos.x - this.lastCam.x;
    const dz = camPos.z - this.lastCam.y;
    if (!force && dx * dx + dz * dz < 30) return;
    this.lastCam.set(camPos.x, camPos.z);
    const maxCount = this.mesh.instanceMatrix.count;
    const half = this.tile / 2;
    this.rng = makeRng(
      `${Math.round(camPos.x / this.tile)}:${Math.round(camPos.z / this.tile)}`,
      'flower-patch',
      4242,
    );
    let placed = 0;
    let attempts = 0;
    while (placed < maxCount && attempts < maxCount * 14) {
      attempts++;
      const x = camPos.x + this.rng.range(-half, half);
      const z = camPos.z + this.rng.range(-half, half);
      const density = sampleMask(this.maskData, 1, x, z);
      if (density < 0.2 || this.rng.next() > density * 0.95) continue;
      const grass = sampleMask(this.maskData, 0, x, z);
      if (grass < 0.2) continue;
      const stripe = sampleMask(this.maskData, 2, x, z);
      const h = this.hf.getHeight(x, z);
      if (h < 0.5) continue;
      let palette: string[];
      const pick = this.rng.next();
      if (stripe > 0.35) {
        palette = pick < 0.42 ? FLOWER_PALETTES.warm : pick < 0.72 ? FLOWER_PALETTES.purple : FLOWER_PALETTES.yellow;
      } else if (pick < 0.56) {
        palette = FLOWER_PALETTES.white;
      } else if (pick < 0.84) {
        palette = FLOWER_PALETTES.yellow;
      } else {
        palette = FLOWER_PALETTES.blue;
      }
      const color = palette[this.rng.int(0, palette.length - 1)]!;
      const s = this.rng.range(0.85, 1.55) * (density > 0.6 ? 1.08 : 1);
      this.dummy.position.set(x, h - 0.01, z);
      this.dummy.rotation.set(this.rng.range(-0.18, 0.18), this.rng.range(0, Math.PI * 2), this.rng.range(-0.18, 0.18));
      this.dummy.scale.set(s, s * this.rng.range(0.9, 1.2), s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(placed, this.dummy.matrix);
      this.col.set(color);
      // 轻微明暗变化
      this.col.offsetHSL(this.rng.range(-0.02, 0.02), 0, this.rng.range(-0.04, 0.04));
      this.mesh.setColorAt(placed, this.col);
      placed++;
    }
    this.mesh.count = placed;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    void env;
  }

  update(dt: number, camPos: THREE.Vector3, env: Environment): void {
    this.refreshTimer += dt;
    if (this.refreshTimer > 0.7) {
      this.refreshTimer = 0;
      this.refresh(camPos, env);
    }
  }
}

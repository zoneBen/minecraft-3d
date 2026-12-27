import * as THREE from 'three';
import { normalizeMinutes } from '../core/dayCycle';
import { makeRng } from '../core/rng';
import type { ResolvedQuality } from '../app/config';
import { makeCloudTexture, makeGlowTexture } from './materials';

/* --------------------------- Environment keyframes --------------------------- */

interface EnvKey {
  t: number;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  exposure: number;
  star: number;
  lamp: number;
  night: number;
  cloudTint: string;
  mountain: string;
  waterDeep: string;
  waterShallow: string;
}

const KEYS: EnvKey[] = [
  {
    t: 0,
    skyTop: '#0e1938',
    skyHorizon: '#24375f',
    fogColor: '#1a2a47',
    fogDensity: 0.00205,
    sunColor: '#9db4ff',
    sunIntensity: 0.62,
    hemiSky: '#3a4f82',
    hemiGround: '#1c2534',
    hemiIntensity: 0.62,
    exposure: 1.08,
    star: 1,
    lamp: 1,
    night: 1,
    cloudTint: '#6478a6',
    mountain: '#263c60',
    waterDeep: '#102b47',
    waterShallow: '#2a5878',
  },
  {
    t: 305,
    skyTop: '#203665',
    skyHorizon: '#9d7e86',
    fogColor: '#5f647e',
    fogDensity: 0.0021,
    sunColor: '#ffb58d',
    sunIntensity: 0.4,
    hemiSky: '#58678f',
    hemiGround: '#3a3c42',
    hemiIntensity: 0.64,
    exposure: 1.05,
    star: 0.45,
    lamp: 0.95,
    night: 0.78,
    cloudTint: '#b79aa8',
    mountain: '#4c5a80',
    waterDeep: '#1a3452',
    waterShallow: '#4a6280',
  },
  {
    t: 390,
    skyTop: '#4c7fc0',
    skyHorizon: '#ffca98',
    fogColor: '#e1c1a6',
    fogDensity: 0.0017,
    sunColor: '#ffc07a',
    sunIntensity: 1.55,
    hemiSky: '#a2b8db',
    hemiGround: '#7c715a',
    hemiIntensity: 0.82,
    exposure: 1.04,
    star: 0.08,
    lamp: 0.35,
    night: 0.25,
    cloudTint: '#ffe0c4',
    mountain: '#778db0',
    waterDeep: '#2a5474',
    waterShallow: '#7a98a8',
  },
  {
    t: 480,
    skyTop: '#2f80d8',
    skyHorizon: '#a8d8f0',
    fogColor: '#c9e0dd',
    fogDensity: 0.00135,
    sunColor: '#ffefc2',
    sunIntensity: 2.45,
    hemiSky: '#bed9f2',
    hemiGround: '#7e8860',
    hemiIntensity: 0.96,
    exposure: 1.0,
    star: 0,
    lamp: 0,
    night: 0,
    cloudTint: '#fff8eb',
    mountain: '#83a4c2',
    waterDeep: '#1c6488',
    waterShallow: '#5fbac6',
  },
  {
    t: 720,
    skyTop: '#287ad6',
    skyHorizon: '#b4ddf2',
    fogColor: '#c6e2e5',
    fogDensity: 0.00116,
    sunColor: '#fff4d6',
    sunIntensity: 2.85,
    hemiSky: '#c6e0f5',
    hemiGround: '#879469',
    hemiIntensity: 1.0,
    exposure: 0.98,
    star: 0,
    lamp: 0,
    night: 0,
    cloudTint: '#fffaf0',
    mountain: '#8bacc8',
    waterDeep: '#17608a',
    waterShallow: '#58b8c6',
  },
  {
    t: 1020,
    skyTop: '#3585d4',
    skyHorizon: '#d9e4d2',
    fogColor: '#dcdcc8',
    fogDensity: 0.0013,
    sunColor: '#ffe3a6',
    sunIntensity: 2.3,
    hemiSky: '#b7cdea',
    hemiGround: '#86845e',
    hemiIntensity: 0.9,
    exposure: 1.0,
    star: 0,
    lamp: 0.05,
    night: 0,
    cloudTint: '#fff1d8',
    mountain: '#86a1bd',
    waterDeep: '#1b6488',
    waterShallow: '#63b5bd',
  },
  {
    t: 1095,
    skyTop: '#5878b4',
    skyHorizon: '#ffbe78',
    fogColor: '#e9bb92',
    fogDensity: 0.0015,
    sunColor: '#ffad5e',
    sunIntensity: 1.9,
    hemiSky: '#a3a5d0',
    hemiGround: '#87705a',
    hemiIntensity: 0.84,
    exposure: 1.03,
    star: 0.04,
    lamp: 0.25,
    night: 0.08,
    cloudTint: '#ffd0a2',
    mountain: '#877fa6',
    waterDeep: '#2d587a',
    waterShallow: '#c09a8c',
  },
  {
    t: 1155,
    skyTop: '#3b4a85',
    skyHorizon: '#ef8d67',
    fogColor: '#b47d80',
    fogDensity: 0.00168,
    sunColor: '#ff8650',
    sunIntensity: 0.92,
    hemiSky: '#7f82b4',
    hemiGround: '#584a52',
    hemiIntensity: 0.72,
    exposure: 1.05,
    star: 0.26,
    lamp: 0.82,
    night: 0.52,
    cloudTint: '#e7a08d',
    mountain: '#5e5d88',
    waterDeep: '#243f66',
    waterShallow: '#9a7888',
  },
  {
    t: 1215,
    skyTop: '#1c2b5b',
    skyHorizon: '#574c7c',
    fogColor: '#394165',
    fogDensity: 0.00195,
    sunColor: '#a49cff',
    sunIntensity: 0.5,
    hemiSky: '#4a5785',
    hemiGround: '#2a2e3c',
    hemiIntensity: 0.64,
    exposure: 1.06,
    star: 0.86,
    lamp: 1,
    night: 0.92,
    cloudTint: '#7478a2',
    mountain: '#384770',
    waterDeep: '#143050',
    waterShallow: '#3c5b82',
  },
  {
    t: 1320,
    skyTop: '#0e1938',
    skyHorizon: '#24375f',
    fogColor: '#1a2a47',
    fogDensity: 0.00205,
    sunColor: '#9db4ff',
    sunIntensity: 0.62,
    hemiSky: '#3a4f82',
    hemiGround: '#1c2534',
    hemiIntensity: 0.62,
    exposure: 1.08,
    star: 1,
    lamp: 1,
    night: 1,
    cloudTint: '#6478a6',
    mountain: '#263c60',
    waterDeep: '#102b47',
    waterShallow: '#2a5878',
  },
  {
    t: 1440,
    skyTop: '#0e1938',
    skyHorizon: '#24375f',
    fogColor: '#1a2a47',
    fogDensity: 0.00205,
    sunColor: '#9db4ff',
    sunIntensity: 0.62,
    hemiSky: '#3a4f82',
    hemiGround: '#1c2534',
    hemiIntensity: 0.62,
    exposure: 1.08,
    star: 1,
    lamp: 1,
    night: 1,
    cloudTint: '#6478a6',
    mountain: '#263c60',
    waterDeep: '#102b47',
    waterShallow: '#2a5878',
  },
];

export interface Environment {
  minutes: number;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  exposure: number;
  star: number;
  lamp: number;
  night: number;
  cloudTint: THREE.Color;
  mountain: THREE.Color;
  waterDeep: THREE.Color;
  waterShallow: THREE.Color;
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  lightDir: THREE.Vector3;
  sunVisible: number;
  moonVisible: number;
  rain: number;
  overcast: number;
  weatherWind: number;
  flash: number;
}

const SUN_START = 5 * 60 + 15;
const SUN_END = 19 * 60 + 45;

export function computeSunDir(minutes: number, out = new THREE.Vector3()): THREE.Vector3 {
  const m = normalizeMinutes(minutes);
  const t = (m - SUN_START) / (SUN_END - SUN_START); // 0 at sunrise, 1 at sunset
  const tc = Math.max(0, Math.min(1, t));
  const az = tc * Math.PI; // east -> south -> west
  let elev = Math.sin(tc * Math.PI) * THREE.MathUtils.degToRad(58);
  if (t < 0) elev = -Math.PI * 0.28 * Math.min(1, -t * 3);
  else if (t > 1) elev = -Math.PI * 0.28 * Math.min(1, (t - 1) * 3);
  const ce = Math.cos(elev);
  // x east, z south
  out.set(Math.cos(az) * ce, Math.sin(elev), Math.sin(az) * ce);
  return out.normalize();
}

const MOON_DIR = new THREE.Vector3(0.42, 0.52, 0.74).normalize();

const keyColors: Array<Record<string, THREE.Color>> = KEYS.map((k) => ({
  skyTop: new THREE.Color(k.skyTop),
  skyHorizon: new THREE.Color(k.skyHorizon),
  fogColor: new THREE.Color(k.fogColor),
  sunColor: new THREE.Color(k.sunColor),
  hemiSky: new THREE.Color(k.hemiSky),
  hemiGround: new THREE.Color(k.hemiGround),
  cloudTint: new THREE.Color(k.cloudTint),
  mountain: new THREE.Color(k.mountain),
  waterDeep: new THREE.Color(k.waterDeep),
  waterShallow: new THREE.Color(k.waterShallow),
}));

const COLOR_FIELDS = [
  'skyTop',
  'skyHorizon',
  'fogColor',
  'sunColor',
  'hemiSky',
  'hemiGround',
  'cloudTint',
  'mountain',
  'waterDeep',
  'waterShallow',
] as const;
const NUM_FIELDS = [
  'fogDensity',
  'sunIntensity',
  'hemiIntensity',
  'exposure',
  'star',
  'lamp',
  'night',
] as const;

export function sampleEnvironment(minutes: number): Environment {
  const m = normalizeMinutes(minutes);
  let i = 0;
  while (i < KEYS.length - 2 && m >= KEYS[i + 1]!.t) i++;
  const a = KEYS[i]!;
  const b = KEYS[i + 1]!;
  const span = Math.max(1e-6, b.t - a.t);
  const f = Math.max(0, Math.min(1, (m - a.t) / span));
  const env = {} as Environment;
  env.minutes = m;
  for (const field of COLOR_FIELDS) {
    const c = new THREE.Color();
    c.copy(keyColors[i]![field]!).lerp(keyColors[i + 1]![field]!, f);
    (env as unknown as Record<string, THREE.Color>)[field] = c;
  }
  for (const field of NUM_FIELDS) {
    (env as unknown as Record<string, number>)[field] = a[field] + (b[field] - a[field]) * f;
  }
  env.sunDir = computeSunDir(m);
  env.moonDir = MOON_DIR.clone();
  env.sunVisible = THREE.MathUtils.smoothstep(env.sunDir.y, -0.08, 0.03);
  env.moonVisible = THREE.MathUtils.smoothstep(-env.sunDir.y, -0.03, 0.12);
  // 太阳落山后改用月光方向
  const sunWeight = THREE.MathUtils.smoothstep(env.sunDir.y, -0.04, 0.08);
  env.lightDir = env.moonDir.clone().lerp(env.sunDir, sunWeight).normalize();
  // 天气权重（由 WeatherSystem 每帧覆盖）
  env.rain = 0;
  env.overcast = 0;
  env.weatherWind = 0;
  env.flash = 0;
  return env;
}

/* --------------------------------- Sky dome --------------------------------- */

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uStar;
uniform float uTime;
uniform float uSunVis;
uniform float uMoonVis;
uniform float uFlash;
varying vec3 vDir;

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec3 d = normalize(vDir);
  float t = pow(clamp(d.y, 0.0, 1.0), 0.34);
  vec3 col = mix(uHorizon, uTop, t);

  vec3 sunDir = normalize(uSunDir);
  float sd = max(dot(d, sunDir), 0.0);
  float horizonFade = pow(1.0 - clamp(d.y, 0.0, 1.0), 4.0);
  vec2 dh = normalize(vec2(d.x, d.z) + vec2(1e-5));
  vec2 sh = normalize(vec2(sunDir.x, sunDir.z) + vec2(1e-5));
  float towardSun = pow(max(dot(dh, sh), 0.0), 2.0);
  col += uSunColor * horizonFade * (0.10 + 0.24 * towardSun) * (0.35 + 0.65 * uSunVis);

  float disc = smoothstep(0.99955, 0.99984, sd);
  col += uSunColor * (pow(sd, 110.0) * 0.55 + pow(sd, 12.0) * 0.10) * uSunVis;
  col += vec3(1.0, 0.94, 0.80) * disc * 3.4 * uSunVis;

  vec3 moonDir = normalize(uMoonDir);
  float md = max(dot(d, moonDir), 0.0);
  float moonDisc = smoothstep(0.99925, 0.99972, md);
  col += vec3(0.78, 0.86, 1.0) * (pow(md, 220.0) * 0.45 + moonDisc * 1.7) * uMoonVis;

  vec3 cell = floor(d * 185.0);
  vec3 f = fract(d * 185.0);
  float rnd = hash13(cell + 3.1);
  vec3 center = vec3(hash13(cell), hash13(cell + 17.0), hash13(cell + 41.0));
  float star = smoothstep(0.075, 0.0, length(f - center)) * step(0.975, rnd);
  float twinkle = 0.65 + 0.35 * sin(uTime * 2.1 + rnd * 90.0);
  col += vec3(0.9, 0.94, 1.0) * star * twinkle * uStar * smoothstep(0.02, 0.22, d.y) * 1.7;
  // 雨夜闪电：整片天空泛白蓝
  col += vec3(0.62, 0.7, 0.88) * uFlash * (0.22 + 0.34 * (1.0 - clamp(d.y, 0.0, 1.0)));

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

interface CloudSprite {
  sprite: THREE.Sprite;
  baseX: number;
  speed: number;
}

export class SkySystem {
  private dome: THREE.Mesh;
  private domeMat: THREE.ShaderMaterial;
  private sunLight: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private cloudGroup: THREE.Group;
  private cloudSprites: CloudSprite[] = [];
  private cloudMats: THREE.SpriteMaterial[] = [];
  private stormSprites: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; baseX: number; speed: number }> = [];
  private mountainLayers: Array<{ mesh: THREE.InstancedMesh; mat: THREE.MeshBasicMaterial; far: boolean }> = [];
  private fog: THREE.FogExp2;
  private scene: THREE.Scene;
  private sunGlow: THREE.Sprite;
  private glowTex: THREE.CanvasTexture;

  constructor(scene: THREE.Scene, quality: ResolvedQuality) {
    this.scene = scene;
    this.fog = new THREE.FogExp2(0xc9e0dd, 0.0013);
    scene.fog = this.fog;

    this.glowTex = makeGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');

    // Sky dome
    this.domeMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color('#4796db') },
        uHorizon: { value: new THREE.Color('#f4e6c0') },
        uSunColor: { value: new THREE.Color('#fff0c8') },
        uSunDir: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
        uMoonDir: { value: MOON_DIR.clone() },
        uStar: { value: 0 },
        uTime: { value: 0 },
        uSunVis: { value: 1 },
        uMoonVis: { value: 0 },
        uFlash: { value: 0 },
      },
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(2100, 32, 18), this.domeMat);
    this.dome.renderOrder = -20;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    // Lights
    this.hemi = new THREE.HemisphereLight(0xc6e0f5, 0x879469, 1.0);
    scene.add(this.hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 2.8);
    this.sunLight.castShadow = true;
    const mapSize = quality === 'low' ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(mapSize, mapSize);
    const sc = this.sunLight.shadow.camera;
    sc.left = -78;
    sc.right = 78;
    sc.top = 78;
    sc.bottom = -78;
    sc.near = 20;
    sc.far = 320;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.05;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // Sun glow sprite (lens-ish bloom helper)
    this.sunGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffe8b0,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        depthTest: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.sunGlow.scale.setScalar(520);
    this.sunGlow.renderOrder = -15;
    scene.add(this.sunGlow);

    // Clouds
    this.cloudGroup = new THREE.Group();
    this.cloudGroup.name = 'clouds';
    scene.add(this.cloudGroup);
    const cloudCount = quality === 'high' ? 22 : quality === 'medium' ? 16 : 11;
    const rng = makeRng(20261226, 'clouds');
    const textures = [0, 1, 2, 3].map((i) => makeCloudTexture(100 + i * 17));
    for (let i = 0; i < 4; i++) {
      this.cloudMats.push(
        new THREE.SpriteMaterial({
          map: textures[i]!,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          fog: false,
          alphaTest: 0.01,
        }),
      );
    }
    for (let i = 0; i < cloudCount; i++) {
      const mat = this.cloudMats[i % this.cloudMats.length]!;
      const sprite = new THREE.Sprite(mat);
      const angle = rng.range(0, Math.PI * 2);
      const radius = rng.range(280, 880);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius + 80;
      const y = rng.range(120, 250);
      const w = rng.range(170, 360);
      sprite.position.set(x, y, z);
      sprite.scale.set(w, w * rng.range(0.36, 0.5), 1);
      sprite.renderOrder = -8;
      this.cloudGroup.add(sprite);
      this.cloudSprites.push({ sprite, baseX: x, speed: rng.range(1.6, 3.8) });
    }

    // 阴雨/雨天的低垂灰云层（随 overcast 淡入，盖住晴空）
    const stormRng = makeRng(4040, 'storm-clouds');
    const stormCount = quality === 'low' ? 6 : 11;
    for (let i = 0; i < stormCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures[i % textures.length]!,
        color: 0x7c8a9a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      const angle = stormRng.range(0, Math.PI * 2);
      const radius = stormRng.range(180, 760);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius + 90;
      const w = stormRng.range(430, 780);
      sprite.position.set(x, stormRng.range(150, 280), z);
      sprite.scale.set(w, w * stormRng.range(0.3, 0.42), 1);
      sprite.renderOrder = -7;
      sprite.visible = false;
      this.scene.add(sprite);
      this.stormSprites.push({ sprite, mat, baseX: x, speed: stormRng.range(2.2, 4.6) });
    }

    // Distant mountain silhouettes (two layers)
    this.buildMountains();
  }

  private buildMountains(): void {
    const layers: Array<{ count: number; radius: number; height: number; spread: number; far: boolean }> = [
      { count: 34, radius: 1620, height: 360, spread: 480, far: true },
      { count: 26, radius: 1240, height: 230, spread: 330, far: false },
    ];
    const geo = new THREE.ConeGeometry(1, 1, 6, 1, false);
    geo.translate(0, 0.5, 0);
    const rng = makeRng(777, 'mountains');
    for (const layer of layers) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x88a6c4, fog: false });
      const mesh = new THREE.InstancedMesh(geo, mat, layer.count);
      const dummy = new THREE.Object3D();
      const c = new THREE.Color();
      for (let i = 0; i < layer.count; i++) {
        const angle = (i / layer.count) * Math.PI * 2 + rng.range(-0.12, 0.12);
        const radius = layer.radius + rng.range(-120, 160);
        const h = layer.height * rng.range(0.55, 1.22);
        const w = layer.spread * rng.range(0.75, 1.45);
        dummy.position.set(Math.cos(angle) * radius, -96, Math.sin(angle) * radius);
        dummy.rotation.set(0, rng.range(0, Math.PI), 0);
        dummy.scale.set(w, h, w);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        const shade = rng.range(0.86, 1.06);
        c.setRGB(shade, shade, shade);
        mesh.setColorAt(i, c);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      mesh.renderOrder = -16;
      this.scene.add(mesh);
      this.mountainLayers.push({ mesh, mat, far: layer.far });
    }
  }

  /** 每帧调用：更新天空、灯光、雾、云与远山。 */
  update(env: Environment, camera: THREE.Camera, focus: THREE.Vector3, dt: number, elapsed: number): void {
    this.dome.position.copy(camera.position);
    const u = this.domeMat.uniforms;
    (u.uTop!.value as THREE.Color).copy(env.skyTop);
    (u.uHorizon!.value as THREE.Color).copy(env.skyHorizon);
    (u.uSunColor!.value as THREE.Color).copy(env.sunColor);
    (u.uSunDir!.value as THREE.Vector3).copy(env.sunDir);
    (u.uMoonDir!.value as THREE.Vector3).copy(env.moonDir);
    u.uStar!.value = env.star;
    u.uTime!.value = elapsed;
    u.uSunVis!.value = env.sunVisible;
    u.uMoonVis!.value = env.moonVisible;
    u.uFlash!.value = env.flash;

    // Sun glow sprite
    const sunPos = camera.position.clone().addScaledVector(env.sunDir, 1500);
    this.sunGlow.position.copy(sunPos);
    const glowMat = this.sunGlow.material as THREE.SpriteMaterial;
    glowMat.opacity = 0.5 * env.sunVisible;
    glowMat.color.copy(env.sunColor).lerp(new THREE.Color('#fff6dd'), 0.5);
    this.sunGlow.visible = env.sunVisible > 0.02;

    // Fog
    this.fog.color.copy(env.fogColor);
    this.fog.density = env.fogDensity;

    // Lights + shadow follow
    this.hemi.color.copy(env.hemiSky);
    this.hemi.groundColor.copy(env.hemiGround);
    this.hemi.intensity = env.hemiIntensity + env.flash * 1.0;
    this.sunLight.color.copy(env.sunColor);
    this.sunLight.intensity = env.sunIntensity + env.flash * 1.8;
    const snap = 2;
    const fx = Math.round(focus.x / snap) * snap;
    const fz = Math.round(focus.z / snap) * snap;
    const fy = Math.round(focus.y / snap) * snap;
    this.sunLight.target.position.set(fx, fy, fz);
    this.sunLight.position.set(fx + env.lightDir.x * 150, fy + env.lightDir.y * 150, fz + env.lightDir.z * 150);
    this.sunLight.target.updateMatrixWorld();

    // Clouds drift slowly, wrap around
    for (const c of this.cloudSprites) {
      c.sprite.position.x += c.speed * dt;
      if (c.sprite.position.x > 1000) c.sprite.position.x = -1000;
    }
    for (const mat of this.cloudMats) {
      mat.color.copy(env.cloudTint);
      mat.opacity = 0.84 + env.sunVisible * 0.1 - env.overcast * 0.12;
    }
    // 阴雨灰云层
    const stormVisible = env.overcast > 0.02;
    const nightMul = 1 - env.night * 0.45;
    for (const c of this.stormSprites) {
      c.sprite.visible = stormVisible;
      if (!stormVisible) continue;
      c.sprite.position.x += c.speed * dt;
      if (c.sprite.position.x > 1020) c.sprite.position.x = -1020;
      c.mat.opacity = Math.min(0.82, env.overcast * (0.64 + env.rain * 0.2));
      c.mat.color.copy(env.cloudTint).multiplyScalar(0.86 * nightMul);
    }

    // Mountains
    const tmp = new THREE.Color();
    for (const layer of this.mountainLayers) {
      if (layer.far) {
        tmp.copy(env.mountain).lerp(env.skyHorizon, 0.74);
      } else {
        tmp.copy(env.mountain).lerp(env.skyHorizon, 0.5);
      }
      layer.mat.color.copy(tmp);
    }
  }
}

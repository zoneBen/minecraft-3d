import * as THREE from 'three';
import { makeRng } from '../core/rng';
import { THERMALS } from '../core/world/blueprint';
import type { Heightfield } from '../core/world/heightfield';
import type { Environment } from './sky';
import { GeoBatch, toon, toonVertexMaterial } from './materials';

/* ----------------------------- Floating petals ----------------------------- */

export class PetalField {
  readonly points: THREE.Points;
  private mat: THREE.PointsMaterial;
  private pos: Float32Array;
  private seeds: Float32Array;
  private count: number;
  private hf: Heightfield;
  private half = 30;

  constructor(hf: Heightfield, count: number, petalTex: THREE.Texture) {
    this.hf = hf;
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.seeds = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const rng = makeRng(707, 'petals');
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      this.seeds[i * 3 + 0] = rng.range(0, Math.PI * 2);
      this.seeds[i * 3 + 1] = rng.range(0.25, 0.9);
      this.seeds[i * 3 + 2] = rng.range(0.5, 1);
      const pick = rng.next();
      c.set(pick < 0.55 ? '#fff6e2' : pick < 0.82 ? '#f8e08e' : '#f4c7b8');
      colors[i * 3 + 0] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.mat = new THREE.PointsMaterial({
      map: petalTex,
      size: 0.2,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      vertexColors: true,
      depthWrite: false,
      alphaTest: 0.02,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.name = 'wind-petals';
  }

  update(env: Environment, cameraPos: THREE.Vector3, time: number): void {
    const p = this.pos;
    const s = this.seeds;
    const size = 60;
    const wrap = (v: number) => ((v % size) + size) % size - size / 2;
    for (let i = 0; i < this.count; i++) {
      const ph = s[i * 3 + 0]!;
      const sp = s[i * 3 + 1]!;
      const sz = s[i * 3 + 2]!;
      // 随风稳定漂移：位置只由镜头与时间决定，不会漂走也不会抖动
      const x = cameraPos.x + wrap(Math.sin(ph * 7.3) * this.half + time * (1.0 + sp) * 1.1);
      const z = cameraPos.z + wrap(Math.cos(ph * 5.1) * this.half + time * (0.4 + sp * 0.5));
      const ground = this.hf.getHeight(x, z);
      const y = ground + 0.9 + sz * 4.2 + Math.sin(time * 0.9 + ph * 4.0) * 0.7;
      p[i * 3 + 0] = x;
      p[i * 3 + 1] = y;
      p[i * 3 + 2] = z;
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.mat.opacity = (1 - env.night * 0.55) * 0.85;
  }
}

/* ------------------------------- Fireflies ------------------------------- */

export class FireflyField {
  readonly points: THREE.Points;
  private mat: THREE.PointsMaterial;
  private pos: Float32Array;
  private seeds: Float32Array;
  private count: number;
  private hf: Heightfield;
  private lastCenter = new THREE.Vector2(1e9, 1e9);

  constructor(hf: Heightfield, count: number, glowTex: THREE.Texture) {
    this.hf = hf;
    this.count = count;
    this.pos = new Float32Array(count * 3);
    this.seeds = new Float32Array(count * 3);
    const rng = makeRng(404, 'fireflies');
    for (let i = 0; i < count; i++) {
      this.seeds[i * 3 + 0] = rng.range(0, Math.PI * 2);
      this.seeds[i * 3 + 1] = rng.range(0, Math.PI * 2);
      this.seeds[i * 3 + 2] = rng.range(0.6, 1.6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({
      map: glowTex,
      color: 0xf5e88c,
      size: 0.42,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      alphaTest: 0.01,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.name = 'fireflies';
    this.points.visible = false;
  }

  private scatter(cameraPos: THREE.Vector3): void {
    const rng = makeRng(`${Math.round(cameraPos.x / 20)}:${Math.round(cameraPos.z / 20)}`, 'ff');
    for (let i = 0; i < this.count; i++) {
      for (let tries = 0; tries < 6; tries++) {
        const a = rng.range(0, Math.PI * 2);
        const r = Math.sqrt(rng.next()) * 26;
        const x = cameraPos.x + Math.cos(a) * r;
        const z = cameraPos.z + Math.sin(a) * r;
        const h = this.hf.getHeight(x, z);
        if (h < 0.6) continue;
        this.pos[i * 3 + 0] = x;
        this.pos[i * 3 + 1] = h + rng.range(0.5, 2.6);
        this.pos[i * 3 + 2] = z;
        break;
      }
    }
  }

  update(env: Environment, cameraPos: THREE.Vector3, time: number): void {
    const visible = env.night > 0.2;
    this.points.visible = visible;
    if (!visible) return;
    const dx = cameraPos.x - this.lastCenter.x;
    const dz = cameraPos.z - this.lastCenter.y;
    if (dx * dx + dz * dz > 14 * 14) {
      this.lastCenter.set(cameraPos.x, cameraPos.z);
      this.scatter(cameraPos);
    }
    const p = this.pos;
    const s = this.seeds;
    for (let i = 0; i < this.count; i++) {
      const ph = s[i * 3 + 0]!;
      const ph2 = s[i * 3 + 1]!;
      const sp = s[i * 3 + 2]!;
      p[i * 3 + 0] += Math.sin(time * 0.6 * sp + ph) * 0.012;
      p[i * 3 + 1] += Math.cos(time * 0.9 * sp + ph2) * 0.008;
      p[i * 3 + 2] += Math.cos(time * 0.5 * sp + ph) * 0.012;
    }
    (this.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.mat.opacity = Math.min(0.95, (env.night - 0.2) * 1.5) * (0.75 + 0.25 * Math.sin(time * 1.3));
  }
}

/* -------------------------- Thermals + circling birds -------------------------- */

interface Bird {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  cx: number;
  cz: number;
  radius: number;
  speed: number;
  phase: number;
  height: number;
}

export class ThermalVisuals {
  readonly group = new THREE.Group();
  private streams: Array<{ points: THREE.Points; base: Float32Array; thermal: (typeof THERMALS)[number]; ground: number }> = [];
  private birds: Bird[] = [];

  constructor(hf: Heightfield, petalTex: THREE.Texture) {
    this.group.name = 'thermals';
    const rng = makeRng(5150, 'thermal-vfx');
    const wingGeo = new THREE.BufferGeometry();
    // 简易 V 形翅膀（两根三角面）
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.05, 0.02, -0.45, 0.05, 0.02, 0.35, 0, 0, 0, -0.05, 0.02, -0.45, -0.05, 0.02, 0.35], 3));
    wingGeo.computeVertexNormals();
    const birdMat = toon('#35485c', { side: THREE.DoubleSide });

    for (const thermal of THERMALS) {
      const ground = hf.getHeight(thermal.x, thermal.z);
      const n = 20;
      const positions = new Float32Array(n * 3);
      const base = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        base[i * 3 + 0] = rng.range(0, 1); // 相位
        base[i * 3 + 1] = rng.range(0.55, 1.0); // 上升速度系数
        base[i * 3 + 2] = rng.range(0, Math.PI * 2); // 角
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        map: petalTex,
        color: 0xfff2cf,
        size: 0.75,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      this.group.add(points);
      this.streams.push({ points, base, thermal, ground });

      // 鸟群
      for (let b = 0; b < 3; b++) {
        const g = new THREE.Group();
        const wingL = new THREE.Mesh(wingGeo, birdMat);
        const wingR = new THREE.Mesh(wingGeo, birdMat);
        wingR.scale.x = -1;
        wingL.castShadow = false;
        wingR.castShadow = false;
        g.add(wingL, wingR);
        const s = rng.range(1.3, 2.2);
        g.scale.setScalar(s);
        this.group.add(g);
        this.birds.push({
          group: g,
          wingL,
          wingR,
          cx: thermal.x,
          cz: thermal.z,
          radius: rng.range(9, 19),
          speed: rng.range(0.22, 0.4) * (rng.chance(0.5) ? 1 : -1),
          phase: rng.range(0, Math.PI * 2),
          height: ground + Math.min(thermal.top - ground - 12, rng.range(48, 82)),
        });
      }
    }
  }

  update(time: number): void {
    for (const stream of this.streams) {
      const { thermal, ground, base } = stream;
      const attr = stream.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const span = Math.max(18, Math.min(thermal.top, ground + 95) - ground);
      for (let i = 0; i < base.length / 3; i++) {
        const t = (time * 0.055 * base[i * 3 + 1]! + base[i * 3 + 0]!) % 1;
        const ang = base[i * 3 + 2]! + time * 0.55 + t * 9.5;
        const rad = thermal.radius * (0.25 + 0.55 * t) * (0.7 + 0.3 * Math.sin(t * 12 + base[i * 3 + 2]!));
        arr[i * 3 + 0] = thermal.x + Math.cos(ang) * rad;
        arr[i * 3 + 1] = ground + 1.5 + t * span;
        arr[i * 3 + 2] = thermal.z + Math.sin(ang) * rad;
      }
      attr.needsUpdate = true;
    }
    for (const b of this.birds) {
      const a = b.phase + time * b.speed;
      b.group.position.set(
        b.cx + Math.cos(a) * b.radius,
        b.height + Math.sin(time * 0.5 + b.phase) * 1.4,
        b.cz + Math.sin(a) * b.radius,
      );
      b.group.rotation.y = -a + (b.speed > 0 ? Math.PI / 2 : -Math.PI / 2);
      const flap = Math.sin(time * 7.5 + b.phase * 3) * 0.5;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }
  }
}

/* ---------------------------- Burst sprite pool ---------------------------- */

interface BurstSprite {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  active: boolean;
}

export class BurstPool {
  readonly group = new THREE.Group();
  private pool: BurstSprite[] = [];
  private mat: THREE.SpriteMaterial;

  constructor(glowTex: THREE.Texture, count = 18) {
    this.group.name = 'burst-pool';
    this.mat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xfff3d6,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < count; i++) {
      const sprite = new THREE.Sprite(this.mat.clone());
      sprite.visible = false;
      sprite.renderOrder = 5;
      this.group.add(sprite);
      this.pool.push({ sprite, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, startScale: 1, active: false });
    }
  }

  spawn(pos: THREE.Vector3, opts: { count?: number; color?: string; speed?: number; scale?: number; life?: number; up?: number } = {}): void {
    const count = opts.count ?? 6;
    const speed = opts.speed ?? 1.8;
    const scale = opts.scale ?? 0.8;
    const life = opts.life ?? 0.55;
    let used = 0;
    for (const p of this.pool) {
      if (used >= count) break;
      if (p.active) continue;
      p.active = true;
      p.life = life * (0.7 + Math.random() * 0.5);
      p.maxLife = p.life;
      p.startScale = scale * (0.7 + Math.random() * 0.6);
      const a = Math.random() * Math.PI * 2;
      const up = opts.up ?? 0.7;
      p.vx = Math.cos(a) * speed * (0.4 + Math.random() * 0.7);
      p.vz = Math.sin(a) * speed * (0.4 + Math.random() * 0.7);
      p.vy = (opts.up !== undefined ? up : 0.7 + Math.random() * 1.2) * (0.6 + Math.random() * 0.6);
      p.sprite.position.copy(pos);
      p.sprite.position.x += (Math.random() - 0.5) * 0.3;
      p.sprite.position.z += (Math.random() - 0.5) * 0.3;
      p.sprite.scale.setScalar(p.startScale * 0.45);
      p.sprite.material.color.set(opts.color ?? '#fff3d6');
      p.sprite.material.opacity = 0.55;
      p.sprite.visible = true;
      used++;
    }
  }

  update(dt: number): void {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      const k = 1 - p.life / p.maxLife;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      p.vy -= 1.2 * dt;
      p.vx *= 1 - dt * 1.6;
      p.vz *= 1 - dt * 1.6;
      const sc = p.startScale * (0.55 + k * 1.05);
      p.sprite.scale.setScalar(sc);
      p.sprite.material.opacity = 0.55 * (1 - k);
    }
  }
}

/* ------------------------------ Target beacon ------------------------------ */

export class TargetBeacon {
  readonly group = new THREE.Group();
  private diamond: THREE.Mesh;
  private glow: THREE.Sprite;
  private beam: THREE.Mesh;
  private beamMat: THREE.MeshBasicMaterial;
  private active = false;
  private kind: 'normal' | 'ring' = 'normal';
  private baseY = 0;

  constructor(glowTex: THREE.Texture) {
    this.group.name = 'target-beacon';
    this.group.visible = false;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe08a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), mat);
    this.diamond.scale.set(0.8, 1.35, 0.8);
    this.diamond.renderOrder = 6;
    this.group.add(this.diamond);
    this.glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffe3a0,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.glow.scale.setScalar(2.8);
    this.group.add(this.glow);
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe8a8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.9, 26, 14, 1, true), this.beamMat);
    this.beam.position.y = 13;
    this.beam.renderOrder = 4;
    this.group.add(this.beam);
  }

  setTarget(pos: THREE.Vector3 | null, kind: 'normal' | 'ring' = 'normal'): void {
    if (!pos) {
      this.active = false;
      this.group.visible = false;
      return;
    }
    this.active = true;
    this.kind = kind;
    this.baseY = pos.y;
    this.group.position.set(pos.x, pos.y, pos.z);
    this.group.visible = true;
    this.beam.visible = kind === 'ring';
    this.diamond.position.y = 2.6;
    this.glow.position.y = 2.6;
  }

  update(time: number): void {
    if (!this.active) return;
    const bob = Math.sin(time * 2.2) * 0.18;
    this.diamond.position.y = 2.6 + bob;
    this.diamond.rotation.y = time * 1.4;
    this.glow.position.y = 2.6 + bob;
    const pulse = 0.85 + 0.15 * Math.sin(time * 3.0);
    this.glow.scale.setScalar(2.8 * pulse);
    this.beamMat.opacity = (0.12 + 0.06 * Math.sin(time * 1.8)) * (this.kind === 'ring' ? 1.2 : 1);
    const target = this.group.position;
    void target;
    void this.baseY;
  }
}

/* ------------------------------- Parachute crate ------------------------------- */

export interface FallingCrate {
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  vy: number;
  age: number;
  landed: boolean;
  groundY: () => number;
}

/** 空投箱：带小降落伞，落地后伞收起，箱子留在原地。 */
export function createCrate(): FallingCrate {
  const group = new THREE.Group();
  group.name = 'airdrop-crate';
  const b = new GeoBatch();
  b.box(0.72, 0.64, 0.72, '#e6c384', 0, 0.32, 0);
  b.box(0.16, 0.7, 0.76, '#c94f38', -0.16, 0.32, 0);
  b.box(0.16, 0.7, 0.76, '#c94f38', 0.16, 0.32, 0);
  b.box(0.76, 0.66, 0.16, '#c94f38', 0, 0.32, 0);
  b.box(0.52, 0.34, 0.03, '#f8eed8', 0, 0.36, 0.375);
  b.box(0.52, 0.34, 0.03, '#f8eed8', 0, 0.36, -0.375);
  const box = b.build(toonVertexMaterial, true);
  if (box) group.add(box);

  const chuteGroup = new THREE.Group();
  chuteGroup.name = 'parachute';
  const cb = new GeoBatch();
  // 伞盖：半球壳 + 分瓣彩条
  const canopy = new THREE.SphereGeometry(1.35, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.44);
  cb.add(canopy, '#f6ecd6', { pos: [0, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    cb.add(new THREE.SphereGeometry(1.37, 4, 5, a - 0.06, 0.12, 0.05, Math.PI * 0.4), i % 2 === 0 ? '#e0704a' : '#e7b655', { pos: [0, 0, 0], scale: [1, 1, 1] });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    const cx = Math.cos(a) * 1.1;
    const cz = Math.sin(a) * 1.1;
    // 伞绳（斜细杆）
    const len = Math.hypot(cx, 1.25, cz);
    const ry = Math.atan2(cx, cz);
    const rx = Math.atan2(Math.hypot(cx, cz), 1.25);
    cb.box(0.025, len, 0.025, '#e9dfc6', cx / 2, -0.62, cz / 2, ry, -rx, 0);
  }
  const chuteMesh = cb.build(toonVertexMaterial, true);
  if (chuteMesh) chuteGroup.add(chuteMesh);
  chuteGroup.position.set(0, 2.35, 0);
  group.add(chuteGroup);
  group.visible = false;

  return {
    group,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    age: 0,
    landed: false,
    groundY: () => 0,
  };
}

/** 把空投箱放到半空并开始下落。 */
export function launchCrate(crate: FallingCrate, x: number, y: number, z: number, vx: number, vz: number, groundY: (x: number, z: number) => number): void {
  crate.x = x;
  crate.y = y;
  crate.z = z;
  crate.vx = vx;
  crate.vz = vz;
  crate.vy = 0;
  crate.age = 0;
  crate.landed = false;
  crate.groundY = () => groundY(crate.x, crate.z);
  crate.group.visible = true;
  crate.group.position.set(x, y, z);
  const chute = crate.group.getObjectByName('parachute');
  if (chute) chute.scale.setScalar(0.25);
}

/** 推进下落；返回 true 表示本帧落地。 */
export function updateCrate(crate: FallingCrate, dt: number): boolean {
  if (!crate.group.visible || crate.landed) return false;
  crate.age += dt;
  if (crate.age > 0.28) {
    crate.vy = Math.max(crate.vy - 9 * dt, -3.9);
    crate.vx *= 1 - Math.min(1, dt * 1.6);
    crate.vz *= 1 - Math.min(1, dt * 1.6);
    const chute = crate.group.getObjectByName('parachute');
    if (chute) {
      const s = Math.min(1, chute.scale.x + dt * 4.2);
      chute.scale.setScalar(s);
      chute.rotation.z = Math.sin(crate.age * 2.4) * 0.08;
    }
  } else {
    crate.vy = -1.0;
  }
  crate.x += crate.vx * dt;
  crate.y += crate.vy * dt;
  crate.z += crate.vz * dt;
  const gy = crate.groundY();
  if (crate.y <= gy + 0.02) {
    crate.y = gy;
    crate.landed = true;
    const chute = crate.group.getObjectByName('parachute');
    if (chute) chute.visible = false;
    crate.group.position.set(crate.x, crate.y, crate.z);
    return true;
  }
  crate.group.position.set(crate.x, crate.y, crate.z);
  return false;
}

/** 散落物 / 回收入口的地面光标。 */
export class PickupMarker {
  readonly group = new THREE.Group();
  private glow: THREE.Sprite;
  private item: THREE.Mesh;
  private time = 0;

  constructor(glowTex: THREE.Texture) {
    this.group.visible = false;
    this.group.name = 'pickup-marker';
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.item = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat);
    this.item.scale.set(0.9, 1.2, 0.9);
    this.group.add(this.item);
    this.glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffe1a0,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    this.glow.scale.setScalar(1.9);
    this.group.add(this.glow);
  }

  show(x: number, y: number, z: number): void {
    this.group.position.set(x, y, z);
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }

  update(dt: number): void {
    if (!this.group.visible) return;
    this.time += dt;
    this.item.position.y = 1.0 + Math.sin(this.time * 2.6) * 0.14;
    this.item.rotation.y += dt * 1.5;
    this.glow.position.y = 1.0 + Math.sin(this.time * 2.6) * 0.14;
  }
}

/* ---------------------------- Chimney smoke ---------------------------- */

export class SmokePuffs {
  readonly group = new THREE.Group();
  private sprites: Array<{ s: THREE.Sprite; phase: number }> = [];
  private base: THREE.Vector3;

  constructor(glowTex: THREE.Texture, base: THREE.Vector3, count = 6) {
    this.base = base;
    this.group.name = 'chimney-smoke';
    for (let i = 0; i < count; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xf4f1e6,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
          fog: true,
        }),
      );
      this.group.add(s);
      this.sprites.push({ s, phase: i / count });
    }
  }

  update(time: number): void {
    for (const { s, phase } of this.sprites) {
      const t = (time * 0.09 + phase) % 1;
      s.position.set(this.base.x + t * 3.2 + Math.sin(time + phase * 9) * 0.2, this.base.y + t * 5.2, this.base.z + t * 1.4 + Math.cos(time * 0.8 + phase * 7) * 0.2);
      s.scale.setScalar(0.6 + t * 2.4);
      s.material.opacity = 0.3 * Math.sin(Math.min(1, t * 1.2) * Math.PI) * (1 - t * 0.4);
    }
  }
}

export function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
  });
}

export { toon };

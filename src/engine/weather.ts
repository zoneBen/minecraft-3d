import * as THREE from 'three';
import type { ResolvedQuality } from '../app/config';
import { makeRng } from '../core/rng';
import { WEATHER_KINDS, type WeatherKind } from '../core/weather';
import type { Heightfield } from '../core/world/heightfield';
import type { Environment } from './sky';

export interface WeatherAudioMix {
  rain: number;
  cloudy: number;
  mist: number;
}

/**
 * 天气表现层：细雨、薄雾、多云、晴。
 * 目标天气来自 core/weather.ts 的确定性时间线；这里负责平滑过渡、环境调色、
 * 雨丝/雨点/薄雾粒子与偶尔的闪电。
 */
export class WeatherSystem {
  private target: WeatherKind = 'clear';
  private level: Record<WeatherKind, number> = { clear: 1, cloudy: 0, rain: 0, mist: 0 };
  private hf: Heightfield;
  private tmp = new THREE.Color();
  private rng = makeRng(9917, 'weather-fx');
  private flash = 0;
  private lightningTimer = 5;
  private thunderSerial = 0;
  private thunderConsumed = 0;
  private reduceMotion = false;

  // 雨丝
  private rainCount: number;
  private rainLines: THREE.LineSegments;
  private rainMat: THREE.LineBasicMaterial;
  private dropPos: Float32Array;
  private dropVel: Float32Array; // speed, length, windPhase per drop
  private rainPosAttr: THREE.BufferAttribute;

  // 地面溅雨
  private splashCount: number;
  private splashPoints: THREE.Points;
  private splashMat: THREE.PointsMaterial;
  private splashPos: Float32Array;
  private splashTimer = 0;

  // 薄雾团
  private mistSprites: Array<{ sprite: THREE.Sprite; mat: THREE.SpriteMaterial; ox: number; oz: number; phase: number }> = [];

  constructor(scene: THREE.Scene, hf: Heightfield, glowTex: THREE.Texture, quality: ResolvedQuality) {
    this.hf = hf;
    this.rainCount = quality === 'high' ? 900 : quality === 'medium' ? 620 : 380;
    this.dropPos = new Float32Array(this.rainCount * 3);
    this.dropVel = new Float32Array(this.rainCount * 3);
    const seedRng = makeRng(20261226, 'rain-drops');
    for (let i = 0; i < this.rainCount; i++) {
      this.dropPos[i * 3 + 0] = seedRng.range(-24, 24);
      this.dropPos[i * 3 + 1] = seedRng.range(0, 26);
      this.dropPos[i * 3 + 2] = seedRng.range(-24, 24);
      this.dropVel[i * 3 + 0] = seedRng.range(22, 31); // 下落速度
      this.dropVel[i * 3 + 1] = seedRng.range(0.8, 1.45); // 雨丝长度系数
      this.dropVel[i * 3 + 2] = seedRng.range(0, Math.PI * 2);
    }
    const rainGeo = new THREE.BufferGeometry();
    const linePos = new Float32Array(this.rainCount * 6);
    this.rainPosAttr = new THREE.BufferAttribute(linePos, 3);
    rainGeo.setAttribute('position', this.rainPosAttr);
    rainGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9999);
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xd8e7f2,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: true,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.name = 'weather-rain';
    this.rainLines.frustumCulled = false;
    this.rainLines.renderOrder = 6;
    this.rainLines.visible = false;
    scene.add(this.rainLines);

    // 溅雨微粒
    this.splashCount = quality === 'low' ? 48 : 84;
    this.splashPos = new Float32Array(this.splashCount * 3);
    const splashGeo = new THREE.BufferGeometry();
    splashGeo.setAttribute('position', new THREE.BufferAttribute(this.splashPos, 3));
    splashGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9999);
    this.splashMat = new THREE.PointsMaterial({
      map: glowTex,
      color: 0xe8f3ff,
      size: 0.16,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      alphaTest: 0.01,
    });
    this.splashPoints = new THREE.Points(splashGeo, this.splashMat);
    this.splashPoints.name = 'weather-splash';
    this.splashPoints.frustumCulled = false;
    this.splashPoints.visible = false;
    this.splashPoints.renderOrder = 5;
    scene.add(this.splashPoints);

    // 低空薄雾团
    const mistCount = quality === 'low' ? 6 : 10;
    for (let i = 0; i < mistCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xf2f5f2,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 4;
      sprite.visible = false;
      scene.add(sprite);
      this.mistSprites.push({
        sprite,
        mat,
        ox: seedRng.range(-36, 36),
        oz: seedRng.range(-36, 36),
        phase: seedRng.range(0, Math.PI * 2),
      });
    }
  }

  setTarget(kind: WeatherKind): void {
    this.target = kind;
  }

  setReduceMotion(v: boolean): void {
    this.reduceMotion = v;
  }

  get targetKind(): WeatherKind {
    return this.target;
  }

  /** 当前各天气权重（用于音频环境声与测试）。 */
  mix(): WeatherAudioMix {
    return { rain: this.level.rain, cloudy: this.level.cloudy, mist: this.level.mist };
  }

  levels(): Record<WeatherKind, number> {
    return { ...this.level };
  }

  /** 是否触发了一次新闪电（由 Game 消费并播放雷声）。 */
  consumeThunder(): boolean {
    if (this.thunderSerial !== this.thunderConsumed) {
      this.thunderConsumed = this.thunderSerial;
      return true;
    }
    return false;
  }

  /**
   * 每帧调用（在 sky/water/grass 消费 env 之前）：平滑天气权重并把天气效果写进 env。
   */
  update(dt: number, env: Environment, cameraPos: THREE.Vector3, elapsed: number, paused = false): void {
    const step = Math.min(0.08, Math.max(0, dt));
    const k = 1 - Math.exp(-step * 0.55);
    for (const kind of WEATHER_KINDS) {
      const goal = kind === this.target ? 1 : 0;
      this.level[kind] += (goal - this.level[kind]) * k;
      if (Math.abs(goal - this.level[kind]) < 0.002) this.level[kind] = goal;
    }
    const c = this.level.cloudy;
    const r = this.level.rain;
    const m = this.level.mist;
    const tmp = this.tmp;

    env.rain = r;
    env.overcast = 0;
    env.weatherWind = c * 0.28 + r * 0.8 + m * 0.12;

    if (c > 0.005) {
      env.skyTop.lerp(tmp.set('#6d8dae'), c * 0.55);
      env.skyHorizon.lerp(tmp.set('#d3dce1'), c * 0.55);
      env.cloudTint.lerp(tmp.set('#c7d1dc'), c * 0.72);
      env.fogColor.lerp(tmp.set('#c5d1d8'), c * 0.5);
      env.fogDensity *= 1 + c * 0.32;
      env.sunIntensity *= 1 - c * 0.26;
      env.star *= 1 - c * 0.55;
      env.overcast += c * 0.45;
    }
    if (r > 0.005) {
      env.skyTop.lerp(tmp.set('#4f6782'), r * 0.74);
      env.skyHorizon.lerp(tmp.set('#a3b1bd'), r * 0.72);
      env.cloudTint.lerp(tmp.set('#8794a4'), r * 0.86);
      env.fogColor.lerp(tmp.set('#9eacb8'), r * 0.82);
      env.fogDensity *= 1 + r * 0.95;
      env.sunIntensity *= 1 - r * 0.58;
      env.hemiIntensity *= 1 - r * 0.06;
      env.exposure *= 1 - r * 0.035;
      env.star *= 1 - r * 0.94;
      env.waterDeep.lerp(tmp.set('#31546b'), r * 0.42);
      env.waterShallow.lerp(tmp.set('#78919f'), r * 0.36);
      env.overcast += r * 0.9;
    }
    if (m > 0.005) {
      env.skyTop.lerp(tmp.set('#a6b6c1'), m * 0.76);
      env.skyHorizon.lerp(tmp.set('#e0e5e2'), m * 0.82);
      env.fogColor.lerp(tmp.set('#dbe1de'), m * 0.9);
      env.fogDensity *= 1 + m * 2.05;
      env.sunIntensity *= 1 - m * 0.38;
      env.hemiIntensity *= 1 + m * 0.05;
      env.star *= 1 - m * 0.85;
      env.cloudTint.lerp(tmp.set('#e6e9e6'), m * 0.6);
      env.overcast += m * 0.28;
    }
    env.overcast = Math.min(1, env.overcast);
    // 雨天夜间略微提高曝光，免得黑成一团
    env.exposure *= 1 + r * env.night * 0.06;

    // 闪电
    if (r > 0.62 && !this.reduceMotion && !paused) {
      this.lightningTimer -= step;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = this.rng.range(7, 14);
        this.flash = 1;
        this.thunderSerial++;
      }
    }
    this.flash *= Math.exp(-step * 6.5);
    if (this.flash < 0.005) this.flash = 0;
    env.flash = this.flash * (this.reduceMotion ? 0.25 : 1);

    this.updateRain(env, cameraPos, step, r, elapsed);
    this.updateSplashes(env, cameraPos, step, r);
    this.updateMist(env, cameraPos, m, elapsed);
  }

  private updateRain(env: Environment, cam: THREE.Vector3, dt: number, r: number, elapsed: number): void {
    const visible = r > 0.025;
    this.rainLines.visible = visible;
    if (!visible) return;
    const arr = this.rainPosAttr.array as Float32Array;
    const windX = 1.7 + env.weatherWind * 1.1;
    const windZ = 0.7;
    const half = 24;
    const spanXZ = half * 2;
    const yLow = cam.y - 9;
    const ySpan = 27;
    for (let i = 0; i < this.rainCount; i++) {
      let x = this.dropPos[i * 3 + 0]!;
      let y = this.dropPos[i * 3 + 1]!;
      let z = this.dropPos[i * 3 + 2]!;
      const fall = this.dropVel[i * 3 + 0]!;
      const lenK = this.dropVel[i * 3 + 1]!;
      const ph = this.dropVel[i * 3 + 2]!;
      y -= fall * dt;
      x += windX * dt * 1.15 + Math.sin(elapsed * 2 + ph) * 0.35 * dt;
      z += windZ * dt * 1.15;
      if (y < yLow) {
        y += ySpan;
        x = cam.x + this.rng.range(-half, half);
        z = cam.z + this.rng.range(-half, half);
      } else {
        // 绕镜头回绕，镜头移动时雨幕始终在身边
        const rx = ((x - cam.x + half) % spanXZ + spanXZ) % spanXZ - half + cam.x;
        const rz = ((z - cam.z + half) % spanXZ + spanXZ) % spanXZ - half + cam.z;
        // 如果被回绕到镜头另一侧，重新从上方补一根，避免水平瞬移拖线
        if (Math.abs(rx - x) > half || Math.abs(rz - z) > half) {
          x = cam.x + this.rng.range(-half, half);
          z = cam.z + this.rng.range(-half, half);
          y = cam.y + 14 + this.rng.range(0, 10);
        } else {
          x = rx;
          z = rz;
        }
      }
      this.dropPos[i * 3 + 0] = x;
      this.dropPos[i * 3 + 1] = y;
      this.dropPos[i * 3 + 2] = z;
      const len = fall * 0.042 * lenK;
      const vx = windX * 1.15;
      const vz = windZ * 1.15;
      arr[i * 6 + 0] = x;
      arr[i * 6 + 1] = y;
      arr[i * 6 + 2] = z;
      arr[i * 6 + 3] = x - vx * 0.042 * lenK;
      arr[i * 6 + 4] = y + len * 1.45;
      arr[i * 6 + 5] = z - vz * 0.042 * lenK;
    }
    this.rainPosAttr.needsUpdate = true;
    this.rainMat.opacity = 0.36 * r;
  }

  private updateSplashes(env: Environment, cam: THREE.Vector3, dt: number, r: number): void {
    const visible = r > 0.04;
    this.splashPoints.visible = visible;
    if (!visible) return;
    this.splashTimer -= dt;
    if (this.splashTimer <= 0) {
      this.splashTimer = 0.06;
      const arr = this.splashPos;
      for (let i = 0; i < this.splashCount; i++) {
        const a = this.rng.range(0, Math.PI * 2);
        const rad = Math.sqrt(this.rng.next()) * 17;
        const x = cam.x + Math.cos(a) * rad;
        const z = cam.z + Math.sin(a) * rad;
        const h = this.hf.getHeight(x, z);
        arr[i * 3 + 0] = x;
        arr[i * 3 + 1] = Math.max(h, h < 0.05 ? 0.08 : h) + 0.07;
        arr[i * 3 + 2] = z;
      }
      (this.splashPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }
    this.splashMat.opacity = (0.38 + 0.18 * Math.sin(performance.now() * 0.012)) * r * (1 - env.night * 0.25);
  }

  private updateMist(env: Environment, cam: THREE.Vector3, m: number, elapsed: number): void {
    const visible = m > 0.03;
    for (const item of this.mistSprites) {
      item.sprite.visible = visible;
      if (!visible) continue;
      const wx = cam.x + ((item.ox + Math.sin(elapsed * 0.07 + item.phase) * 3 + 36) % 72 + 72) % 72 - 36;
      const wz = cam.z + ((item.oz + 36) % 72 + 72) % 72 - 36;
      const ground = this.hf.getHeight(wx, wz);
      item.sprite.position.set(wx, Math.max(ground, 0) + 3.2 + Math.sin(item.phase) * 1.2, wz);
      const sc = 26 + (item.phase % 1) * 16;
      item.sprite.scale.set(sc, sc * 0.32, 1);
      item.mat.opacity = m * (0.16 + 0.05 * Math.sin(elapsed * 0.4 + item.phase));
      item.mat.color.set(env.night > 0.5 ? '#9fb2c8' : '#f2f5f2');
    }
  }
}

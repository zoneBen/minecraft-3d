import * as THREE from 'three';
import type { Environment } from './sky';
import type { RailwayResult, RailPose } from './railway';
import { GeoBatch, makeSignMesh, toonVertexMaterial } from './materials';

/** 镜湖慢车：三节对称的观光电车，从湖畔站驶上湖心长栈桥再折返。 */
export const TRAIN = {
  speed: 10.5,
  carSpacing: 5.35,
  carHalf: 2.2,
  dwellSeconds: 12,
  lakePauseSeconds: 2.6,
  lakeOffset: 150,
  balconyX: 1.42,
  balconySeatY: 0.9,
  northSeatOffset: 1.42,
  /** 湖畔站站台上的候车点（世界坐标） */
  boardPoint: { x: -20, z: 246.1, radius: 3.9 },
  alight: { x: -20, z: 246.2, yaw: 0.1 },
} as const;

export type TrainState = 'dwellStation' | 'runOut' | 'pauseOut' | 'runBack';

export type TrainEvent = 'arriveStation' | 'departStation' | 'arriveOut' | 'departOut';

export interface TrainSeatPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
}

interface SmokePuff {
  sprite: THREE.Sprite;
  phase: number;
}

const CAR_HALF_LEN = TRAIN.carHalf;

function makeCarGeometry(mid: boolean): THREE.BufferGeometry {
  const b = new GeoBatch();
  const jade = '#4f8b83';
  const jadeDark = '#3d6f69';
  const cream = '#f1e3c8';
  const roof = '#b34f38';
  const roofDark = '#8f3c2a';
  const gold = '#d8ab4e';
  const iron = '#4c4339';
  const wheel = '#332d28';
  const glass = '#7397b2';

  // 轮组与底盘（本地 y=0 为钢轨顶面）
  for (const sx of [-0.86, 0.86]) {
    for (const sz of [-1.42, 1.42]) {
      b.cyl(0.3, 0.3, 0.16, wheel, sx, 0.3, sz, 0, Math.PI / 2, 0, 12);
      b.cyl(0.11, 0.11, 0.2, gold, sx, 0.3, sz, 0, Math.PI / 2, 0, 8);
    }
  }
  b.box(1.72, 0.16, 4.2, iron, 0, 0.62, 0);
  b.box(2.02, 0.2, 4.35, jadeDark, 0, 0.78, 0);
  // 车身
  const bodyW = 2.02;
  const bodyLen = mid ? 4.5 : 4.3;
  b.box(bodyW, 0.86, bodyLen, jade, 0, 1.25, 0);
  b.box(bodyW + 0.04, 0.44, bodyLen + 0.04, cream, 0, 1.88, 0);
  // 金色腰线
  for (const s of [-1, 1]) {
    b.box(0.02, 0.07, bodyLen + 0.02, gold, s * (bodyW / 2 + 0.02), 1.34, 0);
    b.box(0.02, 0.05, bodyLen + 0.02, jadeDark, s * (bodyW / 2 + 0.02), 1.0, 0);
  }
  // 车顶（双层弧形感）
  b.box(bodyW + 0.24, 0.16, bodyLen + 0.3, roof, 0, 2.17, 0);
  b.box(bodyW + 0.06, 0.12, bodyLen + 0.12, roofDark, 0, 2.3, 0);
  b.box(1.3, 0.1, bodyLen - 0.5, roof, 0, 2.38, 0);
  // 车顶通风口/小烟囱（对称两端）
  for (const s of [-1, 1]) {
    b.cyl(0.11, 0.14, 0.24, roofDark, 0, 2.52, s * 1.25, 0, 0, 0, 8);
    b.cyl(0.16, 0.16, 0.05, gold, 0, 2.65, s * 1.25, 0, 0, 0, 8);
    // 两端圆灯与保险杠
    b.box(1.7, 0.12, 0.16, iron, 0, 0.66, s * (bodyLen / 2 + 0.1));
    b.sphere(0.13, '#ffe6a8', 0, 1.04, s * (bodyLen / 2 + 0.04), [1, 1, 0.6], 8);
    b.cyl(0.16, 0.16, 0.06, gold, 0, 1.04, s * (bodyLen / 2 + 0.02), Math.PI / 2, 0, 0, 10);
  }
  // 侧窗（玻璃用顶点色；夜光贴片另外加）
  for (const s of [-1, 1]) {
    for (const wz of [-1.32, 0, 1.32]) {
      b.box(0.06, 0.62, 0.82, cream, s * (bodyW / 2 + 0.015), 1.56, wz);
      b.box(0.075, 0.46, 0.66, glass, s * (bodyW / 2 + 0.02), 1.56, wz);
    }
    // 端门
    for (const s2 of [-1, 1]) {
      b.box(0.52, 0.92, 0.06, jadeDark, s2 * 0.3, 1.28, s * (bodyLen / 2 + 0.035));
      b.box(0.3, 0.34, 0.07, glass, s2 * 0.3, 1.5, s * (bodyLen / 2 + 0.04));
    }
  }
  // 中间观景车厢：两侧外挑观景廊台 + 栏杆
  if (mid) {
    for (const s of [-1, 1]) {
      const bx = s * TRAIN.balconyX;
      b.box(0.76, 0.08, 2.5, '#a08058', bx, 0.85, 0);
      b.box(0.74, 0.06, 2.46, '#b89264', bx, 0.905, 0);
      // 栏杆立柱与扶手
      for (const pz of [-1.2, -0.4, 0.4, 1.2]) {
        b.box(0.055, 0.5, 0.055, '#7a5a3b', s * 1.8, 1.15, pz);
      }
      b.box(0.07, 0.07, 2.5, '#d8ab4e', s * 1.8, 1.4, 0);
      b.box(0.07, 0.05, 2.5, '#8a6a46', s * 1.8, 1.14, 0);
      for (const ez of [-1.25, 1.25]) {
        b.box(0.76, 0.07, 0.07, '#d8ab4e', bx, 1.4, ez);
        b.box(0.76, 0.05, 0.05, '#8a6a46', bx, 1.14, ez);
      }
      // 廊台托架
      for (const pz of [-1.1, 0, 1.1]) {
        b.box(0.42, 0.07, 0.12, iron, s * 1.18, 0.72, pz, 0, 0, -s * 0.5);
      }
    }
  }
  const geo = b.toGeometry();
  if (!geo) throw new Error('train car geometry failed');
  return geo;
}

export class TrainSystem {
  readonly group = new THREE.Group();
  readonly sStation: number;
  readonly sOut: number;
  private rail: RailwayResult;
  private cars: Array<{ group: THREE.Group; glowSprites: THREE.Sprite[] }> = [];
  private state: TrainState = 'dwellStation';
  private timer = 10;
  private dist: number;
  private dir: 1 | -1 = -1;
  private speed = 0;
  private events: TrainEvent[] = [];
  private headGlows: THREE.Sprite[] = [];
  private light: THREE.PointLight;
  private smoke: SmokePuff[] = [];
  private glowMat: THREE.SpriteMaterial;
  private smokeMat: THREE.SpriteMaterial;
  private travelYaw = 0;
  private frontPose: RailPose = { x: 0, y: 0, z: 0, yaw: 0, s: 0 };
  private elapsed = 0;

  constructor(
    rail: RailwayResult,
    opts: { windowGlowMat: THREE.MeshBasicMaterial; glowTex: THREE.Texture },
  ) {
    this.rail = rail;
    this.group.name = 'train-mannche';
    this.sStation = rail.nearestDistance(-20, 252);
    // 从湖畔站向西驶上镜湖长栈桥，在湖心的观景折返点掉头回站
    this.sOut = Math.max(24, this.sStation - TRAIN.lakeOffset);
    this.dist = this.sStation;
    this.dir = -1;

    this.glowMat = new THREE.SpriteMaterial({
      map: opts.glowTex,
      color: 0xffdf9e,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    this.smokeMat = new THREE.SpriteMaterial({
      map: opts.glowTex,
      color: 0xf3f0e6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: true,
    });

    const outerGeo = makeCarGeometry(false);
    const midGeo = makeCarGeometry(true);
    const windowPlanes: Array<{ x: number; y: number; z: number; ry: number }> = [
      { x: 1.07, y: 1.56, z: -1.32, ry: Math.PI / 2 },
      { x: 1.07, y: 1.56, z: 0, ry: Math.PI / 2 },
      { x: 1.07, y: 1.56, z: 1.32, ry: Math.PI / 2 },
      { x: -1.07, y: 1.56, z: -1.32, ry: -Math.PI / 2 },
      { x: -1.07, y: 1.56, z: 0, ry: -Math.PI / 2 },
      { x: -1.07, y: 1.56, z: 1.32, ry: -Math.PI / 2 },
    ];

    for (let i = 0; i < 3; i++) {
      const car = new THREE.Group();
      car.name = `train-car-${i}`;
      const isMid = i === 1;
      const body = new THREE.Mesh(isMid ? midGeo : outerGeo, toonVertexMaterial);
      body.castShadow = true;
      body.receiveShadow = true;
      car.add(body);

      // 车窗夜光面片（共享全局 night glow 材质）
      for (const w of windowPlanes) {
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42), opts.windowGlowMat);
        plane.position.set(w.x, w.y, w.z);
        plane.rotation.y = w.ry;
        plane.renderOrder = 2;
        car.add(plane);
      }
      // 车头/车尾灯（两端都有，靠环境亮度点亮）
      const halfLen = (isMid ? 4.5 : 4.3) / 2;
      for (const s of [-1, 1]) {
        const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.105, 12), opts.windowGlowMat);
        lamp.position.set(0, 1.04, s * (halfLen + 0.075));
        lamp.rotation.y = s > 0 ? 0 : Math.PI;
        lamp.renderOrder = 2;
        car.add(lamp);
        // 两端小灯晕
        const glow = new THREE.Sprite(this.glowMat);
        glow.position.set(0, 1.04, s * (halfLen + 0.28));
        glow.scale.setScalar(1.5);
        car.add(glow);
        this.headGlows.push(glow);
      }
      // 车厢招牌「镜湖慢车」（中间车厢两侧）
      if (isMid) {
        for (const s of [-1, 1]) {
          const sign = makeSignMesh('镜湖慢车', 1.9, 0.36, {
            bg: '#f1e3c8',
            fg: '#7c3a2a',
            border: '#b34f38',
            fontSize: 78,
            radius: 10,
          });
          sign.position.set(s * 1.075, 1.88, 0);
          sign.rotation.y = (s * Math.PI) / 2;
          car.add(sign);
        }
      }
      this.group.add(car);
      this.cars.push({ group: car, glowSprites: [] });
    }

    // 车厢暖光（夜间照亮廊台）
    this.light = new THREE.PointLight(0xffc56b, 0, 14, 2);
    this.light.position.set(0, 1.9, 0);
    this.cars[1]!.group.add(this.light);

    // 车顶蒸汽团
    for (let i = 0; i < 6; i++) {
      const sprite = new THREE.Sprite(this.smokeMat.clone());
      sprite.scale.setScalar(0.8);
      sprite.renderOrder = 3;
      this.group.add(sprite);
      this.smoke.push({ sprite, phase: i / 6 });
    }

    this.placeCars();
    this.elapsed = 0;
  }

  /* ------------------------------ 状态 ------------------------------ */

  get stateName(): TrainState {
    return this.state;
  }

  get currentSpeed(): number {
    return this.speed;
  }

  get currentDist(): number {
    return this.dist;
  }

  isAtStation(): boolean {
    return this.state === 'dwellStation';
  }

  /** 当前站停还剩多少现实秒 */
  dwellRemaining(): number {
    return this.state === 'dwellStation' ? Math.max(0, this.timer) : 0;
  }

  /** 距离下一次停靠湖畔站的大致现实秒数 */
  timeToStation(): number {
    if (this.state === 'dwellStation') return 0;
    const v = TRAIN.speed;
    const leg = (this.sStation - this.sOut) / v + 1.4;
    if (this.state === 'runBack') {
      return Math.max(0, (this.sStation - this.dist) / Math.max(2, this.speed || v * 0.6)) + 0.4;
    }
    if (this.state === 'pauseOut') return this.timer + leg;
    // runOut：先驶到湖心折返点，再回站
    const toOut = Math.max(0, (this.dist - this.sOut) / Math.max(2, this.speed || v * 0.6));
    return toOut + 0.8 + TRAIN.lakePauseSeconds + leg;
  }

  consumeEvents(): TrainEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** 调试：立刻把车拉到湖畔站停靠。 */
  warpToStation(dwell: number = TRAIN.dwellSeconds): void {
    this.dist = this.sStation;
    this.state = 'dwellStation';
    this.timer = dwell;
    this.speed = 0;
    this.dir = -1;
    this.placeCars();
  }

  /** 调试：若在站内则立即发车驶向镜湖栈桥。 */
  departNow(): void {
    if (this.state !== 'dwellStation') return;
    this.timer = 0;
    this.state = 'runOut';
    this.dir = -1;
    this.events.push('departStation');
  }

  /* ------------------------------ 运动 ------------------------------ */

  update(dt: number, env: Environment, elapsed: number): void {
    this.elapsed = elapsed;
    const v = TRAIN.speed;
    const accel = 2.3;
    const brake = 1.9;

    switch (this.state) {
      case 'dwellStation': {
        this.speed = Math.max(0, this.speed - 6 * dt);
        this.timer -= dt;
        if (this.timer <= 0) {
          this.state = 'runOut';
          this.dir = -1;
          this.events.push('departStation');
        }
        break;
      }
      case 'runOut': {
        // 沿湖上栈桥驶向湖心折返点（里程减小）
        const remain = this.dist - this.sOut;
        const brakeCap = Math.sqrt(2 * brake * Math.max(0, remain));
        const target = Math.min(v, brakeCap + 0.55);
        this.speed = this.speed < target ? Math.min(target, this.speed + accel * dt) : target;
        this.dist = Math.max(this.sOut, this.dist - this.speed * dt);
        if (remain <= 0.12 && this.speed <= 1.2) {
          this.dist = this.sOut;
          this.speed = 0;
          this.state = 'pauseOut';
          this.timer = TRAIN.lakePauseSeconds;
          this.events.push('arriveOut');
        }
        break;
      }
      case 'pauseOut': {
        this.speed = Math.max(0, this.speed - 6 * dt);
        this.timer -= dt;
        if (this.timer <= 0) {
          this.state = 'runBack';
          this.dir = 1;
          this.events.push('departOut');
        }
        break;
      }
      case 'runBack': {
        // 从湖心折返点驶回湖畔站（里程增加）
        const remain = this.sStation - this.dist;
        const brakeCap = Math.sqrt(2 * brake * Math.max(0, remain));
        const target = Math.min(v, brakeCap + 0.55);
        this.speed = this.speed < target ? Math.min(target, this.speed + accel * dt) : target;
        this.dist = Math.min(this.sStation, this.dist + this.speed * dt);
        if (remain <= 0.12 && this.speed <= 1.2) {
          this.dist = this.sStation;
          this.speed = 0;
          this.state = 'dwellStation';
          this.timer = TRAIN.dwellSeconds;
          this.events.push('arriveStation');
        }
        break;
      }
    }

    this.placeCars();
    this.applyEnv(env, elapsed);
  }

  private placeCars(): void {
    const dir = this.dir;
    let midPose: RailPose | null = null;
    for (let i = 0; i < 3; i++) {
      const offset = (i - 1) * TRAIN.carSpacing;
      const d = Math.max(0, Math.min(this.rail.totalLength, this.dist + dir * offset));
      const pose = this.rail.sampleAt(d);
      const car = this.cars[i]!.group;
      car.position.set(pose.x, pose.y + 0.3, pose.z);
      car.rotation.set(0, pose.yaw + (dir < 0 ? Math.PI : 0), 0);
      // 过弯时轻微向心倾斜与颠簸
      const sway = Math.sin(this.elapsed * 3.1 + i * 1.4) * 0.012 * Math.min(1, this.speed / 8);
      car.position.y += sway;
      if (i === 1) midPose = pose;
    }
    const leadD = Math.min(this.rail.totalLength, Math.max(0, this.dist + dir * (TRAIN.carSpacing + 2.4)));
    this.frontPose = this.rail.sampleAt(leadD);
    this.travelYaw = midPose ? midPose.yaw + (dir < 0 ? Math.PI : 0) : 0;
    void CAR_HALF_LEN;
  }

  /** 玩家在中间观景车厢北侧廊台的站位（世界坐标，不随行车方向翻面）。 */
  seatPose(): TrainSeatPose {
    const mid = this.cars[1]!.group;
    return {
      x: mid.position.x,
      y: mid.position.y + TRAIN.balconySeatY,
      z: mid.position.z - TRAIN.northSeatOffset,
      yaw: this.travelYaw,
      speed: this.speed,
    };
  }

  /** 点亮程度：夜里、黄昏或阴雨天都会让车灯与车窗亮起来。 */
  private darkness(env: Environment): number {
    return Math.min(1, Math.max(0, env.night * 1.0 + env.overcast * 0.45 + env.rain * 0.25));
  }

  /** 每帧表现更新（暂停时也会调用：只更新灯与蒸汽透明度）。 */
  applyEnv(env: Environment, elapsed: number): void {
    this.elapsed = elapsed;
    const dark = this.darkness(env);
    const glowK = Math.max(0, Math.min(1, dark * 1.25));
    this.glowMat.opacity = 0.62 * glowK;
    for (const s of this.headGlows) s.visible = glowK > 0.03;
    this.light.intensity = 10 * glowK;

    const moving = Math.min(1, this.speed / 4);
    const dir = this.dir;
    for (let i = 0; i < this.smoke.length; i++) {
      const p = this.smoke[i]!;
      const t = (elapsed * 0.26 + p.phase + i * 0.037) % 1;
      const fx = this.frontPose.x;
      const fz = this.frontPose.z;
      const fxDir = Math.sin(this.frontPose.yaw) * dir;
      const fzDir = Math.cos(this.frontPose.yaw) * dir;
      const baseY = this.frontPose.y + 2.85;
      p.sprite.position.set(
        fx - fxDir * 1.0 + Math.sin(elapsed * 1.3 + i * 2.1) * 0.35 + t * 1.1,
        baseY + t * 3.2,
        fz - fzDir * 1.0 + Math.cos(elapsed * 1.1 + i * 1.7) * 0.35 + t * 0.8,
      );
      p.sprite.scale.setScalar(0.55 + t * 2.6);
      (p.sprite.material as THREE.SpriteMaterial).opacity = 0.3 * Math.sin(Math.min(1, t * 1.25) * Math.PI) * moving;
    }
    void env;
  }
}

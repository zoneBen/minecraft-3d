import { CAVE, PARK } from './world/blueprint';

/**
 * 云轮乐园与萤晶溶洞的纯数学部分：路径采样、乘坐姿态与时长。
 * 不依赖 three / DOM，渲染与玩法共用，便于单测。
 */

export type RideKind = 'wheel' | 'carousel' | 'swing' | 'slide' | 'boat';

export interface RidePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
}

export const WHEEL_RIDE_SECONDS = 24;
export const CAROUSEL_RIDE_SECONDS = 12;
export const SWING_RIDE_SECONDS = 14;
export const SLIDE_RIDE_SECONDS = 3.8;
export const BOAT_TOUR_SECONDS = 30;

export const CAROUSEL_HORSE_RADIUS = 4.2;
export const SWING_CHAIR_RADIUS = 5.9;
export const BOAT_SPEED = 6.4;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

interface RawSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  dist: number;
}

/** 按弧长参数化的 Catmull-Rom 路径；t ∈ [0,1] 对应走完全程。 */
export class ArcPath {
  readonly total: number;
  private readonly samples: RawSample[];

  constructor(points: Array<[number, number, number]>, perSegment = 24) {
    const raw: Array<{ x: number; y: number; z: number }> = [];
    const p = (i: number): [number, number, number] => points[Math.max(0, Math.min(points.length - 1, i))]!;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = p(i - 1);
      const p1 = p(i);
      const p2 = p(i + 1);
      const p3 = p(i + 2);
      for (let s = 0; s < perSegment; s++) {
        const t = s / perSegment;
        raw.push({
          x: catmull(p0[0], p1[0], p2[0], p3[0], t),
          y: catmull(p0[1], p1[1], p2[1], p3[1], t),
          z: catmull(p0[2], p1[2], p2[2], p3[2], t),
        });
      }
    }
    const last = points[points.length - 1]!;
    raw.push({ x: last[0], y: last[1], z: last[2] });

    const samples: RawSample[] = [];
    let dist = 0;
    for (let i = 0; i < raw.length; i++) {
      const cur = raw[i]!;
      const prev = raw[Math.max(0, i - 1)]!;
      const next = raw[Math.min(raw.length - 1, i + 1)]!;
      if (i > 0) {
        const before = raw[i - 1]!;
        dist += Math.hypot(cur.x - before.x, cur.y - before.y, cur.z - before.z);
      }
      const yaw = Math.atan2(next.x - prev.x, next.z - prev.z);
      samples.push({ x: cur.x, y: cur.y, z: cur.z, yaw, dist });
    }
    this.samples = samples;
    this.total = dist;
  }

  /** 取 t 处的点与朝向（弧长均匀）。 */
  sample(t: number): RidePose {
    const clamped = clamp01(t);
    const target = clamped * this.total;
    const s = this.samples;
    let lo = 0;
    let hi = s.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (s[mid]!.dist <= target) lo = mid;
      else hi = mid;
    }
    const a = s[lo]!;
    const b = s[hi]!;
    const span = b.dist - a.dist;
    const k = span > 1e-6 ? (target - a.dist) / span : 0;
    let dyaw = b.yaw - a.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    return {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      z: a.z + (b.z - a.z) * k,
      yaw: a.yaw + dyaw * k,
      speed: 0,
    };
  }
}

/* ------------------------------ 彩虹滑梯 ------------------------------ */

/** 滑梯中心线：塔顶平台南缘 → 向东南弯下 → 草地上减速停下。 */
export const SLIDE_POINTS: Array<[number, number, number]> = [
  [386, 40.05, 222.0],
  [387.5, 39.2, 226.5],
  [391.5, 37.2, 230.5],
  [396.5, 35.0, 233.0],
  [400.5, 33.2, 236.5],
  [402.5, 32.15, 240.5],
  [402.0, 32.12, 244.0],
];

export const SLIDE_PATH = new ArcPath(SLIDE_POINTS, 20);

export function sampleSlide(progress: number): RidePose {
  const pose = SLIDE_PATH.sample(progress);
  return { ...pose, speed: SLIDE_PATH.total / SLIDE_RIDE_SECONDS };
}

/* ------------------------------ 摩天轮 ------------------------------ */

/** 进度 0 → 1 对应当前座舱从最低点顺时针转一整圈回到最低点。 */
export function wheelAngleAt(progress: number): number {
  return clamp01(progress) * Math.PI * 2;
}

export function wheelCabinAngle(index: number, wheelAngle: number): number {
  return wheelAngle + (index / PARK.wheel.cabins) * Math.PI * 2;
}

/** 摩天轮 0 号座舱在进度 progress 时的玩家站位（脚底高度）。 */
export function wheelSeatPose(progress: number): RidePose {
  const a = wheelAngleAt(progress);
  return {
    x: PARK.wheel.x + Math.sin(a) * PARK.wheel.radius,
    y: PARK.y + PARK.wheel.hubHeight - Math.cos(a) * PARK.wheel.radius - 2.93,
    z: PARK.wheel.z,
    yaw: 0,
    speed: 0,
  };
}

/* --------------------------- 旋转木马 / 飞椅 --------------------------- */

/** 玩家骑在 0 号木马上，随转盘转过 angle 弧度时的站位。 */
export function carouselSeatPose(angle: number): RidePose {
  return {
    x: PARK.carousel.x + Math.sin(angle) * CAROUSEL_HORSE_RADIUS,
    y: PARK.y + 2.0,
    z: PARK.carousel.z + Math.cos(angle) * CAROUSEL_HORSE_RADIUS,
    yaw: angle + Math.PI / 2,
    speed: 0,
  };
}

/** 玩家坐在 0 号飞椅上的站位。 */
export function swingSeatPose(angle: number): RidePose {
  return {
    x: PARK.swing.x + Math.sin(angle) * SWING_CHAIR_RADIUS,
    y: PARK.y + 1.95,
    z: PARK.swing.z + Math.cos(angle) * SWING_CHAIR_RADIUS,
    yaw: angle + Math.PI / 2,
    speed: 0,
  };
}

/* ------------------------------ 溶洞游船 ------------------------------ */

const BOAT_Y = 0.35;

export const BOAT_PATH = new ArcPath(
  CAVE.boatPath.map(([x, z]) => [x, BOAT_Y, z] as [number, number, number]),
  20,
);

export function sampleBoat(progress: number): RidePose {
  const pose = BOAT_PATH.sample(progress);
  return { ...pose, y: pose.y + 0.58, speed: BOAT_SPEED };
}

/** 游船行驶进度中经过洞口（用于提示“进洞了”）的近似位置。 */
export const BOAT_MOUTH_PROGRESS = 0.08;
export const BOAT_CRYSTAL_PROGRESS = 0.42;
export const BOAT_WATERFALL_PROGRESS = 0.56;

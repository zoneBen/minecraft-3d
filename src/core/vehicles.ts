import { makeRng } from './rng';
import {
  ANCHORS,
  DISTRICTS,
  LAKE,
  PATHS,
  RAMP_WORKSHOP,
  WORLD,
} from './world/blueprint';
import type { Heightfield } from './world/heightfield';

export type VehicleKind = 'bike' | 'kart';

export interface VehicleSpec {
  kind: VehicleKind;
  /** 车型全名 */
  name: string;
  /** 车队的可爱外号 */
  nickname: string;
  /** 骑上 / 驾驶 */
  mountVerb: string;
  /** 玩法数值 */
  maxSpeed: number;
  boostSpeed: number;
  accel: number;
  brake: number;
  coast: number;
  reverseSpeed: number;
  turnRate: number;
  turnFullSpeed: number;
  radius: number;
  leanMax: number;
  wheelRadius: number;
  cameraDistance: number;
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  bike: {
    kind: 'bike',
    name: '青禾单车',
    nickname: '小飞轮',
    mountVerb: '骑上',
    maxSpeed: 8.2,
    boostSpeed: 10.6,
    accel: 5.2,
    brake: 11,
    coast: 2.2,
    reverseSpeed: 1.8,
    turnRate: 2.35,
    turnFullSpeed: 5.0,
    radius: 0.55,
    leanMax: 0.34,
    wheelRadius: 0.354,
    cameraDistance: 5.9,
  },
  kart: {
    kind: 'kart',
    name: '铁皮卡丁车',
    nickname: '小突突',
    mountVerb: '驾驶',
    maxSpeed: 13.5,
    boostSpeed: 17.2,
    accel: 5.8,
    brake: 13,
    coast: 3.4,
    reverseSpeed: 3.5,
    turnRate: 1.95,
    turnFullSpeed: 7.5,
    radius: 0.85,
    leanMax: 0.16,
    wheelRadius: 0.19,
    cameraDistance: 7.0,
  },
};

export interface VehicleDef {
  id: string;
  kind: VehicleKind;
}

/** 青岚谷里每天会重新散布的 4 辆代步车：2 辆自行车 + 2 辆卡丁车。 */
export const VEHICLE_DEFS: ReadonlyArray<VehicleDef> = [
  { id: 'bike-1', kind: 'bike' },
  { id: 'bike-2', kind: 'bike' },
  { id: 'kart-1', kind: 'kart' },
  { id: 'kart-2', kind: 'kart' },
];

export interface VehicleSaveState {
  id: string;
  kind: VehicleKind;
  x: number;
  z: number;
  yaw: number;
}

export function vehicleDef(id: string): VehicleDef | undefined {
  return VEHICLE_DEFS.find((v) => v.id === id);
}

/* ------------------------- 采样折线（仅用于撒点） ------------------------- */

function samplePolyline(points: Array<[number, number]>, per = 5): Array<[number, number]> {
  if (points.length < 2) return points.slice();
  const out: Array<[number, number]> = [];
  const p = (i: number): [number, number] => points[Math.max(0, Math.min(points.length - 1, i))]!;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = p(i - 1);
    const p1 = p(i);
    const p2 = p(i + 1);
    const p3 = p(i + 2);
    for (let s = 0; s < per; s++) {
      const t = s / per;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

const PATH_LINES: Array<Array<[number, number]>> = PATHS.map((p) => samplePolyline(p.points, 5));

function lakeDist(x: number, z: number): number {
  return Math.hypot((x - LAKE.cx) / LAKE.rx, (z - LAKE.cz) / LAKE.rz);
}

function distToSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

/** 不依赖渲染世界的静态合法性：陆地、非陡坡、离湖岸有缓冲、避开任务锚点 / 坡道。 */
export function isStaticVehicleSpot(hf: Heightfield, x: number, z: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.hypot(x, z) > WORLD.playableRadius - 24) return false;
  const h = hf.getHeight(x, z);
  if (h < 1.0 || h > 98) return false;
  if (hf.getSlope(x, z) > 0.46) return false;
  if (lakeDist(x, z) < 0.95) return false;
  for (const a of ANCHORS) {
    const need = a.kind === 'ring' ? (a.radius ?? 6.5) + 5.5 : a.kind === 'launch' ? 6 : 3.6;
    if (Math.hypot(x - a.x, z - a.z) < need) return false;
  }
  // 弹射塔坡道
  if (distToSegment(x, z, RAMP_WORKSHOP.ax, RAMP_WORKSHOP.az, RAMP_WORKSHOP.bx, RAMP_WORKSHOP.bz) < 2.8) return false;
  return true;
}

/** 后备停车点：当随机撒点一直被额外校验拒绝时按顺序尝试（两侧都留了备选）。 */
const FALLBACK_SPOTS: Array<[number, number]> = [
  [-122, 84],
  [62, 232],
  [286, 118],
  [154, -122],
  [46, 228],
  [238, -122],
  [318, 134],
  [-74, 122],
  [-144, 12],
  [118, -160],
  [368, 110],
  [-208, 126],
  [14, 222],
  [272, 58],
  [-166, -142],
  [206, -196],
];

export type VehicleSpotValidator = (x: number, z: number) => boolean;

/**
 * 为某一天摇出 4 辆代步车的位置：
 * - 由 (seed, day, id) 决定，可复现；
 * - 六成概率停在乡间小路旁，其余散在片区附近或山谷随机草地；
 * - 由近到远校验地形与额外校验器（建筑碰撞、铁路等由调用方提供）；
 * - 每天重新摇点，所以歇到明早后车会"刷新在随机位置"。
 */
export function rollVehicleStates(
  seed: number,
  day: number,
  hf: Heightfield,
  validator?: VehicleSpotValidator,
): VehicleSaveState[] {
  const ok = (x: number, z: number): boolean => isStaticVehicleSpot(hf, x, z) && (!validator || validator(x, z));
  const out: VehicleSaveState[] = [];

  for (let index = 0; index < VEHICLE_DEFS.length; index++) {
    const def = VEHICLE_DEFS[index]!;
    const rng = makeRng(seed, 'vehicle-spawn', day, index, def.id);
    let chosen: VehicleSaveState | null = null;
    const phases: Array<[number, number]> = [
      [110, 30],
      [180, 18],
      [220, 8],
    ];
    for (const [attempts, minSep] of phases) {
      for (let i = 0; i < attempts && !chosen; i++) {
        let x: number;
        let z: number;
        let yaw: number;
        const mode = rng.next();
        if (mode < 0.62) {
          // 小路旁：沿路点法向偏移 2.8–5.4 m，方便玩家路过时发现
          const line = PATH_LINES[rng.int(0, PATH_LINES.length - 1)]!;
          const idx = rng.int(0, line.length - 1);
          const a = line[Math.max(0, idx - 1)]!;
          const b = line[Math.min(line.length - 1, idx + 1)]!;
          const c = line[idx]!;
          let tx = b[0] - a[0];
          let tz = b[1] - a[1];
          const l = Math.hypot(tx, tz) || 1;
          tx /= l;
          tz /= l;
          const side = rng.chance(0.5) ? 1 : -1;
          const off = rng.range(2.8, 5.4) * side;
          const along = rng.range(-2.5, 2.5);
          x = c[0] - tz * off + tx * along;
          z = c[1] + tx * off + tz * along;
          yaw = Math.atan2(tx, tz) + rng.range(-0.6, 0.6);
        } else if (mode < 0.84) {
          // 片区周边
          const d = DISTRICTS[rng.int(0, DISTRICTS.length - 1)]!;
          const ang = rng.range(0, Math.PI * 2);
          const rad = rng.range(10, 54);
          x = d.x + Math.cos(ang) * rad;
          z = d.z + Math.sin(ang) * rad;
          yaw = rng.range(-Math.PI, Math.PI);
        } else {
          // 山谷随机草地
          x = rng.range(-510, 510);
          z = rng.range(-500, 250);
          yaw = rng.range(-Math.PI, Math.PI);
        }
        if (!ok(x, z)) continue;
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < minSep)) continue;
        chosen = { id: def.id, kind: def.kind, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw: Math.round(yaw * 1000) / 1000 };
      }
      if (chosen) break;
    }
    if (!chosen) {
      // 后备停车点：先按车型偏好的顺序，再尝试其余；最后才放宽间距
      const ordered = [...FALLBACK_SPOTS].sort((p, q) => {
        const score = (v: [number, number]): number => (v[0] > 0 ? 0 : 1) + (def.kind === 'kart' ? -v[1] * 0.001 : 0);
        return score(p) - score(q);
      });
      for (const [fx, fz] of ordered) {
        if (!ok(fx, fz)) continue;
        if (out.some((o) => Math.hypot(o.x - fx, o.z - fz) < 8)) continue;
        chosen = { id: def.id, kind: def.kind, x: fx, z: fz, yaw: 0.4 + index * 1.1 };
        break;
      }
    }
    if (!chosen) {
      // 极端情况（例如测试校验器拒绝了绝大部分区域）：给一个确定性的合法兜底
      chosen = { id: def.id, kind: def.kind, x: -122 + index * 5, z: 84 + index * 4, yaw: 0.2 };
    }
    out.push(chosen);
  }
  return out;
}

export function vehicleKindLabel(kind: VehicleKind): string {
  return kind === 'bike' ? '自行车' : '卡丁车';
}

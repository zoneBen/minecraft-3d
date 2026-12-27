import { fbm2D, lerp, smoothstep } from '../noise';
import { CAVE, FLATTEN_ZONES, LAKE, WORLD } from './blueprint';

interface Hill {
  x: number;
  z: number;
  radius: number;
  amp: number;
}

const HILLS: Hill[] = [
  { x: -112, z: 56, radius: 82, amp: 15 },
  { x: -252, z: -112, radius: 90, amp: 22 },
  { x: -286, z: 221, radius: 50, amp: -5 },
  { x: -20, z: 245, radius: 62, amp: -12 },
  { x: 134, z: -142, radius: 74, amp: 8 },
  { x: 340, z: 70, radius: 100, amp: 54 },
  { x: -32, z: -310, radius: 112, amp: 76 },
];

function distToCaveChannel(x: number, z: number): number {
  let best = Infinity;
  const pts = CAVE.channel;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1]!;
    const [bx, bz] = pts[i]!;
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) best = d;
  }
  return best;
}

/** 解析地形高度：丘陵 + 细节噪声 + 山脊隆起 + 湖盆 + 四周边界 + 垫平区 + 溶洞水道。 */
export function analyticHeight(x: number, z: number): number {
  let h = 24;
  h += 24 * (fbm2D(x * 0.0036 + 11.3, z * 0.0036 - 7.7, 4, 7) - 0.5);
  h += 8 * (fbm2D(x * 0.014 - 3.1, z * 0.014 + 5.9, 3, 19) - 0.5);

  for (const hill of HILLS) {
    const dx = x - hill.x;
    const dz = z - hill.z;
    h += hill.amp * Math.exp(-(dx * dx + dz * dz) / (2 * hill.radius * hill.radius));
  }

  // 镜湖湖盆（带一点不规则岸线）
  const lx = (x - LAKE.cx) / LAKE.rx;
  const lz = (z - LAKE.cz) / LAKE.rz;
  const shoreNoise = 0.055 * (fbm2D(x * 0.018 + 4.2, z * 0.018 - 1.3, 2, 31) - 0.5);
  const d = Math.hypot(lx, lz) + shoreNoise;
  const lakeCarve = 1 - smoothstep(0.6, 1.07, d);
  h = lerp(h, -7.5, lakeCarve);

  // 邮局坡 → 镜湖的观景缓坡：让出生点与标题画面能望见湖面与栈桥
  if (z > 72 && z < 285) {
    const vx = (x + 55) / 105;
    const w = Math.exp(-vx * vx * 1.2) * smoothstep(72, 100, z) * (1 - smoothstep(245, 285, z));
    const target = lerp(37, 4, smoothstep(95, 250, z));
    h = lerp(h, target, w * 0.92);
  }

  // 世界边缘缓缓抬起，形成天然山谷边界
  const r = Math.hypot(x, z);
  const rim = smoothstep(525, 700, r);
  h += rim * (46 + 24 * fbm2D(x * 0.008 + 3.4, z * 0.008 - 2.2, 3, 51));

  if (h < -9) h = -9;

  // 垫平区：先片区后草场/花田/草坪
  for (const zone of FLATTEN_ZONES) {
    const dzx = x - zone.x;
    const dzz = z - zone.z;
    const dist = Math.hypot(dzx, dzz);
    const outer = zone.padRadius + zone.blendRadius;
    if (dist >= outer) continue;
    const w = 1 - smoothstep(zone.padRadius, outer, dist);
    h = lerp(h, zone.y, w);
  }

  // 溶洞进洞水道：从镜湖东岸一路切进洞厅（在垫平区之后，避免被码头/洞厅垫平覆盖）
  const channelDist = distToCaveChannel(x, z);
  const channelOuter = CAVE.channelHalfWidth + CAVE.channelBlend;
  if (channelDist < channelOuter) {
    const w = 1 - smoothstep(CAVE.channelHalfWidth, channelOuter, channelDist);
    h = lerp(h, CAVE.channelDepth, w);
  }

  return h;
}

/** 烘焙好的高度采样网格（257×257，格距 5m），物理与渲染共用。 */
export class Heightfield {
  readonly n = WORLD.sampleGrid;
  readonly extent = WORLD.extent;
  readonly step = (WORLD.extent * 2) / WORLD.sampleGrid;
  readonly data: Float32Array;

  constructor() {
    const size = this.n + 1;
    this.data = new Float32Array(size * size);
    for (let iz = 0; iz <= this.n; iz++) {
      const z = -this.extent + iz * this.step;
      for (let ix = 0; ix <= this.n; ix++) {
        const x = -this.extent + ix * this.step;
        this.data[iz * size + ix] = analyticHeight(x, z);
      }
    }
  }

  /** 双线性插值高度；越界返回边界高度。 */
  getHeight(x: number, z: number): number {
    const size = this.n + 1;
    const fx = Math.min(this.n - 0.0001, Math.max(0, (x + this.extent) / this.step));
    const fz = Math.min(this.n - 0.0001, Math.max(0, (z + this.extent) / this.step));
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const i00 = iz * size + ix;
    const h00 = this.data[i00]!;
    const h10 = this.data[i00 + 1]!;
    const h01 = this.data[i00 + size]!;
    const h11 = this.data[i00 + size + 1]!;
    const a = h00 + (h10 - h00) * tx;
    const b = h01 + (h11 - h01) * tx;
    return a + (b - a) * tz;
  }

  /** 近似坡度（rise / run，沿 x、z 方向的梯度长度）。 */
  getSlope(x: number, z: number): number {
    const e = 1.25;
    const gx = (this.getHeight(x + e, z) - this.getHeight(x - e, z)) / (2 * e);
    const gz = (this.getHeight(x, z + e) - this.getHeight(x, z - e)) / (2 * e);
    return Math.hypot(gx, gz);
  }

  /** 单位法线（仅用于摆放与视觉）。 */
  getNormal(x: number, z: number): [number, number, number] {
    const e = 1.25;
    const gx = (this.getHeight(x + e, z) - this.getHeight(x - e, z)) / (2 * e);
    const gz = (this.getHeight(x, z + e) - this.getHeight(x, z - e)) / (2 * e);
    const inv = 1 / Math.hypot(gx, 1, gz);
    return [-gx * inv, inv, -gz * inv];
  }

  isWater(x: number, z: number): boolean {
    return this.getHeight(x, z) < WORLD.waterY - 0.25;
  }
}

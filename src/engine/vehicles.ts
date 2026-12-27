import * as THREE from 'three';
import { VEHICLE_SPECS, type VehicleKind, type VehicleSaveState } from '../core/vehicles';
import type { Heightfield } from '../core/world/heightfield';
import { GeoBatch, makeSignMesh, toonVertexMaterial } from './materials';

const UP = new THREE.Vector3(0, 1, 0);
const tmpDir = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();

/** 在 GeoBatch 里加一根从 A 到 B 的细圆管（用于车架、车把、排气管）。 */
function addTube(
  b: GeoBatch,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  radius: number,
  color: string,
  segments = 6,
): void {
  tmpDir.set(x2 - x1, y2 - y1, z2 - z1);
  const len = tmpDir.length();
  if (len < 1e-4) return;
  tmpDir.multiplyScalar(1 / len);
  tmpQuat.setFromUnitVectors(UP, tmpDir);
  tmpEuler.setFromQuaternion(tmpQuat, 'XYZ');
  const geo = new THREE.CylinderGeometry(radius, radius, len, segments);
  b.add(geo, color, {
    pos: [(x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2],
    rot: [tmpEuler.x, tmpEuler.y, tmpEuler.z],
  });
}

/* ------------------------------- 自行车 ------------------------------- */

function makeBikeWheel(radius: number): THREE.Mesh {
  const b = new GeoBatch();
  // 轮胎与奶油色轮圈（圆环默认在 XY 平面，绕 Y 转 90° 后落在 YZ 平面，绕本地 X 轴滚动）
  b.torus(radius, 0.045, '#3b342e', 0, 0, 0, 0, Math.PI / 2, 0);
  b.torus(radius - 0.058, 0.016, '#f0e4c8', 0, 0, 0, 0, Math.PI / 2, 0);
  // 辐条
  for (let i = 0; i < 5; i++) {
    b.box(0.013, (radius - 0.06) * 2, 0.013, '#efe4cb', 0, 0, 0, 0, (i / 5) * Math.PI, 0);
  }
  // 花鼓与金色轴帽
  b.cyl(0.04, 0.04, 0.12, '#d8ab4e', 0, 0, 0, 0, Math.PI / 2, 0, 8);
  const mesh = b.build(toonVertexMaterial, true);
  if (!mesh) throw new Error('bike wheel failed');
  return mesh;
}

interface ModelRig {
  root: THREE.Group;
  steer: THREE.Group;
  frontSpins: THREE.Group[];
  rearSpins: THREE.Group[];
  frontSteerPivots: THREE.Group[];
}

function buildBike(accent: string): ModelRig {
  const root = new THREE.Group();
  const teal = accent;
  const tealDark = '#3c6f68';
  const gold = '#d8ab4e';
  const iron = '#4c4339';
  const R = 0.3;
  const b = new GeoBatch();

  // 车架（x=0 平面）
  const bb = [0, 0.3, -0.02] as const;
  const seatTop = [0, 0.68, -0.24] as const;
  const headBot = [0, 0.8, 0.38] as const;
  const headTop = [0, 0.95, 0.4] as const;
  addTube(b, ...bb, ...seatTop, 0.032, teal);
  addTube(b, ...bb, ...headBot, 0.036, teal);
  addTube(b, ...seatTop, ...headBot, 0.03, teal);
  addTube(b, ...headBot, ...headTop, 0.042, tealDark);
  // 后下叉、后上叉
  for (const s of [-1, 1]) {
    addTube(b, s * 0.05, 0.3, -0.02, s * 0.055, R, -0.52, 0.02, teal, 5);
    addTube(b, s * 0.035, 0.65, -0.23, s * 0.055, R, -0.52, 0.018, teal, 5);
  }
  // 五通与牙盘
  b.cyl(0.075, 0.075, 0.2, iron, 0, 0.3, -0.02, 0, 0, Math.PI / 2, 10);
  b.torus(0.105, 0.022, gold, 0.12, 0.3, -0.02, 0, Math.PI / 2, 0);
  b.box(0.04, 0.12, 0.42, tealDark, 0.13, 0.4, -0.24);
  // 链条
  addTube(b, 0.12, 0.4, -0.02, 0.12, 0.37, -0.52, 0.01, iron, 4);
  addTube(b, 0.12, 0.2, -0.02, 0.12, 0.25, -0.52, 0.01, iron, 4);
  // 座杆与车座
  addTube(b, ...seatTop, 0, 0.8, -0.27, 0.028, gold);
  b.sphere(0.16, '#7a4f35', 0, 0.87, -0.3, [1.0, 0.42, 1.35], 10);
  b.sphere(0.09, '#6a432d', 0, 0.87, -0.16, [0.8, 0.4, 1.1], 8);
  // 挡泥板（后轮上方的弧段）
  b.torus(R + 0.055, 0.035, '#f1e3c8', 0, R, -0.52, -0.5, Math.PI / 2, 0, Math.PI * 0.9);
  // 后货架 + 两侧帆布驮包（让骑行背影也一眼看出是单车）
  b.box(0.2, 0.03, 0.42, iron, 0, 0.66, -0.55);
  b.box(0.3, 0.16, 0.26, '#e6d3a4', 0, 0.76, -0.53);
  b.box(0.31, 0.055, 0.27, teal, 0, 0.8, -0.53);
  for (const s of [-1, 1]) {
    b.box(0.15, 0.34, 0.36, '#f1e3c8', s * 0.255, 0.61, -0.55);
    b.box(0.16, 0.09, 0.37, teal, s * 0.255, 0.735, -0.55);
    b.box(0.05, 0.07, 0.1, gold, s * 0.34, 0.62, -0.55);
  }
  addTube(b, 0.07, 0.65, -0.72, 0.06, 0.32, -0.52, 0.016, iron, 4);
  addTube(b, -0.07, 0.65, -0.72, -0.06, 0.32, -0.52, 0.016, iron, 4);
  // 脚撑与尾灯
  addTube(b, 0.14, 0.34, -0.16, 0.28, 0.02, -0.34, 0.02, iron, 4);
  b.sphere(0.04, '#c94f38', 0, 0.66, -0.765, [1, 0.8, 0.5], 6);

  const body = b.build(toonVertexMaterial, true);
  if (body) root.add(body);

  // 车把 / 前叉 / 车篮（随转向转动）
  const steer = new THREE.Group();
  steer.position.set(0, 0.95, 0.4);
  const sb = new GeoBatch();
  // 前叉两条腿，从转向原点附近到前轴（本地 y=R-0.95=-0.65, z=0.52-0.4=0.12）
  for (const s of [-1, 1]) {
    addTube(sb, s * 0.05, -0.03, 0.0, s * 0.055, R - 0.95, 0.12, 0.024, teal, 5);
  }
  sb.box(0.18, 0.05, 0.08, tealDark, 0, -0.02, 0.02);
  // 把立与车把
  addTube(sb, 0, -0.04, 0.0, 0, 0.13, -0.04, 0.028, gold);
  addTube(sb, -0.29, 0.14, -0.06, 0.29, 0.14, -0.06, 0.025, '#5a4636');
  for (const s of [-1, 1]) {
    addTube(sb, s * 0.29, 0.14, -0.06, s * 0.4, 0.14, -0.06, 0.036, '#4a3a2c');
  }
  // 铜铃
  sb.sphere(0.055, gold, 0.2, 0.2, -0.06, [1, 0.85, 1], 8);
  sb.cyl(0.02, 0.03, 0.05, '#8a642d', 0.2, 0.155, -0.06, 0, 0, 0, 6);
  // 前灯
  sb.cyl(0.07, 0.085, 0.12, '#f5e6c2', 0, 0.02, 0.15, Math.PI / 2, 0, 0, 10);
  sb.cyl(0.086, 0.086, 0.03, gold, 0, 0.02, 0.21, Math.PI / 2, 0, 0, 10);
  // 藤篮
  const bx = 0;
  const by = 0.1;
  const bz = 0.32;
  sb.box(0.4, 0.025, 0.3, '#a87e49', bx, by - 0.11, bz);
  for (const s of [-1, 1]) {
    sb.box(0.025, 0.25, 0.3, '#c79a5c', bx + s * 0.19, by + 0.01, bz);
    sb.box(0.4, 0.25, 0.025, s > 0 ? '#b88b50' : '#c79a5c', bx, by + 0.01, bz + s * 0.14);
  }
  sb.box(0.42, 0.035, 0.32, '#ddb676', bx, by + 0.13, bz);
  // 篮里的信与野花
  sb.box(0.24, 0.03, 0.16, '#fbf3df', -0.04, by + 0.11, bz + 0.01, 0.25);
  sb.box(0.2, 0.03, 0.14, '#f3e6c9', 0.06, by + 0.14, bz - 0.02, -0.3);
  sb.box(0.12, 0.04, 0.02, '#c14a37', 0.06, by + 0.15, bz + 0.055, -0.3);
  sb.sphere(0.05, '#f7cf4e', -0.11, by + 0.18, bz - 0.02, [1, 1, 1], 6);
  sb.sphere(0.04, '#fff8e7', -0.07, by + 0.2, bz + 0.04, [1, 1, 1], 6);
  sb.cyl(0.012, 0.012, 0.18, '#5f9a45', -0.09, by + 0.1, bz - 0.03, 0.2, 0.3, 0, 5);
  // 前挡泥板
  sb.torus(R + 0.05, 0.03, '#f1e3c8', 0, R - 0.95, 0.12, -0.35, Math.PI / 2, 0, Math.PI * 0.8);
  const steerMesh = sb.build(toonVertexMaterial, true);
  if (steerMesh) steer.add(steerMesh);
  const frontSpin = new THREE.Group();
  frontSpin.position.set(0, R - 0.95, 0.12);
  frontSpin.add(makeBikeWheel(R));
  steer.add(frontSpin);
  root.add(steer);

  const rearSpin = new THREE.Group();
  rearSpin.position.set(0, R, -0.52);
  rearSpin.add(makeBikeWheel(R));
  root.add(rearSpin);

  return { root, steer, frontSpins: [frontSpin], rearSpins: [rearSpin], frontSteerPivots: [steer] };
}

/* ------------------------------- 卡丁车 ------------------------------- */

function makeKartWheel(radius: number, width: number): THREE.Mesh {
  const b = new GeoBatch();
  // 轮胎：圆柱轴沿 X（先绕 Z 转 90°），再做一个鼓起的胎肩
  b.cyl(radius, radius, width, '#332d28', 0, 0, 0, 0, Math.PI / 2, 0, 14);
  b.cyl(radius * 0.84, radius * 0.84, width + 0.02, '#3e3731', 0, 0, 0, 0, Math.PI / 2, 0, 14);
  b.cyl(radius * 0.5, radius * 0.5, width + 0.035, '#d8ab4e', 0, 0, 0, 0, Math.PI / 2, 0, 10);
  b.cyl(radius * 0.18, radius * 0.18, width + 0.05, '#5a4636', 0, 0, 0, 0, Math.PI / 2, 0, 8);
  // 胎纹块
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.box(width * 0.9, 0.035, 0.075, '#251f1b', 0, Math.sin(a) * radius, Math.cos(a) * radius, 0, a, 0);
  }
  const mesh = b.build(toonVertexMaterial, true);
  if (!mesh) throw new Error('kart wheel failed');
  return mesh;
}

function buildKart(): ModelRig {
  const root = new THREE.Group();
  const red = '#c14a37';
  const redDark = '#973829';
  const cream = '#f1e3c8';
  const gold = '#d8ab4e';
  const iron = '#4c4339';
  const R = 0.19;
  const b = new GeoBatch();

  // 底盘
  b.box(0.94, 0.08, 1.46, '#3e5b58', 0, 0.24, -0.02);
  b.box(1.02, 0.05, 0.1, iron, 0, 0.24, 0.79);
  b.box(1.02, 0.05, 0.1, iron, 0, 0.27, -0.76);
  // 侧箱（红 + 奶油腰线 + 金色铆钉）
  for (const s of [-1, 1]) {
    b.box(0.18, 0.22, 1.0, red, s * 0.46, 0.33, -0.02);
    b.box(0.19, 0.055, 1.01, cream, s * 0.46, 0.4, -0.02);
    b.box(0.19, 0.04, 1.02, gold, s * 0.46, 0.245, -0.02);
    for (const z of [-0.4, 0.36]) b.sphere(0.035, gold, s * 0.555, 0.34, z, [0.6, 1, 1], 6);
    // 排气管与尾喉
    addTube(b, s * 0.15, 0.5, -0.66, s * 0.3, 0.62, -0.84, 0.045, '#7a7168', 6);
    addTube(b, s * 0.3, 0.62, -0.84, s * 0.34, 0.65, -0.93, 0.06, gold, 8);
  }
  // 车头鼻锥（红 + 奶油条 + 号码牌）
  b.box(0.7, 0.22, 0.42, red, 0, 0.34, 0.58);
  b.box(0.58, 0.1, 0.3, redDark, 0, 0.44, 0.55);
  b.box(0.74, 0.045, 0.1, cream, 0, 0.36, 0.79);
  // 大灯（左右）
  for (const s of [-1, 1]) {
    b.cyl(0.07, 0.07, 0.08, '#f5e6c2', s * 0.25, 0.36, 0.8, Math.PI / 2, 0, 0, 10);
    b.cyl(0.086, 0.086, 0.035, gold, s * 0.25, 0.36, 0.845, Math.PI / 2, 0, 0, 10);
  }
  // 座位（深棕坐垫 + 靠背）
  b.box(0.5, 0.12, 0.44, '#6b4b36', 0, 0.42, -0.24);
  b.box(0.4, 0.035, 0.34, '#8a684c', 0, 0.49, -0.22);
  const back = new THREE.BoxGeometry(0.52, 0.42, 0.1);
  b.add(back, '#5d4130', { pos: [0, 0.64, -0.5], rot: [-0.14, 0, 0] });
  b.box(0.34, 0.05, 0.12, red, 0, 0.84, -0.525, 0, -0.14, 0);
  // 发动机（后置）+ 散热片
  b.box(0.56, 0.3, 0.28, '#4a4540', 0, 0.42, -0.64);
  for (let i = 0; i < 3; i++) b.box(0.5, 0.035, 0.34, '#6a6259', 0, 0.5 + i * 0.075, -0.65);
  b.cyl(0.09, 0.09, 0.1, gold, 0.22, 0.58, -0.62, 0, 0, 0, 8);
  b.box(0.46, 0.09, 0.06, '#3a3632', 0, 0.32, -0.8);
  // 尾翼
  for (const s of [-1, 1]) {
    addTube(b, s * 0.34, 0.56, -0.74, s * 0.36, 0.86, -0.82, 0.03, iron, 5);
  }
  const wing = new THREE.BoxGeometry(1.06, 0.065, 0.26);
  b.add(wing, red, { pos: [0, 0.88, -0.83], rot: [0.1, 0, 0] });
  b.box(1.08, 0.035, 0.07, cream, 0, 0.9, -0.9, 0, 0.1, 0);
  for (const s of [-1, 1]) b.box(0.05, 0.2, 0.3, redDark, s * 0.54, 0.84, -0.85);
  // 转向柱与方向盘
  addTube(b, 0, 0.32, 0.42, 0, 0.64, 0.14, 0.04, iron, 6);
  b.add(new THREE.TorusGeometry(0.17, 0.035, 6, 16), '#4a3a2c', { pos: [0, 0.68, 0.1], rot: [-0.45, 0, 0] });
  b.sphere(0.05, gold, 0, 0.67, 0.1, [1, 1, 0.6], 8);
  // 小小脚踏板
  b.box(0.42, 0.06, 0.16, iron, 0, 0.27, 0.34);
  // 车头小牌（贴在鼻锥上）
  b.box(0.4, 0.18, 0.035, '#f2e3c6', 0, 0.34, 0.795);
  b.box(0.34, 0.035, 0.04, red, 0, 0.36, 0.815);
  b.box(0.34, 0.035, 0.04, red, 0, 0.3, 0.815);

  const body = b.build(toonVertexMaterial, true);
  if (body) root.add(body);

  // 车号小木牌
  const sign = makeSignMesh('小突突', 0.46, 0.16, {
    bg: '#f2e3c6',
    fg: '#973829',
    border: '#c14a37',
    fontSize: 84,
    width: 384,
    height: 128,
    radius: 10,
  });
  sign.position.set(0, 0.47, 0.68);
  sign.rotation.x = -0.42;
  root.add(sign);

  // 前后轮：前轮带转向枢轴
  const frontSpins: THREE.Group[] = [];
  const rearSpins: THREE.Group[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const steer = new THREE.Group();
    steer.position.set(s * 0.52, R, 0.56);
    const spin = new THREE.Group();
    spin.add(makeKartWheel(R, 0.15));
    steer.add(spin);
    root.add(steer);
    frontSteerPivots.push(steer);
    frontSpins.push(spin);

    const rear = new THREE.Group();
    rear.position.set(s * 0.54, R, -0.54);
    rear.add(makeKartWheel(R + 0.015, 0.19));
    root.add(rear);
    rearSpins.push(rear);
  }
  // 转向轮外露的减震器小杆（随前轮转）
  for (const pivot of frontSteerPivots) {
    const sb = new GeoBatch();
    addTube(sb, 0, 0.08, 0, 0, 0.28, -0.04, 0.024, gold, 5);
    const m = sb.build(toonVertexMaterial, true);
    if (m) pivot.add(m);
  }

  return { root, steer: frontSteerPivots[0]!, frontSpins, rearSpins, frontSteerPivots };
}

/* ------------------------------- 车队 ------------------------------- */

interface VehicleVisual extends ModelRig {
  id: string;
  kind: VehicleKind;
  seatGroundY: number;
  spin: number;
  steerAngle: number;
}

export class VehicleFleet {
  readonly group = new THREE.Group();
  private visuals = new Map<string, VehicleVisual>();

  constructor() {
    this.group.name = 'vehicles';
  }

  private ensure(def: VehicleSaveState): VehicleVisual {
    const exist = this.visuals.get(def.id);
    if (exist) return exist;
    const rig = def.kind === 'bike' ? buildBike(def.id === 'bike-2' ? '#5b8f9c' : '#4f8b83') : buildKart();
    rig.root.name = `vehicle-${def.id}`;
    rig.root.rotation.order = 'YXZ';
    // 单车整体放大一点，骑乘背影里车架/驮包/车轮更清楚
    if (def.kind === 'bike') rig.root.scale.setScalar(1.18);
    this.group.add(rig.root);
    const visual: VehicleVisual = { ...rig, id: def.id, kind: def.kind, seatGroundY: 0, spin: 0, steerAngle: 0 };
    this.visuals.set(def.id, visual);
    return visual;
  }

  /** 按存档状态摆放所有停放的车辆（车轮回正、不倾斜）。 */
  sync(states: VehicleSaveState[], hf: Heightfield): void {
    const seen = new Set<string>();
    for (const st of states) {
      const v = this.ensure(st);
      seen.add(st.id);
      const y = hf.getHeight(st.x, st.z);
      v.root.position.set(st.x, y, st.z);
      v.root.rotation.set(0, st.yaw, 0);
      v.root.visible = true;
      v.steerAngle = 0;
      v.spin = 0;
      for (const p of v.frontSteerPivots) p.rotation.y = 0;
      for (const s of [...v.frontSpins, ...v.rearSpins]) s.rotation.x = 0;
    }
    for (const [id, v] of this.visuals) {
      if (!seen.has(id)) v.root.visible = false;
    }
  }

  /** 把某辆车放到行驶位置并推进车轮/转向/压弯表现。 */
  drivePose(
    id: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    steer: number,
    lean: number,
    speed: number,
    dt: number,
  ): void {
    const v = this.visuals.get(id);
    if (!v) return;
    const spec = VEHICLE_SPECS[v.kind];
    v.root.visible = true;
    v.root.position.set(x, y, z);
    v.root.rotation.set(0, yaw, lean);
    const targetSteer = steer * (v.kind === 'bike' ? 0.42 : 0.4);
    v.steerAngle += (targetSteer - v.steerAngle) * Math.min(1, dt * 10);
    for (const p of v.frontSteerPivots) p.rotation.y = v.steerAngle;
    v.spin += (speed / spec.wheelRadius) * dt;
    for (const s of [...v.frontSpins, ...v.rearSpins]) s.rotation.x = v.spin;
  }

  /** 把车停稳到某处（下车、脱困、调试传送时用）。 */
  park(id: string, x: number, z: number, yaw: number, hf: Heightfield): void {
    const v = this.visuals.get(id);
    if (!v) return;
    const y = hf.getHeight(x, z);
    v.root.visible = true;
    v.root.position.set(x, y, z);
    v.root.rotation.set(0, yaw, 0);
    v.steerAngle = 0;
    for (const p of v.frontSteerPivots) p.rotation.y = 0;
  }

  has(id: string): boolean {
    return this.visuals.has(id);
  }

  positionOf(id: string): THREE.Vector3 | null {
    const v = this.visuals.get(id);
    return v ? v.root.position : null;
  }
}

export function vehicleSeatOffset(kind: VehicleKind): number {
  // 角色根节点（脚底）在车体原点；身体整体抬高到座位/脚踏上
  return kind === 'bike' ? 0.4 : 0.05;
}

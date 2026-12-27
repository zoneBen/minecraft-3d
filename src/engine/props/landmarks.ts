import * as THREE from 'three';
import { getAnchor, getSurfaceHeightAt, RAMP_WORKSHOP } from '../../core/world/blueprint';
import { GeoBatch, toon, toonVertexMaterial } from '../materials';
import { addBench, addFlowerBox, addHouseBody, addSign, addWindow, PropContext } from './shared';

function localY(ctx: PropContext, x: number, z: number, surface = false): number {
  if (surface) return getSurfaceHeightAt(x, z, 9999, 9999) ?? ctx.hf.getHeight(x, z);
  return ctx.hf.getHeight(x, z);
}

function addGableAlongX(
  b: GeoBatch,
  width: number,
  depth: number,
  height: number,
  color: string,
  x: number,
  y: number,
  z: number,
): void {
  const shape = new THREE.Shape();
  shape.moveTo(-depth / 2, 0);
  shape.lineTo(depth / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width / 2);
  b.add(geo, color, { pos: [x, y, z], rot: [0, Math.PI / 2, 0] });
}

/* ------------------------------- 风禾邮局 ------------------------------- */

export function buildPostOffice(ctx: PropContext): void {
  const hf = ctx.hf;
  const cx = -112;
  const cz = 52;
  const g = new THREE.Group();
  g.name = 'landmark-post';
  g.position.set(cx, hf.getHeight(cx, cz), cz);
  ctx.group.add(g);
  const b = new GeoBatch();
  const wall = '#f2e4c4';
  const roof = '#c65b3e';
  const green = '#4f7a58';

  addHouseBody(b, 9, 3.9, 7, 0, wall, roof, { roofHeight: 2.7, overhang: 0.68, stoneBase: 0.5 });
  // 屋顶积雪/亮边装饰
  b.box(9 + 1.36, 0.08, 0.16, '#e99b6e', 0, 7.22, 0);

  // 前廊地台与台阶
  b.box(10.6, 0.22, 4.9, '#b5946b', 0, 0.03, 5.95);
  b.box(10.6, 0.16, 0.5, '#a5835a', 0, -0.08, 8.65);
  // 前廊立柱
  for (const px of [-4.95, 4.95]) {
    b.box(0.22, 4.0, 0.22, '#8a6642', px, 2.05, 7.95);
    b.box(0.36, 0.22, 0.36, '#9c9383', px, 0.24, 7.95);
  }
  // 前廊斜屋顶
  const porchRoof = new THREE.BoxGeometry(10.9, 0.16, 5.3);
  b.add(porchRoof, '#b9503a', { pos: [0, 4.28, 5.95], rot: [0.15, 0, 0] });
  b.box(10.9, 0.12, 0.16, '#8f3f2d', 0, 4.66, 3.34);

  // 门与门框
  b.box(1.45, 2.35, 0.16, '#7c5435', 0, 1.68, 3.52);
  b.box(1.7, 0.18, 0.2, '#5f412b', 0, 2.9, 3.5);
  b.cyl(0.26, 0.26, 0.16, '#7397b2', 0, 2.08, 3.6, Math.PI / 2, 0, 0, 12);
  b.torus(0.28, 0.055, '#e3d3b0', 0, 2.08, 3.57, 0, 0, 0);
  b.sphere(0.07, '#e0b24c', 0.42, 1.55, 3.66, 1, 6);

  // 圆窗（山墙）
  b.cyl(0.62, 0.62, 0.12, '#e7d8b7', 0, 4.72, 3.56, Math.PI / 2, 0, 0, 18);
  b.cyl(0.48, 0.48, 0.15, '#7397b2', 0, 4.72, 3.58, Math.PI / 2, 0, 0, 18);
  const circleGlow = new THREE.Mesh(new THREE.CircleGeometry(0.46, 18), ctx.windowGlowMat);
  circleGlow.position.set(0, 4.72, 3.675);
  g.add(circleGlow);

  // 窗
  for (const wx of [-3.05, 3.05]) {
    addWindow(b, ctx, g, wx, 2.35, 3.54, 1.25, 1.45, { frame: green });
    addFlowerBox(b, wx, 1.36, 3.76, 1.4);
  }
  addWindow(b, ctx, g, -4.56, 2.4, 0, 1.15, 1.4, { ry: -Math.PI / 2, frame: green });
  addWindow(b, ctx, g, 4.56, 2.4, 0, 1.15, 1.4, { ry: Math.PI / 2, frame: green });

  // 门廊吊牌
  b.box(0.05, 0.5, 0.05, '#5e432c', -1.35, 4.04, 8.05);
  b.box(0.05, 0.5, 0.05, '#5e432c', 1.35, 4.04, 8.05);
  // 柜台（取信处）
  b.box(1.7, 0.12, 0.86, '#c9a26e', 3.6, 0.96, 8.35);
  b.box(0.14, 0.86, 0.7, '#8a6642', 2.95, 0.5, 8.35);
  b.box(0.14, 0.86, 0.7, '#8a6642', 4.25, 0.5, 8.35);
  b.box(0.5, 0.06, 0.34, '#f6ecd4', 3.25, 1.06, 8.28, 0.2);
  b.box(0.48, 0.05, 0.3, '#f1e2bf', 3.4, 1.12, 8.35, -0.15);
  b.box(0.38, 0.28, 0.3, '#b7804f', 4.05, 1.16, 8.3, 0.1);
  b.box(0.3, 0.04, 0.24, '#c14a37', 4.05, 1.32, 8.3, 0.1);
  // 邮筒
  b.cyl(0.4, 0.42, 1.1, '#d64836', 5.4, 0.6, 9.5, 0, 0, 0, 14);
  b.sphere(0.4, '#d64836', 5.4, 1.15, 9.5, [1, 0.55, 1], 14);
  b.cyl(0.46, 0.5, 0.14, '#a83a2b', 5.4, 0.07, 9.5, 0, 0, 0, 14);
  b.box(0.5, 0.12, 0.06, '#5c2c24', 5.4, 1.0, 9.86);
  b.box(0.42, 0.38, 0.06, '#f6e8c8', 5.4, 0.68, 9.83);
  b.box(0.3, 0.05, 0.07, '#c14a37', 5.4, 0.74, 9.86);
  b.box(0.22, 0.05, 0.07, '#c14a37', 5.4, 0.64, 9.86);

  // 长椅（休息点：世界 -117.2, 61.8 → 局部 -5.2, 9.8）
  addBench(b, -5.3, 0, 9.0, 0);

  // 门廊灯架（挂灯点来源）
  b.box(0.14, 2.1, 0.14, '#7a5a3b', 10.7, 1.05, 11.1);
  b.box(1.5, 0.12, 0.12, '#7a5a3b', 10.7, 2.1, 11.1);
  for (const lx of [-0.5, 0, 0.5]) {
    b.box(0.03, 0.22, 0.03, '#4d3a28', 10.7 + lx, 1.98, 11.1);
    b.box(0.18, 0.24, 0.18, '#f0c66b', 10.7 + lx, 1.76, 11.1);
    b.box(0.22, 0.05, 0.22, '#5c4530', 10.7 + lx, 1.9, 11.1);
    b.box(0.22, 0.05, 0.22, '#5c4530', 10.7 + lx, 1.62, 11.1);
  }
  // 风向标
  b.box(0.06, 1.5, 0.06, '#8a6a48', 0, 7.75, 0);
  b.box(1.0, 0.07, 0.07, '#8a6a48', 0.2, 8.3, 0);
  b.cone(0.16, 0.36, '#c65b3e', 0.72, 8.3, 0, 0, -Math.PI / 2, 4);

  // 窗外花盆
  b.cyl(0.28, 0.22, 0.36, '#b5674a', 3.4, 0.22, 6.2, 0, 0, 0, 10);
  b.sphere(0.36, '#6ea24c', 3.4, 0.56, 6.2, [1, 0.8, 1], 8);
  b.sphere(0.1, '#f7cf4e', 3.35, 0.86, 6.28, 1, 6);

  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);

  addSign(g, '风禾邮局', {
    pos: [0, 3.72, 8.06],
    size: [3.1, 1.15],
    opts: { sub: 'FENGHE POST', bg: '#f3e3bf', fg: '#3b3228', border: '#7a5a3a' },
  });

  // 碰撞体
  ctx.addCollider(cx, cz + 0.4, 6.2);
  ctx.addCollider(cx + 5.4, cz + 9.5, 0.62);
  for (const px of [-4.95, 4.95]) ctx.addCollider(cx + px, cz + 7.95, 0.28);
  ctx.addCollider(cx + 3.6, cz + 8.35, 1.05);
  void localY;
}

/* ------------------------------- 机修间 ------------------------------- */

export function buildWorkshop(ctx: PropContext): void {
  const hf = ctx.hf;
  const cx = -250;
  const cz = -122;
  const base = hf.getHeight(cx, cz);
  const g = new THREE.Group();
  g.name = 'landmark-workshop';
  g.position.set(cx, base, cz);
  ctx.group.add(g);
  const b = new GeoBatch();
  const wood = '#9c7754';
  const tin = '#7e918a';

  addHouseBody(b, 9.5, 3.8, 7, 0, wood, tin, { roofHeight: 2.25, overhang: 0.55, stoneBase: 0.4 });
  // 屋顶补丁铁皮
  const patchSlope = Math.atan2(2.25, (7 + 1.1) / 2);
  b.box(2.2, 0.1, 2.4, '#b96b4a', -2.1, 6.18, 1.35, 0.2, patchSlope);
  b.box(1.6, 0.1, 2.0, '#d9c08a', 1.9, 6.2, 1.0, -0.15, patchSlope);
  b.box(1.8, 0.1, 2.2, '#5f8782', -2.2, 6.18, -1.35, 0.25, -patchSlope);
  // 大滑门
  b.box(2.8, 2.55, 0.14, '#5f4633', -2.4, 1.68, 3.56);
  b.box(3.1, 0.16, 0.2, '#4c3727', -2.4, 3.02, 3.58);
  for (let i = 0; i < 4; i++) b.box(0.08, 2.4, 0.05, '#7f6248', -3.6 + i * 0.8, 1.68, 3.66);
  b.box(0.2, 0.16, 0.08, '#d9b25a', -1.4, 1.65, 3.68);
  // 窗
  addWindow(b, ctx, g, 2.35, 2.3, 3.56, 1.45, 1.35, { frame: '#5c8b84', glass: '#7a9bb0' });
  addWindow(b, ctx, g, 4.86, 2.2, 0.2, 1.2, 1.3, { ry: Math.PI / 2, frame: '#5c8b84' });
  addWindow(b, ctx, g, -4.86, 2.2, 0.2, 1.2, 1.3, { ry: -Math.PI / 2, frame: '#5c8b84' });
  // 工作台（局部相对本组；世界 -257,-107 → 局部 -7,15）
  b.box(2.1, 0.14, 0.95, '#8c6a46', -6.8, 0.95, 14.6);
  b.box(0.16, 0.95, 0.8, '#6c5036', -7.65, 0.48, 14.6);
  b.box(0.16, 0.95, 0.8, '#6c5036', -5.95, 0.48, 14.6);
  b.box(0.6, 0.2, 0.32, '#59636b', -7.2, 1.12, 14.55);
  b.torus(0.18, 0.06, '#c9a24d', -6.15, 1.15, 14.5, 0, 0, 0);
  b.box(0.42, 0.08, 0.3, '#d9c08a', -6.6, 1.06, 14.72, 0.3);
  // 木箱、木桶
  b.box(1.0, 0.9, 1.0, '#a67b4e', -3.2, 0.45, 12.6, 0.25);
  b.box(1.0, 0.08, 1.0, '#8a6642', -3.2, 0.9, 12.6, 0.25);
  b.cyl(0.46, 0.5, 0.95, '#7d5e42', 1.2, 0.47, 9.4, 0, 0, 0, 12);
  b.cyl(0.52, 0.52, 0.1, '#54402f', 1.2, 0.72, 9.4, 0, 0, 0, 12);
  b.cyl(0.52, 0.52, 0.1, '#54402f', 1.2, 0.25, 9.4, 0, 0, 0, 12);
  // 半成品机翼靠墙
  b.box(0.12, 2.6, 0.12, '#876642', 4.8, 1.4, 5.6, 0, 0, 0.2);
  b.box(2.9, 0.9, 0.07, '#f7ecd4', 3.55, 2.2, 5.6, 0.1, 0, 0.28);
  b.box(2.86, 0.16, 0.085, '#5d9c8a', 3.66, 2.34, 5.62, 0.1, 0, 0.28);
  b.box(2.86, 0.1, 0.085, '#e0a74f', 3.46, 2.04, 5.58, 0.1, 0, 0.28);
  b.box(2.9, 0.07, 0.1, '#876642', 3.55, 2.62, 5.6, 0.1, 0, 0.28);
  // 齿轮风向标（屋顶）
  b.box(0.07, 1.2, 0.07, '#8a6a48', 0, 7.05, 0);
  b.torus(0.42, 0.08, '#c9a24d', 0, 7.9, 0, 0, 0, 0);
  b.sphere(0.15, '#c9a24d', 0, 7.9, 0, 1, 8);

  // ---- 弹射塔（局部 -20, 14；顶面局部 y=20）----
  const tx = -20;
  const tz = 14;
  const top = 20;
  b.box(5.8, 0.4, 5.8, '#a27b51', tx, top - 0.2, tz);
  b.box(6.1, 0.14, 6.1, '#84623f', tx, top - 0.44, tz);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box(0.4, top - 0.35, 0.4, '#7d5c3e', tx + sx * 2.3, (top - 0.35) / 2, tz + sz * 2.3);
      b.box(0.56, 0.3, 0.56, '#8f8a7b', tx + sx * 2.3, 0.15, tz + sz * 2.3);
    }
  }
  for (const lvl of [5, 10, 15]) {
    for (const sz of [-1, 1]) {
      b.box(4.6, 0.16, 0.16, '#6f5338', tx, lvl, tz + sz * 2.3);
      b.box(0.16, 0.16, 4.6, '#6f5338', tx + sz * 2.3, lvl, tz);
    }
  }
  // 斜撑
  for (const sz of [-1, 1]) {
    b.box(0.16, 15.2, 0.16, '#6b5036', tx, 9, tz + sz * 2.3, 0, 0, 0.6);
    b.box(0.16, 15.2, 0.16, '#6b5036', tx, 14.5, tz + sz * 2.3, 0, 0, -0.6);
  }
  // 平台栏杆（西、北、南三面，东侧留起飞口）
  const railY = top + 0.52;
  b.box(0.12, 0.9, 5.5, '#7d5c3e', tx - 2.72, railY, tz);
  b.box(5.6, 0.12, 0.12, '#8a6642', tx, railY + 0.48, tz - 2.75);
  b.box(5.6, 0.12, 0.12, '#8a6642', tx, railY + 0.48, tz + 2.75);
  b.box(5.6, 0.1, 0.1, '#8a6642', tx, railY, tz - 2.75);
  b.box(5.6, 0.1, 0.1, '#8a6642', tx, railY, tz + 2.75);
  // 顶棚与布篷
  for (const sz of [-1, 1]) b.box(0.2, 3.2, 0.2, '#7b5b3c', tx - 2.4, top + 1.6, tz + sz * 2.4);
  b.box(0.2, 3.2, 0.2, '#7b5b3c', tx + 2.2, top + 1.6, tz - 2.4);
  b.box(0.2, 3.2, 0.2, '#7b5b3c', tx + 2.2, top + 1.6, tz + 2.4);
  addGableAlongX(b, 5.4, 6.0, 1.25, '#f2e6cc', tx - 0.05, top + 3.15, tz);
  b.box(5.5, 0.16, 0.2, '#c65b3e', tx - 0.05, top + 4.44, tz);
  // 弹射轨道板（朝东）
  b.box(3.4, 0.1, 0.5, '#c9a24d', tx + 0.5, top + 0.07, tz, 0, 0, 0);
  b.box(1.3, 0.07, 0.3, '#c65b3e', tx + 3.0, top + 0.12, tz);
  // 风向袋
  b.cyl(0.05, 0.06, 2.6, '#8a6a48', tx + 2.4, top + 2.4, tz + 2.3, 0, 0, 0, 6);
  b.cone(0.2, 0.9, '#e8883f', tx + 2.65, top + 3.38, tz + 2.3, 0, -Math.PI / 2 - 0.25, 8);
  b.cyl(0.13, 0.2, 0.26, '#f6ecd4', tx + 3.15, top + 3.18, tz + 2.3, 0, 0, -Math.PI / 2 - 0.25, 8);
  // 塔下工具堆
  b.box(0.8, 0.7, 0.8, '#a67b4e', tx - 3.6, 0.35, tz + 3.4, 0.4);
  b.cyl(0.3, 0.34, 0.8, '#7d5e42', tx - 4.5, 0.4, tz + 2.7, 0, 0, 0, 10);

  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);

  // 坡道（与物理面 RAMP_WORKSHOP 对齐；用独立网格，rotation order YXZ）
  const r = RAMP_WORKSHOP;
  const ldx = r.bx - r.ax;
  const ldz = r.bz - r.az;
  const horiz = Math.hypot(ldx, ldz);
  const rise = r.yb - r.ya;
  const len3 = Math.hypot(horiz, rise);
  const yaw = Math.atan2(ldx, ldz);
  const pitch = -Math.atan2(rise, horiz);
  const rampMat = toon('#a17b51');
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.3, len3), rampMat);
  ramp.position.set((r.ax + r.bx) / 2 - cx, (r.ya + r.yb) / 2 - base - 0.13, (r.az + r.bz) / 2 - cz);
  ramp.rotation.order = 'YXZ';
  ramp.rotation.y = yaw;
  ramp.rotation.x = pitch;
  ramp.castShadow = true;
  ramp.receiveShadow = true;
  g.add(ramp);
  // 坡道栏杆与支撑
  const rb = new GeoBatch();
  const dirX = ldx / horiz;
  const dirZ = ldz / horiz;
  const nx = -dirZ;
  const nz = dirX;
  for (let t = 0.14; t <= 0.97; t += 0.115) {
    const x = r.ax + ldx * t - cx;
    const z = r.az + ldz * t - cz;
    const y = r.ya + rise * t - base;
    for (const side of [-1, 1]) {
      rb.box(0.1, 0.85, 0.1, '#7b5b3c', x + nx * side * 1.38, y + 0.4, z + nz * side * 1.38);
    }
    if (t > 0.25) {
      rb.box(0.2, y - 0.4, 0.2, '#6b5036', x, (y - 0.4) / 2, z);
      rb.box(0.16, 1.4, 0.16, '#6b5036', x + nx * 1.1, (y - 0.4) / 2, z + nz * 1.1);
    }
    // 草垛/木桩点缀
  }
  // 扶手（沿坡道方向：用与坡道同旋转的独立盒）
  const railMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len3), toon('#8a6642'));
  for (const side of [-1, 1]) {
    const rail = railMesh.clone();
    rail.position.set(
      (r.ax + r.bx) / 2 - cx + nx * side * 1.38,
      (r.ya + r.yb) / 2 - base + 0.82,
      (r.az + r.bz) / 2 - cz + nz * side * 1.38,
    );
    rail.rotation.order = 'YXZ';
    rail.rotation.y = yaw;
    rail.rotation.x = pitch;
    rail.castShadow = true;
    g.add(rail);
  }
  const rbMesh = rb.build(toonVertexMaterial, true);
  if (rbMesh) g.add(rbMesh);

  addSign(g, '机修间', {
    pos: [2.7, 4.42, 3.68],
    size: [2.9, 1.05],
    ry: 0.06,
    opts: { wood: true, bg: '#ebd8b2', fg: '#3b3228', border: '#70502f' },
  });
  addSign(g, '弹射台', {
    pos: [-20, top + 1.35, 11.2],
    size: [1.9, 0.78],
    opts: { bg: '#f1e2bf', fg: '#b8452f', border: '#b8452f' },
  });
  // 坡道入口小牌
  addSign(g.parent ?? g, '弹射台 →', {
    pos: [cx + 22.2, base + 1.5, cz + 34.4],
    size: [2.1, 0.85],
    ry: -0.45,
    opts: { bg: '#f1e2bf', fg: '#3b3228', border: '#7a5a3a' },
  });

  // 碰撞体
  ctx.addCollider(cx, cz + 0.3, 6.4);
  ctx.addCollider(cx - 6.8, cz + 14.6, 1.3);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) ctx.addCollider(cx + tx + sx * 2.3, cz + tz + sz * 2.3, 0.46);
  ctx.addCollider(cx - 3.2, cz + 12.6, 0.8);
}

/* ------------------------------- 铁皮铺 ------------------------------- */

export function buildTinShop(ctx: PropContext): void {
  const hf = ctx.hf;
  const cx = -288;
  const cz = 219;
  const g = new THREE.Group();
  g.name = 'landmark-tinshop';
  g.position.set(cx, hf.getHeight(cx, cz), cz);
  ctx.group.add(g);
  const b = new GeoBatch();

  addHouseBody(b, 7.5, 3.0, 5.6, 0, '#d6bd90', '#76918d', { roofHeight: 2.05, overhang: 0.58, stoneBase: 0.45 });
  // 拼补墙板
  b.box(1.7, 1.25, 0.08, '#b96b4a', -2.2, 2.05, 2.86);
  b.box(1.4, 1.0, 0.08, '#e9d8b4', 2.25, 2.15, 2.86);
  b.box(1.2, 1.0, 0.08, '#6f948e', -3.76, 1.8, 0.5, Math.PI / 2);
  b.box(1.5, 0.7, 0.08, '#c9a25a', 0.2, 2.7, 2.87);
  // 波浪铁皮檐
  for (let i = 0; i < 6; i++) {
    b.box(1.42, 0.06, 5.3, i % 2 === 0 ? '#7a9b95' : '#8ea9a1', -3.05 + i * 1.22, 3.72 + (i % 2) * 0.04, 5.5 - 0.65, 0, 0.06);
  }
  // 遮阳篷条纹
  for (let i = 0; i < 5; i++) {
    b.box(1.44, 0.08, 2.7, i % 2 === 0 ? '#d9bf87' : '#c96b45', -2.9 + i * 1.45, 3.25, 4.65, 0, 0.24, 0);
  }
  for (const px of [-3.5, 3.5]) b.box(0.16, 3.25, 0.16, '#7d5c3e', px, 1.63, 5.6);
  // 门与窗
  b.box(1.15, 2.0, 0.12, '#5d817c', -1.55, 1.4, 2.86);
  b.box(1.35, 0.14, 0.16, '#48635f', -1.55, 2.46, 2.86);
  addWindow(b, ctx, g, 1.55, 2.0, 2.85, 1.35, 1.15, { frame: '#a8583d', glass: '#7899ae' });
  addWindow(b, ctx, g, 3.8, 1.95, 0, 1.15, 1.15, { ry: Math.PI / 2, frame: '#a8583d' });
  // 柜台（世界 -284.5, 227.2 → 局部 3.5, 8.2）
  b.box(2.0, 0.12, 0.95, '#c39b64', 3.2, 0.96, 7.7);
  b.box(0.15, 0.92, 0.8, '#7d5c3e', 2.45, 0.48, 7.7);
  b.box(0.15, 0.92, 0.8, '#7d5c3e', 3.95, 0.48, 7.7);
  b.cyl(0.16, 0.16, 0.16, '#c9a24d', 2.7, 1.1, 7.65, 0, 0, 0, 10);
  b.cyl(0.12, 0.12, 0.22, '#6f948e', 3.1, 1.13, 7.72, 0, 0, 0, 10);
  b.box(0.46, 0.1, 0.36, '#d9c08a', 3.7, 1.07, 7.62, 0.3);
  b.torus(0.16, 0.05, '#e0b24c', 3.75, 1.2, 7.66, Math.PI / 2, 0, 0);
  // 罐子塔
  const cans: Array<[number, number, string]> = [
    [0, 0.35, '#b96b4a'],
    [0.05, 1.0, '#6f948e'],
    [-0.04, 1.6, '#d9b25a'],
    [0.03, 2.1, '#c9c0a8'],
  ];
  for (const [ox, y, col] of cans) {
    b.cyl(0.32 - y * 0.04, 0.34 - y * 0.04, 0.62, col, -5.3 + ox, y, 5.4, 0, 0, 0, 12);
    b.cyl(0.34 - y * 0.04, 0.34 - y * 0.04, 0.06, '#7a5a3b', -5.3 + ox, y + 0.28, 5.4, 0, 0, 0, 12);
  }
  // 小罐子堆与木桶
  b.cyl(0.42, 0.46, 0.9, '#8a6a48', 4.9, 0.45, 4.1, 0, 0, 0, 12);
  b.cyl(0.48, 0.48, 0.1, '#5f4735', 4.9, 0.7, 4.1, 0, 0, 0, 12);
  for (let i = 0; i < 4; i++) {
    b.cyl(0.14, 0.14, 0.3, ['#c96b45', '#6f948e', '#d9b25a', '#c9c0a8'][i]!, -3.0 + i * 0.32, 0.15, 6.3, 0, 0, 0, 10);
  }
  // 风铃架
  b.box(3.4, 0.09, 0.09, '#7a5a3b', 2.6, 2.55, 5.75);
  for (let i = 0; i < 6; i++) {
    const x = 1.15 + i * 0.58;
    b.box(0.025, 0.35 + (i % 2) * 0.12, 0.025, '#e6d3a8', x, 2.38 - (i % 2) * 0.06, 5.75);
    b.cyl(0.07, 0.07, 0.18, ['#d9b25a', '#c96b45', '#6f948e'][i % 3]!, x, 2.1 - (i % 2) * 0.12, 5.75, 0, 0, 0, 8);
  }

  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);

  addSign(g, '铁皮铺', {
    pos: [0, 3.95, 3.8],
    size: [3.0, 1.1],
    rz: -0.035,
    opts: { wood: true, bg: '#ebd8b2', fg: '#3b3228', border: '#70502f' },
  });

  ctx.addCollider(cx, cz + 0.2, 5.6);
  ctx.addCollider(cx + 3.2, cz + 7.7, 1.25);
  ctx.addCollider(cx - 5.3, cz + 5.4, 0.8);
  ctx.addCollider(cx + 4.9, cz + 4.1, 0.75);
}

/* ------------------------------- 湖畔站 ------------------------------- */

export function buildStation(ctx: PropContext): void {
  const hf = ctx.hf;
  const cx = -20;
  const cz = 245.5;
  const ground = hf.getHeight(cx, cz);
  const topY = 5.35;
  const g = new THREE.Group();
  g.name = 'landmark-station';
  g.position.set(cx, topY, cz);
  ctx.group.add(g);
  const b = new GeoBatch();
  const deckY = 0; // 站台顶面（局部）
  void ground;

  // 站台木面与桩
  b.box(27, 0.44, 4.4, '#a98358', 0, deckY - 0.22, 0);
  for (let i = -6; i <= 6; i++) {
    b.box(0.045, 0.02, 4.4, '#886643', i * 2.05, deckY + 0.005, 0);
  }
  b.box(27.2, 0.16, 0.18, '#7d5c3e', 0, deckY - 0.1, 2.24);
  b.box(27.2, 0.16, 0.18, '#7d5c3e', 0, deckY - 0.1, -2.24);
  for (const px of [-12, -6, 0, 6, 12]) {
    for (const pz of [-1.8, 1.8]) {
      b.box(0.36, 13.5, 0.36, '#6f543a', px, deckY - 6.8, pz);
    }
    b.box(0.22, 0.22, 3.8, '#5f4631', px, deckY - 0.9, 0);
  }

  // 雨棚
  const postXs = [-9.5, -3.5, 3.5, 9.5];
  for (const px of postXs) {
    for (const pz of [-1.72, 1.72]) {
      b.box(0.17, 2.9, 0.17, '#7a5a3b', px, deckY + 1.45, pz);
      b.box(0.3, 0.18, 0.3, '#958b79', px, deckY + 0.09, pz);
    }
    b.box(0.12, 0.14, 3.9, '#7a5a3b', px, deckY + 2.92, 0);
  }
  b.box(20.4, 0.16, 0.16, '#7a5a3b', 0, deckY + 2.92, -1.72);
  b.box(20.4, 0.16, 0.16, '#7a5a3b', 0, deckY + 2.92, 1.72);
  addGableAlongX(b, 20.8, 4.65, 1.12, '#5f8e86', 0, deckY + 3.03, 0);
  b.box(20.9, 0.14, 0.22, '#4b736d', 0, deckY + 4.15, 0);

  // 长椅与行李车
  addBench(b, -2.2, deckY, -1.25, 0);
  b.box(1.4, 0.14, 0.8, '#9a734c', 3.3, deckY + 0.5, 1.2);
  b.box(1.3, 0.55, 0.7, '#c9a26e', 3.3, deckY + 0.22, 1.2);
  b.cyl(0.12, 0.12, 0.9, '#5f4631', 2.9, deckY + 0.62, 1.2, 0, Math.PI / 2, 0, 8);

  // 货棚（世界 -32.5, 244.9 → 局部 -12.5, -0.6）
  const sx = -12.5;
  const sz = -0.6;
  b.box(2.2, 0.12, 1.3, '#8c6a46', sx, deckY + 0.82, sz);
  b.box(0.14, 0.8, 1.1, '#6c5036', sx - 0.95, deckY + 0.4, sz);
  b.box(0.14, 0.8, 1.1, '#6c5036', sx + 0.95, deckY + 0.4, sz);
  b.box(0.7, 0.5, 0.6, '#c9a26e', sx - 0.5, deckY + 1.14, sz, 0.2);
  b.box(0.55, 0.42, 0.5, '#d9b98a', sx + 0.45, deckY + 1.1, sz - 0.1, -0.15);
  b.box(0.5, 0.05, 0.5, '#c14a37', sx + 0.45, deckY + 1.24, sz - 0.1, -0.15);
  for (const px of [-13.7, -11.3]) for (const pz of [-1.25, 0.05]) {
    b.box(0.12, 2.0, 0.12, '#7a5a3b', px, deckY + 1.0, pz);
  }
  for (let i = 0; i < 4; i++) {
    b.box(2.6, 0.06, 0.86, i % 2 === 0 ? '#7a9b95' : '#8aa7a0', sx, deckY + 2.0 + (i % 2) * 0.03, -1.3 + i * 0.64, 0, 0.1);
  }

  // 北侧时刻表告示牌（面向进站方向 -z）
  b.box(0.1, 1.55, 0.1, '#7a5a3b', 2.5, deckY + 0.78, -1.75);
  b.box(0.1, 1.55, 0.1, '#7a5a3b', 4.1, deckY + 0.78, -1.75);
  b.box(1.85, 1.15, 0.1, '#5c4631', 3.3, deckY + 1.62, -1.75);

  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);

  addSign(g, '湖畔站', {
    pos: [0, deckY + 2.56, 2.35],
    size: [3.0, 0.95],
    ry: Math.PI,
    opts: { sub: 'LAKESIDE STOP', bg: '#f2e4c0', fg: '#3b3228', border: '#4f7a72' },
  });
  addSign(g, '列车时刻', {
    pos: [3.3, deckY + 1.62, -1.815],
    size: [1.65, 0.98],
    ry: Math.PI,
    opts: { bg: '#384e49', fg: '#f3ecd8', border: '#c9a24d', fontSize: 56, sub: '镜湖慢车 · 约半分钟一班' },
  });
  addSign(g, '慢车 · 湖畔站 ⇄ 观湖折返', {
    pos: [3.3, deckY + 0.84, -1.82],
    size: [1.95, 0.46],
    ry: Math.PI,
    opts: { bg: '#f1e3c8', fg: '#7c3a2a', border: '#b34f38', fontSize: 68, width: 640, height: 160, radius: 12 },
  });

  // 碰撞体（货棚与雨棚柱）
  ctx.addCollider(cx + sx, cz + sz, 1.3);
  for (const px of postXs) for (const pz of [-1.72, 1.72]) ctx.addCollider(cx + px, cz + pz, 0.24);
  ctx.addCollider(cx + 3.3, cz + 1.2, 0.9);
}

/* ------------------------------- 汽笛学堂 ------------------------------- */

export function buildSchool(ctx: PropContext): void {
  const hf = ctx.hf;
  const cx = 126;
  const cz = -148;
  const g = new THREE.Group();
  g.name = 'landmark-school';
  g.position.set(cx, hf.getHeight(cx, cz), cz);
  ctx.group.add(g);
  const b = new GeoBatch();

  addHouseBody(b, 10, 3.5, 6.5, 0, '#f0e2c2', '#c14f38', { roofHeight: 2.55, overhang: 0.68, stoneBase: 0.5 });
  // 门
  b.box(1.35, 2.25, 0.14, '#7c5435', 0, 1.62, 3.28);
  b.box(1.6, 0.18, 0.2, '#5f412b', 0, 2.82, 3.28);
  b.cyl(0.25, 0.25, 0.16, '#7397b2', 0, 1.98, 3.37, Math.PI / 2, 0, 0, 12);
  b.torus(0.27, 0.05, '#e3d3b0', 0, 1.98, 3.34, 0, 0, 0);
  // 窗
  for (const wx of [-3.35, 3.35]) {
    addWindow(b, ctx, g, wx, 2.2, 3.28, 1.25, 1.35, { frame: '#4f7a58' });
    addFlowerBox(b, wx, 1.26, 3.5, 1.4);
  }
  addWindow(b, ctx, g, -5.06, 2.2, 0, 1.15, 1.3, { ry: -Math.PI / 2, frame: '#4f7a58' });
  addWindow(b, ctx, g, 5.06, 2.2, 0, 1.15, 1.3, { ry: Math.PI / 2, frame: '#4f7a58' });

  // 钟楼
  const ty = 6.62;
  for (const sx of [-0.75, 0.75]) for (const sz of [-0.75, 0.75]) {
    b.box(0.2, 2.6, 0.2, '#8a6642', sx, ty + 1.25, sz);
  }
  b.box(2.1, 0.2, 2.1, '#8a6642', 0, ty + 2.5, 0);
  b.box(2.0, 0.16, 2.0, '#7a5a3b', 0, ty, 0);
  b.cone(1.75, 1.55, '#c14f38', 0, ty + 3.35, 0, 0, 0, 4);
  b.cyl(0.05, 0.05, 0.55, '#5c4631', 0, ty + 2.3, 0, 0, 0, 0, 6);
  b.cyl(0.2, 0.34, 0.46, '#d9b25a', 0, ty + 1.9, 0, 0, 0, 0, 12);
  b.sphere(0.15, '#e0b24c', 0, ty + 1.62, 0, [1, 0.6, 1], 8);
  b.box(0.08, 0.5, 0.08, '#5c4631', 0, ty + 1.75, 0.4);

  // 屋前黑板画架（局部 5.5, 7.5）
  b.box(0.1, 1.55, 0.1, '#7a5a3b', 6.0, 0.78, 7.8, 0, 0, -0.16);
  b.box(0.1, 1.55, 0.1, '#7a5a3b', 6.9, 0.78, 7.8, 0, 0, 0.16);
  b.box(1.35, 1.0, 0.08, '#3e544b', 6.45, 1.36, 7.62, 0, -0.15, 0);
  b.box(1.4, 0.08, 0.2, '#8a6642', 6.45, 0.86, 7.76, 0, -0.15, 0);
  // 粉笔与板擦
  b.box(0.18, 0.05, 0.07, '#fff6e3', 6.1, 0.93, 7.8, 0.4);
  b.box(0.14, 0.07, 0.09, '#c14f38', 6.8, 0.95, 7.78, -0.2);

  // 草场边旗桶
  b.cyl(0.26, 0.22, 0.5, '#7a9b95', 7.6, 0.25, 8.6, 0, 0, 0, 10);
  b.box(0.04, 1.2, 0.04, '#8a6642', 7.65, 0.9, 8.55, 0, 0, 0.15);

  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);

  addSign(g, '汽笛学堂', {
    pos: [0, 3.72, 3.56],
    size: [3.2, 1.05],
    opts: { sub: 'QILAN SCHOOL', bg: '#f3e5c3', fg: '#3b3228', border: '#4f7a58' },
  });
  addSign(g.parent ?? g, '大草场 →', {
    pos: [cx + 6.45, hf.getHeight(cx, cz) + 1.38, cz + 7.56],
    size: [1.2, 0.82],
    rx: -0.15,
    opts: { bg: '#3e544b', fg: '#f3ecd8', border: '#c9a24d', fontSize: 62 },
  });

  ctx.addCollider(cx, cz + 0.2, 6.6);
}

/* ------------------------------- 风车坡 ------------------------------- */

export function buildWindmill(ctx: PropContext): { sails: THREE.Group } {
  const hf = ctx.hf;
  const cx = 340;
  const cz = 70;
  const base = hf.getHeight(cx, cz);
  const g = new THREE.Group();
  g.name = 'landmark-windmill';
  g.position.set(cx, base, cz);
  ctx.group.add(g);
  const b = new GeoBatch();

  // 风车主体（世界 346,56 → 局部 6,-14）
  const wx = 6;
  const wz = -14;
  b.cyl(3.0, 3.45, 3.2, '#cdbb96', wx, 1.6, wz, 0, 0, 0, 16);
  b.cyl(3.55, 3.7, 0.32, '#9a9384', wx, 0.16, wz, 0, 0, 0, 16);
  b.cyl(2.45, 2.95, 3.7, '#ead9b8', wx, 5.0, wz, 0, 0, 0, 16);
  b.torus(2.96, 0.11, '#8a6642', wx, 3.22, wz, Math.PI / 2, 0, 0);
  b.torus(2.46, 0.1, '#8a6642', wx, 6.85, wz, Math.PI / 2, 0, 0);
  // 木梁竖条
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.box(0.16, 3.6, 0.16, '#8a6642', wx + Math.cos(a) * 2.72, 5.0, wz + Math.sin(a) * 2.72, -a);
  }
  // 屋顶
  b.cone(3.35, 3.0, '#b6543a', wx, 8.35, wz, 0, 0, 14);
  b.sphere(0.3, '#8a6642', wx, 9.95, wz, 1, 8);
  b.box(0.07, 1.1, 0.07, '#6b5036', wx, 10.5, wz);
  // 门与小窗
  b.box(1.15, 1.95, 0.24, '#744c31', wx, 1.25, wz + 3.1);
  b.torus(0.56, 0.07, '#8a6642', wx, 1.25, wz + 3.22, 0, 0, 0, Math.PI);
  const gw = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), ctx.windowGlowMat);
  gw.position.set(wx, 4.75, wz + 2.86);
  gw.rotation.x = -0.12;
  g.add(gw);
  b.torus(0.46, 0.08, '#8a6642', wx, 4.75, wz + 2.87, 0, 0, 0);
  b.cyl(0.4, 0.4, 0.1, '#7397b2', wx, 4.75, wz + 2.8, Math.PI / 2, 0, 0, 14);

  // 草垛与木箱
  b.cyl(0.7, 0.7, 1.0, '#d9bd72', 1.2, 0.5, -10.2, 0, 0, 0, 12);
  b.cyl(0.72, 0.72, 0.12, '#b99a54', 1.2, 0.92, -10.2, 0, 0, 0, 12);
  b.box(0.9, 0.8, 0.9, '#a67b4e', 1.5, 0.4, -8.4, 0.3);
  b.box(0.5, 0.6, 0.6, '#c9a26e', 0.7, 0.3, -8.9, -0.2);

  // 观景台（世界 350,88 → 局部 10,18）
  const dx = 10;
  const dz = 18;
  b.box(3.6, 0.12, 3.0, '#ad8657', dx, 0.06, dz);
  for (let i = -1; i <= 1; i++) b.box(0.05, 0.02, 3.0, '#8a6642', dx + i * 1.1, 0.13, dz);
  for (const px of [-1.75, 1.75]) for (const pz of [-1.45, 1.45]) {
    b.box(0.12, 0.95, 0.12, '#8a6642', dx + px, 0.5, dz + pz);
  }
  b.box(3.65, 0.1, 0.12, '#a27b51', dx, 0.95, dz + 1.45);
  b.box(3.65, 0.1, 0.12, '#a27b51', dx, 0.5, dz + 1.45);
  b.box(0.12, 0.1, 2.95, '#a27b51', dx + 1.78, 0.95, dz);
  b.box(0.12, 0.1, 2.95, '#a27b51', dx + 1.78, 0.5, dz);
  // 望远镜
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    b.cyl(0.035, 0.045, 1.15, '#6c5036', dx + Math.cos(a) * 0.26, 0.62, dz - 0.6 + Math.sin(a) * 0.26, Math.sin(a) * 0.32, -Math.cos(a) * 0.32, 0, 6);
  }
  b.cyl(0.11, 0.16, 1.0, '#b8863c', dx + 0.05, 1.28, dz - 0.7, 1.1, 0.25, 0, 10);
  b.cyl(0.14, 0.12, 0.2, '#8a642d', dx + 0.12, 1.44, dz - 0.45, 1.1, 0.25, 0, 10);

  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);

  // 旋转风车翼
  const sails = new THREE.Group();
  sails.name = 'windmill-sails';
  sails.position.set(wx, 6.55, wz + 3.05);
  for (let k = 0; k < 4; k++) {
    const sb = new GeoBatch();
    sb.box(0.16, 6.3, 0.14, '#7b5b3c', 0, 3.2, 0);
    sb.box(0.1, 5.6, 0.1, '#8a6642', 0.78, 3.5, -0.05);
    sb.box(1.65, 4.55, 0.05, '#f5ead2', 0.86, 3.72, -0.02);
    // 帆布格条
    for (let j = 0; j < 4; j++) sb.box(1.66, 0.07, 0.08, '#7b5b3c', 0.86, 1.75 + j * 1.3, -0.02);
    sb.box(1.66, 0.32, 0.055, '#e0a74f', 0.86, 5.65, -0.02);
    const arm = sb.build(toonVertexMaterial, true);
    const armGroup = new THREE.Group();
    armGroup.rotation.z = (k / 4) * Math.PI * 2;
    if (arm) armGroup.add(arm);
    sails.add(armGroup);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.55, 12), toon('#8a6642'));
  hub.rotation.x = Math.PI / 2;
  hub.castShadow = true;
  sails.add(hub);
  g.add(sails);

  addSign(g.parent ?? g, '风车坡', {
    pos: [cx + 3.2, base + 1.55, cz - 6.3],
    size: [2.2, 0.86],
    ry: Math.PI * 0.88,
    opts: { wood: true, bg: '#ebd8b2', fg: '#3b3228', border: '#70502f' },
  });

  ctx.addCollider(cx + wx, cz + wz, 4.3);
  ctx.addCollider(cx + 1.2, cz - 10.2, 0.85);
  ctx.addCollider(cx + 1.5, cz - 8.4, 0.7);

  return { sails };
}

/* ------------------------------- 松风岭 ------------------------------- */

export function buildRidge(ctx: PropContext): void {
  const hf = ctx.hf;
  const cx = -32;
  const cz = -310;
  const base = hf.getHeight(cx, cz);
  const g = new THREE.Group();
  g.name = 'landmark-ridge';
  g.position.set(cx, base, cz);
  ctx.group.add(g);
  const b = new GeoBatch();

  // 瞭望台（世界 -34,-315 → 局部 -2,-5；顶面局部 0.45）
  const dx = -2;
  const dz = -5;
  const deckTop = 0.45;
  b.box(9.0, 0.38, 7.0, '#a98358', dx, deckTop - 0.19, dz);
  for (let i = -4; i <= 4; i++) b.box(0.045, 0.02, 7.0, '#876746', dx + i * 0.96, deckTop + 0.005, dz);
  // 支撑石墩
  for (const px of [-4.0, 0, 4.0]) for (const pz of [-3.0, 3.0]) {
    b.box(0.55, 2.2, 0.55, '#8e8878', dx + px, -0.8, dz + pz);
  }
  // 栏杆（西/北/东三面，南侧留入口）
  const railY = deckTop + 0.86;
  b.box(0.12, 0.12, 7.0, '#8a6642', dx - 4.45, railY, dz);
  b.box(0.12, 0.12, 7.0, '#8a6642', dx + 4.45, railY, dz);
  b.box(0.12, 0.12, 7.0, '#8a6642', dx - 4.45, deckTop + 0.42, dz);
  b.box(0.12, 0.12, 7.0, '#8a6642', dx + 4.45, deckTop + 0.42, dz);
  b.box(9.0, 0.12, 0.12, '#8a6642', dx, railY, dz - 3.45);
  b.box(9.0, 0.12, 0.12, '#8a6642', dx, deckTop + 0.42, dz - 3.45);
  for (const px of [-4.45, 4.45]) for (let i = -3; i <= 3; i++) {
    b.box(0.12, 0.92, 0.12, '#8a6642', dx + px, deckTop + 0.42, dz + i * 1.12);
  }
  for (const px of [-4.45, -2.2, 0, 2.2, 4.45]) b.box(0.12, 0.92, 0.12, '#8a6642', dx + px, deckTop + 0.42, dz - 3.45);
  // 南侧半栏（中间留 2.4m 入口）
  for (const px of [-4.45, -3.2, 3.2, 4.45]) b.box(0.12, 0.92, 0.12, '#8a6642', dx + px, deckTop + 0.42, dz + 3.45);
  b.box(1.6, 0.12, 0.12, '#8a6642', dx - 3.6, railY, dz + 3.45);
  b.box(1.6, 0.12, 0.12, '#8a6642', dx + 3.6, railY, dz + 3.45);

  // 信箱（局部 -4.8,-5.5）
  b.box(0.18, 1.15, 0.18, '#7a5a3b', -4.8, deckTop + 0.57, -5.5);
  b.box(0.78, 0.5, 0.56, '#d9b98a', -4.8, deckTop + 1.38, -5.5);
  b.box(0.82, 0.07, 0.6, '#c7a06a', -4.8, deckTop + 1.65, -5.5);
  b.box(0.5, 0.075, 0.06, '#3f3026', -4.8, deckTop + 1.45, -5.2);
  b.box(0.5, 0.075, 0.06, '#3f3026', -4.8, deckTop + 1.45, -5.8);
  b.box(0.1, 0.54, 0.035, '#c14a37', -4.3, deckTop + 1.58, -5.48);
  b.box(0.26, 0.18, 0.035, '#c14a37', -4.3, deckTop + 1.84, -5.48);

  // 石灯笼
  const lx = 1.5;
  const lz = -1.6;
  b.box(0.8, 0.25, 0.8, '#9a9588', lx, 0.14, lz);
  b.cyl(0.2, 0.26, 1.0, '#a9a394', lx, 0.76, lz, 0, 0, 0, 8);
  b.box(0.62, 0.2, 0.62, '#9a9588', lx, 1.36, lz);
  const sgw = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), ctx.windowGlowMat);
  sgw.position.set(lx, 1.66, lz);
  g.add(sgw);
  b.box(0.14, 0.45, 0.14, '#8b8678', lx - 0.22, 1.66, lz - 0.22);
  b.box(0.14, 0.45, 0.14, '#8b8678', lx + 0.22, 1.66, lz - 0.22);
  b.box(0.14, 0.45, 0.14, '#8b8678', lx - 0.22, 1.66, lz + 0.22);
  b.box(0.14, 0.45, 0.14, '#8b8678', lx + 0.22, 1.66, lz + 0.22);
  b.cone(0.62, 0.55, '#8e8878', lx, 2.18, lz, 0, 0, 4);
  b.sphere(0.12, '#8e8878', lx, 2.5, lz, 1, 6);

  // 入口木牌
  b.box(0.14, 2.2, 0.14, '#7a5a3b', 3.4, 1.1, 0.4);
  b.box(0.22, 0.2, 0.22, '#8f8a7b', 3.4, 0.1, 0.4);
  // 入口旁长椅
  addBench(b, 4.8, 0.05, -1.8, -0.5);

  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);

  addSign(g.parent ?? g, '松风岭', {
    pos: [cx + 3.4, base + 1.95, cz + 0.55],
    size: [2.2, 0.86],
    ry: Math.PI,
    opts: { wood: true, bg: '#ebd8b2', fg: '#3b3228', border: '#70502f' },
  });
  addSign(g.parent ?? g, '瞭望台信箱', {
    pos: [cx - 4.8, base + deckTop + 1.35, cz - 5.79],
    size: [0.64, 0.25],
    ry: Math.PI,
    opts: { bg: '#f6e8c8', fg: '#7a4b35', border: '#b8452f', fontSize: 56, radius: 12 },
  });

  ctx.addCollider(cx - 4.8, cz - 5.5, 0.65);
  ctx.addCollider(cx + 1.5, cz - 1.6, 0.5);
  ctx.addCollider(cx + 3.4, cz + 0.4, 0.25);
}

/* --------------------------- 起飞台 / 挂灯点 / 圈 --------------------------- */

const HOOK_TEXT: Record<string, { sign?: string; style: 'station' | 'porch' | 'flag' | 'windmill' }> = {
  hook_post: { style: 'porch' },
  hook_station: { style: 'station' },
  hook_school: { style: 'flag' },
  hook_windmill: { style: 'windmill' },
};

export interface HookVisual {
  id: string;
  glassMat: THREE.MeshToonMaterial;
  glow: THREE.Sprite;
  light: THREE.PointLight;
  lit: boolean;
}

export function buildHook(ctx: PropContext, anchorId: string): HookVisual {
  const spec = HOOK_TEXT[anchorId];
  if (!spec) throw new Error(`unknown hook ${anchorId}`);
  const a = getAnchor(anchorId);
  const baseY = getSurfaceHeightAt(a.x, a.z, 9999, 9999) ?? ctx.hf.getHeight(a.x, a.z);
  const g = new THREE.Group();
  g.name = `hook-${anchorId}`;
  g.position.set(a.x, baseY, a.z);
  ctx.group.add(g);
  const b = new GeoBatch();
  const specSizes: Record<typeof spec.style, { postH: number; armLen: number }> = {
    station: { postH: 3.55, armLen: 0.95 },
    flag: { postH: 6.2, armLen: 0.9 },
    porch: { postH: 2.8, armLen: 0.7 },
    windmill: { postH: 2.75, armLen: 0.75 },
  };
  const { postH, armLen } = specSizes[spec.style];
  const armSide = 1;
  const postColor = spec.style === 'flag' ? '#e9dfc6' : '#7a5a3b';
  b.box(0.17, postH, 0.17, postColor, 0, postH / 2, 0);
  if (spec.style !== 'flag') {
    b.box(0.36, 0.22, 0.36, '#948b7a', 0, 0.11, 0);
  } else {
    b.cyl(0.22, 0.32, 0.2, '#948b7a', 0, 0.1, 0, 0, 0, 0, 10);
    b.sphere(0.12, '#d9b25a', 0, postH + 0.1, 0);
    // 旗
    b.box(1.75, 1.05, 0.045, '#c9533b', armSide * 0.95, postH - 0.85, 0);
    b.box(0.62, 0.62, 0.052, '#f4e4c0', armSide * 0.95, postH - 0.85, 0, 0, 0, Math.PI / 4);
  }
  const armY = postH - 0.25;
  b.box(armLen + 0.1, 0.12, 0.12, '#6f5238', armSide * (armLen / 2), armY, 0);
  b.box(0.07, 0.4, 0.07, '#6f5238', armSide * (armLen - 0.06), armY - 0.12, 0, 0, 0, 0.6);
  const lx = armSide * armLen;
  const ly = armY - 0.62;
  // 灯笼吊绳与金属架
  b.box(0.035, 0.35, 0.035, '#4d3a28', lx, armY - 0.2, 0);
  b.box(0.34, 0.07, 0.34, '#4d3a28', lx, ly + 0.26, 0);
  b.cone(0.28, 0.22, '#4d3a28', lx, ly + 0.38, 0, 0, 0, 4);
  b.box(0.36, 0.07, 0.36, '#4d3a28', lx, ly - 0.23, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.box(0.05, 0.46, 0.05, '#4d3a28', lx + sx * 0.155, ly, sz * 0.155);
  }
  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);

  // 玻璃灯罩（每盏灯独立材质以便点亮）
  const glassMat = new THREE.MeshToonMaterial({
    color: new THREE.Color('#77705f'),
    emissive: new THREE.Color('#ffb347'),
    emissiveIntensity: 0.04,
    gradientMap: (toon('#ffffff') as THREE.MeshToonMaterial).gradientMap,
  });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.4, 0.28), glassMat);
  glass.position.set(lx, ly, 0);
  g.add(glass);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: ctx.lampGlowTexture,
      color: 0xffc56b,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  glow.position.set(lx, ly, 0);
  glow.scale.setScalar(2.2);
  glow.visible = false;
  g.add(glow);

  const light = new THREE.PointLight(0xffc56b, 0, 20, 2);
  light.position.set(lx, ly + 0.15, 0.15);
  light.visible = false;
  g.add(light);

  if (spec.style === 'station') {
    addSign(g, '湖畔站', {
      pos: [0, 1.95, 0.12],
      size: [0.85, 2.4],
      opts: { vertical: true, bg: '#f2e4c0', fg: '#3b3228', border: '#4f7a72', width: 256, height: 640, fontSize: 150 },
    });
    addSign(g, '湖畔站', {
      pos: [0, 1.95, -0.12],
      size: [0.85, 2.4],
      ry: Math.PI,
      opts: { vertical: true, bg: '#f2e4c0', fg: '#3b3228', border: '#4f7a72', width: 256, height: 640, fontSize: 150 },
    });
  }
  ctx.addCollider(a.x, a.z, spec.style === 'flag' ? 0.32 : 0.26);
  return { id: anchorId, glassMat, glow, light, lit: false };
}

export function buildLaunchPad(ctx: PropContext, anchorId: string): void {
  const a = getAnchor(anchorId);
  if (anchorId === 'launch_workshop') return; // 弹射塔已在机修间里建好
  const y = getSurfaceHeightAt(a.x, a.z, 9999, 9999) ?? ctx.hf.getHeight(a.x, a.z);
  const g = new THREE.Group();
  g.name = `launch-${anchorId}`;
  g.position.set(a.x, y, a.z);
  ctx.group.add(g);
  const b = new GeoBatch();
  b.box(3.5, 0.09, 3.5, '#a47e52', 0, 0.045, 0);
  b.box(3.6, 0.1, 0.16, '#7d5c3e', 0, 0.06, 1.72);
  b.box(3.6, 0.1, 0.16, '#7d5c3e', 0, 0.06, -1.72);
  b.box(0.16, 0.1, 3.5, '#7d5c3e', 1.72, 0.06, 0);
  b.box(0.16, 0.1, 3.5, '#7d5c3e', -1.72, 0.06, 0);
  // 小风袋
  b.box(0.07, 3.0, 0.07, '#7a5a3b', -1.55, 1.5, 1.5);
  b.cone(0.2, 0.95, '#e8883f', -1.2, 2.82, 1.5, 0, -Math.PI / 2 - 0.25, 8);
  b.cyl(0.14, 0.2, 0.28, '#f6ecd4', -0.78, 2.66, 1.5, 0, 0, -Math.PI / 2 - 0.25, 8);
  // 起飞方向彩条
  const dir = a.dir ?? [0, 1];
  const ry = Math.atan2(dir[0], dir[1]);
  const colors = ['#c14a37', '#e0a74f', '#5d9c8a', '#f6ecd4'];
  for (let i = 0; i < 4; i++) {
    b.box(0.42, 0.03, 0.9, colors[i]!, Math.sin(ry) * (-0.9 + i * 0.6), 0.1, Math.cos(ry) * (-0.9 + i * 0.6), ry);
  }
  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);
  addSign(g.parent ?? g, '起飞台', {
    pos: [a.x - Math.cos(ry) * 1.7, y + 0.95, a.z + Math.sin(ry) * 1.7],
    size: [1.5, 0.62],
    ry: ry + Math.PI,
    opts: { bg: '#f1e2bf', fg: '#b8452f', border: '#b8452f', fontSize: 72 },
  });
  void localY;
}

/** 粉笔亮圈 + 小彩旗（空投落点）。 */
export function buildRing(ctx: PropContext, anchorId: string): THREE.Group {
  const a = getAnchor(anchorId);
  const radius = a.radius ?? 6.5;
  const y = ctx.hf.getHeight(a.x, a.z);
  const g = new THREE.Group();
  g.name = `ring-${anchorId}`;
  g.position.set(a.x, y, a.z);
  ctx.group.add(g);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfff0a0,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const r1 = new THREE.Mesh(new THREE.RingGeometry(radius - 0.28, radius + 0.2, 56), ringMat);
  r1.rotation.x = -Math.PI / 2;
  r1.position.y = 0.12;
  g.add(r1);
  const r2 = new THREE.Mesh(new THREE.RingGeometry(radius * 0.42 - 0.1, radius * 0.42 + 0.08, 40), ringMat);
  r2.rotation.x = -Math.PI / 2;
  r2.position.y = 0.12;
  g.add(r2);
  // 圈心小花标
  const r3 = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), ringMat);
  r3.rotation.x = -Math.PI / 2;
  r3.position.y = 0.12;
  g.add(r3);

  const b = new GeoBatch();
  const flagCols = ['#c14a37', '#e0a74f', '#5d9c8a', '#f6ecd4'];
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + 0.2;
    const rr = radius + 1.5;
    const px = Math.cos(ang) * rr;
    const pz = Math.sin(ang) * rr;
    const py = ctx.hf.getHeight(a.x + px, a.z + pz) - y;
    b.cyl(0.035, 0.045, 1.35, '#8a6642', px, py + 0.67, pz, 0, 0, 0, 5);
    b.cone(0.23, 0.6, flagCols[i % flagCols.length]!, px + Math.cos(ang + 0.9) * 0.26, py + 1.12, pz + Math.sin(ang + 0.9) * 0.26, 0, Math.PI / 2 + ang + 0.9, 3);
  }
  const mesh = b.build(toonVertexMaterial, true);
  if (mesh) g.add(mesh);
  // 圈边粉笔短划
  const tick = new GeoBatch();
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    tick.box(0.12, 0.03, 1.0, '#fff6d0', Math.cos(ang) * (radius - 0.9), 0.11, Math.sin(ang) * (radius - 0.9), ang + Math.PI / 2);
  }
  const tickMesh = tick.build();
  if (tickMesh) {
    tickMesh.material = ringMat;
    tickMesh.castShadow = false;
    tickMesh.receiveShadow = false;
    g.add(tickMesh);
  }
  return g;
}

/** 邮局彩旗（集章解锁后显示）。 */
export function buildBunting(ctx: PropContext): THREE.Group {
  const g = new THREE.Group();
  g.name = 'post-bunting';
  g.visible = false;
  ctx.group.add(g);
  const b = new GeoBatch();
  const y1 = ctx.hf.getHeight(-124, 68);
  const y2 = ctx.hf.getHeight(-100, 70);
  const p1 = { x: -124, y: y1, z: 68 };
  const p2 = { x: -100, y: y2, z: 70 };
  b.box(0.14, 3.6, 0.14, '#7a5a3b', p1.x, y1 + 1.8, p1.z);
  b.box(0.14, 3.6, 0.14, '#7a5a3b', p2.x, y2 + 1.8, p2.z);
  const cols = ['#c14a37', '#e0a74f', '#5d9c8a', '#f6ecd4', '#7a9b95', '#e8883f'];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = p1.x + (p2.x - p1.x) * t;
    const z = p1.z + (p2.z - p1.z) * t;
    const sag = Math.sin(t * Math.PI) * 0.55;
    const y = y1 + (y2 - y1) * t + 3.45 - sag;
    if (i < n) {
      b.box(0.03, 0.03, Math.hypot(p2.x - p1.x, p2.z - p1.z) / n + 0.05, '#6f5338', x + (p2.x - p1.x) / n / 2, y - 0.03, z + (p2.z - p1.z) / n / 2, Math.atan2(p2.x - p1.x, p2.z - p1.z));
    }
    const c = cols[i % cols.length]!;
    b.cone(0.19, 0.42, c, x, y - 0.25, z, 0, 0, 3);
  }
  const mesh = b.build(toonVertexMaterial, false);
  if (mesh) g.add(mesh);
  return g;
}

import * as THREE from 'three';
import { GeoBatch, toon, toonVertexMaterial } from './materials';

/** 卷耳号：布面滑翔翼，翼尖卷成一对小耳朵，尾带随解锁更换颜色。 */
export class GliderModel {
  readonly group = new THREE.Group();
  private ribbons: THREE.Group[] = [];
  private ribbonMats: THREE.MeshToonMaterial[] = [];
  private time = 0;

  constructor() {
    this.group.name = 'glider-juaner';
    const b = new GeoBatch();

    // 布面机翼（带燕尾的三角翼，前后弦加长以便从后方也能看清翼面）
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.22);
    shape.quadraticCurveTo(1.55, 0.62, 2.52, -0.55);
    shape.lineTo(0.52, -1.04);
    shape.lineTo(0.22, -0.64);
    shape.lineTo(0, -0.82);
    shape.lineTo(-0.22, -0.64);
    shape.lineTo(-0.52, -1.04);
    shape.lineTo(-2.52, -0.55);
    shape.quadraticCurveTo(-1.55, 0.62, 0, 1.22);
    b.extrude(shape, 0.05, '#f7ecd4', { rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0] });

    // 翼面拼布彩条（贴在上表面）
    for (const s of [-1, 1]) {
      b.box(0.24, 0.026, 1.62, '#5d9c8a', s * 0.86, 0.058, -0.12, s * -0.86, 0, 0);
      b.box(0.14, 0.026, 1.05, '#e0a74f', s * 1.72, 0.06, -0.44, s * -0.72, 0, 0);
      b.box(0.22, 0.026, 0.46, '#c9583f', s * 2.18, 0.064, -0.56, s * -0.66, 0, 0);
    }
    b.box(0.24, 0.027, 1.02, '#c9583f', 0, 0.058, 0.5, 0, 0, 0);
    b.box(0.18, 0.027, 0.5, '#e0a74f', 0, 0.058, -0.5, 0, 0, 0);

    // 骨架：龙骨、前缘、横梁
    b.box(0.06, 0.07, 2.08, '#876642', 0, 0.02, 0.22, 0, 0, 0);
    for (const s of [-1, 1]) {
      const x1 = 0;
      const z1 = 1.2;
      const x2 = s * 2.52;
      const z2 = -0.55;
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const len = Math.hypot(x2 - x1, z2 - z1);
      const ry = Math.atan2(x2 - x1, z2 - z1);
      b.box(0.055, 0.065, len, '#7e5f3f', mx, 0.01, mz, ry, 0, 0);
      b.box(0.04, 0.05, len * 0.72, '#937250', s * 1.05, 0.012, -0.42, s * -0.7, 0, 0);
      // 翼尖的卷耳：两段弯折的小角，先向外再向内卷
      b.cone(0.13, 0.56, '#f6ead2', s * 2.46, 0.28, -0.52, 0, -s * 0.72, 8);
      b.cone(0.085, 0.38, '#5d9c8a', s * 2.7, 0.62, -0.52, 0, s * 0.62, 8);
      // A 字操纵杆
      b.box(0.05, 0.58, 0.05, '#7e5f3f', s * 0.27, -0.28, 0.12, 0, 0, -s * 0.25);
    }
    b.box(1.06, 0.055, 0.058, '#7e5f3f', 0, -0.52, 0.12);
    b.box(3.3, 0.05, 0.06, '#876642', 0, -0.005, -0.3, 0, 0, 0);

    const mesh = b.build(toonVertexMaterial, true);
    if (mesh) {
      mesh.castShadow = true;
      this.group.add(mesh);
    }

    // 尾带（两条），可换色
    for (let i = 0; i < 2; i++) {
      const mat = toon('#5d9c8a', { side: THREE.DoubleSide });
      const pivot = new THREE.Group();
      pivot.position.set(i === 0 ? -0.16 : 0.16, 0.0, -1.0);
      const geo = new THREE.PlaneGeometry(0.14, 1.35, 1, 4);
      geo.translate(0, -0.675, 0);
      const strip = new THREE.Mesh(geo, mat);
      strip.renderOrder = 1;
      pivot.add(strip);
      pivot.rotation.x = 1.2;
      this.group.add(pivot);
      this.ribbons.push(pivot);
      this.ribbonMats.push(mat);
    }

    this.group.position.set(0, 2.02, 0);
    this.group.visible = false;
  }

  setRibbonColor(hex: string): void {
    for (const mat of this.ribbonMats) mat.color.set(hex);
  }

  setVisible(v: boolean): void {
    this.group.visible = v;
  }

  /** bank: 转向压坡度 -1..1；pitch: 俯仰 -1..1；speed 用于飘动频率 */
  update(dt: number, bank: number, pitch: number, speed: number, reduceMotion = false): void {
    if (!this.group.visible) return;
    this.time += dt;
    const k = reduceMotion ? 0.4 : 1;
    this.group.rotation.z += (-bank * 0.42 * k - this.group.rotation.z) * Math.min(1, dt * 7);
    this.group.rotation.x += (pitch * 0.16 * k - this.group.rotation.x) * Math.min(1, dt * 6);
    const flutter = 0.25 + (speed / 22) * 0.5;
    for (let i = 0; i < this.ribbons.length; i++) {
      const p = this.ribbons[i]!;
      p.rotation.x = 1.2 + Math.sin(this.time * (4.2 + i) + i * 1.3) * 0.14 * flutter * k;
      p.rotation.z = Math.sin(this.time * (3.1 + i * 0.7) + i) * 0.22 * k - bank * 0.25;
    }
  }
}

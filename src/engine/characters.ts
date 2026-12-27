import * as THREE from 'three';
import type { NpcDef } from '../core/world/blueprint';
import { GeoBatch, toonVertexMaterial } from './materials';

export type AnimState = 'idle' | 'walk' | 'run' | 'air' | 'glide' | 'bike' | 'kart';

export interface AnimParams {
  state: AnimState;
  speed: number;
  turn?: number;
  verticalVel?: number;
  pitch?: number;
  bank?: number;
  carry?: 'package' | 'crate' | 'lamp' | null;
  wave?: boolean;
  cheer?: boolean;
}

export interface CharacterLook {
  coat: string;
  pants: string;
  hair: string;
  skin: string;
  accent: string;
  hat?: 'straw' | 'bucket' | 'none';
  apron?: boolean;
  scarf?: boolean;
  tall?: boolean;
}

export const PLAYER_LOOK: CharacterLook & { isPlayer: true } = {
  coat: '#e7b23e',
  pants: '#5b4638',
  hair: '#6a4630',
  skin: '#f4d2b4',
  accent: '#c14a37',
  isPlayer: true,
};

function meshOf(batch: GeoBatch, name: string): THREE.Mesh {
  const mesh = batch.build(toonVertexMaterial, true);
  if (!mesh) throw new Error(`empty character part: ${name}`);
  mesh.name = name;
  return mesh;
}

function mergePart(name: string, build: (b: GeoBatch) => void): THREE.Mesh {
  const b = new GeoBatch();
  build(b);
  return meshOf(b, name);
}

function dampAngle(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

/** 程序化 Q 版角色：合并网格 + 分层关节 + 全程序化动作。 */
export class CharacterRig {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private head = new THREE.Group();
  private ponytail = new THREE.Group();
  private backpack = new THREE.Group();
  private charmAcorn = new THREE.Group();
  private charmCrane = new THREE.Group();
  private charmStar = new THREE.Group();
  private crateGroup = new THREE.Group();
  private packageGroup = new THREE.Group();
  private lampGroup = new THREE.Group();
  private carry: 'package' | 'crate' | 'lamp' | null = null;
  private phase = 0;
  private idleT = 0;
  private time = 0;
  private tmpTarget = { x: 0, y: 0, z: 0 };
  readonly isPlayer: boolean;
  readonly scale: number;

  constructor(look: CharacterLook, opts: { isPlayer?: boolean } = {}) {
    this.isPlayer = !!opts.isPlayer;
    this.scale = look.tall ? 1.14 : 1;
    this.root.name = opts.isPlayer ? 'player-rig' : 'npc-rig';
    this.root.add(this.body);

    const coat = look.coat;
    const pants = look.pants;
    const skin = look.skin;
    const hair = look.hair;
    const accent = look.accent;

    // 腿
    const legGeoBuild = (b: GeoBatch) => {
      b.box(0.115, 0.3, 0.13, pants, 0, -0.15, 0);
      b.box(0.135, 0.1, 0.23, '#5a4433', 0, -0.35, 0.045);
      b.box(0.145, 0.035, 0.24, '#3f3026', 0, -0.4, 0.045);
    };
    const legMeshR = mergePart('legR', legGeoBuild);
    const legMeshL = mergePart('legL', legGeoBuild);
    this.legL.position.set(-0.115, 0.47, 0);
    this.legR.position.set(0.115, 0.47, 0);
    this.legL.add(legMeshL);
    this.legR.add(legMeshR);
    this.body.add(this.legL, this.legR);

    // 躯干（外套 + 下摆/围裙 + 围巾）
    const torso = mergePart('torso', (b) => {
      b.cyl(0.2, 0.275, 0.46, coat, 0, 0.76, 0, 0, 0, 0, 10);
      if (this.isPlayer) {
        b.cyl(0.255, 0.32, 0.17, '#4e6f9a', 0, 0.54, 0, 0, 0, 0, 10);
      } else {
        b.cyl(0.24, 0.3, 0.16, coat, 0, 0.5, 0, 0, 0, 0, 10);
      }
      // 扣子
      b.sphere(0.026, '#7c5a2a', 0, 0.86, 0.225, [1, 1, 0.5], 6);
      b.sphere(0.026, '#7c5a2a', 0, 0.72, 0.255, [1, 1, 0.5], 6);
      // 领口 / 围巾
      if (this.isPlayer || look.scarf) {
        b.torus(0.155, 0.052, accent, 0, 1.0, 0, Math.PI / 2, 0, 0);
        b.box(0.11, 0.26, 0.05, accent, 0.1, 0.86, 0.2, 0, 0.18, -0.1);
      } else {
        b.torus(0.15, 0.035, accent, 0, 0.99, 0, Math.PI / 2, 0, 0);
      }
      if (look.apron) {
        b.box(0.34, 0.4, 0.035, '#efe2c4', 0, 0.62, 0.245, 0, -0.03, 0);
        b.box(0.3, 0.05, 0.04, accent, 0, 0.44, 0.25);
      }
    });
    torso.position.y = 0;
    this.body.add(torso);

    // 头
    const headMesh = mergePart('head', (b) => {
      b.sphere(0.235, skin, 0, 0.16, 0, 1, 12);
      // 后脑与头顶头发
      b.sphere(0.246, hair, 0, 0.2, -0.055, [1.02, 1.0, 0.98], 12);
      b.add(
        new THREE.SphereGeometry(0.25, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
        hair,
        { pos: [0, 0.2, -0.02], scale: [1.03, 1.0, 1.0] },
      );
      // 刘海
      b.sphere(0.075, hair, -0.115, 0.22, 0.185, [1.1, 0.8, 0.6], 8);
      b.sphere(0.085, hair, 0.0, 0.24, 0.195, [1.15, 0.8, 0.6], 8);
      b.sphere(0.07, hair, 0.12, 0.22, 0.18, [1.05, 0.8, 0.6], 8);
      // 眼睛、腮红、嘴
      b.sphere(0.03, '#33261f', -0.086, 0.15, 0.212, [1, 1.3, 0.45], 8);
      b.sphere(0.03, '#33261f', 0.086, 0.15, 0.212, [1, 1.3, 0.45], 8);
      b.sphere(0.012, '#fff7ea', -0.077, 0.168, 0.227, [1, 1, 0.5], 6);
      b.sphere(0.012, '#fff7ea', 0.095, 0.168, 0.227, [1, 1, 0.5], 6);
      b.sphere(0.042, '#ee9f86', -0.15, 0.085, 0.18, [1, 0.62, 0.35], 8);
      b.sphere(0.042, '#ee9f86', 0.15, 0.085, 0.18, [1, 0.62, 0.35], 8);
      b.box(0.045, 0.014, 0.014, '#a55e4e', 0, 0.072, 0.226);
      if (this.isPlayer) {
        // 双发髻 + 红头绳
        b.sphere(0.085, hair, -0.205, 0.285, -0.02, [1, 1, 1], 8);
        b.sphere(0.085, hair, 0.205, 0.285, -0.02, [1, 1, 1], 8);
        b.torus(0.055, 0.018, accent, -0.165, 0.265, -0.015, 1.2, 0, 0.5);
        b.torus(0.055, 0.018, accent, 0.165, 0.265, -0.015, 1.2, 0, -0.5);
      }
      if (look.hat === 'straw') {
        b.cyl(0.25, 0.42, 0.035, '#d8b55c', 0, 0.31, 0, 0, 0, 0, 14);
        b.cyl(0.19, 0.24, 0.17, '#dcbc66', 0, 0.4, 0, 0, 0, 0, 12);
        b.cyl(0.242, 0.246, 0.04, accent, 0, 0.35, 0, 0, 0, 0, 12);
      } else if (look.hat === 'bucket') {
        b.cyl(0.17, 0.215, 0.2, '#66756d', 0, 0.39, 0, 0, 0, 0, 12);
        b.cyl(0.3, 0.32, 0.035, '#73827a', 0, 0.295, 0, 0, 0, 0, 14);
        b.cyl(0.218, 0.222, 0.035, accent, 0, 0.34, 0, 0, 0, 0, 12);
      }
    });
    this.head.position.set(0, 1.06, 0);
    this.head.add(headMesh);
    this.body.add(this.head);

    // 马尾（弹性副骨骼）
    const tail = mergePart('ponytail', (b) => {
      if (this.isPlayer) {
        b.sphere(0.09, hair, 0, 0, -0.02, [1, 1, 1], 8);
        b.sphere(0.075, hair, 0, -0.13, -0.06, [1, 1.15, 1], 8);
        b.sphere(0.055, hair, 0, -0.25, -0.08, [1, 1.15, 1], 8);
      } else {
        b.sphere(0.1, hair, 0, 0, 0, [1, 0.9, 0.9], 8);
      }
    });
    this.ponytail.position.set(0, 1.27, -0.18);
    this.ponytail.add(tail);
    this.body.add(this.ponytail);

    // 手臂
    const armBuild = (b: GeoBatch) => {
      b.cyl(0.075, 0.09, 0.3, coat, 0, -0.15, 0, 0, 0, 0, 8);
      b.sphere(0.07, skin, 0, -0.335, 0, 1, 8);
      b.cyl(0.093, 0.095, 0.05, accent, 0, -0.27, 0, 0, 0, 0, 8);
    };
    const armMeshL = mergePart('armL', armBuild);
    const armMeshR = mergePart('armR', armBuild);
    this.armL.position.set(-0.245, 0.94, 0);
    this.armR.position.set(0.245, 0.94, 0);
    this.armL.add(armMeshL);
    this.armR.add(armMeshR);
    this.body.add(this.armL, this.armR);

    // 邮包与挂饰（仅主角）
    if (this.isPlayer) {
      const packMesh = mergePart('backpack', (b) => {
        b.box(0.42, 0.44, 0.23, '#8b5f3d', 0, 0, -0.11);
        b.box(0.45, 0.13, 0.26, '#a5774f', 0, 0.185, -0.11);
        b.box(0.3, 0.15, 0.06, '#744d31', 0, -0.08, -0.245);
        b.box(0.1, 0.06, 0.035, '#e3bd54', 0, 0.13, -0.255);
        // 肩带
        b.box(0.045, 0.4, 0.035, '#5e4029', -0.135, 0.02, 0.115);
        b.box(0.045, 0.4, 0.035, '#5e4029', 0.135, 0.02, 0.115);
        // 收起的卷耳号（布卷）
        b.cyl(0.085, 0.085, 0.47, '#f2e4c2', 0, 0.285, -0.11, 0, Math.PI / 2, 0, 10);
        b.cyl(0.09, 0.09, 0.07, accent, 0.1, 0.285, -0.11, 0, Math.PI / 2, 0, 10);
        b.cyl(0.09, 0.09, 0.07, accent, -0.1, 0.285, -0.11, 0, Math.PI / 2, 0, 10);
      });
      this.backpack.position.set(0, 0.82, -0.17);
      this.backpack.add(packMesh);
      this.body.add(this.backpack);

      const acorn = mergePart('charm-acorn', (b) => {
        b.cyl(0.008, 0.008, 0.09, '#e6d3a8', 0, 0.08, 0, 0, 0, 0, 5);
        b.sphere(0.052, '#bd853f', 0, 0, 0, [1, 1.15, 1], 8);
        b.cyl(0.056, 0.062, 0.04, '#6b4a2d', 0, 0.05, 0, 0, 0, 0, 8);
        b.cyl(0.012, 0.012, 0.035, '#5b3e26', 0, 0.082, 0, 0, 0, 0, 5);
      });
      acorn.position.set(0.255, -0.08, -0.1);
      this.charmAcorn.add(acorn);
      this.charmAcorn.visible = false;
      this.backpack.add(this.charmAcorn);

      const crane = mergePart('charm-crane', (b) => {
        b.cyl(0.008, 0.008, 0.08, '#e6d3a8', 0, 0.07, 0, 0, 0, 0, 5);
        b.cone(0.075, 0.2, '#f8eed8', 0, -0.04, 0, 0, 0, 4);
        b.cone(0.05, 0.16, '#f1e2c4', 0.05, -0.01, 0.02, 0, 1.1, 4);
        b.cone(0.05, 0.16, '#f1e2c4', -0.05, -0.01, -0.02, 0, -1.1, 4);
        b.cone(0.02, 0.08, '#e0803c', 0, -0.055, 0.09, 1.3, 0, 4);
      });
      crane.rotation.z = 0.15;
      crane.position.set(-0.26, -0.08, -0.1);
      this.charmCrane.add(crane);
      this.charmCrane.visible = false;
      this.backpack.add(this.charmCrane);

      const star = mergePart('charm-star', (b) => {
        b.cyl(0.008, 0.008, 0.08, '#e6d3a8', 0, 0.07, 0, 0, 0, 0, 5);
        b.ico(0.066, 0, '#f7d35f', 0, -0.03, 0, [1, 1.25, 1], [0.3, 0.2, 0]);
      });
      star.position.set(0.0, -0.3, -0.14);
      this.charmStar.add(star);
      this.charmStar.visible = false;
      this.backpack.add(this.charmStar);

      // 携带物
      const crate = mergePart('carry-crate', (b) => {
        b.box(0.44, 0.4, 0.4, '#e5c281', 0, 0, 0);
        b.box(0.112, 0.45, 0.42, '#c14a37', -0.1, 0, 0);
        b.box(0.112, 0.45, 0.42, '#c14a37', 0.1, 0, 0);
        b.box(0.3, 0.08, 0.02, '#f8eed8', 0, 0.04, 0.205);
        b.box(0.3, 0.08, 0.02, '#f8eed8', 0, 0.04, -0.205);
      });
      this.crateGroup.add(crate);
      this.crateGroup.position.set(0, 0.76, 0.36);
      this.body.add(this.crateGroup);

      const pkg = mergePart('carry-package', (b) => {
        b.box(0.22, 0.26, 0.2, '#dcb982', 0, 0, 0);
        b.box(0.035, 0.27, 0.21, '#c14a37', 0, 0, 0);
        b.box(0.23, 0.035, 0.21, '#c14a37', 0, 0.02, 0);
      });
      this.packageGroup.add(pkg);
      this.packageGroup.position.set(0.31, 0.52, 0.25);
      this.body.add(this.packageGroup);

      const lamp = mergePart('carry-lamp', (b) => {
        b.torus(0.055, 0.012, '#6c4b2c', 0, 0.11, 0, 0, 0, 0, Math.PI);
        b.box(0.155, 0.035, 0.155, '#573a25', 0, 0.075, 0);
        b.box(0.125, 0.15, 0.125, '#ffd27a', 0, -0.02, 0);
        b.box(0.17, 0.04, 0.17, '#573a25', 0, -0.11, 0);
        b.box(0.018, 0.17, 0.018, '#573a25', -0.075, -0.02, -0.075);
        b.box(0.018, 0.17, 0.018, '#573a25', 0.075, -0.02, -0.075);
        b.box(0.018, 0.17, 0.018, '#573a25', -0.075, -0.02, 0.075);
        b.box(0.018, 0.17, 0.018, '#573a25', 0.075, -0.02, 0.075);
      });
      this.lampGroup.add(lamp);
      this.lampGroup.position.set(0.32, 0.5, 0.22);
      this.body.add(this.lampGroup);

      this.crateGroup.visible = false;
      this.packageGroup.visible = false;
      this.lampGroup.visible = false;
    }

    this.root.scale.setScalar(this.scale);
    this.update(0.016, { state: 'idle', speed: 0 });
  }

  /** NPC 工厂 */
  static fromNpc(npc: NpcDef): CharacterRig {
    return new CharacterRig({ ...npc.look, tall: npc.look.tall || npc.id !== 'xia' }, { isPlayer: false });
  }

  setCharms(unlocks: { acorn?: boolean; crane?: boolean; star?: boolean }): void {
    if (!this.isPlayer) return;
    this.charmAcorn.visible = !!unlocks.acorn;
    this.charmCrane.visible = !!unlocks.crane;
    this.charmStar.visible = !!unlocks.star;
  }

  setCarry(kind: 'package' | 'crate' | 'lamp' | null): void {
    this.carry = kind;
    if (!this.isPlayer) return;
    this.crateGroup.visible = kind === 'crate';
    this.packageGroup.visible = kind === 'package';
    this.lampGroup.visible = kind === 'lamp';
  }

  update(dt: number, p: AnimParams): void {
    this.time += dt;
    const t = this.time;
    const moving = p.state === 'walk' || p.state === 'run';
    if (moving) {
      this.phase += dt * (p.state === 'run' ? 11.2 : 8.2) * Math.min(1.2, 0.5 + p.speed * 0.09);
    } else if (p.state === 'bike') {
      // 踩踏节奏：有速度才蹬，停车时脚停下
      this.phase += dt * Math.max(0, Math.min(11, 1.2 + p.speed * 1.25));
    } else {
      this.idleT += dt;
    }

    const lambda = 13;
    let legLx = 0;
    let legRx = 0;
    let armLx: number;
    let armRx: number;
    let armLz = -0.1;
    let armRz = 0.1;
    let bodyY: number;
    let bodyRx = 0;
    let bodyRz = 0;
    let headRx: number;
    let headRz = 0;
    let ponytailRx: number;

    if (p.state === 'bike') {
      // 骑自行车：坐在车座上，身体前倾，双手扶把，双脚交替踩踏
      const pedal = Math.sin(this.phase * 1.55) * Math.min(1, p.speed / 3 + 0.15);
      bodyY = 0.56;
      bodyRx = 0.1;
      bodyRz = (p.bank ?? 0) * 0.34;
      legLx = -0.86 + pedal * 0.3;
      legRx = -0.86 - pedal * 0.3;
      armLx = -1.0;
      armRx = -1.0;
      armLz = -0.25;
      armRz = 0.25;
      headRx = -0.06;
      ponytailRx = 0.28 + Math.sin(t * 5) * 0.1;
    } else if (p.state === 'kart') {
      // 开卡丁车：低坐姿、双腿前伸、双手握方向盘
      bodyY = 0.05;
      bodyRx = 0.1;
      bodyRz = (p.bank ?? 0) * 0.16;
      legLx = -1.14;
      legRx = -1.0;
      armLx = -1.12;
      armRx = -1.12;
      armLz = 0.12;
      armRz = -0.12;
      headRx = -0.06;
      ponytailRx = 0.24 + Math.sin(t * 6) * 0.08;
    } else if (p.state === 'glide') {
      bodyY = 0.32;
      bodyRx = 0.2 + (p.pitch ?? 0) * 0.22;
      bodyRz = -(p.bank ?? 0) * 0.4;
      legLx = 0.5;
      legRx = 0.42 + Math.sin(t * 3.2) * 0.05;
      armLx = -2.45;
      armRx = -2.45;
      armLz = 0.28;
      armRz = -0.28;
      headRx = -0.16;
      ponytailRx = 0.55 + Math.sin(t * 5 + 0.5) * 0.12;
    } else if (p.state === 'air') {
      bodyY = 0.02;
      bodyRx = 0.06;
      legLx = -0.25;
      legRx = 0.38;
      armLx = -0.55;
      armRx = -0.55;
      armLz = -0.5;
      armRz = 0.5;
      headRx = -0.08;
      ponytailRx = -0.35 + Math.sin(t * 4) * 0.06;
    } else if (moving) {
      const run = p.state === 'run';
      const sw = Math.sin(this.phase);
      const amp = run ? 0.95 : 0.55;
      legLx = sw * amp;
      legRx = -sw * amp;
      armLx = -sw * (run ? 0.85 : 0.5);
      armRx = sw * (run ? 0.85 : 0.5);
      bodyY = Math.abs(Math.sin(this.phase)) * (run ? 0.055 : 0.028);
      bodyRx = run ? 0.16 : 0.07;
      bodyRz = Math.cos(this.phase) * 0.02;
      headRx = run ? -0.1 : -0.04;
      ponytailRx = Math.sin(this.phase - 0.6) * (run ? 0.32 : 0.2);
    } else {
      bodyY = Math.sin(t * 2.1) * 0.012;
      armLx = Math.sin(t * 1.7) * 0.06 + 0.03;
      armRx = -Math.sin(t * 1.7) * 0.06 + 0.03;
      headRx = Math.sin(t * 0.8) * 0.035;
      ponytailRx = Math.sin(t * 1.4) * 0.07;
    }

    const onVehicle = p.state === 'bike' || p.state === 'kart';
    if ((p.carry === 'package' || p.carry === 'lamp') && !onVehicle) {
      if (p.state !== 'glide' && p.state !== 'air') {
        armRx = -0.85;
        armRz = 0.16;
      }
    } else if (p.carry === 'crate' && !onVehicle) {
      if (p.state !== 'glide' && p.state !== 'air') {
        armLx = -1.15;
        armRx = -1.15;
        armLz = -0.12;
        armRz = 0.12;
      }
    }

    if (p.wave) {
      armRx = -2.35;
      armRz = 0.35 + Math.sin(t * 7.5) * 0.28;
      headRz = 0.06;
    }
    if (p.cheer) {
      armLx = -2.5;
      armRx = -2.5;
      armLz = -0.35;
      armRz = 0.35;
      bodyY += Math.abs(Math.sin(t * 6)) * 0.06;
    }

    this.legL.rotation.x = dampAngle(this.legL.rotation.x, legLx, lambda, dt);
    this.legR.rotation.x = dampAngle(this.legR.rotation.x, legRx, lambda, dt);
    this.armL.rotation.x = dampAngle(this.armL.rotation.x, armLx, lambda, dt);
    this.armR.rotation.x = dampAngle(this.armR.rotation.x, armRx, lambda, dt);
    this.armL.rotation.z = dampAngle(this.armL.rotation.z, armLz, lambda, dt);
    this.armR.rotation.z = dampAngle(this.armR.rotation.z, armRz, lambda, dt);
    this.body.rotation.x = dampAngle(this.body.rotation.x, bodyRx, 10, dt);
    this.body.rotation.z = dampAngle(this.body.rotation.z, bodyRz, 10, dt);
    this.body.position.y = dampAngle(this.body.position.y, bodyY, 14, dt);
    this.head.rotation.x = dampAngle(this.head.rotation.x, headRx, lambda, dt);
    this.head.rotation.z = dampAngle(this.head.rotation.z, headRz, lambda, dt);
    this.ponytail.rotation.x = dampAngle(this.ponytail.rotation.x, ponytailRx, 9, dt);
    this.ponytail.rotation.z = dampAngle(this.ponytail.rotation.z, Math.sin(t * 2.2) * 0.08 - bodyRz * 0.6, 8, dt);

    if (this.isPlayer) {
      // 挂饰轻摆
      const swayZ = Math.sin(t * 2.6) * 0.12 + (p.state === 'run' ? 0.22 : 0) - bodyRz * 1.2;
      this.charmAcorn.rotation.z = swayZ;
      this.charmCrane.rotation.z = swayZ * 0.8;
      this.charmCrane.rotation.y = Math.sin(t * 1.8) * 0.2;
      this.charmStar.rotation.z = swayZ * 0.9;
      if (this.carry === 'crate') {
        if (p.state === 'glide') {
          this.crateGroup.position.set(0, 0.62, -0.35);
          this.crateGroup.rotation.x = 0.1;
        } else {
          this.crateGroup.position.set(0, 0.78, 0.36);
          this.crateGroup.rotation.x = Math.sin(this.phase * 2) * (moving ? 0.03 : 0);
        }
      }
    }
    void this.tmpTarget;
  }
}

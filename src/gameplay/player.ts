import * as THREE from 'three';
import { BALANCE, KEYBINDS } from '../app/config';
import { LAKE, THERMALS } from '../core/world/blueprint';
import { VEHICLE_SPECS, type VehicleKind } from '../core/vehicles';
import { CharacterRig, PLAYER_LOOK, type AnimState } from '../engine/characters';
import { lerpAngle } from '../engine/materials';
import { GliderModel } from '../engine/glider';
import type { World } from '../engine/world';
import type { InputSystem } from './input';

export type PlayerEvent =
  | { type: 'jump' }
  | { type: 'launch' }
  | { type: 'deploy' }
  | { type: 'landed'; impact: number; x: number; z: number }
  | { type: 'water'; x: number; z: number }
  | { type: 'step'; wading: boolean; running: boolean }
  | { type: 'thermal'; id: string; name: string }
  | { type: 'bump'; wading: boolean }
  | { type: 'bell' }
  | { type: 'horn' }
  | { type: 'driveDust' };

const UP = new THREE.Vector3(0, 1, 0);

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

export class Player {
  readonly rig: CharacterRig;
  readonly glider: GliderModel;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  vx = 0;
  vz = 0;
  vy = 0;
  mode: 'ground' | 'air' | 'glide' | 'ride' | 'drive' = 'ground';
  speed = 0;
  glideSpeed = BALANCE.glideSpeed;
  pitchInput = 0;
  bank = 0;
  gliderUnlocked = false;
  wading = false;
  private world: World;
  private lastSafe = new THREE.Vector3();
  private safeTimer = 0;
  private stepTimer = 0;
  private time = 0;
  private thermalId: string | null = null;
  carry: 'package' | 'crate' | 'lamp' | null = null;
  private rideX = 0;
  private rideY = 0;
  private rideZ = 0;
  private rideYaw = 0;
  private rideSpeed = 0;
  /** 代步车驾驶状态 */
  vehicleKind: VehicleKind | null = null;
  private driveSpeed = 0;
  private driveSteer = 0;
  private driveLean = 0;

  constructor(world: World) {
    this.world = world;
    this.rig = new CharacterRig(PLAYER_LOOK, { isPlayer: true });
    this.glider = new GliderModel();
    this.glider.group.position.set(0, 2.08, 0);
    this.rig.root.add(this.glider.group);
    world.scene.add(this.rig.root);
  }

  get feetY(): number {
    return this.pos.y;
  }

  /** 传送 / 出生：落到该点最高的可站立面上。 */
  teleport(x: number, z: number, yaw?: number): void {
    const g = this.world.getWalkHeight(x, z, 9999, 2.4);
    this.pos.set(x, g, z);
    if (yaw !== undefined) this.yaw = yaw;
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.mode = 'ground';
    this.speed = 0;
    this.rideSpeed = 0;
    this.vehicleKind = null;
    this.driveSpeed = 0;
    this.driveSteer = 0;
    this.driveLean = 0;
    this.bank = 0;
    this.pitchInput = 0;
    this.thermalId = null;
    this.glider.setVisible(false);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.set(0, this.yaw, 0);
    this.lastSafe.copy(this.pos);
  }

  /** 从起飞台 / 弹射台起飞。 */
  launch(dirX: number, dirZ: number, launchY?: number): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    this.yaw = Math.atan2(dirX / len, dirZ / len);
    if (launchY !== undefined) {
      this.pos.y = launchY;
    }
    this.mode = 'glide';
    this.glideSpeed = Math.max(18, BALANCE.launchForward);
    this.vy = BALANCE.launchUp;
    this.vx = 0;
    this.vz = 0;
    this.pitchInput = 0;
    this.bank = 0;
    this.glider.setVisible(true);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.set(0, this.yaw, 0);
  }

  /** 坐进自行车 / 卡丁车：位置直接取车当前所在处。 */
  startDrive(kind: VehicleKind, x: number, y: number, z: number, yaw: number): void {
    this.mode = 'drive';
    this.vehicleKind = kind;
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.speed = 0;
    this.driveSpeed = 0;
    this.driveSteer = 0;
    this.driveLean = 0;
    this.bank = 0;
    this.pitchInput = 0;
    this.thermalId = null;
    this.wading = false;
    this.glider.setVisible(false);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.set(0, this.yaw, 0);
    this.lastSafe.copy(this.pos);
  }

  endDrive(): void {
    if (this.mode === 'drive') this.mode = 'ground';
    this.vehicleKind = null;
    this.driveSpeed = 0;
    this.driveSteer = 0;
    this.driveLean = 0;
  }

  /** 供 Game 同步车模与车轮。 */
  driveState(): { kind: VehicleKind; signedSpeed: number; speed: number; steer: number; lean: number } | null {
    if (this.mode !== 'drive' || !this.vehicleKind) return null;
    return {
      kind: this.vehicleKind,
      signedSpeed: this.driveSpeed,
      speed: Math.abs(this.driveSpeed),
      steer: this.driveSteer,
      lean: this.driveLean,
    };
  }

  /** 上慢车：角色站到观景车厢北侧廊台，由 Game 每帧提供站位。 */
  startRide(): void {
    this.mode = 'ride';
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.speed = 0;
    this.bank = 0;
    this.pitchInput = 0;
    this.thermalId = null;
    this.wading = false;
    this.glider.setVisible(false);
  }

  endRide(): void {
    if (this.mode === 'ride') this.mode = 'ground';
    this.speed = 0;
    this.rideSpeed = 0;
  }

  setRideSeat(x: number, y: number, z: number, yaw: number, speed: number): void {
    this.rideX = x;
    this.rideY = y;
    this.rideZ = z;
    this.rideYaw = yaw;
    this.rideSpeed = speed;
  }

  setCarry(kind: 'package' | 'crate' | 'lamp' | null): void {
    this.carry = kind;
    this.rig.setCarry(kind);
  }

  setUnlocks(unlocks: { acorn: boolean; crane: boolean; star: boolean }, ribbonHex: string | null): void {
    this.rig.setCharms(unlocks);
    if (ribbonHex) this.glider.setRibbonColor(ribbonHex);
  }

  /** 掉水里/深水区：找最近的岸边恢复。 */
  private rescue(): { fromX: number; fromZ: number } {
    const fromX = this.pos.x;
    const fromZ = this.pos.z;
    let dx = this.pos.x - LAKE.cx;
    let dz = this.pos.z - LAKE.cz;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    let rx = this.pos.x;
    let rz = this.pos.z;
    for (let i = 0; i < 140; i++) {
      rx += dx * 1.6;
      rz += dz * 1.6;
      const h = this.world.hf.getHeight(rx, rz);
      if (h > 0.55) break;
    }
    const fixed = this.world.resolveCollisions(rx, rz, BALANCE.playerRadius);
    const g = this.world.getWalkHeight(fixed.x, fixed.z, 9999, 1.2);
    this.pos.set(fixed.x, g, fixed.z);
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.mode = 'ground';
    this.speed = 0;
    this.bank = 0;
    this.pitchInput = 0;
    this.thermalId = null;
    this.glider.setVisible(false);
    this.lastSafe.copy(this.pos);
    return { fromX, fromZ };
  }

  private tryMoveTo(nx: number, nz: number): { x: number; z: number; blocked: boolean } {
    const c = this.world.resolveCollisions(nx, nz, BALANCE.playerRadius);
    const g = this.world.getWalkHeight(c.x, c.z, this.pos.y, BALANCE.stepUp);
    const dh = g - this.pos.y;
    const slope = this.world.hf.getSlope(c.x, c.z);
    const blocked = dh > 0.08 && slope > BALANCE.maxWalkSlope;
    return { x: c.x, z: c.z, blocked };
  }

  update(dt: number, input: InputSystem, cameraYaw: number, active: boolean): PlayerEvent[] {
    this.time += dt;
    const events: PlayerEvent[] = [];
    if (this.mode === 'ride') {
      // 站在慢车观景廊台上：位置由 Game 从列车座位同步，不参与地面/滑翔物理
      this.pos.set(this.rideX, this.rideY, this.rideZ);
      this.yaw = lerpAngle(this.yaw, this.rideYaw, Math.min(1, dt * 3.4));
      this.speed = this.rideSpeed;
      this.vx = 0;
      this.vz = 0;
      this.vy = 0;
      this.wading = false;
      this.glider.setVisible(false);
      this.rig.root.position.copy(this.pos);
      this.rig.root.rotation.y = this.yaw;
      this.rig.update(dt, { state: 'idle', speed: 0, carry: this.carry });
      this.glider.update(dt, 0, 0, 0);
      return events;
    }
    if (this.mode === 'drive' && this.vehicleKind) {
      if (active) this.updateDrive(dt, input, events);
      this.rig.root.position.copy(this.pos);
      this.rig.root.rotation.y = this.yaw;
      this.rig.update(dt, {
        state: this.vehicleKind === 'bike' ? 'bike' : 'kart',
        speed: Math.abs(this.driveSpeed),
        bank: this.driveLean,
        carry: this.carry,
      });
      this.glider.update(dt, 0, 0, 0);
      return events;
    }
    if (!active) {
      this.rig.update(dt, { state: 'idle', speed: 0, carry: this.carry });
      this.glider.update(dt, 0, 0, 0);
      return events;
    }

    if (this.mode === 'glide') {
      this.updateGlide(dt, input, events);
    } else if (this.mode === 'air') {
      this.updateAir(dt, input, events);
    } else {
      this.updateGround(dt, input, cameraYaw, events);
    }

    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;

    // 动画状态
    let state: AnimState = 'idle';
    if (this.mode === 'glide') state = 'glide';
    else if (this.mode === 'air') state = 'air';
    else if (this.speed > 0.35) state = this.speed > 5.4 ? 'run' : 'walk';
    this.rig.update(dt, {
      state,
      speed: this.mode === 'glide' ? this.glideSpeed : this.speed,
      bank: this.bank,
      pitch: this.pitchInput,
      carry: this.carry,
    });
    this.glider.update(dt, this.bank, this.pitchInput, this.mode === 'glide' ? this.glideSpeed : 0);
    return events;
  }

  /** 自行车 / 卡丁车驾驶：W 加速、S 刹车/倒车、A/D 转向、Shift 加把劲、Space 按铃/鸣笛。 */
  private updateDrive(dt: number, input: InputSystem, events: PlayerEvent[]): void {
    const kind = this.vehicleKind;
    if (!kind) return;
    const spec = VEHICLE_SPECS[kind];
    const world = this.world;
    const axes = input.moveAxes();
    const throttle = axes.y;
    const steerRaw = (input.isAnyDown(KEYBINDS.left) ? 1 : 0) - (input.isAnyDown(KEYBINDS.right) ? 1 : 0);
    const boost = input.isAnyDown(KEYBINDS.run);
    const top = boost ? spec.boostSpeed : spec.maxSpeed;
    let v = this.driveSpeed;

    if (throttle > 0.1) {
      if (v < 0) v = Math.min(0, v + spec.brake * dt);
      v += spec.accel * (boost ? 1.25 : 1) * dt;
      if (v > top) v = Math.max(top, v - spec.coast * 2.4 * dt);
    } else if (throttle < -0.1) {
      if (v > 0.25) v -= spec.brake * dt;
      else v = Math.max(-spec.reverseSpeed, v - spec.accel * 0.8 * dt);
    } else {
      const dec = spec.coast * dt;
      if (Math.abs(v) <= dec) v = 0;
      else v -= Math.sign(v) * dec;
    }
    if (!boost && Math.abs(v) > spec.maxSpeed) {
      v -= Math.sign(v) * Math.min(Math.abs(v) - spec.maxSpeed, spec.coast * 2.6 * dt);
    }

    const spd = Math.abs(v);
    const turnK = Math.max(0.2, Math.min(1, spd / spec.turnFullSpeed));
    const reverseK = v < -0.05 ? -1 : 1;
    this.yaw += steerRaw * spec.turnRate * turnK * reverseK * dt;
    this.driveSteer = damp(this.driveSteer, steerRaw, 9, dt);
    this.driveLean = damp(this.driveLean, steerRaw * turnK * spec.leanMax * reverseK, 6, dt);

    if (spd > 0.01) {
      const step = v * dt;
      const nx = this.pos.x + Math.sin(this.yaw) * step;
      const nz = this.pos.z + Math.cos(this.yaw) * step;
      const resolved = world.resolveCollisions(nx, nz, spec.radius);
      const curG = world.getWalkHeight(this.pos.x, this.pos.z, this.pos.y, 0.55);
      const newG = world.getWalkHeight(resolved.x, resolved.z, this.pos.y, 0.45);
      const terrainH = world.hf.getHeight(resolved.x, resolved.z);
      const rise = newG - curG;
      const tooSteep = rise > 0.06 && world.hf.getSlope(resolved.x, resolved.z) > 1.2;
      const tooHigh = rise > 0.46;
      const drop = curG - newG;
      const intoWater = terrainH < -0.16;
      if (tooSteep || tooHigh || drop > 1.3 || intoWater) {
        this.driveSpeed = v * -0.14;
        events.push({ type: 'bump', wading: intoWater });
      } else {
        const pushed = Math.hypot(nx - resolved.x, nz - resolved.z);
        const moved = Math.hypot(resolved.x - this.pos.x, resolved.z - this.pos.z);
        const hitWall = pushed > 0.02 && moved < Math.abs(step) * 0.55;
        this.pos.x = resolved.x;
        this.pos.z = resolved.z;
        this.pos.y = newG;
        this.driveSpeed = hitWall ? v * 0.22 : v;
        if (hitWall) events.push({ type: 'bump', wading: false });
      }
    } else {
      this.driveSpeed = 0;
      this.pos.y = world.getWalkHeight(this.pos.x, this.pos.z, this.pos.y, 0.6);
    }
    this.speed = Math.abs(this.driveSpeed);

    // 兜底：万一停在深水里，连人带车送回最近岸边
    if (world.hf.getHeight(this.pos.x, this.pos.z) < -0.35) {
      let dx = this.pos.x - LAKE.cx;
      let dz = this.pos.z - LAKE.cz;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      let rx = this.pos.x;
      let rz = this.pos.z;
      for (let i = 0; i < 160; i++) {
        rx += dx * 1.6;
        rz += dz * 1.6;
        if (world.hf.getHeight(rx, rz) > 0.55) break;
      }
      const fixed = world.resolveCollisions(rx, rz, spec.radius);
      this.pos.set(fixed.x, world.getWalkHeight(fixed.x, fixed.z, 9999, 1.2), fixed.z);
      this.driveSpeed = 0;
      this.speed = 0;
      events.push({ type: 'bump', wading: true });
    }

    if (input.wasPressedAny(KEYBINDS.jump)) {
      events.push({ type: kind === 'bike' ? 'bell' : 'horn' });
    }
    if (spd > 5.5 && this.time % 0.27 < dt) {
      events.push({ type: 'driveDust' });
    }
  }

  private updateGround(dt: number, input: InputSystem, cameraYaw: number, events: PlayerEvent[]): void {
    const world = this.world;
    const axes = input.moveAxes();
    const fx = Math.sin(cameraYaw);
    const fz = Math.cos(cameraYaw);
    const rx = -Math.cos(cameraYaw);
    const rz = Math.sin(cameraYaw);
    let dx = fx * axes.y + rx * axes.x;
    let dz = fz * axes.y + rz * axes.x;
    const dl = Math.hypot(dx, dz);
    if (dl > 0.001) {
      dx /= dl;
      dz /= dl;
    }
    const running = input.isAnyDown(KEYBINDS.run);
    const terrainH = world.hf.getHeight(this.pos.x, this.pos.z);
    this.wading = terrainH < -0.06 && this.pos.y <= 0.35;
    const maxSpeed = this.wading ? BALANCE.wadeSpeed : running ? BALANCE.runSpeed : BALANCE.walkSpeed;
    const tvx = dx * maxSpeed;
    const tvz = dz * maxSpeed;
    const accel = dl > 0.001 ? 10 : 14;
    this.vx = damp(this.vx, tvx, accel, dt);
    this.vz = damp(this.vz, tvz, accel, dt);
    if (Math.abs(this.vx) < 0.02) this.vx = 0;
    if (Math.abs(this.vz) < 0.02) this.vz = 0;
    const targetSpeed = Math.hypot(this.vx, this.vz);
    this.speed = targetSpeed;

    if (targetSpeed > 0.3 && dl > 0.001) {
      const targetYaw = Math.atan2(this.vx, this.vz);
      this.yaw = lerpAngle(this.yaw, targetYaw, Math.min(1, dt * 11));
    }

    // 跳跃
    if (input.wasPressedAny(KEYBINDS.jump)) {
      this.vy = BALANCE.jumpSpeed;
      this.mode = 'air';
      this.pos.y += 0.03;
      this.glider.setVisible(false);
      events.push({ type: 'jump' });
      return;
    }

    // 水平移动 + 坡度阻挡（尝试 x / z 分量滑动）
    const nx = this.pos.x + this.vx * dt;
    const nz = this.pos.z + this.vz * dt;
    let res = this.tryMoveTo(nx, nz);
    if (res.blocked) {
      const tryX = this.tryMoveTo(nx, this.pos.z);
      const tryZ = this.tryMoveTo(this.pos.x, nz);
      if (!tryX.blocked && Math.abs(this.vx) > 0.1) {
        res = tryX;
        this.vz = 0;
      } else if (!tryZ.blocked && Math.abs(this.vz) > 0.1) {
        res = tryZ;
        this.vx = 0;
      } else {
        res = { x: this.pos.x, z: this.pos.z, blocked: true };
        this.vx = 0;
        this.vz = 0;
      }
    }
    this.pos.x = res.x;
    this.pos.z = res.z;

    // 地面吸附 / 走出边缘下落
    const g = world.getWalkHeight(this.pos.x, this.pos.z, this.pos.y, BALANCE.stepUp);
    if (this.pos.y - g > 0.58) {
      this.mode = 'air';
      this.vy = 0;
      this.glider.setVisible(false);
    } else {
      this.pos.y = g;
    }
    this.speed = Math.hypot(this.vx, this.vz);

    // 深水（站在码头栈桥等架空平面上时不算落水）
    if (this.pos.y < 0.5 && world.hf.getHeight(this.pos.x, this.pos.z) < -0.8) {
      const from = this.rescue();
      events.push({ type: 'water', x: from.fromX, z: from.fromZ });
      return;
    }

    // 安全点
    this.safeTimer += dt;
    if (this.safeTimer > 0.45 && world.hf.getHeight(this.pos.x, this.pos.z) > 0.6) {
      this.safeTimer = 0;
      this.lastSafe.copy(this.pos);
    }

    // 脚步声
    if (this.speed > 0.8) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = (running ? 0.3 : 0.44) * (this.wading ? 1.8 : 1);
        events.push({ type: 'step', wading: this.wading, running });
      }
    } else {
      this.stepTimer = 0;
    }
  }

  private updateAir(dt: number, input: InputSystem, events: PlayerEvent[]): void {
    const world = this.world;
    const axes = input.moveAxes();
    const airControl = 2.4;
    this.vx = damp(this.vx, axes.x * 2.0, airControl, dt);
    this.vz = damp(this.vz, -axes.y * 2.0, airControl, dt);
    this.vy -= BALANCE.gravity * dt;
    this.pos.x += this.vx * dt;
    this.pos.z += this.vz * dt;
    this.pos.y += this.vy * dt;
    const fixed = world.resolveCollisions(this.pos.x, this.pos.z, BALANCE.playerRadius);
    this.pos.x = fixed.x;
    this.pos.z = fixed.z;
    this.speed = Math.hypot(this.vx, this.vz);

    // 深水
    if (this.pos.y <= 0.12 && world.hf.getHeight(this.pos.x, this.pos.z) < -0.4) {
      const from = this.rescue();
      events.push({ type: 'water', x: from.fromX, z: from.fromZ });
      return;
    }

    // 从高处按住空格展开滑翔翼
    const g = world.getWalkHeight(this.pos.x, this.pos.z, this.pos.y, 0.45);
    const heightAbove = this.pos.y - g;
    if (this.gliderUnlocked && heightAbove > 2.2 && this.vy < 3.0 && input.isAnyDown(KEYBINDS.jump)) {
      this.mode = 'glide';
      this.glideSpeed = Math.max(15, Math.hypot(this.vx, this.vz) + 3);
      this.vy = Math.min(this.vy, 1.0);
      this.bank = 0;
      this.pitchInput = 0;
      this.glider.setVisible(true);
      events.push({ type: 'deploy' });
      return;
    }

    if (this.pos.y <= g) {
      const impact = Math.max(0, -this.vy);
      this.pos.y = g;
      this.vy = 0;
      this.vx = 0;
      this.vz = 0;
      this.mode = 'ground';
      events.push({ type: 'landed', impact, x: this.pos.x, z: this.pos.z });
    }
  }

  private updateGlide(dt: number, input: InputSystem, events: PlayerEvent[]): void {
    const world = this.world;
    // 转向：A 左转（yaw 增大），D 右转
    const steer = (input.isAnyDown(KEYBINDS.left) ? 1 : 0) - (input.isAnyDown(KEYBINDS.right) ? 1 : 0);
    this.yaw += steer * BALANCE.glideTurn * dt;
    this.bank = damp(this.bank, steer, 4.0, dt);

    // 俯仰：W 俯冲加速，S 拉起减速
    const pitchHeld = (input.isAnyDown(KEYBINDS.back) ? 1 : 0) - (input.isAnyDown(KEYBINDS.forward) ? 1 : 0);
    this.pitchInput = damp(this.pitchInput, pitchHeld, 3.2, dt);
    const targetSpeed = BALANCE.glideSpeed - this.pitchInput * 4.5;
    this.glideSpeed = damp(this.glideSpeed, targetSpeed, 1.6, dt);
    this.glideSpeed = Math.max(BALANCE.glideSpeedMin, Math.min(BALANCE.glideSpeedMax, this.glideSpeed));

    // 上升气流
    let lift = 0;
    let inThermal: (typeof THERMALS)[number] | null = null;
    for (const t of THERMALS) {
      const d = Math.hypot(this.pos.x - t.x, this.pos.z - t.z);
      if (d > t.radius || this.pos.y > t.top) continue;
      const w = Math.min(1, Math.max(0, 1 - d / t.radius) * 2.4);
      const topFade = this.pos.y > t.top - 10 ? Math.max(0, (t.top - this.pos.y) / 10) : 1;
      const l = t.strength * w * topFade;
      if (l > lift) {
        lift = l;
        inThermal = t;
      }
    }
    if (inThermal && inThermal.id !== this.thermalId) {
      events.push({ type: 'thermal', id: inThermal.id, name: inThermal.name });
    }
    this.thermalId = inThermal?.id ?? null;

    const sink = BALANCE.glideSinkBase + Math.max(0, this.glideSpeed - 13) * BALANCE.glideSinkK;
    // 垂直速度平滑过渡：弹射起飞与展开滑翔翼时的上升余势会逐渐衰减到滑翔下沉速度
    this.vy = damp(this.vy, -sink + lift, lift > 0.2 ? 2.6 : 2.2, dt);
    this.pos.x += Math.sin(this.yaw) * this.glideSpeed * dt;
    this.pos.z += Math.cos(this.yaw) * this.glideSpeed * dt;
    this.pos.y += this.vy * dt;
    this.speed = this.glideSpeed;

    // 飞入湖面
    if (this.pos.y <= 0.12 && world.hf.getHeight(this.pos.x, this.pos.z) < -0.3) {
      const from = this.rescue();
      events.push({ type: 'water', x: from.fromX, z: from.fromZ });
      return;
    }

    // 撞地 / 落在平台
    const g = world.getWalkHeight(this.pos.x, this.pos.z, this.pos.y, 0.5);
    if (this.pos.y <= g + 0.04 && this.vy <= 0.2) {
      const impact = Math.max(0, -this.vy);
      this.pos.y = g;
      this.vy = 0;
      this.vx = 0;
      this.vz = 0;
      this.mode = 'ground';
      this.bank = 0;
      this.pitchInput = 0;
      this.thermalId = null;
      this.glider.setVisible(false);
      events.push({ type: 'landed', impact, x: this.pos.x, z: this.pos.z });
    }
  }

  /** 当前滑翔/步行朝向的单位向量。 */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  /** 当前对地高度（用于空投提示与测试）。 */
  heightAboveGround(): number {
    return this.pos.y - this.world.getWalkHeight(this.pos.x, this.pos.z, this.pos.y, 0.5);
  }
}

export { UP };

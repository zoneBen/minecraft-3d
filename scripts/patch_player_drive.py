import io

p = 'src/engine/vehicles.ts'
s = io.open(p, encoding='utf-8').read()
s = s.replace("  const cream = '#f1e3c8';\n  const teal = '#4f8b83';\n  const gold = '#d8ab4e';", "  const cream = '#f1e3c8';\n  const gold = '#d8ab4e';")
io.open(p, 'w', encoding='utf-8').write(s)

p = 'src/gameplay/player.ts'
s = io.open(p, encoding='utf-8').read()
s = s.replace("import { LAKE, THERMALS } from '../core/world/blueprint';", "import { LAKE, THERMALS } from '../core/world/blueprint';\nimport { VEHICLE_SPECS, type VehicleKind } from '../core/vehicles';")
old = """  | { type: 'step'; wading: boolean; running: boolean }
  | { type: 'thermal'; id: string; name: string };
"""
new = """  | { type: 'step'; wading: boolean; running: boolean }
  | { type: 'thermal'; id: string; name: string }
  | { type: 'bump'; wading: boolean }
  | { type: 'bell' }
  | { type: 'horn' }
  | { type: 'driveDust' };
"""
assert old in s, 'events'
s = s.replace(old, new)
s = s.replace("  mode: 'ground' | 'air' | 'glide' | 'ride' = 'ground';", "  mode: 'ground' | 'air' | 'glide' | 'ride' | 'drive' = 'ground';")
old = """  private rideYaw = 0;
  private rideSpeed = 0;
"""
new = """  private rideYaw = 0;
  private rideSpeed = 0;
  /** 代步车驾驶状态 */
  vehicleKind: VehicleKind | null = null;
  private driveSpeed = 0;
  private driveSteer = 0;
  private driveLean = 0;
"""
assert old in s, 'fields'
s = s.replace(old, new)
old = """  /** 上慢车：角色站到观景车厢北侧廊台，由 Game 每帧提供站位。 */
"""
new = """  /** 坐进自行车 / 卡丁车：位置直接取车当前所在处。 */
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
"""
assert old in s, 'methods'
s = s.replace(old, new)
old = """    if (!active) {
      this.rig.update(dt, { state: 'idle', speed: 0, carry: this.carry });
      this.glider.update(dt, 0, 0, 0);
      return events;
    }

    if (this.mode === 'glide') {
"""
new = """    if (this.mode === 'drive' && this.vehicleKind) {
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
"""
assert old in s, 'update branch'
s = s.replace(old, new)

old = "  private updateGround(dt: number, input: InputSystem, cameraYaw: number, events: PlayerEvent[]): void {\n"
new = """  /** 自行车 / 卡丁车驾驶：W 加速、S 刹车/倒车、A/D 转向、Shift 加把劲、Space 按铃/鸣笛。 */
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
"""
assert old in s, 'updateDrive insert'
s = s.replace(old, new)

old = """    this.mode = 'ground';
    this.speed = 0;
    this.rideSpeed = 0;
    this.bank = 0;
"""
new = """    this.mode = 'ground';
    this.speed = 0;
    this.rideSpeed = 0;
    this.vehicleKind = null;
    this.driveSpeed = 0;
    this.driveSteer = 0;
    this.driveLean = 0;
    this.bank = 0;
"""
assert old in s, 'teleport reset'
s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8').write(s)
print('player drive ok')

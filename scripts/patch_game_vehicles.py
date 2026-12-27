import io

p = 'src/gameplay/game.ts'
s = io.open(p, encoding='utf-8').read()

# 1) imports
old = "import { TRAIN, type TrainEvent } from '../engine/train';\n"
new = """import { TRAIN, type TrainEvent } from '../engine/train';
import {
  VEHICLE_DEFS,
  VEHICLE_SPECS,
  rollVehicleStates,
  vehicleDef,
  vehicleKindLabel,
  type VehicleKind,
  type VehicleSaveState,
} from '../core/vehicles';
"""
assert old in s, 'imports'
s = s.replace(old, new, 1)

# 2) fields
old = "  private riding = false;\n  private weatherOverride: WeatherKind | null = null;\n"
new = """  private riding = false;
  private driving: { id: string; kind: VehicleKind } | null = null;
  private lastBumpAt = -9;
  private lastBumpToastAt = -9;
  private weatherOverride: WeatherKind | null = null;
"""
assert old in s, 'fields'
s = s.replace(old, new, 1)

# 3) enterTitle stop driving
marker = "  private enterTitle(initial: boolean): void {"
i = s.index(marker)
seg = s[i:i + 600]
old = """    if (this.riding) {
      this.riding = false;
      this.player.endRide();
    }
    this.weatherOverride = null;
"""
new = """    if (this.riding) {
      this.riding = false;
      this.player.endRide();
    }
    if (this.driving) {
      this.driving = null;
      this.player.endDrive();
    }
    this.weatherOverride = null;
"""
assert old in seg, 'enterTitle'
s = s[:i] + seg.replace(old, new, 1) + s[i + 600:]

# 4) enterPlaying
old = """    this.riding = false;
    this.player.endRide();
    this.weatherOverride = null;
    this.scatterMarker.hide();
"""
new = """    this.riding = false;
    this.player.endRide();
    this.driving = null;
    this.player.endDrive();
    this.ensureVehicles();
    this.weatherOverride = null;
    this.scatterMarker.hide();
"""
assert old in s, 'enterPlaying'
s = s.replace(old, new, 1)

# 5) snapshotForSave
old = """  private snapshotForSave(): SessionState | null {
    if (!this.session) return null;
    const s = this.session;
    return {
      ...s,
      player:
        this.player.mode === 'ride'
          ? { x: TRAIN.alight.x, z: TRAIN.alight.z, yaw: TRAIN.alight.yaw }
          : { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw },
      stats: { ...s.stats, playSeconds: Math.max(0, this.playSeconds) },
    };
  }
"""
new = """  private snapshotForSave(): SessionState | null {
    if (!this.session) return null;
    const s = this.session;
    let player = { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw };
    let vehicles = (s.vehicles ?? []).map((v) => ({ ...v }));
    if (this.player.mode === 'ride') {
      player = { x: TRAIN.alight.x, z: TRAIN.alight.z, yaw: TRAIN.alight.yaw };
    } else if (this.driving) {
      // 正在驾驶：人按车旁站位保存，车留在当下位置；读档后车停在那里
      const dx = this.player.pos.x;
      const dz = this.player.pos.z;
      const yaw = this.player.yaw;
      const spot = this.findDismountSpot(dx, dz, yaw, VEHICLE_SPECS[this.driving.kind].radius);
      player = { x: spot.x, z: spot.z, yaw };
      vehicles = vehicles.map((v) => (v.id === this.driving!.id ? { ...v, x: dx, z: dz, yaw } : v));
    } else if (this.player.mode === 'drive') {
      const spot = this.findDismountSpot(this.player.pos.x, this.player.pos.z, this.player.yaw, 0.7);
      player = { x: spot.x, z: spot.z, yaw: this.player.yaw };
    }
    return {
      ...s,
      vehicles,
      player,
      stats: { ...s.stats, playSeconds: Math.max(0, this.playSeconds) },
    };
  }
"""
assert old in s, 'snapshotForSave'
s = s.replace(old, new, 1)

# 6) vehicle helpers before weather/train section marker
marker = "  /* ------------------------------- 天气与慢车 ------------------------------- */\n"
helpers = """  /* --------------------------- 代步车：自行车 / 卡丁车 --------------------------- */

  private isVehicleSpotFree(x: number, z: number): boolean {
    const hf = this.world.hf;
    if (hf.getHeight(x, z) < 1.0) return false;
    for (const c of this.world.props.colliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + 1.8) return false;
    }
    const poses = this.world.railway.poses;
    for (let i = 0; i < poses.length; i += 3) {
      const p = poses[i]!;
      if (Math.hypot(x - p.x, z - p.z) < 5.4) return false;
    }
    // 湖畔站站台与雨棚区域（别刷在木台/雨棚里）
    if (x > -38 && x < -2 && z > 236 && z < 257) return false;
    return true;
  }

  private rollVehicles(day: number, seed: number): VehicleSaveState[] {
    return rollVehicleStates(seed, day, this.world.hf, (x, z) => this.isVehicleSpotFree(x, z));
  }

  /** 让存档里的代步车与场景一致；旧档/新档缺车时按当日种子补摇。 */
  private ensureVehicles(): void {
    const s = this.session;
    if (!s) return;
    const list = Array.isArray(s.vehicles) ? s.vehicles : [];
    const complete = VEHICLE_DEFS.every((d) => list.some((v) => v.id === d.id && v.kind === d.kind));
    const states = complete ? list : this.rollVehicles(s.day, s.seed);
    if (!complete) this.session = { ...s, vehicles: states };
    this.world.vehicles.sync(states, this.world.hf);
  }

  private updateVehicleState(id: string, x: number, z: number, yaw: number): void {
    const s = this.session;
    if (!s) return;
    const list = (s.vehicles ?? []).map((v) => (v.id === id ? { ...v, x, z, yaw } : v));
    this.session = { ...s, vehicles: list };
  }

  /** 下车时找车旁安全落脚点：先右侧，再左侧、车后，最后放宽一点距离。 */
  private findDismountSpot(x: number, z: number, yaw: number, radius: number): { x: number; z: number } {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -fz;
    const rz = fx;
    const d1 = radius + 0.85;
    const d2 = radius + 1.7;
    const offs: Array<[number, number]> = [
      [rx * d1, rz * d1],
      [-rx * d1, -rz * d1],
      [-fx * (radius + 0.95), -fz * (radius + 0.95)],
      [rx * d2, rz * d2],
      [-rx * d2, -rz * d2],
      [fx * d2, fz * d2],
    ];
    const gy = this.player.pos.y;
    for (const [ox, oz] of offs) {
      const bx = x + ox;
      const bz = z + oz;
      if (Math.hypot(bx, bz) > 555) continue;
      if (this.world.hf.getHeight(bx, bz) < 0.45) continue;
      const fixed = this.world.resolveCollisions(bx, bz, 0.36);
      if (Math.hypot(fixed.x - bx, fixed.z - bz) > 0.25) continue;
      const g = this.world.getWalkHeight(bx, bz, gy + 0.8, 0.85);
      if (Math.abs(g - gy) > 1.8) continue;
      return { x: bx, z: bz };
    }
    const fb = this.world.resolveCollisions(x - fx * (radius + 1.1), z - fz * (radius + 1.1), 0.36);
    return { x: fb.x, z: fb.z };
  }

  private mountVehicle(v: VehicleSaveState): void {
    const spec = VEHICLE_SPECS[v.kind];
    const y = this.world.getWalkHeight(v.x, v.z, 9999, 1.0);
    this.driving = { id: v.id, kind: v.kind };
    this.player.startDrive(v.kind, v.x, y, v.z, v.yaw);
    this.orbitYaw = v.yaw;
    this.orbitPitch = 0.26;
    this.camDist = BALANCE.cameraDistance + 0.8;
    this.camDistTarget = spec.cameraDistance;
    this.lastDragTime = -999;
    this.world.vehicles.park(v.id, v.x, v.z, v.yaw, this.world.hf);
    this.audio.playSfx(v.kind === 'bike' ? 'bikeBell' : 'kartHorn');
    this.toast(
      v.kind === 'bike'
        ? '骑上小飞轮：W 踩车 · S 刹车/倒车 · A/D 转向 · Shift 加把劲 · Space 按铃 · E 停好下车。'
        : '发动小突突：W 油门 · S 刹车/倒车 · A/D 转向 · Shift 加把劲 · Space 鸣笛 · E 熄火下车。',
      'info',
    );
    this.updateHud();
    this.updateCompass();
    this.save();
  }

  /** 下车：把车停在原地，角色挪到车旁安全位置。 */
  private dismountVehicle(): void {
    if (!this.driving) return;
    const id = this.driving.id;
    const kind = this.driving.kind;
    const spec = VEHICLE_SPECS[kind];
    const x = this.player.pos.x;
    const z = this.player.pos.z;
    const yaw = this.player.yaw;
    this.driving = null;
    this.player.endDrive();
    const spot = this.findDismountSpot(x, z, yaw, spec.radius);
    this.player.teleport(spot.x, spot.z, yaw);
    this.orbitYaw = yaw;
    this.orbitPitch = BALANCE.cameraPitch;
    this.camDistTarget = BALANCE.cameraDistance;
    this.camDist = Math.min(this.camDist, BALANCE.cameraDistance + 0.6);
    this.lastDragTime = -999;
    this.updateVehicleState(id, x, z, yaw);
    this.world.vehicles.park(id, x, z, yaw, this.world.hf);
    this.audio.playSfx('click');
    this.updateBeacon();
    this.updateHud();
    this.updateCompass();
    this.save();
  }

  /** 不移动角色，只退出驾驶并（可选）把车留在当前位置。 */
  private stopDriving(parkAtCurrent: boolean): { x: number; z: number; yaw: number } | null {
    if (!this.driving) return null;
    const id = this.driving.id;
    const x = this.player.pos.x;
    const z = this.player.pos.z;
    const yaw = this.player.yaw;
    this.driving = null;
    this.player.endDrive();
    if (parkAtCurrent) {
      this.updateVehicleState(id, x, z, yaw);
      this.world.vehicles.park(id, x, z, yaw, this.world.hf);
    }
    return { x, z, yaw };
  }

"""
assert marker in s, 'vehicle helpers marker'
s = s.replace(marker, helpers + marker, 1)

# 7) requestRescue
old = """  requestRescue(): void {
    if (this.screen !== 'playing' || !this.session) return;
    if (this.riding) {
      this.riding = false;
      this.player.endRide();
    }
"""
new = """  requestRescue(): void {
    if (this.screen !== 'playing' || !this.session) return;
    if (this.driving) {
      const cur = this.stopDriving(true);
      if (cur) this.player.teleport(cur.x, cur.z, cur.yaw);
    }
    if (this.riding) {
      this.riding = false;
      this.player.endRide();
    }
"""
assert old in s, 'requestRescue'
s = s.replace(old, new, 1)

# 8) rest(): const s -> let s, stop driving, refresh s
old = """  rest(kind: 'night' | 'morning'): void {
    const s = this.session;
    if (!s) return;
    if (this.riding) {
"""
new = """  rest(kind: 'night' | 'morning'): void {
    let s = this.session;
    if (!s) return;
    if (this.driving) {
      const cur = this.stopDriving(true);
      if (cur) this.player.teleport(cur.x, cur.z, cur.yaw);
      s = this.session!;
    }
    if (this.riding) {
"""
assert old in s, 'rest driving'
s = s.replace(old, new, 1)

old = """    const nextSheet = generateSheet(nextDay, s.seed);
    const date = dateForDay(s.startDate, nextDay);
    this.session = {
      ...s,
      day: nextDay,
      minutes: MORNING_MINUTES,
      sheet: nextSheet,
      carry: null,
"""
new = """    const nextSheet = generateSheet(nextDay, s.seed);
    const nextVehicles = this.rollVehicles(nextDay, s.seed);
    const date = dateForDay(s.startDate, nextDay);
    this.session = {
      ...s,
      day: nextDay,
      minutes: MORNING_MINUTES,
      sheet: nextSheet,
      vehicles: nextVehicles,
      carry: null,
"""
assert old in s, 'rest morning vehicles'
s = s.replace(old, new, 1)

old = """    this.scatterMarker.hide();
    this.crateMarker.hide();
    this.player.setCarry(null);
    this.audio.playSfx('day');
    this.save();
    const transition: DayTransitionState = {
"""
new = """    this.scatterMarker.hide();
    this.crateMarker.hide();
    this.player.setCarry(null);
    this.world.vehicles.sync(nextVehicles, this.world.hf);
    this.audio.playSfx('day');
    this.save();
    const transition: DayTransitionState = {
"""
assert old in s, 'rest sync vehicles'
s = s.replace(old, new, 1)

# finishDayTransition toast
old = """    this.toast('新的一天，新的邮递单已经放在门廊上了。', 'info');
  }
"""
new = """    this.toast('新的一天，新的邮递单已经放在门廊上了。', 'info');
    this.toast('四辆代步车也换了新位置——骑上单车或卡丁车出门吧，地图上有它们的位置。', 'info');
  }
"""
assert old in s, 'finishDayTransition toast'
s = s.replace(old, new, 1)

# 9) simulate drive pose after player events
old = """    const events = this.player.update(dt, this.input, this.orbitYaw, true);
    for (const ev of events) this.onPlayerEvent(ev);
    if (this.modal !== null) return;
"""
new = """    const events = this.player.update(dt, this.input, this.orbitYaw, true);
    for (const ev of events) this.onPlayerEvent(ev);
    if (this.driving) {
      const ds = this.player.driveState();
      if (ds) {
        this.world.vehicles.drivePose(
          this.driving.id,
          this.player.pos.x,
          this.player.pos.y,
          this.player.pos.z,
          this.player.yaw,
          ds.steer,
          ds.lean,
          ds.signedSpeed,
          dt,
        );
      }
    }
    if (this.modal !== null) return;
"""
assert old in s, 'simulate drive pose'
s = s.replace(old, new, 1)

# 10) onPlayerEvent new cases
old = """      case 'launch':
        break;
    }
  }

  /* ------------------------------- 交互 ------------------------------- */
"""
new = """      case 'bump': {
        if (this.elapsed - this.lastBumpAt > 0.45) {
          this.lastBumpAt = this.elapsed;
          this.audio.playSfx('land');
        }
        if (ev.wading && this.elapsed - this.lastBumpToastAt > 3) {
          this.lastBumpToastAt = this.elapsed;
          this.audio.playSfx('hint');
          this.toast('前面是水或陡坎，轮子过不去——按 S 倒一下，或按 E 下车走过去吧。', 'hint');
        }
        break;
      }
      case 'bell':
        this.audio.playSfx('bikeBell');
        this.world.bursts.spawn(new THREE.Vector3(this.player.pos.x, this.player.pos.y + 1.15, this.player.pos.z), {
          count: 3,
          color: '#ffe6a0',
          speed: 0.7,
          scale: 0.38,
          life: 0.4,
          up: 0.6,
        });
        break;
      case 'horn':
        this.audio.playSfx('kartHorn');
        break;
      case 'driveDust':
        this.world.bursts.spawn(
          new THREE.Vector3(
            this.player.pos.x - Math.sin(this.player.yaw) * 0.7,
            this.player.pos.y + 0.15,
            this.player.pos.z - Math.cos(this.player.yaw) * 0.7,
          ),
          {
            count: this.settings.reduceMotion ? 1 : 2,
            color: '#e8d9bd',
            speed: 0.6,
            scale: 0.3,
            life: 0.38,
            up: 0.4,
          },
        );
        break;
      case 'launch':
        break;
    }
  }

  /* ------------------------------- 交互 ------------------------------- */
"""
assert old in s, 'onPlayerEvent cases'
s = s.replace(old, new, 1)

# 11) computeInteraction driving prompt & boarding candidates
old = """    const cands: Candidate[] = [];

    // 正在乘慢车：停靠湖畔站时可下车，行驶中只给一行指引
"""
new = """    const cands: Candidate[] = [];

    // 正在驾驶代步车：只给驾驶指引 + 下车；其余交互（交付、挂灯、上慢车）先下车再说
    if (this.driving) {
      const kind = this.driving.kind;
      const spec = VEHICLE_SPECS[kind];
      this.setPrompt(
        {
          key: 'E',
          text: `停好${spec.name}，下车`,
          sub:
            kind === 'bike'
              ? 'W 踩车 · S 刹车/倒车 · A/D 转向 · Shift 加把劲 · Space 按铃'
              : 'W 油门 · S 刹车/倒车 · A/D 转向 · Shift 加把劲 · Space 鸣笛',
        },
        () => this.dismountVehicle(),
      );
      return;
    }

    // 正在乘慢车：停靠湖畔站时可下车，行驶中只给一行指引
"""
assert old in s, 'driving prompt'
s = s.replace(old, new, 1)

old = """    // 邮局长椅
    {
      const a = getAnchor('post_rest');
"""
new = """    // 代步车：随机散布在山谷各处的两辆自行车与两辆卡丁车
    for (const v of s.vehicles ?? []) {
      const spec = VEHICLE_SPECS[v.kind];
      const gy = this.world.hf.getHeight(v.x, v.z);
      const d = near(v.x, v.z, 3.0, gy);
      if (d < 0) continue;
      cands.push({
        key: 'E',
        text: `${spec.mountVerb}${spec.name} · ${spec.nickname}`,
        sub:
          v.kind === 'bike'
            ? 'W 踩车 · Shift 加把劲 · Space 按铃'
            : 'W 油门 · Shift 加把劲 · Space 鸣笛',
        dist: d,
        action: () => this.mountVehicle(v),
      });
    }
    // 邮局长椅
    {
      const a = getAnchor('post_rest');
"""
assert old in s, 'vehicle candidates'
s = s.replace(old, new, 1)

# 12) camera updates
old = """      const gliding = player.mode === 'glide';
      const riding = this.riding;
      if (!this.input.dragging && this.elapsed - this.lastDragTime > 1.1) {
        const moving = gliding || riding || player.speed > 0.6;
        if (moving) {
          const k = 1 - Math.exp(-dt * (gliding ? 3.0 : riding ? 2.2 : 1.15));
          const targetYaw = riding
            ? player.yaw - 0.44 * Math.sign(Math.sin(player.yaw) || 1)
            : player.yaw;
          this.orbitYaw = lerpAngle(this.orbitYaw, targetYaw, k);
          if (gliding) {
            this.orbitPitch = damp(this.orbitPitch, 0.3, 1.4, dt);
            this.camDistTarget = damp(this.camDistTarget, 8.6, 1.2, dt);
          } else if (riding) {
            // 车厢里镜头绕到北侧斜后方：不穿进车厢，还能越过廊台看向湖面
            this.orbitPitch = damp(this.orbitPitch, 0.05, 1.8, dt);
            this.camDistTarget = damp(this.camDistTarget, 7.8, 1.5, dt);
          } else if (this.camDistTarget > 7.8) {
            this.camDistTarget = damp(this.camDistTarget, BALANCE.cameraDistance, 1.0, dt);
          }
        }
      }
"""
new = """      const gliding = player.mode === 'glide';
      const riding = this.riding;
      const driving = this.driving !== null;
      const driveSpec = this.driving ? VEHICLE_SPECS[this.driving.kind] : null;
      if (!this.input.dragging && this.elapsed - this.lastDragTime > 1.1) {
        const moving = gliding || riding || driving || player.speed > 0.6;
        if (moving) {
          const k = 1 - Math.exp(-dt * (gliding ? 3.0 : riding ? 2.2 : driving ? 2.6 : 1.15));
          const targetYaw = riding
            ? player.yaw - 0.44 * Math.sign(Math.sin(player.yaw) || 1)
            : player.yaw;
          this.orbitYaw = lerpAngle(this.orbitYaw, targetYaw, k);
          if (gliding) {
            this.orbitPitch = damp(this.orbitPitch, 0.3, 1.4, dt);
            this.camDistTarget = damp(this.camDistTarget, 8.6, 1.2, dt);
          } else if (riding) {
            // 车厢里镜头绕到北侧斜后方：不穿进车厢，还能越过廊台看向湖面
            this.orbitPitch = damp(this.orbitPitch, 0.05, 1.8, dt);
            this.camDistTarget = damp(this.camDistTarget, 7.8, 1.5, dt);
          } else if (driving) {
            this.orbitPitch = damp(this.orbitPitch, 0.3, 1.6, dt);
            this.camDistTarget = damp(this.camDistTarget, driveSpec?.cameraDistance ?? 7.4, 1.6, dt);
          } else if (this.camDistTarget > 7.8) {
            this.camDistTarget = damp(this.camDistTarget, BALANCE.cameraDistance, 1.0, dt);
          }
        }
      }
"""
assert old in s, 'camera follow vehicles'
s = s.replace(old, new, 1)

old = """    const gliding = player.mode === 'glide';
    const riding = this.riding;
    const targetY = player.pos.y + BALANCE.cameraTargetHeight + (gliding ? 0.3 : 0) + (riding ? 0.2 : 0);
"""
new = """    const gliding = player.mode === 'glide';
    const riding = this.riding;
    const driving = this.driving !== null;
    const driveSpec = this.driving ? VEHICLE_SPECS[this.driving.kind] : null;
    const targetY =
      player.pos.y +
      BALANCE.cameraTargetHeight +
      (gliding ? 0.3 : 0) +
      (riding ? 0.2 : 0) +
      (driving && driveSpec ? (driveSpec.kind === 'bike' ? 0.62 : 0.3) : 0);
"""
assert old in s, 'camera targetY vehicles'
s = s.replace(old, new, 1)

old = """    const lookAhead = gliding ? 1.1 : riding ? 2.6 : 0;
"""
new = """    const lookAhead = gliding ? 1.1 : riding ? 2.6 : driving ? (driveSpec?.kind === 'kart' ? 2.6 : 1.8) : 0;
"""
assert old in s, 'camera lookAhead vehicles'
s = s.replace(old, new, 1)

old = """    const targetFov = gliding ? 63 : riding ? 60 : player.speed > 5.4 ? 58 : 55;
"""
new = """    const targetFov = gliding
      ? 63
      : riding
        ? 60
        : driving
          ? Math.min(64, 56 + player.speed * 0.5)
          : player.speed > 5.4
            ? 58
            : 55;
"""
assert old in s, 'camera FOV vehicles'
s = s.replace(old, new, 1)

# 13) debugTeleport stop driving
old = """  debugTeleport(target: string | [number, number], yaw?: number): void {
    if (this.modal !== null) this.setModalInternal(null);
    if (this.riding) {
      this.riding = false;
      this.player.endRide();
    }
"""
new = """  debugTeleport(target: string | [number, number], yaw?: number): void {
    if (this.modal !== null) this.setModalInternal(null);
    if (this.driving) {
      const cur = this.stopDriving(true);
      if (cur) this.player.teleport(cur.x, cur.z, cur.yaw);
    }
    if (this.riding) {
      this.riding = false;
      this.player.endRide();
    }
"""
assert old in s, 'debugTeleport stop driving'
s = s.replace(old, new, 1)

# 14) debugSetDay vehicles
old = """  debugSetDay(day: number, seed?: number): void {
    if (!this.session) return;
    const s = this.session;
    const sd = seed ?? s.seed;
    const next = generateSheet(day, sd);
    this.session = { ...s, day, seed: sd, minutes: MORNING_MINUTES, sheet: next, carry: null, groundCrate: null, scattered: null, trackedQuestId: next.quests[0]?.id ?? null };
    this.world.crate.group.visible = false;
"""
new = """  debugSetDay(day: number, seed?: number): void {
    if (!this.session) return;
    if (this.driving) {
      const cur = this.stopDriving(true);
      if (cur) this.player.teleport(cur.x, cur.z, cur.yaw);
    }
    const s0 = this.session;
    const sd = seed ?? s0.seed;
    const next = generateSheet(day, sd);
    const nextVehicles = this.rollVehicles(day, sd);
    this.session = {
      ...s0,
      day,
      seed: sd,
      minutes: MORNING_MINUTES,
      sheet: next,
      vehicles: nextVehicles,
      carry: null,
      groundCrate: null,
      scattered: null,
      trackedQuestId: next.quests[0]?.id ?? null,
    };
    this.world.vehicles.sync(nextVehicles, this.world.hf);
    this.world.crate.group.visible = false;
"""
assert old in s, 'debugSetDay vehicles'
s = s.replace(old, new, 1)

# 15) debugSnapshot fields
old = """    return {
      riding: this.riding,
      train: {
"""
new = """    return {
      riding: this.riding,
      driving: this.driving
        ? {
            id: this.driving.id,
            kind: this.driving.kind,
            speed: Math.round(this.player.speed * 100) / 100,
            steer: Math.round((this.player.driveState()?.steer ?? 0) * 100) / 100,
            lean: Math.round((this.player.driveState()?.lean ?? 0) * 100) / 100,
          }
        : null,
      vehicles: s ? s.vehicles ?? [] : [],
      train: {
"""
assert old in s, 'debugSnapshot vehicles'
s = s.replace(old, new, 1)

io.open(p, 'w', encoding='utf-8').write(s)
print('game vehicles patch ok')

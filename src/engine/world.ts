import * as THREE from 'three';
import type { QualityProfile, ResolvedQuality } from '../app/config';
import { QUALITY_PROFILES } from '../app/config';
import { NPCS, WORLD, getSurfaceHeightAt, type NpcDef } from '../core/world/blueprint';
import { Heightfield } from '../core/world/heightfield';
import { getAnchor } from '../core/world/blueprint';
import { CharacterRig } from './characters';
import { AmusementPark } from './amusement';
import { CaveBoatTour } from './cave';
import { FlowerSystem, GrassSystem } from './grass';
import { makeGlowTexture, makePetalTexture } from './materials';
import { buildPaths } from './paths';
import { buildProps, type PropsResult } from './props';
import { buildRailway } from './railway';
import { sampleEnvironment, SkySystem, type Environment } from './sky';
import { buildTerrain, type TerrainResult } from './terrain';
import {
  BurstPool,
  createCrate,
  FireflyField,
  launchCrate,
  PetalField,
  PickupMarker,
  SmokePuffs,
  TargetBeacon,
  ThermalVisuals,
  updateCrate,
  type FallingCrate,
} from './vfx';
import { WaterSystem } from './water';
import { TrainSystem } from './train';
import { VehicleFleet } from './vehicles';
import { WeatherSystem } from './weather';
import type { WeatherKind } from '../core/weather';

export interface WorldProgress {
  (fraction: number, label: string): void;
}

export interface NpcRuntime {
  def: NpcDef;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  waveTimer: number;
  cheerTimer: number;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export class World {
  readonly scene = new THREE.Scene();
  readonly hf: Heightfield;
  readonly quality: ResolvedQuality;
  readonly profile: QualityProfile;

  terrain!: TerrainResult;
  water!: WaterSystem;
  sky!: SkySystem;
  props!: PropsResult;
  grass!: GrassSystem;
  flowers!: FlowerSystem;
  railway!: import('./railway').RailwayResult;
  train!: TrainSystem;
  park!: AmusementPark;
  cave!: CaveBoatTour;
  weather!: WeatherSystem;
  vehicles!: VehicleFleet;
  readonly npcs = new Map<string, NpcRuntime>();

  petals!: PetalField;
  fireflies!: FireflyField;
  thermals!: ThermalVisuals;
  bursts!: BurstPool;
  beacon!: TargetBeacon;
  pickupMarker!: PickupMarker;
  smoke!: SmokePuffs;
  readonly crate: FallingCrate = createCrate();

  private activeRingId: string | null = null;
  private glowTex!: THREE.Texture;
  private petalTex!: THREE.Texture;
  private buntingUnlocked = false;
  private env: Environment;

  constructor(quality: ResolvedQuality) {
    this.quality = quality;
    this.profile = QUALITY_PROFILES[quality];
    this.hf = new Heightfield();
    this.env = sampleEnvironment(9 * 60);
    this.scene.background = new THREE.Color('#c9e0dd');
    this.scene.add(this.crate.group);
  }

  async build(progress: WorldProgress): Promise<void> {
    const q = this.profile;
    this.glowTex = makeGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    this.petalTex = makePetalTexture();

    progress(0.06, '铺开青岚谷的山丘与草坡…');
    await nextFrame();
    this.terrain = buildTerrain(this.hf);
    this.scene.add(this.terrain.group);

    progress(0.24, '让风吹过镜湖…');
    await nextFrame();
    this.water = new WaterSystem(this.terrain.textures.maskTex);
    this.scene.add(this.water.mesh);
    this.sky = new SkySystem(this.scene, this.quality);

    progress(0.36, '铺设铁轨、栈桥与乡间小路…');
    await nextFrame();
    this.scene.add(buildPaths(this.hf));
    this.railway = buildRailway(this.hf);
    this.scene.add(this.railway.group);

    progress(0.48, '搭起邮局、学堂、风车、云轮乐园与萤晶溶洞…');
    await nextFrame();
    this.props = buildProps(this.hf);
    this.scene.add(this.props.group);
    this.park = new AmusementPark(this.hf, {
      glowTex: this.glowTex,
      windowGlowMat: this.props.windowGlowMat,
    });
    this.cave = new CaveBoatTour({ glowTex: this.glowTex });
    this.scene.add(this.park.group, this.cave.group);
    this.props.colliders.push(...this.park.colliders, ...this.cave.colliders);

    progress(0.64, '种下松林、阔叶树与草场的野花…');
    await nextFrame();
    const veg = await import('./vegetation');
    const vegetation = veg.buildVegetation(this.hf, q);
    this.scene.add(vegetation.group);

    progress(0.78, '给山坡铺上会随风摆动的草…');
    await nextFrame();
    this.grass = new GrassSystem(
      q.grassCount,
      q.grassTile,
      this.terrain.textures.heightTex,
      this.terrain.textures.maskTex,
    );
    this.scene.add(this.grass.mesh);
    this.flowers = new FlowerSystem(q.flowerCount, this.hf, this.terrain.maskData, this.terrain.textures.maskTex);
    this.scene.add(this.flowers.mesh);

    progress(0.86, '给镜湖铺上雨丝与薄雾，招呼慢车进站…');
    await nextFrame();
    this.weather = new WeatherSystem(this.scene, this.hf, this.glowTex, this.quality);
    this.train = new TrainSystem(this.railway, {
      windowGlowMat: this.props.windowGlowMat,
      glowTex: this.glowTex,
    });
    this.scene.add(this.train.group);
    this.vehicles = new VehicleFleet();
    this.scene.add(this.vehicles.group);

    progress(0.88, '放飞花瓣、鸟群与萤火虫…');
    await nextFrame();
    this.petals = new PetalField(this.hf, this.quality === 'low' ? 60 : 130, this.petalTex);
    this.scene.add(this.petals.points);
    this.fireflies = new FireflyField(this.hf, this.quality === 'low' ? 50 : 110, this.glowTex);
    this.scene.add(this.fireflies.points);
    this.thermals = new ThermalVisuals(this.hf, this.petalTex);
    this.scene.add(this.thermals.group);
    this.bursts = new BurstPool(this.glowTex, 18);
    this.scene.add(this.bursts.group);
    this.beacon = new TargetBeacon(this.glowTex);
    this.scene.add(this.beacon.group);
    this.pickupMarker = new PickupMarker(this.glowTex);
    this.scene.add(this.pickupMarker.group);
    this.smoke = new SmokePuffs(this.glowTex, new THREE.Vector3(-107.6, this.hf.getHeight(-110, 52) + 7.35, 50.9), 6);
    this.scene.add(this.smoke.group);

    progress(0.94, '喊阿栗、铁皮、老渡、夏老师和谷叔来上班…');
    await nextFrame();
    this.spawnNpcs();

    progress(1, '一切就绪');
    this.updateEnvironment(this.env, new THREE.PerspectiveCamera(), 0, 0);
  }

  private spawnNpcs(): void {
    for (const def of NPCS) {
      const a = getAnchor(def.anchorId);
      const y = this.getWalkHeight(a.x, a.z, 9999, 2) ?? this.hf.getHeight(a.x, a.z);
      const rig = CharacterRig.fromNpc(def);
      rig.root.position.set(a.x, y, a.z);
      // 初始大致面向谷内/南面
      rig.root.rotation.y = 0.2;
      this.scene.add(rig.root);
      this.npcs.set(def.id, { def, rig, x: a.x, y, z: a.z, yaw: 0.2, waveTimer: 0, cheerTimer: 0 });
    }
  }

  /** 采样环境（并保存），同时刷新不需要每帧重算的静态项。 */
  setTime(minutes: number): Environment {
    this.env = sampleEnvironment(minutes);
    return this.env;
  }

  get environment(): Environment {
    return this.env;
  }

  getWalkHeight(x: number, z: number, feetY: number, stepUp = 0.56): number {
    const terrain = this.hf.getHeight(x, z);
    const surface = getSurfaceHeightAt(x, z, feetY, stepUp);
    return surface !== null && surface > terrain ? surface : terrain;
  }

  /** 推开建筑/柱子碰撞体，并把越界玩家柔推回谷内。返回修正后的坐标。 */
  resolveCollisions(x: number, z: number, radius: number): { x: number; z: number } {
    let nx = x;
    let nz = z;
    for (const c of this.props.colliders) {
      const dx = nx - c.x;
      const dz = nz - c.z;
      const min = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min) {
        const d = Math.sqrt(d2);
        if (d < 0.0001) {
          nx = c.x + min;
        } else {
          nx = c.x + (dx / d) * min;
          nz = c.z + (dz / d) * min;
        }
      }
    }
    const r = Math.hypot(nx, nz);
    if (r > WORLD.playableRadius) {
      const k = WORLD.playableRadius / r;
      nx *= k;
      nz *= k;
    }
    return { x: nx, z: nz };
  }

  setHookLit(id: string, lit: boolean): void {
    const hook = this.props.hooks.get(id);
    if (!hook) return;
    hook.lit = lit;
    hook.glassMat.color.set(lit ? '#ffe1a0' : '#77705f');
    hook.glassMat.emissiveIntensity = lit ? 1.9 : 0.04;
    hook.glow.visible = lit;
    hook.light.visible = lit;
    hook.light.intensity = lit ? 14 : 0;
  }

  setActiveRing(ringId: string | null): void {
    this.activeRingId = ringId;
  }

  setBuntingVisible(visible: boolean): void {
    this.buntingUnlocked = visible;
    this.props.bunting.visible = visible;
  }

  waveNpc(npcId: string, seconds = 2.2): void {
    const npc = this.npcs.get(npcId);
    if (npc) npc.waveTimer = seconds;
  }

  cheerNpc(npcId: string, seconds = 1.8): void {
    const npc = this.npcs.get(npcId);
    if (npc) npc.cheerTimer = seconds;
  }

  /** 空投箱从半空落下。 */
  launchDroppedCrate(x: number, y: number, z: number, vx: number, vz: number): void {
    launchCrate(this.crate, x, y, z, vx, vz, (cx, cz) => this.hf.getHeight(cx, cz));
  }

  /** 推进空投箱物理；落地时返回 true。 */
  updateCratePhysics(dt: number): boolean {
    return updateCrate(this.crate, dt);
  }

  setWeatherTarget(kind: WeatherKind): void {
    this.weather?.setTarget(kind);
  }

  setReduceMotion(v: boolean): void {
    this.weather?.setReduceMotion(v);
  }

  /** 每帧调用：天气、环境、风、粒子、NPC 闲置动画等纯表现更新。 */
  updateEnvironment(
    env: Environment,
    camera: THREE.Camera,
    dt: number,
    elapsed: number,
    playerPos?: THREE.Vector3,
    paused = false,
  ): void {
    const camPos = camera.position;
    // 天气先改写入参 env（颜色/雾/日光照度/风/闪电），再由天空、水、草、粒子消费
    this.weather.update(dt, env, camPos, elapsed, paused);
    this.sky.update(env, camera, playerPos ?? new THREE.Vector3(0, 40, 100), dt, elapsed);
    this.water.update(env, camPos, elapsed);
    this.grass.update(env, camPos, elapsed);
    this.flowers.update(dt, camPos, env);
    this.petals.update(env, camPos, elapsed);
    this.fireflies.update(env, camPos, elapsed);
    this.thermals.update(elapsed);
    this.bursts.update(dt);
    this.beacon.update(elapsed);
    this.pickupMarker.update(dt);
    this.smoke.update(elapsed);
    this.train.applyEnv(env, elapsed);
    this.park.applyEnv(env);
    this.cave.applyEnv(env, elapsed);

    // 窗户夜光
    const nightGlow = THREE.MathUtils.smoothstep(env.night, 0.18, 0.72);
    this.props.windowGlowMat.opacity = nightGlow * 0.92;
    // 风车旋转
    this.props.sails.rotation.z -= dt * 0.32 * (0.75 + env.night * 0.2);
    // 解锁的灯：轻微摇曳
    for (const hook of this.props.hooks.values()) {
      if (hook.lit) {
        hook.light.intensity = 13.2 + Math.sin(elapsed * 6.3 + hook.light.position.x) * 1.2;
      }
    }
    // 点亮的圈呼吸缩放
    for (const [id, group] of this.props.ringGroups) {
      const s = id === this.activeRingId ? 1 + Math.sin(elapsed * 3.2) * 0.025 : 1;
      group.scale.setScalar(s);
    }
    // NPC 闲置 / 面向玩家 / 招手
    if (playerPos) {
      for (const npc of this.npcs.values()) {
        const dx = playerPos.x - npc.x;
        const dz = playerPos.z - npc.z;
        const dist = Math.hypot(dx, dz);
        let targetYaw = npc.yaw;
        if (dist < 8.5) targetYaw = Math.atan2(dx, dz);
        let diff = ((targetYaw - npc.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        npc.yaw += diff * Math.min(1, dt * 4.2);
        npc.rig.root.rotation.y = npc.yaw;
        const waving = npc.waveTimer > 0;
        const cheering = !waving && npc.cheerTimer > 0;
        if (npc.waveTimer > 0) npc.waveTimer -= dt;
        if (npc.cheerTimer > 0) npc.cheerTimer -= dt;
        npc.rig.update(dt, { state: 'idle', speed: 0, wave: waving, cheer: cheering });
      }
    }
    if (!this.buntingUnlocked) this.props.bunting.visible = false;
  }
}

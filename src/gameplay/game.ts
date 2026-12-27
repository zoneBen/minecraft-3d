import * as THREE from 'three';
import { registerGameApi, type GameApi, type MapInfo, type ProgressInfo } from '../app/bridge';
import { BALANCE, KEYBINDS, resolveQuality, type ResolvedQuality } from '../app/config';
import { makeGlowTexture } from '../engine/materials';
import { Renderer } from '../engine/renderer';
import { PickupMarker } from '../engine/vfx';
import { World } from '../engine/world';
import { TRAIN, type TrainEvent } from '../engine/train';
import type { ParkEvent } from '../engine/amusement';
import type { CaveEvent } from '../engine/cave';
import type { RidePose } from '../core/amusement';
import {
  VEHICLE_DEFS,
  VEHICLE_SPECS,
  rollVehicleStates,
  type VehicleKind,
  type VehicleSaveState,
} from '../core/vehicles';
import { weatherKindAt, weatherMeta, type WeatherKind } from '../core/weather';
import {
  ANCHORS,
  ANCHOR_BY_ID,
  CAVE,
  NPCS,
  NPC_BY_ID,
  PARK,
  SPAWN,
  getAnchor,
  getSurfaceHeightAt,
  type Anchor,
} from '../core/world/blueprint';
import {
  MORNING_MINUTES,
  REST_NIGHT_MINUTES,
  advanceMinutes,
  dateForDay,
  formatClock,
  formatClockZh,
  isNight,
  normalizeMinutes,
  phaseLabel,
  phaseOf,
  todayIso,
} from '../core/dayCycle';
import { progressionFor } from '../core/progression';
import { generateSheet } from '../core/quests/questGenerator';
import { applyFact, type QuestFact, type ReducerEvent } from '../core/quests/questReducer';
import { currentStep, targetAnchorId, type Quest } from '../core/quests/questTypes';
import {
  createSession,
  defaultStorage,
  loadSession,
  loadSettings,
  mergeSettings,
  saveSession,
  saveSettings,
  DEFAULT_SETTINGS,
  type GameSettings,
  type SessionState,
  type StorageLike,
} from '../core/save';
import { getFullDayStampId, getStampDef } from '../core/stamps';
import { AudioSystem } from './audio';
import { InputSystem } from './input';
import { Player, type PlayerEvent } from './player';
import {
  useUIStore,
  type CompassMarker,
  type DayTransitionState,
  type DialogueState,
  type ModalName,
  type PromptState,
  type ScreenName,
  type TitleSummary,
  type ToastKind,
} from '../ui/store';

declare global {
  interface Window {
    __game?: Game;
  }
}

const LANDMARK_LABELS: Array<{ id: string; label: string }> = [
  { id: 'post_counter', label: '邮局' },
  { id: 'workshop_counter', label: '机修间' },
  { id: 'tin_counter', label: '铁皮铺' },
  { id: 'hook_station', label: '湖畔站' },
  { id: 'npc_xia', label: '学堂' },
  { id: 'npc_gushu', label: '风车坡' },
  { id: 'ridge_lookout', label: '松风岭' },
  { id: 'park_wheel', label: '云轮乐园' },
  { id: 'cave_dock', label: '萤晶溶洞' },
];

type AttractionKind = 'wheel' | 'carousel' | 'swing' | 'slide' | 'boat';

const HOOK_IDS = ['hook_post', 'hook_station', 'hook_school', 'hook_windmill'] as const;

interface Candidate {
  key: string;
  text: string;
  sub?: string;
  dist: number;
  action: (() => void) | null;
}

interface LandingFlight {
  questId: string;
  ringAnchorId: string;
}

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function parseHHMM(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 23 || mm > 59) return null;
  return h * 60 + mm;
}

function bearingDeg(dx: number, dz: number): number {
  // 北 = -z → 0°，东 = +x → 90°
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}

function headingOfYaw(yaw: number): number {
  return bearingDeg(Math.sin(yaw), Math.cos(yaw));
}

export class Game implements GameApi {
  private world: World;
  private renderer: Renderer;
  private input: InputSystem;
  private player: Player;
  private audio: AudioSystem;
  private storage: StorageLike | null;
  private settings: GameSettings;
  private query: URLSearchParams;
  private debugMode: boolean;
  private queryQuality: ResolvedQuality | null;

  private screen: ScreenName = 'loading';
  private modal: ModalName | null = null;
  private session: SessionState | null = null;
  private bootLoad: ReturnType<typeof loadSession> | null = null;
  private riding = false;
  private attraction: AttractionKind | null = null;
  private driving: { id: string; kind: VehicleKind } | null = null;
  private lastBumpAt = -9;
  private lastBumpToastAt = -9;
  private weatherOverride: WeatherKind | null = null;

  private orbitYaw = 0;
  private orbitPitch = BALANCE.cameraPitch;
  private camDist = BALANCE.cameraDistance;
  private camDistTarget = BALANCE.cameraDistance;
  private lastDragTime = -999;
  private playSeconds = 0;

  private elapsed = 0;
  private lastTs = 0;
  private raf = 0;
  private loopStarted = false;
  private autosaveTimer = 0;
  private uiTimer = 0;
  private dayTimer: number | null = null;
  private dayToken = 0;

  private scatterMarker: PickupMarker;
  private crateMarker: PickupMarker;
  private airdropFlight: LandingFlight | null = null;
  private currentAction: (() => void) | null = null;
  private lastPromptSig = '';
  private pendingToasts: Array<{ text: string; kind: ToastKind }> = [];
  private pendingNpcWave: string | null = null;
  private npcLineIndex = new Map<string, number>();
  private lastThermalToastAt = -999;
  private saveWarned = false;
  private dbgFrames = 0;
  private dbgTime = 0;
  private disposed = false;

  private tmpTarget = new THREE.Vector3();
  private tmpCamPos = new THREE.Vector3();

  private constructor(init: {
    world: World;
    renderer: Renderer;
    settings: GameSettings;
    storage: StorageLike | null;
    query: URLSearchParams;
    debugMode: boolean;
    queryQuality: ResolvedQuality | null;
  }) {
    this.world = init.world;
    this.renderer = init.renderer;
    this.settings = init.settings;
    this.storage = init.storage;
    this.query = init.query;
    this.debugMode = init.debugMode;
    this.queryQuality = init.queryQuality;
    this.input = new InputSystem(init.renderer.canvas);
    this.player = new Player(this.world);
    this.audio = new AudioSystem(init.settings);
    const glow = makeGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    this.scatterMarker = new PickupMarker(glow);
    this.crateMarker = new PickupMarker(glow);
    this.crateMarker.group.scale.setScalar(1.25);
    this.world.scene.add(this.scatterMarker.group, this.crateMarker.group);
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw);
    this.world.crate.group.visible = false;
    this.world.setTime(9 * 60 + 25);
    this.world.setReduceMotion(this.settings.reduceMotion);
    useUIStore.getState().setSettings(this.settings);
  }

  /** 启动：建世界（分步更新加载进度），然后进入标题画面。 */
  static async boot(canvas: HTMLCanvasElement): Promise<Game> {
    const store = useUIStore.getState();
    const query = new URLSearchParams(window.location.search);
    const debugMode = query.get('debug') === '1';
    const storage = defaultStorage();
    const settings = loadSettings(storage);
    const q = query.get('quality');
    const queryQuality: ResolvedQuality | null =
      q === 'high' || q === 'medium' || q === 'low' ? q : null;
    const quality = queryQuality ?? resolveQuality(settings.quality);
    store.setLoading({ progress: 0.02, label: '正在准备青岚谷…', error: null });

    let renderer: Renderer;
    try {
      renderer = new Renderer(canvas, quality);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`WebGL 初始化失败，请使用支持 WebGL2 的现代桌面浏览器（Chrome / Edge / Firefox / Safari）。${msg}`, { cause: err });
    }
    const world = new World(quality);
    await world.build((progress, label) => {
      store.setLoading({ progress: Math.min(1, progress), label });
    });
    const game = new Game({ world, renderer, settings, storage, query, debugMode, queryQuality });
    await game.afterBoot();
    return game;
  }

  private async afterBoot(): Promise<void> {
    const load = loadSession(this.storage);
    this.bootLoad = load;
    if (load.status === 'ok') {
      this.setTitleSummaryFromSession(load.session);
    } else if (load.status === 'corrupt') {
      useUIStore.getState().pushToast(`旧存档读取失败，已备份并重新开始：${load.error}`, 'hint');
    }
    useUIStore.getState().setSettings(this.settings);
    useUIStore.getState().setShowDebug(false);
    this.world.setReduceMotion(this.settings.reduceMotion);
    registerGameApi(this);
    if (this.debugMode) window.__game = this;
    window.addEventListener('beforeunload', this.onBeforeUnload);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.renderer.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.enterTitle(true);
  }

  private onBeforeUnload = (): void => {
    if (this.screen === 'playing' && this.session) this.save();
  };

  private onVisibility = (): void => {
    if (document.hidden && this.screen === 'playing' && this.session) {
      this.save();
      this.input.clearEdges();
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    useUIStore.getState().pushToast('画面渲染暂时中断，正在尝试恢复…', 'hint');
  };

  private setTitleSummaryFromSession(s: SessionState): void {
    const prog = progressionFor(s.stamps);
    const summary: TitleSummary = { day: s.day, stampCount: prog.total, rankTitle: prog.rank.title };
    useUIStore.getState().setTitleSave(summary);
  }

  /* ------------------------------- 标题画面 ------------------------------- */

  private enterTitle(initial: boolean): void {
    this.screen = 'title';
    this.setModalInternal(null);
    if (this.riding) {
      this.riding = false;
      this.player.endRide();
    }
    this.resetAttraction(false);
    if (this.driving) {
      this.driving = null;
      this.player.endDrive();
    }
    this.weatherOverride = null;
    this.session = null;
    this.currentAction = null;
    useUIStore.getState().setScreen('title');
    useUIStore.getState().setPrompt(null);
    useUIStore.getState().setDialogue(null);
    useUIStore.getState().setRest(null);
    this.input.setEnabled(false);
    this.input.clearEdges();
    const st = useUIStore.getState();
    if (initial && this.bootLoad?.status === 'ok') this.setTitleSummaryFromSession(this.bootLoad.session);
    else if (!initial && st.titleSave === null) st.setTitleSave(null);
    if (!this.loopStarted) {
      this.loopStarted = true;
      this.lastTs = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  private frameTitle(dt: number): void {
    const world = this.world;
    const env = world.setTime(9 * 60 + 25);
    world.setWeatherTarget('clear');
    const cam = this.renderer.camera;
    const sway = Math.sin(this.elapsed * 0.05);
    cam.position.set(-76 + sway * 7, 50 + Math.sin(this.elapsed * 0.07) * 1.4, 168 + Math.cos(this.elapsed * 0.04) * 5);
    cam.lookAt(42, 30, 280);
    this.player.update(dt, this.input, 0, false);
    world.updateEnvironment(env, cam, dt, this.elapsed, this.player.pos, false);
    this.audio.update(dt, 'day', 0, false, false, { rain: 0, cloudy: 0, mist: 0 });
    this.renderer.render(world.scene, { exposure: env.exposure, night: env.night, elapsed: this.elapsed });
  }

  startNewGame(): void {
    this.audio.unlock('day');
    const params = this.query;
    let seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    const seedParam = params.get('seed');
    if (seedParam && /^\d+$/.test(seedParam)) seed = Number(seedParam) >>> 0;
    const startDate = params.get('date') || todayIso();
    let session = createSession(seed, startDate);
    if (this.debugMode) {
      const dayParam = params.get('day');
      if (dayParam) {
        const d = Math.max(1, Math.min(9999, parseInt(dayParam, 10) || 1));
        session = { ...session, day: d, sheet: generateSheet(d, seed), trackedQuestId: null };
      }
      const timeParam = params.get('time');
      if (timeParam) {
        const m = parseHHMM(timeParam);
        if (m !== null) session = { ...session, minutes: m };
      }
    }
    if (!session.trackedQuestId) session = { ...session, trackedQuestId: session.sheet.quests[0]?.id ?? null };
    this.session = session;
    this.playSeconds = 0;
    this.enterPlaying(true);
  }

  continueGame(): void {
    // 始终优先读取当前存储（可能比启动时更新，例如「回到标题」前刚保存过）
    const res = loadSession(this.storage);
    const s: SessionState | null =
      res.status === 'ok' ? res.session : this.bootLoad?.status === 'ok' ? this.bootLoad.session : null;
    if (!s) {
      this.startNewGame();
      return;
    }
    this.audio.unlock(phaseOf(s.minutes));
    this.session = { ...s };
    this.playSeconds = s.stats.playSeconds;
    this.enterPlaying(false);
  }

  private enterPlaying(fresh: boolean): void {
    if (!this.session) return;
    this.screen = 'playing';
    useUIStore.getState().setScreen('playing');
    this.setModalInternal(null);
    this.world.crate.group.visible = false;
    this.airdropFlight = null;
    this.riding = false;
    this.player.endRide();
    this.resetAttraction(false);
    this.driving = null;
    this.player.endDrive();
    this.ensureVehicles();
    this.weatherOverride = null;
    this.scatterMarker.hide();
    this.crateMarker.hide();
    this.pendingToasts = [];
    this.pendingNpcWave = null;
    this.world.setReduceMotion(this.settings.reduceMotion);
    const p = this.session.player;
    let sx = p.x;
    let sz = p.z;
    if (
      !Number.isFinite(sx) ||
      !Number.isFinite(sz) ||
      (this.world.hf.getHeight(sx, sz) < 0.4 && this.world.getWalkHeight(sx, sz, 9999, 2.4) < 0.4)
    ) {
      sx = SPAWN.x;
      sz = SPAWN.z;
    }
    this.player.teleport(sx, sz, p.yaw);
    this.orbitYaw = p.yaw;
    this.orbitPitch = BALANCE.cameraPitch;
    this.camDist = BALANCE.cameraDistance;
    this.camDistTarget = BALANCE.cameraDistance;
    this.lastDragTime = -999;
    this.syncFromSession();
    this.uiTimer = 0;
    this.autosaveTimer = 0;
    this.save();
    if (fresh) {
      this.openSheetInternal();
      if (this.session.day === 1) {
        this.pendingHintsAfterFirstSheet = true;
      }
    } else {
      this.toast(`欢迎回来 · 第 ${this.session.day} 天`, 'info');
    }
  }

  private pendingHintsAfterFirstSheet = false;

  /* ------------------------------- 存档同步 ------------------------------- */

  private anchorGround(a: Anchor): number {
    return this.world.getWalkHeight(a.x, a.z, 9999, 2.4);
  }

  private groundY(x: number, z: number): number {
    return this.world.getWalkHeight(x, z, 9999, 1.2);
  }

  private applyCosmetics(): void {
    if (!this.session) return;
    const prog = progressionFor(this.session.stamps);
    const ids = new Set(prog.unlocked.map((u) => u.id));
    const ribbon = ids.has('ribbon-indigo') ? '#3f5f96' : ids.has('ribbon-red') ? '#c94f38' : null;
    this.player.setUnlocks(
      { acorn: ids.has('charm-acorn'), crane: ids.has('charm-crane'), star: ids.has('charm-star') },
      ribbon,
    );
    this.world.setBuntingVisible(ids.has('flags'));
  }

  private syncFromSession(): void {
    const s = this.session;
    if (!s) return;
    this.player.gliderUnlocked = !!s.flags.gliderUnlocked;
    this.applyCosmetics();
    for (const id of HOOK_IDS) this.world.setHookLit(id, !!s.flags[`lamp:${id}`]);
    this.player.setCarry(s.carry && s.carry.state === 'ok' ? s.carry.kind : null);
    // 散落物
    if (s.scattered && s.carry?.state === 'scattered') {
      const gy = this.groundY(s.scattered.x, s.scattered.z);
      this.scatterMarker.show(s.scattered.x, gy, s.scattered.z);
    } else {
      this.scatterMarker.hide();
    }
    // 地上的空投箱
    if (s.groundCrate) {
      const geom = this.world.crate;
      const gy = this.groundY(s.groundCrate.x, s.groundCrate.z);
      geom.x = s.groundCrate.x;
      geom.z = s.groundCrate.z;
      geom.y = gy;
      geom.landed = true;
      geom.group.visible = true;
      geom.group.position.set(geom.x, geom.y, geom.z);
      const chute = geom.group.getObjectByName('parachute');
      if (chute) chute.visible = false;
      this.crateMarker.show(geom.x, gy, geom.z);
    } else {
      this.world.crate.group.visible = false;
      this.crateMarker.hide();
    }
    this.airdropFlight = null;
    this.updateBeacon();
    this.updateHud();
    this.updateCompass();
  }

  private snapshotForSave(): SessionState | null {
    if (!this.session) return null;
    const s = this.session;
    let player = { x: this.player.pos.x, z: this.player.pos.z, yaw: this.player.yaw };
    let vehicles = (s.vehicles ?? []).map((v) => ({ ...v }));
    if (this.player.mode === 'ride') {
      const spot = this.attraction ? this.attractionAlight(this.attraction) : TRAIN.alight;
      player = { x: spot.x, z: spot.z, yaw: spot.yaw };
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

  save(): boolean {
    const snap = this.snapshotForSave();
    if (!snap) return false;
    this.session = { ...snap };
    const ok = saveSession(this.storage, snap);
    if (!ok && !this.saveWarned) {
      this.saveWarned = true;
      useUIStore.getState().pushToast('自动存档失败：浏览器存储不可用或已满。', 'hint');
    }
    return ok;
  }

  /* ------------------------------- 弹层 ------------------------------- */

  private syncInputEnabled(): void {
    this.input.setEnabled(this.screen === 'playing' && this.modal === null);
  }

  private setModalInternal(modal: ModalName | null): void {
    this.modal = modal;
    useUIStore.getState().setModal(modal);
    this.syncInputEnabled();
    this.input.clearEdges();
  }

  private toggleInfo(name: 'sheet' | 'stamps' | 'map'): void {
    if (this.screen !== 'playing' || !this.session) return;
    if (this.modal === name) {
      this.closeModal();
      return;
    }
    if (this.modal !== null && !['sheet', 'stamps', 'map'].includes(this.modal)) return;
    if (name === 'sheet') this.updateHud();
    this.setModalInternal(name);
    this.audio.playSfx('open');
  }

  openSheet(): void {
    this.toggleInfo('sheet');
  }

  openStamps(): void {
    this.toggleInfo('stamps');
  }

  openMap(): void {
    this.toggleInfo('map');
  }

  private openSheetInternal(): void {
    if (this.screen !== 'playing' || !this.session) return;
    this.updateHud();
    this.setModalInternal('sheet');
  }

  openPause(): void {
    if (this.screen !== 'playing' || this.modal !== null) return;
    this.setModalInternal('pause');
    this.audio.playSfx('open');
  }

  openSettings(): void {
    const fromPause = this.screen === 'playing' && this.modal === 'pause';
    useUIStore.getState().setSettingsReturnToPause(fromPause);
    this.setModalInternal('settings');
    this.audio.playSfx('open');
  }

  closeModal(): void {
    if (this.modal === null) return;
    if (this.modal === 'dayTransition') {
      this.dismissDayTransition();
      return;
    }
    if (this.modal === 'dialogue') {
      this.closeDialogue();
      return;
    }
    if (this.modal === 'rest') useUIStore.getState().setRest(null);
    this.setModalInternal(null);
    this.audio.playSfx('close');
    if (this.pendingHintsAfterFirstSheet) {
      this.pendingHintsAfterFirstSheet = false;
      this.toast('跟着罗盘上的金色小点走；靠近目标后按 E 互动。', 'info');
    }
  }

  backFromSettings(): void {
    const st = useUIStore.getState();
    if (st.settingsReturnToPause && this.screen === 'playing') {
      st.setSettingsReturnToPause(false);
      this.setModalInternal('pause');
    } else {
      st.setSettingsReturnToPause(false);
      this.setModalInternal(null);
    }
    this.audio.playSfx('close');
  }

  trackQuest(id: string): void {
    if (!this.session) return;
    const q = this.session.sheet.quests.find((x) => x.id === id);
    if (!q || q.status !== 'active') return;
    this.session = { ...this.session, trackedQuestId: id };
    this.updateBeacon();
    this.updateHud();
    this.updateCompass();
    this.audio.playSfx('click');
    this.save();
  }

  changeSetting<K extends keyof GameSettings>(key: K, value: GameSettings[K]): void {
    const next = mergeSettings({ ...this.settings, [key]: value });
    this.settings = next;
    useUIStore.getState().setSettings(next);
    saveSettings(this.storage, next);
    this.audio.setSettings(next);
    if (key === 'reduceMotion') this.world.setReduceMotion(next.reduceMotion);
    if (key === 'quality') {
      const q = this.queryQuality && this.settings.quality === 'auto' ? this.queryQuality : resolveQuality(next.quality);
      this.renderer.applyQuality(q);
      this.toast('画质档位已切换（植被密度等将在下次进入时完全生效）。', 'info');
    }
  }

  resetSettings(): void {
    const next = mergeSettings({ ...DEFAULT_SETTINGS });
    this.settings = next;
    useUIStore.getState().setSettings(next);
    saveSettings(this.storage, next);
    this.audio.setSettings(next);
    this.world.setReduceMotion(next.reduceMotion);
    this.renderer.applyQuality(resolveQuality(next.quality));
  }

  returnToTitle(): void {
    if (this.screen === 'playing') this.save();
    if (this.dayTimer !== null) {
      window.clearTimeout(this.dayTimer);
      this.dayTimer = null;
    }
    this.dayToken++;
    if (this.session) this.setTitleSummaryFromSession(this.session);
    this.enterTitle(false);
    this.audio.playSfx('close');
  }

  restartNewGame(): void {
    if (this.dayTimer !== null) {
      window.clearTimeout(this.dayTimer);
      this.dayTimer = null;
    }
    this.dayToken++;
    this.startNewGame();
  }

  requestRescue(): void {
    if (this.screen !== 'playing' || !this.session) return;
    if (this.driving) {
      const cur = this.stopDriving(true);
      if (cur) this.player.teleport(cur.x, cur.z, cur.yaw);
    }
    if (this.riding) {
      this.riding = false;
      this.player.endRide();
    }
    this.resetAttraction(false);
    this.player.teleport(SPAWN.x, SPAWN.z, SPAWN.yaw);
    this.orbitYaw = SPAWN.yaw;
    this.orbitPitch = BALANCE.cameraPitch;
    this.camDistTarget = BALANCE.cameraDistance;
    this.setModalInternal(null);
    this.toast('已经回到风禾邮局门前的草坡上。', 'info');
    this.save();
  }

  /* --------------------------- 代步车：自行车 / 卡丁车 --------------------------- */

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
    this.camDist = BALANCE.cameraDistance + 0.3;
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

  /* ------------------------------- 天气与慢车 ------------------------------- */

  private weatherKind(): WeatherKind {
    if (this.weatherOverride) return this.weatherOverride;
    if (!this.session) return 'clear';
    return weatherKindAt(this.session.seed, this.session.day, this.session.minutes);
  }

  private onTrainEvent(ev: TrainEvent): void {
    const station = getAnchor('npc_laodu');
    const nearStation = Math.hypot(this.player.pos.x - station.x, this.player.pos.z - station.z) < 115;
    if (ev === 'arriveStation') {
      if (this.riding) {
        this.audio.playSfx('bell');
        this.toast('慢车回到湖畔站，停靠片刻——按 E 可以下车。', 'info');
      } else if (nearStation) {
        this.audio.playSfx('whistle');
        this.audio.playSfx('bell');
        this.toast('慢车进站了，停靠约 12 秒——到站台边按 E 上车。', 'info');
      }
    } else if (ev === 'departStation') {
      if (this.riding) {
        this.audio.playSfx('whistle');
        this.toast('慢车出发啦，扶好栏杆，前面就是镜湖栈桥。', 'info');
      } else if (nearStation) {
        this.audio.playSfx('whistle');
      }
    } else if (ev === 'arriveOut') {
      if (this.riding) {
        this.audio.playSfx('bell');
        this.toast('慢车在湖心折返点停一小会儿，马上就要回湖畔站了。', 'info');
      }
    } else if (ev === 'departOut') {
      if (this.riding) this.audio.playSfx('bell');
    }
  }

  private boardTrain(): void {
    if (!this.world.train.isAtStation()) {
      this.audio.playSfx('hint');
      this.toast('慢车刚刚开走，下一班很快就来。', 'hint');
      return;
    }
    this.riding = true;
    this.player.startRide();
    const seat = this.world.train.seatPose();
    this.player.setRideSeat(seat.x, seat.y, seat.z, seat.yaw, seat.speed);
    this.player.yaw = seat.yaw;
    this.player.pos.set(seat.x, seat.y, seat.z);
    this.orbitYaw = seat.yaw - 0.44 * Math.sign(Math.sin(seat.yaw) || 1);
    this.orbitPitch = 0.05;
    this.camDist = 6.8;
    this.camDistTarget = 7.8;
    this.lastDragTime = this.elapsed;
    this.audio.playSfx('bell');
    this.toast('上车啦！慢车会在湖畔站停靠约 12 秒；开到湖心折返点再回站，停稳后按 E 下车。', 'info');
    this.updateHud();
    this.updateCompass();
    this.save();
  }

  private alightTrain(): void {
    if (!this.riding || !this.world.train.isAtStation()) return;
    this.riding = false;
    this.player.endRide();
    this.player.teleport(TRAIN.alight.x, TRAIN.alight.z, TRAIN.alight.yaw);
    this.orbitYaw = TRAIN.alight.yaw;
    this.orbitPitch = BALANCE.cameraPitch;
    this.camDistTarget = BALANCE.cameraDistance;
    this.lastDragTime = -999;
    this.audio.playSfx('bell');
    this.toast('稳稳下车，湖畔站到了。', 'info');
    this.updateBeacon();
    this.updateHud();
    this.updateCompass();
    this.save();
  }

  /* --------------------------- 云轮乐园与萤晶溶洞 --------------------------- */

  private attractionAlight(kind: AttractionKind): { x: number; z: number; yaw: number } {
    switch (kind) {
      case 'wheel':
        return PARK.wheel.alight;
      case 'carousel':
        return PARK.carousel.alight;
      case 'swing':
        return PARK.swing.alight;
      case 'slide':
        return PARK.slide.alight;
      case 'boat':
        return CAVE.boatAlight;
    }
  }

  private attractionSeat(kind: AttractionKind): RidePose {
    switch (kind) {
      case 'wheel':
        return this.world.park.wheelSeat();
      case 'carousel':
        return this.world.park.carouselSeat();
      case 'swing':
        return this.world.park.swingSeat();
      case 'slide':
        return this.world.park.slideSeat();
      case 'boat':
        return this.world.cave.seatPose();
    }
  }

  /** 退出当前游乐设施；teleportToExit=true 时把角色送回该设施的落脚点。 */
  private resetAttraction(teleportToExit: boolean): void {
    if (!this.attraction) return;
    const kind = this.attraction;
    this.attraction = null;
    this.world.park.cancelRides();
    this.world.cave.cancelTour();
    this.player.endRide();
    if (teleportToExit) {
      const spot = this.attractionAlight(kind);
      this.player.teleport(spot.x, spot.z, spot.yaw);
      this.orbitYaw = spot.yaw;
      this.orbitPitch = BALANCE.cameraPitch;
      this.camDistTarget = BALANCE.cameraDistance;
      this.camDist = Math.min(this.camDist, BALANCE.cameraDistance + 0.8);
      this.lastDragTime = -999;
    }
  }

  private enterAttraction(
    kind: AttractionKind,
    orbitYaw: number,
    orbitPitch: number,
    camDist: number,
    camDistTarget: number,
    toastText: string,
  ): void {
    this.attraction = kind;
    this.player.startRide();
    const pose = this.attractionSeat(kind);
    this.player.setRideSeat(pose.x, pose.y, pose.z, pose.yaw, pose.speed);
    this.player.yaw = pose.yaw;
    this.player.pos.set(pose.x, pose.y, pose.z);
    this.orbitYaw = orbitYaw;
    this.orbitPitch = orbitPitch;
    this.camDist = camDist;
    this.camDistTarget = camDistTarget;
    this.lastDragTime = this.elapsed;
    this.audio.playSfx('bell');
    this.toast(toastText, 'info');
    this.updateHud();
    this.updateCompass();
    this.save();
  }

  private finishAttraction(kind: AttractionKind, toastText: string): void {
    if (this.attraction !== kind) return;
    this.attraction = null;
    this.world.park.cancelRides();
    this.world.cave.cancelTour();
    this.player.endRide();
    const spot = this.attractionAlight(kind);
    this.player.teleport(spot.x, spot.z, spot.yaw);
    this.orbitYaw = spot.yaw;
    this.orbitPitch = BALANCE.cameraPitch;
    this.camDistTarget = BALANCE.cameraDistance;
    this.camDist = Math.min(this.camDist, BALANCE.cameraDistance + 0.8);
    this.lastDragTime = -999;
    this.audio.playSfx('bell');
    this.toast(toastText, 'success');
    this.updateBeacon();
    this.updateHud();
    this.updateCompass();
    this.save();
  }

  private boardWheel(): void {
    if (this.attraction || this.world.park.activeRide) return;
    this.world.park.startWheelRide();
    this.enterAttraction('wheel', 0.32, 0.08, 10.5, 11.5, '摩天轮慢慢升起来了——转完一整圈就会稳稳回到地面。');
  }

  private boardCarousel(): void {
    if (this.attraction || this.world.park.activeRide) return;
    this.world.park.startCarouselRide();
    const pose = this.world.park.carouselSeat();
    this.enterAttraction('carousel', pose.yaw + Math.PI / 2, 0.18, 8.4, 9.2, '骑上旋转木马啦，转两圈大约 12 秒。');
  }

  private boardSwing(): void {
    if (this.attraction || this.world.park.activeRide) return;
    this.world.park.startSwingRide();
    const pose = this.world.park.swingSeat();
    this.enterAttraction('swing', pose.yaw + Math.PI / 2, 0.16, 8.8, 9.6, '云朵飞椅起飞啦，抓住扶手转两圈。');
  }

  private startSlide(): void {
    if (this.attraction || this.world.park.activeRide) return;
    this.world.park.startSlideRide();
    const pose = this.world.park.slideSeat();
    this.enterAttraction('slide', pose.yaw - 0.22, 0.24, 7.6, 8.2, '从彩虹滑梯滑下去啦——抓稳！');
  }

  private boardBoat(): void {
    if (this.attraction || this.world.cave.isTouring()) return;
    this.world.cave.startTour();
    const pose = this.world.cave.seatPose();
    this.enterAttraction(
      'boat',
      pose.yaw,
      0.14,
      8.4,
      9.4,
      '溶洞游船出发！小船会自己载你穿过洞口看萤晶，再原路回到码头。',
    );
  }

  private onParkEvent(ev: ParkEvent): void {
    if (ev === 'wheelDone' && this.attraction === 'wheel') {
      this.finishAttraction('wheel', '摩天轮转完一整圈，稳稳回到地面。');
    } else if (ev === 'carouselDone' && this.attraction === 'carousel') {
      this.finishAttraction('carousel', '旋转木马停下啦，慢慢下来吧。');
    } else if (ev === 'swingDone' && this.attraction === 'swing') {
      this.finishAttraction('swing', '云朵飞椅落回地面，脚踩实地啦。');
    } else if (ev === 'slideDone' && this.attraction === 'slide') {
      this.finishAttraction('slide', '滑到草地上啦！彩虹滑梯真痛快。');
    }
  }

  private onCaveEvent(ev: CaveEvent): void {
    if (ev === 'boatEnterCave') {
      this.audio.playSfx('thermal');
      this.toast('小船钻进洞口啦——抬头看，洞顶全是会发光的萤晶。', 'info');
    } else if (ev === 'boatCrystal') {
      this.audio.playSfx('unlock');
      this.toast('到洞厅中央了！青蓝、紫水晶和暖晶把水面照得亮晶晶的。', 'info');
    } else if (ev === 'boatWaterfall') {
      this.audio.playSfx('splash');
      this.toast('洞厅深处有一道地下瀑布，水雾里像撒了一把星星。', 'info');
    } else if (ev === 'boatDone' && this.attraction === 'boat') {
      this.finishAttraction('boat', '小船靠回溶洞码头，慢慢下船吧。');
    }
  }

  /* ------------------------------- 休息与换日 ------------------------------- */

  private openRest(): void {
    const s = this.session;
    if (!s) return;
    const activeCount = s.sheet.quests.filter((q) => q.status === 'active').length;
    const m = normalizeMinutes(s.minutes);
    const canRestNight = m < REST_NIGHT_MINUTES && m >= MORNING_MINUTES;
    useUIStore.getState().setRest({
      activeCount,
      canRestNight,
      nightLabel: `今天 ${formatClock(REST_NIGHT_MINUTES)}`,
      nightNow: isNight(s.minutes),
      currentClock: formatClockZh(s.minutes),
    });
    this.setModalInternal('rest');
    this.audio.playSfx('open');
  }

  cancelRest(): void {
    useUIStore.getState().setRest(null);
    this.setModalInternal(null);
    this.audio.playSfx('close');
  }

  rest(kind: 'night' | 'morning'): void {
    let s = this.session;
    if (!s) return;
    if (this.driving) {
      const cur = this.stopDriving(true);
      if (cur) this.player.teleport(cur.x, cur.z, cur.yaw);
      s = this.session!;
    }
    if (this.riding) {
      this.riding = false;
      this.player.endRide();
      this.player.teleport(TRAIN.alight.x, TRAIN.alight.z, TRAIN.alight.yaw);
      this.orbitYaw = TRAIN.alight.yaw;
      this.orbitPitch = BALANCE.cameraPitch;
      this.camDistTarget = BALANCE.cameraDistance;
    }
    if (this.attraction) this.resetAttraction(true);
    useUIStore.getState().setRest(null);
    if (this.modal === 'rest' || this.modal === 'dayTransition') this.setModalInternal(null);
    if (kind === 'night') {
      const m = normalizeMinutes(s.minutes);
      const can = m < REST_NIGHT_MINUTES && m >= MORNING_MINUTES;
      if (!can) {
        this.toast('现在已经入夜了，直接出门吧。', 'info');
        return;
      }
      this.session = { ...s, minutes: REST_NIGHT_MINUTES };
      this.audio.playSfx('day');
      this.world.bursts.spawn(new THREE.Vector3(this.player.pos.x, this.player.pos.y + 1.4, this.player.pos.z), {
        count: 8,
        color: '#ffcf8a',
        speed: 1.2,
        scale: 0.8,
        life: 0.9,
      });
      this.updateBeacon();
      this.updateHud();
      this.updateCompass();
      this.save();
      this.toast('歇了一会儿，天色暗下来了。远处的灯可以挂上去了。', 'info');
      return;
    }

    // 歇到明早 → 作废未完成单、生成新一天
    const expiredCount = s.sheet.quests.filter((q) => q.status === 'active').length;
    const exp = applyFact({ sheet: s.sheet, carry: s.carry }, { type: 'EXPIRE_DAY' });
    const nextDay = s.day + 1;
    const nextSheet = generateSheet(nextDay, s.seed);
    const nextVehicles = this.rollVehicles(nextDay, s.seed);
    const date = dateForDay(s.startDate, nextDay);
    this.session = {
      ...s,
      day: nextDay,
      minutes: MORNING_MINUTES,
      sheet: nextSheet,
      vehicles: nextVehicles,
      carry: null,
      groundCrate: null,
      scattered: null,
      trackedQuestId: nextSheet.quests[0]?.id ?? null,
      stamps: { ...s.stamps },
      flags: { ...s.flags },
      stats: {
        ...s.stats,
        daysPlayed: s.stats.daysPlayed + 1,
        expired: s.stats.expired + expiredCount,
      },
    };
    void exp;
    this.world.crate.group.visible = false;
    this.airdropFlight = null;
    this.scatterMarker.hide();
    this.crateMarker.hide();
    this.player.setCarry(null);
    this.world.vehicles.sync(nextVehicles, this.world.hf);
    this.audio.playSfx('day');
    this.save();
    const transition: DayTransitionState = {
      day: nextDay,
      shortDate: date.short,
      longDate: date.long,
      expiredCount,
    };
    useUIStore.getState().setDayTransition(transition);
    this.setModalInternal('dayTransition');
    const token = ++this.dayToken;
    if (this.dayTimer !== null) window.clearTimeout(this.dayTimer);
    this.dayTimer = window.setTimeout(() => {
      this.dayTimer = null;
      if (token === this.dayToken && this.modal === 'dayTransition') this.finishDayTransition();
    }, 2400);
  }

  dismissDayTransition(): void {
    if (this.modal !== 'dayTransition') return;
    if (this.dayTimer !== null) {
      window.clearTimeout(this.dayTimer);
      this.dayTimer = null;
    }
    this.dayToken++;
    this.finishDayTransition();
  }

  private finishDayTransition(): void {
    if (this.screen !== 'playing' || !this.session) {
      this.setModalInternal(null);
      return;
    }
    this.updateBeacon();
    this.updateHud();
    this.updateCompass();
    this.openSheetInternal();
    this.pendingHintsAfterFirstSheet = false;
    this.audio.playSfx('open');
    this.toast('新的一天，新的邮递单已经放在门廊上了。', 'info');
    this.toast('四辆代步车也换了新位置——骑上单车或卡丁车出门吧，地图上有它们的位置。', 'info');
  }

  /* ------------------------------- 提示 / 对话 ------------------------------- */

  private toast(text: string, kind: ToastKind = 'info'): void {
    useUIStore.getState().pushToast(text, kind);
  }

  private openDialogue(d: DialogueState): void {
    useUIStore.getState().setDialogue(d);
    this.setModalInternal('dialogue');
  }

  advanceDialogue(): void {
    if (this.modal !== 'dialogue') return;
    const d = useUIStore.getState().dialogue;
    if (!d) {
      this.closeDialogue();
      return;
    }
    if (d.index < d.lines.length - 1) {
      useUIStore.getState().setDialogue({ ...d, index: d.index + 1 });
      this.audio.playSfx('click');
    } else {
      this.closeDialogue();
    }
  }

  private closeDialogue(): void {
    useUIStore.getState().setDialogue(null);
    this.setModalInternal(null);
    if (this.pendingNpcWave) {
      this.world.waveNpc(this.pendingNpcWave, 2.4);
      this.pendingNpcWave = null;
    }
    for (const t of this.pendingToasts) this.toast(t.text, t.kind);
    this.pendingToasts = [];
    this.save();
  }

  private talkToNpc(npcId: string): void {
    const def = NPC_BY_ID[npcId];
    if (!def) return;
    const idx = this.npcLineIndex.get(npcId) ?? 0;
    this.npcLineIndex.set(npcId, idx + 1);
    const line = def.lines[idx % def.lines.length] ?? '今天风真舒服。';
    this.openDialogue({ speaker: def.name, role: def.role, lines: [line], index: 0, tone: 'normal' });
    this.audio.playSfx('open');
  }

  /* ------------------------------- 任务与事件 ------------------------------- */

  private doFact(fact: QuestFact): void {
    if (!this.session) return;
    const res = applyFact({ sheet: this.session.sheet, carry: this.session.carry }, fact);
    if (res.changed) {
      this.session = { ...this.session, sheet: res.sheet, carry: res.carry };
    }
    this.handleEvents(res.events);
    if (res.changed) this.afterStateChange();
  }

  private afterStateChange(): void {
    const s = this.session;
    if (!s) return;
    this.player.setCarry(s.carry && s.carry.state === 'ok' ? s.carry.kind : null);
    this.updateBeacon();
    this.updateHud();
    this.updateCompass();
    this.save();
  }

  private handleEvents(events: ReducerEvent[]): void {
    for (const ev of events) this.handleEvent(ev);
  }

  private handleEvent(ev: ReducerEvent): void {
    const s = this.session;
    if (!s) return;
    switch (ev.type) {
      case 'pickup':
        this.audio.playSfx('pickup');
        this.toast(`拿到了：${ev.itemName}`, 'info');
        break;
      case 'hint':
        this.audio.playSfx('hint');
        this.toast(ev.text, 'hint');
        break;
      case 'questDone':
        this.onQuestDone(ev.quest, ev.fullDay);
        break;
      case 'lampLit': {
        this.session = { ...s, flags: { ...s.flags, [`lamp:${ev.anchorId}`]: true } };
        this.world.setHookLit(ev.anchorId, true);
        const a = getAnchor(ev.anchorId);
        this.world.bursts.spawn(new THREE.Vector3(a.x, this.anchorGround(a) + 2.2, a.z), {
          count: 7,
          color: '#ffd27a',
          speed: 1.2,
          scale: 0.55,
          life: 0.7,
        });
        this.audio.playSfx('lamp');
        break;
      }
      case 'itemScattered': {
        const carry = s.carry;
        if (!carry) break;
        const spot = this.pickScatterSpot();
        this.session = { ...this.session!, scattered: spot };
        this.scatterMarker.show(spot.x, this.groundY(spot.x, spot.z), spot.z);
        this.audio.playSfx('scatter');
        this.toast(`${carry.name}摔散了！去把它捡回来（不会丢）。`, 'hint');
        break;
      }
      case 'itemRecovered': {
        this.session = { ...this.session!, scattered: null };
        this.scatterMarker.hide();
        this.audio.playSfx('pickup');
        this.toast('捡回来了，继续送信吧。', 'info');
        break;
      }
      case 'crateDropped':
        this.onCrateDropped();
        break;
      case 'crateMissed': {
        const crate = this.world.crate;
        const now = this.session!;
        if (now.carry === null && crate.group.visible) {
          const x = crate.x;
          const z = crate.z;
          const gy = this.groundY(x, z);
          crate.y = gy;
          crate.group.position.set(x, gy, z);
          this.session = { ...now, groundCrate: { x, z, questId: ev.questId } };
          this.crateMarker.show(x, gy, z);
        }
        this.audio.playSfx('hint');
        this.toast('箱子落在圈外了——去把它拎进粉笔圈，或者捡起来重新飞一次。', 'hint');
        break;
      }
      case 'crateRecovered': {
        this.session = { ...this.session!, groundCrate: null };
        this.crateMarker.hide();
        this.world.crate.group.visible = false;
        this.audio.playSfx('pickup');
        this.toast('抱起箱子了，把它拎进粉笔圈吧。', 'info');
        break;
      }
      case 'expired':
        break;
    }
  }

  private onQuestDone(quest: Quest, fullDay: boolean): void {
    const s = this.session!;
    const before = progressionFor(s.stamps);
    const stamps: Record<string, number> = { ...s.stamps };
    const gainedIds: string[] = [];
    const addStamp = (id: string) => {
      const clean = id.replace(/[^a-z0-9-]/gi, '');
      stamps[clean] = (stamps[clean] ?? 0) + 1;
      gainedIds.push(clean);
    };
    addStamp(quest.stampId);
    let stats = { ...s.stats, completed: s.stats.completed + 1 };
    if (fullDay) {
      addStamp(getFullDayStampId(s.day));
      stats = { ...stats, fullDays: stats.fullDays + 1 };
    }
    const after = progressionFor(stamps);
    const flags = { ...s.flags };
    const unlockLines: string[] = [];
    if (quest.day === 1 && quest.order === 1 && !flags.gliderUnlocked) {
      flags.gliderUnlocked = true;
      this.player.gliderUnlocked = true;
      unlockLines.push('解锁卷耳号：在起飞台按 E 起飞；从高处跃下时按住空格也能展开它。');
    }
    const newly = after.unlocked.filter((u) => !before.unlocked.some((o) => o.id === u.id));
    for (const u of newly) {
      flags[`unlocked:${u.id}`] = true;
      unlockLines.push(`新解锁：${u.name} —— ${u.desc}`);
    }
    const nextTracked = s.sheet.quests.find((q) => q.status === 'active')?.id ?? null;
    this.session = { ...s, stamps, stats, flags, trackedQuestId: nextTracked };
    this.applyCosmetics();

    const lastAnchorId = quest.steps[quest.steps.length - 1]?.anchorId ?? null;
    const a = lastAnchorId ? ANCHOR_BY_ID[lastAnchorId] : undefined;
    if (a?.npcId) this.pendingNpcWave = a.npcId;

    this.world.bursts.spawn(new THREE.Vector3(this.player.pos.x, this.player.pos.y + 1.5, this.player.pos.z), {
      count: 9,
      color: '#ffe08a',
      speed: 1.5,
      scale: 0.55,
      life: 0.7,
      up: 1.3,
    });
    this.audio.playSfx('stamp');
    if (fullDay) this.audio.playSfx('unlock');

    const lines: string[] = [quest.completionLine];
    if (fullDay) lines.push('今天的三单都送到了！邮戳集里多了一枚金色的「满日」邮戳。');
    lines.push(...unlockLines);
    const speaker = a?.kind === 'npc' ? a.name : '邮局小记';
    const role = `${quest.title}${quest.fragile ? ' · 完好送达' : ''}`;
    this.openDialogue({ speaker, role, lines, index: 0, tone: 'quest' });
    this.audio.playSfx('deliver');

    const stampsText = gainedIds.map((id) => getStampDef(id).title).join('、');
    this.pendingToasts.push({ text: `盖上邮戳：${stampsText}`, kind: 'success' });
    if (after.rankIndex > before.rankIndex) {
      this.pendingToasts.push({
        text: `邮差职级提升：${after.rank.title} —— ${after.rank.note}`,
        kind: 'unlock',
      });
    }
    for (const u of newly) {
      this.pendingToasts.push({ text: `新解锁：${u.name}`, kind: 'unlock' });
    }
    if (fullDay) {
      this.pendingToasts.push({ text: '今日邮递单全部完成！去邮局长椅按 E 歇到明早，等新的三单吧。', kind: 'info' });
    }
  }

  private pickScatterSpot(): { x: number; z: number } {
    const px = this.player.pos.x;
    const pz = this.player.pos.z;
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + 0.4;
      const r = 1.5 + (i % 3) * 0.5;
      const x = px + Math.cos(ang) * r;
      const z = pz + Math.sin(ang) * r;
      if (Math.hypot(x, z) > 555) continue;
      if (this.world.hf.getHeight(x, z) < 0.2) continue;
      const resolved = this.world.resolveCollisions(x, z, 0.3);
      if (Math.hypot(resolved.x - x, resolved.z - z) > 0.15) continue;
      const gy = this.groundY(x, z);
      if (Math.abs(gy - this.player.pos.y) > 2.4) continue;
      return { x, z };
    }
    return { x: px + 1.2, z: pz };
  }

  private onCrateDropped(): void {
    const s = this.session!;
    const q = s.sheet.quests.find((x) => x.status === 'active' && x.tag === '空投');
    const ringId = q ? q.steps[q.current]?.anchorId ?? null : null;
    const fwdX = Math.sin(this.player.yaw);
    const fwdZ = Math.cos(this.player.yaw);
    const x = this.player.pos.x + fwdX * 0.8;
    const y = this.player.pos.y + 0.2;
    const z = this.player.pos.z + fwdZ * 0.8;
    const carrySpeed = this.player.glideSpeed;
    this.world.launchDroppedCrate(x, y, z, fwdX * carrySpeed * 0.07, fwdZ * carrySpeed * 0.07);
    this.airdropFlight = q && ringId ? { questId: q.id, ringAnchorId: ringId } : null;
    this.player.setCarry(null);
    this.audio.playSfx('drop');
    const itemName = q?.steps[q.current]?.itemName ?? '箱子';
    this.toast(`${itemName}投下去了，等它带着小伞落地…`, 'info');
  }

  private onCrateLanded(): void {
    const flight = this.airdropFlight;
    this.airdropFlight = null;
    const crate = this.world.crate;
    if (!flight) {
      crate.group.visible = false;
      return;
    }
    const ring = getAnchor(flight.ringAnchorId);
    const radius = ring.radius ?? 6.5;
    const dist = Math.hypot(crate.x - ring.x, crate.z - ring.z);
    const inRing = dist <= radius + 0.4;
    this.audio.playSfx('crateLand');
    this.world.bursts.spawn(new THREE.Vector3(crate.x, crate.y + 0.3, crate.z), {
      count: 6,
      color: '#f4e6c8',
      speed: 1.2,
      scale: 0.5,
      life: 0.55,
    });
    this.doFact({ type: 'CRATE_LANDED', inRing, ringAnchorId: flight.ringAnchorId });
    if (inRing) {
      crate.group.visible = false;
    }
  }

  private onPlayerEvent(ev: PlayerEvent): void {
    switch (ev.type) {
      case 'jump':
        this.audio.playSfx('jump');
        this.world.bursts.spawn(new THREE.Vector3(this.player.pos.x, this.player.pos.y + 0.1, this.player.pos.z), {
          count: 3,
          color: '#efe0bd',
          speed: 0.5,
          scale: 0.32,
          life: 0.3,
          up: 0.3,
        });
        break;
      case 'deploy':
        this.audio.playSfx('deploy');
        break;
      case 'landed': {
        this.audio.playSfx('land');
        const heavy = ev.impact > 8;
        this.world.bursts.spawn(new THREE.Vector3(ev.x, this.player.pos.y + 0.15, ev.z), {
          count: heavy ? 6 : 4,
          color: '#ecdcc0',
          speed: heavy ? 1.2 : 0.7,
          scale: heavy ? 0.55 : 0.38,
          life: 0.42,
          up: 0.5,
        });
        this.doFact({ type: 'LANDED', impact: ev.impact, onWater: false });
        break;
      }
      case 'water': {
        this.audio.playSfx('splash');
        this.world.bursts.spawn(new THREE.Vector3(ev.x, 0.3, ev.z), {
          count: 8,
          color: '#cfe9f2',
          speed: 1.5,
          scale: 0.55,
          life: 0.55,
          up: 1.1,
        });
        this.doFact({ type: 'LANDED', impact: 20, onWater: true });
        this.player.setCarry(this.session?.carry && this.session.carry.state === 'ok' ? this.session.carry.kind : null);
        this.toast('扑通！被浪送回岸边了，手里的东西没丢。', 'hint');
        break;
      }
      case 'step': {
        if (ev.wading) this.audio.playSfx('stepWater');
        else {
          const onWood =
            getSurfaceHeightAt(this.player.pos.x, this.player.pos.z, this.player.pos.y, 0.7) !== null &&
            Math.abs(getSurfaceHeightAt(this.player.pos.x, this.player.pos.z, this.player.pos.y, 0.7)! - this.player.pos.y) < 0.3;
          this.audio.playSfx(onWood ? 'stepWood' : 'stepGrass');
        }
        break;
      }
      case 'thermal': {
        this.audio.playSfx('thermal');
        if (this.elapsed - this.lastThermalToastAt > 10) {
          this.lastThermalToastAt = this.elapsed;
          this.toast(`进入${ev.name}——顺着气流盘旋，可以越飞越高。`, 'info');
        }
        break;
      }
      case 'bump': {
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

  private computeInteraction(): void {
    const s = this.session;
    if (!s) return;
    const p = this.player.pos;
    const y = this.player.pos.y;
    const cands: Candidate[] = [];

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

    // 正在乘坐游乐设施 / 溶洞游船：只显示当前状态，结束后自动回到地面
    if (this.attraction) {
      const hints: Record<AttractionKind, [string, string]> = {
        wheel: ['云轮摩天轮缓缓转动中', '转完一整圈就会回到地面'],
        carousel: ['旋转木马转圈中', '音乐停下就送你回地面'],
        swing: ['云朵飞椅盘旋中', '转完两圈就落回地面'],
        slide: ['彩虹滑梯冲刺中', '抓稳，马上滑到草地'],
        boat: ['溶洞游船航行中', '穿过洞口看萤晶，再原路回码头'],
      };
      const [text, sub] = hints[this.attraction];
      this.setPrompt({ key: '', text, sub });
      return;
    }

    // 正在乘慢车：停靠湖畔站时可下车，行驶中只给一行指引
    if (this.riding) {
      if (this.world.train.isAtStation()) {
        this.setPrompt({ key: 'E', text: '在湖畔站下车', sub: '慢车停靠中' }, () => this.alightTrain());
      } else {
        this.setPrompt({ key: '', text: '镜湖慢车行驶中', sub: '回到湖畔站停靠时按 E 下车' });
      }
      return;
    }

    // 滑翔中携带空投箱 → 只显示投放指引
    if (this.player.mode === 'glide' && s.carry?.kind === 'crate' && s.carry.state === 'ok') {
      const q = s.sheet.quests.find((x) => x.status === 'active' && x.tag === '空投');
      const ringId = q ? q.steps[q.current]?.anchorId ?? null : null;
      if (ringId) {
        const ring = getAnchor(ringId);
        const d = Math.hypot(p.x - ring.x, p.z - ring.z);
        const reach = (ring.radius ?? 6.5) + 11;
        if (d <= reach) {
          this.setPrompt({
            key: 'E',
            text: `投下${s.carry.name}`,
            sub: `亮圈就在下方 · 还剩 ${Math.max(0, Math.round(d - (ring.radius ?? 6.5)))} 米`,
            action: () => this.doFact({ type: 'DROP_CRATE' }),
          });
        } else {
          this.setPrompt({
            key: '',
            text: `飞到亮圈上空，再按 E 投下${s.carry.name}`,
            sub: `离亮圈还有 ${Math.round(d - (ring.radius ?? 6.5))} 米`,
            action: null,
          });
        }
        return;
      }
    }

    const near = (x: number, z: number, r: number, ay?: number): number => {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d > r) return -1;
      if (ay !== undefined && Math.abs(y - ay) > 3.5) return -1;
      return d;
    };

    // 散落的易碎物
    if (s.carry?.state === 'scattered' && s.scattered) {
      const gy = this.groundY(s.scattered.x, s.scattered.z);
      const d = near(s.scattered.x, s.scattered.z, 2.7, gy);
      if (d >= 0) {
        cands.push({
          key: 'E',
          text: `捡起${s.carry.name}`,
          sub: '摔散的包裹捡回来就好',
          dist: d,
          action: () => this.doFact({ type: 'RECOVER_ITEM' }),
        });
      }
    }
    // 地上的空投箱
    if (s.groundCrate) {
      const gy = this.groundY(s.groundCrate.x, s.groundCrate.z);
      const d = near(s.groundCrate.x, s.groundCrate.z, 2.7, gy);
      if (d >= 0) {
        cands.push({
          key: 'E',
          text: '抱起箱子',
          sub: '拎进粉笔圈，或带去起飞台再投一次',
          dist: d,
          action: () => this.doFact({ type: 'CRATE_RECOVERED' }),
        });
      }
    }
    // 当前任务步骤对应的锚点
    const seen = new Set<string>();
    for (const q of s.sheet.quests) {
      if (q.status !== 'active') continue;
      const step = q.steps[q.current];
      if (!step || !step.anchorId || seen.has(step.anchorId)) continue;
      const a = ANCHOR_BY_ID[step.anchorId];
      if (!a) continue;
      if (step.kind === 'airdrop' || a.kind === 'ring') continue;
      seen.add(a.id);
      const ay = this.anchorGround(a);
      if (a.kind === 'counter' || a.kind === 'lamp_rack') {
        const d = near(a.x, a.z, 2.9, ay);
        if (d >= 0) {
          cands.push({
            key: 'E',
            text: `拿取${step.itemName ?? '包裹'}`,
            sub: a.name,
            dist: d,
            action: () => this.doFact({ type: 'INTERACT', anchorId: a.id, nowMinutes: s.minutes }),
          });
        }
      } else if (step.kind === 'deliver' || step.kind === 'night_hang') {
        const d = near(a.x, a.z, 3.0, ay);
        if (d >= 0) {
          let text = `交给${a.name}`;
          if (step.kind === 'night_hang') text = s.carry?.questId === q.id ? `挂上${s.carry.name}` : '把灯挂上去';
          else if (a.kind === 'lookout') text = '放进信箱';
          cands.push({
            key: 'E',
            text,
            sub: a.name,
            dist: d,
            action: () => this.doFact({ type: 'INTERACT', anchorId: a.id, nowMinutes: s.minutes }),
          });
        }
      }
    }
    // 普通 NPC 聊天
    for (const npc of NPCS) {
      const a = ANCHOR_BY_ID[npc.anchorId];
      if (!a || seen.has(a.id)) continue;
      const d = near(a.x, a.z, 3.0, this.anchorGround(a));
      if (d >= 0) {
        cands.push({
          key: 'E',
          text: `和${npc.name}说说话`,
          sub: npc.role,
          dist: d,
          action: () => this.talkToNpc(npc.id),
        });
      }
    }
    // 起飞台
    for (const a of ANCHORS) {
      if (a.kind !== 'launch') continue;
      const ay = this.anchorGround(a);
      const d = near(a.x, a.z, 3.2, ay);
      if (d >= 0) {
        cands.push({
          key: 'E',
          text: this.player.gliderUnlocked ? '乘卷耳号起飞' : '看看起飞台',
          sub: this.player.gliderUnlocked ? a.name : '卷耳号还停在机修间',
          dist: d,
          action: () => this.tryLaunch(a),
        });
      }
    }
    // 镜湖慢车：湖畔站站台候车 / 时刻表
    {
      const bp = TRAIN.boardPoint;
      const sy = getSurfaceHeightAt(bp.x, bp.z, 9999, 9999) ?? this.anchorGround(getAnchor('npc_laodu'));
      const d = near(bp.x, bp.z, bp.radius, sy);
      if (d >= 0) {
        const train = this.world.train;
        if (train.isAtStation()) {
          cands.push({
            key: 'E',
            text: '乘慢车 · 湖畔站 ⇄ 镜湖栈桥',
            sub: `停靠中 · 约 ${Math.max(1, Math.ceil(train.dwellRemaining()))} 秒后发车`,
            dist: d,
            action: () => this.boardTrain(),
          });
        } else {
          cands.push({
            key: 'E',
            text: '看看慢车时刻表',
            sub: `下一班约 ${Math.ceil(train.timeToStation())} 秒后到站`,
            dist: d,
            action: () => {
              this.audio.playSfx('click');
              this.toast('镜湖慢车从湖畔站驶上湖心长栈桥再折返，约半分钟一班，每次停靠约 12 秒。', 'info');
            },
          });
        }
      }
    }
    // 云轮乐园的游乐设施与萤晶溶洞游船
    {
      const rides: Array<{
        id: 'park_wheel' | 'park_carousel' | 'park_swing' | 'park_slide' | 'cave_dock';
        text: string;
        sub: string;
        action: () => void;
      }> = [
        { id: 'park_wheel', text: '乘云轮摩天轮', sub: '转一整圈约 24 秒 · 升到最高处看镜湖', action: () => this.boardWheel() },
        { id: 'park_carousel', text: '坐旋转木马', sub: '转两圈约 12 秒', action: () => this.boardCarousel() },
        { id: 'park_swing', text: '坐云朵飞椅', sub: '飞两圈约 14 秒', action: () => this.boardSwing() },
        { id: 'park_slide', text: '滑彩虹滑梯', sub: '从塔顶一路滑到草地上', action: () => this.startSlide() },
        { id: 'cave_dock', text: '乘溶洞游船', sub: '穿过洞口去看萤晶 · 约 30 秒', action: () => this.boardBoat() },
      ];
      for (const r of rides) {
        const a = getAnchor(r.id);
        const d = near(a.x, a.z, a.radius ?? 4.5, this.anchorGround(a));
        if (d >= 0) cands.push({ key: 'E', text: r.text, sub: r.sub, dist: d, action: r.action });
      }
    }
    // 代步车：随机散布在山谷各处的两辆自行车与两辆卡丁车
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
      const d = near(a.x, a.z, 3.0, this.anchorGround(a));
      if (d >= 0) {
        cands.push({
          key: 'E',
          text: '在长椅歇一会儿',
          sub: '歇到入夜 / 歇到明早',
          dist: d,
          action: () => this.openRest(),
        });
      }
    }

    if (cands.length > 0) {
      cands.sort((a, b) => a.dist - b.dist);
      const best = cands[0]!;
      this.setPrompt({ key: best.key, text: best.text, sub: best.sub, action: best.action });
      return;
    }

    // 空中提示
    if (this.player.gliderUnlocked && this.player.mode === 'air' && this.player.heightAboveGround() > 2.2) {
      this.setPrompt({ key: 'Space', text: '按住空格展开卷耳号', action: null });
      return;
    }
    this.setPrompt(null);
  }

  private setPrompt(
    p: (PromptState & { action?: (() => void) | null }) | null,
    action: (() => void) | null = null,
  ): void {
    const sig = p ? `${p.key}|${p.text}|${p.sub ?? ''}` : '';
    this.currentAction = action ?? p?.action ?? null;
    if (sig === this.lastPromptSig) return;
    this.lastPromptSig = sig;
    useUIStore.getState().setPrompt(p ? { key: p.key, text: p.text, sub: p.sub } : null);
  }

  private tryLaunch(a: Anchor): void {
    if (!this.player.gliderUnlocked) {
      this.audio.playSfx('hint');
      this.toast('卷耳号还在阿栗那儿修理呢，先去机修间看看他吧。', 'hint');
      return;
    }
    const dir = a.dir ?? [0, 1];
    const gy = this.anchorGround(a);
    this.player.launch(dir[0], dir[1], gy + 0.02);
    this.lastDragTime = -999;
    this.audio.playSfx('launch');
    this.world.bursts.spawn(new THREE.Vector3(a.x, gy + 0.4, a.z), {
      count: 10,
      color: '#f6ecd4',
      speed: 2.0,
      scale: 0.9,
      life: 0.6,
      up: 0.6,
    });
    if (!this.session?.flags.hintGlideShown) {
      if (this.session) this.session = { ...this.session, flags: { ...this.session.flags, hintGlideShown: true } };
      this.toast('滑翔：A/D 转向，W 俯冲加速，S 拉起减速；跟着飘升的花瓣能借气流越飞越高。', 'info');
    }
  }

  /* ------------------------------- 主循环 ------------------------------- */

  private frame = (ts: number): void => {
    if (this.disposed) return;
    const rawDt = Math.max(0.001, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    const dt = Math.min(0.05, rawDt);
    this.elapsed += dt;
    if (this.screen === 'title') {
      this.frameTitle(dt);
    } else if (this.screen === 'playing' && this.session) {
      this.framePlaying(dt);
    }
    this.updateDebug(rawDt);
    this.input.endFrame();
    this.raf = requestAnimationFrame(this.frame);
  };

  private framePlaying(dt: number): void {
    const s = this.session!;
    const paused = this.modal !== null;
    if (!paused) {
      this.simulate(dt);
      if (this.modal !== null) {
        // 交互触发了对话/休息等弹层：本帧余下模拟跳过
      }
    } else {
      this.player.update(dt, this.input, this.orbitYaw, false);
    }
    this.updatePlayingCamera(dt, paused);
    const env = this.world.setTime(s.minutes);
    this.world.setWeatherTarget(this.weatherKind());
    this.world.updateEnvironment(env, this.renderer.camera, dt, this.elapsed, this.player.pos, paused);
    if (this.world.weather.consumeThunder()) this.audio.playSfx('thunder');
    this.scatterMarker.update(dt);
    this.crateMarker.update(dt);
    this.audio.update(
      dt,
      phaseOf(s.minutes),
      this.player.mode === 'glide' ? this.player.glideSpeed : this.player.speed,
      this.player.mode === 'glide',
      this.player.wading,
      this.world.weather.mix(),
    );
    this.uiTimer += dt;
    if (this.uiTimer > 0.22) {
      this.uiTimer = 0;
      this.updateHud();
      this.updateCompass();
      this.updateBeacon();
    }
    this.renderer.render(this.world.scene, { exposure: env.exposure, night: env.night, elapsed: this.elapsed });
  }

  private simulate(dt: number): void {
    const s = this.session;
    if (!s) return;
    const minutes = advanceMinutes(s.minutes, dt);
    this.playSeconds += dt;
    this.session = { ...s, minutes };
    // 慢车、乐园设施与溶洞游船（只在模拟未暂停时推进），乘客站位跟随各自的座位
    this.world.train.update(dt, this.world.environment, this.elapsed);
    for (const ev of this.world.train.consumeEvents()) this.onTrainEvent(ev);
    this.world.park.update(dt, this.elapsed);
    for (const ev of this.world.park.consumeEvents()) this.onParkEvent(ev);
    this.world.cave.update(dt, this.elapsed);
    for (const ev of this.world.cave.consumeEvents()) this.onCaveEvent(ev);
    if (this.riding) {
      const seat = this.world.train.seatPose();
      this.player.setRideSeat(seat.x, seat.y, seat.z, seat.yaw, seat.speed);
    } else if (this.attraction) {
      const seat = this.attractionSeat(this.attraction);
      this.player.setRideSeat(seat.x, seat.y, seat.z, seat.yaw, seat.speed);
    }
    const events = this.player.update(dt, this.input, this.orbitYaw, true);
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

    // 空投箱下落
    if (this.airdropFlight) {
      const landed = this.world.updateCratePhysics(dt);
      if (landed) {
        this.onCrateLanded();
        if (this.modal !== null) return;
      }
    }
    // 抱着箱子走进亮圈
    const cur = this.session;
    if (cur.carry?.kind === 'crate' && cur.carry.state === 'ok' && this.player.mode === 'ground') {
      const q = cur.sheet.quests.find((x) => x.status === 'active' && x.tag === '空投');
      const ringId = q ? q.steps[q.current]?.anchorId ?? null : null;
      if (ringId) {
        const ring = getAnchor(ringId);
        if (Math.hypot(this.player.pos.x - ring.x, this.player.pos.z - ring.z) <= (ring.radius ?? 6.5) + 0.25) {
          this.doFact({ type: 'CRATE_ENTER_RING', anchorId: ringId });
          if (this.modal !== null) return;
        }
      }
    }

    this.computeInteraction();
    if (this.input.wasPressedAny(KEYBINDS.interact) && this.currentAction) {
      const act = this.currentAction;
      this.currentAction = null;
      act();
      if (this.modal !== null) return;
    }

    this.autosaveTimer += dt;
    if (this.autosaveTimer > 14) {
      this.autosaveTimer = 0;
      this.save();
    }
  }

  private updatePlayingCamera(dt: number, paused: boolean): void {
    const settings = this.settings;
    const player = this.player;
    if (!paused) {
      const dx = this.input.dragDX;
      const dy = this.input.dragDY;
      if (dx !== 0 || dy !== 0) {
        this.orbitYaw -= dx * 0.0045 * settings.sensitivity;
        this.orbitPitch += dy * 0.0031 * settings.sensitivity * (settings.invertY ? -1 : 1);
        this.orbitPitch = clamp(this.orbitPitch, BALANCE.cameraPitchMin, BALANCE.cameraPitchMax);
        this.lastDragTime = this.elapsed;
      }
      if (this.input.wheelDelta !== 0) {
        this.camDistTarget = clamp(
          this.camDistTarget + this.input.wheelDelta * 0.0065,
          BALANCE.cameraMinDistance,
          BALANCE.cameraMaxDistance,
        );
      }
      const gliding = player.mode === 'glide';
      const riding = this.riding;
      const attraction = this.attraction;
      const onRide = riding || attraction !== null;
      const driving = this.driving !== null;
      const driveSpec = this.driving ? VEHICLE_SPECS[this.driving.kind] : null;
      if (!this.input.dragging && this.elapsed - this.lastDragTime > 1.1) {
        const moving = gliding || onRide || driving || player.speed > 0.6;
        if (moving) {
          const k = 1 - Math.exp(-dt * (gliding ? 3.0 : onRide ? 2.2 : driving ? 2.6 : 1.15));
          const targetYaw = riding
            ? player.yaw - 0.44 * Math.sign(Math.sin(player.yaw) || 1)
            : attraction === 'wheel'
              ? 0.32
              : attraction === 'slide'
                ? player.yaw - 0.22
                : attraction === 'carousel' || attraction === 'swing'
                  ? player.yaw + Math.PI / 2
                  : player.yaw;
          this.orbitYaw = lerpAngle(this.orbitYaw, targetYaw, k);
          if (gliding) {
            this.orbitPitch = damp(this.orbitPitch, 0.3, 1.4, dt);
            this.camDistTarget = damp(this.camDistTarget, 8.6, 1.2, dt);
          } else if (attraction === 'wheel') {
            this.orbitPitch = damp(this.orbitPitch, 0.08, 1.8, dt);
            this.camDistTarget = damp(this.camDistTarget, 11.5, 1.5, dt);
          } else if (attraction === 'carousel') {
            this.orbitPitch = damp(this.orbitPitch, 0.18, 1.8, dt);
            this.camDistTarget = damp(this.camDistTarget, 9.2, 1.5, dt);
          } else if (attraction === 'swing') {
            this.orbitPitch = damp(this.orbitPitch, 0.16, 1.8, dt);
            this.camDistTarget = damp(this.camDistTarget, 9.6, 1.5, dt);
          } else if (attraction === 'slide') {
            this.orbitPitch = damp(this.orbitPitch, 0.24, 2.0, dt);
            this.camDistTarget = damp(this.camDistTarget, 8.2, 1.8, dt);
          } else if (attraction === 'boat') {
            this.orbitPitch = damp(this.orbitPitch, 0.14, 1.8, dt);
            this.camDistTarget = damp(this.camDistTarget, 9.4, 1.5, dt);
          } else if (riding) {
            // 车厢里镜头绕到北侧斜后方：不穿进车厢，还能越过廊台看向湖面
            this.orbitPitch = damp(this.orbitPitch, 0.05, 1.8, dt);
            this.camDistTarget = damp(this.camDistTarget, 7.8, 1.5, dt);
          } else if (driving) {
            this.orbitPitch = damp(this.orbitPitch, 0.27, 1.6, dt);
            this.camDistTarget = damp(this.camDistTarget, driveSpec?.cameraDistance ?? 6.6, 1.6, dt);
          } else if (this.camDistTarget > 7.8) {
            this.camDistTarget = damp(this.camDistTarget, BALANCE.cameraDistance, 1.0, dt);
          }
        }
      }
    }
    this.camDist = damp(this.camDist, this.camDistTarget, 4.5, dt);
    const gliding = player.mode === 'glide';
    const riding = this.riding;
    const attraction = this.attraction;
    const onRide = riding || attraction !== null;
    const driving = this.driving !== null;
    const driveSpec = this.driving ? VEHICLE_SPECS[this.driving.kind] : null;
    const targetY =
      player.pos.y +
      BALANCE.cameraTargetHeight +
      (gliding ? 0.3 : 0) +
      (onRide ? 0.2 : 0) +
      (driving && driveSpec ? (driveSpec.kind === 'bike' ? 0.62 : 0.3) : 0);
    const cp = Math.cos(this.orbitPitch);
    const sp = Math.sin(this.orbitPitch);
    const bx = -Math.sin(this.orbitYaw) * cp;
    const bz = -Math.cos(this.orbitYaw) * cp;
    let dist = this.camDist;
    let px = 0;
    let py = 0;
    let pz = 0;
    for (let i = 0; i < 7; i++) {
      px = player.pos.x + bx * dist;
      py = targetY + sp * dist;
      pz = player.pos.z + bz * dist;
      const ground = this.world.hf.getHeight(px, pz) + 0.65;
      if (py < ground) py = ground;
      let blocked = false;
      // 游乐设施 / 溶洞游船：镜头不参与道具碰撞，避免在座舱、洞壁里被挤到贴脸
      if (attraction === null) {
        for (const c of this.world.props.colliders) {
          const ddx = px - c.x;
          const ddz = pz - c.z;
          const rr = c.r + 0.35;
          if (ddx * ddx + ddz * ddz < rr * rr && py < this.world.hf.getHeight(c.x, c.z) + 8.5) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked || dist <= 1.8) break;
      dist = Math.max(1.6, dist - 0.85);
    }
    const cam = this.renderer.camera;
    cam.position.set(px, py, pz);
    const lookAhead = gliding
      ? 1.1
      : attraction === 'boat'
        ? 2.2
        : attraction === 'slide'
          ? 1.5
          : attraction !== null
            ? 0
            : riding
              ? 2.6
              : driving
                ? driveSpec?.kind === 'kart'
                  ? 2.6
                  : 1.8
                : 0;
    this.tmpTarget.set(
      player.pos.x + Math.sin(player.yaw) * lookAhead,
      targetY - 0.12,
      player.pos.z + Math.cos(player.yaw) * lookAhead,
    );
    cam.lookAt(this.tmpTarget);
    const targetFov = gliding
      ? 63
      : onRide
        ? 60
        : driving
          ? Math.min(64, 56 + player.speed * 0.5)
          : player.speed > 5.4
            ? 58
            : 55;
    this.renderer.setFov(damp(cam.fov || 55, targetFov, 3.2, dt));
    void this.tmpCamPos;
  }

  /* ------------------------------- HUD / 罗盘 / 光标 ------------------------------- */

  private updateHud(): void {
    const s = this.session;
    if (!s) return;
    const prog = progressionFor(s.stamps);
    const date = dateForDay(s.startDate, s.day);
    const phase = phaseOf(s.minutes);
    const wm = weatherMeta(this.weatherKind());
    useUIStore.getState().setHudAll({
      day: s.day,
      dateLabel: date.short,
      clock: formatClockZh(s.minutes),
      phaseLabel: phaseLabel(phase),
      night: isNight(s.minutes),
      minutes: s.minutes,
      stampCount: prog.total,
      rankTitle: prog.rank.title,
      rankProgress: prog.rankProgress,
      toNextRank: prog.toNextRank,
      nextRankTitle: prog.nextRank?.title ?? null,
      trackedQuestId: s.trackedQuestId,
      sheet: s.sheet,
      carryName: s.carry?.name ?? null,
      carryState: s.carry?.state ?? null,
      gliderUnlocked: !!s.flags.gliderUnlocked,
      weatherKind: wm.kind,
      weatherLabel: wm.label,
      weatherMark: wm.mark,
      weatherNote: wm.note,
    });
  }

  private updateCompass(): void {
    const s = this.session;
    if (!s) return;
    const heading = headingOfYaw(this.orbitYaw);
    const px = this.player.pos.x;
    const pz = this.player.pos.z;
    const markers: CompassMarker[] = [];
    for (const lm of LANDMARK_LABELS) {
      const a = ANCHOR_BY_ID[lm.id];
      if (!a) continue;
      markers.push({
        id: a.id,
        label: lm.label,
        bearing: bearingDeg(a.x - px, a.z - pz),
        distance: Math.hypot(a.x - px, a.z - pz),
        kind: 'landmark',
      });
    }
    const tracked = s.sheet.quests.find((q) => q.id === s.trackedQuestId && q.status === 'active');
    const targetId = tracked ? targetAnchorId(tracked) : null;
    if (tracked && targetId) {
      const a = ANCHOR_BY_ID[targetId];
      if (a) {
        markers.push({
          id: a.id,
          label: a.name,
          bearing: bearingDeg(a.x - px, a.z - pz),
          distance: Math.hypot(a.x - px, a.z - pz),
          kind: 'quest',
        });
      }
    }
    useUIStore.getState().setCompass(heading, markers);
  }

  private updateBeacon(): void {
    const s = this.session;
    if (!s || this.screen !== 'playing') {
      this.world.beacon.setTarget(null);
      this.world.setActiveRing(null);
      return;
    }
    const q = s.sheet.quests.find((x) => x.id === s.trackedQuestId && x.status === 'active');
    const step = q ? currentStep(q) : null;
    const anchorId = step?.anchorId ?? null;
    if (!anchorId) {
      this.world.beacon.setTarget(null);
      this.world.setActiveRing(null);
      return;
    }
    const a = ANCHOR_BY_ID[anchorId];
    if (!a) {
      this.world.beacon.setTarget(null);
      this.world.setActiveRing(null);
      return;
    }
    const kind = step?.kind === 'airdrop' || a.kind === 'ring' ? 'ring' : 'normal';
    const gy = this.anchorGround(a);
    this.world.beacon.setTarget(new THREE.Vector3(a.x, gy + 0.08, a.z), kind);
    this.world.setActiveRing(kind === 'ring' ? a.id : null);
  }

  getProgressInfo(): ProgressInfo {
    const s = this.session;
    return {
      stamps: s ? { ...s.stamps } : {},
      completed: s?.stats.completed ?? 0,
      expired: s?.stats.expired ?? 0,
      fullDays: s?.stats.fullDays ?? 0,
      playSeconds: Math.round(this.playSeconds),
    };
  }

  getMapInfo(): MapInfo {
    const s = this.session;
    const q = s?.sheet.quests.find((x) => x.id === s.trackedQuestId && x.status === 'active');
    const trackedAnchorId = q ? targetAnchorId(q) : null;
    return {
      playerX: this.player.pos.x,
      playerZ: this.player.pos.z,
      playerYaw: this.player.yaw,
      trackedAnchorId,
      day: s?.day ?? 1,
      // 正在驾驶时，把当前位置当作车的位置画在地图上
      vehicles: (s?.vehicles ?? []).map((v) =>
        this.driving?.id === v.id
          ? { id: v.id, kind: v.kind, x: this.player.pos.x, z: this.player.pos.z }
          : { id: v.id, kind: v.kind, x: v.x, z: v.z },
      ),
    };
  }

  /* ------------------------------- 调试面板 ------------------------------- */

  private updateDebug(rawDt: number): void {
    if (!this.debugMode) return;
    this.dbgFrames++;
    this.dbgTime += rawDt;
    if (this.dbgTime < 0.35) return;
    const fps = Math.round(this.dbgFrames / this.dbgTime);
    const ms = Math.round((this.dbgTime / Math.max(1, this.dbgFrames)) * 1000 * 10) / 10;
    this.dbgFrames = 0;
    this.dbgTime = 0;
    const st = useUIStore.getState();
    if (!st.showDebug) return;
    const stats = this.renderer.getStats();
    const s = this.session;
    st.setDebug({
      fps,
      ms,
      calls: stats.calls,
      triangles: stats.triangles,
      x: Math.round(this.player.pos.x * 10) / 10,
      y: Math.round(this.player.pos.y * 10) / 10,
      z: Math.round(this.player.pos.z * 10) / 10,
      mode: this.player.mode,
      day: s?.day ?? 0,
      minutes: Math.floor(s?.minutes ?? 0),
      quests: s ? s.sheet.quests.map((q) => `${q.tag}:${q.status}`).join(' ') : '',
      gliding: this.player.mode === 'glide',
      audio: JSON.stringify(this.audio.debugState()),
    });
  }

  toggleDebug(): void {
    if (!this.debugMode) return;
    const st = useUIStore.getState();
    st.setShowDebug(!st.showDebug);
  }

  /* ------------------------------- 调试 API（?debug=1 时暴露 window.__game） ------------------------------- */

  /** 传送到锚点附近并面向锚点（E2E 与调试用）。 */
  debugTeleport(target: string | [number, number], yaw?: number): void {
    if (this.modal !== null) this.setModalInternal(null);
    if (this.driving) {
      const cur = this.stopDriving(true);
      if (cur) this.player.teleport(cur.x, cur.z, cur.yaw);
    }
    if (this.riding) {
      this.riding = false;
      this.player.endRide();
    }
    this.resetAttraction(false);
    if (typeof target === 'string') {
      const a = getAnchor(target);
      const gy = this.anchorGround(a);
      const offsets: Array<[number, number]> = [
        [0, 1.8],
        [1.8, 0],
        [-1.8, 0],
        [0, -1.8],
        [1.3, 1.3],
      ];
      let sx = a.x;
      let sz = a.z + 1.8;
      for (const [ox, oz] of offsets) {
        const cx = a.x + ox;
        const cz = a.z + oz;
        if (Math.hypot(cx, cz) > 555) continue;
        if (
          this.world.hf.getHeight(cx, cz) < 0.2 &&
          this.world.getWalkHeight(cx, cz, 9999, 2.4) < 0.2
        ) {
          continue;
        }
        const r = this.world.resolveCollisions(cx, cz, BALANCE.playerRadius);
        if (Math.hypot(r.x - cx, r.z - cz) > 0.2) continue;
        const g = this.groundY(cx, cz);
        if (Math.abs(g - gy) > 1.6) continue;
        sx = cx;
        sz = cz;
        break;
      }
      this.player.teleport(sx, sz, yaw ?? Math.atan2(a.x - sx, a.z - sz));
    } else {
      this.player.teleport(target[0], target[1], yaw ?? this.player.yaw);
    }
    this.orbitYaw = this.player.yaw;
    this.orbitPitch = BALANCE.cameraPitch;
    this.updateBeacon();
    this.updateHud();
    this.updateCompass();
  }

  debugSetTime(minutes: number): void {
    if (!this.session) return;
    this.session = { ...this.session, minutes: normalizeMinutes(minutes) };
    this.updateHud();
    this.updateCompass();
    this.save();
  }

  debugSetDay(day: number, seed?: number): void {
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
    this.airdropFlight = null;
    this.scatterMarker.hide();
    this.crateMarker.hide();
    this.player.setCarry(null);
    this.updateBeacon();
    this.updateHud();
    this.updateCompass();
    this.save();
  }

  /** 直接起飞（绕过起飞台），用于调试/测试空投。 */
  debugLaunch(padId: 'launch_workshop' | 'launch_windmill' | 'launch_ridge' = 'launch_workshop'): void {
    if (!this.session) return;
    if (!this.session.flags.gliderUnlocked) {
      this.session = { ...this.session, flags: { ...this.session.flags, gliderUnlocked: true } };
      this.player.gliderUnlocked = true;
    }
    this.debugTeleport(padId);
    this.tryLaunch(getAnchor(padId));
  }

  /** 把正在滑翔的玩家挪到某个亮圈上空指定高度。 */
  debugFlyAboveRing(ringId: string, altitude = 22): void {
    const a = getAnchor(ringId);
    const gy = this.groundY(a.x, a.z);
    const fx = Math.sin(this.player.yaw);
    const fz = Math.cos(this.player.yaw);
    this.player.pos.set(a.x - fx * 2.4, gy + altitude, a.z - fz * 2.4);
    this.player.mode = 'glide';
    this.player.glider.setVisible(true);
    this.player.vy = 0;
    this.lastDragTime = -999;
    this.updateCompass();
  }

  debugDropCrate(): void {
    this.doFact({ type: 'DROP_CRATE' });
  }

  /** 调试/截图：直接设置第三人称镜头朝向（角度制）。 */
  debugSetView(yawDeg: number, pitchDeg?: number, dist?: number): void {
    this.orbitYaw = (yawDeg * Math.PI) / 180;
    if (pitchDeg !== undefined) this.orbitPitch = clamp((pitchDeg * Math.PI) / 180, BALANCE.cameraPitchMin, BALANCE.cameraPitchMax);
    if (dist !== undefined) {
      this.camDist = dist;
      this.camDistTarget = dist;
    }
  }

  /** 调试/截图：直接点亮某盏站灯（写入存档标记）。 */
  debugLightHook(hookId: string): void {
    if (!this.session) return;
    this.session = { ...this.session, flags: { ...this.session.flags, [`lamp:${hookId}`]: true } };
    this.world.setHookLit(hookId, true);
    this.save();
  }

  debugRest(kind: 'night' | 'morning'): void {
    if (!this.session) return;
    if (this.modal !== null && this.modal !== 'dayTransition') this.setModalInternal(null);
    this.rest(kind);
  }

  debugInteract(): void {
    if (this.currentAction) {
      const act = this.currentAction;
      this.currentAction = null;
      act();
    }
  }

  /** 调试/截图：强制天气（'auto' 恢复按日期与时刻的确定性天气）。 */
  debugSetWeather(kind: WeatherKind | 'auto'): void {
    this.weatherOverride = kind === 'auto' ? null : kind;
    this.updateHud();
  }

  /** 调试/测试：把慢车立刻叫到湖畔站停靠。 */
  debugTrainCall(dwell = 16): void {
    this.world.train.warpToStation(dwell);
  }

  /** 调试/测试：若慢车停靠中则立刻发车。 */
  debugTrainDepart(): void {
    this.world.train.departNow();
  }

  /** 调试/测试：把当前游乐设施 / 游船直接推进到结束前一刻。 */
  debugSkipAttraction(): void {
    if (!this.attraction) return;
    if (this.attraction === 'boat') this.world.cave.skipToEnd();
    else this.world.park.skipToEnd();
  }

  debugSnapshot(): Record<string, unknown> {
    const s = this.session;
    const wm = weatherMeta(this.weatherKind());
    const mix = this.world.weather.mix();
    return {
      riding: this.riding,
      attraction: this.attraction,
      park: this.world.park.debugState(),
      cave: this.world.cave.debugState(),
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
        state: this.world.train.stateName,
        atStation: this.world.train.isAtStation(),
        dist: Math.round(this.world.train.currentDist),
        speed: Math.round(this.world.train.currentSpeed * 10) / 10,
        nextIn: Math.round(this.world.train.timeToStation()),
      },
      weather: {
        kind: this.weatherKind(),
        label: wm.label,
        override: this.weatherOverride,
        mix: {
          rain: Math.round(mix.rain * 100) / 100,
          cloudy: Math.round(mix.cloudy * 100) / 100,
          mist: Math.round(mix.mist * 100) / 100,
        },
      },
      screen: this.screen,
      modal: this.modal,
      day: s?.day ?? 0,
      minutes: s ? Math.round(s.minutes) : 0,
      player: {
        x: Math.round(this.player.pos.x * 100) / 100,
        y: Math.round(this.player.pos.y * 100) / 100,
        z: Math.round(this.player.pos.z * 100) / 100,
        mode: this.player.mode,
        yaw: Math.round(this.player.yaw * 100) / 100,
        gliderUnlocked: this.player.gliderUnlocked,
      },
      carry: s?.carry ?? null,
      groundCrate: s?.groundCrate ?? null,
      scattered: s?.scattered ?? null,
      trackedQuestId: s?.trackedQuestId ?? null,
      quests: s
        ? s.sheet.quests.map((q) => ({
            id: q.id,
            tag: q.tag,
            title: q.title,
            status: q.status,
            current: q.current,
            steps: q.steps.map((st) => ({ kind: st.kind, label: st.label, anchorId: st.anchorId, done: st.done })),
            stampId: q.stampId,
          }))
        : [],
      stamps: s?.stamps ?? {},
      stampTotal: s ? progressionFor(s.stamps).total : 0,
      rank: s ? progressionFor(s.stamps).rank.title : '',
      unlocked: s ? progressionFor(s.stamps).unlocked.map((u) => u.id) : [],
      flags: s?.flags ?? {},
      stats: s?.stats ?? null,
      prompt: useUIStore.getState().prompt,
      toasts: useUIStore.getState().toasts.map((t) => t.text),
      audio: this.audio.debugState(),
      renderer: { ...this.renderer.getStats(), quality: this.renderer.quality },
      timeElapsed: Math.round(this.elapsed * 10) / 10,
    };
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    if (this.dayTimer !== null) window.clearTimeout(this.dayTimer);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.renderer.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.input.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    registerGameApi(null);
    if (window.__game === this) delete window.__game;
  }
}


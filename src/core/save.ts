import { z } from 'zod';
import { START_MINUTES, todayIso } from './dayCycle';
import { generateSheet } from './quests/questGenerator';
import type { CarryState, DailySheet } from './quests/questTypes';
import type { VehicleSaveState } from './vehicles';
import { SPAWN } from './world/blueprint';

export const SAVE_KEY = 'fenghe.save.v1';
export const SAVE_BACKUP_KEY = 'fenghe.save.v1.bak';
export const SETTINGS_KEY = 'fenghe.settings.v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface GroundCrate {
  x: number;
  z: number;
  questId: string;
}

export interface ScatteredSpot {
  x: number;
  z: number;
}

export interface SessionStats {
  completed: number;
  expired: number;
  fullDays: number;
  playSeconds: number;
  daysPlayed: number;
}

export interface SessionState {
  version: 1;
  seed: number;
  startDate: string;
  day: number;
  minutes: number;
  player: { x: number; z: number; yaw: number };
  sheet: DailySheet;
  vehicles: VehicleSaveState[];
  carry: CarryState | null;
  groundCrate: GroundCrate | null;
  scattered: ScatteredSpot | null;
  trackedQuestId: string | null;
  flags: Record<string, boolean>;
  stamps: Record<string, number>;
  stats: SessionStats;
}

/* ------------------------------ Zod schemas ------------------------------ */

const StepSchema = z.object({
  id: z.string(),
  kind: z.enum(['pickup', 'deliver', 'airdrop', 'night_hang']),
  label: z.string(),
  anchorId: z.string().nullable(),
  itemName: z.string().nullable(),
  done: z.boolean(),
});

const QuestSchema = z.object({
  id: z.string(),
  day: z.number().int(),
  order: z.number().int(),
  tag: z.enum(['投递', '取件', '空投', '入夜', '登高']),
  title: z.string(),
  summary: z.string(),
  locationName: z.string(),
  targetName: z.string(),
  stampId: z.string(),
  fragile: z.boolean(),
  steps: z.array(StepSchema),
  current: z.number().int().min(0),
  status: z.enum(['active', 'done', 'expired']),
  completionLine: z.string(),
  hint: z.string().nullable(),
});

const SheetSchema = z.object({
  day: z.number().int(),
  quests: z.array(QuestSchema),
});

const VehicleStateSchema = z.object({
  id: z.string(),
  kind: z.enum(['bike', 'kart']),
  x: z.number().finite(),
  z: z.number().finite(),
  yaw: z.number().finite(),
});

const CarrySchema = z.object({
  itemId: z.string(),
  name: z.string(),
  questId: z.string(),
  state: z.enum(['ok', 'scattered']),
  fragile: z.boolean(),
  kind: z.enum(['package', 'crate', 'lamp']),
});

const GroundCrateSchema = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
  questId: z.string(),
});

const ScatteredSchema = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
});

const StampCountsSchema = z.record(z.string(), z.number().int().min(0));

export const SessionSchema = z.object({
  version: z.literal(1),
  seed: z.number().int(),
  startDate: z.string(),
  day: z.number().int().min(1),
  minutes: z.number().min(0).max(1440),
  player: z.object({
    x: z.number().finite(),
    z: z.number().finite(),
    yaw: z.number().finite(),
  }),
  sheet: SheetSchema,
  // 旧存档可能还没有代步车字段：解析后补空数组，由 Game 按当日种子补摇
  vehicles: z.array(VehicleStateSchema).optional(),
  carry: CarrySchema.nullable(),
  groundCrate: GroundCrateSchema.nullable(),
  scattered: ScatteredSchema.nullable(),
  trackedQuestId: z.string().nullable(),
  flags: z.record(z.string(), z.boolean()),
  stamps: StampCountsSchema,
  stats: z.object({
    completed: z.number().int().min(0),
    expired: z.number().int().min(0),
    fullDays: z.number().int().min(0),
    playSeconds: z.number().min(0),
    daysPlayed: z.number().int().min(0),
  }),
});

/* ------------------------------ Settings ------------------------------ */

export type QualitySetting = 'auto' | 'high' | 'medium' | 'low';

export interface GameSettings {
  quality: QualitySetting;
  master: number;
  music: number;
  sfx: number;
  sensitivity: number;
  invertY: boolean;
  reduceMotion: boolean;
  uiScale: 'normal' | 'large';
}

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'auto',
  master: 0.85,
  music: 0.6,
  sfx: 0.8,
  sensitivity: 1,
  invertY: false,
  reduceMotion: false,
  uiScale: 'normal',
};

export const SettingsSchema = z.object({
  quality: z.enum(['auto', 'high', 'medium', 'low']),
  master: z.number().min(0).max(1),
  music: z.number().min(0).max(1),
  sfx: z.number().min(0).max(1),
  sensitivity: z.number().min(0.2).max(3),
  invertY: z.boolean(),
  reduceMotion: z.boolean(),
  uiScale: z.enum(['normal', 'large']),
});

/* ------------------------------ Session helpers ------------------------------ */

export function createSession(seed: number, startDateIso: string = todayIso()): SessionState {
  return {
    version: 1,
    seed: seed >>> 0,
    startDate: startDateIso,
    day: 1,
    minutes: START_MINUTES,
    player: { x: SPAWN.x, z: SPAWN.z, yaw: SPAWN.yaw },
    sheet: generateSheet(1, seed >>> 0),
    vehicles: [],
    carry: null,
    groundCrate: null,
    scattered: null,
    trackedQuestId: 'q1-1',
    flags: {},
    stamps: {},
    stats: { completed: 0, expired: 0, fullDays: 0, playSeconds: 0, daysPlayed: 1 },
  };
}

export function serializeSession(session: SessionState): string {
  return JSON.stringify(session);
}

export function parseSession(raw: string): { ok: true; session: SessionState } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: '存档不是有效的 JSON' };
  }
  const parsed = SessionSchema.safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `存档字段校验失败：${issue?.path.join('.') ?? '?'} ${issue?.message ?? ''}`.trim() };
  }
  const session = parsed.data as unknown as SessionState;
  if (!Array.isArray(session.vehicles)) session.vehicles = [];
  // 额外一致性检查：任务表必须属于当前天数且有 3 单
  if (session.sheet.day !== session.day || session.sheet.quests.length !== 3) {
    return { ok: false, error: '存档中的邮递单与天数不一致' };
  }
  return { ok: true, session };
}

export type LoadSessionResult =
  | { status: 'ok'; session: SessionState }
  | { status: 'empty'; session: null }
  | { status: 'corrupt'; session: null; error: string };

export function loadSession(storage: StorageLike | null): LoadSessionResult {
  if (!storage) return { status: 'empty', session: null };
  let raw: string | null;
  try {
    raw = storage.getItem(SAVE_KEY);
  } catch {
    return { status: 'empty', session: null };
  }
  if (!raw) return { status: 'empty', session: null };
  const res = parseSession(raw);
  if (res.ok) return { status: 'ok', session: res.session };
  try {
    storage.setItem(SAVE_BACKUP_KEY, raw);
    storage.removeItem(SAVE_KEY);
  } catch {
    // 隐私模式下可能无法写入备份，忽略
  }
  return { status: 'corrupt', session: null, error: res.error };
}

export function saveSession(storage: StorageLike | null, session: SessionState): boolean {
  if (!storage) return false;
  try {
    const json = serializeSession(session);
    const check = parseSession(json);
    if (!check.ok) return false;
    storage.setItem(SAVE_KEY, json);
    return true;
  } catch {
    return false;
  }
}

export function clearSession(storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export function mergeSettings(input: unknown): GameSettings {
  const base: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  if (input && typeof input === 'object') {
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined && v !== null) base[k] = v;
    }
  }
  const parsed = SettingsSchema.safeParse(base);
  if (!parsed.success) {
    const fallback = SettingsSchema.safeParse({ ...DEFAULT_SETTINGS });
    return fallback.success ? fallback.data : { ...DEFAULT_SETTINGS };
  }
  return parsed.data;
}

export function loadSettings(storage: StorageLike | null): GameSettings {
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return mergeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(storage: StorageLike | null, settings: GameSettings): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(mergeSettings(settings)));
    return true;
  } catch {
    return false;
  }
}

export function defaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

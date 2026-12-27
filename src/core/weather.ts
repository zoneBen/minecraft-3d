import { normalizeMinutes } from './dayCycle';
import { makeRng, type Rng } from './rng';

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'mist';

export interface WeatherMeta {
  kind: WeatherKind;
  label: string;
  mark: string;
  note: string;
}

export const WEATHER_META: Record<WeatherKind, WeatherMeta> = {
  clear: { kind: 'clear', label: '晴朗', mark: '晴', note: '风里有信纸的味道' },
  cloudy: { kind: 'cloudy', label: '多云', mark: '云', note: '云影走过山坡' },
  rain: { kind: 'rain', label: '细雨', mark: '雨', note: '护好邮包慢慢走' },
  mist: { kind: 'mist', label: '薄雾', mark: '雾', note: '远山躲进雾里了' },
};

export const WEATHER_KINDS: WeatherKind[] = ['clear', 'cloudy', 'rain', 'mist'];

export interface WeatherBlock {
  start: number;
  end: number;
  kind: WeatherKind;
}

/** 第 1 天固定天气（保证教学日清晨晴朗；午后转多云，傍晚一场阵雨，入夜转晴）。 */
const DAY1_BLOCKS: WeatherBlock[] = [
  { start: 0, end: 11 * 60, kind: 'clear' },
  { start: 11 * 60, end: 15 * 60, kind: 'cloudy' },
  { start: 15 * 60, end: 18 * 60, kind: 'rain' },
  { start: 18 * 60, end: 20 * 60 + 30, kind: 'cloudy' },
  { start: 20 * 60 + 30, end: 24 * 60, kind: 'clear' },
];

const WEIGHTS: Record<WeatherKind, number> = { clear: 42, cloudy: 28, rain: 21, mist: 9 };

function pickKind(rng: Rng, prev: WeatherKind | null): WeatherKind {
  const weights: Record<WeatherKind, number> = { ...WEIGHTS };
  if (prev) weights[prev] *= 0.35;
  const total = weights.clear + weights.cloudy + weights.rain + weights.mist;
  let roll = rng.next() * total;
  for (const k of WEATHER_KINDS) {
    roll -= weights[k];
    if (roll <= 0) return k;
  }
  return 'clear';
}

/**
 * 生成某一天的天气时间线（游戏分钟 0–1440，无缝覆盖）。
 * 完全由 (seed, day) 决定：刷新页面、读档、换日都不会重抽。
 */
export function weatherBlocks(seed: number, day: number): WeatherBlock[] {
  if (day === 1) return DAY1_BLOCKS.map((b) => ({ ...b }));
  const rng = makeRng(seed, 'weather', day);
  const blocks: WeatherBlock[] = [];
  let t = 0;
  let prev: WeatherKind | null = null;
  while (t < 1440) {
    const left = 1440 - t;
    let dur = t === 0 ? rng.int(190, 300) : rng.int(150, 270);
    if (dur > left) dur = left;
    if (left - dur < 75) dur = left; // 不留太短的尾巴
    const kind = pickKind(rng, prev);
    blocks.push({ start: t, end: t + dur, kind });
    t += dur;
    prev = kind;
  }
  return blocks;
}

export function weatherBlockAt(seed: number, day: number, minutes: number): WeatherBlock {
  const m = normalizeMinutes(minutes);
  const blocks = weatherBlocks(seed, day);
  for (const b of blocks) {
    if (m >= b.start && m < b.end) return b;
  }
  return blocks[blocks.length - 1]!;
}

export function weatherKindAt(seed: number, day: number, minutes: number): WeatherKind {
  return weatherBlockAt(seed, day, minutes).kind;
}

export function weatherInfoAt(seed: number, day: number, minutes: number): WeatherMeta {
  return WEATHER_META[weatherKindAt(seed, day, minutes)];
}

/** 当前时段距下一次天气变化的游戏分钟数（0 表示马上变天）。 */
export function minutesUntilWeatherChange(seed: number, day: number, minutes: number): number {
  const m = normalizeMinutes(minutes);
  const b = weatherBlockAt(seed, day, minutes);
  return Math.max(0, b.end - m);
}

export function weatherMeta(kind: WeatherKind): WeatherMeta {
  return WEATHER_META[kind];
}

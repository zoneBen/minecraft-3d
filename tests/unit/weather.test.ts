import { describe, expect, it } from 'vitest';
import {
  WEATHER_KINDS,
  WEATHER_META,
  minutesUntilWeatherChange,
  weatherBlockAt,
  weatherBlocks,
  weatherInfoAt,
  weatherKindAt,
  weatherMeta,
} from '../../src/core/weather';

describe('weather timeline', () => {
  it('day 1 is a fixed, friendly schedule for the tutorial', () => {
    expect(weatherKindAt(123, 1, 8 * 60 + 30)).toBe('clear');
    expect(weatherKindAt(123, 1, 12 * 60)).toBe('cloudy');
    expect(weatherKindAt(123, 1, 16 * 60)).toBe('rain');
    expect(weatherKindAt(123, 1, 19 * 60)).toBe('cloudy');
    expect(weatherKindAt(123, 1, 21 * 60)).toBe('clear');
    expect(weatherKindAt(123, 1, 23 * 60 + 59)).toBe('clear');
    expect(weatherKindAt(123, 1, 0)).toBe('clear');
    // 换日前后不同种子下第 1 天都相同
    expect(weatherKindAt(999, 1, 16 * 60)).toBe('rain');
    expect(weatherInfoAt(123, 1, 16 * 60).label).toBe('细雨');
    // 边界：15:00 属于下雨段
    expect(weatherBlockAt(123, 1, 15 * 60).start).toBe(15 * 60);
    expect(weatherBlockAt(123, 1, 15 * 60 - 1).kind).toBe('cloudy');
  });

  it('is deterministic per (seed, day) and varies across seeds and days', () => {
    const a = weatherBlocks(424242, 5);
    const b = weatherBlocks(424242, 5);
    expect(a).toEqual(b);
    const sig = (blocks: typeof a) => blocks.map((x) => `${x.start}-${x.end}:${x.kind}`).join('|');
    const sigs = new Set<string>();
    for (let day = 2; day < 20; day++) sigs.add(sig(weatherBlocks(424242, day)));
    expect(sigs.size).toBeGreaterThan(8);
    const other = weatherBlocks(999, 5);
    expect(sig(other)).not.toBe(sig(a));
  });

  it('blocks always cover the whole day contiguously', () => {
    for (const seed of [1, 42, 20261226, 987654]) {
      for (let day = 1; day <= 45; day++) {
        const blocks = weatherBlocks(seed, day);
        expect(blocks.length).toBeGreaterThanOrEqual(4);
        expect(blocks[0]!.start).toBe(0);
        expect(blocks[blocks.length - 1]!.end).toBe(1440);
        for (let i = 0; i < blocks.length; i++) {
          const blk = blocks[i]!;
          expect(blk.end).toBeGreaterThan(blk.start);
          expect(WEATHER_KINDS).toContain(blk.kind);
          if (i > 0) expect(blk.start).toBe(blocks[i - 1]!.end);
        }
        for (const probe of [0, 300, 720, 1000, 1439]) {
          const found = weatherBlockAt(seed, day, probe);
          expect(probe).toBeGreaterThanOrEqual(found.start);
          expect(probe).toBeLessThan(found.end);
        }
      }
    }
  });

  it('produces a varied mix of weather over a couple of weeks', () => {
    const seen = new Map<string, number>();
    const days = 20;
    for (let day = 2; day < 2 + days; day++) {
      const blocks = weatherBlocks(2026, day);
      for (const blk of blocks) seen.set(blk.kind, (seen.get(blk.kind) ?? 0) + 1);
    }
    for (const kind of ['clear', 'cloudy', 'rain'] as const) {
      expect(seen.get(kind) ?? 0).toBeGreaterThan(4);
    }
    expect(seen.get('mist') ?? 0).toBeGreaterThan(0);
    // 相邻两段通常不重复（避免长时间同一种阴雨）
    let repeats = 0;
    let total = 0;
    for (let day = 2; day < 20; day++) {
      const blocks = weatherBlocks(2026, day);
      for (let i = 1; i < blocks.length; i++) {
        total++;
        if (blocks[i]!.kind === blocks[i - 1]!.kind) repeats++;
      }
    }
    expect(repeats / total).toBeLessThan(0.4);
  });

  it('normalizes minutes and reports time until the next change', () => {
    expect(weatherKindAt(7, 1, 1440 + 16 * 60)).toBe('rain');
    expect(weatherKindAt(7, 1, -60)).toBe('clear');
    expect(weatherKindAt(7, 1, 16 * 60 + 59.5)).toBe('rain');
    expect(weatherKindAt(7, 1, 17 * 60 + 59.5)).toBe('rain');
    expect(weatherKindAt(7, 1, 18 * 60)).toBe('cloudy');
    expect(minutesUntilWeatherChange(7, 1, 17 * 60)).toBe(60);
    expect(minutesUntilWeatherChange(7, 1, 18 * 60)).toBe(150);
    expect(minutesUntilWeatherChange(7, 1, 23 * 60 + 59)).toBe(1);
    expect(minutesUntilWeatherChange(7, 1, 23 * 60 + 59.5)).toBeCloseTo(0.5, 4);
  });

  it('exposes metadata for every kind', () => {
    for (const k of WEATHER_KINDS) {
      const m = weatherMeta(k);
      expect(m.kind).toBe(k);
      expect(m.label.length).toBeGreaterThan(0);
      expect(m.mark.length).toBeGreaterThan(0);
      expect(m.note.length).toBeGreaterThan(3);
      expect(WEATHER_META[k]).toEqual(m);
    }
    expect(new Set(WEATHER_KINDS.map((k) => WEATHER_META[k].mark)).size).toBe(4);
  });
});

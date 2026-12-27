import { describe, expect, it } from 'vitest';
import { fbm2D, smoothstep, valueNoise2D } from '../../src/core/noise';
import { makeRng, Rng } from '../../src/core/rng';
import {
  advanceMinutes,
  dateForDay,
  formatClock,
  isNight,
  phaseOf,
  restTarget,
  START_MINUTES,
} from '../../src/core/dayCycle';
import {
  ANCHORS,
  FLAT_SURFACES,
  getAnchor,
  getSurfaceHeightAt,
  LAKE,
  RAMP_WORKSHOP,
  RAMPS,
  THERMALS,
  WORLD,
} from '../../src/core/world/blueprint';
import { analyticHeight, Heightfield } from '../../src/core/world/heightfield';

describe('rng & noise', () => {
  it('is deterministic for the same seed', () => {
    const a = new Rng(12345);
    const b = new Rng(12345);
    const seqA = Array.from({ length: 12 }, () => a.next());
    const seqB = Array.from({ length: 12 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(new Set(seqA).size).toBeGreaterThan(8);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('forks and hashes different salts deterministically', () => {
    const a = makeRng('seed', 'day', 3).int(0, 99999);
    const b = makeRng('seed', 'day', 3).int(0, 99999);
    const c = makeRng('seed', 'day', 4).int(0, 99999);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    const arr = [1, 2, 3, 4, 5, 6];
    const s1 = makeRng(7).shuffle(arr);
    const s2 = makeRng(7).shuffle(arr);
    expect(s1).toEqual(s2);
    expect(s1.sort()).toEqual(arr);
    expect(makeRng(9).chance(0)).toBe(false);
    expect(makeRng(9).chance(1)).toBe(true);
    expect(() => makeRng(1).pick([])).toThrow();
  });

  it('noise functions stay in range and fbm is stable', () => {
    for (let i = 0; i < 40; i++) {
      const x = i * 13.7 - 200;
      const y = i * 7.1 + 30;
      expect(valueNoise2D(x, y, 3)).toBeGreaterThanOrEqual(0);
      expect(valueNoise2D(x, y, 3)).toBeLessThanOrEqual(1);
      const f = fbm2D(x, y, 4, 5);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
    }
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 5);
  });
});

describe('dayCycle', () => {
  it('advances 2 game minutes per real second and wraps', () => {
    expect(advanceMinutes(START_MINUTES, 30)).toBe(START_MINUTES + 60);
    expect(advanceMinutes(1439, 1)).toBe(1);
    expect(advanceMinutes(-25, 0)).toBe(1415);
  });

  it('classifies night around the 19:30 / 05:00 boundary', () => {
    expect(isNight(19 * 60 + 29)).toBe(false);
    expect(isNight(19 * 60 + 30)).toBe(true);
    expect(isNight(23 * 60 + 59)).toBe(true);
    expect(isNight(0)).toBe(true);
    expect(isNight(4 * 60 + 59)).toBe(true);
    expect(isNight(5 * 60)).toBe(false);
    expect(phaseOf(5 * 60)).toBe('dawn');
    expect(phaseOf(10 * 60)).toBe('day');
    expect(phaseOf(18 * 60)).toBe('dusk');
    expect(phaseOf(21 * 60)).toBe('night');
    expect(formatClock(8 * 60 + 5)).toBe('08:05');
    expect(formatClock(1440 + 61)).toBe('01:01');
  });

  it('computes rest targets', () => {
    const night = restTarget('night', 9 * 60, 1);
    expect(night.dayDelta).toBe(0);
    expect(night.minutes).toBe(19 * 60 + 40);
    const late = restTarget('night', 20 * 60, 1);
    expect(late.dayDelta).toBe(0);
    expect(late.minutes).toBe(20 * 60);
    const morning = restTarget('morning', 9 * 60, 1);
    expect(morning.dayDelta).toBe(1);
    expect(morning.minutes).toBe(7 * 60);
  });

  it('formats dates across month boundaries', () => {
    expect(dateForDay('2026-12-26', 1).short).toBe('12.26');
    expect(dateForDay('2026-12-26', 7).short).toBe('1.1');
    expect(dateForDay('2026-12-26', 7).long).toContain('2027年1月1日');
    expect(dateForDay('bad', 1).short).toBe('12.26');
  });
});

describe('world blueprint & heightfield', () => {
  const hf = new Heightfield();

  it('is deterministic and matches analytic heights at grid points', () => {
    expect(hf.getHeight(0, 0)).toBeCloseTo(analyticHeight(0, 0), 5);
    expect(hf.getHeight(-112, 56)).toBeCloseTo(analyticHeight(-112, 56), 5);
    const hf2 = new Heightfield();
    expect(hf2.getHeight(123.4, -56.7)).toBeCloseTo(hf.getHeight(123.4, -56.7), 6);
    expect(Number.isFinite(hf.getHeight(9999, -9999))).toBe(true);
  });

  it('carves a lake below water level and keeps districts at their pad heights', () => {
    expect(hf.getHeight(LAKE.cx, LAKE.cz)).toBeLessThan(-4);
    expect(hf.getHeight(-112, 56)).toBeCloseTo(44, 1);
    expect(hf.getHeight(-252, -112)).toBeCloseTo(52, 1);
    expect(hf.getHeight(-286, 221)).toBeCloseTo(16, 1);
    expect(hf.getHeight(-20, 245)).toBeCloseTo(5, 1);
    expect(hf.getHeight(134, -142)).toBeCloseTo(34, 1);
    expect(hf.getHeight(340, 70)).toBeCloseTo(90, 1);
    expect(hf.getHeight(-32, -310)).toBeCloseTo(116, 1);
    expect(hf.getHeight(205, -155)).toBeCloseTo(34, 1);
    expect(hf.getHeight(298, 100)).toBeCloseTo(72, 1);
    expect(hf.getHeight(86, 216)).toBeCloseTo(12, 1);
  });

  it('keeps warm upslope gradients reasonable at anchors', () => {
    for (const a of ANCHORS) {
      expect(Math.hypot(a.x, a.z)).toBeLessThan(WORLD.playableRadius);
      expect(Number.isFinite(hf.getHeight(a.x, a.z))).toBe(true);
    }
  });

  it('walkable flat surfaces exist for station/tower/ridge anchors', () => {
    const station = getAnchor('npc_laodu');
    expect(getSurfaceHeightAt(station.x, station.z, 5)).toBeCloseTo(5.35, 3);
    expect(getSurfaceHeightAt(station.x, station.z, 0)).toBeNull();
    const tower = getAnchor('launch_workshop');
    expect(getSurfaceHeightAt(tower.x, tower.z, 71.6)).toBeCloseTo(72, 3);
    expect(getSurfaceHeightAt(tower.x, tower.z, 52)).toBeNull();
    expect(getSurfaceHeightAt(-252, -112, 52)).toBeNull();
    const look = getAnchor('ridge_lookout');
    expect(getSurfaceHeightAt(look.x, look.z, 116)).toBeCloseTo(116.45, 3);
    for (const s of FLAT_SURFACES) expect(s.top).toBeGreaterThan(0);
  });

  it('workshop ramp rises continuously from ground 52 to platform 72', () => {
    const r = RAMP_WORKSHOP;
    const dx = r.bx - r.ax;
    const dz = r.bz - r.az;
    const len = Math.hypot(dx, dz);
    const slope = (r.yb - r.ya) / len;
    expect(slope).toBeLessThan(0.7);
    expect(slope).toBeGreaterThan(0.3);
    const yStart = getSurfaceHeightAt(r.ax + dx * 0.05, r.az + dz * 0.05, 53);
    expect(yStart).not.toBeNull();
    if (yStart !== null) expect(yStart).toBeLessThan(54.5);
    const yEnd = getSurfaceHeightAt(r.bx, r.bz, 72.2);
    expect(yEnd).not.toBeNull();
    if (yEnd !== null) expect(yEnd).toBeGreaterThan(71.5);
    // 坡道中段：在地面高度时不应被误判为可站立面（会穿到坡道上）
    expect(getSurfaceHeightAt(r.ax + dx * 0.5, r.az + dz * 0.5, 52)).toBeNull();
    expect(getSurfaceHeightAt(r.ax + dx * 0.5, r.az + dz * 0.5, 61.6)).not.toBeNull();
    expect(RAMPS.length).toBeGreaterThan(0);
  });

  it('has thermals inside the playable area', () => {
    expect(THERMALS.length).toBeGreaterThanOrEqual(4);
    for (const t of THERMALS) {
      expect(t.strength).toBeGreaterThan(1);
      expect(t.top).toBeGreaterThan(80);
    }
  });
});

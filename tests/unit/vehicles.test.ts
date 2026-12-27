import { describe, expect, it } from 'vitest';
import {
  isStaticVehicleSpot,
  rollVehicleStates,
  VEHICLE_DEFS,
  VEHICLE_SPECS,
  vehicleDef,
  vehicleKindLabel,
  type VehicleSaveState,
} from '../../src/core/vehicles';
import { LAKE } from '../../src/core/world/blueprint';
import { Heightfield } from '../../src/core/world/heightfield';
import { createSession, parseSession, serializeSession } from '../../src/core/save';

const hf = new Heightfield();

function assertValid(states: VehicleSaveState[]): void {
  expect(states).toHaveLength(4);
  const ids = states.map((s) => s.id);
  expect(new Set(ids).size).toBe(4);
  for (const def of VEHICLE_DEFS) {
    const st = states.find((s) => s.id === def.id);
    expect(st).toBeDefined();
    expect(st!.kind).toBe(def.kind);
    expect(Number.isFinite(st!.x)).toBe(true);
    expect(Number.isFinite(st!.z)).toBe(true);
    expect(Number.isFinite(st!.yaw)).toBe(true);
    expect(isStaticVehicleSpot(hf, st!.x, st!.z)).toBe(true);
    expect(Math.hypot(st!.x, st!.z)).toBeLessThan(560);
    expect(hf.getHeight(st!.x, st!.z)).toBeGreaterThanOrEqual(1.0);
    expect(hf.getSlope(st!.x, st!.z)).toBeLessThanOrEqual(0.46);
    const ld = Math.hypot((st!.x - LAKE.cx) / LAKE.rx, (st!.z - LAKE.cz) / LAKE.rz);
    expect(ld).toBeGreaterThanOrEqual(0.95);
  }
  for (let i = 0; i < states.length; i++) {
    for (let j = i + 1; j < states.length; j++) {
      expect(Math.hypot(states[i]!.x - states[j]!.x, states[i]!.z - states[j]!.z)).toBeGreaterThan(6);
    }
  }
}

describe('vehicle specs', () => {
  it('defines two bikes and two karts with sensible speeds', () => {
    expect(VEHICLE_DEFS.filter((d) => d.kind === 'bike')).toHaveLength(2);
    expect(VEHICLE_DEFS.filter((d) => d.kind === 'kart')).toHaveLength(2);
    for (const def of VEHICLE_DEFS) {
      const spec = VEHICLE_SPECS[def.kind];
      expect(spec.maxSpeed).toBeGreaterThan(5);
      expect(spec.boostSpeed).toBeGreaterThan(spec.maxSpeed);
      expect(spec.reverseSpeed).toBeGreaterThan(0);
      expect(spec.turnRate).toBeGreaterThan(1);
      expect(spec.radius).toBeGreaterThan(0.4);
      expect(spec.wheelRadius).toBeGreaterThan(0.1);
    }
    expect(VEHICLE_SPECS.kart.maxSpeed).toBeGreaterThan(VEHICLE_SPECS.bike.maxSpeed);
    expect(VEHICLE_SPECS.bike.leanMax).toBeGreaterThan(VEHICLE_SPECS.kart.leanMax);
    expect(vehicleDef('bike-1')?.kind).toBe('bike');
    expect(vehicleDef('nope')).toBeUndefined();
    expect(vehicleKindLabel('bike')).toBe('自行车');
    expect(vehicleKindLabel('kart')).toBe('卡丁车');
  });
});

describe('random vehicle spawning', () => {
  it('rolls 4 valid, spaced vehicles for a given seed and day', () => {
    assertValid(rollVehicleStates(2026, 1, hf));
    assertValid(rollVehicleStates(12345, 2, hf));
  });

  it('is deterministic for the same seed/day and changes across days or seeds', () => {
    const a = rollVehicleStates(777, 3, hf);
    const b = rollVehicleStates(777, 3, hf);
    expect(a).toEqual(b);
    const c = rollVehicleStates(777, 4, hf);
    const d = rollVehicleStates(778, 3, hf);
    const key = (arr: VehicleSaveState[]) => arr.map((v) => `${v.id}:${v.x.toFixed(1)},${v.z.toFixed(1)}`).join('|');
    expect(key(a)).not.toBe(key(c));
    expect(key(a)).not.toBe(key(d));
  });

  it('keeps all spawns valid across 24 days and multiple seeds', () => {
    for (const seed of [1, 42, 2026, 0xbeef]) {
      for (let day = 1; day <= 6; day++) {
        assertValid(rollVehicleStates(seed, day, hf));
      }
    }
  });

  it('always honours the extra validator (buildings, rail, station)', () => {
    const validator = (x: number, z: number) => x > -100;
    for (const day of [1, 2, 3, 8, 9]) {
      const states = rollVehicleStates(555, day, hf, validator);
      expect(states).toHaveLength(4);
      for (const st of states) {
        expect(st.x).toBeGreaterThan(-100);
        expect(isStaticVehicleSpot(hf, st.x, st.z)).toBe(true);
      }
    }
  });

  it('gives varied positions day to day (refresh at dawn)', () => {
    const positions = new Set<string>();
    for (let day = 1; day <= 10; day++) {
      const states = rollVehicleStates(31337, day, hf);
      positions.add(states.map((s) => `${Math.round(s.x / 10)},${Math.round(s.z / 10)}`).join('|'));
    }
    expect(positions.size).toBeGreaterThan(5);
  });

  it('rejects invalid spots statically (water, steep, markers, ramp)', () => {
    expect(isStaticVehicleSpot(hf, 0, 360)).toBe(false); // 湖心
    expect(isStaticVehicleSpot(hf, 999, 0)).toBe(false); // 界外
    expect(isStaticVehicleSpot(hf, -270, -108)).toBe(false); // 弹射塔
    expect(isStaticVehicleSpot(hf, 205, -155)).toBe(false); // 空投圈
    expect(isStaticVehicleSpot(hf, Number.NaN, 0)).toBe(false);
  });
});

describe('vehicle save compatibility', () => {
  it('createSession starts with an empty vehicle slot that persists when filled', () => {
    const s = createSession(42, '2026-12-26');
    expect(Array.isArray(s.vehicles)).toBe(true);
    expect(s.vehicles).toHaveLength(0);
    const states = rollVehicleStates(42, 1, hf);
    const saved = { ...s, vehicles: states };
    const parsed = parseSession(serializeSession(saved));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.session.vehicles).toEqual(states);
  });

  it('accepts older saves without a vehicles field and fills it with an empty list', () => {
    const s = createSession(42, '2026-12-26') as unknown as Record<string, unknown>;
    delete s.vehicles;
    const parsed = parseSession(JSON.stringify(s));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.session.vehicles).toEqual([]);
  });

  it('rejects malformed vehicle entries', () => {
    const s = createSession(42, '2026-12-26');
    const bad = { ...s, vehicles: [{ id: 'bike-1', kind: 'plane', x: 0, z: 0, yaw: 0 }] };
    expect(parseSession(JSON.stringify(bad)).ok).toBe(false);
    const bad2 = { ...s, vehicles: [{ id: 'bike-1', kind: 'bike', x: 'oops', z: 0, yaw: 0 }] };
    expect(parseSession(JSON.stringify(bad2)).ok).toBe(false);
  });
});

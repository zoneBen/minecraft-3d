import { describe, expect, it } from 'vitest';
import {
  clearSession,
  createSession,
  DEFAULT_SETTINGS,
  loadSession,
  loadSettings,
  mergeSettings,
  parseSession,
  saveSession,
  saveSettings,
  serializeSession,
  SETTINGS_KEY,
  SAVE_BACKUP_KEY,
  SAVE_KEY,
  type StorageLike,
} from '../../src/core/save';
import { applyFact } from '../../src/core/quests/questReducer';
import { generateSheet } from '../../src/core/quests/questGenerator';
import { getFullDayStampId, getStampDef, STAMP_BY_ID, stampTotalFromCounts, uniqueStamps } from '../../src/core/stamps';
import { hasUnlock, progressionFor, RANKS, UNLOCKS } from '../../src/core/progression';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('save / load', () => {
  it('creates a complete day-1 session', () => {
    const s = createSession(123, '2026-12-26');
    expect(s.version).toBe(1);
    expect(s.day).toBe(1);
    expect(s.minutes).toBe(8 * 60 + 30);
    expect(s.sheet.quests).toHaveLength(3);
    expect(s.player.x).toBe(-106);
    expect(s.stamps).toEqual({});
    expect(s.trackedQuestId).toBe('q1-1');
  });

  it('round-trips through serialization and storage', () => {
    const storage = memoryStorage();
    let session = createSession(555, '2026-12-26');
    session = { ...session, day: 2, minutes: 1190, sheet: generateSheet(2, 555), flags: { gliderUnlocked: true } };
    session.stamps['deliver-tin'] = 1;
    session.carry = {
      itemId: 'q2-2:站灯',
      name: '站灯',
      questId: 'q2-2',
      state: 'scattered',
      fragile: false,
      kind: 'lamp',
    };
    session.scattered = { x: 12.5, z: -3.25 };
    expect(saveSession(storage, session)).toBe(true);
    const loaded = loadSession(storage);
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.session).toEqual(session);
      expect(loaded.session.carry?.state).toBe('scattered');
    }
    const parsed = parseSession(serializeSession(session));
    expect(parsed.ok).toBe(true);
  });

  it('returns empty when no save exists or storage is missing', () => {
    expect(loadSession(null).status).toBe('empty');
    expect(loadSession(memoryStorage()).status).toBe('empty');
    expect(saveSession(null, createSession(1))).toBe(false);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('backs up and discards corrupted saves instead of crashing', () => {
    const storage = memoryStorage();
    const badSamples = ['not json{', JSON.stringify({ version: 2 }), JSON.stringify({ ...createSession(1), day: 5 })];
    for (const raw of badSamples) {
      storage.setItem(SAVE_KEY, raw);
      const res = loadSession(storage);
      expect(res.status).toBe('corrupt');
      expect(storage.getItem(SAVE_KEY)).toBeNull();
      expect(storage.getItem(SAVE_BACKUP_KEY)).toBe(raw);
    }
    expect(parseSession('[]').ok).toBe(false);
    const tampered = { ...createSession(1), sheet: { day: 1, quests: [] } };
    expect(parseSession(JSON.stringify(tampered)).ok).toBe(false);
    const badCount = { ...createSession(1), day: 1.5 };
    expect(parseSession(JSON.stringify(badCount)).ok).toBe(false);
  });

  it('does not write invalid sessions', () => {
    const storage = memoryStorage();
    const bad = { ...createSession(1), minutes: 5000 };
    expect(saveSession(storage, bad as any)).toBe(false);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    clearSession(storage);
    clearSession(null);
  });

  it('supports deleting a session', () => {
    const storage = memoryStorage();
    saveSession(storage, createSession(1));
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
    clearSession(storage);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });
});

describe('settings', () => {
  it('merges partial data with defaults and clamps invalid values', () => {
    const merged = mergeSettings({ music: 0.2, quality: 'low' });
    expect(merged.music).toBe(0.2);
    expect(merged.quality).toBe('low');
    expect(merged.master).toBe(DEFAULT_SETTINGS.master);
    expect(mergeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(mergeSettings({ master: 9, nonsense: true })).toEqual(DEFAULT_SETTINGS);
    expect(mergeSettings('oops')).toEqual(DEFAULT_SETTINGS);
  });

  it('saves and reloads settings under a separate key', () => {
    const storage = memoryStorage();
    const next = { ...DEFAULT_SETTINGS, quality: 'high' as const, sfx: 0.35, invertY: true };
    expect(saveSettings(storage, next)).toBe(true);
    expect(storage.getItem(SETTINGS_KEY)).toContain('"invertY":true');
    expect(loadSettings(storage)).toEqual(next);
    storage.setItem(SETTINGS_KEY, '{broken');
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
  });
});

describe('stamps & progression', () => {
  it('has consistent stamp definitions with unique ids', () => {
    const ids = Object.keys(STAMP_BY_ID);
    expect(ids.length).toBe(23);
    expect(new Set(ids).size).toBe(23);
    for (const def of Object.values(STAMP_BY_ID)) {
      expect(def.char.length).toBeGreaterThan(0);
      expect(def.title.length).toBeGreaterThan(1);
    }
    expect(getStampDef('nope').id).toBe('nope');
    expect(getFullDayStampId(1)).toBe('fullday-1');
    expect(getFullDayStampId(5)).toBe('fullday-1');
    expect(getFullDayStampId(4)).toBe('fullday-4');
  });

  it('counts totals and unique stamps', () => {
    expect(stampTotalFromCounts({ a: 2, b: 3, bad: -1 })).toBe(5);
    expect(uniqueStamps({ a: 2, b: 0, c: 1 })).toBe(2);
  });

  it('computes ranks, progress and unlocks at thresholds', () => {
    const p0 = progressionFor({});
    expect(p0.rank.title).toBe('见习邮差');
    expect(p0.total).toBe(0);
    expect(p0.nextRank?.title).toBe('青禾邮差');
    expect(p0.unlocked).toHaveLength(0);
    expect(p0.nextUnlock?.id).toBe('charm-acorn');
    expect(p0.rankProgress).toBe(0);

    const p8 = progressionFor({ x: 8 });
    expect(p8.rank.title).toBe('青禾邮差');
    expect(p8.unlocked.map((u) => u.id)).toEqual(['charm-acorn']);
    expect(hasUnlock({ x: 8 }, 'charm-acorn')).toBe(true);
    expect(hasUnlock({ x: 7 }, 'charm-acorn')).toBe(false);
    expect(hasUnlock({ x: 999 }, 'nope')).toBe(false);

    const max = progressionFor({ x: UNLOCKS[UNLOCKS.length - 1]!.at + 10 });
    expect(max.rank.title).toBe(RANKS[RANKS.length - 1]!.title);
    expect(max.nextRank).toBeNull();
    expect(max.nextUnlock).toBeNull();
    expect(max.rankProgress).toBe(1);
    expect(max.unlocked.length).toBe(UNLOCKS.length);
    expect(max.toNextRank).toBe(0);
    expect(max.toNextUnlock).toBe(0);
  });

  it('returns consistent intermediate values', () => {
    const p = progressionFor({ x: 11 });
    expect(p.total).toBe(11);
    expect(p.nextRank?.title).toBe('风语邮差');
    expect(p.toNextRank).toBe(5);
    expect(p.nextUnlock?.id).toBe('ribbon-red');
    expect(p.toNextUnlock).toBe(3);
    expect(p.unlockProgress).toBeGreaterThan(0);
    expect(p.unlockProgress).toBeLessThan(1);
    expect(p.rankProgress).toBeGreaterThan(0);
  });
});

describe('facts on generated sheets', () => {
  it('every generated day can be finished by brute force with the reducer', () => {
    for (let day = 3; day < 30; day++) {
      let s = { sheet: generateSheet(day, 2026), carry: null as any };
      // finish quests in order, 20:30 so night quests work
      for (let guard = 0; guard < 12; guard++) {
        const quest = s.sheet.quests.find((q: any) => q.status === 'active');
        if (!quest) break;
        const stepAnchor = quest.steps[quest.current].anchorId as string;
        if (quest.steps[quest.current].anchorId === 'workshop_counter' && quest.tag === '空投') {
          s = applyFact(s, { type: 'INTERACT', anchorId: 'workshop_counter', nowMinutes: 1230 });
          s = applyFact(s, { type: 'DROP_CRATE' });
          s = applyFact(s, { type: 'CRATE_LANDED', inRing: true, ringAnchorId: quest.steps[1].anchorId! });
        } else {
          const r = applyFact(s, { type: 'INTERACT', anchorId: stepAnchor, nowMinutes: 1230 });
          // if carrying something from another quest, finish that one first
          if (!r.changed && s.carry) {
            const other = s.sheet.quests.find((q: any) => q.id === s.carry.questId)!;
            s = applyFact(s, { type: 'INTERACT', anchorId: other.steps[other.current].anchorId!, nowMinutes: 1230 });
          } else {
            s = r;
          }
        }
      }
      expect(s.sheet.quests.every((q: any) => q.status === 'done')).toBe(true);
    }
  });
});

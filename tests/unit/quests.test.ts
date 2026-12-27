import { describe, expect, it } from 'vitest';
import { ANCHOR_BY_ID } from '../../src/core/world/blueprint';
import { generateSheet, tagsForDay, ALL_TAGS } from '../../src/core/quests/questGenerator';
import { applyFact, findStepAtAnchor, type QuestState } from '../../src/core/quests/questReducer';
import { activeQuests, isSheetComplete, targetAnchorId } from '../../src/core/quests/questTypes';
import type { DailySheet, Quest } from '../../src/core/quests/questTypes';
import { STAMP_BY_ID } from '../../src/core/stamps';

function fresh(day: number, seed = 424242): QuestState {
  return { sheet: generateSheet(day, seed), carry: null };
}

function findQuest(sheet: DailySheet, tag: Quest['tag']): Quest {
  const q = sheet.quests.find((x) => x.tag === tag);
  if (!q) throw new Error(`no quest with tag ${tag}`);
  return q;
}

describe('quest generator', () => {
  it('day 1 is the fixed tutorial sheet', () => {
    const sheet = generateSheet(1, 99);
    expect(sheet.day).toBe(1);
    expect(sheet.quests.map((q) => q.tag)).toEqual(['投递', '取件', '空投']);
    expect(sheet.quests[0]!.steps[0]!.anchorId).toBe('post_counter');
    expect(sheet.quests[0]!.steps[1]!.anchorId).toBe('npc_tiepi');
    expect(sheet.quests[1]!.fragile).toBe(true);
    expect(sheet.quests[1]!.steps[0]!.anchorId).toBe('tin_counter');
    expect(sheet.quests[1]!.steps[1]!.anchorId).toBe('npc_ali');
    expect(sheet.quests[2]!.steps[0]!.anchorId).toBe('workshop_counter');
    expect(sheet.quests[2]!.steps[1]!.anchorId).toBe('ring_field');
    expect(sheet.quests[0]!.completionLine.length).toBeGreaterThan(3);
  });

  it('day 2 introduces the night lamp and airdrop', () => {
    const sheet = generateSheet(2, 99);
    expect(sheet.quests.map((q) => q.tag)).toEqual(['投递', '入夜', '空投']);
    const night = findQuest(sheet, '入夜');
    expect(night.steps[0]!.anchorId).toBe('post_lamp_rack');
    expect(night.steps[1]!.anchorId).toBe('hook_station');
    expect(night.summary).toContain('白天挂上去看不出亮不亮');
  });

  it('is deterministic for the same seed and day, varies across days', () => {
    const a = generateSheet(4, 777);
    const b = generateSheet(4, 777);
    const c = generateSheet(5, 777);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
    expect(makeKey(a)).not.toBe(makeKey(generateSheet(4, 778)));
  });

  it('holds invariants for 2000 generated days across seeds', () => {
    const seeds = [1, 42, 123456789, 0xdecafbad];
    for (const seed of seeds) {
      for (let day = 3; day < 503; day++) {
        const sheet = generateSheet(day, seed);
        expect(sheet.day).toBe(day);
        expect(sheet.quests).toHaveLength(3);
        const tags = sheet.quests.map((q) => q.tag);
        expect(new Set(tags).size).toBe(3);
        const seenAnchors = new Set<string>();
        for (const q of sheet.quests) {
          expect(q.id).toBe(`q${day}-${q.order + 1}`);
          expect(q.status).toBe('active');
          expect(q.current).toBe(0);
          expect(q.summary.length).toBeGreaterThan(6);
          expect(q.completionLine.length).toBeGreaterThan(4);
          expect(STAMP_BY_ID[q.stampId]).toBeDefined();
          expect(q.steps.length).toBe(2);
          expect(q.steps[0]!.kind).toBe('pickup');
          expect(q.steps[0]!.done).toBe(false);
          for (const s of q.steps) {
            expect(s.anchorId).toBeTruthy();
            expect(ANCHOR_BY_ID[s.anchorId!]).toBeDefined();
            expect(s.label.length).toBeGreaterThan(3);
          }
          const origin = ANCHOR_BY_ID[q.steps[0]!.anchorId!]!;
          const dest = ANCHOR_BY_ID[q.steps[1]!.anchorId!]!;
          expect(origin.id).not.toBe(dest.id);
          if (q.tag === '投递' || q.tag === '取件' || q.tag === '登高') {
            expect(origin.district).not.toBe(dest.district);
          }
          if (q.tag === '空投') {
            expect(origin.kind).toBe('counter');
            expect(dest.kind).toBe('ring');
            expect(q.steps[1]!.kind).toBe('airdrop');
            expect(q.steps[0]!.itemName).toBe(q.steps[1]!.itemName);
          }
          if (q.tag === '入夜') {
            expect(dest.kind).toBe('hook');
            expect(q.steps[1]!.kind).toBe('night_hang');
          }
          if (q.tag === '登高') {
            expect(dest.kind).toBe('lookout');
          }
          expect(seenAnchors.has(dest.id)).toBe(false);
          seenAnchors.add(dest.id);
        }
        // 至少一单纯地面可达（非空投）
        expect(sheet.quests.some((q) => q.tag !== '空投')).toBe(true);
      }
    }
  });

  it('covers all five templates in every 5-day window after day 3', () => {
    for (const seed of [3, 88, 9001]) {
      for (let start = 3; start < 120; start++) {
        const windowTags = new Set<string>();
        for (let d = start; d < start + 5; d++) {
          for (const t of tagsForDay(d, seed)) windowTags.add(t);
        }
        expect(windowTags.size).toBe(ALL_TAGS.length);
      }
    }
  });
});

function makeKey(sheet: DailySheet): string {
  return sheet.quests.map((q) => `${q.tag}:${q.steps[1]!.anchorId}:${q.steps[1]!.itemName}`).join('|');
}

describe('quest reducer', () => {
  it('walks the whole tutorial day to completion', () => {
    // q1: counter -> tin
    let s = applyFact(fresh(1), { type: 'INTERACT', anchorId: 'post_counter', nowMinutes: 600 });
    expect(s.events.map((e) => e.type)).toEqual(['pickup']);
    expect(s.carry?.name).toContain('信');
    expect(s.sheet.quests[0]!.current).toBe(1);
    expect(targetAnchorId(s.sheet.quests[0]!)).toBe('npc_tiepi');
    s = applyFact(s, { type: 'INTERACT', anchorId: 'npc_tiepi', nowMinutes: 610 });
    expect(s.carry).toBeNull();
    expect(s.sheet.quests[0]!.status).toBe('done');
    expect(s.events[0]).toMatchObject({ type: 'questDone', fullDay: false });
    // pick up fragile tape; a second pickup while carrying is blocked with a hint
    s = applyFact(s, { type: 'INTERACT', anchorId: 'tin_counter', nowMinutes: 620 });
    expect(s.carry?.questId).toBe('q1-2');
    const blocked = applyFact(s, { type: 'INTERACT', anchorId: 'workshop_counter', nowMinutes: 621 });
    expect(blocked.changed).toBe(false);
    expect(blocked.events[0]).toMatchObject({ type: 'hint' });
    expect(blocked.carry?.questId).toBe('q1-2');
    s = blocked;
    // deliver fragile tape -> glider workshop
    s = applyFact(s, { type: 'INTERACT', anchorId: 'npc_ali', nowMinutes: 630 });
    expect(s.sheet.quests[1]!.status).toBe('done');
    expect(s.carry).toBeNull();
    // airdrop: pick crate
    s = applyFact(s, { type: 'INTERACT', anchorId: 'workshop_counter', nowMinutes: 640 });
    expect(s.carry?.kind).toBe('crate');
    expect(s.sheet.quests[2]!.current).toBe(1);
    // dropping clears carry
    const dropped = applyFact(s, { type: 'DROP_CRATE' });
    expect(dropped.carry).toBeNull();
    expect(dropped.events.map((e) => e.type)).toEqual(['crateDropped']);
    // miss: no completion, crate on ground
    const missed = applyFact(dropped, { type: 'CRATE_LANDED', inRing: false, ringAnchorId: 'ring_field' });
    expect(missed.sheet.quests[2]!.status).toBe('active');
    expect(missed.events.map((e) => e.type)).toEqual(['crateMissed']);
    // recover crate and walk into ring
    const rec = applyFact(missed, { type: 'CRATE_RECOVERED' });
    expect(rec.carry?.kind).toBe('crate');
    const fin = applyFact(rec, { type: 'CRATE_ENTER_RING', anchorId: 'ring_field' });
    expect(fin.events[0]).toMatchObject({ type: 'questDone', fullDay: true });
    expect(fin.sheet.quests.every((q) => q.status === 'done')).toBe(true);
    expect(isSheetComplete(fin.sheet)).toBe(true);
  });

  it('completes airdrop directly when landing in the ring', () => {
    let s = fresh(1);
    s = runBest(s, ['post_counter', 'npc_tiepi', 'tin_counter', 'npc_ali', 'workshop_counter']);
    let r = applyFact(s, { type: 'DROP_CRATE' });
    r = applyFact(r, { type: 'CRATE_LANDED', inRing: true, ringAnchorId: 'ring_field' });
    expect(r.sheet.quests[2]!.status).toBe('done');
    expect(r.events[0]).toMatchObject({ type: 'questDone', fullDay: true });
    // extra crate landing after done is ignored
    const extra = applyFact(r, { type: 'CRATE_LANDED', inRing: true, ringAnchorId: 'ring_field' });
    expect(extra.changed).toBe(false);
  });

  it('scatters fragile goods on hard landings/water and recovers them', () => {
    let s = fresh(1);
    s = runBest(s, ['post_counter', 'npc_tiepi', 'tin_counter']);
    expect(s.carry?.fragile).toBe(true);
    const soft = applyFact(s, { type: 'LANDED', impact: 7, onWater: false });
    expect(soft.changed).toBe(false);
    expect(soft.carry?.state).toBe('ok');
    const wet = applyFact(s, { type: 'LANDED', impact: 2, onWater: true });
    expect(wet.carry?.state).toBe('scattered');
    expect(wet.events.map((e) => e.type)).toEqual(['itemScattered']);
    // cannot deliver while scattered
    const early = applyFact(wet, { type: 'INTERACT', anchorId: 'npc_ali', nowMinutes: 600 });
    expect(early.sheet.quests[1]!.status).toBe('active');
    expect(early.events[0]).toMatchObject({ type: 'hint' });
    const rec = applyFact(early, { type: 'RECOVER_ITEM' });
    expect(rec.carry?.state).toBe('ok');
    expect(rec.events.map((e) => e.type)).toEqual(['itemRecovered']);
    const done = applyFact(rec, { type: 'INTERACT', anchorId: 'npc_ali', nowMinutes: 600 });
    expect(done.sheet.quests[1]!.status).toBe('done');
    // hard landing also scatters
    const hard = applyFact(s, { type: 'LANDED', impact: 12, onWater: false });
    expect(hard.carry?.state).toBe('scattered');
    // healthy non-fragile cargo never scatters
    let t = fresh(1);
    t = runBest(t, ['post_counter']);
    expect(t.carry?.fragile).toBe(false);
    const land = applyFact(t, { type: 'LANDED', impact: 50, onWater: true });
    expect(land.changed).toBe(false);
    expect(land.carry?.state).toBe('ok');
  });

  it('rejects hanging the night lamp during the day and completes it at night', () => {
    let s = fresh(2);
    s = runBest(s, ['post_counter', 'npc_laodu']);
    s = runBest(s, ['post_lamp_rack']);
    expect(s.carry?.kind).toBe('lamp');
    const dayTry = applyFact(s, { type: 'INTERACT', anchorId: 'hook_station', nowMinutes: 15 * 60 });
    expect(dayTry.sheet.quests[1]!.status).toBe('active');
    expect(dayTry.events[0]).toMatchObject({ type: 'hint', text: '白天挂上去看不出亮不亮，等天黑再来。' });
    const duskTry = applyFact(s, { type: 'INTERACT', anchorId: 'hook_station', nowMinutes: 19 * 60 + 29 });
    expect(duskTry.changed).toBe(false);
    const night = applyFact(s, { type: 'INTERACT', anchorId: 'hook_station', nowMinutes: 19 * 60 + 30 });
    expect(night.sheet.quests[1]!.status).toBe('done');
    expect(night.carry).toBeNull();
    expect(night.events.map((e) => e.type)).toEqual(['questDone', 'lampLit']);
    expect(night.events[1]).toMatchObject({ anchorId: 'hook_station' });
    const afterMidnight = applyFact(s, { type: 'INTERACT', anchorId: 'hook_station', nowMinutes: 1 * 60 });
    expect(afterMidnight.sheet.quests[1]!.status).toBe('done');
  });

  it('expires active quests on day rollover and clears carry', () => {
    let s = fresh(2);
    s = runBest(s, ['post_counter', 'npc_laodu', 'post_lamp_rack']);
    expect(s.carry?.kind).toBe('lamp');
    const r = applyFact(s, { type: 'EXPIRE_DAY' });
    expect(r.carry).toBeNull();
    expect(r.sheet.quests[0]!.status).toBe('done');
    expect(r.sheet.quests[1]!.status).toBe('expired');
    expect(r.sheet.quests[2]!.status).toBe('expired');
    expect(r.sheet.quests.filter((q) => q.status === 'active')).toHaveLength(0);
    expect(r.events.filter((e) => e.type === 'expired')).toHaveLength(2);
    const again = applyFact(r, { type: 'EXPIRE_DAY' });
    expect(again.changed).toBe(false);
    expect(applyFact(r, { type: 'INTERACT', anchorId: 'post_counter', nowMinutes: 500 }).changed).toBe(false);
  });

  it('handles generic hints and no-op facts', () => {
    const s = fresh(1);
    const noAnchor = applyFact(s, { type: 'INTERACT', anchorId: 'npc_ali', nowMinutes: 600 });
    expect(noAnchor.changed).toBe(false);
    expect(noAnchor.events).toHaveLength(0);
    // 合成状态：当前步骤是 deliver 但手上没有对应物品 → 提示先去取件
    let noCarry = fresh(2);
    noCarry = runBest(noCarry, ['post_counter']);
    const deliverEmpty = applyFact(
      { ...noCarry, carry: null },
      { type: 'INTERACT', anchorId: 'npc_laodu', nowMinutes: 600 },
    );
    expect(deliverEmpty.changed).toBe(false);
    expect(deliverEmpty.events[0]).toMatchObject({ type: 'hint' });
    expect(applyFact(s, { type: 'DROP_CRATE' }).changed).toBe(false);
    expect(applyFact(s, { type: 'RECOVER_ITEM' }).changed).toBe(false);
    expect(applyFact(s, { type: 'CRATE_RECOVERED' }).changed).toBe(false);
    expect(applyFact(s, { type: 'CRATE_ENTER_RING', anchorId: 'ring_field' }).changed).toBe(false);
    expect(applyFact(s, { type: 'CRATE_LANDED', inRing: true, ringAnchorId: 'ring_field' }).changed).toBe(false);
    expect(findStepAtAnchor(s.sheet, 'post_counter')?.quest.id).toBe('q1-1');
    expect(findStepAtAnchor(s.sheet, 'nope')).toBeNull();
    expect(activeQuests(s.sheet)).toHaveLength(3);
  });

  it('a pickup at the airdrop ring cannot be triggered by INTERACT', () => {
    let s = fresh(1);
    s = runBest(s, ['post_counter', 'npc_tiepi', 'tin_counter', 'npc_ali', 'workshop_counter']);
    // state has crate; interact on ring does nothing (drop requires DROP_CRATE)
    const r = applyFact(s, { type: 'INTERACT', anchorId: 'ring_field', nowMinutes: 600 });
    expect(r.changed).toBe(false);
    // can't recover a crate while already carrying
    expect(applyFact(s, { type: 'CRATE_RECOVERED' }).changed).toBe(false);
  });
});

function runBest(state: QuestState, anchorIds: string[]): QuestState {
  let s = state;
  for (const anchorId of anchorIds) {
    s = applyFact(s, { type: 'INTERACT', anchorId, nowMinutes: 600 });
  }
  return s;
}

import { isNight } from '../dayCycle';
import type { CarryState, DailySheet, Quest, QuestStep } from './questTypes';

export type QuestFact =
  | { type: 'INTERACT'; anchorId: string; nowMinutes: number }
  | { type: 'DROP_CRATE' }
  | { type: 'CRATE_LANDED'; inRing: boolean; ringAnchorId: string }
  | { type: 'CRATE_ENTER_RING'; anchorId: string }
  | { type: 'CRATE_RECOVERED' }
  | { type: 'RECOVER_ITEM' }
  | { type: 'LANDED'; impact: number; onWater: boolean }
  | { type: 'EXPIRE_DAY' };

export type ReducerEvent =
  | { type: 'pickup'; questId: string; itemName: string }
  | { type: 'hint'; questId: string | null; text: string }
  | { type: 'questDone'; quest: Quest; fullDay: boolean }
  | { type: 'lampLit'; questId: string; anchorId: string }
  | { type: 'itemScattered'; questId: string }
  | { type: 'itemRecovered'; questId: string }
  | { type: 'crateDropped' }
  | { type: 'crateMissed'; questId: string }
  | { type: 'crateRecovered'; questId: string }
  | { type: 'expired'; questId: string; title: string };

export interface QuestState {
  sheet: DailySheet;
  carry: CarryState | null;
}

export interface ReduceResult extends QuestState {
  events: ReducerEvent[];
  changed: boolean;
}

function replaceQuest(sheet: DailySheet, nextQuest: Quest): DailySheet {
  return { ...sheet, quests: sheet.quests.map((q) => (q.id === nextQuest.id ? nextQuest : q)) };
}

function doneStep(step: QuestStep): QuestStep {
  return { ...step, done: true };
}

function completeCurrent(sheet: DailySheet, quest: Quest, events: ReducerEvent[]): DailySheet {
  const cur = quest.steps[quest.current];
  const steps = quest.steps.map((s, i) => (i === quest.current && cur ? doneStep(s) : s));
  const updated: Quest = { ...quest, steps, current: quest.steps.length, status: 'done' };
  const nextSheet = replaceQuest(sheet, updated);
  const fullDay = nextSheet.quests.length > 0 && nextSheet.quests.every((q) => q.status === 'done');
  events.push({ type: 'questDone', quest: updated, fullDay });
  return nextSheet;
}

function findInteractableQuest(sheet: DailySheet, anchorId: string): Quest | null {
  for (const q of sheet.quests) {
    if (q.status !== 'active') continue;
    const cur = q.steps[q.current];
    if (!cur) continue;
    if (cur.anchorId !== anchorId) continue;
    if (cur.kind === 'airdrop') continue;
    return q;
  }
  return null;
}

function findActiveAirdrop(sheet: DailySheet, ringAnchorId?: string): Quest | null {
  for (const q of sheet.quests) {
    if (q.status !== 'active' || q.tag !== '空投') continue;
    const cur = q.steps[q.current];
    if (!cur || cur.kind !== 'airdrop') continue;
    if (ringAnchorId && cur.anchorId !== ringAnchorId) continue;
    return q;
  }
  return null;
}

function carryForQuest(quest: Quest, step: QuestStep): CarryState {
  const kind: CarryState['kind'] = quest.tag === '空投' ? 'crate' : quest.tag === '入夜' ? 'lamp' : 'package';
  return {
    itemId: `${quest.id}:${step.itemName ?? 'item'}`,
    name: step.itemName ?? '包裹',
    questId: quest.id,
    state: 'ok',
    fragile: quest.fragile && kind === 'package',
    kind,
  };
}

/**
 * 纯函数任务状态机：输入当前任务表 + 携带物 + 一条事实，返回新状态与事件。
 * 绝不原地修改入参。
 */
export function applyFact(state: QuestState, fact: QuestFact): ReduceResult {
  const { sheet, carry } = state;
  const events: ReducerEvent[] = [];
  const unchanged = (): ReduceResult => ({ sheet, carry, events, changed: false });

  switch (fact.type) {
    case 'INTERACT': {
      const quest = findInteractableQuest(sheet, fact.anchorId);
      if (!quest) return unchanged();
      const cur = quest.steps[quest.current]!;

      if (cur.kind === 'pickup') {
        if (carry) {
          events.push({ type: 'hint', questId: quest.id, text: '手里还拿着东西，先把这一单送完吧。' });
          return { sheet, carry, events, changed: false };
        }
        const newCarry = carryForQuest(quest, cur);
        const steps = quest.steps.map((s, i) => (i === quest.current ? doneStep(s) : s));
        const updated: Quest = { ...quest, steps, current: quest.current + 1 };
        events.push({ type: 'pickup', questId: quest.id, itemName: newCarry.name });
        return { sheet: replaceQuest(sheet, updated), carry: newCarry, events, changed: true };
      }

      if (cur.kind === 'deliver') {
        if (!carry || carry.questId !== quest.id) {
          events.push({ type: 'hint', questId: quest.id, text: `先去取${cur.itemName ?? '要送的东西'}吧。` });
          return { sheet, carry, events, changed: false };
        }
        if (carry.state === 'scattered') {
          events.push({ type: 'hint', questId: quest.id, text: '东西摔散了，先去把它捡起来吧。' });
          return { sheet, carry, events, changed: false };
        }
        const nextSheet = completeCurrent(sheet, quest, events);
        return { sheet: nextSheet, carry: null, events, changed: true };
      }

      if (cur.kind === 'night_hang') {
        if (!carry || carry.questId !== quest.id) {
          events.push({ type: 'hint', questId: quest.id, text: '先到邮局门廊的灯架取一盏灯。' });
          return { sheet, carry, events, changed: false };
        }
        if (carry.state === 'scattered') {
          events.push({ type: 'hint', questId: quest.id, text: '灯掉在地上了，先回去把它捡起来吧。' });
          return { sheet, carry, events, changed: false };
        }
        if (!isNight(fact.nowMinutes)) {
          events.push({ type: 'hint', questId: quest.id, text: '白天挂上去看不出亮不亮，等天黑再来。' });
          return { sheet, carry, events, changed: false };
        }
        const nextSheet = completeCurrent(sheet, quest, events);
        events.push({ type: 'lampLit', questId: quest.id, anchorId: fact.anchorId });
        return { sheet: nextSheet, carry: null, events, changed: true };
      }

      return unchanged();
    }

    case 'DROP_CRATE': {
      if (!carry || carry.kind !== 'crate' || carry.state !== 'ok') return unchanged();
      events.push({ type: 'crateDropped' });
      return { sheet, carry: null, events, changed: true };
    }

    case 'CRATE_LANDED': {
      const quest = findActiveAirdrop(sheet, fact.ringAnchorId);
      if (!quest) return unchanged();
      if (fact.inRing) {
        const nextSheet = completeCurrent(sheet, quest, events);
        return { sheet: nextSheet, carry, events, changed: true };
      }
      events.push({ type: 'crateMissed', questId: quest.id });
      return { sheet, carry, events, changed: false };
    }

    case 'CRATE_ENTER_RING': {
      const quest = findActiveAirdrop(sheet, fact.anchorId);
      if (!quest) return unchanged();
      if (!carry || carry.kind !== 'crate' || carry.questId !== quest.id || carry.state !== 'ok') return unchanged();
      const nextSheet = completeCurrent(sheet, quest, events);
      return { sheet: nextSheet, carry: null, events, changed: true };
    }

    case 'CRATE_RECOVERED': {
      if (carry) return unchanged();
      const quest = findActiveAirdrop(sheet);
      if (!quest) return unchanged();
      const cur = quest.steps[quest.current]!;
      const newCarry: CarryState = {
        itemId: 'airdrop-crate',
        name: cur.itemName ?? '包裹箱',
        questId: quest.id,
        state: 'ok',
        fragile: false,
        kind: 'crate',
      };
      events.push({ type: 'crateRecovered', questId: quest.id });
      return { sheet, carry: newCarry, events, changed: true };
    }

    case 'RECOVER_ITEM': {
      if (!carry || carry.state !== 'scattered') return unchanged();
      events.push({ type: 'itemRecovered', questId: carry.questId });
      return { sheet, carry: { ...carry, state: 'ok' }, events, changed: true };
    }

    case 'LANDED': {
      if (!carry || !carry.fragile || carry.state !== 'ok') return unchanged();
      if (fact.impact <= 9 && !fact.onWater) return unchanged();
      events.push({ type: 'itemScattered', questId: carry.questId });
      return { sheet, carry: { ...carry, state: 'scattered' }, events, changed: true };
    }

    case 'EXPIRE_DAY': {
      if (!sheet.quests.some((q) => q.status === 'active')) return unchanged();
      const quests = sheet.quests.map((q) => {
        if (q.status !== 'active') return q;
        events.push({ type: 'expired', questId: q.id, title: q.title });
        return { ...q, status: 'expired' as const };
      });
      return { sheet: { ...sheet, quests }, carry: null, events, changed: true };
    }
  }
}

/** 找到某锚点当前对应的进行中任务步骤（供交互提示文案使用）。 */
export function findStepAtAnchor(sheet: DailySheet, anchorId: string): { quest: Quest; step: QuestStep } | null {
  for (const q of sheet.quests) {
    if (q.status !== 'active') continue;
    const cur = q.steps[q.current];
    if (cur && cur.anchorId === anchorId) return { quest: q, step: cur };
  }
  return null;
}

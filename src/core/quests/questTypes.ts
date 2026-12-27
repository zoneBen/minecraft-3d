export type QuestTag = '投递' | '取件' | '空投' | '入夜' | '登高';

export type QuestStepKind = 'pickup' | 'deliver' | 'airdrop' | 'night_hang';

export interface QuestStep {
  id: string;
  kind: QuestStepKind;
  label: string;
  anchorId: string | null;
  itemName: string | null;
  done: boolean;
}

export interface Quest {
  id: string;
  day: number;
  order: number;
  tag: QuestTag;
  title: string;
  summary: string;
  locationName: string;
  targetName: string;
  stampId: string;
  fragile: boolean;
  steps: QuestStep[];
  current: number;
  status: 'active' | 'done' | 'expired';
  completionLine: string;
  hint: string | null;
}

export interface DailySheet {
  day: number;
  quests: Quest[];
}

export interface CarryState {
  itemId: string;
  name: string;
  questId: string;
  state: 'ok' | 'scattered';
  fragile: boolean;
  kind: 'package' | 'crate' | 'lamp';
}

export const TAG_MARK: Record<QuestTag, string> = {
  投递: '投',
  取件: '取',
  空投: '空',
  入夜: '夜',
  登高: '高',
};

export const TAG_STAMP_KIND: Record<QuestTag, 'deliver' | 'pickup' | 'airdrop' | 'night' | 'climb'> = {
  投递: 'deliver',
  取件: 'pickup',
  空投: 'airdrop',
  入夜: 'night',
  登高: 'climb',
};

export function currentStep(quest: Quest): QuestStep | null {
  if (quest.status !== 'active') return null;
  return quest.steps[quest.current] ?? null;
}

export function targetAnchorId(quest: Quest): string | null {
  return currentStep(quest)?.anchorId ?? null;
}

export function activeQuests(sheet: DailySheet): Quest[] {
  return sheet.quests.filter((q) => q.status === 'active');
}

export function isSheetComplete(sheet: DailySheet): boolean {
  return sheet.quests.length > 0 && sheet.quests.every((q) => q.status === 'done');
}

export function doneCount(sheet: DailySheet): number {
  return sheet.quests.filter((q) => q.status === 'done').length;
}

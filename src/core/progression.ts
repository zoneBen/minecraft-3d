import { stampTotalFromCounts } from './stamps';

export interface RankDef {
  min: number;
  title: string;
  note: string;
}

export const RANKS: RankDef[] = [
  { min: 0, title: '见习邮差', note: '刚领到邮包和第一张邮递单。' },
  { min: 8, title: '青禾邮差', note: '脚步已经认识山谷里的每一条田埂。' },
  { min: 16, title: '风语邮差', note: '开始听得懂风从哪一边吹来。' },
  { min: 26, title: '云端邮差', note: '把信送到云影掠过的地方。' },
  { min: 38, title: '风禾邮差', note: '青岚谷的每一盏灯都认得你。' },
  { min: 52, title: '传说信使', note: '风会把你的名字捎到很远的地方。' },
];

export interface UnlockDef {
  id: string;
  at: number;
  kind: 'charm' | 'ribbon' | 'flags';
  name: string;
  desc: string;
}

export const UNLOCKS: UnlockDef[] = [
  { id: 'charm-acorn', at: 8, kind: 'charm', name: '邮包挂饰 · 橡果', desc: '一颗戴着帽子的小橡果，挂在邮包侧面。' },
  { id: 'ribbon-red', at: 14, kind: 'ribbon', name: '卷耳号尾带 · 朱红', desc: '卷耳号的尾带换成朱红色，飞起来更显眼。' },
  { id: 'charm-crane', at: 22, kind: 'charm', name: '邮包挂饰 · 纸鹤', desc: '一只折得歪歪的纸鹤，风一吹就点头。' },
  { id: 'ribbon-indigo', at: 32, kind: 'ribbon', name: '卷耳号尾带 · 青岚', desc: '把山岚的颜色系在翼尖。' },
  { id: 'charm-star', at: 44, kind: 'charm', name: '邮包挂饰 · 小星', desc: '一颗不会灭的小星星，夜里也会亮。' },
  { id: 'flags', at: 56, kind: 'flags', name: '邮局彩旗', desc: '风禾邮局门前挂起一串彩色小旗。' },
];

export interface Progression {
  total: number;
  rank: RankDef;
  rankIndex: number;
  nextRank: RankDef | null;
  toNextRank: number;
  rankProgress: number;
  unlocked: UnlockDef[];
  nextUnlock: UnlockDef | null;
  toNextUnlock: number;
  unlockProgress: number;
}

export function progressionFor(stamps: Record<string, number>): Progression {
  const total = stampTotalFromCounts(stamps);
  let rankIndex = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (total >= RANKS[i]!.min) rankIndex = i;
  }
  const rank = RANKS[rankIndex]!;
  const nextRank = RANKS[rankIndex + 1] ?? null;
  const toNextRank = nextRank ? Math.max(0, nextRank.min - total) : 0;
  const rankSpan = nextRank ? nextRank.min - rank.min : 1;
  const rankProgress = nextRank ? Math.min(1, Math.max(0, (total - rank.min) / rankSpan)) : 1;

  const unlocked = UNLOCKS.filter((u) => total >= u.at);
  const nextUnlock = UNLOCKS.find((u) => total < u.at) ?? null;
  const prevAt = unlocked.length > 0 ? unlocked[unlocked.length - 1]!.at : 0;
  const toNextUnlock = nextUnlock ? Math.max(0, nextUnlock.at - total) : 0;
  const unlockProgress = nextUnlock ? Math.min(1, Math.max(0, (total - prevAt) / (nextUnlock.at - prevAt))) : 1;

  return { total, rank, rankIndex, nextRank, toNextRank, rankProgress, unlocked, nextUnlock, toNextUnlock, unlockProgress };
}

export function hasUnlock(stamps: Record<string, number>, id: string): boolean {
  const total = stampTotalFromCounts(stamps);
  const def = UNLOCKS.find((u) => u.id === id);
  return !!def && total >= def.at;
}

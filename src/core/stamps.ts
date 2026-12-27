export type StampTone = 'red' | 'jade' | 'indigo' | 'ochre' | 'gold';
export type StampShape = 'round' | 'oval' | 'rect' | 'hex';
export type StampKind = 'deliver' | 'pickup' | 'airdrop' | 'night' | 'climb' | 'fullday';

export interface StampDef {
  id: string;
  kind: StampKind;
  title: string;
  short: string;
  place: string;
  /** 印章中央的大字 */
  char: string;
  tone: StampTone;
  shape: StampShape;
  desc: string;
}

export const TONE_HEX: Record<StampTone, string> = {
  red: '#b8452f',
  jade: '#3f7d6a',
  indigo: '#3e567f',
  ochre: '#a6782c',
  gold: '#c18a2e',
};

export const STAMP_DEFS: StampDef[] = [
  {
    id: 'deliver-tin',
    kind: 'deliver',
    title: '投递 · 铁皮铺',
    short: '投递',
    place: '铁皮铺',
    char: '信',
    tone: 'ochre',
    shape: 'rect',
    desc: '一封带着草屑味的信，交到了铁皮手里。',
  },
  {
    id: 'deliver-station',
    kind: 'deliver',
    title: '投递 · 湖畔站',
    short: '投递',
    place: '湖畔站',
    char: '递',
    tone: 'indigo',
    shape: 'oval',
    desc: '站台上的风把信纸吹得哗哗响，老渡压上了茶缸。',
  },
  {
    id: 'deliver-school',
    kind: 'deliver',
    title: '投递 · 汽笛学堂',
    short: '投递',
    place: '汽笛学堂',
    char: '课',
    tone: 'jade',
    shape: 'rect',
    desc: '钟声刚停，新课本和信一起到了教室。',
  },
  {
    id: 'deliver-windmill',
    kind: 'deliver',
    title: '投递 · 风车坡',
    short: '投递',
    place: '风车坡',
    char: '风',
    tone: 'ochre',
    shape: 'hex',
    desc: '风车转了三圈，信才稳稳落到谷叔手上。',
  },
  {
    id: 'deliver-workshop',
    kind: 'deliver',
    title: '投递 · 机修间',
    short: '投递',
    place: '机修间',
    char: '械',
    tone: 'indigo',
    shape: 'round',
    desc: '油渍味的信封上，还留着阿栗的半个指纹。',
  },
  {
    id: 'pickup-tin',
    kind: 'pickup',
    title: '取件 · 铁皮铺',
    short: '取件',
    place: '铁皮铺',
    char: '取',
    tone: 'ochre',
    shape: 'round',
    desc: '从一堆瓶瓶罐罐里，翻出了要带走的那一卷。',
  },
  {
    id: 'pickup-station',
    kind: 'pickup',
    title: '取件 · 湖畔站',
    short: '取件',
    place: '湖畔站',
    char: '桨',
    tone: 'indigo',
    shape: 'oval',
    desc: '货棚里带着湖水潮气的包裹，被轻轻提了起来。',
  },
  {
    id: 'pickup-school',
    kind: 'pickup',
    title: '取件 · 汽笛学堂',
    short: '取件',
    place: '汽笛学堂',
    char: '笛',
    tone: 'jade',
    shape: 'rect',
    desc: '下课的孩子们围过来，把包裹看了又看。',
  },
  {
    id: 'pickup-windmill',
    kind: 'pickup',
    title: '取件 · 风车坡',
    short: '取件',
    place: '风车坡',
    char: '花',
    tone: 'ochre',
    shape: 'hex',
    desc: '花田边接过的东西，沾了一点晒暖的香气。',
  },
  {
    id: 'pickup-workshop',
    kind: 'pickup',
    title: '取件 · 机修间',
    short: '取件',
    place: '机修间',
    char: '螺',
    tone: 'indigo',
    shape: 'round',
    desc: '一颗多出来的螺丝被顺手塞进了邮包侧袋。',
  },
  {
    id: 'airdrop-field',
    kind: 'airdrop',
    title: '空投 · 大草场',
    short: '空投',
    place: '大草场',
    char: '翼',
    tone: 'jade',
    shape: 'oval',
    desc: '箱子稳稳落进粉笔圈，草场上的风都鼓起了掌。',
  },
  {
    id: 'airdrop-terrace',
    kind: 'airdrop',
    title: '空投 · 风车花田',
    short: '空投',
    place: '风车花田',
    char: '降',
    tone: 'ochre',
    shape: 'hex',
    desc: '花田上空的一次精准降落，惊起了三只蝴蝶。',
  },
  {
    id: 'airdrop-lawn',
    kind: 'airdrop',
    title: '空投 · 湖畔草坪',
    short: '空投',
    place: '湖畔草坪',
    char: '伞',
    tone: 'indigo',
    shape: 'round',
    desc: '伞布飘飘悠悠，落在离湖最近的草地上。',
  },
  {
    id: 'night-station',
    kind: 'night',
    title: '入夜 · 湖畔站',
    short: '入夜',
    place: '湖畔站',
    char: '灯',
    tone: 'indigo',
    shape: 'rect',
    desc: '站牌上的灯亮起来，整片湖面都有了暖色。',
  },
  {
    id: 'night-post',
    kind: 'night',
    title: '入夜 · 风禾邮局',
    short: '入夜',
    place: '风禾邮局',
    char: '夜',
    tone: 'red',
    shape: 'round',
    desc: '门廊的灯照着台阶，像给晚归的人留了一句晚安。',
  },
  {
    id: 'night-school',
    kind: 'night',
    title: '入夜 · 汽笛学堂',
    short: '入夜',
    place: '汽笛学堂',
    char: '星',
    tone: 'jade',
    shape: 'oval',
    desc: '旗杆上的灯和星星分不太清，孩子们在窗后偷笑。',
  },
  {
    id: 'night-windmill',
    kind: 'night',
    title: '入夜 · 风车坡',
    short: '入夜',
    place: '风车坡',
    char: '月',
    tone: 'ochre',
    shape: 'hex',
    desc: '灯柱亮起，风车的影子在花田上慢慢转。',
  },
  {
    id: 'climb-ridge',
    kind: 'climb',
    title: '登高 · 松风岭',
    short: '登高',
    place: '松风岭',
    char: '望',
    tone: 'jade',
    shape: 'hex',
    desc: '站在全谷最高的地方，把信放进瞭望台的信箱。',
  },
  {
    id: 'climb-windmill',
    kind: 'climb',
    title: '登高 · 风车坡',
    short: '登高',
    place: '风车坡',
    char: '云',
    tone: 'ochre',
    shape: 'oval',
    desc: '观景台上的风很大，把邮包带子吹得笔直。',
  },
  {
    id: 'fullday-1',
    kind: 'fullday',
    title: '满日 · 晨露',
    short: '满日',
    place: '三单皆达',
    char: '满',
    tone: 'gold',
    shape: 'round',
    desc: '一天三单，一封不落。露水还没干，邮戳已经齐了。',
  },
  {
    id: 'fullday-2',
    kind: 'fullday',
    title: '满日 · 长风',
    short: '满日',
    place: '三单皆达',
    char: '盈',
    tone: 'gold',
    shape: 'oval',
    desc: '风从谷口一路陪你跑完了今天的路。',
  },
  {
    id: 'fullday-3',
    kind: 'fullday',
    title: '满日 · 金穗',
    short: '满日',
    place: '三单皆达',
    char: '丰',
    tone: 'gold',
    shape: 'rect',
    desc: '三封都送到了，邮包像麦穗一样沉甸甸的。',
  },
  {
    id: 'fullday-4',
    kind: 'fullday',
    title: '满日 · 归鸟',
    short: '满日',
    place: '三单皆达',
    char: '圆',
    tone: 'gold',
    shape: 'hex',
    desc: '归鸟回巢的时候，今天的邮递单画上了一个圆。',
  },
];

export const STAMP_BY_ID: Record<string, StampDef> = Object.fromEntries(STAMP_DEFS.map((s) => [s.id, s]));

export function getStampDef(id: string): StampDef {
  return (
    STAMP_BY_ID[id] ?? {
      id,
      kind: 'deliver',
      title: id,
      short: '邮戳',
      place: '青岚谷',
      char: '邮',
      tone: 'red',
      shape: 'round',
      desc: '一枚旅途中留下的邮戳。',
    }
  );
}

export function getFullDayStampId(day: number): string {
  return `fullday-${((Math.max(1, day) - 1) % 4) + 1}`;
}

export function stampTotalFromCounts(stamps: Record<string, number>): number {
  return Object.values(stamps).reduce((sum, n) => sum + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0), 0);
}

export function uniqueStamps(stamps: Record<string, number>): number {
  return Object.values(stamps).filter((n) => n > 0).length;
}

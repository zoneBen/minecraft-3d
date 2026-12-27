import { makeRng, Rng } from '../rng';
import type { DailySheet, Quest, QuestStep, QuestTag } from './questTypes';

interface Dest {
  key: string;
  district: string;
  anchorId: string;
  place: string;
  npc: string;
  line: string;
}

const DESTS: Dest[] = [
  {
    key: 'tin',
    district: 'tinshop',
    anchorId: 'npc_tiepi',
    place: '铁皮铺',
    npc: '铁皮',
    line: '铁皮：「嘿，来得正好，我正想找人说说话呢。」',
  },
  {
    key: 'station',
    district: 'station',
    anchorId: 'npc_laodu',
    place: '湖畔站',
    npc: '老渡',
    line: '老渡：「船还没来，信倒先到了。谢啦，小邮差。」',
  },
  {
    key: 'school',
    district: 'school',
    anchorId: 'npc_xia',
    place: '汽笛学堂',
    npc: '夏老师',
    line: '夏老师：「孩子们会高兴坏的，谢谢你跑这一趟。」',
  },
  {
    key: 'windmill',
    district: 'windmill',
    anchorId: 'npc_gushu',
    place: '风车坡',
    npc: '谷叔',
    line: '谷叔：「风把好消息先吹来了，信也跟着到了。」',
  },
  {
    key: 'workshop',
    district: 'workshop',
    anchorId: 'npc_ali',
    place: '机修间',
    npc: '阿栗',
    line: '阿栗：「来得正好！我手上这笔账终于能对上了。」',
  },
];

interface Origin {
  anchorId: string;
  district: string;
  place: string;
}

const ORIGINS: Origin[] = [
  { anchorId: 'post_counter', district: 'post', place: '邮局柜台' },
  { anchorId: 'tin_counter', district: 'tinshop', place: '铁皮铺柜台' },
  { anchorId: 'workshop_counter', district: 'workshop', place: '机修间工作台' },
  { anchorId: 'station_shelf', district: 'station', place: '湖畔站货棚' },
];

const RINGS = [
  { key: 'field', anchorId: 'ring_field', place: '大草场' },
  { key: 'terrace', anchorId: 'ring_terrace', place: '风车花田' },
  { key: 'lawn', anchorId: 'ring_lawn', place: '湖畔草坪' },
];

const HOOKS = [
  { key: 'station', anchorId: 'hook_station', where: '湖畔站的站牌上', short: '湖畔站', lamp: '站灯' },
  { key: 'post', anchorId: 'hook_post', where: '邮局门廊的灯钩上', short: '风禾邮局', lamp: '门廊灯' },
  { key: 'school', anchorId: 'hook_school', where: '汽笛学堂的旗杆上', short: '汽笛学堂', lamp: '旗杆灯' },
  { key: 'windmill', anchorId: 'hook_windmill', where: '风车坡栈道的灯柱上', short: '风车坡', lamp: '栈道灯' },
];

const LOOKOUTS = [
  { key: 'ridge', anchorId: 'ridge_lookout', place: '松风岭瞭望台', short: '松风岭' },
  { key: 'windmill', anchorId: 'windmill_lookout', place: '风车坡观景台', short: '风车坡' },
];

const MAIL_ITEMS = ['一叠信', '一包明信片', '一捆杂志', '一袋通知书'];
const PICKUP_ITEMS = ['一卷新胶带', '一罐蜂蜜', '一盒彩色粉笔', '一只铜铃铛', '一包花种', '一小罐蓝墨水', '一叠手绘明信片'];
const CRATE_ITEMS = ['新课本箱', '新绘本箱', '自然课标本箱'];
const CLIMB_ITEMS = ['一捆明信片', '一本观测记录', '一包新茶叶', '一盒粉笔'];

export const ALL_TAGS: QuestTag[] = ['投递', '取件', '空投', '入夜', '登高'];

export interface QuestBuildContext {
  rng: Rng;
  day: number;
  order: number;
  used: Set<string>;
}

function step(id: string, kind: QuestStep['kind'], label: string, anchorId: string | null, itemName: string | null): QuestStep {
  return { id, kind, label, anchorId, itemName, done: false };
}

function baseQuest(
  day: number,
  order: number,
  tag: QuestTag,
  fields: Omit<Quest, 'id' | 'day' | 'order' | 'tag' | 'current' | 'status' | 'steps' | 'fragile' | 'hint'> & {
    fragile?: boolean;
    hint?: string | null;
  },
  steps: QuestStep[],
): Quest {
  return {
    id: `q${day}-${order + 1}`,
    day,
    order,
    tag,
    title: fields.title,
    summary: fields.summary,
    locationName: fields.locationName,
    targetName: fields.targetName,
    stampId: fields.stampId,
    fragile: fields.fragile ?? false,
    steps,
    current: 0,
    status: 'active',
    completionLine: fields.completionLine,
    hint: fields.hint ?? null,
  };
}

function pickUnused<T extends { key: string }>(rng: Rng, items: T[], used: Set<string>): T {
  const fresh = items.filter((item) => !used.has(item.key));
  return rng.pick(fresh.length > 0 ? fresh : items);
}

function pickOrigin(rng: Rng, district: string, preferPost: boolean): Origin {
  const options = ORIGINS.filter((o) => o.district !== district);
  const post = options.find((o) => o.anchorId === 'post_counter');
  if (preferPost && post && rng.chance(0.58)) return post;
  return rng.pick(options);
}

function makeDeliver(ctx: QuestBuildContext): Quest {
  const dest = pickUnused(ctx.rng, DESTS, ctx.used);
  ctx.used.add(dest.key);
  const origin = pickOrigin(ctx.rng, dest.district, true);
  const mail = ctx.rng.pick(MAIL_ITEMS);
  const steps = [
    step('pickup', 'pickup', `到${origin.place}取${mail}。`, origin.anchorId, mail),
    step('deliver', 'deliver', `把${mail}送到${dest.place}，交给${dest.npc}。`, dest.anchorId, mail),
  ];
  return baseQuest(
    ctx.day,
    ctx.order,
    '投递',
    {
      title: `投递 · ${dest.place}`,
      summary: `把${origin.place}的${mail}送到${dest.place}，交给${dest.npc}。`,
      locationName: dest.place,
      targetName: dest.anchorId,
      stampId: `deliver-${dest.key}`,
      completionLine: dest.line,
    },
    steps,
  );
}

function makePickup(ctx: QuestBuildContext): Quest {
  const dest = pickUnused(ctx.rng, DESTS, ctx.used);
  ctx.used.add(dest.key);
  const origin = pickOrigin(ctx.rng, dest.district, false);
  const item = ctx.rng.pick(PICKUP_ITEMS);
  const fragile = ctx.rng.chance(0.5);
  const steps = [
    step('pickup', 'pickup', `到${origin.place}取${item}。`, origin.anchorId, item),
    step('deliver', 'deliver', `把${item}交给${dest.place}的${dest.npc}${fragile ? '，轻拿轻放。' : '。'}`, dest.anchorId, item),
  ];
  return baseQuest(
    ctx.day,
    ctx.order,
    '取件',
    {
      title: `取件 · ${dest.place}`,
      summary: `到${origin.place}取${item}，送去${dest.place}给${dest.npc}。${fragile ? '路上别摔着。' : '路上慢点。'}`,
      locationName: dest.place,
      targetName: dest.anchorId,
      stampId: `pickup-${dest.key}`,
      fragile,
      hint: fragile ? '带着易碎品时，重摔或落水会把东西摔散——捡回来就好。' : null,
      completionLine: fragile
        ? `${dest.npc}：「包装完好！你的脚步真稳。」`
        : `${dest.npc}：「收到啦，谢谢你跑这一趟。」`,
    },
    steps,
  );
}

function makeAirdrop(ctx: QuestBuildContext, ringOverride?: (typeof RINGS)[number], itemOverride?: string): Quest {
  const ring = ringOverride ?? pickUnused(ctx.rng, RINGS, ctx.used);
  ctx.used.add(ring.key);
  const item = itemOverride ?? ctx.rng.pick(CRATE_ITEMS);
  const steps = [
    step('pickup', 'pickup', `到机修间领取${item}。`, 'workshop_counter', item),
    step(
      'airdrop',
      'airdrop',
      `从任意起飞台乘卷耳号起飞，飞到${ring.place}上方，把${item}投进地上的粉笔圈。`,
      ring.anchorId,
      item,
    ),
  ];
  return baseQuest(
    ctx.day,
    ctx.order,
    '空投',
    {
      title: `空投 · ${ring.place}`,
      summary: `到机修间领${item}，乘卷耳号从弹射台起飞，把箱子投进${ring.place}的粉笔圈。`,
      locationName: ring.place,
      targetName: ring.anchorId,
      stampId: `airdrop-${ring.key}`,
      hint: '小贴士：起飞后跟着飘升的花瓣盘旋，可以借上升气流越飞越高；箱子偏了就去捡回来，拎进圈里也算数。',
      completionLine: `箱子稳稳落进粉笔圈，${ring.place}的风里都是欢呼。`,
    },
    steps,
  );
}

function makeNight(ctx: QuestBuildContext, hookOverride?: (typeof HOOKS)[number]): Quest {
  const hook = hookOverride ?? pickUnused(ctx.rng, HOOKS, ctx.used);
  ctx.used.add(hook.key);
  const lamp = hook.lamp;
  const steps = [
    step('pickup', 'pickup', `到邮局门廊的灯架取一盏${lamp}。`, 'post_lamp_rack', lamp),
    step('night_hang', 'night_hang', `天黑以后（19:30 后），把${lamp}挂到${hook.where}。`, hook.anchorId, lamp),
  ];
  return baseQuest(
    ctx.day,
    ctx.order,
    '入夜',
    {
      title: `入夜 · ${hook.short}`,
      summary: `天黑以后，把一盏${lamp}挂到${hook.where}。白天挂上去看不出亮不亮。`,
      locationName: hook.short,
      targetName: hook.anchorId,
      stampId: `night-${hook.key}`,
      hint: '在邮局门廊的长椅按 E，可以「歇到入夜」再出门。',
      completionLine: `灯亮了。暖黄的光落在${hook.short}，夜风也慢了下来。`,
    },
    steps,
  );
}

function makeClimb(ctx: QuestBuildContext): Quest {
  const look = pickUnused(ctx.rng, LOOKOUTS, ctx.used);
  ctx.used.add(look.key);
  const origin = pickOrigin(ctx.rng, look.key === 'windmill' ? 'windmill' : 'ridge', false);
  const item = ctx.rng.pick(CLIMB_ITEMS);
  const steps = [
    step('pickup', 'pickup', `到${origin.place}取${item}。`, origin.anchorId, item),
    step('deliver', 'deliver', `把${item}送到${look.place}，放进信箱。`, look.anchorId, item),
  ];
  return baseQuest(
    ctx.day,
    ctx.order,
    '登高',
    {
      title: `登高 · ${look.short}`,
      summary: `到${origin.place}取${item}，送到${look.place}。听说借风上去最省力。`,
      locationName: look.short,
      targetName: look.anchorId,
      stampId: `climb-${look.key}`,
      hint: '从风车坡或松风岭的起飞台借风滑翔，会省下不少脚力。',
      completionLine: '东西放进了信箱，山风替收件人说了声谢谢。',
    },
    steps,
  );
}

const FIXED_RINGFIELD = RINGS.find((r) => r.key === 'field')!;
const FIXED_RINGLAWN = RINGS.find((r) => r.key === 'lawn')!;
const FIXED_HOOK_STATION = HOOKS.find((h) => h.key === 'station')!;
const FIXED_DEST_TIN = DESTS.find((d) => d.key === 'tin')!;
const FIXED_DEST_STATION = DESTS.find((d) => d.key === 'station')!;
const FIXED_DEST_WORKSHOP = DESTS.find((d) => d.key === 'workshop')!;

function makeTutorialDay1(): DailySheet {
  const q0 = baseQuest(
    1,
    0,
    '投递',
    {
      title: '投递 · 铁皮铺',
      summary: '把邮局柜台上的信送到铁皮铺，交给铁皮。',
      locationName: FIXED_DEST_TIN.place,
      targetName: FIXED_DEST_TIN.anchorId,
      stampId: 'deliver-tin',
      completionLine: '铁皮：「来得正好！我正念叨这封信呢。」',
      hint: '跟着罗盘上的红色小点走。靠近柜台时，按 E 取信。',
    },
    [
      step('pickup', 'pickup', '到邮局柜台取一叠信。', 'post_counter', '一叠信'),
      step('deliver', 'deliver', '把信送到铁皮铺，交给铁皮。', 'npc_tiepi', '一叠信'),
    ],
  );
  const q1 = baseQuest(
    1,
    1,
    '取件',
    {
      title: '取件 · 机修间',
      summary: '到铁皮铺取一卷新胶带，送去机修间给阿栗。路上别摔着。',
      locationName: FIXED_DEST_WORKSHOP.place,
      targetName: FIXED_DEST_WORKSHOP.anchorId,
      stampId: 'pickup-workshop',
      fragile: true,
      hint: '带着胶带时别从高处直接跳下。若摔散了，走近发光的小卷胶带按 E 捡起来。',
      completionLine: '阿栗：「胶带正好！卷耳号修好啦，门口坡道上去就是弹射台，随时能起飞。」',
    },
    [
      step('pickup', 'pickup', '到铁皮铺取一卷新胶带。', 'tin_counter', '一卷新胶带'),
      step('deliver', 'deliver', '把新胶带交给机修间的阿栗，轻拿轻放。', 'npc_ali', '一卷新胶带'),
    ],
  );
  const q2 = makeAirdrop(
    { rng: makeRng(1, 'tutorial'), day: 1, order: 2, used: new Set() },
    FIXED_RINGFIELD,
    '新课本箱',
  );
  q2.hint =
    '走上机修间坡道到弹射台，按 E 起飞。空中用 A/D 转向，跟着飘升的花瓣穿过谷心气流；飞到草场粉笔圈上空，按 E 投下课本箱。';
  q2.summary = '去机修间找阿栗借卷耳号，从弹射台起飞，把新课本箱投进汽笛学堂大草场的粉笔圈。';
  return { day: 1, quests: [q0, q1, q2] };
}

function makeIntroDay2(): DailySheet {
  const q0 = baseQuest(
    2,
    0,
    '投递',
    {
      title: '投递 · 湖畔站',
      summary: '把邮局柜台上的一包挂号信送到湖畔站，交给老渡。',
      locationName: FIXED_DEST_STATION.place,
      targetName: FIXED_DEST_STATION.anchorId,
      stampId: 'deliver-station',
      completionLine: FIXED_DEST_STATION.line,
    },
    [
      step('pickup', 'pickup', '到邮局柜台取一包挂号信。', 'post_counter', '一包挂号信'),
      step('deliver', 'deliver', '把挂号信送到湖畔站，交给老渡。', 'npc_laodu', '一包挂号信'),
    ],
  );
  const q1 = makeNight({ rng: makeRng(2, 'intro'), day: 2, order: 1, used: new Set() }, FIXED_HOOK_STATION);
  const q2 = makeAirdrop(
    { rng: makeRng(2, 'intro'), day: 2, order: 2, used: new Set() },
    FIXED_RINGLAWN,
    '新绘本箱',
  );
  return { day: 2, quests: [q0, q1, q2] };
}

/**
 * 5 天一轮的模板日历：每个 5 天周期把 5 种模板洗牌成袋，
 * 周期内第 k 天取 B[k]、B[k+1]、B[k+3]（模 5），保证任意连续 5 天五种模板都出现。
 */
export function tagsForDay(day: number, seed: number): QuestTag[] {
  if (day <= 2) return day === 1 ? ['投递', '取件', '空投'] : ['投递', '入夜', '空投'];
  const idx = day - 3;
  const cycle = Math.floor(idx / 5);
  const k = idx % 5;
  const rng = makeRng(seed, 'template-cycle', cycle);
  const bag = rng.shuffle(ALL_TAGS);
  const picked = [bag[k]!, bag[(k + 1) % 5]!, bag[(k + 3) % 5]!];
  const orderRng = makeRng(seed, 'template-order', day);
  return orderRng.shuffle(picked);
}

export function generateSheet(day: number, seed: number): DailySheet {
  if (day <= 1) return makeTutorialDay1();
  if (day === 2) return makeIntroDay2();

  const tags = tagsForDay(day, seed);
  const used = new Set<string>();
  const rng = makeRng(seed, 'quests', day);
  const quests: Quest[] = tags.map((tag, order) => {
    const ctx: QuestBuildContext = { rng: rng.fork('q', order), day, order, used };
    switch (tag) {
      case '投递':
        return makeDeliver(ctx);
      case '取件':
        return makePickup(ctx);
      case '空投':
        return makeAirdrop(ctx);
      case '入夜':
        return makeNight(ctx);
      case '登高':
        return makeClimb(ctx);
    }
  });
  return { day, quests };
}

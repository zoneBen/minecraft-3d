/**
 * 青岚谷世界蓝图 —— 渲染、碰撞、任务、地图与测试共用的唯一事实来源。
 * 坐标：x 向东，z 向南，y 向上，单位米。水面 y = 0。
 */

export const WORLD = {
  extent: 640,
  playableRadius: 560,
  waterY: 0,
  groundSize: 1280,
  sampleGrid: 256, // 257×257 samples
} as const;

export const LAKE = { cx: 0, cz: 360, rx: 310, rz: 130 } as const;

export type DistrictId = 'post' | 'workshop' | 'tinshop' | 'station' | 'school' | 'windmill' | 'ridge' | 'park' | 'cave';

export interface FlattenZone {
  id: string;
  name: string;
  x: number;
  z: number;
  y: number;
  padRadius: number;
  blendRadius: number;
}

export interface District extends FlattenZone {
  id: DistrictId;
  tagline: string;
}

export const DISTRICTS: District[] = [
  {
    id: 'post',
    name: '风禾邮局',
    tagline: '山腰上的奶油色邮局，门前能望见镜湖与栈桥',
    x: -112,
    z: 56,
    y: 44,
    padRadius: 28,
    blendRadius: 55,
  },
  {
    id: 'workshop',
    name: '机修间',
    tagline: '木头与铁皮搭起来的机修间，卷耳号从这里弹射起飞',
    x: -252,
    z: -112,
    y: 52,
    padRadius: 36,
    blendRadius: 46,
  },
  {
    id: 'tinshop',
    name: '铁皮铺',
    tagline: '拼拼补补的铁皮小屋，铁皮叔什么都能修',
    x: -286,
    z: 221,
    y: 16,
    padRadius: 18,
    blendRadius: 34,
  },
  {
    id: 'station',
    name: '湖畔站',
    tagline: '镜湖北岸的小站台，铁路栈桥从水面上穿过',
    x: -20,
    z: 245,
    y: 5,
    padRadius: 20,
    blendRadius: 28,
  },
  {
    id: 'school',
    name: '汽笛学堂',
    tagline: '一间红顶教室、一口手敲钟，还有能空投的大草场',
    x: 134,
    z: -142,
    y: 34,
    padRadius: 24,
    blendRadius: 44,
  },
  {
    id: 'windmill',
    name: '风车坡',
    tagline: '花田梯田上的大风车，终年有上升气流',
    x: 340,
    z: 70,
    y: 90,
    padRadius: 30,
    blendRadius: 48,
  },
  {
    id: 'ridge',
    name: '松风岭',
    tagline: '全谷最高的松林山脊，能俯瞰邮局、湖与风车',
    x: -32,
    z: -310,
    y: 116,
    padRadius: 22,
    blendRadius: 48,
  },
  {
    id: 'park',
    name: '云轮乐园',
    tagline: '摩天轮、彩虹滑梯和旋转木马，风一吹就想上去转一圈',
    x: 405,
    z: 210,
    y: 32,
    padRadius: 44,
    blendRadius: 46,
  },
  {
    id: 'cave',
    name: '萤晶溶洞',
    tagline: '镜湖东岸的溶洞，坐小船穿过洞口就能看见发光的晶石',
    x: 358,
    z: 344,
    y: -5,
    padRadius: 14,
    blendRadius: 24,
  },
];

export const DISTRICT_BY_ID: Record<DistrictId, District> = Object.fromEntries(
  DISTRICTS.map((d) => [d.id, d]),
) as Record<DistrictId, District>;

/** 所有需垫平的地块：先片区，后草场/花田/湖畔草坪（后应用者覆盖重叠处）。 */
export const FLATTEN_ZONES: FlattenZone[] = [
  ...DISTRICTS,
  { id: 'field', name: '大草场', x: 205, z: -155, y: 34, padRadius: 50, blendRadius: 28 },
  { id: 'terrace', name: '风车花田', x: 298, z: 100, y: 72, padRadius: 22, blendRadius: 16 },
  { id: 'lawn', name: '湖畔草坪', x: 86, z: 216, y: 12, padRadius: 20, blendRadius: 16 },
  { id: 'cave_dock', name: '溶洞码头', x: 250, z: 324, y: 2.2, padRadius: 9, blendRadius: 18 },
];

/** 云轮乐园（游乐园）布局；坐标与高度为世界坐标，供渲染、交互与测试共用。 */
export const PARK = {
  x: 405,
  z: 210,
  y: 32,
  wheel: {
    x: 393,
    z: 194,
    hubHeight: 15,
    radius: 11.5,
    cabins: 8,
    board: { x: 393, z: 198.5, radius: 4.8 },
    alight: { x: 393, z: 201.5, yaw: Math.PI },
  },
  carousel: {
    x: 416,
    z: 210,
    radius: 6,
    board: { x: 416, z: 218.6, radius: 4.4 },
    alight: { x: 416, z: 220.5, yaw: 0 },
  },
  slide: {
    x: 386,
    z: 220,
    top: 40.15,
    alight: { x: 403.5, z: 245.5, yaw: 0.2 },
  },
  swing: {
    x: 428,
    z: 190,
    board: { x: 428, z: 198.2, radius: 4.4 },
    alight: { x: 428, z: 199.8, yaw: Math.PI },
  },
  gate: { x: 373, z: 233 },
  booth: { x: 395, z: 243 },
} as const;

/** 萤晶溶洞：湖东岸的进洞水道、洞厅与游船码头。 */
export const CAVE = {
  mouth: { x: 252, z: 344 },
  center: { x: 358, z: 344 },
  basinRx: 14,
  basinRz: 14,
  channel: [
    [220, 341],
    [250, 343],
    [282, 344],
    [312, 345],
    [338, 345],
  ] as Array<[number, number]>,
  channelHalfWidth: 6,
  channelBlend: 5,
  channelDepth: -5,
  dock: { x: 250, z: 324, y: 2.2, padRadius: 9, blendRadius: 18 },
  pier: { x: 242, z: 334.5, hx: 8, hz: 5.0, top: 2.3 },
  boatDock: { x: 238, z: 341.5 },
  /** 游船航线：码头 → 进洞水道 → 洞厅环游 → 原路回码头。 */
  boatPath: [
    [238, 341.5],
    [250, 343.2],
    [275, 344.5],
    [300, 345],
    [322, 345],
    [338, 343],
    [350, 338],
    [362, 338],
    [370, 344],
    [365, 352],
    [352, 354],
    [336, 351],
    [315, 348],
    [290, 346],
    [265, 344.5],
    [247, 343],
    [238, 341.5],
  ] as Array<[number, number]>,
  boatAlight: { x: 242, z: 335, yaw: 0.4 },
} as const;

export type AnchorKind = 'counter' | 'npc' | 'launch' | 'ring' | 'hook' | 'rest' | 'lamp_rack' | 'lookout' | 'ride' | 'slide' | 'boat';

export interface Anchor {
  id: string;
  kind: AnchorKind;
  name: string;
  district: DistrictId;
  x: number;
  z: number;
  /** 圆环半径（ring）或交互半径（其它） */
  radius?: number;
  npcId?: string;
  /** 滑翔起飞方向（单位向量或任意向量，运行时归一化） */
  dir?: [number, number];
}

export const ANCHORS: Anchor[] = [
  // 风禾邮局
  { id: 'post_counter', kind: 'counter', name: '邮局柜台', district: 'post', x: -108.5, z: 61.5 },
  { id: 'post_lamp_rack', kind: 'lamp_rack', name: '门廊灯架', district: 'post', x: -101.2, z: 63.2 },
  { id: 'post_rest', kind: 'rest', name: '邮局长椅', district: 'post', x: -117.2, z: 61.8 },
  { id: 'hook_post', kind: 'hook', name: '邮局门廊', district: 'post', x: -116.2, z: 59.8 },
  // 机修间
  { id: 'npc_ali', kind: 'npc', name: '阿栗', district: 'workshop', x: -243, z: -106, npcId: 'ali' },
  { id: 'workshop_counter', kind: 'counter', name: '机修间工作台', district: 'workshop', x: -257, z: -107 },
  {
    id: 'launch_workshop',
    kind: 'launch',
    name: '机修间弹射台',
    district: 'workshop',
    x: -270,
    z: -108,
    dir: [0.995, -0.1],
  },
  // 铁皮铺
  { id: 'npc_tiepi', kind: 'npc', name: '铁皮', district: 'tinshop', x: -292, z: 226.5, npcId: 'tiepi' },
  { id: 'tin_counter', kind: 'counter', name: '铁皮铺柜台', district: 'tinshop', x: -284.5, z: 227.2 },
  // 湖畔站（站在木站台上）
  { id: 'npc_laodu', kind: 'npc', name: '老渡', district: 'station', x: -27, z: 245.8, npcId: 'laodu' },
  { id: 'station_shelf', kind: 'counter', name: '湖畔站货棚', district: 'station', x: -32.5, z: 244.9 },
  { id: 'hook_station', kind: 'hook', name: '湖畔站站牌', district: 'station', x: -11.5, z: 246.1 },
  // 汽笛学堂
  { id: 'npc_xia', kind: 'npc', name: '夏老师', district: 'school', x: 139.5, z: -135, npcId: 'xia' },
  { id: 'hook_school', kind: 'hook', name: '汽笛学堂旗杆', district: 'school', x: 172, z: -149 },
  { id: 'ring_field', kind: 'ring', name: '大草场', district: 'school', x: 205, z: -155, radius: 6.5 },
  // 风车坡
  { id: 'npc_gushu', kind: 'npc', name: '谷叔', district: 'windmill', x: 333, z: 83, npcId: 'gushu' },
  {
    id: 'launch_windmill',
    kind: 'launch',
    name: '风车坡起飞台',
    district: 'windmill',
    x: 324,
    z: 82,
    dir: [-0.46, -0.89],
  },
  { id: 'hook_windmill', kind: 'hook', name: '风车坡栈道灯柱', district: 'windmill', x: 318, z: 88 },
  { id: 'windmill_lookout', kind: 'lookout', name: '风车坡观景台', district: 'windmill', x: 350, z: 88 },
  { id: 'ring_terrace', kind: 'ring', name: '风车花田', district: 'windmill', x: 298, z: 100, radius: 6.5 },
  // 松风岭
  { id: 'ridge_lookout', kind: 'lookout', name: '松风岭瞭望台', district: 'ridge', x: -36, z: -314 },
  { id: 'launch_ridge', kind: 'launch', name: '松风岭起飞台', district: 'ridge', x: -20, z: -300, dir: [0.84, 0.54] },
  // 湖畔草坪（空投落点）
  { id: 'ring_lawn', kind: 'ring', name: '湖畔草坪', district: 'station', x: 86, z: 216, radius: 6.5 },
  // 云轮乐园
  { id: 'npc_axuan', kind: 'npc', name: '阿旋', district: 'park', x: 397.2, z: 244.2, npcId: 'axuan' },
  { id: 'park_wheel', kind: 'ride', name: '云轮摩天轮', district: 'park', x: 393, z: 198.5, radius: 4.8 },
  { id: 'park_carousel', kind: 'ride', name: '旋转木马', district: 'park', x: 416, z: 218.6, radius: 4.4 },
  { id: 'park_swing', kind: 'ride', name: '云朵飞椅', district: 'park', x: 428, z: 198.2, radius: 4.4 },
  { id: 'park_slide', kind: 'slide', name: '彩虹滑梯', district: 'park', x: 386, z: 220, radius: 3.0 },
  // 萤晶溶洞
  { id: 'cave_dock', kind: 'boat', name: '溶洞游船码头', district: 'cave', x: 242, z: 335, radius: 5.2 },
];

export const ANCHOR_BY_ID: Record<string, Anchor> = Object.fromEntries(ANCHORS.map((a) => [a.id, a]));

export function getAnchor(id: string): Anchor {
  const a = ANCHOR_BY_ID[id];
  if (!a) throw new Error(`Unknown anchor: ${id}`);
  return a;
}

/** 木站台 / 弹射塔顶 / 瞭望台 —— 可站立的平面。 */
export interface FlatSurface {
  id: string;
  x: number;
  z: number;
  hx: number;
  hz: number;
  top: number;
}

export const STATION_DECK: FlatSurface = { id: 'station_deck', x: -20, z: 245.5, hx: 13.5, hz: 2.2, top: 5.35 };
export const WORKSHOP_TOWER: FlatSurface = { id: 'workshop_tower', x: -270, z: -108, hx: 2.8, hz: 2.8, top: 72 };
export const RIDGE_DECK: FlatSurface = { id: 'ridge_deck', x: -34, z: -315, hx: 4.5, hz: 3.5, top: 116.45 };
export const SLIDE_TOWER: FlatSurface = { id: 'slide_tower', x: 386, z: 220, hx: 2.2, hz: 2.2, top: 40.15 };
export const CAVE_DOCK_DECK: FlatSurface = {
  id: 'cave_dock_deck',
  x: CAVE.pier.x,
  z: CAVE.pier.z,
  hx: CAVE.pier.hx,
  hz: CAVE.pier.hz,
  top: CAVE.pier.top,
};
export const FLAT_SURFACES: FlatSurface[] = [STATION_DECK, WORKSHOP_TOWER, RIDGE_DECK, SLIDE_TOWER, CAVE_DOCK_DECK];

export interface RampSurface {
  id: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ya: number;
  yb: number;
  halfWidth: number;
}

/** 机修间通往弹射台的木坡道（同时是视觉网格与可行走面）。 */
export const RAMP_WORKSHOP: RampSurface = {
  id: 'workshop_ramp',
  ax: -229,
  az: -88,
  bx: -267.4,
  bz: -106.4,
  ya: 52.05,
  yb: 72.05,
  halfWidth: 1.45,
};
/** 彩虹滑梯的登塔楼梯（从乐园草坡走上塔顶平台）。 */
export const RAMP_SLIDE: RampSurface = {
  id: 'slide_stairs',
  ax: 374,
  az: 228,
  bx: 384.4,
  bz: 222.1,
  ya: 32.05,
  yb: 40.15,
  halfWidth: 1.2,
};
export const RAMPS: RampSurface[] = [RAMP_WORKSHOP, RAMP_SLIDE];

/** 平地/坡道在 (x,z) 处可供高度为 feetY 的角色站立的最高面（需不高于 feetY + stepUp）。 */
export function getSurfaceHeightAt(x: number, z: number, feetY: number, stepUp = 0.56): number | null {
  let best: number | null = null;
  for (const s of FLAT_SURFACES) {
    if (Math.abs(x - s.x) <= s.hx && Math.abs(z - s.z) <= s.hz) {
      if (s.top <= feetY + stepUp && (best === null || s.top > best)) best = s.top;
    }
  }
  for (const r of RAMPS) {
    const dx = r.bx - r.ax;
    const dz = r.bz - r.az;
    const len2 = dx * dx + dz * dz;
    const t = ((x - r.ax) * dx + (z - r.az) * dz) / len2;
    if (t < -0.02 || t > 1.02) continue;
    const px = r.ax + dx * t;
    const pz = r.az + dz * t;
    if (Math.hypot(x - px, z - pz) > r.halfWidth) continue;
    const tc = Math.max(0, Math.min(1, t));
    const y = r.ya + (r.yb - r.ya) * tc;
    if (y <= feetY + stepUp && (best === null || y > best)) best = y;
  }
  return best;
}

export interface Thermal {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  top: number;
  strength: number;
}

export const THERMALS: Thermal[] = [
  { id: 'valley', name: '谷心气流', x: 15, z: -128, radius: 34, top: 130, strength: 3.4 },
  { id: 'field', name: '草场暖风', x: 190, z: -146, radius: 26, top: 115, strength: 3.2 },
  { id: 'windmill', name: '风车气流', x: 322, z: 84, radius: 28, top: 155, strength: 4.0 },
  { id: 'ridge', name: '松风气流', x: -46, z: -292, radius: 25, top: 170, strength: 3.5 },
  { id: 'lake', name: '湖面风', x: -112, z: 168, radius: 16, top: 90, strength: 4.0 },
];

export interface PathDef {
  id: string;
  width: number;
  points: Array<[number, number]>;
}

export const PATHS: PathDef[] = [
  {
    id: 'post-workshop',
    width: 2.6,
    points: [
      [-112, 72],
      [-128, 44],
      [-150, 15],
      [-178, -18],
      [-203, -50],
      [-222, -80],
      [-243, -104],
    ],
  },
  {
    id: 'post-tinshop',
    width: 2.6,
    points: [
      [-118, 72],
      [-150, 95],
      [-180, 128],
      [-215, 160],
      [-250, 190],
      [-272, 214],
      [-281, 229],
    ],
  },
  {
    id: 'workshop-school',
    width: 2.6,
    points: [
      [-243, -104],
      [-218, -132],
      [-190, -158],
      [-140, -150],
      [-80, -132],
      [-20, -128],
      [40, -136],
      [95, -142],
      [118, -133],
      [139, -133],
      [165, -146],
      [186, -153],
      [205, -155],
    ],
  },
  {
    id: 'field-windmill',
    width: 2.6,
    points: [
      [205, -155],
      [240, -150],
      [266, -122],
      [286, -86],
      [298, -42],
      [300, 0],
      [299, 45],
      [298, 80],
      [298, 100],
      [310, 94],
      [323, 83],
    ],
  },
  {
    id: 'windmill-station',
    width: 2.6,
    points: [
      [298, 100],
      [260, 132],
      [215, 166],
      [160, 196],
      [112, 208],
      [86, 216],
      [58, 226],
      [24, 236],
      [-5, 241],
    ],
  },
  {
    id: 'station-tinshop',
    width: 2.6,
    points: [
      [-33, 240],
      [-52, 234],
      [-84, 227],
      [-128, 224],
      [-178, 228],
      [-222, 229],
      [-258, 231],
      [-278, 230],
    ],
  },
  {
    id: 'ridge-spur',
    width: 2.3,
    points: [
      [-114, 70],
      [-127, 34],
      [-132, -12],
      [-122, -74],
      [-98, -136],
      [-80, -196],
      [-66, -246],
      [-52, -284],
      [-36, -302],
      [-30, -311],
    ],
  },
  {
    id: 'post-vista',
    width: 2.3,
    points: [
      [-112, 67],
      [-109, 75],
      [-103, 85],
      [-93, 97],
      [-79, 105],
      [-60, 108],
      [-42, 115],
      [-26, 132],
      [-10, 155],
      [4, 182],
      [14, 208],
      [10, 232],
      [-5, 241],
    ],
  },
  {
    id: 'ramp-spur',
    width: 2.1,
    points: [
      [-243, -104],
      [-237, -96],
      [-229, -88],
    ],
  },
  {
    id: 'park-link',
    width: 2.8,
    points: [
      [260, 132],
      [292, 146],
      [326, 166],
      [352, 192],
      [366, 216],
      [373, 233],
    ],
  },
  {
    id: 'park-cave',
    width: 2.6,
    points: [
      [373, 233],
      [378, 255],
      [371, 281],
      [350, 302],
      [318, 320],
      [286, 328],
      [264, 330],
      [254, 328],
    ],
  },
];

/** 铁路栈桥中心线（湖面段会由水位自动判定为栈桥）。 */
export const RAIL_POINTS: Array<[number, number]> = [
  [-620, 352],
  [-480, 342],
  [-350, 333],
  [-240, 320],
  [-150, 302],
  [-85, 281],
  [-52, 268],
  [-20, 252],
  [30, 253],
  [92, 271],
  [165, 289],
  [250, 296],
  [350, 286],
  [460, 266],
  [560, 250],
  [640, 240],
];

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  anchorId: string;
  lines: string[];
  look: {
    coat: string;
    pants: string;
    hair: string;
    skin: string;
    accent: string;
    hat?: 'straw' | 'bucket' | 'none';
    apron?: boolean;
    scarf?: boolean;
    tall?: boolean;
  };
}

export const NPCS: NpcDef[] = [
  {
    id: 'ali',
    name: '阿栗',
    role: '机修师',
    anchorId: 'npc_ali',
    lines: [
      '卷耳号今天也很精神。风大的时候，记得顺着气流飞。',
      '弹射台在坡道顶上。踩上木板，一路向上就到了。',
      '要是胶带又松了，就拿回来，我再给你缠两圈。',
    ],
    look: { coat: '#a5613c', pants: '#4c5b63', hair: '#4a3024', skin: '#f0c9a4', accent: '#e2b84b', hat: 'none', apron: true },
  },
  {
    id: 'tiepi',
    name: '铁皮',
    role: '铁皮铺掌柜',
    anchorId: 'npc_tiepi',
    lines: [
      '铁皮铺什么都有——只要你肯在罐子堆里多翻两下。',
      '听见门口的风铃了吗？那是我用十二个瓶盖串的。',
      '东西拿稳喽，可别在田埂上蹦蹦跳跳。',
    ],
    look: { coat: '#5e7b6d', pants: '#504638', hair: '#6b665e', skin: '#e8bd96', accent: '#c96b45', hat: 'bucket', apron: true },
  },
  {
    id: 'laodu',
    name: '老渡',
    role: '湖畔站站长',
    anchorId: 'npc_laodu',
    lines: [
      '最后一班慢车要黄昏才经过。别急，湖面会先把晚霞送来。',
      '站牌上的灯好些日子没亮了，夜里挂一盏上去，整座湖都会暖起来。',
      '起风的时候，栈桥的木头发出的声音像在哼歌。',
    ],
    look: { coat: '#405a78', pants: '#2f3b4c', hair: '#c9c4b8', skin: '#e9c3a0', accent: '#e0b34a', hat: 'none', scarf: false },
  },
  {
    id: 'xia',
    name: '夏老师',
    role: '汽笛学堂老师',
    anchorId: 'npc_xia',
    lines: [
      '大草场上的粉笔圈，是孩子们画给风看的。',
      '新课本到了，下午就带他们去认草叶和云的名字。',
      '从风车坡滑过来最省力，不过走山路也能看到很好的野花。',
    ],
    look: { coat: '#d9c39a', pants: '#6d5a48', hair: '#3f2f2a', skin: '#f1cfb0', accent: '#b8452f', hat: 'none', scarf: true },
  },
  {
    id: 'axuan',
    name: '阿旋',
    role: '云轮乐园售票员',
    anchorId: 'npc_axuan',
    lines: [
      '摩天轮转一圈要二十多秒，升到最高处能看见整面镜湖。',
      '彩虹滑梯从塔顶一路滑到草地上，先沿楼梯走上去，在塔顶按 E 就行。',
      '湖东岸的溶洞码头也归乐园管。码头边按 E 上船，船会自己载你进洞看萤晶。',
    ],
    look: { coat: '#d96b4a', pants: '#3f4a5c', hair: '#3a2a22', skin: '#f2caa6', accent: '#f0c14b', hat: 'bucket' },
  },
  {
    id: 'gushu',
    name: '谷叔',
    role: '风车坡看守',
    anchorId: 'npc_gushu',
    lines: [
      '风车转一圈，坡上的花就点一次头。',
      '花田上空的气流最稳，翅膀展开，顺着飘起来的花瓣盘旋就行。',
      '去松风岭的邮包，我每次都托风捎一段。',
    ],
    look: { coat: '#8a7a52', pants: '#4e4a3b', hair: '#8d8a80', skin: '#e3b689', accent: '#75945a', hat: 'straw' },
  },
];

export const NPC_BY_ID: Record<string, NpcDef> = Object.fromEntries(NPCS.map((n) => [n.id, n]));

export const HERO_TREE_POSITIONS: Array<[number, number, number]> = [
  [-100, 52, 1.25],
  [-128, 68, 1.0],
  [-272, 233, 0.95],
  [40, 232, 1.1],
  [152, -127, 0.9],
  [323, 72, 1.1],
  [-12, -300, 0.9],
  [-280, 198, 0.85],
  [-140, 96, 1.08],
  [-86, 110, 1.0],
  [-18, 188, 1.05],
  [22, 246, 0.92],
  [-48, 124, 0.95],
];

export const SPAWN = { x: -106, z: 82, yaw: 0.35 } as const;

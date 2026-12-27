/** 时间与日期：1 现实秒 = 2 游戏分钟，24 游戏小时 = 12 现实分钟。 */

export const DAY_MINUTES = 1440;
export const GAME_MINUTES_PER_REAL_SECOND = 2;
export const REAL_SECONDS_PER_DAY = DAY_MINUTES / GAME_MINUTES_PER_REAL_SECOND;

export const START_MINUTES = 8 * 60 + 30; // 第 1 天 08:30
export const MORNING_MINUTES = 7 * 60; // 歇到明早 07:00
export const REST_NIGHT_MINUTES = 19 * 60 + 40; // 歇到入夜 19:40
export const NIGHT_START_MINUTES = 19 * 60 + 30; // 入夜判定（任务用）
export const NIGHT_END_MINUTES = 5 * 60;

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export function normalizeMinutes(minutes: number): number {
  return ((minutes % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
}

/** 推进游戏时间（realSeconds 为现实秒）。返回规范化后的分钟数。 */
export function advanceMinutes(minutes: number, realSeconds: number): number {
  return normalizeMinutes(minutes + realSeconds * GAME_MINUTES_PER_REAL_SECOND);
}

/** 入夜判定：19:30 – 次日 05:00。 */
export function isNight(minutes: number): boolean {
  const m = normalizeMinutes(minutes);
  return m >= NIGHT_START_MINUTES || m < NIGHT_END_MINUTES;
}

export function phaseOf(minutes: number): DayPhase {
  const m = normalizeMinutes(minutes);
  if (m < NIGHT_END_MINUTES) return 'night';
  if (m < MORNING_MINUTES) return 'dawn';
  if (m < 17 * 60 + 30) return 'day';
  if (m < NIGHT_START_MINUTES) return 'dusk';
  return 'night';
}

export function phaseLabel(phase: DayPhase): string {
  switch (phase) {
    case 'dawn':
      return '清晨';
    case 'day':
      return '白天';
    case 'dusk':
      return '黄昏';
    case 'night':
      return '夜晚';
  }
}

export function formatClock(minutes: number): string {
  const m = Math.floor(normalizeMinutes(minutes));
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function formatClockZh(minutes: number): string {
  const m = Math.floor(normalizeMinutes(minutes));
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  const period = hh < 5 ? '凌晨' : hh < 8 ? '清晨' : hh < 12 ? '上午' : hh < 13 ? '中午' : hh < 18 ? '下午' : '晚上';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${period} ${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export interface RestResult {
  minutes: number;
  dayDelta: 0 | 1;
  label: string;
}

/** 在邮局休息：歇到入夜（同一天）或歇到明早（次日 07:00）。 */
export function restTarget(kind: 'night' | 'morning', minutes: number, day: number): RestResult {
  const m = normalizeMinutes(minutes);
  if (kind === 'night') {
    if (m < REST_NIGHT_MINUTES && m >= MORNING_MINUTES) {
      return { minutes: REST_NIGHT_MINUTES, dayDelta: 0, label: `今天 ${formatClock(REST_NIGHT_MINUTES)}` };
    }
    return { minutes: m, dayDelta: 0, label: '现在已经是夜晚了' };
  }
  // 若在凌晨（00:00–07:00），仍然推进到下一天清晨，让邮递单翻新
  const res: RestResult = { minutes: MORNING_MINUTES, dayDelta: 1, label: '明天 07:00' };
  void day;
  return res;
}

/** 把 ISO 日期（YYYY-MM-DD）加 (day-1) 天，返回 "M.D" 与 "YYYY年M月D日"。 */
export function dateForDay(startDateIso: string, day: number): { short: string; long: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDateIso);
  const base = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Date.UTC(2026, 11, 26);
  const d = new Date(base + Math.max(0, day - 1) * 86400000);
  const month = d.getUTCMonth() + 1;
  const date = d.getUTCDate();
  return {
    short: `${month}.${date}`,
    long: `${d.getUTCFullYear()}年${month}月${date}日`,
  };
}

export function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

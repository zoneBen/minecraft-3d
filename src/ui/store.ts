import { create } from 'zustand';
import type { DailySheet } from '../core/quests/questTypes';
import type { WeatherKind } from '../core/weather';
import { DEFAULT_SETTINGS, type GameSettings } from '../core/save';

export type ScreenName = 'loading' | 'title' | 'playing';
export type ModalName = 'sheet' | 'stamps' | 'map' | 'dialogue' | 'rest' | 'pause' | 'settings' | 'dayTransition';
export type ToastKind = 'info' | 'success' | 'unlock' | 'hint';

export interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
}

export interface CompassMarker {
  id: string;
  label: string;
  /** 绝对方位角（度）：北 0，东 90 */
  bearing: number;
  distance: number;
  kind: 'quest' | 'landmark';
}

export interface HudState {
  day: number;
  dateLabel: string;
  clock: string;
  phaseLabel: string;
  night: boolean;
  minutes: number;
  stampCount: number;
  rankTitle: string;
  rankProgress: number;
  toNextRank: number;
  nextRankTitle: string | null;
  trackedQuestId: string | null;
  sheet: DailySheet | null;
  carryName: string | null;
  carryState: 'ok' | 'scattered' | null;
  gliderUnlocked: boolean;
  weatherKind: WeatherKind;
  weatherLabel: string;
  weatherMark: string;
  weatherNote: string;
}

export interface DialogueState {
  speaker: string;
  role: string;
  lines: string[];
  index: number;
  tone: 'normal' | 'quest';
}

export interface RestState {
  activeCount: number;
  canRestNight: boolean;
  nightLabel: string;
  nightNow: boolean;
  currentClock: string;
}

export interface DayTransitionState {
  day: number;
  shortDate: string;
  longDate: string;
  expiredCount: number;
}

export interface LoadingState {
  progress: number;
  label: string;
  error: string | null;
}

export interface TitleSummary {
  day: number;
  stampCount: number;
  rankTitle: string;
}

export interface DebugStats {
  fps: number;
  ms: number;
  calls: number;
  triangles: number;
  x: number;
  y: number;
  z: number;
  mode: string;
  day: number;
  minutes: number;
  quests: string;
  gliding: boolean;
  audio: string;
}

export interface PromptState {
  key: string;
  text: string;
  sub?: string;
}

export interface UIState {
  screen: ScreenName;
  loading: LoadingState;
  modal: ModalName | null;
  settingsReturnToPause: boolean;
  hud: HudState;
  compass: { heading: number; markers: CompassMarker[] };
  prompt: PromptState | null;
  toasts: Toast[];
  dialogue: DialogueState | null;
  rest: RestState | null;
  dayTransition: DayTransitionState | null;
  titleSave: TitleSummary | null;
  settings: GameSettings;
  showDebug: boolean;
  debug: DebugStats | null;

  setScreen(screen: ScreenName): void;
  setLoading(patch: Partial<LoadingState>): void;
  setModal(modal: ModalName | null): void;
  setSettingsReturnToPause(v: boolean): void;
  setHud(patch: Partial<HudState>): void;
  setHudAll(hud: HudState): void;
  setCompass(heading: number, markers: CompassMarker[]): void;
  setPrompt(prompt: PromptState | null): void;
  pushToast(text: string, kind?: ToastKind): number;
  dismissToast(id: number): void;
  setDialogue(dialogue: DialogueState | null): void;
  setRest(rest: RestState | null): void;
  setDayTransition(dt: DayTransitionState | null): void;
  setTitleSave(summary: TitleSummary | null): void;
  setSettings(settings: GameSettings): void;
  setShowDebug(v: boolean): void;
  setDebug(stats: DebugStats | null): void;
}

let toastSeq = 1;

export const initialHud: HudState = {
  day: 1,
  dateLabel: '',
  clock: '上午 08:30',
  phaseLabel: '白天',
  night: false,
  minutes: 510,
  stampCount: 0,
  rankTitle: '见习邮差',
  rankProgress: 0,
  toNextRank: 8,
  nextRankTitle: '青禾邮差',
  trackedQuestId: null,
  sheet: null,
  carryName: null,
  carryState: null,
  gliderUnlocked: false,
  weatherKind: 'clear',
  weatherLabel: '晴朗',
  weatherMark: '晴',
  weatherNote: '风里有信纸的味道',
};

export const useUIStore = create<UIState>((set) => ({
  screen: 'loading',
  loading: { progress: 0, label: '正在准备青岚谷…', error: null },
  modal: null,
  settingsReturnToPause: false,
  hud: { ...initialHud },
  compass: { heading: 0, markers: [] },
  prompt: null,
  toasts: [],
  dialogue: null,
  rest: null,
  dayTransition: null,
  titleSave: null,
  settings: { ...DEFAULT_SETTINGS },
  showDebug: false,
  debug: null,

  setScreen: (screen) => set({ screen }),
  setLoading: (patch) => set((s) => ({ loading: { ...s.loading, ...patch } })),
  setModal: (modal) => set({ modal }),
  setSettingsReturnToPause: (v) => set({ settingsReturnToPause: v }),
  setHud: (patch) => set((s) => ({ hud: { ...s.hud, ...patch } })),
  setHudAll: (hud) => set({ hud }),
  setCompass: (heading, markers) => set({ compass: { heading, markers } }),
  setPrompt: (prompt) => set({ prompt }),
  pushToast: (text, kind = 'info') => {
    const id = toastSeq++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, kind }] }));
    return id;
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setDialogue: (dialogue) => set({ dialogue }),
  setRest: (rest) => set({ rest }),
  setDayTransition: (dayTransition) => set({ dayTransition }),
  setTitleSave: (titleSave) => set({ titleSave }),
  setSettings: (settings) => set({ settings }),
  setShowDebug: (showDebug) => set({ showDebug }),
  setDebug: (debug) => set({ debug }),
}));

import type { GameSettings } from '../core/save';

export interface ProgressInfo {
  stamps: Record<string, number>;
  completed: number;
  expired: number;
  fullDays: number;
  playSeconds: number;
}

export interface MapVehicleInfo {
  id: string;
  kind: 'bike' | 'kart';
  x: number;
  z: number;
}

export interface MapInfo {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  trackedAnchorId: string | null;
  day: number;
  vehicles: MapVehicleInfo[];
}

/** UI → Game 的命令接口；Game 实例在启动后注册。 */
export interface GameApi {
  startNewGame(): void;
  continueGame(): void;
  openSheet(): void;
  openStamps(): void;
  openMap(): void;
  openPause(): void;
  openSettings(): void;
  closeModal(): void;
  backFromSettings(): void;
  rest(kind: 'night' | 'morning'): void;
  cancelRest(): void;
  advanceDialogue(): void;
  trackQuest(id: string): void;
  changeSetting<K extends keyof GameSettings>(key: K, value: GameSettings[K]): void;
  resetSettings(): void;
  returnToTitle(): void;
  restartNewGame(): void;
  dismissDayTransition(): void;
  toggleDebug(): void;
  requestRescue(): void;
  getMapInfo(): MapInfo;
  getProgressInfo(): ProgressInfo;
}

let current: GameApi | null = null;

export function registerGameApi(api: GameApi | null): void {
  current = api;
}

export function getGameApi(): GameApi | null {
  return current;
}

export function requireGameApi(): GameApi {
  if (!current) throw new Error('游戏尚未准备好');
  return current;
}

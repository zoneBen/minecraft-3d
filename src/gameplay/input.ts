import { KEYBINDS } from '../app/config';

const PREVENT_KEYS = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/** 键鼠输入：只在游玩且无弹层时启用；镜头拖动与滚轮缩放也走这里。 */
export class InputSystem {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private canvas: HTMLCanvasElement;
  private enabled = false;
  dragging = false;
  dragDX = 0;
  dragDY = 0;
  wheelDelta = 0;
  private lastX = 0;
  private lastY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) {
      this.down.clear();
      this.pressed.clear();
      this.dragging = false;
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    // UI 快捷键（Esc / E 推进对话等）已处理的按键，不再泄漏给玩法输入
    if (e.defaultPrevented) return;
    if (!this.enabled || isTypingTarget(e.target)) return;
    if (PREVENT_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) this.pressed.add(e.code);
    this.down.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.down.delete(e.code);
  };

  private onBlur = (): void => {
    this.down.clear();
    this.pressed.clear();
    this.dragging = false;
  };

  private onVisibility = (): void => {
    if (document.hidden) this.onBlur();
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.enabled) return;
    if (e.button === 0 || e.button === 2) {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      e.preventDefault();
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.dragging || !this.enabled) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.dragDX += dx;
    this.dragDY += dy;
  };

  private onMouseUp = (): void => {
    this.dragging = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    this.wheelDelta += e.deltaY;
  };

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  isAnyDown(codes: readonly string[]): boolean {
    for (const c of codes) if (this.down.has(c)) return true;
    return false;
  }

  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }

  wasPressedAny(codes: readonly string[]): boolean {
    for (const c of codes) if (this.pressed.has(c)) return true;
    return false;
  }

  moveAxes(): { x: number; y: number } {
    const x = (this.isAnyDown(KEYBINDS.right) ? 1 : 0) - (this.isAnyDown(KEYBINDS.left) ? 1 : 0);
    const y = (this.isAnyDown(KEYBINDS.forward) ? 1 : 0) - (this.isAnyDown(KEYBINDS.back) ? 1 : 0);
    return { x, y };
  }

  /** 每帧结束清空边沿触发与镜头增量。 */
  endFrame(): void {
    this.pressed.clear();
    this.dragDX = 0;
    this.dragDY = 0;
    this.wheelDelta = 0;
  }

  /** 打开/关闭弹层时调用，防止按键泄漏到下一帧。 */
  clearEdges(): void {
    this.pressed.clear();
    this.down.clear();
    this.dragging = false;
    this.dragDX = 0;
    this.dragDY = 0;
    this.wheelDelta = 0;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }
}

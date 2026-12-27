import { useEffect } from 'react';
import { getGameApi } from '../app/bridge';
import { useUIStore } from './store';
import { ToastHost } from './components/ToastHost';
import { LoadingScreen } from './screens/LoadingScreen';
import { TitleScreen } from './screens/TitleScreen';
import { Hud } from './screens/Hud';
import { DeliverySheet } from './screens/DeliverySheet';
import { StampBook } from './screens/StampBook';
import { MapView } from './screens/MapView';
import { DialogueBox } from './screens/DialogueBox';
import { RestPrompt } from './screens/RestPrompt';
import { PauseMenu } from './screens/PauseMenu';
import { SettingsModal } from './screens/SettingsModal';
import { DayTransition } from './screens/DayTransition';
import { DebugOverlay } from './screens/DebugOverlay';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/** 全局快捷键：面板开关、对话推进、换日跳过、调试面板；具体玩法键由 InputSystem 处理。 */
function handleGlobalKey(e: KeyboardEvent): void {
  const api = getGameApi();
  if (!api) return;
  const st = useUIStore.getState();
  const code = e.code;
  if (code === 'F3') {
    e.preventDefault();
    api.toggleDebug();
    return;
  }
  if (isTypingTarget(e.target)) {
    if (code === 'Escape') (e.target as HTMLElement).blur();
    return;
  }
  const { screen, modal } = st;
  if (screen !== 'playing') {
    if (modal === 'settings' && code === 'Escape') {
      e.preventDefault();
      api.backFromSettings();
    }
    return;
  }

  const confirmKey = code === 'KeyE' || code === 'Space' || code === 'Enter';
  switch (modal) {
    case 'settings':
      if (code === 'Escape') {
        e.preventDefault();
        api.backFromSettings();
      }
      return;
    case 'dayTransition':
      if (confirmKey || code === 'Escape') {
        e.preventDefault();
        api.dismissDayTransition();
      }
      return;
    case 'dialogue':
      if (confirmKey) {
        e.preventDefault();
        api.advanceDialogue();
      } else if (code === 'Escape') {
        e.preventDefault();
        api.closeModal();
      }
      return;
    case 'sheet':
      if (code === 'Escape' || code === 'Tab' || code === 'KeyC') {
        e.preventDefault();
        api.closeModal();
      } else if (code === 'KeyB') {
        e.preventDefault();
        api.openStamps();
      } else if (code === 'KeyM') {
        e.preventDefault();
        api.openMap();
      }
      return;
    case 'stamps':
      if (code === 'Escape' || code === 'KeyB') {
        e.preventDefault();
        api.closeModal();
      } else if (code === 'Tab' || code === 'KeyC') {
        e.preventDefault();
        api.openSheet();
      } else if (code === 'KeyM') {
        e.preventDefault();
        api.openMap();
      }
      return;
    case 'map':
      if (code === 'Escape' || code === 'KeyM') {
        e.preventDefault();
        api.closeModal();
      } else if (code === 'Tab' || code === 'KeyC') {
        e.preventDefault();
        api.openSheet();
      } else if (code === 'KeyB') {
        e.preventDefault();
        api.openStamps();
      }
      return;
    case 'rest':
      if (code === 'Escape') {
        e.preventDefault();
        api.cancelRest();
      }
      return;
    case 'pause':
      if (code === 'Escape') {
        e.preventDefault();
        api.closeModal();
      }
      return;
    case null:
      if (code === 'Tab' || code === 'KeyC') {
        e.preventDefault();
        api.openSheet();
      } else if (code === 'KeyB') {
        e.preventDefault();
        api.openStamps();
      } else if (code === 'KeyM') {
        e.preventDefault();
        api.openMap();
      } else if (code === 'Escape') {
        e.preventDefault();
        api.openPause();
      }
      return;
    default:
      return;
  }
}

export function App(): React.JSX.Element {
  const screen = useUIStore((s) => s.screen);
  const modal = useUIStore((s) => s.modal);
  const settings = useUIStore((s) => s.settings);

  useEffect(() => {
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  return (
    <div
      className={`ui-root ${settings.reduceMotion ? 'reduce-motion' : ''}`}
      data-scale={settings.uiScale}
      data-modal={modal ?? 'none'}
      data-screen={screen}
    >
      {screen === 'loading' ? <LoadingScreen /> : null}
      {screen === 'title' ? <TitleScreen /> : null}
      {screen === 'playing' ? <Hud /> : null}

      {modal === 'sheet' ? <DeliverySheet /> : null}
      {modal === 'stamps' ? <StampBook /> : null}
      {modal === 'map' ? <MapView /> : null}
      {modal === 'dialogue' ? <DialogueBox /> : null}
      {modal === 'rest' ? <RestPrompt /> : null}
      {modal === 'pause' ? <PauseMenu /> : null}
      {modal === 'settings' ? <SettingsModal /> : null}
      {modal === 'dayTransition' ? <DayTransition /> : null}

      <ToastHost />
      <DebugOverlay />
    </div>
  );
}

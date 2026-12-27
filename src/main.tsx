import { createRoot } from 'react-dom/client';
import './ui/styles.css';
import { App } from './ui/App';
import { Game } from './gameplay/game';
import { useUIStore } from './ui/store';

const container = document.getElementById('root');
if (!container) throw new Error('找不到 #root 挂载点');
createRoot(container).render(<App />);

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('找不到游戏画布 #game');

Game.boot(canvas).catch((err: unknown) => {
  console.error('[风禾邮局] 启动失败：', err);
  const message = err instanceof Error ? err.message : String(err);
  const st = useUIStore.getState();
  st.setScreen('loading');
  st.setLoading({ error: message, label: '启动失败', progress: 0 });
});

import { getGameApi } from '../../app/bridge';
import { useUIStore } from '../store';

export function RestPrompt(): React.JSX.Element | null {
  const rest = useUIStore((s) => s.rest);
  const api = getGameApi();
  if (!rest) return null;
  return (
    <div className="modal-backdrop rest-backdrop" onMouseDown={() => api?.cancelRest()}>
      <div className="paper-panel rest-card" role="dialog" aria-modal="true" aria-label="在邮局长椅休息" onMouseDown={(e) => e.stopPropagation()}>
        <div className="panel-tape" aria-hidden="true" />
        <div className="rest-kicker">风禾邮局 · 门廊长椅</div>
        <h2 className="rest-title">要在这里歇一会儿吗？</h2>
        <p className="rest-now">现在是 {rest.currentClock}，风把窗帘吹得一鼓一鼓的。</p>
        <div className="rest-options">
          <button
            type="button"
            className="rest-option"
            disabled={!rest.canRestNight}
            onClick={() => api?.rest('night')}
          >
            <span className="rest-option-mark" aria-hidden="true">
              夜
            </span>
            <span className="rest-option-body">
              <strong>歇到入夜</strong>
              <span>{rest.canRestNight ? `等到 ${rest.nightLabel.replace('今天 ', '')}，站灯该亮起来了` : '现在已经是夜晚了'}</span>
            </span>
            <span className="rest-option-go" aria-hidden="true">
              →
            </span>
          </button>
          <button type="button" className="rest-option" onClick={() => api?.rest('morning')}>
            <span className="rest-option-mark rest-mark-morning" aria-hidden="true">
              晨
            </span>
            <span className="rest-option-body">
              <strong>歇到明早（次日 07:00）</strong>
              <span>
                {rest.activeCount > 0
                  ? `未完成的 ${rest.activeCount} 张单子会收进抽屉，明天会有新的三单`
                  : '今天已经圆满了，睡个好觉，等明天的新三单'}
              </span>
            </span>
            <span className="rest-option-go" aria-hidden="true">
              →
            </span>
          </button>
        </div>
        <div className="rest-foot">
          <button type="button" className="btn btn-paper" onClick={() => api?.cancelRest()}>
            再坐一会儿
          </button>
          <span className="panel-hint">Esc 取消 · 未完成的单子会在以后再次出现</span>
        </div>
      </div>
    </div>
  );
}

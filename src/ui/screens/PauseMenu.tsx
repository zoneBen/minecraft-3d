import { useState } from 'react';
import { getGameApi } from '../../app/bridge';
import { useUIStore } from '../store';

export function PauseMenu(): React.JSX.Element {
  const hud = useUIStore((s) => s.hud);
  const [showHelp, setShowHelp] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const api = getGameApi();

  return (
    <div className="modal-backdrop pause-backdrop" onMouseDown={() => api?.closeModal()}>
      <div className="paper-panel pause-panel" role="dialog" aria-modal="true" aria-label="暂停菜单" onMouseDown={(e) => e.stopPropagation()}>
        <div className="panel-tape" aria-hidden="true" />
        <div className="pause-head">
          <div>
            <div className="pause-kicker">第 {hud.day} 天 · {hud.clock}</div>
            <h2 className="pause-title">歇一歇</h2>
          </div>
          <div className="pause-rank">
            <span className="seal-badge seal-small">{hud.rankTitle.slice(0, 1)}</span>
            <div>
              <strong>{hud.rankTitle}</strong>
              <span>已盖 {hud.stampCount} 枚邮戳</span>
            </div>
          </div>
        </div>

        <div className="pause-actions">
          <button type="button" className="pause-btn pause-btn-main" onClick={() => api?.closeModal()}>
            <span>继续送信</span>
            <kbd>Esc</kbd>
          </button>
          <div className="pause-grid">
            <button type="button" className="pause-btn" onClick={() => { api?.closeModal(); api?.openSheet(); }}>
              今日邮递单
            </button>
            <button type="button" className="pause-btn" onClick={() => { api?.closeModal(); api?.openStamps(); }}>
              邮戳集
            </button>
            <button type="button" className="pause-btn" onClick={() => { api?.closeModal(); api?.openMap(); }}>
              青岚谷地图
            </button>
            <button type="button" className="pause-btn" onClick={() => api?.openSettings()}>
              设置
            </button>
          </div>

          <button type="button" className={`pause-btn pause-btn-wide ${showHelp ? 'is-open' : ''}`} onClick={() => setShowHelp((v) => !v)}>
            操作说明 {showHelp ? '▲' : '▼'}
          </button>
          {showHelp ? (
            <div className="pause-help">
              <div className="help-row"><kbd>W A S D</kbd><span>移动（方向随镜头）</span></div>
              <div className="help-row"><kbd>Shift</kbd><span>奔跑 · 没有体力限制</span></div>
              <div className="help-row"><kbd>Space</kbd><span>跳跃；从高处跃下时按住展开卷耳号</span></div>
              <div className="help-row"><kbd>E</kbd><span>拿取 / 交给 / 挂灯 / 起飞 / 对话；滑翔中投下箱子</span></div>
              <div className="help-row"><kbd>按住鼠标拖动</kbd><span>转动镜头（左键或右键都可以）；滚轮缩放</span></div>
              <div className="help-row"><kbd>A / D · W / S</kbd><span>滑翔时：左右转向；俯冲加速 / 拉起减速</span></div>
              <div className="help-row"><kbd>Tab</kbd><span>邮递单 · <kbd>B</kbd> 邮戳集 · <kbd>M</kbd> 地图</span></div>
              <p className="help-note">空投没落进圈？去把箱子抱起来，拎进粉笔圈也算数。易碎品摔散了，捡回来继续送。</p>
            </div>
          ) : null}

          <div className="pause-links">
            <button type="button" className="text-link" onClick={() => api?.requestRescue()}>
              回到邮局（脱困）
            </button>
            <span className="pause-link-dot">·</span>
            <button type="button" className="text-link" onClick={() => api?.returnToTitle()}>
              回到标题
            </button>
            <span className="pause-link-dot">·</span>
            <button
              type="button"
              className={`text-link ${confirmRestart ? 'text-link-warn' : ''}`}
              onClick={() => {
                if (!confirmRestart) {
                  setConfirmRestart(true);
                  return;
                }
                setConfirmRestart(false);
                api?.restartNewGame();
              }}
              onBlur={() => setConfirmRestart(false)}
            >
              {confirmRestart ? '再点一次：清空进度重新开始' : '重新开始'}
            </button>
          </div>
          <div className="pause-foot">进度在拿取、送达、落灯和换日时自动保存。</div>
        </div>
      </div>
    </div>
  );
}

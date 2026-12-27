import { useState } from 'react';
import { getGameApi } from '../../app/bridge';
import { useUIStore } from '../store';

export function TitleScreen(): React.JSX.Element {
  const titleSave = useUIStore((s) => s.titleSave);
  const [confirmNew, setConfirmNew] = useState(false);
  const api = getGameApi();

  const onNew = (): void => {
    if (!api) return;
    if (titleSave && !confirmNew) {
      setConfirmNew(true);
      return;
    }
    setConfirmNew(false);
    api.startNewGame();
  };

  return (
    <div className="title-screen">
      <div className="title-shade" aria-hidden="true" />
      <div className="title-content">
        <div className="title-kicker">
          <span className="kicker-line" />
          青岚谷 · 手绘邮差生活
        </div>
        <div className="title-heading">
          <h1 className="title-main">风禾邮局</h1>
          <div className="title-seal" aria-hidden="true">
            <span>风</span>
            <span>禾</span>
          </div>
        </div>
        <p className="title-sub">每天三封手写的信，一阵会带路的风。</p>
        <p className="title-desc">
          在青岚谷的草坡、栈桥与风车田之间，借一卷滑翔翼，把今天的邮递单一一送到。
        </p>

        <div className="title-actions">
          {titleSave ? (
            <>
              <button
                type="button"
                className="btn btn-primary btn-large"
                autoFocus
                onClick={() => api?.continueGame()}
              >
                <span className="btn-main">继续旅程</span>
                <span className="btn-sub">
                  第 {titleSave.day} 天 · {titleSave.rankTitle} · 邮戳 {titleSave.stampCount}
                </span>
              </button>
              <button type="button" className={`btn btn-ghost ${confirmNew ? 'btn-warn' : ''}`} onClick={onNew}>
                {confirmNew ? '再点一次：覆盖旧存档，重新开始' : '重新开始一段旅程'}
              </button>
              {confirmNew ? (
                <button type="button" className="btn btn-text" onClick={() => setConfirmNew(false)}>
                  还是继续旧旅程
                </button>
              ) : null}
            </>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-large"
              autoFocus
              onClick={() => api?.startNewGame()}
            >
              <span className="btn-main">开始送信</span>
              <span className="btn-sub">第 1 天 · 从风禾邮局的门廊出发</span>
            </button>
          )}
          <div className="title-secondary-actions">
            <button type="button" className="btn btn-paper" onClick={() => api?.openSettings()}>
              设置
            </button>
            <span className="title-note">仅桌面键鼠 · 自动存档 · 每日三单自动更新</span>
          </div>
        </div>
      </div>
      <div className="title-foot">
        <span>原创设定与程序化世界 · Three.js</span>
        <span className="title-foot-dot">·</span>
        <span>配乐由本机 Suno 生成</span>
      </div>
    </div>
  );
}

import { useUIStore } from '../store';

export function LoadingScreen(): React.JSX.Element {
  const loading = useUIStore((s) => s.loading);
  const pct = Math.round(loading.progress * 100);
  if (loading.error) {
    return (
      <div className="loading-screen">
        <div className="loading-inner">
          <div className="seal-badge seal-red">邮</div>
          <h1 className="loading-title">风禾邮局</h1>
          <p className="loading-error-title">谷口的门暂时没能推开</p>
          <p className="loading-error-text">{loading.error}</p>
          <p className="loading-error-help">
            请使用支持 WebGL2 的桌面浏览器（新版 Chrome / Edge / Firefox / Safari），并确认已开启硬件加速。
          </p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            再试一次
          </button>
        </div>
        <div className="paper-grain" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="loading-screen">
      <div className="loading-inner">
        <div className="loading-emblem" aria-hidden="true">
          <span className="loading-wind lw1" />
          <span className="loading-wind lw2" />
          <span className="loading-wind lw3" />
          <div className="seal-badge seal-red">邮</div>
        </div>
        <p className="loading-kicker">青岚谷 · 每日三单的送信生活</p>
        <h1 className="loading-title">风禾邮局</h1>
        <div className="loading-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="loading-bar-fill" style={{ width: `${Math.max(4, pct)}%` }} />
        </div>
        <div className="loading-meta">
          <span className="loading-label">{loading.label || '正在准备青岚谷…'}</span>
          <span className="loading-pct">{pct}%</span>
        </div>
        <p className="loading-foot">手绘风开放世界 · 全程序化生成的世界与模型 · 原创配乐</p>
      </div>
      <div className="paper-grain" aria-hidden="true" />
    </div>
  );
}

import { getGameApi } from '../../app/bridge';
import type { GameSettings, QualitySetting } from '../../core/save';
import { useUIStore } from '../store';

interface SegmentedProps<T extends string> {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  ariaLabel: string;
}

function Segmented<T extends string>({ value, options, onChange, ariaLabel }: SegmentedProps<T>): React.JSX.Element {
  return (
    <div className="segmented" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`segmented-btn ${o.value === value ? 'is-on' : ''}`}
          onClick={() => onChange(o.value)}
          aria-pressed={o.value === value}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

interface SliderRowProps {
  label: string;
  hint?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}

function SliderRow({ label, hint, value, min = 0, max = 1, step = 0.05, format, onChange }: SliderRowProps): React.JSX.Element {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="setting-row">
      <span className="setting-label">
        {label}
        {hint ? <em>{hint}</em> : null}
      </span>
      <span className="setting-slider-wrap">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          style={{ ['--fill' as string]: `${pct}%` }}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="setting-value">{format ? format(value) : `${Math.round(value * 100)}%`}</span>
      </span>
    </label>
  );
}

function ToggleRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}): React.JSX.Element {
  return (
    <div className="setting-row setting-row-toggle">
      <span className="setting-label">
        {label}
        {hint ? <em>{hint}</em> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        className={`toggle ${value ? 'is-on' : ''}`}
        onClick={() => onChange(!value)}
      >
        <i />
        <span>{value ? '开' : '关'}</span>
      </button>
    </div>
  );
}

export function SettingsModal(): React.JSX.Element {
  const settings = useUIStore((s) => s.settings);
  const api = getGameApi();
  const set = <K extends keyof GameSettings>(key: K, value: GameSettings[K]): void => api?.changeSetting(key, value);

  return (
    <div className="modal-backdrop settings-backdrop" onMouseDown={() => api?.backFromSettings()}>
      <div className="paper-panel settings-panel" role="dialog" aria-modal="true" aria-label="设置" onMouseDown={(e) => e.stopPropagation()}>
        <div className="panel-tape" aria-hidden="true" />
        <header className="settings-head">
          <div>
            <div className="settings-kicker">风禾邮局 · 书桌抽屉</div>
            <h2 className="settings-title">设置</h2>
          </div>
          <button type="button" className="icon-close" onClick={() => api?.backFromSettings()} aria-label="关闭设置">
            ×
          </button>
        </header>

        <div className="settings-body">
          <section className="settings-section">
            <h3>画面</h3>
            <div className="setting-row">
              <span className="setting-label">
                画质档位
                <em>高：更密的草与后期；低：老显卡也能跑</em>
              </span>
              <Segmented<QualitySetting>
                ariaLabel="画质档位"
                value={settings.quality}
                onChange={(v) => set('quality', v)}
                options={[
                  { value: 'auto', label: '自动' },
                  { value: 'high', label: '高' },
                  { value: 'medium', label: '中' },
                  { value: 'low', label: '低' },
                ]}
              />
            </div>
            <div className="setting-row">
              <span className="setting-label">
                界面字号
                <em>较大的纸张文字，读起来不费眼</em>
              </span>
              <Segmented<'normal' | 'large'>
                ariaLabel="界面字号"
                value={settings.uiScale}
                onChange={(v) => set('uiScale', v)}
                options={[
                  { value: 'normal', label: '标准' },
                  { value: 'large', label: '较大' },
                ]}
              />
            </div>
            <ToggleRow
              label="减少动态效果"
              hint="收敛镜头晃动与纸卡弹跳等动效"
              value={settings.reduceMotion}
              onChange={(v) => set('reduceMotion', v)}
            />
          </section>

          <section className="settings-section">
            <h3>镜头</h3>
            <SliderRow
              label="镜头灵敏度"
              value={settings.sensitivity}
              min={0.4}
              max={2}
              step={0.05}
              format={(v) => `${v.toFixed(2)}×`}
              onChange={(v) => set('sensitivity', v)}
            />
            <ToggleRow
              label="反转 Y 轴"
              hint="拖动鼠标向下时，镜头改为压低"
              value={settings.invertY}
              onChange={(v) => set('invertY', v)}
            />
          </section>

          <section className="settings-section">
            <h3>声音</h3>
            <SliderRow
              label="总音量"
              value={settings.master}
              onChange={(v) => set('master', v)}
            />
            <SliderRow
              label="配乐"
              hint="白天 / 黄昏 / 夜晚三首，随天色交叉淡化"
              value={settings.music}
              onChange={(v) => set('music', v)}
            />
            <SliderRow
              label="环境与音效"
              hint="风声、鸟鸣、脚步与盖章声"
              value={settings.sfx}
              onChange={(v) => set('sfx', v)}
            />
          </section>
        </div>

        <footer className="settings-foot">
          <button type="button" className="btn btn-paper" onClick={() => api?.resetSettings()}>
            恢复默认
          </button>
          <span className="settings-note">改动即时生效并单独保存，不会随新游戏清空。</span>
          <button type="button" className="btn btn-primary" onClick={() => api?.backFromSettings()}>
            好了
          </button>
        </footer>
      </div>
    </div>
  );
}

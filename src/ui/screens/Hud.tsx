import { getGameApi } from '../../app/bridge';
import { TAG_MARK, type QuestTag } from '../../core/quests/questTypes';
import { useUIStore, type PromptState } from '../store';
import { Compass } from '../components/Compass';

export const TAG_CLASS: Record<QuestTag, string> = {
  投递: 'ochre',
  取件: 'jade',
  空投: 'red',
  入夜: 'indigo',
  登高: 'plum',
};

function phaseClass(phase: string): string {
  if (phase === '夜晚') return 'night';
  if (phase === '黄昏') return 'dusk';
  if (phase === '清晨') return 'dawn';
  return 'day';
}

function PromptView({ prompt }: { prompt: PromptState }): React.JSX.Element {
  return (
    <div className={`prompt-view ${prompt.key ? '' : 'prompt-view-guide'}`}>
      {prompt.key ? (
        <kbd className="keycap">{prompt.key}</kbd>
      ) : (
        <span className="prompt-glyph" aria-hidden="true">
          ◈
        </span>
      )}
      <div className="prompt-body">
        <strong>{prompt.text}</strong>
        {prompt.sub ? <span>{prompt.sub}</span> : null}
      </div>
    </div>
  );
}

export function Hud(): React.JSX.Element {
  const hud = useUIStore((s) => s.hud);
  const prompt = useUIStore((s) => s.prompt);
  const api = getGameApi();
  const tracked = hud.sheet?.quests.find((q) => q.id === hud.trackedQuestId && q.status === 'active') ?? null;
  const step = tracked ? tracked.steps[tracked.current] : null;
  const activeCount = hud.sheet ? hud.sheet.quests.filter((q) => q.status === 'active').length : 0;

  return (
    <div className="hud">
      <div className="hud-top-left paper-chip hud-clock">
        <div className="hud-day">
          第 {hud.day} 天 <span className="hud-dot">·</span> {hud.dateLabel}
        </div>
        <div className="hud-time">
          <span className={`phase-orb phase-${phaseClass(hud.phaseLabel)}`} aria-hidden="true" />
          {hud.clock}
          <span className="hud-phase">{hud.phaseLabel}</span>
        </div>
        <div className={`hud-weather wth-${hud.weatherKind}`} title={hud.weatherNote}>
          <span className="weather-mark" aria-hidden="true">
            {hud.weatherMark}
          </span>
          <span className="weather-label">{hud.weatherLabel}</span>
          <span className="weather-note">{hud.weatherNote}</span>
        </div>
        <div className="hud-rank" title={`距下一职级还需 ${hud.toNextRank} 枚邮戳`}>
          <span>{hud.rankTitle}</span>
          <span className="hud-rank-track">
            <i style={{ width: `${Math.round(hud.rankProgress * 100)}%` }} />
          </span>
        </div>
      </div>

      <div className="hud-top-center">
        <Compass />
        <button type="button" className="quest-pill" onClick={() => api?.openSheet()} title="打开邮递单（Tab）">
          {tracked && step ? (
            <>
              <span className={`tag-chip tag-${TAG_CLASS[tracked.tag]}`}>{TAG_MARK[tracked.tag]}</span>
              <span className="quest-pill-title">{tracked.title}</span>
              <span className="quest-pill-sep">/</span>
              <span className="quest-pill-step">{step.label}</span>
              <span className="quest-pill-count">
                {tracked.current + 1}/{tracked.steps.length}
              </span>
            </>
          ) : (
            <span className="quest-pill-step">
              {activeCount === 0 ? '今天的三单都送到了 · 去邮局长椅歇到明早吧' : '按 Tab 查看今天的邮递单'}
            </span>
          )}
        </button>
      </div>

      <div className="hud-top-right">
        <button type="button" className="hud-btn paper-chip" onClick={() => api?.openStamps()} title="打开邮戳集（B）">
          <span className="hud-btn-seal">戳</span>
          <span className="hud-btn-label">邮戳 {hud.stampCount}</span>
          <kbd>B</kbd>
        </button>
        <button type="button" className="hud-btn paper-chip hud-menu-btn" onClick={() => api?.openPause()} title="菜单（Esc）">
          <span className="hud-menu-glyph" aria-hidden="true">
            ☰
          </span>
          <kbd>Esc</kbd>
        </button>
      </div>

      {hud.carryName ? (
        <div className={`hud-carry paper-chip ${hud.carryState === 'scattered' ? 'is-scattered' : ''}`}>
          <span className="hud-carry-tag">携带</span>
          <strong>{hud.carryName}</strong>
          {hud.carryState === 'scattered' ? <em>摔散了 · 回去把它捡起来</em> : null}
        </div>
      ) : null}

      <div className="hud-bottom-hints" aria-hidden="true">
        WASD 移动 · Shift 奔跑 · 空格 跳跃/滑翔 · E 交互/乘车 · 拖动鼠标转视角 · Tab 邮递单 · M 地图
      </div>

      {prompt ? <PromptView prompt={prompt} /> : null}
    </div>
  );
}

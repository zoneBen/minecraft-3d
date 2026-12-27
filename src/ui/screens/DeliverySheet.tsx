import { getGameApi } from '../../app/bridge';
import { formatClock } from '../../core/dayCycle';
import type { Quest } from '../../core/quests/questTypes';
import { getFullDayStampId, getStampDef } from '../../core/stamps';
import { useUIStore } from '../store';
import { StampMark } from '../components/StampMark';
import { TAG_CLASS } from './Hud';

const NUMERALS = ['一', '二', '三', '四', '五'];

function QuestEntry({
  quest,
  index,
  tracked,
  today,
  onTrack,
}: {
  quest: Quest;
  index: number;
  tracked: boolean;
  today: boolean;
  onTrack: (id: string) => void;
}): React.JSX.Element {
  const done = quest.status === 'done';
  const expired = quest.status === 'expired';
  const step = quest.steps[quest.current];
  const stampDef = getStampDef(quest.stampId);

  return (
    <div className={`sheet-entry ${done ? 'is-done' : ''} ${expired ? 'is-expired' : ''} ${tracked ? 'is-tracked' : ''}`}>
      <div className="sheet-entry-num" aria-hidden="true">
        <span>{NUMERALS[index] ?? index + 1}</span>
      </div>
      <div className="sheet-entry-main">
        <div className="sheet-entry-head">
          <span className={`tag-chip tag-${TAG_CLASS[quest.tag]}`}>{quest.tag}</span>
          <span className="sheet-entry-title">{quest.title}</span>
          {done ? <span className="sheet-entry-state state-done">已送达</span> : null}
          {expired ? (
            <span className="sheet-entry-state state-expired">{today ? '今天没来得及' : '留到下次'}</span>
          ) : null}
          {tracked && quest.status === 'active' ? <span className="sheet-entry-tracked">追踪中</span> : null}
        </div>
        <p className="sheet-entry-summary">{quest.summary}</p>
        {quest.status === 'active' && step ? (
          <p className="sheet-entry-step">
            <span className="step-arrow" aria-hidden="true">
              →
            </span>
            <span>
              当前：{step.label}
              <span className="step-count">
                （{quest.current + 1}/{quest.steps.length}）
              </span>
            </span>
          </p>
        ) : null}
        {quest.status === 'done' ? <p className="sheet-entry-completion">{quest.completionLine}</p> : null}
        {quest.status === 'active' && tracked && quest.hint ? (
          <p className="sheet-entry-hint">小贴士：{quest.hint}</p>
        ) : null}
        {quest.status === 'expired' ? (
          <p className="sheet-entry-hint">这张单子会在以后重新出现，邮戳集不会少你的。</p>
        ) : null}
        {quest.status === 'active' ? (
          <button
            type="button"
            className={`sheet-track-btn ${tracked ? 'is-on' : ''}`}
            onClick={() => onTrack(quest.id)}
          >
            {tracked ? '● 正在追踪这张单' : '○ 追踪这张单'}
          </button>
        ) : null}
      </div>
      {done ? (
        <div className="sheet-entry-stamp" aria-hidden="true">
          <StampMark def={stampDef} size={72} />
          <span>已盖章</span>
        </div>
      ) : null}
      {expired ? (
        <div className="sheet-entry-stamp is-ghost" aria-hidden="true">
          <StampMark def={stampDef} size={62} unlocked={false} />
          <span>待续</span>
        </div>
      ) : null}
    </div>
  );
}

export function DeliverySheet(): React.JSX.Element {
  const hud = useUIStore((s) => s.hud);
  const api = getGameApi();
  const sheet = hud.sheet;
  if (!sheet) return <></>;
  const allDone = sheet.quests.length > 0 && sheet.quests.every((q) => q.status === 'done');
  const activeCount = sheet.quests.filter((q) => q.status === 'active').length;
  const fullDef = getStampDef(getFullDayStampId(sheet.day));

  return (
    <div className="modal-backdrop sheet-backdrop" onMouseDown={() => api?.closeModal()}>
      <div className="sheet-wrap" onMouseDown={(e) => e.stopPropagation()}>
        <article className="sheet-card" role="dialog" aria-modal="true" aria-label="今日邮递单">
          <div className="sheet-tape" aria-hidden="true" />
          <div className="sheet-hole" aria-hidden="true" />
          <header className="sheet-head">
            <div className="sheet-office">风禾邮局</div>
            <h2 className="sheet-title">邮递单</h2>
            <div className="sheet-date">
              <span>{hud.dateLabel}</span>
              <span className="sheet-date-dot" aria-hidden="true">
                ◆
              </span>
              <span>第 {hud.day} 天</span>
              <span className="sheet-date-time">今日 {formatClock(hud.minutes)}</span>
            </div>
          </header>
          <div className="sheet-rule" aria-hidden="true" />

          <div className="sheet-entries">
            {sheet.quests.map((q, i) => (
              <QuestEntry
                key={q.id}
                quest={q}
                index={i}
                tracked={q.id === hud.trackedQuestId}
                today
                onTrack={(id) => api?.trackQuest(id)}
              />
            ))}
          </div>

          {allDone ? (
            <div className="sheet-fullday">
              <StampMark def={fullDef} size={58} />
              <div>
                <strong>三单皆达 · 今日圆满</strong>
                <span>金色「{fullDef.title.replace('满日 · ', '')}」邮戳已盖进邮戳集。</span>
              </div>
            </div>
          ) : null}

          <div className="sheet-rule sheet-rule-soft" aria-hidden="true" />
          <footer className="sheet-foot">
            <div className="sheet-count">
              邮戳集里已经盖了 <strong>{hud.stampCount}</strong> 枚邮戳。
            </div>
            <div className="sheet-note">
              {activeCount > 0
                ? '点击任意一张进行中的单子可切换追踪 · Tab / Esc 收起邮递单'
                : '今天的单子都送完啦 · 去邮局长椅按 E 歇到明早吧'}
            </div>
          </footer>
          <div className="sheet-tear" aria-hidden="true" />
        </article>
        <button type="button" className="modal-close-x" onClick={() => api?.closeModal()} aria-label="关闭邮递单">
          ×
        </button>
      </div>
    </div>
  );
}

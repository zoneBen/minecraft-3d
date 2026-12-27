import { useState } from 'react';
import { getGameApi } from '../../app/bridge';
import { progressionFor, RANKS } from '../../core/progression';
import { getStampDef, STAMP_DEFS, TONE_HEX } from '../../core/stamps';
import { useUIStore } from '../store';
import { StampMark } from '../components/StampMark';

const UNLOCK_MARKS: Record<string, string> = {
  'charm-acorn': '橡',
  'ribbon-red': '朱',
  'charm-crane': '鹤',
  'ribbon-indigo': '岚',
  'charm-star': '星',
  flags: '旗',
};

function formatPlay(seconds: number): string {
  const m = Math.floor(seconds / 60);
  if (m < 1) return '不到 1 分钟';
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  return `${h} 小时 ${m % 60} 分钟`;
}

export function StampBook(): React.JSX.Element | null {
  const hud = useUIStore((s) => s.hud);
  const api = getGameApi();
  const info = api?.getProgressInfo();
  const stamps = info?.stamps ?? {};
  const prog = progressionFor(stamps);
  const unlockedDefs = STAMP_DEFS.filter((d) => (stamps[d.id] ?? 0) > 0);
  const [selectedId, setSelectedId] = useState<string>(() => unlockedDefs[unlockedDefs.length - 1]?.id ?? STAMP_DEFS[0]!.id);
  if (!api) return null;

  const sel = getStampDef(selectedId);
  const selCount = stamps[selectedId] ?? 0;
  const selUnlocked = selCount > 0;
  const nextRank = prog.nextRank;

  return (
    <div className="modal-backdrop book-backdrop" onMouseDown={() => api.closeModal()}>
      <div className="book-wrap" onMouseDown={(e) => e.stopPropagation()}>
        <article className="book" role="dialog" aria-modal="true" aria-label="邮戳集与邮差成长">
          <span className="book-spine" aria-hidden="true" />
          {/* 左页：邮戳格 */}
          <section className="book-page book-left">
            <header className="book-head">
              <div>
                <div className="book-kicker">风禾邮局 · 邮差手账</div>
                <h2 className="book-title">邮戳集</h2>
              </div>
              <div className="book-progress">
                <span className="book-progress-num">{prog.total}</span>
                <span className="book-progress-label">枚邮戳</span>
              </div>
            </header>
            <div className="book-rankline">
              <span className="book-rank-seal" aria-hidden="true">
                {prog.rank.title.slice(0, 1)}
              </span>
              <div className="book-rank-body">
                <div className="book-rank-name">
                  {prog.rank.title}
                  <span>
                    第 {prog.rankIndex + 1}/{RANKS.length} 阶
                  </span>
                </div>
                <div className="book-rank-bar">
                  <i style={{ width: `${Math.round(prog.rankProgress * 100)}%` }} />
                </div>
                <div className="book-rank-note">
                  {nextRank ? `再盖 ${prog.toNextRank} 枚，晋升「${nextRank.title}」` : '已是青岚谷最高的传说信使'}
                </div>
              </div>
            </div>

            <div className="book-grid">
              {STAMP_DEFS.map((def) => {
                const count = stamps[def.id] ?? 0;
                const got = count > 0;
                return (
                  <button
                    key={def.id}
                    type="button"
                    className={`stamp-cell ${got ? '' : 'is-locked'} ${def.id === selectedId ? 'is-sel' : ''}`}
                    onClick={() => setSelectedId(def.id)}
                    aria-label={got ? `${def.title}，已盖 ${count} 次` : `${def.short} · 尚未获得`}
                    aria-pressed={def.id === selectedId}
                  >
                    <StampMark def={def} size={54} unlocked={got} />
                    {count > 1 ? <span className="stamp-count">×{count}</span> : null}
                    {count === 1 ? <span className="stamp-once" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
            <div className="book-left-foot">
              <span>已点亮 {unlockedDefs.length} / {STAMP_DEFS.length} 种邮戳</span>
              <span className="book-dots" aria-hidden="true">
                {STAMP_DEFS.map((d) => (
                  <i key={d.id} className={(stamps[d.id] ?? 0) > 0 ? 'on' : ''} />
                ))}
              </span>
            </div>
          </section>

          {/* 右页：选中邮戳 + 成长路线 */}
          <section className="book-page book-right">
            <div className={`stamp-detail ${selUnlocked ? '' : 'is-locked'}`}>
              <div className="stamp-detail-art">
                <StampMark def={sel} size={148} unlocked={selUnlocked} />
                {selCount > 1 ? <span className="stamp-detail-count">×{selCount}</span> : null}
              </div>
              <div className="stamp-detail-info">
                <div className="stamp-detail-kind" style={{ color: selUnlocked ? TONE_HEX[sel.tone] : undefined }}>
                  {selUnlocked ? `${sel.short}邮戳 · ${sel.place}` : `${sel.short} · 尚未获得`}
                </div>
                <h3 className="stamp-detail-title">{selUnlocked ? sel.title : '一枚还没盖上的邮戳'}</h3>
                <p className="stamp-detail-desc">
                  {selUnlocked ? sel.desc : `完成与「${sel.short} · ${sel.place}」有关的邮递单，就能把它盖进邮戳集。`}
                </p>
                <div className="stamp-detail-meta">
                  {selUnlocked ? (
                    <>
                      <span>已盖 {selCount} 次</span>
                      <span>·</span>
                      <span>第 {hud.day} 天的手账</span>
                    </>
                  ) : (
                    <span>未获得 · 之后还会遇见相关的投递单</span>
                  )}
                </div>
              </div>
            </div>

            <div className="book-divider" aria-hidden="true" />

            <div className="growth-head">
              <h3>邮差成长</h3>
              <span>
                当前：<strong>{prog.rank.title}</strong>
              </span>
            </div>
            <p className="growth-note">{prog.rank.note}</p>
            {nextRank ? (
              <div className="growth-next">
                <div className="growth-next-bar">
                  <i style={{ width: `${Math.round(prog.rankProgress * 100)}%` }} />
                  <span className="growth-next-marker" style={{ left: `${Math.round(prog.rankProgress * 100)}%` }} />
                </div>
                <div className="growth-next-labels">
                  <span>{prog.rank.title}（{prog.rank.min} 枚）</span>
                  <span>
                    下一阶：{nextRank.title}（{nextRank.min} 枚）
                  </span>
                </div>
              </div>
            ) : (
              <div className="growth-max">已经是传说信使——风会把你的名字捎到很远的地方。</div>
            )}

            <ul className="growth-unlocks">
              {prog.unlocked.map((u) => (
                <li key={u.id} className="growth-unlock is-got">
                  <span className="growth-unlock-mark" aria-hidden="true">
                    {UNLOCK_MARKS[u.id] ?? '礼'}
                  </span>
                  <div className="growth-unlock-body">
                    <strong>{u.name}</strong>
                    <span>{u.desc}</span>
                  </div>
                  <span className="growth-unlock-state">已获得</span>
                </li>
              ))}
              {nextRank || prog.unlocked.length < 6 ? (
                <li className="growth-unlock is-next">
                  <span className="growth-unlock-mark" aria-hidden="true">
                    {prog.nextUnlock ? (UNLOCK_MARKS[prog.nextUnlock.id] ?? '礼') : '满'}
                  </span>
                  <div className="growth-unlock-body">
                    <strong>{prog.nextUnlock ? prog.nextUnlock.name : '所有成长奖励都已到手'}</strong>
                    <span>
                      {prog.nextUnlock
                        ? `${prog.nextUnlock.desc}（还差 ${prog.toNextUnlock} 枚邮戳）`
                        : '慢慢送信，山谷会一直记得你。'}
                    </span>
                  </div>
                  <span className="growth-unlock-state">{prog.nextUnlock ? `还需 ${prog.toNextUnlock}` : '圆满'}</span>
                </li>
              ) : null}
            </ul>
            <div className="growth-upcoming">
              <span>成长里程碑：</span>
              {RANKS.map((r, i) => (
                <i key={r.title} className={i <= prog.rankIndex ? 'on' : ''} title={`${r.title} · ${r.min} 枚`}>
                  {r.min}
                </i>
              ))}
              <em>（数字为累计邮戳数，平日每单 1 枚、满日额外 1 枚）</em>
            </div>

            <footer className="book-right-foot">
              <span>
                累计送达 {info?.completed ?? 0} 单 · 满日 {info?.fullDays ?? 0} 次 · 作废 {info?.expired ?? 0} 单 · 游玩{' '}
                {formatPlay(info?.playSeconds ?? 0)}
              </span>
              <span className="book-foot-hint">B / Esc 合上</span>
            </footer>
            <div className="book-ribbon" aria-hidden="true" />
          </section>
        </article>
        <button type="button" className="modal-close-x book-close" onClick={() => api.closeModal()} aria-label="关闭邮戳集">
          ×
        </button>
      </div>
    </div>
  );
}

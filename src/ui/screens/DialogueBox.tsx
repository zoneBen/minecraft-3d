import { getGameApi } from '../../app/bridge';
import { useUIStore } from '../store';

export function DialogueBox(): React.JSX.Element | null {
  const d = useUIStore((s) => s.dialogue);
  const api = getGameApi();
  if (!d) return null;
  const isLast = d.index >= d.lines.length - 1;
  return (
    <div
      className={`dialogue-layer ${d.tone === 'quest' ? 'is-quest' : ''}`}
      onMouseDown={() => api?.advanceDialogue()}
    >
      <div className="dialogue-card" role="dialog" aria-modal="true" aria-label={`${d.speaker} 的对话`}>
        <div className="dialogue-seal" aria-hidden="true">
          {d.speaker.slice(0, 1)}
        </div>
        <div className="dialogue-main">
          <div className="dialogue-head">
            <strong>{d.speaker}</strong>
            <span>{d.role}</span>
          </div>
          <p className="dialogue-text" key={d.index}>
            {d.lines[d.index]}
          </p>
          <div className="dialogue-foot">
            <div className="dialogue-dots" aria-hidden="true">
              {d.lines.map((_, i) => (
                <i key={i} className={i === d.index ? 'on' : i < d.index ? 'past' : ''} />
              ))}
            </div>
            <button
              type="button"
              className="btn dialogue-next"
              onClick={(e) => {
                e.stopPropagation();
                api?.advanceDialogue();
              }}
            >
              {isLast ? '收好' : '继续'}
              <kbd>E</kbd>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

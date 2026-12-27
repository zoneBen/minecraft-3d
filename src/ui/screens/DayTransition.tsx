import { getGameApi } from '../../app/bridge';
import { useUIStore } from '../store';

export function DayTransition(): React.JSX.Element | null {
  const d = useUIStore((s) => s.dayTransition);
  const api = getGameApi();
  if (!d) return null;
  return (
    <div className="day-transition" role="dialog" aria-modal="true" aria-label={`第 ${d.day} 天`} onClick={() => api?.dismissDayTransition()}>
      <div className="day-transition-wind wind-a" aria-hidden="true" />
      <div className="day-transition-wind wind-b" aria-hidden="true" />
      <div className="day-transition-inner" key={d.day}>
        <div className="dt-kicker">风禾邮局 · 新的一天</div>
        <div className="dt-day">
          第 <strong>{d.day}</strong> 天
        </div>
        <div className="dt-date">{d.longDate}</div>
        <div className="dt-line" aria-hidden="true" />
        <p className="dt-text">
          {d.expiredCount > 0
            ? `昨天没送完的 ${d.expiredCount} 张单子收进了抽屉。新的三张邮递单已经放在门廊上。`
            : '晨雾还没散，新的三张邮递单已经放在门廊上了。'}
        </p>
        <p className="dt-hint">点击或按 E 继续</p>
      </div>
    </div>
  );
}

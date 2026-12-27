import { useUIStore } from '../store';

const DIRECTIONS: Array<{ deg: number; label: string; major: boolean }> = [
  { deg: 0, label: '北', major: true },
  { deg: 45, label: '东北', major: false },
  { deg: 90, label: '东', major: true },
  { deg: 135, label: '东南', major: false },
  { deg: 180, label: '南', major: true },
  { deg: 225, label: '西南', major: false },
  { deg: 270, label: '西', major: true },
  { deg: 315, label: '西北', major: false },
];

function relAngle(bearing: number, heading: number): number {
  return ((bearing - heading + 540) % 360) - 180;
}

/** 顶部细长罗盘：方位刻度 + 地标小点 + 当前追踪目标（金色菱形）。 */
export function Compass(): React.JSX.Element {
  const compass = useUIStore((s) => s.compass);
  const { heading, markers } = compass;
  const halfSpan = 82;
  const visibleLandmarks = markers.filter((m) => m.kind === 'landmark' && Math.abs(relAngle(m.bearing, heading)) <= halfSpan);
  const quest = markers.find((m) => m.kind === 'quest');

  const ticks: Array<{ deg: number; major: boolean }> = [];
  for (let d = 0; d < 360; d += 15) ticks.push({ deg: d, major: d % 45 === 0 });

  return (
    <div className="compass" aria-label="罗盘">
      <div className="compass-window">
        <div className="compass-ticks">
          {ticks.map((t) => {
            const rel = relAngle(t.deg, heading);
            if (Math.abs(rel) > halfSpan) return null;
            const x = 50 + (rel / halfSpan) * 50;
            return (
              <span
                key={t.deg}
                className={`compass-tick ${t.major ? 'major' : ''}`}
                style={{ left: `${x}%` }}
              />
            );
          })}
          {DIRECTIONS.map((d) => {
            const rel = relAngle(d.deg, heading);
            if (Math.abs(rel) > halfSpan) return null;
            const x = 50 + (rel / halfSpan) * 50;
            return (
              <span
                key={d.deg}
                className={`compass-dir ${d.major ? 'major' : 'minor'}`}
                style={{ left: `${x}%` }}
              >
                {d.label}
              </span>
            );
          })}
          {visibleLandmarks.map((m) => {
            const rel = relAngle(m.bearing, heading);
            const x = 50 + (rel / halfSpan) * 50;
            return (
              <span
                key={m.id}
                className="compass-landmark"
                style={{ left: `${x}%` }}
                title={`${m.label} · ${Math.round(m.distance)} 米`}
              >
                <i />
                {Math.abs(rel) < 30 ? <em>{m.label}</em> : null}
              </span>
            );
          })}
          {quest
            ? (() => {
                const rel = relAngle(quest.bearing, heading);
                const clamped = Math.max(-halfSpan + 4, Math.min(halfSpan - 4, rel));
                const x = 50 + (clamped / halfSpan) * 50;
                return (
                  <span
                    className="compass-quest"
                    style={{ left: `${x}%` }}
                    title={`${quest.label} · ${Math.round(quest.distance)} 米`}
                  >
                    <i />
                    <em>
                      {quest.label} {Math.round(quest.distance)}m
                    </em>
                  </span>
                );
              })()
            : null}
        </div>
        <div className="compass-center" aria-hidden="true" />
      </div>
    </div>
  );
}

import { formatClock } from '../../core/dayCycle';
import { useUIStore } from '../store';

export function DebugOverlay(): React.JSX.Element | null {
  const show = useUIStore((s) => s.showDebug);
  const debug = useUIStore((s) => s.debug);
  if (!show || !debug) return null;
  return (
    <div className="debug-overlay" aria-hidden="true">
      <div>
        <b>{debug.fps} fps</b> · {debug.ms} ms · draw {debug.calls} · tri {(debug.triangles / 1000).toFixed(0)}k
      </div>
      <div>
        pos {debug.x}, {debug.y}, {debug.z} · {debug.mode} · day {debug.day} {formatClock(debug.minutes)}
      </div>
      <div>{debug.quests}</div>
      <div>{debug.audio}</div>
    </div>
  );
}

import { useEffect } from 'react';
import { useUIStore, type Toast } from '../store';

function ToastItem({ toast }: { toast: Toast }): React.JSX.Element {
  const dismiss = useUIStore((s) => s.dismissToast);
  useEffect(() => {
    const ms = toast.kind === 'hint' ? 4000 : toast.kind === 'unlock' || toast.kind === 'success' ? 3400 : 2700;
    const t = window.setTimeout(() => dismiss(toast.id), ms);
    return () => window.clearTimeout(t);
  }, [toast.id, toast.kind, dismiss]);
  return (
    <button
      type="button"
      className={`toast toast-${toast.kind}`}
      onClick={() => dismiss(toast.id)}
      title="点击关闭"
    >
      <span className="toast-mark" aria-hidden="true">
        {toast.kind === 'hint' ? '笺' : toast.kind === 'unlock' ? '启' : toast.kind === 'success' ? '戳' : '讯'}
      </span>
      <span className="toast-text">{toast.text}</span>
    </button>
  );
}

export function ToastHost(): React.JSX.Element {
  const toasts = useUIStore((s) => s.toasts);
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  );
}

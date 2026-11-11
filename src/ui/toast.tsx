import { useSyncExternalStore } from 'react';
import { getToasts, subscribeToasts } from './toastStore';

/** Renders toast messages created with toast() from ./toastStore. */
export function ToastHost() {
  const list = useSyncExternalStore(subscribeToasts, getToasts, getToasts);
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast glass toast--${t.tone}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

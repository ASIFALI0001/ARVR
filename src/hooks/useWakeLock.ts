import { useEffect } from 'react';

/**
 * Keeps the screen on while `enabled` (Screen Wake Lock API: Chrome on Android,
 * Safari on iOS 16.4+). The lock is dropped by the browser when the page is
 * hidden, so we take it again when the page comes back. If the first request
 * fails (some browsers want a tap first), we retry on the next tap.
 */
export function useWakeLock(enabled = true): void {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let disposed = false;

    const request = async () => {
      if (disposed || document.visibilityState !== 'visible') return;
      if (sentinel && !sentinel.released) return;
      try {
        sentinel = await navigator.wakeLock.request('screen');
        if (disposed) void sentinel.release();
      } catch {
        // Not allowed right now (battery saver, no tap yet…): try again on the next tap.
        window.addEventListener('pointerdown', request, { once: true });
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void request();
    };

    void request();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', request);
      if (sentinel && !sentinel.released) void sentinel.release().catch(() => undefined);
    };
  }, [enabled]);
}

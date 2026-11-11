import { useCallback, useSyncExternalStore } from 'react';

type WebkitDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

function subscribe(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('webkitfullscreenchange', onChange);
  return () => {
    document.removeEventListener('fullscreenchange', onChange);
    document.removeEventListener('webkitfullscreenchange', onChange);
  };
}
const isActive = () => !!(document.fullscreenElement || (document as WebkitDocument).webkitFullscreenElement);

/**
 * Full screen hides the browser bars on Android. iPhone Safari has no
 * Fullscreen API (`supported` is false there): use "Add to Home Screen" instead.
 */
export function useFullscreen() {
  const active = useSyncExternalStore(subscribe, isActive, () => false);
  const root = typeof document === 'undefined' ? null : (document.documentElement as WebkitElement);
  const supported = !!(root && document.fullscreenEnabled !== false && (root.requestFullscreen || root.webkitRequestFullscreen));

  const toggle = useCallback(async () => {
    const doc = document as WebkitDocument;
    const el = document.documentElement as WebkitElement;
    try {
      if (isActive()) {
        await (document.exitFullscreen ?? doc.webkitExitFullscreen)?.call(document);
      } else if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' });
      } else {
        await el.webkitRequestFullscreen?.();
      }
    } catch {
      /* the browser refused (e.g. not from a tap) — nothing to do */
    }
  }, []);

  return { supported, active, toggle };
}

// The page side of AR "Place in Room": one XR store for the app, starting and
// leaving the session, what happens when the phone ends it, gestures, and the
// AR Quick Look export on iPhone.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { XRStore } from '@react-three/xr';
import { Vector3, type Camera, type Group } from 'three';
import { canGoBack, setQuery } from '../../router/router';
import { haptic } from '../../three/interaction';
import { ArGestures } from './gestures';
import { ArPlacement, contentOffset, fitTo, type ArOptions, type ArSize } from './arTypes';

export type ArKind = 'webxr' | 'quicklook';

const FALLBACK_SIZES: ArSize[] = [{ id: 'table', label: 'Table', scale: fitTo(0.4) }];

function errorMessage(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'The camera is blocked for this site. Allow it (lock icon in the address bar → Permissions → Camera), then try again.';
  }
  if (name === 'NotSupportedError') {
    return 'This phone could not start AR. Check that “Google Play Services for AR” is installed and up to date, then try again.';
  }
  return 'AR could not start. Close other apps that use the camera, then try again.';
}

function leaveArMode(): void {
  // The mode picker added a history entry for AR: going back keeps the history clean.
  if (canGoBack()) window.history.back();
  else setQuery({ mode: undefined }, { replace: true });
}

const noSubscribe = () => () => {};

export interface ArController {
  kind: ArKind | null;
  placement: ArPlacement;
  sizes: ArSize[];
  size: ArSize;
  setSize: (id: string) => void;
  /** An AR session is running. */
  active: boolean;
  /** Start can be pressed (the XR library has loaded and is connected to the renderer). */
  ready: boolean;
  onConnected: (connected: boolean) => void;
  /** The page is shown over the camera image (DOM overlay); false in the desktop emulator. */
  overlay: boolean;
  placed: boolean;
  surface: boolean;
  busy: boolean;
  error: string | null;
  notice: string | null;
  /** iPhone: the exported model, ready for an `<a rel="ar">` link. */
  quickLookUrl: string | null;
  start: () => void;
  exit: () => void;
  replace: () => void;
  onSurface: (found: boolean) => void;
  onPlaced: () => void;
  store: XRStore | null;
  pointerHandlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void;
  };
}

/** Only touches on the 3D view itself (not on buttons or cards over it) move the model. */
const onStage = (event: ReactPointerEvent<HTMLDivElement>) => {
  const target = event.target as Element;
  return target.closest('.xr-viewer') != null && target.closest('button, a, input, [role="tab"], .ar-bar, .ar-start, .overlay') == null;
};

export function useArController(kind: ArKind | null, options: ArOptions | undefined, getCamera: () => Camera | null, contentRef: RefObject<Group | null>): ArController {
  const sizes = options?.sizes ?? FALLBACK_SIZES;
  const [sizeId, setSizeId] = useState(sizes[0].id);
  const size = sizes.find((s) => s.id === sizeId) ?? sizes[0];
  const [placement] = useState(() => new ArPlacement(size, options?.facing));
  const [gestures] = useState(() => new ArGestures(placement, getCamera));
  const [placed, setPlaced] = useState(false);
  const [surface, setSurface] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [quickLookUrl, setQuickLookUrl] = useState<string | null>(null);
  const exiting = useRef(false);

  // The XR library loads only when AR is opened.
  const [loadedStore, setLoadedStore] = useState<XRStore | null>(null);
  useEffect(() => {
    if (kind !== 'webxr') return;
    let alive = true;
    void import('./xrStore').then(({ getArStore }) => {
      if (alive) setLoadedStore(getArStore());
    });
    return () => {
      alive = false;
    };
  }, [kind]);
  const store = kind === 'webxr' ? loadedStore : null;
  // AR can start once <XR> is mounted (its code loads separately from the store's).
  const [connected, setConnected] = useState(false);
  const onConnected = useCallback((yes: boolean) => setConnected(yes), []);
  const subscribe = useCallback((listener: () => void) => (store ? store.subscribe(listener) : noSubscribe()), [store]);
  const session = useSyncExternalStore(subscribe, () => store?.getState().session);
  const active = session != null;
  const overlay = !!session?.domOverlayState;

  useEffect(() => placement.setSize(size), [placement, size]);
  useEffect(() => placement.setFacing(options?.facing ?? 'front'), [placement, options?.facing]);
  const fixedFrame = options?.frame?.join(',');
  useEffect(() => {
    if (fixedFrame) placement.setFrame(fixedFrame);
  }, [placement, fixedFrame]);

  // The session can end without us: the user switched apps, the phone needed the camera…
  useEffect(() => {
    if (!store) return;
    return store.subscribe((state, previous) => {
      if (!previous.session || state.session) return;
      placement.reset();
      setPlaced(false);
      setSurface(false);
      if (exiting.current) {
        exiting.current = false;
        leaveArMode();
      } else {
        setNotice('AR stopped (the phone closed the camera, for example when you switched apps). Start it again to continue.');
      }
    });
  }, [store, placement, exiting]);

  // Leaving the screen ends the session.
  useEffect(() => () => void store?.getState().session?.end(), [store]);

  // Every touch is handled as a normal page event (buttons, gestures, taps on 3D parts),
  // so the phone does not also turn it into an XR "select".
  useEffect(() => {
    if (!session) return;
    const root = document.getElementById('root');
    const beforeSelect = (event: Event) => event.preventDefault();
    root?.addEventListener('beforexrselect', beforeSelect);
    return () => root?.removeEventListener('beforexrselect', beforeSelect);
  }, [session]);

  useEffect(() => () => void (quickLookUrl && URL.revokeObjectURL(quickLookUrl)), [quickLookUrl]);

  const start = () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    if (kind === 'quicklook') {
      const root = contentRef.current;
      if (!root) return setBusy(false);
      // The model stands on the origin at the first AR size (Quick Look puts it on the surface).
      const first = sizes[0];
      const scale = first.scale(placement.frame.getSize(new Vector3()));
      const offset = contentOffset({ ...first, rest: first.rest === 'origin' ? 'origin' : 'bottom', lift: 0 }, placement.frame, scale, new Vector3());
      import('./quickLook')
        .then(({ exportUsdz }) => exportUsdz(root, scale, offset))
        .then(
          (url) => {
            setQuickLookUrl(url);
            setBusy(false);
          },
          () => {
            setError('The model could not be prepared for AR. Try again, or go back to 3D.');
            setBusy(false);
          },
        );
      return;
    }
    if (!store) return setBusy(false);
    store.enterAR().then(
      () => setBusy(false),
      (cause: unknown) => {
        setBusy(false);
        setError(errorMessage(cause));
      },
    );
  };

  const exit = () => {
    const current = store?.getState().session;
    if (current) {
      exiting.current = true;
      void current.end();
    } else {
      leaveArMode();
    }
  };

  const replace = () => {
    placement.reset();
    setPlaced(false);
    haptic();
  };

  return {
    kind,
    placement,
    sizes,
    size,
    setSize: (id) => {
      setSizeId(id);
      haptic();
    },
    active,
    ready: kind !== 'webxr' || (store != null && connected),
    onConnected,
    overlay,
    placed,
    surface,
    busy,
    error,
    notice,
    quickLookUrl,
    start,
    exit,
    replace,
    onSurface: setSurface,
    onPlaced: () => {
      setPlaced(true);
      haptic(18);
    },
    store,
    pointerHandlers: {
      onPointerDown: (event) => {
        if (active && onStage(event)) gestures.down(event.pointerId, event.clientX, event.clientY, event.timeStamp);
      },
      onPointerMove: (event) => {
        if (active) gestures.move(event.pointerId, event.clientX, event.clientY);
      },
      onPointerUp: (event) => {
        if (active && gestures.up(event.pointerId, event.clientX, event.clientY, event.timeStamp)) placement.requestPlace();
      },
      onPointerCancel: (event) => gestures.cancel(event.pointerId),
    },
  };
}

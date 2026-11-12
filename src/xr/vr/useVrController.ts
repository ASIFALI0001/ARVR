// The page side of Magic Window and VR: the motion sensor (and the iPhone's question
// before it may be used), Start and Exit, full screen and landscape for Cardboard, touch
// drag and pinch in Magic Window, and the WebXR session on a VR headset.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from 'react';
import type { RootState } from '@react-three/fiber';
import type { XRStore } from '@react-three/xr';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { haptic } from '../../three/interaction';
import { leaveViewMode } from '../viewModes';
import { grabsPointer } from './gaze';
import { motionNeedsPermission, requestMotionPermission, screenAngle, TouchLook, VrCamera, type VrKind } from './vrCamera';

/**
 * Motion data has arrived on this page (or access was allowed): no need to ask again.
 * Android sends the data straight away; iPhone only after "Allow". (Chrome also has the
 * question, but answers it itself, so it is only asked when no data comes.)
 */
let motionWorks = false;

const MOTION_DENIED = 'Motion access is off for this page. Reload the page and choose Allow when your phone asks.';
const NO_SENSOR_MS = 1500;

type WebkitDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
type LockableOrientation = ScreenOrientation & { lock?: (orientation: string) => Promise<void>; unlock?: () => void };

const isFullscreen = () => !!(document.fullscreenElement || (document as WebkitDocument).webkitFullscreenElement);

function lockLandscape(): Promise<void> {
  const orientation = screen.orientation as LockableOrientation | undefined;
  return orientation?.lock ? orientation.lock('landscape').catch(() => undefined) : Promise.resolve();
}

/** Cardboard on Android: full screen, locked sideways. Resolves true when it entered full screen itself. */
function enterFullscreen(): Promise<boolean> {
  if (isFullscreen()) return lockLandscape().then(() => false);
  const el = document.documentElement as WebkitElement;
  const request = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.();
  if (!request) return Promise.resolve(false); // iPhone: no full screen (it asks to turn the phone instead)
  return request.then(
    () => lockLandscape().then(() => true),
    () => false,
  );
}

function leaveFullscreen(entered: boolean): void {
  try {
    (screen.orientation as LockableOrientation | undefined)?.unlock?.();
  } catch {
    /* was not locked */
  }
  if (!entered || !isFullscreen()) return;
  const doc = document as WebkitDocument;
  void (document.exitFullscreen ?? doc.webkitExitFullscreen)?.call(document)?.catch(() => undefined);
}

/** Only touches on the 3D view itself (not on buttons or cards over it) turn the view. */
const onStage = (event: ReactPointerEvent<HTMLDivElement>) => {
  const target = event.target as Element;
  return target.closest('.xr-viewer') != null && target.closest('button, a, input, [role="tab"], .ar-start, .overlay') == null;
};

const noSubscribe = () => () => {};

export interface VrController {
  kind: VrKind | null;
  cam: VrCamera;
  /** Magic Window: always. Cardboard: after Start. Headset: in the VR session. */
  started: boolean;
  /** Cardboard: the side-by-side view (started, phone sideways). */
  stereo: boolean;
  landscape: boolean;
  /** Headset: the VR session is running. */
  session: boolean;
  /** iPhone: motion needs a tap on "Allow motion" first. */
  needsMotion: boolean;
  /** No motion data came (a computer, or the sensor is off): drags turn the view instead. */
  noSensor: boolean;
  busy: boolean;
  /** Headset: Enter VR can be pressed (the XR library has loaded and is connected). */
  ready: boolean;
  error: string | null;
  notice: string | null;
  start: () => void;
  allowMotion: () => void;
  exit: () => void;
  recenter: () => void;
  store: XRStore | null;
  onConnected: (connected: boolean) => void;
  pointerHandlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => void;
  };
}

interface Problem {
  kind: VrKind;
  error?: string;
  notice?: string;
}

export function useVrController(kind: VrKind | null, getRoot: () => RootState | null, ios: boolean): VrController {
  const [cam] = useState(() => new VrCamera());
  const [touch] = useState(() => new TouchLook(cam));
  const [works, setWorks] = useState(motionWorks);
  const [waited, setWaited] = useState(false);
  const [startedKind, setStartedKind] = useState<VrKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const landscape = useMediaQuery('(orientation: landscape)');
  const enteredFullscreen = useRef(false);
  const exiting = useRef(false);

  // Each time a mode is opened it starts from its start card (full screen and motion need a tap).
  const [lastKind, setLastKind] = useState(kind);
  if (kind !== lastKind) {
    setLastKind(kind);
    setStartedKind(null);
  }

  useEffect(() => cam.setKind(kind), [cam, kind]);

  // The motion sensor, while a phone mode is on. (On iPhone the data starts after "Allow".)
  const sensing = kind === 'magic' || kind === 'cardboard';
  useEffect(() => {
    if (!sensing) return;
    let first = true;
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.alpha == null || event.beta == null || event.gamma == null) return;
      cam.setOrientation(event.alpha, event.beta, event.gamma, screenAngle());
      if (first) {
        first = false;
        motionWorks = true;
        setWorks(true);
      }
    };
    window.addEventListener('deviceorientation', onOrientation);
    const timer = window.setTimeout(() => setWaited(true), NO_SENSOR_MS);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation);
      window.clearTimeout(timer);
      cam.stopSensor();
    };
  }, [sensing, cam]);
  // Ask only where it is needed: iPhone (no data before the question), or no data came.
  const [asked, setAsked] = useState(false);
  const canAsk = motionNeedsPermission();
  const mustAsk = canAsk && !works && !asked;

  // Cardboard: full screen and the landscape lock end with the mode.
  const cardboardOn = kind === 'cardboard' && startedKind === 'cardboard';
  useEffect(() => {
    if (!cardboardOn) return;
    return () => {
      leaveFullscreen(enteredFullscreen.current);
      enteredFullscreen.current = false;
    };
  }, [cardboardOn]);

  // Headset: the XR library loads only when VR is opened.
  const [loadedStore, setLoadedStore] = useState<XRStore | null>(null);
  useEffect(() => {
    if (kind !== 'headset') return;
    let alive = true;
    void import('../ar/xrStore').then(({ getVrStore }) => {
      if (alive) setLoadedStore(getVrStore());
    });
    return () => {
      alive = false;
    };
  }, [kind]);
  const store = kind === 'headset' ? loadedStore : null;
  const [connected, setConnected] = useState(false);
  const onConnected = useCallback((yes: boolean) => setConnected(yes), []);
  const subscribe = useCallback((listener: () => void) => (store ? store.subscribe(listener) : noSubscribe()), [store]);
  const session = useSyncExternalStore(subscribe, () => store?.getState().session);

  // The headset can end the session itself (its menu button, taking it off…).
  useEffect(() => {
    if (!store) return;
    return store.subscribe((state, previous) => {
      if (!previous.session || state.session) return;
      if (exiting.current) {
        exiting.current = false;
        leaveViewMode();
      } else {
        setProblem({ kind: 'headset', notice: 'VR ended. Enter it again to go on.' });
      }
    });
  }, [store]);
  // Leaving the screen ends the session.
  useEffect(() => () => void store?.getState().session?.end(), [store]);

  const start = () => {
    setProblem(null);
    if (kind === 'headset') {
      if (!store) return;
      setBusy(true);
      cam.recenter();
      store.enterVR().then(
        () => setBusy(false),
        () => {
          setBusy(false);
          setProblem({ kind: 'headset', error: 'VR could not start. Check the headset, then try again.' });
        },
      );
      return;
    }
    if (kind !== 'cardboard') return;
    // Straight from the tap: the motion question (iPhone) and full screen + landscape (Android).
    const permission = mustAsk ? requestMotionPermission() : Promise.resolve(true);
    const fullscreen = enterFullscreen();
    setBusy(true);
    void Promise.all([permission, fullscreen]).then(([ok, entered]) => {
      setBusy(false);
      if (mustAsk && ok) setAsked(true);
      if (!ok) {
        leaveFullscreen(entered);
        setProblem({ kind: 'cardboard', error: MOTION_DENIED });
        return;
      }
      enteredFullscreen.current = entered;
      cam.recenter();
      setStartedKind('cardboard');
      haptic();
    });
  };

  const allowMotion = () => {
    setProblem(null);
    void requestMotionPermission().then((ok) => {
      if (ok) setAsked(true);
      else setProblem({ kind: 'magic', error: MOTION_DENIED });
    });
  };

  const exit = useCallback(() => {
    const current = store?.getState().session;
    if (current) {
      exiting.current = true;
      void current.end();
      return;
    }
    leaveViewMode();
  }, [store]);

  const recenter = useCallback(() => {
    cam.recenter();
    haptic();
  }, [cam]);

  const ownProblem = problem?.kind === kind ? problem : null;
  return {
    kind,
    cam,
    started: kind === 'magic' || cardboardOn || (kind === 'headset' && session != null),
    stereo: cardboardOn && landscape,
    landscape,
    session: session != null,
    // iPhone: ask at once. Elsewhere only when no data came (Chrome answers by itself).
    needsMotion: kind === 'magic' && mustAsk && (ios || waited),
    noSensor: sensing && waited && !works && !mustAsk,
    busy,
    ready: kind !== 'headset' || (store != null && connected),
    error: ownProblem?.error ?? null,
    notice: ownProblem?.notice ?? null,
    start,
    allowMotion,
    exit,
    recenter,
    store,
    onConnected,
    pointerHandlers: {
      onPointerDown: (event) => {
        if (kind !== 'magic' || !onStage(event)) return;
        // A touch on something that drags itself (the Moon) does not turn the view.
        const root = getRoot();
        if (root && grabsPointer(root, event.clientX, event.clientY)) return;
        touch.down(event.pointerId, event.clientX, event.clientY, event.currentTarget.clientWidth, event.currentTarget.clientHeight);
      },
      onPointerMove: (event) => {
        if (kind === 'magic') touch.move(event.pointerId, event.clientX, event.clientY);
      },
      onPointerUp: (event) => touch.up(event.pointerId),
      onPointerCancel: (event) => touch.up(event.pointerId),
    },
  };
}

// One 3D viewer for every module, with all view modes: 3D, Magic Window (motion sensor),
// AR "Place in Room" (WebXR on Android, AR Quick Look on iPhone), AR Marker (camera +
// printed card) and VR (Cardboard on phones, WebXR on a headset). Each screen gets every
// mode from the same code.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree, type CanvasProps, type RootState } from '@react-three/fiber';
import { AdaptiveDpr, PerformanceMonitor, useProgress } from '@react-three/drei';
import type { Group, PerspectiveCamera } from 'three';
import { stepQuality, useQuality } from '../three/quality';
import { usePageVisible } from '../hooks/usePageVisible';
import { useRoute } from '../router/router';
import { Button } from '../ui/controls';
import { useModuleContext } from '../ui/moduleContext';
import { getViewInsets } from '../ui/viewInsets';
import { ArLayer } from './ar/ArLayer';
import { ArStage } from './ar/ArStage';
import type { ArOptions, ArSize } from './ar/arTypes';
import { useArController, type ArKind } from './ar/useArController';
import { useDeviceCapabilities } from './capabilities';
import { MarkerCamera } from './marker/MarkerCamera';
import { MarkerLayer } from './marker/MarkerLayer';
import type { MarkerId } from './marker/markers';
import { useMarkerController } from './marker/useMarkerController';
import { hasHeadsetVr } from './viewModes';
import { useVrController } from './vr/useVrController';
import type { VrKind } from './vr/vrCamera';
import { VrContext, type VrContextValue } from './vr/vrContext';
import { VrLayer } from './vr/VrLayer';
import { VrRig } from './vr/VrRig';

/** The WebXR parts of AR and headset VR, loaded only when they are opened. */
const ArXr = lazy(() => import('./ar/ArXr'));
const VrXr = lazy(() => import('./vr/VrXr'));

export interface XRViewerProps {
  /** The scene (lights, models, controls). */
  children: ReactNode;
  camera?: CanvasProps['camera'];
  /** Extra renderer options; antialias and power preference come from the quality tier. */
  gl?: { localClippingEnabled?: boolean; alpha?: boolean };
  onPointerMissed?: CanvasProps['onPointerMissed'];
  /** CSS colour behind the canvas while it loads. */
  background?: string;
  /** AR "Place in Room" for this screen (sizes to choose from…); without it the screen has no AR. */
  ar?: ArOptions;
  /** AR Marker: the printed card that shows this screen (its sizes are in card widths). */
  marker?: { card: MarkerId; sizes?: ArSize[]; facing?: 'front' | 'left' };
}

const IGNORE_DECLINE_MS = 4000; // first seconds include shader compiles and texture uploads

export function XRViewer({ children, camera, gl, onPointerMissed, background = '#000', ar, marker }: XRViewerProps) {
  const quality = useQuality();
  const visible = usePageVisible();
  const { query } = useRoute();
  const caps = useDeviceCapabilities();
  const { setArSupported, setMarkerSupported, setArLook, setRecenter } = useModuleContext();
  const mode = query.get('mode');
  const wantsAr = ar != null && mode === 'ar-place';
  const wantsMarker = marker != null && mode === 'ar-marker' && caps.camera;
  const vrKind: VrKind | null = mode === 'magic' ? 'magic' : mode === 'cardboard' ? (hasHeadsetVr(caps) ? 'headset' : 'cardboard') : null;
  const arKind: ArKind | null = !wantsAr ? null : caps.webxrAR ? 'webxr' : caps.quickLook ? 'quicklook' : null;
  const getState = useRef<RootState['get'] | null>(null);
  const contentRef = useRef<Group>(null);
  const getCamera = useCallback(() => getState.current?.().camera ?? null, []);
  const arc = useArController(arKind, ar, getCamera, contentRef);
  const videoRef = useRef<HTMLVideoElement>(null);
  const getVideo = useCallback(() => videoRef.current, []);
  const markers = useMarkerController(wantsMarker ? marker.card : null, getVideo, marker?.sizes, marker?.facing);
  const getRoot = useCallback(() => getState.current?.() ?? null, []);
  const vr = useVrController(vrKind, getRoot, caps.isIOS);
  const inAr = arc.active;
  const onCard = markers.active;
  const inHeadset = vr.kind === 'headset' && vr.session;
  const arMode = inAr ? 'place' : onCard ? 'marker' : inHeadset ? 'vr' : null;
  const vrCam = vr.cam;
  const vrContext = useMemo<VrContextValue>(
    () => ({ kind: vr.kind, setView: (view) => vrCam.setView(view), clearView: (view) => vrCam.clearView(view) }),
    [vr.kind, vrCam],
  );

  const hasAr = ar != null;
  const hasMarker = marker != null;
  useEffect(() => setArSupported(hasAr), [setArSupported, hasAr]);
  useEffect(() => setMarkerSupported(hasMarker), [setMarkerSupported, hasMarker]);
  useEffect(() => setArLook(inAr ? (arc.overlay ? 'overlay' : 'ui') : onCard ? 'marker' : vr.stereo ? 'vr' : 'none'), [setArLook, inAr, onCard, arc.overlay, vr.stereo]);
  useEffect(() => () => setArLook('none'), [setArLook]);
  // Magic Window: a Recenter button in the top bar.
  const recenter = vr.kind === 'magic' ? vr.recenter : null;
  useEffect(() => setRecenter(recenter), [setRecenter, recenter]);
  useEffect(() => () => setRecenter(null), [setRecenter]);
  // In AR, taps reach the 3D parts only once the model is there (placed, or its card is seen).
  const sceneTaps = arMode === 'place' ? arc.placed : arMode === 'marker' ? markers.tracked : true;
  useEffect(() => getState.current?.().setEvents({ enabled: sceneTaps }), [sceneTaps]);
  // QA: ?fps in the address shows the frame rate (Cardboard should stay at 45 or more).
  const [showFps] = useState(() => new URLSearchParams(window.location.search).has('fps'));
  // Antialias can only be chosen when the WebGL context is created.
  const [antialias] = useState(quality.antialias);
  const [canvasKey, setCanvasKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const detach = useRef<(() => void) | null>(null);
  const createdAt = useRef(0);

  // Remove context-loss listeners from the old canvas when it is replaced/unmounted.
  useEffect(
    () => () => {
      detach.current?.();
      detach.current = null;
    },
    [canvasKey],
  );

  const onCreated = useCallback((state: RootState) => {
    createdAt.current = performance.now();
    getState.current = state.get;
    const canvas = state.gl.domElement;
    const onLost = (event: Event) => {
      event.preventDefault(); // allow the browser to restore the context
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
      setCanvasKey((key) => key + 1); // rebuild the scene on a fresh canvas
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    detach.current = () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
    };
  }, []);

  const onDecline = useCallback(() => {
    if (performance.now() - createdAt.current > IGNORE_DECLINE_MS) stepQuality(-1);
  }, []);
  const onIncline = useCallback(() => stepQuality(1), []);

  return (
    <div className="xr-viewer" style={{ background }} {...(vr.kind === 'magic' ? vr.pointerHandlers : arc.pointerHandlers)}>
      {/* AR Marker: the camera image, behind the see-through 3D canvas. */}
      {wantsMarker && <video ref={videoRef} className="marker-video" playsInline muted />}
      <Canvas
        key={canvasKey}
        dpr={quality.dpr}
        camera={camera}
        gl={{ antialias, powerPreference: 'high-performance', ...gl }}
        performance={{ min: 0.6 }}
        frameloop={visible || inAr || inHeadset ? 'always' : 'never'}
        onPointerMissed={onPointerMissed}
        onCreated={onCreated}
      >
        {/* Resolution and the camera's view offset belong to the phone's screen; an XR session sets its own. */}
        {!inAr && !inHeadset && <PerformanceMonitor onDecline={onDecline} onIncline={onIncline} flipflops={4} onFallback={onDecline} />}
        {!inAr && !inHeadset && <AdaptiveDpr />}
        {!arMode && vr.kind !== 'cardboard' && <ViewOffsetRig />}
        {onCard && <MarkerCamera projection={markers.projection} />}
        <ShotCamera />
        <VrContext.Provider value={vrContext}>
          <ArStage mode={arMode} placement={arc.placement} marker={markers.pose} size={arMode === 'marker' ? markers.size : arc.size} contentRef={contentRef} vrMatrix={vrCam.headsetMatrix}>
            <Suspense fallback={null}>{children}</Suspense>
          </ArStage>
        </VrContext.Provider>
        {vr.kind && <VrRig kind={vr.kind} cam={vrCam} stereo={vr.stereo} session={vr.session} onExit={vr.exit} />}
        {arc.store && (
          <Suspense fallback={null}>
            <ArXr store={arc.store} onConnected={arc.onConnected} placement={arc.placement} placed={arc.placed} onSurface={arc.onSurface} onPlaced={arc.onPlaced} />
          </Suspense>
        )}
        {vr.store && (
          <Suspense fallback={null}>
            <VrXr store={vr.store} onConnected={vr.onConnected} />
          </Suspense>
        )}
      </Canvas>
      <SceneProgress />
      {wantsAr && <ArLayer ar={arc} />}
      {wantsMarker && <MarkerLayer marker={markers} />}
      {vr.kind && <VrLayer vr={vr} />}
      {showFps && <FpsMeter />}
      {contextLost && (
        <div className="overlay" role="alert">
          <div className="overlay__card glass">
            <h2>3D view paused</h2>
            <p>The phone reset its graphics (this can happen when memory is low).</p>
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                setContextLost(false);
                setCanvasKey((key) => key + 1);
              }}
            >
              Restart 3D view
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Shifts the camera's projection centre into the part of the screen that is
 * not covered by the top bar or a bottom sheet (eased, so it never jumps).
 * Picking stays correct because raycasting uses the same projection.
 */
function ViewOffsetRig() {
  const offset = useRef({ x: 0, y: 0 });
  const get = useThree((state) => state.get);

  useFrame(({ camera, size }) => {
    const cam = camera as PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    const insets = getViewInsets();
    const targetX = insets.right / 2; // content moves left of a right-docked sheet
    const targetY = (insets.bottom - insets.top) / 2; // content moves up above a bottom sheet
    const o = offset.current;
    if (Math.abs(targetX - o.x) < 0.5 && Math.abs(targetY - o.y) < 0.5) {
      if (o.x === targetX && o.y === targetY) return;
      o.x = targetX;
      o.y = targetY;
    } else {
      o.x += (targetX - o.x) * 0.15;
      o.y += (targetY - o.y) * 0.15;
    }
    if (Math.abs(o.x) < 0.5 && Math.abs(o.y) < 0.5) {
      if (cam.view?.enabled) cam.clearViewOffset();
      return;
    }
    cam.setViewOffset(size.width, size.height, o.x, o.y, size.width, size.height);
  });

  useEffect(
    () => () => {
      const cam = get().camera as PerspectiveCamera;
      if (cam.isPerspectiveCamera) cam.clearViewOffset();
    },
    [get],
  );
  return null;
}

interface AnyControls {
  setLookAt?: (px: number, py: number, pz: number, tx: number, ty: number, tz: number, animate: boolean) => unknown;
  target?: { set: (x: number, y: number, z: number) => unknown };
  update?: () => unknown;
}

/** `?cam=px,py,pz,tx,ty,tz` in the URL places the camera (used for the card thumbnails). */
function ShotCamera() {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const raw = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('cam');
    if (!raw) return;
    const [px, py, pz, tx = 0, ty = 0, tz = 0] = raw.split(',').map(Number);
    const id = window.setTimeout(() => {
      const { camera, controls } = get();
      const c = controls as AnyControls | null;
      if (c?.setLookAt) {
        void c.setLookAt(px, py, pz, tx, ty, tz, false);
        return;
      }
      camera.position.set(px, py, pz);
      if (c?.target) {
        c.target.set(tx, ty, tz);
        c.update?.();
      } else camera.lookAt(tx, ty, tz);
    }, 900); // after the screen has placed its own camera
    return () => window.clearTimeout(id);
  }, [get]);
  return null;
}

/** Frames per second, measured once a second (QA, with ?fps). */
function FpsMeter() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let id = 0;
    const tick = (now: number) => {
      frames += 1;
      if (now - last >= 1000) {
        if (ref.current) ref.current.textContent = `${Math.round((frames * 1000) / (now - last))} fps`;
        frames = 0;
        last = now;
      }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return <div ref={ref} className="fps-meter" aria-hidden="true" />;
}

/** Progress bar while textures and models download. */
function SceneProgress() {
  const { active, progress } = useProgress();
  return (
    <div className={['scene-progress', 'glass', active && 'is-active'].filter(Boolean).join(' ')} aria-hidden={!active}>
      Loading 3D… {Math.round(progress)}%
      <div className="progress">
        <div className="progress__bar" style={{ transform: `scaleX(${progress / 100})` }} />
      </div>
    </div>
  );
}

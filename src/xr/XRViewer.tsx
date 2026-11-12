// One 3D viewer for every module: the 3D mode, AR "Place in Room" (WebXR on Android,
// AR Quick Look on iPhone) and AR Marker (camera + printed card). Later phases add
// Magic Window and Cardboard here, so each module gets all view modes from the same code.
import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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

/** The WebXR part of AR, loaded only when AR is opened. */
const ArXr = lazy(() => import('./ar/ArXr'));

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
  const { setArSupported, setMarkerSupported, setArLook } = useModuleContext();
  const wantsAr = ar != null && query.get('mode') === 'ar-place';
  const wantsMarker = marker != null && query.get('mode') === 'ar-marker' && caps.camera;
  const arKind: ArKind | null = !wantsAr ? null : caps.webxrAR ? 'webxr' : caps.quickLook ? 'quicklook' : null;
  const getState = useRef<RootState['get'] | null>(null);
  const contentRef = useRef<Group>(null);
  const getCamera = useCallback(() => getState.current?.().camera ?? null, []);
  const arc = useArController(arKind, ar, getCamera, contentRef);
  const videoRef = useRef<HTMLVideoElement>(null);
  const getVideo = useCallback(() => videoRef.current, []);
  const markers = useMarkerController(wantsMarker ? marker.card : null, getVideo, marker?.sizes, marker?.facing);
  const inAr = arc.active;
  const onCard = markers.active;
  const arMode = inAr ? 'place' : onCard ? 'marker' : null;

  const hasAr = ar != null;
  const hasMarker = marker != null;
  useEffect(() => setArSupported(hasAr), [setArSupported, hasAr]);
  useEffect(() => setMarkerSupported(hasMarker), [setMarkerSupported, hasMarker]);
  useEffect(() => setArLook(inAr ? (arc.overlay ? 'overlay' : 'ui') : onCard ? 'marker' : 'none'), [setArLook, inAr, onCard, arc.overlay]);
  useEffect(() => () => setArLook('none'), [setArLook]);
  // In AR, taps reach the 3D parts only once the model is there (placed, or its card is seen).
  const sceneTaps = arMode === 'place' ? arc.placed : arMode === 'marker' ? markers.tracked : true;
  useEffect(() => getState.current?.().setEvents({ enabled: sceneTaps }), [sceneTaps]);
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
    <div className="xr-viewer" style={{ background }} {...arc.pointerHandlers}>
      {/* AR Marker: the camera image, behind the see-through 3D canvas. */}
      {wantsMarker && <video ref={videoRef} className="marker-video" playsInline muted />}
      <Canvas
        key={canvasKey}
        dpr={quality.dpr}
        camera={camera}
        gl={{ antialias, powerPreference: 'high-performance', ...gl }}
        performance={{ min: 0.6 }}
        frameloop={visible || inAr ? 'always' : 'never'}
        onPointerMissed={onPointerMissed}
        onCreated={onCreated}
      >
        {/* Resolution and the camera's view offset belong to the 3D view; an AR session sets its own. */}
        {!inAr && <PerformanceMonitor onDecline={onDecline} onIncline={onIncline} flipflops={4} onFallback={onDecline} />}
        {!inAr && <AdaptiveDpr />}
        {!arMode && <ViewOffsetRig />}
        {onCard && <MarkerCamera projection={markers.projection} />}
        <ShotCamera />
        <ArStage mode={arMode} placement={arc.placement} marker={markers.pose} size={arMode === 'marker' ? markers.size : arc.size} contentRef={contentRef}>
          <Suspense fallback={null}>{children}</Suspense>
        </ArStage>
        {arc.store && (
          <Suspense fallback={null}>
            <ArXr store={arc.store} onConnected={arc.onConnected} placement={arc.placement} placed={arc.placed} onSurface={arc.onSurface} onPlaced={arc.onPlaced} />
          </Suspense>
        )}
      </Canvas>
      <SceneProgress />
      {wantsAr && <ArLayer ar={arc} />}
      {wantsMarker && <MarkerLayer marker={markers} />}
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

// One 3D viewer for every module. Today it provides the 3D mode; later phases
// add Magic Window, Cardboard, AR Place and AR Marker here, so each module gets
// all view modes from the same code.
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree, type CanvasProps, type RootState } from '@react-three/fiber';
import { AdaptiveDpr, PerformanceMonitor, useProgress } from '@react-three/drei';
import type { PerspectiveCamera } from 'three';
import { stepQuality, useQuality } from '../three/quality';
import { usePageVisible } from '../hooks/usePageVisible';
import { Button } from '../ui/controls';
import { getViewInsets } from '../ui/viewInsets';

export interface XRViewerProps {
  /** The scene (lights, models, controls). */
  children: ReactNode;
  camera?: CanvasProps['camera'];
  /** Extra renderer options; antialias and power preference come from the quality tier. */
  gl?: { localClippingEnabled?: boolean; alpha?: boolean };
  onPointerMissed?: CanvasProps['onPointerMissed'];
  /** CSS colour behind the canvas while it loads. */
  background?: string;
}

const IGNORE_DECLINE_MS = 4000; // first seconds include shader compiles and texture uploads

export function XRViewer({ children, camera, gl, onPointerMissed, background = '#000' }: XRViewerProps) {
  const quality = useQuality();
  const visible = usePageVisible();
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
    <div className="xr-viewer" style={{ background }}>
      <Canvas
        key={canvasKey}
        dpr={quality.dpr}
        camera={camera}
        gl={{ antialias, powerPreference: 'high-performance', ...gl }}
        performance={{ min: 0.6 }}
        frameloop={visible ? 'always' : 'never'}
        onPointerMissed={onPointerMissed}
        onCreated={onCreated}
      >
        <PerformanceMonitor onDecline={onDecline} onIncline={onIncline} flipflops={4} onFallback={onDecline} />
        <AdaptiveDpr />
        <ViewOffsetRig />
        <ShotCamera />
        <Suspense fallback={null}>{children}</Suspense>
      </Canvas>
      <SceneProgress />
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

// The 3D side of AR "Place in Room". Wraps every screen's scene: outside a
// session it changes nothing; in a session it hides the scene until it is
// placed, then stands it on the real surface (scaled, turned towards you, with
// a short drop-in and a soft shadow), and shows a reticle while you look for a
// surface. Hit tests and anchors (Android WebXR) run in ArXr.tsx, loaded only in AR.
import { useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Vector3, type Group, type Mesh, type MeshBasicMaterial } from 'three';
import { ArContext, contentOffset, useAr, type ArContextValue, type ArPlacement, type ArSize } from './arTypes';

const noRaycast = () => {};
const DROP_MS = 520;
const DROP_HEIGHT = 0.12; // metres
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

interface ArStageProps {
  placement: ArPlacement;
  size: ArSize;
  /** An AR session is running (the room is behind the scene). */
  active: boolean;
  /** The scene's content group (also used to export it for AR Quick Look). */
  contentRef: RefObject<Group | null>;
  children: ReactNode;
}

export function ArStage({ placement, size, active, contentRef, children }: ArStageProps) {
  const placeRef = useRef<Group>(null);
  const dropRef = useRef<Group>(null);
  const atRest = useRef(false);

  const context = useMemo<ArContextValue>(
    () => ({ active, labelScale: active ? (size.labelScale ?? 1) : 1, reportFrame: (box) => placement.setFrame(box) }),
    [active, size, placement],
  );

  useFrame(({ camera }) => {
    const place = placeRef.current;
    const drop = dropRef.current;
    const content = contentRef.current;
    if (!place || !drop || !content) return;
    // three updates the AR camera's projection but not its inverse, which taps need.
    if (active) camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    if (!active) {
      // Outside AR the scene is untouched (set once).
      if (atRest.current) return;
      place.matrix.identity();
      place.matrixWorldNeedsUpdate = true;
      place.visible = true;
      drop.position.set(0, 0, 0);
      drop.scale.setScalar(1);
      content.position.set(0, 0, 0);
      content.scale.setScalar(1);
      atRest.current = true;
      return;
    }
    atRest.current = false;
    place.visible = placement.placed;
    if (!placement.placed) return;

    placement.pose(place.matrix);
    place.matrixWorldNeedsUpdate = true;
    const t = Math.min(1, (performance.now() - placement.placedAt) / DROP_MS);
    drop.position.y = (1 - easeOutCubic(t)) * DROP_HEIGHT;
    drop.scale.setScalar(0.86 + 0.14 * easeOutBack(t));

    // Content: model units → metres, resting on the surface point.
    const s = placement.contentScale();
    content.scale.setScalar(s);
    contentOffset(placement.size, placement.frame, s, content.position);
  });

  return (
    <ArContext.Provider value={context}>
      <group ref={placeRef} matrixAutoUpdate={false}>
        {active && size.shadow !== false && <ShadowBlob placement={placement} />}
        <group ref={dropRef}>
          <group ref={contentRef}>{children}</group>
        </group>
      </group>
      {active && <Reticle placement={placement} />}
    </ArContext.Provider>
  );
}

/** Hides its children in an AR session (e.g. a starfield or the 3D camera controls). */
export function HideInAr({ children }: { children: ReactNode }) {
  const { active } = useAr();
  return active ? null : <>{children}</>;
}

// ---------------------------------------------------------------- reticle + shadow

/** A ring lying on the surface, with a soft pulse, until the model is placed. */
function Reticle({ placement }: { placement: ArPlacement }) {
  const ref = useRef<Group>(null);
  const pulseRef = useRef<Mesh>(null);
  const pulseMaterialRef = useRef<MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const group = ref.current;
    if (!group) return;
    group.visible = !placement.placed && placement.hasSurface;
    if (!group.visible) return;
    group.matrix.copy(placement.surface);
    group.matrixWorldNeedsUpdate = true;
    const t = (clock.elapsedTime % 1.6) / 1.6;
    pulseRef.current?.scale.setScalar(1 + 0.8 * t);
    if (pulseMaterialRef.current) pulseMaterialRef.current.opacity = 0.6 * (1 - t);
  });
  return (
    <group ref={ref} matrixAutoUpdate={false} visible={false}>
      <group rotation-x={-Math.PI / 2}>
        <mesh raycast={noRaycast} renderOrder={60}>
          <ringGeometry args={[0.07, 0.084, 64]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.95} depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh raycast={noRaycast} renderOrder={60}>
          <circleGeometry args={[0.009, 24]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh ref={pulseRef} raycast={noRaycast} renderOrder={59}>
          <ringGeometry args={[0.07, 0.077, 64]} />
          <meshBasicMaterial ref={pulseMaterialRef} color="#ffffff" transparent opacity={0.6} depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

let shadowTexture: CanvasTexture | null = null;
/** A soft round shadow (radial gradient), made once. */
function getShadowTexture(): CanvasTexture {
  if (shadowTexture) return shadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0,0,0,0.55)');
    gradient.addColorStop(0.55, 'rgba(0,0,0,0.25)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  shadowTexture = new CanvasTexture(canvas);
  return shadowTexture;
}

/** Contact shadow on the surface under the model, sized to its footprint. */
function ShadowBlob({ placement }: { placement: ArPlacement }) {
  const ref = useRef<Mesh>(null);
  const texture = useMemo(() => getShadowTexture(), []);
  const size = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const s = placement.contentScale();
    placement.frame.getSize(size);
    mesh.scale.set(Math.max(0.06, size.x * s * 0.9), Math.max(0.06, size.z * s * 0.9), 1);
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position-y={0.002} raycast={noRaycast} renderOrder={-1}>
      <planeGeometry />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

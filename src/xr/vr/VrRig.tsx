// The 3D side of Magic Window and VR (next to the scene, not around it):
// - Magic Window and Cardboard: the motion sensor turns the camera, from the screen's viewpoint.
// - Cardboard: side-by-side stereo, a gaze cursor that selects after a steady look, and the
//   3D menu and info card (the page is hidden in the viewer).
// - Headset: aligns the scene with your head; the menu and card are pointed at with the controllers.
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type RootState } from '@react-three/fiber';
import { DoubleSide, Raycaster, RingGeometry, Vector2, Vector3, type Group, type Mesh, type PerspectiveCamera } from 'three';
import { StereoEffect } from 'three/examples/jsm/effects/StereoEffect.js';
import { haptic } from '../../three/interaction';
import { setStereoQuality } from '../../three/quality';
import { getViewInsets } from '../../ui/viewInsets';
import { Dwell, fireClick, fireHover, intersectInteractive, targetOf } from './gaze';
import { CARDBOARD_FOV, type VrCamera, type VrKind } from './vrCamera';
import { VrInfoCard, VrMenu } from './VrPanels';

interface VrRigProps {
  kind: VrKind;
  cam: VrCamera;
  /** Cardboard: the side-by-side view is on. */
  stereo: boolean;
  /** Headset: the VR session is running. */
  session: boolean;
  onExit: () => void;
}

export function VrRig({ kind, cam, stereo, session, onExit }: VrRigProps) {
  const get = useThree((state) => state.get);

  // When the mode ends, the 3D camera is back where it was.
  useLayoutEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    const position = camera.position.clone();
    const quaternion = camera.quaternion.clone();
    cam.begin(camera);
    return () => {
      camera.position.copy(position);
      camera.quaternion.copy(quaternion);
      camera.updateMatrixWorld();
    };
  }, [get, cam]);

  // On the phone the motion sensor turns the camera (first thing each frame, so labels and billboards follow).
  useFrame((state, delta) => {
    if (kind === 'headset') return;
    cam.update(state.camera as PerspectiveCamera, Math.min(0.1, delta), () => fieldOfView(state, stereo));
  }, -1);

  const panels = stereo || (kind === 'headset' && session);
  return (
    <>
      {kind === 'magic' && <MagicFov />}
      {stereo && <Stereo cam={cam} />}
      {stereo && <Gaze cam={cam} />}
      {kind === 'headset' && session && <HeadsetAlign cam={cam} />}
      {/* 3D text waits for its font: without a boundary here the whole canvas would wait (and be rebuilt). */}
      {panels && (
        <Suspense fallback={null}>
          <VrMenu cam={cam} onExit={onExit} />
        </Suspense>
      )}
      {panels && (
        <Suspense fallback={null}>
          <VrInfoCard cam={cam} />
        </Suspense>
      )}
    </>
  );
}

/** Tangents of half the field of view that the viewpoint frames its model in. */
function fieldOfView({ camera, size }: RootState, stereo: boolean) {
  const cam = camera as PerspectiveCamera;
  const tanV = Math.tan((cam.fov * Math.PI) / 360);
  if (stereo) return { tanV, tanH: (tanV * size.width) / 2 / Math.max(1, size.height) };
  // Magic Window: the part of the screen not covered by bars and sheets, as in 3D.
  const insets = getViewInsets();
  const freeH = Math.max(160, size.height - insets.top - insets.bottom);
  const freeW = Math.max(160, size.width - insets.right);
  return { tanV: (tanV * freeH) / Math.max(1, size.height), tanH: (tanV * cam.aspect * freeW) / Math.max(1, size.width) };
}

/** Magic Window: about 40° across the narrow side of the screen (the 3D views of organs are much narrower). */
const MAGIC_NARROW_SIDE = (40 * Math.PI) / 180;

/**
 * Magic Window: a wider view than the 3D screens use, so the model stays in sight while you
 * turn and tilt the phone (the viewpoint moves closer, so it looks the same size).
 */
function MagicFov() {
  const get = useThree((state) => state.get);
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  useLayoutEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    const { fov } = camera;
    camera.fov = (2 * Math.atan(Math.tan(MAGIC_NARROW_SIDE / 2) / Math.min(1, aspect)) * 180) / Math.PI;
    camera.updateProjectionMatrix();
    return () => {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    };
  }, [get, aspect]);
  return null;
}

const EYE_SEPARATION = 0.064; // metres

/** Cardboard: one view per eye, side by side. */
function Stereo({ cam }: { cam: VrCamera }) {
  const get = useThree((state) => state.get);
  const gl = useThree((state) => state.gl);
  const effect = useMemo(() => new StereoEffect(gl), [gl]);

  // A wide field of view (like the viewer's lenses), parallel eyes, and one quality tier
  // lower while both views are drawn.
  useLayoutEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    const { fov, focus } = camera;
    camera.fov = CARDBOARD_FOV;
    camera.focus = 1e6;
    camera.updateProjectionMatrix();
    setStereoQuality(true);
    return () => {
      camera.fov = fov;
      camera.focus = focus;
      camera.updateProjectionMatrix();
      setStereoQuality(false);
      // The stereo pass leaves the drawing area on the right eye's half.
      const { gl, size } = get();
      gl.setViewport(0, 0, size.width, size.height);
    };
  }, [get]);

  useFrame(({ scene, camera }) => {
    effect.setEyeSeparation(EYE_SEPARATION * cam.unit());
    effect.render(scene, camera);
  }, 1);
  return null;
}

const DWELL_MS = 1500;
const RING_SEGMENTS = 48;
const CURSOR_ORDER = 950;
const CENTRE = new Vector2(0, 0);
const noRaycast = () => {};
const flat = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false } as const;

/** Cardboard: a dot in the middle of the view; on something you can select, a ring fills in 1.5 s, then it is selected. */
function Gaze({ cam }: { cam: VrCamera }) {
  const cursorRef = useRef<Group>(null);
  const ringRef = useRef<Group>(null);
  const raycaster = useMemo(() => new Raycaster(), []);
  const dwell = useMemo(() => new Dwell(DWELL_MS), []);
  const eye = useMemo(() => new Vector3(), []);
  const dir = useMemo(() => new Vector3(), []);
  const fillRef = useRef<Mesh>(null);
  const fill = useMemo(() => new RingGeometry(0.02, 0.026, RING_SEGMENTS, 1, Math.PI / 2, -Math.PI * 2), []);
  useEffect(() => () => fill.dispose(), [fill]);

  useFrame((state) => {
    const cursor = cursorRef.current;
    const ring = ringRef.current;
    if (!cursor || !ring) return;
    const { camera } = state;
    raycaster.setFromCamera(CENTRE, camera);
    const hits = intersectInteractive(state, raycaster);
    const target = targetOf(hits);
    camera.getWorldPosition(eye);
    camera.getWorldDirection(dir);
    const step = dwell.update(target, dir, performance.now());
    if (step.changed) {
      if (step.previous) fireHover(state, raycaster, step.previous, 'onPointerOut');
      if (target) fireHover(state, raycaster, target, 'onPointerOver');
    }
    if (step.fire) {
      haptic(15);
      fireClick(state, raycaster, hits);
    }
    // On what you look at, so both eyes agree on its depth; the same size on screen at any distance.
    const distance = hits.length ? Math.max(camera.near * 2, hits[0].distance * 0.97) : 2 * cam.unit();
    cursor.position.copy(eye).addScaledVector(dir, distance);
    cursor.quaternion.copy(camera.quaternion);
    cursor.scale.setScalar(distance);
    ring.visible = target != null;
    fillRef.current?.geometry.setDrawRange(0, Math.round(step.progress * RING_SEGMENTS) * 6);
  });

  return (
    <group ref={cursorRef}>
      <mesh renderOrder={CURSOR_ORDER} raycast={noRaycast}>
        <ringGeometry args={[0.006, 0.0085, 32]} />
        <meshBasicMaterial color="#000000" opacity={0.45} {...flat} />
      </mesh>
      <mesh renderOrder={CURSOR_ORDER + 1} raycast={noRaycast}>
        <circleGeometry args={[0.006, 32]} />
        <meshBasicMaterial color="#ffffff" {...flat} />
      </mesh>
      <group ref={ringRef} visible={false}>
        <mesh renderOrder={CURSOR_ORDER} raycast={noRaycast}>
          <ringGeometry args={[0.02, 0.026, RING_SEGMENTS]} />
          <meshBasicMaterial color="#ffffff" opacity={0.28} {...flat} />
        </mesh>
        <mesh ref={fillRef} geometry={fill} renderOrder={CURSOR_ORDER + 1} raycast={noRaycast}>
          <meshBasicMaterial color="#ffffff" side={DoubleSide} {...flat} />
        </mesh>
      </group>
    </group>
  );
}

/** Headset: at the start (and on Recenter) the screen's viewpoint is put at your eyes. */
function HeadsetAlign({ cam }: { cam: VrCamera }) {
  useFrame((state, _delta, frame?: XRFrame) => {
    if (!frame || !cam.alignPending) return;
    const space = state.gl.xr.getReferenceSpace();
    const pose = space ? frame.getViewerPose(space) : undefined;
    if (!pose) return;
    const tan = Math.tan((CARDBOARD_FOV * Math.PI) / 360);
    cam.alignHeadset(pose.transform.matrix, tan, tan);
  });
  return null;
}

// Shared 3D pieces for the anatomy screens (Atlas + physiology): studio light,
// the clean x-ray look, screen-sized 3D labels with leader lines, and a camera
// rig that frames a box or flies to a part inside the free part of the screen
// (in Magic Window and VR: where you stand to look at the box).
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Billboard, CameraControls, Line, type CameraControlsImpl } from '@react-three/drei';
import {
  DoubleSide,
  NeutralToneMapping,
  PMREMGenerator,
  Vector3,
  type BufferGeometry,
  type Group,
  type PerspectiveCamera,
  type Vector3Tuple,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Text3D } from '../../three/Text3D';
import { haptic, isTap } from '../../three/interaction';
import { getViewInsets } from '../../ui/viewInsets';
import { useAr } from '../../xr/ar/arTypes';
import type { VrView } from '../../xr/vr/vrCamera';
import { useVr } from '../../xr/vr/vrContext';
import { VrViewpoint } from '../../xr/vr/VrViewpoint';
import { noRaycast, xrayCacheKey, xrayShader, type CameraFocus, type FrameBox, type LabelSpec } from './sceneUtils';


// ---------------------------------------------------------------- light

/** Soft studio light generated on the device (no HDR download) + neutral tone mapping for true colours. */
export function StudioLights({ intensity = 1 }: { intensity?: number }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { gl, scene } = get();
    gl.toneMapping = NeutralToneMapping;
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    scene.environment = environment;
    scene.environmentIntensity = 0.55;
    return () => {
      if (scene.environment === environment) scene.environment = null;
      environment.dispose();
    };
  }, [get]);
  return (
    <>
      <hemisphereLight args={['#fff8f0', '#3d342e', 0.9 * intensity]} />
      <directionalLight position={[1.2, 2.6, 2.4]} intensity={1.6 * intensity} />
      <directionalLight position={[-1.8, 1.4, -1.8]} intensity={0.55 * intensity} color="#bcd4ff" />
    </>
  );
}

// ---------------------------------------------------------------- x-ray

/**
 * A faint see-through body for context (e.g. the skeleton around the lungs).
 * Depth pre-pass + one blended colour pass, so only its outer surface shows.
 */
export function XrayGhost({ geometry, opacity, order = 10 }: { geometry: BufferGeometry; opacity: number; order?: number }) {
  return (
    <group userData={{ arExport: false }}>
      <mesh geometry={geometry} renderOrder={order} raycast={noRaycast}>
        <meshBasicMaterial colorWrite={false} transparent side={DoubleSide} />
      </mesh>
      <mesh geometry={geometry} renderOrder={order + 1} raycast={noRaycast}>
        <meshStandardMaterial
          vertexColors
          roughness={0.6}
          side={DoubleSide}
          transparent
          opacity={opacity}
          depthWrite={false}
          onBeforeCompile={xrayShader}
          customProgramCacheKey={xrayCacheKey}
        />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- labels

/** Labels and see-through layers are left out of AR Quick Look exports. */
const NO_EXPORT = { arExport: false };

const LABEL_FONT = 0.045; // local units; scaled so the text stays ~15 px tall on screen
const LABEL_PX = 15;
const LABEL_DX = 0.07; // leader line length to the side
const LABEL_Z = 0.2; // towards the camera, so a label wins a tap over the body behind it

/** A 3D label: dot on the part, leader line, text facing the camera at a constant screen size. */
export function Label3D({ spec, onTap, scale = 1 }: { spec: LabelSpec; onTap?: () => void; scale?: number }) {
  const scaleRef = useRef<Group>(null);
  const world = useMemo(() => new Vector3(), []);
  const eye = useMemo(() => new Vector3(), []);
  const parentScale = useMemo(() => new Vector3(), []);

  useFrame(({ camera, size }) => {
    const group = scaleRef.current;
    if (!group) return;
    group.getWorldPosition(world);
    camera.getWorldPosition(eye);
    // tan(half the vertical field of view), from the projection: also right for the AR camera.
    const tanHalfFov = 1 / camera.projectionMatrix.elements[5];
    const worldPerPx = (2 * eye.distanceTo(world) * tanHalfFov) / Math.max(1, size.height);
    // In AR the scene is scaled (life size, tabletop, pinch; on a card even the units are camera
    // pixels): keep the label's size on screen, with the limits in the model's own units.
    const parent = Math.max(1e-6, group.parent ? group.parent.getWorldScale(parentScale).x : 1);
    group.scale.setScalar(Math.min(2.5, Math.max(0.15, (LABEL_PX * worldPerPx) / LABEL_FONT / parent)) * scale);
  });

  const x = spec.side * LABEL_DX;
  const y = spec.lift;
  return (
    <group position={spec.anchor} userData={NO_EXPORT}>
      <Billboard>
        <group ref={scaleRef}>
          <mesh renderOrder={70} raycast={noRaycast}>
            <circleGeometry args={[0.007, 16]} />
            <meshBasicMaterial color="#ffffff" transparent depthTest={false} toneMapped={false} />
          </mesh>
          <Line
            points={[
              [0, 0, 0],
              [x * 0.45, y, LABEL_Z],
              [x, y, LABEL_Z],
            ]}
            color="#e8f7ff"
            lineWidth={1.5}
            transparent
            opacity={0.85}
            depthTest={false}
            renderOrder={70}
            raycast={noRaycast}
          />
          <Text3D
            position={[x + spec.side * 0.012, y, LABEL_Z]}
            fontSize={LABEL_FONT}
            anchorX={spec.side > 0 ? 'left' : 'right'}
            anchorY="middle"
            textAlign={spec.side > 0 ? 'left' : 'right'}
            color="#ffffff"
            outlineWidth={LABEL_FONT * 0.14}
            outlineColor="#071019"
            renderOrder={71}
            onClick={(event: ThreeEvent<MouseEvent>) => {
              if (!onTap || !isTap(event)) return;
              event.stopPropagation();
              haptic();
              onTap();
            }}
          >
            {spec.text}
            <meshBasicMaterial depthTest={false} toneMapped={false} />
          </Text3D>
        </group>
      </Billboard>
    </group>
  );
}

// ---------------------------------------------------------------- camera

interface CameraRigProps {
  /** Box to frame from the front (whenever it changes). */
  frame: FrameBox;
  /** Fly to a sphere (once per token). */
  focus?: CameraFocus | null;
  /** Re-frame the box (when the number changes). */
  resetToken?: number;
  /** Extra room around the framed box (1 = tight). */
  margin?: number;
  /** Look from the front (default), from the body's left side, or from the front-left and a little above. */
  view?: 'front' | 'left' | 'angled';
  minDistance?: number;
  maxDistance?: number;
}

/** Where the camera stands to frame a box (front, left side or angled), for a view of tan(half fov) tanV × tanH. */
function framePose(box: FrameBox, view: NonNullable<CameraRigProps['view']>, tanV: number, tanH: number, margin: number): { position: Vector3Tuple; target: Vector3Tuple } {
  const [x0, y0, z0, x1, y1, z1] = box.split(',').map(Number);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const cz = (z0 + z1) / 2;
  const target: Vector3Tuple = [cx, cy, cz];
  if (view === 'angled') {
    // From the left side, turned towards the front and raised.
    const dir = new Vector3(1, 0.3, 0.8).normalize();
    const right = new Vector3(0, 1, 0).cross(dir).normalize();
    const up = dir.clone().cross(right);
    // Half the box's size along an axis of the view.
    const extent = (axis: Vector3) => (Math.abs(axis.x) * (x1 - x0) + Math.abs(axis.y) * (y1 - y0) + Math.abs(axis.z) * (z1 - z0)) / 2;
    const distance = Math.max(extent(up) / tanV, extent(right) / tanH) * margin + 2 * extent(dir);
    return { position: [cx + dir.x * distance, cy + dir.y * distance, cz + dir.z * distance], target };
  }
  if (view === 'left') {
    const distance = Math.max((y1 - y0) / 2 / tanV, (z1 - z0) / 2 / tanH) * margin + (x1 - x0) / 2;
    return { position: [x1 + distance, cy + distance * 0.02, cz], target };
  }
  const distance = Math.max((y1 - y0) / 2 / tanV, (x1 - x0) / 2 / tanH) * margin + (z1 - z0) / 2;
  return { position: [cx, cy + distance * 0.02, z1 + distance], target };
}

/**
 * Orbit camera (one finger turns, pinch zooms, two fingers move) that frames
 * things inside the part of the screen not covered by bars and sheets.
 * In AR the phone is the camera: the rig only tells AR what to place (its box).
 * In Magic Window and VR you stand in front of the box and look around.
 */
export function CameraRig(props: CameraRigProps) {
  const { active, reportFrame } = useAr();
  const { kind } = useVr();
  useEffect(() => reportFrame(props.frame), [reportFrame, props.frame]);
  if (active) return null;
  return kind ? <FrameViewpoint {...props} /> : <OrbitRig {...props} />;
}

function FrameViewpoint({ frame, view = 'front', margin = 1.06 }: CameraRigProps) {
  const fit = useMemo<VrView['pose']>(() => (tanV, tanH) => framePose(frame, view, tanV, tanH, margin), [frame, view, margin]);
  return <VrViewpoint fit={fit} />;
}

function OrbitRig({ frame, focus, resetToken = 0, margin = 1.06, view = 'front', minDistance = 0.1, maxDistance = 7 }: CameraRigProps) {
  const controlsRef = useRef<CameraControlsImpl>(null);
  const get = useThree((state) => state.get);
  const framed = useRef(false);
  const doneFocus = useRef(-1);

  /** tan(half field of view) of the free part of the screen. */
  const freeView = useCallback(() => {
    const { camera, size } = get();
    const cam = camera as PerspectiveCamera;
    const insets = getViewInsets();
    const freeH = Math.max(160, size.height - insets.top - insets.bottom);
    const freeW = Math.max(160, size.width - insets.right);
    const tanV = Math.tan((cam.fov * Math.PI) / 360);
    return { tanV: (tanV * freeH) / size.height, tanH: (tanV * cam.aspect * freeW) / size.width };
  }, [get]);

  const fit = useCallback(
    (box: FrameBox, animate: boolean) => {
      const controls = controlsRef.current;
      if (!controls) return;
      const { tanV, tanH } = freeView();
      const { position: p, target: t } = framePose(box, view, tanV, tanH, margin);
      void controls.setLookAt(p[0], p[1], p[2], t[0], t[1], t[2], animate);
    },
    [freeView, margin, view],
  );

  // Frame at the start (after the first layout, so the bars are measured) and when the box changes.
  useEffect(() => {
    const animate = framed.current;
    framed.current = true;
    const id = requestAnimationFrame(() => fit(frame, animate));
    return () => cancelAnimationFrame(id);
  }, [frame, fit]);

  const lastReset = useRef(resetToken);
  useEffect(() => {
    if (resetToken === lastReset.current) return;
    lastReset.current = resetToken;
    fit(frame, true);
  }, [resetToken, frame, fit]);

  useEffect(() => {
    if (!focus || doneFocus.current === focus.token) return;
    // Two frames later, so a sheet that opened at the same time has been measured.
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => {
        const controls = controlsRef.current;
        if (!controls) return;
        doneFocus.current = focus.token;
        const { tanV, tanH } = freeView();
        const distance = Math.min(5, Math.max(0.14, (focus.radius * 1.2) / Math.min(tanV, tanH)));
        const position = controls.getPosition(new Vector3());
        const target = controls.getTarget(new Vector3());
        const direction = focus.direction ? new Vector3(...focus.direction).normalize() : position.sub(target).normalize();
        const [cx, cy, cz] = focus.center;
        void controls.setLookAt(cx + direction.x * distance, cy + direction.y * distance, cz + direction.z * distance, cx, cy, cz, true);
      });
    });
    return () => cancelAnimationFrame(id);
  }, [focus, freeView]);

  return <CameraControls ref={controlsRef} makeDefault minDistance={minDistance} maxDistance={maxDistance} smoothTime={0.3} />;
}

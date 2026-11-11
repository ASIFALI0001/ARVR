// The 3D part of the Anatomy Atlas (rendered inside the XRViewer canvas).
import { Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Billboard, CameraControls, Line, type CameraControlsImpl } from '@react-three/drei';
import {
  AdditiveBlending,
  Box3,
  DoubleSide,
  NeutralToneMapping,
  PMREMGenerator,
  Vector3,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type PerspectiveCamera,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Text3D } from '../../three/Text3D';
import { haptic, isTap } from '../../three/interaction';
import { getViewInsets } from '../../ui/viewInsets';
import { HumanBodyModel } from '../physiology/HumanBodyModel';
import { DEFAULT_LAYERS } from '../physiology/bodyData';
import { ANATOMY } from './anatomyData';
import {
  applyExplode,
  createPartRaycast,
  EXPLODING_SYSTEM,
  explodeOffset,
  highlightGeometry,
  pieceAt,
  piecesSphere,
  selectionPieces,
  type SelectionScope,
  type SystemModel,
} from './atlasModel';
import { systemDef, type SystemId } from './systems';

export interface AtlasSelection {
  system: SystemId;
  name: string;
  scope: SelectionScope;
}

/** Fly the camera to a part (runs once per token, as soon as its system has loaded). */
export interface AtlasFocus extends AtlasSelection {
  token: number;
}

export interface AtlasSceneProps {
  models: Partial<Record<SystemId, SystemModel>>;
  /** Systems to draw (already loaded ones are drawn, the others appear when ready). */
  shown: SystemId[];
  opacity: Record<SystemId, number>;
  /** 0 = organs in place, 1 = pulled apart. */
  explode: number;
  selection: AtlasSelection | null;
  /** Which system's key parts get 3D labels (null = no labels). */
  labelSystem: SystemId | null;
  onPick: (selection: AtlasSelection) => void;
  focus: AtlasFocus | null;
  resetToken: number;
  /** Models missing: show the simple primitive body instead. */
  fallback: boolean;
}

export function AtlasScene({ models, shown, opacity, explode, selection, labelSystem, onPick, focus, resetToken, fallback }: AtlasSceneProps) {
  const selectedModel = selection && shown.includes(selection.system) ? models[selection.system] : undefined;
  const labelModel = labelSystem ? models[labelSystem] : undefined;
  // Frame what is on screen: the whole body, or e.g. just the trunk for the organs.
  const box = new Box3();
  for (const id of shown) {
    const model = models[id];
    if (model) box.union(model.bounds);
  }
  const frame = box.isEmpty() ? '' : [...box.min.toArray(), ...box.max.toArray()].map((v) => v.toFixed(2)).join(',');
  return (
    <>
      <StudioLights />
      {shown.map((id) => {
        const model = models[id];
        return model ? (
          <SystemMesh key={id} model={model} opacity={opacity[id]} explode={id === EXPLODING_SYSTEM ? explode : 0} onPick={onPick} />
        ) : null;
      })}
      {selection && selectedModel && <Highlight model={selectedModel} name={selection.name} scope={selection.scope} />}
      {labelModel && (
        <Suspense fallback={null}>
          <Labels model={labelModel} explode={labelModel.id === EXPLODING_SYSTEM ? explode : 0} onPick={onPick} />
        </Suspense>
      )}
      {fallback && (
        // The simple body of the Human Body Explorer (~10 units tall, centred) at life size.
        <group position={[0, 0.86, 0]} scale={0.17}>
          <HumanBodyModel layers={DEFAULT_LAYERS} />
        </group>
      )}
      <CameraRig models={models} frame={frame} focus={focus} resetToken={resetToken} />
    </>
  );
}

const noRaycast: Mesh['raycast'] = () => undefined;

// ---------------------------------------------------------------- lights

function StudioLights() {
  const get = useThree((state) => state.get);
  // A soft studio environment generated on the device (no HDR download, works offline).
  useEffect(() => {
    const { gl, scene } = get();
    // Neutral tone mapping keeps the tissue colours true (ACES turns deep reds orange).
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
      <hemisphereLight args={['#fff8f0', '#3d342e', 0.9]} />
      <directionalLight position={[1.2, 2.6, 2.4]} intensity={1.6} />
      <directionalLight position={[-1.8, 1.4, -1.8]} intensity={0.55} color="#bcd4ff" />
    </>
  );
}

// ---------------------------------------------------------------- one body system

const xrayCacheKey = () => 'atlas-xray';

/** See-through look: faces are faint, outlines (where the surface turns away) stay visible. */
function xrayShader(shader: WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `float atlasRim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
    diffuseColor.a = mix(diffuseColor.a, 1.0, pow(atlasRim, 3.0) * 0.8);
    #include <opaque_fragment>`,
  );
}

interface SystemMeshProps {
  model: SystemModel;
  opacity: number;
  explode: number;
  onPick: (selection: AtlasSelection) => void;
}

function SystemMesh({ model, opacity, explode, onPick }: SystemMeshProps) {
  const raycast = useMemo(() => createPartRaycast(model), [model]);
  const xray = opacity < 0.995;
  const depth = systemDef(model.id).depth;

  useEffect(() => {
    if (model.id === EXPLODING_SYSTEM) applyExplode(model, explode);
  }, [model, explode]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (!isTap(event) || event.faceIndex == null) return;
    event.stopPropagation();
    haptic();
    const piece = pieceAt(model, event.faceIndex);
    onPick({ system: model.id, name: model.names[model.name[piece]], scope: 'entry' });
  };

  return (
    <group>
      {xray && (
        // Depth-only pass: afterwards only the nearest surface of this system is blended
        // (clean "x-ray" instead of a muddle of overlapping inner faces).
        <mesh geometry={model.geometry} renderOrder={10 + depth * 2} raycast={noRaycast}>
          <meshBasicMaterial colorWrite={false} transparent side={DoubleSide} />
        </mesh>
      )}
      <mesh
        geometry={model.geometry}
        renderOrder={xray ? 11 + depth * 2 : 0}
        raycast={raycast}
        // Faint layers do not catch taps, so you can tap what is inside them.
        onClick={opacity >= 0.5 ? handleClick : undefined}
      >
        <meshStandardMaterial
          key={xray ? 'xray' : 'solid'}
          vertexColors
          roughness={0.62}
          metalness={0}
          side={DoubleSide}
          transparent={xray}
          opacity={opacity}
          depthWrite={!xray}
          onBeforeCompile={xray ? xrayShader : undefined}
          customProgramCacheKey={xray ? xrayCacheKey : undefined}
        />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- highlight

const HIGHLIGHT = '#2fe6ff';

function Highlight({ model, name, scope }: { model: SystemModel; name: string; scope: SelectionScope }) {
  const geometry = useMemo(() => highlightGeometry(model, selectionPieces(model, name, scope)), [model, name, scope]);
  const frontRef = useRef<MeshBasicMaterial>(null);
  const behindRef = useRef<MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 4);
    if (frontRef.current) frontRef.current.opacity = 0.35 + 0.25 * pulse;
    if (behindRef.current) behindRef.current.opacity = 0.05 + 0.07 * pulse;
  });
  // Right after its own system and before see-through outer layers, so it shows through them.
  const order = 11.5 + systemDef(model.id).depth * 2;
  return (
    <>
      {/* Pulsing tint on the visible surface of the part. */}
      <mesh geometry={geometry} renderOrder={order} raycast={noRaycast}>
        <meshBasicMaterial
          ref={frontRef}
          color={HIGHLIGHT}
          transparent
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>
      {/* Faint glow where it is hidden behind other parts, so you can still see where it is. */}
      <mesh geometry={geometry} renderOrder={100} raycast={noRaycast}>
        <meshBasicMaterial ref={behindRef} color={HIGHLIGHT} transparent blending={AdditiveBlending} depthWrite={false} depthTest={false} toneMapped={false} />
      </mesh>
    </>
  );
}

// ---------------------------------------------------------------- labels

const LABEL_FONT = 0.045; // local units; scaled so the text stays ~15 px tall on screen
const LABEL_PX = 15;
const LABEL_DX = 0.07; // leader line length to the side
const LABEL_GAP = 0.075; // min vertical distance between labels on the same side
const LABEL_Z = 0.2; // towards the camera, so a label wins a tap over the body behind it

interface LabelSpec {
  key: string;
  text: string;
  /** Part that is selected when the label is tapped. */
  name: string;
  anchor: [number, number, number];
  side: 1 | -1;
  lift: number;
}

/** Puts one label per key part on the left or right, spread so they do not overlap. */
function layoutLabels(model: SystemModel, explode: number): LabelSpec[] {
  type Item = { text: string; id: string; left: number; right: number; mid: number; y: number };
  const items: Item[] = [];
  ANATOMY.forEach((entry, entryIndex) => {
    if (entry.system !== model.id || !entry.label) return;
    let left = -1;
    let right = -1;
    let mid = -1;
    for (let i = 0; i < model.count; i++) {
      if (model.entry[i] !== entryIndex) continue;
      const x = model.center[i * 3];
      if (x > 0.02) {
        if (left < 0 || model.tc[i] > model.tc[left]) left = i;
      } else if (x < -0.02) {
        if (right < 0 || model.tc[i] > model.tc[right]) right = i;
      } else if (mid < 0 || model.tc[i] > model.tc[mid]) mid = i;
    }
    const first = mid >= 0 ? mid : left >= 0 ? left : right;
    if (first < 0) return;
    items.push({ text: entry.label, id: entry.id, left, right, mid, y: model.center[first * 3 + 1] });
  });
  items.sort((a, b) => b.y - a.y);

  const count = { 1: 0, [-1]: 0 } as Record<1 | -1, number>;
  const offset = new Vector3();
  const specs = items.map((item): LabelSpec => {
    const emptier: 1 | -1 = count[1] <= count[-1] ? 1 : -1; // +x = the body's left = screen right
    let side: 1 | -1;
    let piece: number;
    if (item.left >= 0 && item.right >= 0) {
      side = emptier;
      piece = side === 1 ? item.left : item.right;
    } else if (item.mid >= 0) {
      side = emptier;
      piece = item.mid;
    } else {
      side = item.left >= 0 ? 1 : -1;
      piece = item.left >= 0 ? item.left : item.right;
    }
    count[side]++;
    const cx = model.center[piece * 3];
    const cy = model.center[piece * 3 + 1];
    const cz = model.center[piece * 3 + 2];
    explodeOffset(cx, cy, cz, explode, offset);
    return {
      key: item.id,
      text: item.text,
      name: model.names[model.name[piece]],
      anchor: [cx + offset.x, cy + offset.y, cz + offset.z],
      side,
      lift: 0,
    };
  });

  for (const side of [1, -1] as const) {
    let lastY = Infinity;
    specs
      .filter((s) => s.side === side)
      .sort((a, b) => b.anchor[1] - a.anchor[1])
      .forEach((s) => {
        const y = Math.min(s.anchor[1] + 0.03, lastY - LABEL_GAP);
        s.lift = y - s.anchor[1];
        lastY = y;
      });
  }
  return specs;
}

function Labels({ model, explode, onPick }: { model: SystemModel; explode: number; onPick: (selection: AtlasSelection) => void }) {
  const specs = useMemo(() => layoutLabels(model, explode), [model, explode]);
  return (
    <>
      {specs.map((spec) => (
        <AtlasLabel key={spec.key} spec={spec} onTap={() => onPick({ system: model.id, name: spec.name, scope: 'entry' })} />
      ))}
    </>
  );
}

function AtlasLabel({ spec, onTap }: { spec: LabelSpec; onTap: () => void }) {
  const scaleRef = useRef<Group>(null);
  const world = useMemo(() => new Vector3(), []);
  const eye = useMemo(() => new Vector3(), []);

  // Constant size on screen, whatever the zoom.
  useFrame(({ camera, size }) => {
    const group = scaleRef.current;
    if (!group) return;
    const cam = camera as PerspectiveCamera;
    group.getWorldPosition(world);
    cam.getWorldPosition(eye);
    const worldPerPx = (2 * eye.distanceTo(world) * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, size.height);
    group.scale.setScalar(Math.min(2.5, Math.max(0.15, (LABEL_PX * worldPerPx) / LABEL_FONT)));
  });

  const x = spec.side * LABEL_DX;
  const y = spec.lift;
  return (
    <group position={spec.anchor}>
      <Billboard>
        <group ref={scaleRef}>
          <mesh renderOrder={70} raycast={noRaycast}>
            <circleGeometry args={[0.007, 16]} />
            {/* transparent: drawn in the same late pass as the labels, after see-through layers */}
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
            color="#ffffff"
            outlineWidth={LABEL_FONT * 0.14}
            outlineColor="#071019"
            renderOrder={71}
            onClick={(event: ThreeEvent<MouseEvent>) => {
              if (!isTap(event)) return;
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

/** Whole body (min x, y, z, max x, y, z) until a model has loaded. */
const BODY_FRAME = '-0.34,0.00,-0.13,0.34,1.72,0.15';

interface CameraRigProps {
  models: AtlasSceneProps['models'];
  /** Box to frame, as "minX,minY,minZ,maxX,maxY,maxZ" (a string, so it only changes when the numbers do). */
  frame: string;
  focus: AtlasFocus | null;
  resetToken: number;
}

function CameraRig({ models, frame, focus, resetToken }: CameraRigProps) {
  const controlsRef = useRef<CameraControlsImpl>(null);
  const get = useThree((state) => state.get);
  const doneFocus = useRef(-1);
  const framed = useRef(false);
  const frameBox = frame || BODY_FRAME;

  /** tan(half field of view) of the part of the screen not covered by bars and sheets. */
  const freeView = useCallback(() => {
    const { camera, size } = get();
    const cam = camera as PerspectiveCamera;
    const insets = getViewInsets();
    const freeH = Math.max(160, size.height - insets.top - insets.bottom);
    const freeW = Math.max(160, size.width - insets.right);
    const tanV = Math.tan((cam.fov * Math.PI) / 360);
    return { tanV: (tanV * freeH) / size.height, tanH: (tanV * cam.aspect * freeW) / size.width };
  }, [get]);

  /** Front view that fits the box into the free part of the screen. */
  const fit = useCallback(
    (box: string, animate: boolean) => {
      const controls = controlsRef.current;
      if (!controls) return;
      const [x0, y0, z0, x1, y1, z1] = box.split(',').map(Number);
      const { tanV, tanH } = freeView();
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const distance = Math.max((y1 - y0) / 2 / tanV, (x1 - x0) / 2 / tanH) * 1.06 + (z1 - z0) / 2;
      void controls.setLookAt(cx, cy + 0.04, z1 + distance, cx, cy, (z0 + z1) / 2, animate);
    },
    [freeView],
  );

  // Frame what is shown: at the start (after the first layout, so the bars are measured)
  // and whenever the shown systems cover a different area (e.g. organs only).
  useEffect(() => {
    const animate = framed.current;
    framed.current = true;
    const id = requestAnimationFrame(() => fit(frameBox, animate));
    return () => cancelAnimationFrame(id);
  }, [frameBox, fit]);

  // Reset button.
  const lastReset = useRef(resetToken);
  useEffect(() => {
    if (resetToken === lastReset.current) return;
    lastReset.current = resetToken;
    fit(frameBox, true);
  }, [resetToken, frameBox, fit]);

  useEffect(() => {
    if (!focus || doneFocus.current === focus.token) return;
    const model = models[focus.system];
    if (!model) return; // runs again when the model has loaded
    // Wait two frames so a sheet that opened with the selection has been measured.
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => {
        const controls = controlsRef.current;
        if (!controls) return;
        doneFocus.current = focus.token;
        const sphere = piecesSphere(model, selectionPieces(model, focus.name, focus.scope));
        const { tanV, tanH } = freeView();
        const distance = Math.min(5, Math.max(0.16, (sphere.radius * 1.2) / Math.min(tanV, tanH)));
        const position = controls.getPosition(new Vector3());
        const target = controls.getTarget(new Vector3());
        const direction = position.sub(target).normalize();
        const eye = sphere.center.clone().addScaledVector(direction, distance);
        void controls.setLookAt(eye.x, eye.y, eye.z, sphere.center.x, sphere.center.y, sphere.center.z, true);
      });
    });
    return () => cancelAnimationFrame(id);
  }, [focus, models, freeView]);

  return <CameraControls ref={controlsRef} makeDefault minDistance={0.12} maxDistance={7} smoothTime={0.3} />;
}

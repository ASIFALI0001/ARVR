// The 3D part of the Anatomy Atlas (rendered inside the XRViewer canvas).
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { AdditiveBlending, Box3, DoubleSide, Plane, Vector3, type Group, type MeshBasicMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import { haptic, isTap } from '../../three/interaction';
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
import { CameraRig, Label3D, StudioLights } from './sceneKit';
import { noRaycast, spreadLabels, xrayCacheKey, xrayShader, type CameraFocus, type LabelSpec } from './sceneUtils';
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

export type SliceAxis = 'y' | 'z' | 'x';
/** Cut away everything above (y), in front of (z) or left of (x) a plane. `at` is 0…1 across the body. */
export interface AtlasSlice {
  axis: SliceAxis;
  at: number;
}

export interface AtlasSceneProps {
  models: Partial<Record<SystemId, SystemModel>>;
  /** Systems to draw (already loaded ones are drawn, the others appear when ready). */
  shown: SystemId[];
  opacity: Record<SystemId, number>;
  /** 0 = organs in place, 1 = pulled apart. */
  explode: number;
  slice: AtlasSlice | null;
  selection: AtlasSelection | null;
  /** Which system's key parts get 3D labels (null = no labels). */
  labelSystem: SystemId | null;
  onPick: (selection: AtlasSelection) => void;
  focus: AtlasFocus | null;
  resetToken: number;
}

/** Whole body until a model has loaded. */
const BODY: [number, number, number, number, number, number] = [-0.34, 0, -0.13, 0.34, 1.72, 0.15];

export function AtlasScene({ models, shown, opacity, explode, slice, selection, labelSystem, onPick, focus, resetToken }: AtlasSceneProps) {
  const selectedModel = selection && shown.includes(selection.system) ? models[selection.system] : undefined;
  const labelModel = labelSystem ? models[labelSystem] : undefined;

  // Frame what is on screen: the whole body, or e.g. just the trunk for the organs.
  const box = new Box3();
  for (const id of shown) {
    const model = models[id];
    if (model) box.union(model.bounds);
  }
  const bounds = box.isEmpty() ? BODY : [...box.min.toArray(), ...box.max.toArray()];
  const frame = bounds.map((v) => v.toFixed(2)).join(',');

  // The cutting plane, in the frame's range. It is set in the body's own space and moved into
  // world space every frame (clipping planes are in world space; AR moves and scales the body).
  const rootRef = useRef<Group>(null);
  const localPlane = useMemo(() => new Plane(), []);
  const plane = useMemo(() => new Plane(), []);
  const planes = useMemo(() => [plane], [plane]);
  useEffect(() => {
    if (!slice) return;
    const [x0, y0, z0, x1, y1, z1] = frame.split(',').map(Number);
    const lerp = (a: number, b: number) => a + (b - a) * slice.at;
    if (slice.axis === 'y') localPlane.set(new Vector3(0, -1, 0), lerp(y0, y1));
    else if (slice.axis === 'z') localPlane.set(new Vector3(0, 0, -1), lerp(z0, z1));
    else localPlane.set(new Vector3(-1, 0, 0), lerp(x0, x1));
  }, [slice, frame, localPlane]);
  useFrame(() => {
    const root = rootRef.current;
    if (slice && root) plane.copy(localPlane).applyMatrix4(root.matrixWorld);
  });
  const clipping = slice ? planes : null;

  // The camera target for a search result / "Zoom to it", once its model is there.
  const focusModel = focus ? models[focus.system] : undefined;
  const cameraFocus = useMemo<CameraFocus | null>(() => {
    if (!focus || !focusModel) return null;
    const sphere = piecesSphere(focusModel, selectionPieces(focusModel, focus.name, focus.scope));
    return { token: focus.token, center: sphere.center.toArray() as [number, number, number], radius: sphere.radius };
  }, [focus, focusModel]);

  return (
    <group ref={rootRef}>
      <StudioLights />
      {shown.map((id) => {
        const model = models[id];
        return model ? (
          <SystemMesh key={id} model={model} opacity={opacity[id]} explode={id === EXPLODING_SYSTEM ? explode : 0} clipping={clipping} onPick={onPick} />
        ) : null;
      })}
      {selection && selectedModel && <Highlight model={selectedModel} name={selection.name} scope={selection.scope} clipping={clipping} />}
      {labelModel && (
        <Suspense fallback={null}>
          <Labels model={labelModel} explode={labelModel.id === EXPLODING_SYSTEM ? explode : 0} onPick={onPick} />
        </Suspense>
      )}
      <CameraRig frame={frame} focus={cameraFocus} resetToken={resetToken} />
    </group>
  );
}

// ---------------------------------------------------------------- one body system

const solidCutKey = () => 'atlas-solid-cut';

/** While slicing, the inside (back faces) is drawn flat in the tissue colour, so cuts look solid. */
function solidCutShader(shader: WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <tonemapping_fragment>',
    `if (!gl_FrontFacing) gl_FragColor.rgb = vColor.rgb * 0.62;
    #include <tonemapping_fragment>`,
  );
}

interface SystemMeshProps {
  model: SystemModel;
  opacity: number;
  explode: number;
  clipping: Plane[] | null;
  onPick: (selection: AtlasSelection) => void;
}

function SystemMesh({ model, opacity, explode, clipping, onPick }: SystemMeshProps) {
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

  const look = xray ? 'xray' : clipping ? 'cut' : 'solid';
  return (
    <group>
      {xray && (
        // Depth-only pass: afterwards only the nearest surface of this system is blended
        // (clean "x-ray" instead of a muddle of overlapping inner faces).
        <mesh geometry={model.geometry} renderOrder={10 + depth * 2} raycast={noRaycast}>
          <meshBasicMaterial colorWrite={false} transparent side={DoubleSide} clippingPlanes={clipping} />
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
          key={look}
          vertexColors
          roughness={0.62}
          metalness={0}
          side={DoubleSide}
          transparent={xray}
          opacity={opacity}
          depthWrite={!xray}
          clippingPlanes={clipping}
          onBeforeCompile={look === 'xray' ? xrayShader : look === 'cut' ? solidCutShader : undefined}
          customProgramCacheKey={look === 'xray' ? xrayCacheKey : look === 'cut' ? solidCutKey : undefined}
        />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- highlight

const HIGHLIGHT = '#2fe6ff';

function Highlight({ model, name, scope, clipping }: { model: SystemModel; name: string; scope: SelectionScope; clipping: Plane[] | null }) {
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
          clippingPlanes={clipping}
          toneMapped={false}
        />
      </mesh>
      {/* Faint glow where it is hidden behind other parts, so you can still see where it is. */}
      <mesh geometry={geometry} renderOrder={100} raycast={noRaycast}>
        <meshBasicMaterial ref={behindRef} color={HIGHLIGHT} transparent blending={AdditiveBlending} depthWrite={false} depthTest={false} clippingPlanes={clipping} toneMapped={false} />
      </mesh>
    </>
  );
}

// ---------------------------------------------------------------- labels

/** One label per key part of the system, on the emptier side of the body. */
function layoutLabels(model: SystemModel, explode: number): Array<LabelSpec & { name: string }> {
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
  const specs = items.map((item) => {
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
      anchor: [cx + offset.x, cy + offset.y, cz + offset.z] as [number, number, number],
      side,
      lift: 0,
    };
  });
  spreadLabels(specs);
  return specs;
}

function Labels({ model, explode, onPick }: { model: SystemModel; explode: number; onPick: (selection: AtlasSelection) => void }) {
  const specs = useMemo(() => layoutLabels(model, explode), [model, explode]);
  return (
    <>
      {specs.map((spec) => (
        <Label3D key={spec.key} spec={spec} onTap={() => onPick({ system: model.id, name: spec.name, scope: 'entry' })} />
      ))}
    </>
  );
}

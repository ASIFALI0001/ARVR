// AR "Place in Room": options a screen gives, the context its 3D scene reads,
// and the placement state shared by the scene (hit test, anchor) and the page
// (taps and gestures). The state is a plain object changed through methods.
import { createContext, useContext } from 'react';
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';

export interface ArSize {
  id: string;
  label: string;
  /** Model units → metres, from the size of the content's box (in model units). */
  scale: (size: Vector3) => number;
  /** Metres between the surface and the content (its bottom, or its centre: see `rest`). */
  lift?: number;
  /**
   * What sits `lift` above the surface: the box's bottom centre (default), its centre, or the
   * model's own origin (the Atlas body's feet, so its organs keep their real height).
   */
  rest?: 'bottom' | 'center' | 'origin';
  /** Soft shadow under the model (default true). */
  shadow?: boolean;
  /** Multiplier for the scene's own fixed-size 3D labels (planet names are tiny on a table). */
  labelScale?: number;
}

export interface ArOptions {
  /** Sizes to choose from; the first one is used when the model is placed. */
  sizes: ArSize[];
  /** The content's box in model units, for scenes without a camera rig that reports one. */
  frame?: [number, number, number, number, number, number];
  /** The side that faces you when the model is placed: its front (+z) or its left side (+x). */
  facing?: 'front' | 'left';
}

/** Position of the content inside the placed model: its resting point on the surface, plus lift. */
export function contentOffset(size: ArSize, frame: Box3, scale: number, out: Vector3): Vector3 {
  const lift = size.lift ?? 0;
  if (size.rest === 'origin') return out.set(0, lift, 0);
  const restY = size.rest === 'center' ? (frame.min.y + frame.max.y) / 2 : frame.min.y;
  return out.set((-(frame.min.x + frame.max.x) / 2) * scale, -restY * scale + lift, (-(frame.min.z + frame.max.z) / 2) * scale);
}

/** Fit the largest side of the content to `metres`. */
export const fitTo = (metres: number) => (size: Vector3) => metres / Math.max(size.x, size.y, size.z, 1e-6);
/** The model is already in metres. */
export const realSize = () => 1;

export interface ArContextValue {
  /** True while an AR session shows the room behind the scene. */
  active: boolean;
  /** Size multiplier for fixed-size 3D labels. */
  labelScale: number;
  /** Scenes report the box they frame ("minX,minY,minZ,maxX,maxY,maxZ", model units). */
  reportFrame: (box: string) => void;
}

const noop = () => {};
export const ArContext = createContext<ArContextValue>({ active: false, labelScale: 1, reportFrame: noop });
export const useAr = () => useContext(ArContext);

const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const MIN_PINCH = 0.1;
const MAX_PINCH = 3;

/** Turn about the vertical axis of a rotation (ignores small tilts of the surface). */
function yawOf(q: Quaternion): number {
  const forward = new Vector3(0, 0, 1).applyQuaternion(q);
  return Math.atan2(forward.x, forward.z);
}

export class ArPlacement {
  /** The model stands on a surface (until then only the reticle shows). */
  placed = false;
  /** A tap asked to place it; the next hit-test frame does it (anchors need a live frame). */
  placeRequested = false;
  /** Where it stands (metres, world) and its turn about the vertical. */
  readonly position = new Vector3();
  yaw = 0;
  /** Pinch factor on top of the size's own scale. */
  pinch = 1;
  /** When it was placed (ms, performance.now), for the drop animation. */
  placedAt = 0;
  size: ArSize;
  facing: 'front' | 'left';
  /** The content's box in model units. */
  readonly frame = new Box3(new Vector3(-0.2, 0, -0.2), new Vector3(0.2, 0.4, 0.2));
  /** The horizontal surface under the middle of the screen (world matrix; y axis = surface normal). */
  readonly surface = new Matrix4();
  hasSurface = false;
  /** Keeps the model fixed to the real surface while the phone refines its map. */
  anchor: XRAnchor | null = null;
  /** An anchor that was created but not yet seen in a frame. */
  pendingAnchor: XRAnchor | null = null;
  private readonly anchorPose = new Matrix4();
  private readonly anchorOffset = new Matrix4();
  private readonly tmpMatrix = new Matrix4();
  private readonly tmpQuat = new Quaternion();
  private readonly tmpScale = new Vector3();
  private readonly tmpSize = new Vector3();

  constructor(size: ArSize, facing: 'front' | 'left' = 'front') {
    this.size = size;
    this.facing = facing;
  }

  setSize(size: ArSize): void {
    this.size = size;
    this.pinch = 1;
  }

  setFacing(facing: 'front' | 'left'): void {
    this.facing = facing;
  }

  /** From a FrameBox string or numbers (model units). */
  setFrame(box: string | readonly number[]): void {
    const v = typeof box === 'string' ? box.split(',').map(Number) : box;
    if (v.length !== 6 || v.some((n) => !Number.isFinite(n))) return;
    this.frame.min.set(v[0], v[1], v[2]);
    this.frame.max.set(v[3], v[4], v[5]);
  }

  setSurface(matrix: Matrix4 | null): void {
    if (matrix) this.surface.copy(matrix);
    this.hasSurface = matrix != null;
  }

  /** Model units → metres (size option × pinch). */
  contentScale(): number {
    return this.size.scale(this.frame.getSize(this.tmpSize)) * this.pinch;
  }

  requestPlace(): void {
    if (!this.placed) this.placeRequested = true;
  }

  /** Stand it on the current surface point, turned towards the viewer. */
  placeAtSurface(viewer: Vector3, now: number): boolean {
    this.placeRequested = false;
    if (!this.hasSurface) return false;
    this.position.setFromMatrixPosition(this.surface);
    const dx = viewer.x - this.position.x;
    const dz = viewer.z - this.position.z;
    this.yaw = this.facing === 'left' ? Math.atan2(-dz, dx) : Math.atan2(dx, dz);
    this.placed = true;
    this.placedAt = now;
    this.pinch = 1;
    this.dropAnchor();
    return true;
  }

  /** The model's pose on the surface (no scale). */
  pose(target: Matrix4): Matrix4 {
    return target.compose(this.position, this.tmpQuat.setFromAxisAngle(UP, this.yaw), ONE);
  }

  /** Start following an anchor (its pose right now). */
  attachAnchor(anchor: XRAnchor, anchorPose: Matrix4): void {
    this.pendingAnchor = null;
    this.anchor = anchor;
    this.anchorPose.copy(anchorPose);
    this.anchorOffset.copy(anchorPose).invert().multiply(this.pose(this.tmpMatrix));
  }

  /** Each frame: move with the anchor's latest pose. */
  followAnchor(anchorPose: Matrix4): void {
    this.anchorPose.copy(anchorPose);
    this.tmpMatrix.multiplyMatrices(anchorPose, this.anchorOffset).decompose(this.position, this.tmpQuat, this.tmpScale);
    this.yaw = yawOf(this.tmpQuat);
  }

  moveTo(x: number, z: number): void {
    this.position.x = x;
    this.position.z = z;
    this.rebase();
  }

  turnTo(yaw: number): void {
    this.yaw = yaw;
    this.rebase();
  }

  scaleTo(pinch: number): void {
    this.pinch = Math.min(MAX_PINCH, Math.max(MIN_PINCH, pinch));
  }

  /** Take it off the surface (the reticle comes back). */
  reset(): void {
    this.placed = false;
    this.placeRequested = false;
    this.dropAnchor();
  }

  setPendingAnchor(anchor: XRAnchor): void {
    if (this.placed) this.pendingAnchor = anchor;
    else anchor.delete();
  }

  dropAnchor(): void {
    for (const a of [this.anchor, this.pendingAnchor]) {
      try {
        a?.delete();
      } catch {
        /* already gone with the session */
      }
    }
    this.anchor = null;
    this.pendingAnchor = null;
  }

  /** After a move or turn, keep the new pose relative to the anchor. */
  private rebase(): void {
    if (this.anchor) this.anchorOffset.copy(this.anchorPose).invert().multiply(this.pose(this.tmpMatrix));
  }
}

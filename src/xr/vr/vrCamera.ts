// Magic Window and VR: the phone's motion sensor turns the 3D camera. One place for
// the sensor (permission, smoothing, screen rotation), where you stand on each screen
// (its viewpoint), recentring, and the touch drag / pinch on top of the sensor.
// The state is a plain object changed through methods (shared by the page and the scene).
import { Euler, Matrix4, Quaternion, Vector3, type PerspectiveCamera, type Vector3Tuple } from 'three';

/** Magic Window (one view, phone as a window), Cardboard (side-by-side stereo) or a VR headset (WebXR). */
export type VrKind = 'magic' | 'cardboard' | 'headset';

/** Where you stand on a screen in Magic Window and VR. */
export interface VrView {
  /** Your position and what you face, for a view whose half field of view has these tangents. */
  pose: (tanV: number, tanH: number) => { position: Vector3Tuple; target: Vector3Tuple };
  /** 'orbit': a drag turns you around the target (a model); 'look': a drag turns your head (sky, solar system). */
  drag: 'orbit' | 'look';
  /** Scene units per metre in VR (stereo depth, size of the menu and cards). Default: the target looks 1.2 m away. */
  unit?: number;
}

/** Cardboard: vertical field of view of each eye, close to a viewer's lenses (a narrower one makes the world swim). */
export const CARDBOARD_FOV = 80;
const TARGET_METRES = 1.2;
const UP = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const DEG = Math.PI / 180;
/** The camera looks out of the back of the phone, not out of its top. */
const BACK_OF_PHONE = new Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.5;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Turn about the vertical of a direction (0 = looking along -z, positive = turned left). */
export function headingOf(dir: Vector3): number {
  return Math.atan2(-dir.x, -dir.z);
}

/** The shortest turn from one heading to another. */
export function angleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** Screen rotation in degrees (0 upright, 90 / 270 sideways). */
export function screenAngle(): number {
  const angle = typeof screen !== 'undefined' ? screen.orientation?.angle : undefined;
  if (typeof angle === 'number') return angle;
  const legacy = (window as { orientation?: number }).orientation;
  return typeof legacy === 'number' ? legacy : 0;
}

type PermissionRequest = () => Promise<'granted' | 'denied'>;
const orientationEvent = () =>
  (typeof window === 'undefined' ? undefined : window.DeviceOrientationEvent) as unknown as { requestPermission?: PermissionRequest } | undefined;

/** iPhone and iPad ask before a page may read the motion sensor (after a tap). */
export function motionNeedsPermission(): boolean {
  return typeof orientationEvent()?.requestPermission === 'function';
}

/** Asks for motion access; call it straight from a tap. True when allowed (or no question is needed). */
export function requestMotionPermission(): Promise<boolean> {
  const request = orientationEvent()?.requestPermission;
  if (typeof request !== 'function') return Promise.resolve(true);
  return request().then(
    (answer) => answer === 'granted',
    () => false,
  );
}

export class VrCamera {
  kind: VrKind | null = null;
  view: VrView | null = null;
  /** Motion data has arrived (without it, drags also tilt the view up and down). */
  hasSensor = false;
  /** Headset VR: world ← scene, so that the viewpoint is at your eyes, facing its target. */
  readonly headsetMatrix = new Matrix4();
  /** Headset VR: align the scene with your head on the next frame. */
  alignPending = true;
  private smoothing = 0.05;
  private readonly sensor = new Quaternion();
  private readonly smooth = new Quaternion();
  private smoothReady = false;
  private yawOffset = 0;
  private dragYaw = 0;
  private dragPitch = 0;
  private zoom = 1;
  private recenterPending = true;
  private poseView: VrView | null = null;
  private poseKey = '';
  /** Where you stand and what you face (scene units), before drag and zoom. */
  private readonly base = new Vector3(0, 0, 5);
  private readonly focus = new Vector3();
  private readonly fallbackBase = new Vector3(0, 0, 5);
  private readonly fallbackFocus = new Vector3();
  private readonly euler = new Euler();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly m = new Matrix4();
  private readonly s = new Vector3();

  setKind(kind: VrKind | null): void {
    this.kind = kind;
    // Less smoothing in a viewer: lag there makes people feel sick.
    this.smoothing = kind === 'cardboard' ? 0.02 : 0.05;
  }

  /** Entering a view mode: a screen without a viewpoint keeps the camera where it was. */
  begin(camera: PerspectiveCamera): void {
    this.fallbackBase.copy(camera.position);
    camera.getWorldDirection(this.v);
    this.fallbackFocus.copy(camera.position).add(this.v);
    this.smoothReady = false;
    this.alignPending = true;
    this.poseKey = '';
    this.recenter();
  }

  setView(view: VrView): void {
    this.view = view;
    this.recenter();
  }

  clearView(view: VrView): void {
    if (this.view !== view) return;
    this.view = null;
    this.recenter();
  }

  /** Face the screen's target again from where the phone points now (drag and zoom undone). */
  recenter(): void {
    this.dragYaw = 0;
    this.dragPitch = 0;
    this.zoom = 1;
    this.recenterPending = true;
    this.alignPending = true;
  }

  /** From a `deviceorientation` event (degrees) and the screen rotation (degrees). */
  setOrientation(alpha: number, beta: number, gamma: number, screenDegrees: number): void {
    this.euler.set(beta * DEG, alpha * DEG, -gamma * DEG, 'YXZ');
    this.sensor.setFromEuler(this.euler).multiply(BACK_OF_PHONE).multiply(this.q.setFromAxisAngle(Z, -screenDegrees * DEG));
    if (!this.hasSensor) {
      this.hasSensor = true;
      this.smoothReady = false;
      this.recenterPending = true;
    }
  }

  stopSensor(): void {
    this.hasSensor = false;
    this.smoothReady = false;
  }

  /** A one-finger drag (pixels): turns you around the model, or turns your head. */
  drag(dx: number, dy: number, width: number, height: number): void {
    const look = this.view?.drag !== 'orbit';
    this.dragYaw += ((look ? 1 : -1) * dx * Math.PI) / Math.max(1, width);
    if (!this.hasSensor) this.dragPitch = clamp(this.dragPitch + (dy * Math.PI * 0.5) / Math.max(1, height), -1.3, 1.3);
  }

  /** Two fingers apart (ratio > 1) bring you closer to the model. */
  pinch(ratio: number): void {
    if (this.view?.drag !== 'orbit' || !(ratio > 0)) return;
    this.zoom = clamp(this.zoom / ratio, MIN_ZOOM, MAX_ZOOM);
  }

  /** Scene units per metre in VR. */
  unit(): number {
    return this.view?.unit ?? Math.max(1e-3, this.base.distanceTo(this.focus) / TARGET_METRES);
  }

  /** Size of the VR menu and cards: metres × this (a headset's world is in metres already). */
  uiScale(): number {
    return this.kind === 'headset' ? 1 : this.unit();
  }

  /** Each frame (Magic Window, Cardboard): moves the camera. `measure` gives the view's field of view. */
  update(camera: PerspectiveCamera, dt: number, measure: () => { tanV: number; tanH: number }): void {
    const key = `${camera.fov.toFixed(1)}:${camera.aspect.toFixed(2)}`;
    if (this.view !== this.poseView || key !== this.poseKey || this.recenterPending) {
      const { tanV, tanH } = measure();
      this.resolvePose(tanV, tanH);
      this.poseView = this.view;
      this.poseKey = key;
    }
    if (this.hasSensor) {
      if (!this.smoothReady) {
        this.smooth.copy(this.sensor);
        this.smoothReady = true;
      } else {
        this.smooth.slerp(this.sensor, 1 - Math.exp(-dt / this.smoothing));
      }
    }
    const toFocus = this.v.subVectors(this.focus, this.base);
    if (this.recenterPending) {
      this.yawOffset = headingOf(toFocus) - (this.hasSensor ? this.phoneHeading() : 0);
      this.recenterPending = false;
    }
    if (this.hasSensor) {
      camera.quaternion.setFromAxisAngle(UP, this.yawOffset + this.dragYaw).multiply(this.smooth);
    } else {
      const pitch = clamp(Math.atan2(toFocus.y, Math.hypot(toFocus.x, toFocus.z)) + this.dragPitch, -1.45, 1.45);
      camera.quaternion.setFromEuler(this.euler.set(pitch, this.yawOffset + this.dragYaw, 0, 'YXZ'));
    }
    if (this.view?.drag === 'orbit') {
      camera.position.subVectors(this.base, this.focus).applyAxisAngle(UP, this.dragYaw).multiplyScalar(this.zoom).add(this.focus);
    } else {
      camera.position.copy(this.base);
    }
    camera.updateMatrixWorld();
  }

  /** Headset VR: from the viewer's pose (column-major 4×4, metres) at the start or after Recenter. */
  alignHeadset(viewer: ArrayLike<number>, tanV: number, tanH: number): void {
    this.resolvePose(tanV, tanH);
    this.m.fromArray(Array.from(viewer)).decompose(this.v, this.q, this.s);
    const eye = this.s.copy(this.v);
    const forward = this.v.set(0, 0, -1).applyQuaternion(this.q);
    const headHeading = Math.abs(forward.y) > 0.95 ? 0 : headingOf(forward);
    const front = headingOf(this.v.subVectors(this.focus, this.base));
    const scale = 1 / this.unit();
    // world = T(eye) · Ry(head) · S(1/unit) · Ry(-front) · T(-viewpoint) · scene
    this.headsetMatrix
      .makeTranslation(-this.base.x, -this.base.y, -this.base.z)
      .premultiply(this.m.makeRotationY(-front))
      .premultiply(this.m.makeScale(scale, scale, scale))
      .premultiply(this.m.makeRotationY(headHeading))
      .premultiply(this.m.makeTranslation(eye.x, eye.y, eye.z));
    this.alignPending = false;
    this.recenterPending = false;
  }

  private resolvePose(tanV: number, tanH: number): void {
    if (!this.view) {
      this.base.copy(this.fallbackBase);
      this.focus.copy(this.fallbackFocus);
      return;
    }
    const { position, target } = this.view.pose(tanV, tanH);
    this.base.fromArray(position);
    this.focus.fromArray(target);
    if (this.base.distanceToSquared(this.focus) < 1e-10) this.focus.z -= 1;
  }

  /** Which way the phone faces (its top when it is held flat). */
  private phoneHeading(): number {
    const forward = this.v.set(0, 0, -1).applyQuaternion(this.smooth);
    if (Math.abs(forward.y) < 0.9) return headingOf(forward);
    const top = this.v.set(0, 1, 0).applyQuaternion(this.smooth);
    if (forward.y > 0) top.negate();
    return headingOf(top);
  }
}

/** One-finger drag and two-finger pinch on the 3D view in Magic Window. */
export class TouchLook {
  private readonly cam: VrCamera;
  private readonly points = new Map<number, { x: number; y: number }>();
  private width = 1;
  private height = 1;
  private spreadAtStart = 0;

  constructor(cam: VrCamera) {
    this.cam = cam;
  }

  down(id: number, x: number, y: number, width: number, height: number): void {
    this.points.set(id, { x, y });
    this.width = width;
    this.height = height;
    this.spreadAtStart = this.spread();
  }

  move(id: number, x: number, y: number): void {
    const point = this.points.get(id);
    if (!point) return;
    if (this.points.size === 1) this.cam.drag(x - point.x, y - point.y, this.width, this.height);
    point.x = x;
    point.y = y;
    if (this.points.size === 2) {
      const spread = this.spread();
      if (this.spreadAtStart > 0 && spread > 0) this.cam.pinch(spread / this.spreadAtStart);
      this.spreadAtStart = spread;
    }
  }

  up(id: number): void {
    this.points.delete(id);
    this.spreadAtStart = this.spread();
  }

  private spread(): number {
    if (this.points.size !== 2) return 0;
    const [a, b] = [...this.points.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}

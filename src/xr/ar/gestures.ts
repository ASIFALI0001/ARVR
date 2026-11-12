// Touch gestures on the AR view: a tap places the model; once placed, one
// finger slides it over its surface and two fingers pinch to resize it and
// twist to turn it.
import { Matrix4, Vector3, type Camera } from 'three';
import type { ArPlacement } from './arTypes';

const TAP_PX = 10;
const TAP_MS = 450;

interface Point {
  x: number;
  y: number;
}

export class ArGestures {
  private readonly placement: ArPlacement;
  private readonly getCamera: () => Camera | null;
  private readonly pointers = new Map<number, Point>();
  private start: (Point & { t: number }) | null = null;
  private mode: 'none' | 'drag' | 'pinch' = 'none';
  private readonly dragStart = new Vector3();
  private readonly dragFrom = new Vector3();
  private pinchDistance = 1;
  private pinchAngle = 0;
  private pinchFrom = 1;
  private yawFrom = 0;
  private readonly inverse = new Matrix4();
  private readonly origin = new Vector3();
  private readonly direction = new Vector3();
  private readonly hit = new Vector3();

  constructor(placement: ArPlacement, getCamera: () => Camera | null) {
    this.placement = placement;
    this.getCamera = getCamera;
  }

  /** True while a finger is moving the model (taps on 3D parts should wait). */
  get busy(): boolean {
    return this.mode !== 'none';
  }

  down(id: number, x: number, y: number, t: number): void {
    this.pointers.set(id, { x, y });
    if (this.pointers.size === 1) {
      this.start = { x, y, t };
      this.mode = 'none';
    } else if (this.pointers.size === 2) {
      this.start = null;
      this.startPinch();
    }
  }

  move(id: number, x: number, y: number): void {
    const point = this.pointers.get(id);
    if (!point) return;
    point.x = x;
    point.y = y;
    if (!this.placement.placed) return;
    if (this.pointers.size >= 2) {
      if (this.mode !== 'pinch') this.startPinch();
      this.updatePinch();
      return;
    }
    if (this.mode === 'none' && this.start && Math.hypot(x - this.start.x, y - this.start.y) > TAP_PX) {
      if (this.rayToSurface(this.start.x, this.start.y, this.dragStart)) {
        this.dragFrom.copy(this.placement.position);
        this.mode = 'drag';
      }
    }
    if (this.mode === 'drag' && this.rayToSurface(x, y, this.hit)) {
      this.placement.moveTo(this.dragFrom.x + this.hit.x - this.dragStart.x, this.dragFrom.z + this.hit.z - this.dragStart.z);
    }
  }

  /** Returns true when the touch was a tap. */
  up(id: number, x: number, y: number, t: number): boolean {
    this.pointers.delete(id);
    const start = this.start;
    const tap = this.pointers.size === 0 && this.mode === 'none' && start != null && Math.hypot(x - start.x, y - start.y) <= TAP_PX && t - start.t <= TAP_MS;
    if (this.pointers.size <= 1) {
      // After a pinch, lifting one finger does not start a drag until it moves again from rest.
      this.mode = 'none';
      this.start = null;
    }
    return tap;
  }

  cancel(id: number): void {
    this.pointers.delete(id);
    if (this.pointers.size <= 1) {
      this.mode = 'none';
      this.start = null;
    }
  }

  private pair(): [Point, Point] | null {
    const [a, b] = [...this.pointers.values()];
    return a && b ? [a, b] : null;
  }

  private startPinch(): void {
    const pair = this.pair();
    if (!pair) return;
    const [a, b] = pair;
    this.pinchDistance = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    this.pinchAngle = Math.atan2(b.y - a.y, b.x - a.x);
    this.pinchFrom = this.placement.pinch;
    this.yawFrom = this.placement.yaw;
    this.mode = 'pinch';
  }

  private updatePinch(): void {
    const pair = this.pair();
    if (!pair) return;
    const [a, b] = pair;
    this.placement.scaleTo((this.pinchFrom * Math.hypot(b.x - a.x, b.y - a.y)) / this.pinchDistance);
    const turn = Math.atan2(b.y - a.y, b.x - a.x) - this.pinchAngle;
    // A clockwise twist on screen turns the model clockwise as seen from above.
    this.placement.turnTo(this.yawFrom - Math.atan2(Math.sin(turn), Math.cos(turn)));
  }

  /** Where the line of sight through a screen point meets the model's (horizontal) surface. */
  private rayToSurface(x: number, y: number, out: Vector3): boolean {
    const camera = this.getCamera();
    if (!camera) return false;
    this.inverse.copy(camera.projectionMatrix).invert();
    this.origin.setFromMatrixPosition(camera.matrixWorld);
    this.direction
      .set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1, 0.5)
      .applyMatrix4(this.inverse)
      .applyMatrix4(camera.matrixWorld)
      .sub(this.origin)
      .normalize();
    if (Math.abs(this.direction.y) < 1e-3) return false;
    const distance = (this.placement.position.y - this.origin.y) / this.direction.y;
    if (distance <= 0 || distance > 30) return false;
    out.copy(this.origin).addScaledVector(this.direction, distance);
    return true;
  }
}

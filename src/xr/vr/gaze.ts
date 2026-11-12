// Picking without a finger. Cardboard: what the middle of the view points at, and a
// "click" on it after a steady look, with the same rules as a tap (nearest hit first,
// then up through its parents until a handler stops the event). Magic Window: whether
// a touch starts on something that drags itself (e.g. the Moon), so the view stays put.
import { Raycaster, Vector2, Vector3, type Intersection } from 'three';
// The class itself: @react-three/xr's pointer events add members to the `three` export of
// Object3D only, which the objects in hits (Mesh, Group…) do not get.
import type { Object3D } from 'three/src/core/Object3D.js';
import type { RootState } from '@react-three/fiber';

type Handler = (event: unknown) => void;
interface WithHandlers {
  __r3f?: { handlers?: Partial<Record<string, Handler>> };
}

const handlerOf = (object: Object3D, name: string): Handler | undefined => (object as WithHandlers).__r3f?.handlers?.[name];

/** The 3D objects with tap handlers that the ray passes through, nearest first (as R3F finds them). */
export function intersectInteractive(state: RootState, raycaster: Raycaster): Intersection[] {
  const seen = new Set<string>();
  const hits: Intersection[] = [];
  for (const object of state.internal.interaction) {
    for (const hit of raycaster.intersectObject(object as unknown as Object3D, true)) {
      const id = `${hit.object.uuid}/${hit.index ?? ''}/${hit.instanceId ?? ''}`;
      if (seen.has(id)) continue;
      seen.add(id);
      hits.push(hit);
    }
  }
  return hits.sort((a, b) => a.distance - b.distance);
}

export interface GazeTarget {
  /** The object whose handler a click would reach first. */
  object: Object3D;
  hit: Intersection;
}

/**
 * The first object along the hits with this handler. A VR card's background
 * (`userData.gazeBlock`) hides what is behind it.
 */
export function targetOf(hits: Intersection[], handler = 'onClick'): GazeTarget | null {
  for (const hit of hits) {
    for (let object: Object3D | null = hit.object; object; object = object.parent) {
      if (object.userData.gazeBlock) return null;
      if (handlerOf(object, handler)) return { object, hit };
    }
  }
  return null;
}

const noCapture = { hasPointerCapture: () => false, setPointerCapture: () => {}, releasePointerCapture: () => {} };
const nativeEvent = { type: 'click', pointerId: -1, button: 0, stopPropagation: () => {}, preventDefault: () => {} };

function eventFor(state: RootState, raycaster: Raycaster, hits: Intersection[], hit: Intersection, eventObject: Object3D, stop: () => void) {
  return {
    ...hit,
    eventObject,
    intersections: hits.map((h) => ({ ...h, eventObject })),
    pointer: new Vector2(),
    unprojectedPoint: new Vector3(0, 0, 0).unproject(state.camera),
    ray: raycaster.ray,
    camera: state.camera,
    // Not a drag: a look counts as a tap (see isTap).
    delta: 0,
    stopped: false,
    stopPropagation: stop,
    target: noCapture,
    currentTarget: noCapture,
    nativeEvent,
  };
}

/** A click from the gaze: every onClick along the hits, nearest first, until one stops it. */
export function fireClick(state: RootState, raycaster: Raycaster, hits: Intersection[]): void {
  let stopped = false;
  const stop = () => {
    stopped = true;
  };
  for (const hit of hits) {
    for (let object: Object3D | null = hit.object; object && !stopped; object = object.parent) {
      if (object.userData.gazeBlock) return;
      handlerOf(object, 'onClick')?.(eventFor(state, raycaster, hits, hit, object, stop));
    }
    if (stopped) return;
  }
}

/** Hover in and out for the looked-at object (e.g. a planet lights up). */
export function fireHover(state: RootState, raycaster: Raycaster, target: GazeTarget, name: 'onPointerOver' | 'onPointerOut'): void {
  handlerOf(target.object, name)?.(eventFor(state, raycaster, [target.hit], target.hit, target.object, () => {}));
}

const pickRay = new Raycaster();
const ndc = new Vector2();

/** True when a touch at this point lands on an object with its own drag (onPointerDown). */
export function grabsPointer(state: RootState, clientX: number, clientY: number): boolean {
  const rect = state.gl.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  pickRay.setFromCamera(ndc, state.camera);
  return targetOf(intersectInteractive(state, pickRay), 'onPointerDown') != null;
}

/** How far the gaze may wander (about 4°) and still count as one steady look. */
const STEADY = Math.cos((4 * Math.PI) / 180);
/** Nothing is selected in the first moments, while the phone goes into the viewer. */
const SETTLE_MS = 2000;

/**
 * Cardboard: a steady look (`ms`) at a spot on something selectable selects what is there,
 * once per look. Looking at another spot of the same model (one mesh, many parts) is a new look.
 */
export class Dwell {
  readonly ms: number;
  target: GazeTarget | null = null;
  private since = 0;
  private fired = false;
  /** When selecting starts (set on the first look). */
  private readyAt = -1;
  private readonly anchor = new Vector3();

  constructor(ms: number) {
    this.ms = ms;
  }

  /**
   * The new target; returns how far the look has come (0–1), whether to click now, and,
   * when the target changed, the one that was looked at before.
   */
  update(next: GazeTarget | null, dir: Vector3, now: number): { progress: number; fire: boolean; changed: boolean; previous: GazeTarget | null } {
    if (this.readyAt < 0) this.readyAt = now + SETTLE_MS;
    const previous = this.target;
    this.target = next;
    const changed = next?.object !== previous?.object;
    if (changed || this.anchor.dot(dir) < STEADY) {
      this.anchor.copy(dir);
      this.since = now;
      this.fired = false;
      return { progress: 0, fire: false, changed, previous: changed ? previous : null };
    }
    if (!next || this.fired) return { progress: 0, fire: false, changed: false, previous: null };
    // A look that started while the phone was going into the viewer counts from the end of that moment.
    const progress = Math.min(1, Math.max(0, now - Math.max(this.since, this.readyAt)) / this.ms);
    if (progress < 1) return { progress, fire: false, changed: false, previous: null };
    this.fired = true;
    return { progress: 1, fire: true, changed: false, previous: null };
  }
}

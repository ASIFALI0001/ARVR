// Pieces a screen puts in its 3D scene for Magic Window and VR.
import { useEffect, type ReactNode } from 'react';
import type { Vector3Tuple } from 'three';
import { useAr } from '../ar/arTypes';
import type { VrView } from './vrCamera';
import { useVr } from './vrContext';

interface VrViewpointProps {
  /** Where you stand (scene units). */
  position?: Vector3Tuple;
  /** What you face at the start and after Recenter. */
  target?: Vector3Tuple;
  /** Position and target for a field of view (e.g. to frame a model); used instead of position/target. */
  fit?: VrView['pose'];
  /** 'orbit' (default): a drag turns you around the target. 'look': a drag turns your head. */
  drag?: VrView['drag'];
  /** Scene units per metre in VR (default: the target looks 1.2 m away). */
  unit?: number;
}

/**
 * Where you stand on this screen in Magic Window and VR: you look around from here by
 * moving the phone. Keep the target near eye level (the phone's tilt is real).
 */
export function VrViewpoint({ position = [0, 0, 5], target = [0, 0, 0], fit, drag = 'orbit', unit }: VrViewpointProps) {
  const { kind, setView, clearView } = useVr();
  const [px, py, pz] = position;
  const [tx, ty, tz] = target;
  useEffect(() => {
    if (!kind) return;
    const view: VrView = { pose: fit ?? (() => ({ position: [px, py, pz], target: [tx, ty, tz] })), drag, unit };
    setView(view);
    return () => clearView(view);
  }, [kind, setView, clearView, fit, px, py, pz, tx, ty, tz, drag, unit]);
  return null;
}

/**
 * Its children only in the 3D view: not in AR, Magic Window or VR, where the phone
 * (or headset) moves the camera. For the 3D camera controls.
 */
export function OnlyIn3d({ children }: { children: ReactNode }) {
  const ar = useAr();
  const { kind } = useVr();
  return ar.active || kind ? null : <>{children}</>;
}

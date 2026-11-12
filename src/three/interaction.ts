// Small helpers for touch interaction with 3D objects.

/** Max finger/mouse movement (px) between down and up that still counts as a tap. */
export const TAP_SLOP_PX = 8;

/**
 * True when a click on a 3D object was a real tap, not the end of a drag that
 * rotated the camera. R3F puts the pointer travel distance in `event.delta`.
 * In AR/VR the clicks come from XR pointers, whose `delta` getter throws; those
 * clicks are already limited to quick taps, so they count.
 */
export function isTap(event: { delta: number }): boolean {
  try {
    return !(event.delta > TAP_SLOP_PX);
  } catch {
    return true;
  }
}

/** A short vibration on selection, where the phone supports it (Android). */
export function haptic(ms = 10): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}

import { canGoBack, setQuery } from '../router/router';
import type { DeviceCapabilities } from './capabilities';

export type ViewMode = '3d' | 'magic' | 'ar-place' | 'ar-marker' | 'cardboard';

export interface ViewModeInfo {
  id: ViewMode;
  name: string;
  short: string;
  description: string;
}

export const VIEW_MODES: readonly ViewModeInfo[] = [
  { id: '3d', name: '3D', short: '3D', description: 'One finger rotates. Two fingers pinch to zoom and move.' },
  { id: 'magic', name: 'Motion (Magic Window)', short: 'Motion', description: 'Move your phone to look around — VR without a headset.' },
  { id: 'ar-place', name: 'AR — Place in Room', short: 'AR Room', description: 'Put the model on your floor or table, then walk around it.' },
  { id: 'ar-marker', name: 'AR — Marker', short: 'AR Marker', description: 'Point the camera at a printed picture and the model appears on it.' },
  { id: 'cardboard', name: 'VR (Cardboard)', short: 'VR', description: 'Split screen for a cardboard viewer. Look at things to select them.' },
];

/** Modes built so far (see PHASES.md). */
export const IMPLEMENTED_MODES: readonly ViewMode[] = ['3d', 'magic', 'ar-place', 'ar-marker', 'cardboard'];

/**
 * A real VR headset (Quest, Pico… or a PC headset): VR opens there as WebXR. Phones are left
 * out on purpose: some report `immersive-vr` too, but Cardboard mode works better on them.
 */
export function hasHeadsetVr(caps: DeviceCapabilities): boolean {
  return caps.webxrVR && (caps.isHeadset || !caps.isMobile);
}

/**
 * The phone (or headset) moves the camera in these modes, so the buttons that move the
 * 3D camera (zoom, reset view, fly to) are hidden.
 */
export function isPhoneCamera(mode: string | null): boolean {
  return mode === 'magic' || mode === 'ar-place' || mode === 'ar-marker' || mode === 'cardboard';
}

/** What the current screen offers (AR needs the screen's support, not just the phone's). */
export interface ScreenModes {
  ar?: boolean;
  /** The screen has a printed AR card. */
  marker?: boolean;
}

export interface ModeAvailability {
  available: boolean;
  /** One-line reason when not available. */
  reason?: string;
  status: 'ok' | 'soon' | 'unsupported' | 'checking';
}

export function modeAvailability(mode: ViewMode, caps: DeviceCapabilities, screen: ScreenModes = {}): ModeAvailability {
  let reason: string | undefined;
  let checking = false;
  switch (mode) {
    case 'cardboard':
      if (hasHeadsetVr(caps)) break;
      if (!caps.secure) reason = 'Needs a secure (https://) link.';
      else if (!caps.gyro) reason = 'Needs a phone with a motion sensor.';
      break;
    case 'magic':
      if (!caps.secure) reason = 'Needs a secure (https://) link.';
      else if (!caps.gyro) reason = 'Needs a phone with a motion sensor.';
      break;
    case 'ar-place':
      if (!caps.secure) reason = 'Needs a secure (https://) link.';
      else if (caps.isIOS) {
        if (!caps.quickLook) reason = 'Needs Safari on iPhone or iPad.';
      } else if (!caps.ready) checking = true;
      else if (!caps.webxrAR) reason = 'Needs an Android phone with Chrome and Google Play Services for AR.';
      break;
    case 'ar-marker':
      if (!caps.secure) reason = 'Needs a secure (https://) link.';
      else if (!caps.camera) reason = 'Needs a camera.';
      break;
    default:
      break;
  }
  if (reason) return { available: false, reason, status: 'unsupported' };
  if (checking) return { available: false, reason: 'Checking this phone…', status: 'checking' };
  if (!IMPLEMENTED_MODES.includes(mode)) return { available: false, reason: 'Coming soon', status: 'soon' };
  if (mode === 'ar-place' && !screen.ar) return { available: false, reason: 'Not on this screen yet', status: 'soon' };
  if (mode === 'ar-marker' && !screen.marker) return { available: false, reason: 'Not on this screen yet', status: 'soon' };
  return { available: true, status: 'ok' };
}

/** Back to the 3D view. The mode picker added a history entry, so going back keeps the history clean. */
export function leaveViewMode(): void {
  if (canGoBack()) window.history.back();
  else setQuery({ mode: undefined }, { replace: true });
}

export function parseViewMode(value: string | null): ViewMode {
  return VIEW_MODES.some((m) => m.id === value) ? (value as ViewMode) : '3d';
}

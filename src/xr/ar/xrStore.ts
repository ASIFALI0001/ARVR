// The WebXR store for AR "Place in Room". Loaded only when AR is opened, so the
// XR library is not part of every 3D screen.
import { createXRStore, type XRStore } from '@react-three/xr';

let sharedStore: XRStore | null = null;

/**
 * One XR store for the whole app. Its DOM overlay is the app root, so each screen's
 * own buttons and cards stay usable in AR. (The store moves its overlay element to
 * the end of <body>; for #root that is harmless.)
 */
export function getArStore(): XRStore {
  sharedStore ??= createXRStore({
    offerSession: false,
    enterGrantedSession: false,
    // Desktop testing: an emulated headset in a synthetic room, looking down at the floor (dev, localhost only).
    emulate: import.meta.env.DEV ? { type: 'metaQuest3', headset: { position: [0, 1.5, 0.4], rotation: [-0.7, 0, 0] }, syntheticEnvironment: 'living_room' } : false,
    domOverlay: document.getElementById('root') ?? true,
    hitTest: true,
    anchors: true,
    planeDetection: false,
    meshDetection: false,
    handTracking: false,
    bodyTracking: false,
    layers: false,
    depthSensing: false,
    controller: false,
    hand: false,
    gaze: false,
    transientPointer: false,
    // Taps on 3D parts use the page's own touch events (R3F) with the AR camera, as in 3D.
    screenInput: false,
  });
  return sharedStore;
}

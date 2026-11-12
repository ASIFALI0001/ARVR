// What a screen's 3D scene reads in Magic Window and VR: which mode is on, and where
// to register the screen's viewpoint (see VrViewpoint).
import { createContext, useContext } from 'react';
import type { VrKind, VrView } from './vrCamera';

export interface VrContextValue {
  /** Magic Window, Cardboard or a headset: the phone (or headset) moves the camera. */
  kind: VrKind | null;
  setView: (view: VrView) => void;
  clearView: (view: VrView) => void;
}

const noop = () => {};
export const VrContext = createContext<VrContextValue>({ kind: null, setView: noop, clearView: noop });
export const useVr = () => useContext(VrContext);

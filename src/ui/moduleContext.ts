// Lets a screen's 3D viewer talk to the screen frame (ModuleShell) around it.
import { createContext, useContext } from 'react';

/**
 * 'ui': in an AR session (AR buttons replace the top bar); 'overlay': also over the camera image
 * (WebXR draws it: page see-through, canvas hidden); 'marker': the camera image is a video behind
 * the canvas (page see-through, canvas shown); 'vr': Cardboard's side-by-side view (the page's own
 * controls hidden: the phone is in a viewer).
 */
export type ArLook = 'none' | 'ui' | 'overlay' | 'marker' | 'vr';

export interface ModuleContextValue {
  /** The 3D viewer on this screen supports AR "Place in Room". */
  setArSupported: (supported: boolean) => void;
  /** The screen has a printed AR card (AR Marker). */
  setMarkerSupported: (supported: boolean) => void;
  setArLook: (look: ArLook) => void;
  /** Magic Window: what the top bar's Recenter button does (null: no button). */
  setRecenter: (recenter: (() => void) | null) => void;
}

const noop = () => {};
export const ModuleContext = createContext<ModuleContextValue>({ setArSupported: noop, setMarkerSupported: noop, setArLook: noop, setRecenter: noop });
export const useModuleContext = () => useContext(ModuleContext);

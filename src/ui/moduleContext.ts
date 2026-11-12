// Lets a screen's 3D viewer talk to the screen frame (ModuleShell) around it.
import { createContext, useContext } from 'react';

/**
 * 'ui': in an AR session (AR buttons replace the top bar); 'overlay': also over the camera image
 * (WebXR draws it: page see-through, canvas hidden); 'marker': the camera image is a video behind
 * the canvas (page see-through, canvas shown).
 */
export type ArLook = 'none' | 'ui' | 'overlay' | 'marker';

export interface ModuleContextValue {
  /** The 3D viewer on this screen supports AR "Place in Room". */
  setArSupported: (supported: boolean) => void;
  /** The screen has a printed AR card (AR Marker). */
  setMarkerSupported: (supported: boolean) => void;
  setArLook: (look: ArLook) => void;
}

const noop = () => {};
export const ModuleContext = createContext<ModuleContextValue>({ setArSupported: noop, setMarkerSupported: noop, setArLook: noop });
export const useModuleContext = () => useContext(ModuleContext);

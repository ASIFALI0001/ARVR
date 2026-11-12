// Lets a screen's 3D viewer talk to the screen frame (ModuleShell) around it.
import { createContext, useContext } from 'react';

/** 'ui': in an AR session (AR buttons replace the top bar); 'overlay': also over the camera image (page see-through). */
export type ArLook = 'none' | 'ui' | 'overlay';

export interface ModuleContextValue {
  /** The 3D viewer on this screen supports AR "Place in Room". */
  setArSupported: (supported: boolean) => void;
  setArLook: (look: ArLook) => void;
}

const noop = () => {};
export const ModuleContext = createContext<ModuleContextValue>({ setArSupported: noop, setArLook: noop });
export const useModuleContext = () => useContext(ModuleContext);

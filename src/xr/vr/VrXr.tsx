// The WebXR part of headset VR (loaded only then): connects the VR store to the renderer.
// The headset's controllers (or hands) point at 3D parts and select them with the
// screen's own tap handlers.
import { useEffect } from 'react';
import { XR, type XRStore } from '@react-three/xr';

interface VrXrProps {
  store: XRStore;
  /** Tells the page when VR can start (the store is connected to the renderer). */
  onConnected: (connected: boolean) => void;
}

/** Sits next to the scene (not around it), so entering VR never remounts the scene. */
export default function VrXr({ store, onConnected }: VrXrProps) {
  useEffect(() => {
    onConnected(true);
    return () => onConnected(false);
  }, [onConnected]);
  return <XR store={store} />;
}

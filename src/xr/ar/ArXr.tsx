// The WebXR part of AR "Place in Room" (loaded only in AR): connects the XR store
// to the renderer, finds the surface under the middle of the screen, places the
// model on a tap, and keeps it on an anchor.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { XR, useXRHitTest, type XRStore } from '@react-three/xr';
import { Matrix4, Vector3 } from 'three';
import type { ArPlacement } from './arTypes';

interface ArXrProps {
  store: XRStore;
  /** Tells the page when AR can start (the store is connected to the renderer). */
  onConnected: (connected: boolean) => void;
  placement: ArPlacement;
  placed: boolean;
  onSurface: (found: boolean) => void;
  onPlaced: () => void;
}

/** Sits next to the scene (not around it), so starting AR never remounts the scene. */
export default function ArXr({ store, onConnected, ...logic }: ArXrProps) {
  // <XR> connects the store to the renderer while it renders, so after mounting AR can start.
  useEffect(() => {
    onConnected(true);
    return () => onConnected(false);
  }, [onConnected]);
  return (
    <XR store={store}>
      <ArXrLogic {...logic} />
    </XR>
  );
}

function ArXrLogic({ placement, placed, onSurface, onPlaced }: Omit<ArXrProps, 'store' | 'onConnected'>) {
  const get = useThree((state) => state.get);
  const matrix = useMemo(() => new Matrix4(), []);
  const anchorMatrix = useMemo(() => new Matrix4(), []);
  const viewer = useMemo(() => new Vector3(), []);
  const found = useRef(false);

  // The surface under the middle of the screen. Only horizontal ones (floor, tables):
  // the hit pose's y axis is the surface normal, so its y component must point up.
  useXRHitTest(
    placed
      ? undefined
      : (results, getWorldMatrix) => {
          let hit: XRHitTestResult | null = null;
          for (const result of results) {
            if (getWorldMatrix(matrix, result) && matrix.elements[5] > 0.8) {
              hit = result;
              break;
            }
          }
          placement.setSurface(hit ? matrix : null);
          if ((hit != null) !== found.current) {
            found.current = hit != null;
            onSurface(found.current);
          }
          // A tap asked to place: do it in this frame, so the anchor can be made from this hit.
          if (hit && placement.placeRequested) {
            get().camera.getWorldPosition(viewer);
            if (placement.placeAtSurface(viewer, performance.now())) {
              hit.createAnchor?.().then(
                (anchor) => placement.setPendingAnchor(anchor),
                () => {},
              );
              onPlaced();
            }
          }
        },
    'viewer',
  );

  // Follow the anchor as the phone refines its map of the room.
  useFrame((state, _delta, frame?: XRFrame) => {
    const anchor = placement.pendingAnchor ?? placement.anchor;
    if (!anchor || !frame) return;
    const reference = state.gl.xr.getReferenceSpace();
    const pose = reference ? frame.getPose(anchor.anchorSpace, reference) : undefined;
    if (!pose) return;
    anchorMatrix.fromArray(pose.transform.matrix);
    if (anchor === placement.pendingAnchor) placement.attachAnchor(anchor, anchorMatrix);
    else placement.followAnchor(anchorMatrix);
  });
  return null;
}

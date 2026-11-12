// In AR Marker the phone's camera image is the background: the 3D camera sits at the
// origin with the tracker's field of view, so the scene lines up with the card in the
// image. The 3D view's own camera settings come back afterwards.
import { useEffect, useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import type { MarkerProjection } from './useMarkerController';

export function MarkerCamera({ projection }: { projection: MarkerProjection | null }) {
  const get = useThree((state) => state.get);

  useLayoutEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    const saved = { fov: camera.fov, near: camera.near, far: camera.far, position: camera.position.clone(), quaternion: camera.quaternion.clone() };
    return () => {
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.quaternion);
      Object.assign(camera, { fov: saved.fov, near: saved.near, far: saved.far });
      camera.updateProjectionMatrix();
    };
  }, [get]);

  useEffect(() => {
    if (!projection) return;
    const camera = get().camera as PerspectiveCamera;
    camera.position.set(0, 0, 0);
    camera.quaternion.identity();
    Object.assign(camera, { fov: projection.fov, near: projection.near, far: projection.far });
    camera.updateProjectionMatrix();
  }, [get, projection]);

  return null;
}

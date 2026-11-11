import { useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';

interface CameraPoseProps {
  position: [number, number, number];
  target?: [number, number, number];
}

/**
 * Puts the camera at a starting pose when mounted. Give it a `key` (e.g. the
 * sub-view id) so switching tabs inside one canvas resets the view.
 */
export function CameraPose({ position, target = [0, 0, 0] }: CameraPoseProps) {
  const get = useThree((state) => state.get);
  const [px, py, pz] = position;
  const [tx, ty, tz] = target;
  useLayoutEffect(() => {
    const { camera } = get();
    camera.position.set(px, py, pz);
    camera.lookAt(tx, ty, tz);
    camera.updateMatrixWorld();
  }, [get, px, py, pz, tx, ty, tz]);
  return null;
}

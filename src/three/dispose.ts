import { useEffect } from 'react';

/**
 * Dispose a three.js object (geometry, material, texture…) when it is replaced
 * or when the component unmounts. R3F does not dispose objects that we create
 * ourselves and pass in as props.
 */
export function useDisposable<T extends { dispose(): void }>(object: T): T {
  useEffect(() => () => object.dispose(), [object]);
  return object;
}

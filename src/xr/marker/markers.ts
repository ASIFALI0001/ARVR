// The printed AR cards (public/markers/, made by scripts/make-markers.mjs) and typed
// access to MindAR, the image tracker (vendored in public/vendor/, loaded only when needed).
import { assetUrl } from '../../three/assets';

export type MarkerId = 'body' | 'heart' | 'brain' | 'solar';

export interface MarkerCard {
  id: MarkerId;
  /** Shown in hints: "Point the camera at the heart card". */
  name: string;
}

export const MARKER_CARDS: Record<MarkerId, MarkerCard> = {
  body: { id: 'body', name: 'body card' },
  heart: { id: 'heart', name: 'heart card' },
  brain: { id: 'brain', name: 'brain card' },
  solar: { id: 'solar', name: 'Solar System card' },
};

/** The card picture (also the printed card). */
export const cardImageUrl = (id: MarkerId) => assetUrl(`markers/${id}.jpg`);
/** MindAR's compiled tracking data for one card. */
export const cardTrackingUrl = (id: MarkerId) => assetUrl(`markers/${id}.mind`);
/** The page with all cards, ready to print. */
export const PRINT_CARDS_URL = assetUrl('markers/index.html');

// ---------------------------------------------------------------- MindAR (vendored, untyped)

export type MindarUpdate = { type: 'updateMatrix'; targetIndex: number; worldMatrix: number[] | null } | { type: 'processDone' };

export interface MindarControllerOptions {
  inputWidth: number;
  inputHeight: number;
  onUpdate?: (update: MindarUpdate) => void;
  maxTrack?: number;
  /** Frames a card must be seen before it counts as found / missed before it counts as lost. */
  warmupTolerance?: number;
  missTolerance?: number;
  /** One Euro filter: lower = steadier but slower to follow. */
  filterMinCF?: number;
  filterBeta?: number;
}

export interface MindarController {
  readonly inputWidth: number;
  readonly inputHeight: number;
  readonly worker?: Worker;
  addImageTargets(url: string): Promise<{ dimensions: Array<[number, number]> }>;
  /** Warms up the GPU (builds the shaders) before tracking. */
  dummyRun(input: HTMLVideoElement): void;
  processVideo(input: HTMLVideoElement): void;
  stopProcessVideo(): void;
  /** OpenGL projection for the camera image (column-major). */
  getProjectionMatrix(): number[];
  dispose(): void;
}

interface Mindar {
  Controller: new (options: MindarControllerOptions) => MindarController;
}

let loading: Promise<Mindar> | null = null;

const loadedMindar = () => (window as { MINDAR?: { IMAGE?: Mindar } }).MINDAR?.IMAGE;

/**
 * Loads MindAR once (2.2 MB, with its own TensorFlow.js). A plain module <script> (its entry
 * file publishes window.MINDAR.IMAGE): Vite's dev server refuses import() of files in public/.
 */
export function loadMindar(): Promise<Mindar> {
  loading ??= new Promise<Mindar>((resolve, reject) => {
    const ready = loadedMindar();
    if (ready) return resolve(ready);
    const script = document.createElement('script');
    script.type = 'module';
    script.src = assetUrl('vendor/mind-ar-1.2.5/mindar-image.prod.js');
    const fail = () => {
      script.remove();
      loading = null; // try again next time
      reject(new Error('MindAR could not load'));
    };
    script.onload = () => {
      const image = loadedMindar();
      if (image) resolve(image);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

// The page side of AR Marker: the camera, MindAR tracking the screen's printed card,
// the projection that lines the 3D scene up with the camera image, and stopping
// everything cleanly (exit, errors, the app going to the background).
import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic } from '../../three/interaction';
import type { Vector3 } from 'three';
import type { ArSize } from '../ar/arTypes';
import { leaveViewMode } from '../viewModes';
import { MarkerPose } from './markerPose';
import { cardTrackingUrl, loadMindar, type MarkerId, type MindarController } from './markers';

export interface MarkerProjection {
  fov: number;
  near: number;
  far: number;
}

export type MarkerStatus = 'idle' | 'starting' | 'running';

/** Fits the model's footprint on the card (in card widths), at most `maxHeight` card widths tall. */
const onCard = (footprint: number, maxHeight: number) => (size: Vector3) =>
  Math.min(footprint / Math.max(size.x, size.z, 1e-6), maxHeight / Math.max(size.y, 1e-6));

/** On the card: the model stands within the card; big: twice that. */
const DEFAULT_SIZES: ArSize[] = [
  { id: 'card', label: 'On the card', scale: onCard(0.8, 1.2) },
  { id: 'big', label: 'Big', scale: onCard(1.6, 2.4) },
];

// MindAR's advice against jitter: a steadier pose that follows a little more slowly.
const FILTER_MIN_CF = 0.0001;
const FILTER_BETA = 0.01;

function cameraError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'The camera is blocked for this site. Allow it in the browser’s site settings, then try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device.';
  if (name === 'NotReadableError') return 'The camera is busy in another app. Close that app, then try again.';
  return 'The camera could not start. Try again, or go back to 3D.';
}

/** Field of view etc. so the 3D scene lines up with the camera image (shown with object-fit: cover). */
function projectionFor(controller: MindarController, video: HTMLVideoElement): MarkerProjection {
  const proj = controller.getProjectionMatrix();
  const box = video.parentElement ?? video;
  const shownHeight = Math.max(box.clientWidth / video.videoWidth, box.clientHeight / video.videoHeight) * video.videoHeight;
  // 1 / proj[5] = tan(half the field of view) over the whole camera image; only part of it is shown.
  const fov = (2 * Math.atan((1 / proj[5]) * (box.clientHeight / shownHeight)) * 180) / Math.PI;
  return { fov, near: proj[14] / (proj[10] - 1), far: proj[14] / (proj[10] + 1) };
}

/** Shows a camera stream in the video element (null clears it). */
function showStream(element: HTMLVideoElement, stream: MediaStream | null): void {
  element.srcObject = stream;
}

/**
 * MindAR reads each frame with drawImage(video, 0, 0, video.width, video.height): the width and
 * height attributes must be the camera's size (CSS still sizes the element on screen).
 */
function matchVideoSize(element: HTMLVideoElement): void {
  element.width = element.videoWidth;
  element.height = element.videoHeight;
}

interface Run {
  stream: MediaStream | null;
  controller: MindarController | null;
  cancelled: boolean;
}

export interface MarkerController {
  card: MarkerId | null;
  status: MarkerStatus;
  /** The camera runs and the card is being looked for (or tracked). */
  active: boolean;
  tracked: boolean;
  error: string | null;
  notice: string | null;
  pose: MarkerPose;
  projection: MarkerProjection | null;
  sizes: ArSize[];
  size: ArSize;
  setSize: (id: string) => void;
  start: () => void;
  exit: () => void;
}

/** `getVideo` returns the <video> element that shows the camera image (behind the 3D canvas). */
export function useMarkerController(card: MarkerId | null, getVideo: () => HTMLVideoElement | null, sizes: ArSize[] = DEFAULT_SIZES, facing: 'front' | 'left' = 'front'): MarkerController {
  const [status, setStatus] = useState<MarkerStatus>('idle');
  const [tracked, setTracked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [projection, setProjection] = useState<MarkerProjection | null>(null);
  const [sizeId, setSizeId] = useState(sizes[0].id);
  const [pose] = useState(() => new MarkerPose());
  const run = useRef<Run | null>(null);
  const trackedNow = useRef(false);

  /** Stops tracking and the camera, and forgets the card. */
  const stop = useCallback(() => {
    const current = run.current;
    run.current = null;
    if (!current) return;
    current.cancelled = true;
    current.controller?.stopProcessVideo();
    current.controller?.dispose();
    current.controller?.worker?.terminate();
    current.stream?.getTracks().forEach((track) => track.stop());
    const element = getVideo();
    if (element) showStream(element, null);
    pose.reset();
    trackedNow.current = false;
    setTracked(false);
    setProjection(null);
    setStatus('idle');
  }, [pose, getVideo]);

  const start = useCallback(() => {
    const element = getVideo();
    if (!card || !element || run.current) return;
    const current: Run = { stream: null, controller: null, cancelled: false };
    run.current = current;
    setError(null);
    setNotice(null);
    setStatus('starting');
    void (async () => {
      let step: 'camera' | 'tracker' = 'camera';
      try {
        current.stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (current.cancelled) return void current.stream.getTracks().forEach((track) => track.stop());
        showStream(element, current.stream);
        await element.play();
        if (!element.videoWidth) await new Promise((resolve) => element.addEventListener('loadedmetadata', resolve, { once: true }));
        matchVideoSize(element);
        step = 'tracker';
        const { Controller } = await loadMindar();
        if (current.cancelled) return;
        const controller = new Controller({
          inputWidth: element.videoWidth,
          inputHeight: element.videoHeight,
          maxTrack: 1,
          filterMinCF: FILTER_MIN_CF,
          filterBeta: FILTER_BETA,
          onUpdate: (update) => {
            if (update.type !== 'updateMatrix' || current.cancelled) return;
            pose.update(update.worldMatrix, performance.now());
            const found = update.worldMatrix != null;
            if (found !== trackedNow.current) {
              trackedNow.current = found;
              setTracked(found);
              if (found) haptic(12);
            }
          },
        });
        current.controller = controller;
        const { dimensions } = await controller.addImageTargets(cardTrackingUrl(card));
        if (current.cancelled) return;
        pose.setCard(dimensions[0][0], dimensions[0][1], facing);
        controller.dummyRun(element); // builds the GPU shaders before the first real frame
        setProjection(projectionFor(controller, element));
        controller.processVideo(element);
        setStatus('running');
      } catch (cause) {
        if (current.cancelled) return;
        stop();
        setError(step === 'camera' ? cameraError(cause) : 'The AR card data could not load. Check the connection, then try again.');
      }
    })();
  }, [card, pose, stop, getVideo, facing]);

  // Keep the scene lined up when the screen changes size; restart if the camera image turns.
  useEffect(() => {
    const element = getVideo();
    if (status !== 'running' || !element) return;
    const onResize = () => {
      const controller = run.current?.controller;
      if (controller) setProjection(projectionFor(controller, element));
    };
    const onVideoResize = () => {
      const controller = run.current?.controller;
      if (controller && (controller.inputWidth !== element.videoWidth || controller.inputHeight !== element.videoHeight)) {
        stop();
        start();
      }
    };
    window.addEventListener('resize', onResize);
    element.addEventListener('resize', onVideoResize);
    return () => {
      window.removeEventListener('resize', onResize);
      element.removeEventListener('resize', onVideoResize);
    };
  }, [status, start, stop, getVideo]);

  // In the background the phone takes the camera away: stop cleanly and offer to start again.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && run.current) {
        stop();
        setNotice('The camera stopped while the app was in the background. Start it again to continue.');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [stop]);

  // Leaving the mode or the screen stops the camera and the tracker.
  useEffect(() => stop, [card, stop]);

  return {
    card,
    status,
    active: status === 'running',
    tracked,
    error,
    notice,
    pose,
    projection,
    sizes,
    size: sizes.find((s) => s.id === sizeId) ?? sizes[0],
    setSize: (id) => {
      setSizeId(id);
      haptic();
    },
    start,
    exit: () => {
      stop();
      leaveViewMode();
    },
  };
}

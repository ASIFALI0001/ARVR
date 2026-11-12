// What can this device do? One place that every view-mode button reads from.
// Quick checks run immediately; WebXR support and the GPU tier are async.
//
// QA: fake a device with ?caps=noar,novr,nogyro,nocamera,ios,android,lowgpu (weaker)
// or ?caps=ar,quicklook,vr,gyro (AR / headset VR in the desktop emulator, the iPhone export
// path, Magic Window and Cardboard on a computer: without a sensor, drags turn the view)
import { useSyncExternalStore } from 'react';
import { assetUrl } from '../three/assets';
import { initQualityFromGpu } from '../three/quality';

export interface DeviceCapabilities {
  /** True once the async checks (WebXR, GPU) have finished. */
  ready: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isMobile: boolean;
  /** A standalone VR headset browser (Quest, Pico…). */
  isHeadset: boolean;
  touch: boolean;
  /** HTTPS (needed for camera, motion sensors and WebXR). */
  secure: boolean;
  /** WebXR `immersive-ar` (Android Chrome + ARCore). */
  webxrAR: boolean;
  /** Apple AR Quick Look (iPhone / iPad Safari): `<a rel="ar">` links to USDZ files. */
  quickLook: boolean;
  /** WebXR `immersive-vr` (real headset). */
  webxrVR: boolean;
  gyro: boolean;
  /** iOS asks for motion permission after a tap. */
  gyroNeedsPermission: boolean;
  camera: boolean;
  fullscreen: boolean;
  wakeLock: boolean;
  /** detect-gpu tier 0–3 (null while unknown). */
  gpuTier: number | null;
  gpuName: string | null;
  /** Names of faked capabilities from ?caps=… (QA only). */
  overrides: string[];
}

function detectSync(): DeviceCapabilities {
  const ua = navigator.userAgent;
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || isIPadOS;
  const isAndroid = /Android/i.test(ua);
  const isHeadset = /OculusBrowser|Quest|Pico|Wolvic/i.test(ua);
  const isMobile = isIOS || isAndroid || /Mobi/i.test(ua);
  const touch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  const secure = window.isSecureContext;
  const orientation = typeof window.DeviceOrientationEvent !== 'undefined';
  const needsPermission =
    orientation && typeof (window.DeviceOrientationEvent as unknown as { requestPermission?: unknown }).requestPermission === 'function';
  const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: unknown };
  let quickLook = false;
  try {
    quickLook = document.createElement('a').relList.supports('ar');
  } catch {
    /* old browser */
  }
  return {
    ready: false,
    isIOS,
    isAndroid,
    isMobile,
    isHeadset,
    touch,
    secure,
    webxrAR: false,
    webxrVR: false,
    quickLook,
    gyro: orientation && isMobile && secure,
    gyroNeedsPermission: needsPermission,
    camera: secure && !!navigator.mediaDevices?.getUserMedia,
    fullscreen: !!(document.fullscreenEnabled && (root.requestFullscreen || root.webkitRequestFullscreen)),
    wakeLock: 'wakeLock' in navigator,
    gpuTier: null,
    gpuName: null,
    overrides: [],
  };
}

function applyOverrides(caps: DeviceCapabilities): DeviceCapabilities {
  const raw = new URLSearchParams(window.location.search).get('caps');
  if (!raw) return caps;
  const flags = raw.split(',').map((f) => f.trim().toLowerCase()).filter(Boolean);
  const next = { ...caps, overrides: flags };
  for (const flag of flags) {
    if (flag === 'noar') Object.assign(next, { webxrAR: false, quickLook: false });
    if (flag === 'ar') next.webxrAR = true; // desktop testing with the WebXR emulator (dev)
    if (flag === 'quicklook') next.quickLook = true;
    if (flag === 'novr') next.webxrVR = false;
    if (flag === 'vr') next.webxrVR = true;
    if (flag === 'nogyro') next.gyro = false;
    if (flag === 'gyro') next.gyro = true;
    if (flag === 'nocamera') next.camera = false;
    if (flag === 'lowgpu') next.gpuTier = 1;
    if (flag === 'ios') Object.assign(next, { isIOS: true, isAndroid: false, isMobile: true, webxrAR: false, gyroNeedsPermission: true });
    if (flag === 'android') Object.assign(next, { isIOS: false, isAndroid: true, isMobile: true });
  }
  return next;
}

let caps: DeviceCapabilities = typeof window === 'undefined' ? ({} as DeviceCapabilities) : applyOverrides(detectSync());
const listeners = new Set<() => void>();

function publish(next: DeviceCapabilities) {
  caps = applyOverrides(next);
  listeners.forEach((listener) => listener());
}

async function xrSupported(mode: XRSessionMode): Promise<boolean> {
  try {
    return (await navigator.xr?.isSessionSupported(mode)) ?? false;
  } catch {
    return false;
  }
}

let started = false;
/** Runs the async checks once (WebXR session support + GPU benchmark tier). */
export function startCapabilityDetection(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const base = detectSync();
  void (async () => {
    const [webxrAR, webxrVR] = await Promise.all([xrSupported('immersive-ar'), xrSupported('immersive-vr')]);
    let gpuTier: number | null = null;
    let gpuName: string | null = null;
    let unknownGpu = true;
    try {
      const { getGPUTier } = await import('detect-gpu');
      const result = await getGPUTier({ benchmarksURL: assetUrl('benchmarks') });
      gpuTier = result.tier;
      gpuName = result.gpu ?? null;
      unknownGpu = result.type !== 'BENCHMARK';
    } catch {
      /* offline or blocked: keep defaults */
    }
    publish({ ...base, webxrAR, webxrVR, gpuTier, gpuName, ready: true });
    initQualityFromGpu(caps.gpuTier, caps.isMobile, unknownGpu && !caps.overrides.includes('lowgpu'));
  })();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const getSnapshot = () => caps;

/** `{ webxrAR, webxrVR, gyro, gyroNeedsPermission, isIOS, isAndroid, gpuTier, … }` */
export function useDeviceCapabilities(): DeviceCapabilities {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function getCapabilities(): DeviceCapabilities {
  return caps;
}

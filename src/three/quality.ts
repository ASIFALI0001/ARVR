// Quality tiers. The starting tier comes from the GPU check (detect-gpu); at
// runtime drei's PerformanceMonitor steps it down when FPS drops and back up
// (never above the starting tier) when there is headroom. A tier can also be
// forced with ?tier=low|medium|high (remembered on this device).
import { useSyncExternalStore } from 'react';

export type QualityTier = 'low' | 'medium' | 'high';

export interface QualityPreset {
  tier: QualityTier;
  /** Device-pixel-ratio range given to the canvas. */
  dpr: [number, number];
  antialias: boolean;
  starCount: number;
  asteroidCount: number;
  /** Multiplier for particle counts (black hole, nebula, …). */
  particleScale: number;
  sphereSegments: number;
}

const PRESETS: Record<QualityTier, QualityPreset> = {
  high: { tier: 'high', dpr: [1, 1.75], antialias: true, starCount: 8000, asteroidCount: 600, particleScale: 1, sphereSegments: 64 },
  medium: { tier: 'medium', dpr: [1, 1.5], antialias: true, starCount: 5000, asteroidCount: 400, particleScale: 0.7, sphereSegments: 48 },
  low: { tier: 'low', dpr: [1, 1.25], antialias: false, starCount: 2500, asteroidCount: 200, particleScale: 0.45, sphereSegments: 32 },
};

const ORDER: QualityTier[] = ['low', 'medium', 'high'];
const STORAGE_KEY = 'eduxr.qualityTier';

interface QualityState {
  tier: QualityTier;
  /** Highest tier automatic adaptation may climb back to. */
  ceiling: QualityTier;
  /** True when the tier was chosen by hand (no automatic changes). */
  forced: boolean;
}

function isTier(value: unknown): value is QualityTier {
  return value === 'low' || value === 'medium' || value === 'high';
}

function readForcedTier(): QualityTier | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('tier');
    if (isTier(fromUrl)) {
      localStorage.setItem(STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    if (fromUrl === 'auto') localStorage.removeItem(STORAGE_KEY);
    const stored = localStorage.getItem(STORAGE_KEY);
    return isTier(stored) ? stored : null;
  } catch {
    return null;
  }
}

const forced = typeof window === 'undefined' ? null : readForcedTier();
let state: QualityState = forced
  ? { tier: forced, ceiling: forced, forced: true }
  : { tier: 'medium', ceiling: 'high', forced: false };

const listeners = new Set<() => void>();
function setState(next: QualityState) {
  state = next;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** Cardboard draws the scene twice per frame: one tier lower while it is on (not when forced by hand). */
let stereo = false;
const getPreset = () => PRESETS[stereo && !state.forced ? ORDER[Math.max(0, ORDER.indexOf(state.tier) - 1)] : state.tier];

/** Current quality preset; re-renders when the tier changes. */
export function useQuality(): QualityPreset {
  return useSyncExternalStore(subscribe, getPreset, getPreset);
}

export function getQualityState(): Readonly<QualityState> {
  return state;
}

/** Called once the GPU check finishes (see capabilities.ts). */
export function initQualityFromGpu(gpuTier: number | null, isMobile: boolean, unknownGpu: boolean): void {
  if (state.forced) return;
  let tier: QualityTier;
  if (gpuTier === null || unknownGpu) {
    // GPU not in the benchmark list (common for brand-new phones): start in the middle.
    tier = isMobile ? 'medium' : 'high';
  } else if (gpuTier >= 3) {
    tier = 'high';
  } else if (gpuTier === 2) {
    tier = 'medium';
  } else {
    tier = 'low';
  }
  // Unknown new GPUs may climb to high if the FPS allows it.
  setState({ tier, ceiling: unknownGpu ? 'high' : tier, forced: false });
}

/** Side-by-side stereo (Cardboard) on or off. */
export function setStereoQuality(on: boolean): void {
  if (stereo === on) return;
  stereo = on;
  listeners.forEach((listener) => listener());
}

/** Step one tier down (-1) or up (+1); used by the performance monitor. */
export function stepQuality(direction: -1 | 1): void {
  if (state.forced) return;
  const index = ORDER.indexOf(state.tier) + direction;
  const max = ORDER.indexOf(state.ceiling);
  const clamped = Math.max(0, Math.min(max, index));
  if (ORDER[clamped] !== state.tier) setState({ ...state, tier: ORDER[clamped] });
}

/** Force a tier by hand (null = back to automatic). Remembered on this device. */
export function forceQualityTier(tier: QualityTier | null): void {
  try {
    if (tier) localStorage.setItem(STORAGE_KEY, tier);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage blocked: still applies for this session */
  }
  setState(tier ? { tier, ceiling: tier, forced: true } : { ...state, forced: false, ceiling: 'high' });
}

// Non-visual helpers for the physiology screens.
import { useEffect, useState } from 'react';
import { assetUrl } from '../../three/assets';
import { loadGLTF } from '../../three/gltf';
import { fitTo, realSize, type ArOptions } from '../../xr/ar/arTypes';
import { forgetFailedParts, requestSystem, useAtlasModels, type SystemModel } from '../anatomy/atlasModel';
import type { SystemId } from '../anatomy/systems';

/** Loads these systems (once, shared with the Atlas) and returns them when all are ready. */
export function usePhysioModels(ids: readonly SystemId[]) {
  const { status, models } = useAtlasModels();
  const key = ids.join(',');
  useEffect(() => {
    key.split(',').forEach((id) => requestSystem(id as SystemId));
  }, [key]);
  useEffect(() => () => forgetFailedParts(), []);
  const ready = ids.every((id) => models[id]);
  const failed = ids.some((id) => status[id] === 'error');
  const list = ready ? (ids.map((id) => models[id]) as SystemModel[]) : null;
  return { models: list, failed, retry: () => ids.forEach(requestSystem) };
}

/** A close-up model's URL, with its content hash so a rebuilt model is never served from an old cache. */
const closeUp = (file: string) => assetUrl(`models/extra/${file}?v=${__CLOSE_UP_VERSIONS__[file] ?? '0'}`);

/** The close-up models (built by scripts/build-extra-models.mjs). */
export const CLOSE_UPS = {
  heart: closeUp('heart.glb'),
  neuron: closeUp('neuron.glb'),
  alveoli: closeUp('alveoli.glb'),
};

/** AR sizes for an organ: its real size (the models are in metres), or big on a table. */
export const AR_ORGAN: ArOptions = {
  sizes: [
    { id: 'real', label: 'Real size', scale: realSize },
    { id: 'big', label: 'Big', scale: fitTo(0.6) },
  ],
};
/** The brain is labelled on its left side, so that side faces you. */
export const AR_BRAIN: ArOptions = { ...AR_ORGAN, facing: 'left' };
/** AR Marker: the printed cards (the lungs and digestion use the body card). */
export const CARD_HEART = { card: 'heart' } as const;
export const CARD_BRAIN = { card: 'brain', facing: 'left' } as const;
export const CARD_BODY = { card: 'body' } as const;

/** AR sizes for magnified close-ups (a nerve cell, air sacs). */
export const AR_CLOSE_UP: ArOptions = {
  sizes: [
    { id: 'table', label: 'Table', scale: fitTo(0.35) },
    { id: 'big', label: 'Big', scale: fitTo(1) },
  ],
};

/** Model credits, shown under every info card (the CC BY licences ask for them). */
export const CREDITS = {
  zAnatomy: '3D model: Z-Anatomy (CC BY-SA 4.0), based on BodyParts3D.',
  heart: '3D model: “Beating-heart” by jalmer, Sketchfab (CC BY 4.0).',
  neuron: '3D model: “Neuron” by Versal, Sketchfab (CC BY 4.0).',
  alveoli: '3D model: “Alveoli Model” by odesypt, Sketchfab (CC BY 4.0).',
};

/**
 * Loads a close-up model once `start` is true (as soon as the screen's main model is in),
 * so it is usually ready before its view is opened. `retry` loads it again after an error.
 */
export function useCloseUp(url: string, start: boolean) {
  const [done, setDone] = useState<{ url: string; ok: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!start) return;
    let alive = true;
    loadGLTF(url).then(
      () => {
        if (alive) setDone({ url, ok: true });
      },
      () => {
        if (alive) setDone({ url, ok: false });
      },
    );
    return () => {
      alive = false;
    };
  }, [url, start, attempt]);
  const status = done?.url !== url ? 'loading' : done.ok ? 'ready' : 'error';
  const retry = () => {
    setDone(null);
    setAttempt((a) => a + 1);
  };
  return { status, retry };
}

/**
 * A repeating rhythm (breaths or heartbeats per minute). The 3D scene advances it
 * every frame; the on-screen graph reads the same phase, so both stay in step.
 */
export class Rhythm {
  phase = 0;
  perMinute: number;
  private last = -1;
  constructor(perMinute: number) {
    this.perMinute = perMinute;
  }
  tick(nowMs: number): void {
    if (this.last >= 0) this.phase += ((nowMs - this.last) / 60000) * this.perMinute;
    this.last = nowMs;
  }
  /** Change the speed (the phase carries on, so there is no jump). */
  setRate(perMinute: number): void {
    this.perMinute = perMinute;
  }
  /** Position in the current cycle, 0…1. */
  get cycle(): number {
    return this.phase - Math.floor(this.phase);
  }
}

/** `?shot` in the URL: a clean render for thumbnails (no labels or controls). */
export const isShot = () => new URLSearchParams(window.location.hash.split("?")[1] ?? "").has("shot");

/** Smooth step 0 → 1. */
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** Lung volume through one breath (0…1): in for 40 % of the cycle, out for 60 %. */
export const breath = (cycle: number) => (cycle < 0.4 ? smooth(cycle / 0.4) : 1 - smooth((cycle - 0.4) / 0.6));

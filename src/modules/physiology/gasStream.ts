// Gas particles in the air-sacs close-up: from the cut end of the bronchiole, to
// where it forks, then into one of the sac clusters (and back out, in reverse).
import { Vector3 } from 'three';

export const GAS_COLORS = { oxygen: '#5cc8ff', carbonDioxide: '#ffb547' };

export interface GasPath {
  opening: Vector3;
  fork: Vector3;
  /** Centres of the sac clusters. */
  sacs: Vector3[];
  /** How far from a cluster's centre a particle ends up. */
  spread: number;
}

/** Repeatable pseudo-random numbers (0…1), so the stream looks the same on every visit. */
const random = (i: number, k: number) => {
  const v = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

const MAX_DELAY = 0.45;

export class GasStream {
  private readonly path: GasPath;
  private readonly ends: Vector3[] = [];
  private readonly offsets: Vector3[] = [];
  private readonly delay: Float32Array;

  constructor(count: number, path: GasPath) {
    this.path = path;
    this.delay = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const sac = path.sacs[i % path.sacs.length];
      const spread = new Vector3(random(i, 1) - 0.5, random(i, 2) - 0.5, random(i, 3) - 0.5).multiplyScalar(path.spread * 2);
      this.ends.push(sac.clone().add(spread));
      this.offsets.push(new Vector3(random(i, 4) - 0.5, random(i, 5) - 0.5, random(i, 6) - 0.5).multiplyScalar(0.018));
      this.delay[i] = random(i, 7) * MAX_DELAY;
    }
  }

  /**
   * Puts particle i where the gas is when the air has moved `t` of the way in
   * (0 = all at the opening, 1 = all in the sacs). Returns the particle's own progress 0…1.
   */
  place(i: number, t: number, out: Vector3): number {
    const u = Math.min(1, Math.max(0, (t - this.delay[i]) / (1 - MAX_DELAY)));
    const { opening, fork } = this.path;
    if (u < 0.5) out.lerpVectors(opening, fork, u * 2);
    else out.lerpVectors(fork, this.ends[i], (u - 0.5) * 2);
    out.add(this.offsets[i]);
    return u;
  }
}

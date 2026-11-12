// Particles of air moving through the trachea and into each lung.
import type { Vector3 } from 'three';

export interface AirPath {
  top: Vector3;
  carina: Vector3;
  ends: [Vector3, Vector3];
}

export class AirStream {
  private readonly u: Float32Array;
  private readonly jitter: Float32Array;
  private readonly count: number;
  constructor(count: number) {
    this.count = count;
    this.u = new Float32Array(count);
    this.jitter = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.u[i] = (i * 0.618) % 1;
      this.jitter[i] = ((i * 0.37) % 1) - 0.5;
    }
  }
  /** Move every particle along the path (negative = back out). */
  advance(step: number): void {
    for (let i = 0; i < this.count; i++) this.u[i] = (this.u[i] + step + 1) % 1;
  }
  /** Where particle i is now: down the trachea, then into the left or right lung. */
  place(i: number, path: AirPath, out: Vector3): Vector3 {
    const u = this.u[i];
    if (u < 0.55) out.lerpVectors(path.top, path.carina, u / 0.55);
    else out.lerpVectors(path.carina, path.ends[i % 2], (u - 0.55) / 0.45);
    return out.setX(out.x + this.jitter[i] * 0.006);
  }
}

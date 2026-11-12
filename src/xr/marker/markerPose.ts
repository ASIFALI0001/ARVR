// Where the printed card is (from MindAR) and whether its model is on screen. Shared
// by the tracker (writes it on every camera frame) and the 3D scene (reads it every frame).
import { Matrix4 } from 'three';

/** After the card is lost the model stays this long, then shrinks away over OUT_MS (ms). */
export const HOLD_MS = 800;
export const OUT_MS = 250;

export class MarkerPose {
  /** The card in camera space: origin at its centre, 1 unit = its width, y = up from the card. */
  readonly matrix = new Matrix4();
  /** The card is tracked right now. */
  tracked = false;
  /** When the model last appeared (for its pop-in) and when the card was lost (ms). */
  foundAt = 0;
  lostAt = -Infinity;
  private readonly post = new Matrix4();

  /**
   * The card's size in MindAR's units (pixels of the compiled image). Models stand up from the
   * card and face its bottom edge (where you usually are); 'left' turns their left side to you.
   */
  setCard(width: number, height: number, facing: 'front' | 'left' = 'front'): void {
    const centre = new Matrix4().makeTranslation(width / 2, height / 2, 0);
    const scale = new Matrix4().makeScale(width, width, width);
    // MindAR's card frame has z out of the picture.
    const standUp = new Matrix4().makeRotationX(Math.PI / 2);
    const turn = new Matrix4().makeRotationY(facing === 'left' ? -Math.PI / 2 : 0);
    this.post.copy(centre).multiply(scale).multiply(standUp).multiply(turn);
  }

  /** A new pose from MindAR (null = the card is lost). */
  update(worldMatrix: number[] | null, now: number): void {
    if (!worldMatrix) {
      if (this.tracked) {
        this.tracked = false;
        this.lostAt = now;
      }
      return;
    }
    this.matrix.fromArray(worldMatrix).multiply(this.post);
    if (!this.tracked) {
      // Only a fresh appearance (not a short drop-out) plays the pop-in.
      if (!this.onScreen(now)) this.foundAt = now;
      this.tracked = true;
    }
  }

  /** Tracked, or lost only a moment ago. */
  onScreen(now: number): boolean {
    return this.tracked || now - this.lostAt < HOLD_MS + OUT_MS;
  }

  reset(): void {
    this.tracked = false;
    this.foundAt = 0;
    this.lostAt = -Infinity;
  }
}

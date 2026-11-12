// Plain helpers shared by the anatomy 3D screens (no components here).
import type { Mesh, WebGLProgramParametersWithUniforms } from 'three';

export const noRaycast: Mesh['raycast'] = () => undefined;

export const xrayCacheKey = () => 'atlas-xray';

/** See-through look: faces are faint, outlines (where the surface turns away) stay visible. */
export function xrayShader(shader: WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `float atlasRim = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
    diffuseColor.a = mix(diffuseColor.a, 1.0, pow(atlasRim, 3.0) * 0.8);
    #include <opaque_fragment>`,
  );
}

const LABEL_GAP = 0.075; // min vertical distance between labels on the same side

export interface LabelSpec {
  key: string;
  text: string;
  anchor: [number, number, number];
  /** +1 = to the right on screen (the body's left), -1 = to the left. */
  side: 1 | -1;
  lift: number;
}

/** Spreads labels on the same side vertically so they do not overlap. */
export function spreadLabels(specs: LabelSpec[]): LabelSpec[] {
  for (const side of [1, -1] as const) {
    let lastY = Infinity;
    specs
      .filter((s) => s.side === side)
      .sort((a, b) => b.anchor[1] - a.anchor[1])
      .forEach((s) => {
        const y = Math.min(s.anchor[1] + 0.03, lastY - LABEL_GAP);
        s.lift = y - s.anchor[1];
        lastY = y;
      });
  }
  return specs;
}

export interface CameraFocus {
  token: number;
  center: [number, number, number];
  radius: number;
  /** Look from this direction (default: keep the current one). */
  direction?: [number, number, number];
}

/** "minX,minY,minZ,maxX,maxY,maxZ" — a string, so a box only changes when its numbers do. */
export type FrameBox = string;

export function frameBox(min: [number, number, number], max: [number, number, number]): FrameBox {
  return [...min, ...max].map((v) => v.toFixed(2)).join(',');
}

/** Background behind every anatomy scene (a soft studio vignette). */
export const ANATOMY_BACKGROUND = 'radial-gradient(ellipse at 50% 40%, #1a1f27 0%, #0c0e12 58%, #060708 100%)';

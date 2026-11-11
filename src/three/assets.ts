// URLs for files in /public. Using BASE_URL keeps them working when the app
// is served from a sub-path (e.g. GitHub Pages at /ARVR/).
const BASE = import.meta.env.BASE_URL;

export function assetUrl(path: string): string {
  return BASE + path.replace(/^\/+/, '');
}

export function textureUrl(name: string): string {
  return assetUrl(`textures/${name}`);
}

/** Self-hosted font for all 3D labels (troika would otherwise fetch one from a CDN). */
export const LABEL_FONT_URL = assetUrl('fonts/inter-600.woff');

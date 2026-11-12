import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { visualizer } from 'rollup-plugin-visualizer';

const DEV_PORT = 5173;

/**
 * @react-three/xr ships a WebXR emulator (+ ~6 MB of demo rooms) that it only
 * uses on localhost. Replace it with an empty stub in production builds.
 */
function stripXrEmulator(): Plugin {
  const STUB = '\0xr-emulator-stub';
  return {
    name: 'strip-xr-emulator',
    apply: 'build',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source === './emulate.js' && importer && /[\\/]@pmndrs[\\/]xr[\\/]dist[\\/]/.test(importer)) return STUB;
      return null;
    },
    load(id) {
      return id === STUB ? 'export function emulate() { return undefined; }' : null;
    },
  };
}

/**
 * A short content hash per close-up model. The app adds it to the model URLs, so the
 * year-long immutable cache (vercel.json) never serves an old model after a rebuild.
 */
function closeUpVersions(): Record<string, string> {
  const dir = 'public/models/extra';
  const versions: Record<string, string> = {};
  for (const file of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    versions[file] = createHash('sha1').update(fs.readFileSync(`${dir}/${file}`)).digest('hex').slice(0, 10);
  }
  return versions;
}

/** The laptop's Wi-Fi address, so the desktop QR code works for phones in dev. */
function lanUrl(port: number): string {
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const a of addresses ?? []) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) return `https://${a.address}:${port}/`;
    }
  }
  return '';
}

export default defineConfig(({ command, mode }) => ({
  // GitHub Pages serves from /<repo>/; set BASE_PATH=/ARVR/ for that build.
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    basicSsl(),
    stripXrEmulator(),
    // `npm run analyze` writes stats.html (bundle treemap with gzip sizes).
    mode === 'analyze' ? visualizer({ filename: 'stats.html', gzipSize: true, template: 'treemap' }) : null,
  ],
  define: {
    __LAN_URL__: JSON.stringify(command === 'serve' ? lanUrl(DEV_PORT) : ''),
    __CLOSE_UP_VERSIONS__: JSON.stringify(closeUpVersions()),
  },
  // One three.js for everything (the dev-only WebXR emulator ships its own older copy).
  resolve: { dedupe: ['three'] },
  server: { host: true, port: DEV_PORT },
  preview: { host: true, port: 4173 },
  build: {
    target: 'es2022',
    // three.js is one library (~720 kB, 187 kB gzip) in its own long-cached chunk; it cannot be split further.
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        // Shared 3D libraries get their own long-cached chunks.
        manualChunks(id) {
          // Vite/Rollup runtime helpers go with React (the home screen needs them anyway);
          // otherwise Rollup may put them in the 3D chunk and the home screen would load three.js.
          if (/vite\/preload-helper|commonjsHelpers|modulepreload-polyfill/.test(id)) return 'react';
          if (!id.includes('node_modules')) return undefined;
          // React on its own, so the home screen never has to load the 3D libraries.
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
          // Loaders/helpers from three's examples (GLTF + meshopt decoder, studio environment) and the
          // camera controls are only used by the Anatomy Atlas: let Rollup keep them in its chunk.
          if (/[\\/]node_modules[\\/](three[\\/]examples|camera-controls)[\\/]/.test(id)) return undefined;
          if (/[\\/]node_modules[\\/]@react-three[\\/]drei[\\/]core[\\/]CameraControls/.test(id)) return undefined;
          if (/[\\/]node_modules[\\/]three[\\/]/.test(id)) return 'three';
          if (/[\\/]node_modules[\\/](@react-three[\\/](fiber|drei)|troika-|three-stdlib|three-mesh-bvh|@monogrid|maath|meshline|stats|zustand|suspend-react|its-fine)/.test(id)) return 'r3f';
          return undefined;
        },
      },
    },
  },
}));

/// <reference types="vite/client" />

/** In `npm run dev`: the laptop's LAN URL (for the desktop QR code). Empty in builds. */
declare const __LAN_URL__: string;

/** Content hash per file in public/models/extra (set by vite.config.ts), e.g. { "heart.glb": "3f2a…" }. */
declare const __CLOSE_UP_VERSIONS__: Record<string, string>;

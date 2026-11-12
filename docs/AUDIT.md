# Phase 0 audit: EDVR on phones

_Date: 2026-11-11 · Branch `phone-xr` (from `main` @ `3f03d2f`)._
_How it was checked: I read every file in `src/`, ran `npm install`, `npm run build` and `npm run lint`, and opened the production build in Chrome 157 with Pixel 7 and iPhone 14 emulation (portrait and landscape) to take screenshots and measurements. Library behaviour was checked in the installed package source, not from memory._

---

## 1. What exists

| Area | What is there |
|---|---|
| Stack | React 19.2, TypeScript 5.9 (strict), Vite 7.3, three 0.182, @react-three/fiber 9.4, drei 10.7, @react-three/xr 6.6.28 |
| Navigation | `useState<View>` switch in `src/App.tsx`: category landing → Space / Biology landing → 5 module pages |
| Solar System | Sun, 8 planets + Pluto, 8 moons, real textures + bump maps, Earth clouds, Saturn/Uranus rings, Kepler orbits with real eccentricity, tilts and periods, 600 instanced asteroids, time slider, visual/true scale, fly-to camera that follows a body, info popups, "Enter VR" (WebXR) |
| Other Space modules | Day/Night & Seasons, Eclipses & Moon Phases (draggable Moon), Stars & Beyond (8 constellations at real RA/Dec, star life cycle, black hole) |
| Biology | Human Body Explorer with 8 sub-views (Whole Body layers, Organ Systems, Beating Heart, Lungs + alveoli, Brain + neuron, Digestion, Cross-section, Scale Zoom), all built from primitive shapes |
| Good patterns to keep | `sim` mutable store, `bodyRegistry`, `CameraRig` (reuses vectors, no per-frame allocation), instanced asteroid belt, rich data files (`solarSystem.ts`, `bodyData.ts`, `constellationData.ts`) |
| Assets | 22 textures (5.5 MB) incl. a 4096×2048 starfield. Not used by the app but shipped in `dist/`: `preview.gif`, `preview.mp4`, `earth_specular.jpg` (3.6 MB together) |
| Extra | `remotion/` promo-video project (dev only, not part of the app) |

## 2. Build and lint

- `npm install`: OK (431 packages).
- `npm run build`: **passes**, but everything is in **one 1.54 MB JS chunk (437 KB gzip)**, so the home screen downloads every module and all of three.js. The build also emits **~6 MB of WebXR-emulator chunks** (`emulate` + five "room" scenes) from @react-three/xr. They only load on `localhost`, but a PWA would precache them.
- `npm run lint`: **fails with 59 errors and 1 warning**, all in existing code. None needs a visible behaviour change to fix:

| Count | Rule | Cause |
|---|---|---|
| 31 | `react-hooks/purity` | `Math.random()` / `performance.now()` during render |
| 16 | `react-hooks/immutability` | setting `colorSpace` on textures returned by `useTexture` |
| 4 | `react-hooks/rules-of-hooks` | `useTexture` called inside a condition (`Planet`, `Moon`) |
| 3 | `react-refresh/only-export-components` | constants exported next to components |
| 2 | `react-hooks/refs` | reading/writing refs during render |
| 2 | `no-explicit-any` | `HumanBodyModel` event handlers |
| 1 | `react-hooks/set-state-in-effect` | `HumanBody` exercise → bpm |
| 1 warning | unused `eslint-disable` | `CameraRig` |

## 3. Broken on phones (measured)

| # | Problem | Cause | Evidence |
|---|---|---|---|
| 1 | Landing pages cannot be scrolled, so lower module cards are unreachable | `index.css` sets `overflow: hidden` on html/body/#root while pages use `minHeight: 100vh` | iPhone 14: Space page is 2288 px tall in an 844 px screen; a touch swipe scrolled 0 px |
| 2 | Body-layer checkboxes are off-screen; biology panels move when the camera moves | Biology sub-views place their panels with drei `<Html>` anchored at the 3D origin, not the screen | iPhone 14: the "Body layers" panel starts at x = −44 px; it moved 15–37 px after one zoom |
| 3 | Solar System controls hide the scene; some are unreachable in landscape | 280 px control panel + help panel + two headers at the same spot | Portrait: panels cover most of the screen. Landscape: Display and Camera sections cut off. "Home" header overlaps the "Solar System VR" box and "Enter VR" |
| 4 | Tap targets and text too small | inline styles everywhere | Solar System: 18 of 18 controls under 44 px; 29 of 33 text items under 15 px |
| 5 | Planet info cards float next to the planet | `Planet`/`Sun`/`Moon` use `<Html>` cards (260 px) | They can open off-screen, and DOM is not drawn inside WebXR |
| 6 | Mobile basics missing | — | `100vh` instead of `dvh`, no safe-area insets, desktop hints ("scroll to zoom", "right-drag to pan"), hover cursors |
| 7 | "Enter VR" always shown | `Controls.tsx` | Useless on phones without a headset |

## 4. Bugs on any device

| Bug | Where | Effect |
|---|---|---|
| `setTimeout` called in the render body during autoplay | `StarsBeyond.tsx:313` | Each re-render starts another timer chain, so stages speed up; in dev StrictMode timers multiply; never cleared |
| Autoplay calls `setState` every animation frame | `DayNightSeasons.tsx:621` | Whole page and 3D scene re-render 60×/s, causing jank on phones |
| New three.js objects created during render, never disposed | `DayNightSeasons` (`SunAndOrbit`), `HumanBodyModel` (nerves, vessels), `Brain` (dendrites), `ScaleZoom` (DNA), `ConstellationViewer` (lines), `OrbitLine` (on each selection) | Memory churn (R3F never disposes `<primitive>` objects); in Day/Night autoplay this happens 60×/s |
| Dragging the Moon also rotates the camera | `EclipsesMoonPhases.tsx` | Verified in the browser: after one Moon drag the view flips to top-down |
| A drag can select or deselect things | all clickable meshes | No tap-vs-drag check on `onClick` |
| Stray second observer cone | `DayNightSeasons.tsx:162` | Un-rotated duplicate of the red marker |
| `createXRStore()` runs at import time | `SolarSystemModule.tsx:17` | Runs even on the home screen: adds a hidden div to `<body>` and a global key listener; its default `offerSession: true` lets supporting browsers show their own "Enter AR/VR" prompt |

**Update (Phase 2b):** the shape-built Human Body Explorer (`HumanBody`, `HumanBodyModel`, `bodyData`, `WholeBody`, `OrganSystems`, `BeatingHeart`, `Lungs`, `Brain`, `Digestion`, `CrossSection`, `ScaleZoom`) was replaced by physiology screens built on the Z-Anatomy organs and three close-up models, so the findings above that name those files no longer apply.

## 5. Slow or heavy on phones

- No code splitting (see §2).
- Starfield 4096×2048 PNG ≈ 45 MB of GPU memory with mipmaps, plus 8,000 point stars; Earth maps are 2048 px.
- `antialias: true` and the default DPR (up to 2) on every canvas; no adaptive quality.
- CPU particle updates every frame: black-hole disk (2,500 points), asteroid belt (600 matrices), heart and alveoli particles.
- Each module creates a new WebGL context. R3F releases the old one on unmount (it calls `forceContextLoss()`), so there is no leak, but every switch recompiles shaders and re-uploads textures, which shows as a short black flash on phones.
- `earth_clouds.jpg` is really a PNG file (works, just confusing).

## 6. Risks I verified (so later phases don't guess)

1. **MindAR 1.2.5 (the latest release, from Jan 2024) does not work with three 0.182 as-is.** Its three.js wrapper imports `sRGBEncoding`, which three has removed. The npm package also depends on the native `canvas` 2.x module, whose Windows prebuilds stop at Node 21 (this machine runs Node 22), so `npm install mind-ar` would need a native source build and may fail here and on CI. → Vendor MindAR's browser build (MIT licence) and drive its `Controller` ourselves (§7).
2. **Labels break offline.** troika (drei `<Text>`) downloads its default font from `cdn.jsdelivr.net` at runtime, so every 3D label vanishes without internet. `detect-gpu` also fetches its benchmark data from `unpkg.com`. → Self-host both (the font file and the 16 benchmark JSONs, 713 KB).
3. **@react-three/xr 6.6.28 API** (read from the installed source): `useXRHitTest`, `useXRRequestHitTest`, `XRDomOverlay`, `useXRAnchor`, `IfInSessionMode` exist. Store options `hitTest`, `domOverlay`, `anchors` default to on (as optional features). `offerSession` defaults to `true` (we will turn it off). The emulator auto-loads only on `localhost`.
4. **Z-Anatomy layer files are cumulative.** The AR-Anatomy Unity folders show OBJ+MTL exports named `Layer1-4` (myology), `Layer1-6` (neurology), `Layers1-7` (splanchnology), and their MTLs repeat Bone/Cartilage. Stacking them would draw the skeleton up to 4 times (z-fighting, wasted triangles). → The pipeline splits by material and keeps each structure once.
   **Update:** the Google Drive link in the AR-Anatomy README is dead (HTTP 404, file removed). The same six systems are on Z-Anatomy's Sketchfab account as CC BY-SA glTF downloads (login needed): Myology 5.7 M faces (79 MB), Angiology 4.1 M (55 MB), Neurology 3.3 M (44 MB), Muscular insertions 2.1 M (28 MB), Splanchnology 2.0 M (27 MB), Arthrology 1.8 M (24 MB). Reaching ≤ 150k triangles per system means cutting 12× to 38×.
   Pages (download both "glTF" and "Original format"): [Myology](https://sketchfab.com/3d-models/none-31b40fd809b14665b93773936d67c52c) · [Angiology](https://sketchfab.com/3d-models/none-0caae8f894cc40b69f3f78adf14b9665) · [Neurology](https://sketchfab.com/3d-models/none-3bfe9ac6efd84555a311f8ea50dd174d) · [Muscular insertions](https://sketchfab.com/3d-models/none-5f2a69f2b0cc47c2ab9853cabdea881f) · [Splanchnology](https://sketchfab.com/3d-models/none-5cfafb312f504815aa3fec55735607a6) · [Arthrology](https://sketchfab.com/3d-models/none-a890d801336047d683d56d8bc676e894)
5. **Draw calls vs tap-to-identify.** Each system has hundreds of separate objects; one mesh per object means thousands of draw calls (target < 150). → Merge per system/material, keep a face→part table for tap-to-identify, and highlight with a draw-range overlay (one extra draw call).
   **Update:** the Sketchfab glTF files have no per-part names at all. Sketchfab's material merger combined every mesh by material and re-split it into ≤ 65k-vertex chunks named `Object_N`. The original uploads were OBJ files (`Z-Anatomy-Layer1-4.obj` etc., the same ones the AR-Anatomy Unity app used), so names should come from the "Original format" downloads; Z-Anatomy's Blender file is the fallback.
6. **Markers.** `heart.jpg` is only 225×225 px with a mostly white background (weak tracking). `Tracker1.jpg` (body) is an iStockphoto preview image (`istockphoto-1366264420`) that we should not publish on a public site. `brain.jpg` (1500×1200) is fine.
7. **Phone limits.** iPhone has no WebXR AR (AR Place is hidden there; Marker AR works), no Fullscreen API and no orientation lock. Wake Lock in iOS home-screen apps is unreliable before iOS 18.4 (needs a fallback). Gyro needs a permission tap on iOS.
   **Demo phones:** the iQOO Neo10 is on Google's ARCore supported-devices list (with Depth API), so AR Place works in Chrome there. The iPhone 16 gets Marker AR plus AR Quick Look (Apple's own "place in room" viewer, via a `.usdz` file).
8. **HTTPS on the LAN** uses a self-signed certificate. Camera, gyro and WebXR work after accepting the warning, but the service worker (PWA/offline) will not register. → Test PWA/offline on the deployed URL.
9. **Heaviest scene:** all 6 anatomy systems (≤ 600k triangles) with see-through layers. Needs real-phone measurement in Phase 2.
   **Update (Phase 2):** 590k triangles in 6 meshes; "X-ray: everything" draws 11 calls per frame. Frame rate to be confirmed on the iQOO Neo 10 and iPhone 16. Pipeline and numbers: [MODELS.md](MODELS.md).
10. **Licences.** Z-Anatomy is CC BY-SA 4.0, so our optimised GLBs stay CC BY-SA and are credited. Solar System Scope textures are CC BY 4.0. MindAR is MIT.

## 7. Plan: architecture and key decisions

- **One `XRViewer`, five modes.** Every scene is a plain R3F component; the viewer supplies camera control and rendering per mode:
  - **3D**: OrbitControls (+ double-tap to focus).
  - **Magic Window**: our own smoothed gyro controls (recenter, iOS permission button).
  - **Cardboard**: the same gyro controls + three's `StereoEffect` + gaze cursor + floating 3D menu.
  - **AR Place**: `<XR>` store with hit-test, DOM-overlay UI, reticle and touch gestures.
  - **AR Marker**: camera `<video>` behind a transparent R3F canvas. MindAR's `Controller` (vendored) gives a pose per marker, which we apply to an anchor group, and it sets the camera projection. This reuses the same scene components (beating heart, brain, body, solar system) instead of a separate MindAR scene, and lets us stop camera and renderer cleanly.
- **One canvas per module** (as today): simplest and isolates modules; R3F releases contexts. A loader covers the switch.
- **Routing:** a tiny hash router with no dependency: `#/`, `#/anatomy?mode=ar-place`, `#/space/solar?mode=magic`, … The phone Back button works and every step can be bookmarked.
- **Teammate's modules:** move to `src/modules/space/` and `src/modules/physiology/` with minimal edits: fix the bugs above and replace the floating panels with the shared top bar / bottom sheet. All logic and data stay.
- **Anatomy models:** Sketchfab glTF (Node script with gltf-transform) → split by material and de-duplicate → merge per system → meshopt simplify + compress (the decoder is bundled JS, so it works offline) → ≤ 150k triangles and ≤ 4 MB per system. Part names kept in a JSON table.
- **Textures:** resize (starfield → 2048 px) and convert to WebP. KTX2 only if time allows (it needs extra native tools).
- **Testing:** phone-emulation screenshots and checks in headless Chrome after each phase, saved to `ARVR/screenshots/<phase>/`. Every phase is redeployed to **https://eduxr-delta.vercel.app** (Vercel project `eduxr`) so you can test on the iQOO Neo 10 and the iPhone 16 over real HTTPS.

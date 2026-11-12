# Project Progress — EduXR (Anatomy + Solar System)

Overall: 4 / 8 phases done (50%)
[██████████░░░░░░░░░░] 50%

| Phase | Name | Status | Completed on |
|---|---|---|---|
| 0 | Audit + plan | ✅ Done | 2026-11-11 |
| 1 | Mobile foundation | ✅ Done | 2026-11-11 |
| 2 | Anatomy module | ✅ Done | 2026-11-12 |
| 2b | Real physiology + UI redesign (extra, from your feedback) | ✅ Done | 2026-11-12 |
| 3 | AR — Place in Room | ✅ Done | 2026-11-12 |
| 4 | AR — Marker | ⬜ Not started | — |
| 5 | Magic Window + Cardboard VR | ⬜ Not started | — |
| 6 | Demo polish | ⬜ Not started | — |
| 7 | QA pass + DEMO.md | ⬜ Not started | — |

Live app: **https://eduxr-delta.vercel.app** (auto-deploys on every push to `main`) · Repo: https://github.com/ASIFALI0001/ARVR · Audit + architecture plan: [docs/AUDIT.md](docs/AUDIT.md) · Screenshots: `ARVR/screenshots/<phase>/` (next to this repo folder)

Demo phones: **iQOO Neo 10** (Android, ARCore supported → all 5 view modes) and **iPhone 16** (3D, Magic Window, Cardboard, AR Marker + AR Quick Look; iPhone has no WebXR AR).

## Phase 0 — Audit + plan  ✅
- [x] Cloned EDVR, created branch `phone-xr` (from `main` @ `3f03d2f`)
- [x] Cloned AR-Anatomy next to it as a read-only reference (not built)
- [x] Read the whole `src/` tree
- [x] Ran `npm install` + `npm run build` (build passes; lint has 59 existing errors)
- [x] Measured the current build in phone emulation (portrait + landscape)
- [x] Checked library APIs in the installed source: @react-three/xr 6.6.28, MindAR 1.2.5, troika fonts, detect-gpu, R3F disposal
- [x] Wrote the audit → `docs/AUDIT.md`
- [x] Created `PHASES.md`
- [x] Added `raw-models/` to `.gitignore` (so the big model files never get committed)
- [x] Your answers: demo phones = iQOO Neo 10 + iPhone 16; GitHub = ASIFALI0001; deploy with your Vercel
- [x] Checked the phones: the iQOO Neo10 is on Google's ARCore list (AR Place works); the iPhone 16 has no WebXR AR (→ AR Marker + AR Quick Look)
- [x] Git: commits authored as `asifali0001`; the teammate repo is kept as remote `upstream` with push disabled
- [x] Baseline deploy of the original app (no fixes yet): https://eduxr-delta.vercel.app (Vercel project `eduxr`, `vercel.json`, `.vercelignore`)
- [x] Screenshots folder `ARVR/screenshots/` (`phase0-before/`, `phase0-deploy/` + QR code)
- [x] Google Drive model link is dead (404) → exact Sketchfab glTF links ready (see Notes)
- [x] Pushed to your repo **github.com/ASIFALI0001/ARVR** (branch `main`; renamed from `phone-xr` to keep it simple)
- [x] Vercel connected to the repo: every push to `main` deploys to https://eduxr-delta.vercel.app automatically
- [x] You downloaded the 6 Sketchfab glTF zips; I verified them (valid, CC BY-SA 4.0, 19 M triangles in total)
- [x] Your OK to start Phase 1 (2026-11-11). Lint gate: Phase 0 had no code; its 59 existing lint errors were fixed in Phase 1.

## Phase 1 — Mobile foundation  ✅
Tooling
- [x] Fixed all 59 lint errors + 1 warning (now 0 / 0, including the Remotion video file)
- [x] Code splitting: `React.lazy` per module; React, R3F and three.js in separate chunks; bundle report via `npm run analyze` → `stats.html`
- [x] WebXR emulator (~6 MB) stripped from production builds (small Vite plugin; still available in dev)
- [x] Self-hosted the 3D label font (Inter, OFL) and the detect-gpu benchmark data → no CDN requests (checked: zero external requests)
- [x] Vercel project `eduxr` + `vercel.json` (done in Phase 0), plus cache headers
- [x] Netlify (`netlify.toml`) + GitHub Pages (manual workflow, `BASE_PATH` sub-path build verified) and deploy steps in the README
- [x] Pushed to your GitHub repo and connected it to Vercel, so every push auto-deploys (done in Phase 0)

App shell
- [x] `APP_NAME` constant in `src/config/app.ts` ("EduXR — Anatomy & Space"), page title, rename in UI
- [x] Tiny hash router: `#/`, `#/anatomy`, `#/anatomy/body?view=heart`, `#/space/solar`, `#/space/stars?view=blackhole`, … (Back button + bookmarks)
- [x] New home screen: two big cards (Human Anatomy, Solar System & Space) + "How to view" sheet (shows what *this* phone supports)
- [x] QR code of the current URL on desktop (in dev it points at the laptop's Wi-Fi address)
- [x] Design system: `src/ui/tokens.css` + Button, IconButton, Chip, SegmentedControl, BottomSheet (peek/half/full, drag), Slider, Toggle, Toast, Loader, TopBar, ModuleShell
- [x] Mobile CSS: `dvh`, safe-area insets, no bounce / pull-to-refresh, no double-tap or pinch page zoom (iOS too), no long-press callout on the 3D view, ≥ 48 px targets, ≥ 15 px text, portrait + landscape (sheets dock right in landscape)
- [x] Error boundary per screen ("Something went wrong — Back to Home") + WebGL context-loss recovery ("Restart 3D view")
- [x] Lazy module loading with a full-screen loader + a 3D progress bar (drei `useProgress`)
- [x] Screen Wake Lock in every module (re-taken after the app comes back to the foreground) + Full-screen button. Changed: no separate iOS fallback, because the iPhone 16 (iOS 18.4+) supports the Wake Lock API.

Device + performance layer
- [x] `useDeviceCapabilities()` → `{ webxrAR, webxrVR, gyro, gyroNeedsPermission, isIOS, isAndroid, gpuTier, … }`; QA override `?caps=noar,nogyro,ios`
- [x] Quality tiers High / Medium / Low: DPR clamp `[1, 1.75]`, `PerformanceMonitor` (steps down/up) + `AdaptiveDpr`, antialias, star/asteroid/particle counts, sphere detail; override `?tier=low`
- [x] Shared `src/three/` helpers: textures with the right `colorSpace`, dispose helper, seeded random, tap-vs-drag + haptics, `Text3D`, `CameraPose`; rendering pauses when the app is hidden. The `frameloop="demand"` item became unnecessary: static screens (home, hubs) have no 3D canvas at all.
- [x] Textures: starfield 4096 → 2048 px, all WebP, Earth 2048 px, the rest ≤ 1024 px (5.3 MB → 1.8 MB) — `npm run textures`
- [x] `XRViewer` + View Mode picker (3D active; other modes show "coming soon" or why this phone can't)
- [x] Added: the 3D view keeps the model centred in the free part of the screen (above bottom sheets, beside them in landscape)

Existing modules on phones (logic and data kept)
- [x] Moved into `src/modules/space/` and `src/modules/physiology/` (git history kept)
- [x] Solar System: compact top bar, speed bar, Controls sheet, planet info in a bottom-sheet card (no more floating popups), help sheet
- [x] Day/Night, Eclipses, Stars & Beyond and the 8 body views: panels pinned to the screen (bottom sheets + tab strips)
- [x] Bug fixes: Stars autoplay timers, Day/Night per-frame `setState` + leaked lines + stray cone, Moon drag rotating the camera, tap vs drag everywhere, overlapping headers, objects created during render, polar day/night swapped in the day-length maths
- [x] Added: real Earth night lights (only on the night side) in Day/Night; portrait-friendly starting cameras (Day/Night, Eclipses, Body); bigger tap targets for stars and the Moon; brain lobes tappable in 3D
- [x] Touch hints instead of desktop hints. Changed: the headset "Enter VR" button is removed for now (neither demo phone supports it); it returns in Phase 5, shown only when a headset is detected.
- [x] `npm run lint` + `npm run build` clean, screenshots in `screenshots/phase1/`, redeploy, PHASES.md updated, commit

## Phase 2 — Anatomy module  ✅
Model pipeline (full report: [docs/MODELS.md](docs/MODELS.md))
- [x] 6 Sketchfab glTF zips in `raw-models/` (verified)
- [x] 6 "Original format" zips downloaded; the OBJ keeps part names (checked Splanchnology: 322 named objects like `Frontal_bone`, `Mandible`)
- [x] Part names cleaned and used for tap-to-identify: `Parietal_bone.r_Generated_Mesh_From_X3D.642` → "Parietal bone (right)", `T8` → "8th thoracic vertebra (T8)", typos fixed ("deltoid uscle"), mirrored copies with the wrong side fixed by position, midline bones without a side → **2,551 readable names**
- [x] Inspection report per system (before converting anything): file size, objects, triangles, vertices, materials, size → metres, Y up, body faces +Z; 19.0 M triangles downloaded, 13.1 M unique
- [x] Split by material and keep each structure once (the files repeat the skeleton 4×). Changed: each (object, material) pair is a piece, so muscles keep white tendons and the skull keeps its sutures
- [x] `scripts/build-models.mjs` (+ `scripts/inspect-models.mjs`): OBJ → names → dedup / weld → simplify → merge per system → quantize + meshopt. Changed: uses the OBJ downloads (the glTF ones have no names); every piece is simplified with the same absolute error (meshoptimizer), shared edges locked so muscle and tendon still meet; before/after renders made for all 6 systems
- [x] Budgets met: skeleton 130k / muscles 139k / nerves 100k / vessels 108k / organs 74k / attachments 40k triangles = **590k with everything on**; 0.17–0.74 MB per system, **2.7 MB in total** (from 1.4 GB of OBJ)
- [x] All systems aligned (one shared origin: the skeleton's feet on y = 0, same scale and axes); overlay check renders (x-ray of 5 systems)
- [x] `scripts/extract-names.mjs` → [docs/anatomy-part-names.md](docs/anatomy-part-names.md) + checks that every info card still matches real parts. Changed: the part table (`public/models/anatomy/parts.json`: name, tissue, triangle range, centre per part) is written by build-models
- [x] Meshopt decoder works offline (three.js' decoder with bundled WASM; checked: zero requests to other sites); README section on rebuilding the models
- [x] Fallback: the primitive `HumanBodyModel` is shown if the models are missing (tested by blocking the part table and a model)

Module (`#/anatomy/atlas`)
- [x] `anatomyData.ts`: **76** key structures (more than the ~40 planned) with simple facts; 37 of them have a 3D label
- [x] Load each system on first toggle, cache it, spinner on its chip
- [x] System chips (One at a time / Overlay) with opacity sliders per system; clean "x-ray" look (depth pre-pass + bright outlines), "X-ray: everything" preset
- [x] Next / Previous system stepper with title + 2-line description
- [x] Tap a part → pulsing glow + bottom-sheet info card (tap vs drag, haptic); the glow also shows through see-through layers
- [x] Labels mode: 3D text with leader lines, always facing the camera, constant size on screen, tappable (works in XR)
- [x] Explode slider (organs move outward)
- [x] Search box (all 2,551 parts + the 76 key structures): camera flies to the part and highlights it; outer layers turn see-through if it is hidden inside them
- [x] Materials: ivory bone, deep-red muscle, white tendons, yellow nerves, red arteries / blue veins, natural organ colours (47 tissue colours; the pulmonary arteries are blue because they carry oxygen-poor blood)
- [x] "Physiology animations" links: Beating Heart, Lungs, Brain, Digestion (from the info cards)
- [x] Z-Anatomy credit (CC BY-SA 4.0) in README and in the Atlas help sheet (Credits screen in Phase 6)
- [x] Performance check: **11 draw calls** with 5 systems in x-ray (target < 150), ≤ 590k triangles. Changed: real FPS can only be measured on your phones (the emulator renders in software) → see the test steps below
- [x] `npm run lint` + `npm run build` clean (0 errors, 0 warnings), screenshots in `screenshots/phase2/`, redeploy, PHASES.md updated, commit

## Phase 2b — Real physiology + UI redesign  ✅
Extra phase from your feedback on Phase 2: the Atlas is good, but the shape-built body explorer and the physiology animations looked like cartoons, and the UI felt cluttered.

Physiology on real models
- [x] Removed the shape-built Human Body Explorer (11 files). Whole Body and Organ Systems are covered by the Atlas; Cross-section became the Atlas **Slice** tool (Top / Front / Side, cut-position slider, solid cut faces); Scale Zoom was dropped; old `#/anatomy/body?view=…` links open the new screens
- [x] Shared kit: each screen uses a subset of a Z-Anatomy system (one draw call), animated per group in the shader (scale, offset, glow, fade, waves, split, beat), with the Atlas' camera, 3D labels and tap → info card
- [x] **Heart** (`#/anatomy/heart`): Z-Anatomy heart with valves, coronary and great vessels; atria, then ventricles beat in step with a live ECG trace; Calm 60 / Normal 75 / Running 150 bpm. **Cut open**: an animated, sliced-open heart (jalmer, CC BY 4.0) with chambers and valves labelled, on the same rhythm
- [x] **Lungs** (`#/anatomy/lungs`): lungs, airways and diaphragm in a see-through rib cage; the lungs fill as the diaphragm flattens, air flows through the trachea, live breathing curve; Resting 12 / Walking 20 / Running 32 breaths a minute. **Air sacs**: alveoli with their blood vessels (odesypt, CC BY 4.0) swell with each breath; oxygen streams in while breathing in, CO₂ streams out while breathing out
- [x] **Brain** (`#/anatomy/brain`): lobes in muted textbook colours; **Split** pulls the halves apart and turns the camera to show the gap. **Inside**: deep structures in a glass brain. **Neuron**: a nerve cell (Versal, CC BY 4.0); the signal gathers in the dendrites, fires in the cell body and jumps from gap to gap along the myelin
- [x] **Digestion** (`#/anatomy/digestion`): 5-step story from mouth to large intestine with autoplay; the camera follows the food, the oesophagus squeezes in waves, the stomach churns
- [x] Close-up models: `npm run models:extra` (`scripts/build-extra-models.mjs`) → heart 34k triangles / 0.74 MB (animation kept), neuron 67k / 0.43 MB, air sacs 618k → 62k / 1.32 MB; 1024 px WebP textures, meshopt
- [x] A close-up starts downloading in the background as soon as its screen's main model is in; a centred loading pill while it loads; "Couldn't load the 3D model" + Try again when offline
- [x] Close-up URLs carry a content hash (computed in `vite.config.ts`), so phones never keep an old model from the year-long cache after a rebuild
- [x] Model credits under every info card and on the home screen; README credits

UI redesign
- [x] New design tokens: near-black neutral background, one accent per topic (coral for anatomy, soft blue for space), system font, calmer type scale
- [x] Home, Anatomy and Space hubs rebuilt (feature card + tiles + list rows); menu pictures rendered from the app's own 3D scenes (`npm run thumbs`, `scripts/render-thumbs.mjs`)
- [x] Page transitions with the View Transitions API (slide forward / back, 300 ms, off with reduced motion); screens are prefetched on touch
- [x] Atlas: one bottom card (system stepper) + one dock (Layers, Labels, Slice, Explode, Search, Reset); help moved into a sheet
- [x] Physiology screens share one layout: live readout + speed control at the top, view switch + labels at the bottom
- [x] Space screens: controls grouped in the same dock style; no emojis in hints and readouts
- [x] Fixed: hidden bars and sheets were measured as full-screen insets (the camera then framed things into a tiny area); labels running off the screen edges (two-line labels, adjusted framing)

Checks
- [x] `npm run lint` + `npm run build` clean (0 errors, 0 warnings)
- [x] Production build, iPhone 16 / iQOO Neo 10 screen sizes, every screen and view: 0 console errors, 0 requests to other sites
- [x] Screenshots in `screenshots/phase2b/`, README + PHASES.md updated, redeploy, commit

Behaviour changes
- The Human Body Explorer is gone (see above). The Phase 2 fallback (a primitive body when models are missing) is gone too: the screen now says the model couldn't load and offers Try again.
- Atlas muscles are a deeper red; the Atlas info cards' animation links open the new screens.

## Phase 3 — AR Place in Room  ✅
- [x] XR store set up: hit-test, DOM overlay, anchors if available, `offerSession` off. Changed: one store for the whole app, loaded only when AR is opened (the XR library is a separate 22 KB gzip download, not part of every 3D screen). The DOM overlay is the app root, so each screen's own controls and info cards work in AR. Taps on 3D parts use the page's own touch events with the AR camera (the XR "screen pointer" is off, so nothing fires twice)
- [x] Shown only when `immersive-ar` is supported. Changed: on iPhone the same "AR — Place in Room" mode opens Apple's AR Quick Look (below) instead of being hidden. Screens without AR yet (Day & Night, Eclipses, Stars) say "Not on this screen yet"
- [x] Reticle (soft ring + pulse) and the hint "Move your phone slowly to find the floor or a table", then "Tap to place". Only horizontal surfaces count
- [x] Tap to place, drop-in animation (falls 12 cm and settles), soft contact shadow. The model turns to face you (the brain turns its labelled left side to you)
- [x] Gestures: drag = move on the surface, pinch = scale (0.1×–3×), twist = rotate
- [x] "Place again" and "Exit AR" always visible (top bar in AR, with the size choice between them)
- [x] Anatomy Atlas: **Life size** (feet on the floor; with only organs shown they float at their real height) / **Tabletop** (30 cm)
- [x] Solar System: **Tabletop** (1 m across, floating 30 cm above the surface), orbits keep running, tap a planet for its card, **Walk inside** (Sun at 1.2 m in the middle of the room, ~5 m across), no starfield, true scale off in AR. Planet names are bigger and orbit lines stronger in AR
- [x] Physiology screens can be placed too: Heart (outside / cut open), Lungs (and air sacs), Brain (and neuron), Digestion. Organs: **Real size** (the models are in metres) / **Big**; close-ups: **Table** / **Big**. Their own controls (heart rate, breathing rate, views, labels, steps) work in AR
- [x] Failure paths: camera blocked (says how to allow it), AR not available ("Google Play Services for AR"), session ended by the phone or by switching apps ("AR stopped… start it again"), each with **Start AR** / **Back to 3D**. Leaving the screen ends AR
- [x] Desktop smoke test with the WebXR emulator (dev only, `?caps=ar` on localhost): on all 6 AR screens a surface was found and the model was placed, tapped (its card opened: Rib cage, Aorta, Diaphragm, Motor cortex, Oesophagus, Sun), moved, pinched, resized, placed again and exited; both failure paths shown. Real-phone checklist below
- [x] iPhone 16: "View in your room" with AR Quick Look. Changed: instead of pre-exported `.usdz` files, the phone exports what the screen shows (made on the phone; vertex colours become plain materials; labels and glows left out), so it works on every AR screen and always matches the view. Checked on desktop: Atlas skeleton 8.7 MB, Heart 1.4 MB, cut-open heart 7.6 MB, Solar System 13.7 MB, all valid USDZ
- [x] `npm run lint` + `npm run build` clean (0 errors, 0 warnings), production build: every screen 0 console errors, 0 requests to other sites; screenshots in `screenshots/phase3/`, redeploy, PHASES.md updated, commit

Fixed on the way: taps on 3D parts would have crashed in AR (`isTap` read a value XR events don't have); labels grew with the model when it was scaled; the AR camera's inverse projection is refreshed each frame (three.js only updates the projection in single-view AR, and taps need the inverse).

**Must be tested on the iQOO Neo 10** (the emulator cannot show these):
1. Chrome asks for the camera on the first **Start AR**; after allowing it the camera image fills the screen with the AR bar on top
2. The reticle appears on the floor or a table within a few seconds of slow movement; a tap places the model, and it stays put while you walk around it (anchor)
3. Drag, pinch, twist, **Place again**, the size switch
4. Taps on 3D parts open their cards; the screen's own controls work; labels are readable
5. **Exit AR** returns to 3D; switching apps during AR shows "AR stopped"
6. Smoothness with the life-size skeleton plus organs, and the Solar System "Walk inside"
7. Colours and lighting look natural in a normal room

**iPhone 16:** in the view-mode menu "AR — Place in Room" says "Works here"; **View in your room** opens Apple's AR viewer with the model (Atlas skeleton, cut-open heart, Solar System).

## Phase 4 — AR Marker  ⬜
- [ ] Vendor MindAR's browser build (MIT); drive its `Controller` with our own three.js/R3F code (its three wrapper does not work with three 0.182)
- [ ] Marker images: heart, brain, body (from AR-Anatomy, improved if weak) + a generated solar-system marker
- [ ] Feature-quality check per marker; improve weak ones and report
- [ ] Compile `targets.mind` (automated headless run, or the hidden page `#/tools/compile-markers`)
- [ ] heart → beating heart, brain → brain, body → full body, solar → solar system
- [ ] Smoothing (`filterMinCF` / `filterBeta`), keep the model briefly then fade out when the marker is lost, "Point at the marker" hint
- [ ] Camera and renderer fully stopped on exit
- [ ] Camera permission denied → message + back to 3D
- [ ] Printable A4 markers page in `public/markers/`
- [ ] `npm run lint` + `npm run build` clean, test on iQOO Neo 10 + iPhone 16, screenshots in `screenshots/phase4/`, redeploy, PHASES.md updated, commit

## Phase 5 — Magic Window + Cardboard VR  ⬜
- [ ] Gyro controls: iOS "Enable motion" button, smoothing, Recenter button, touch-drag still works
- [ ] Magic Window for anatomy, solar system (stand at a fixed point and look around), Day/Night, Eclipses, Stars & Beyond
- [ ] Cardboard: side-by-side stereo + gyro
- [ ] Gaze reticle with a 1.5 s fill ring to select
- [ ] Floating 3D menu for basic actions (no touch inside a viewer)
- [ ] Rotate-to-landscape prompt, fullscreen + wake lock, "Tap anywhere to exit VR" hint
- [ ] Physiology animations work in both modes
- [ ] Cardboard ≥ 45 fps (lower the quality tier automatically in stereo)
- [ ] Headset "Enter VR" button back, shown only when `immersive-vr` is really supported (Quest/Pico browser)
- [ ] `npm run lint` + `npm run build` clean, screenshots in `screenshots/phase5/`, redeploy, PHASES.md updated, commit

## Phase 6 — Demo polish  ⬜
- [ ] Guided Tour (~2 min): home → anatomy (toggle systems, explode, tap heart) → beating heart → solar system (Earth, Saturn) → black hole; captions + optional voice; pause / skip
- [ ] Demo Settings (long-press the logo): quality tier, FPS meter, reset all state, narration toggle
- [ ] PWA: manifest, icons, splash, standalone, precache the app shell, cache-first runtime cache for models/textures
- [ ] "Download all content for offline" button with progress bar
- [ ] Credits screen (Z-Anatomy CC BY-SA 4.0, Solar System Scope CC BY 4.0, MindAR MIT, fonts)
- [ ] App icon + splash
- [ ] Transitions (200–300 ms), loading screens, empty and error states
- [ ] (Stretch) AR for Day/Night, Eclipses, Stars & Beyond
- [ ] `npm run lint` + `npm run build` clean, screenshots in `screenshots/phase6/`, redeploy, PHASES.md updated, commit

## Phase 7 — QA pass + DEMO.md  ⬜
- [ ] Lint + build clean; `npm run preview` works over HTTPS on the LAN
- [ ] Phone emulation (iQOO Neo 10 / iPhone 16 sizes + Pixel 7 / iPhone 14), portrait + landscape: no overflow, no cut-off buttons, no bounce, readable text
- [ ] Every module × every view mode 10× in a row: no memory growth, no console errors, no context loss
- [ ] FPS targets met with 4× CPU throttling on the Medium tier
- [ ] Unsupported modes hidden or explained (faked capabilities)
- [ ] Camera permission denied → message + fallback to 3D
- [ ] Offline: load once, go offline, reload → everything works, including models
- [ ] Tap vs drag correct on every selectable object
- [ ] Anatomy systems line up perfectly in overlay mode
- [ ] Bundle report: home chunk under budget, each module its own chunk
- [ ] AR placement smoke-tested in the WebXR emulator; real-phone checklist written
- [ ] `DEMO.md`: 5-minute script, pre-demo checklist, plan B
- [ ] README updated: features, stack, how to run, how to build models, credits
- [ ] "What we built" slide bullets (10–15)
- [ ] Final deploy + screenshots in `screenshots/phase7/`

## Notes / blockers
- **Waiting on you:** test AR on both phones (steps below), then your OK to start Phase 4 (AR Marker).
- **AR on a computer (dev only):** `npm run dev`, then open `https://localhost:5173/?caps=ar#/anatomy/atlas?mode=ar-place`: an emulated headset in a synthetic room stands in for the phone. `?caps=ios,quicklook` shows the iPhone path. Use `localhost`, not the IP address (the emulator only runs there).
- **GitHub + deploy:** your repo is https://github.com/ASIFALI0001/ARVR (branch `main`). Every push to `main` deploys to https://eduxr-delta.vercel.app automatically. Your teammate's repo stays as remote `upstream` (fetch-only).
- **Anatomy models:** all 12 zips are in `EDVR\raw-models\` (6 glTF + 6 original OBJ; git-ignored). The original Google Drive link is dead; the Sketchfab pages are in [docs/AUDIT.md](docs/AUDIT.md). The built phone models (2.7 MB) are in `public/models/anatomy/` and are committed. The three close-up zips you downloaded (heart, neuron, air sacs) are in `raw-models\` too; their built models (2.5 MB) are in `public/models/extra/`, committed.
- **Bundle (Phase 3 build, gzip):** home screen ≈ 78 KB in total (HTML + CSS + app shell + React). Opening the first 3D screen adds three.js + R3F + the shared scene kit ≈ 344 KB once, then 3–11 KB per screen. AR loads 22 KB more when it is opened (10 KB more for the iPhone export). Models load on demand: 0.2–0.8 MB per body system (shared by the Atlas and the physiology screens) plus 0.4–1.3 MB per close-up.
- **Defaults in use** (you didn't object): name "EduXR — Anatomy & Space"; near-black neutral UI with a coral accent (anatomy) and a soft blue accent (space); keep `brain.jpg`, put the heart on a sharper marker card, replace the iStock body image with a render of our own Z-Anatomy model.
- **Phone checks done in emulation only:** layouts, taps and errors were checked on iPhone 16 / iQOO Neo 10 screen sizes in Chrome, and AR in the WebXR emulator. Real AR (camera, surfaces, anchors, smoothness) and Apple's AR viewer need your test below.

## How to test the last finished phase on my phone
Phase 3 is live at **https://eduxr-delta.vercel.app**. Use a bright room with a floor or table that is not plain white or shiny.

**iQOO Neo 10 (Chrome):**
1. Open **Anatomy Atlas**, tap the **eye** button at the top (it says *3D*) → **AR — Place in Room** → **Start AR**. Allow the camera when Chrome asks (the first time it may also ask to install or update *Google Play Services for AR*).
2. Point the phone at the floor and move it slowly until a white ring appears, then tap: the skeleton drops onto the floor at life size. Walk around it; it should stay in place.
3. Drag to move it, pinch to resize, twist two fingers to turn it. Switch **Life size / Tabletop** at the top. Tap the ribs → their card opens. **Place again** (↻) puts it somewhere else.
4. Exit (✕). Try the same on **Heart** (switch **Cut open** while in AR, change the heart rate), **Lungs** (**Air sacs**), **Brain** (**Neuron**) and **Digestion**.
5. **Solar System** → AR → place it on a table (**Tabletop**), tap a planet, then try **Walk inside** and walk among the planets.
6. While in AR, switch to another app and back: the screen should say *AR stopped* with **Start AR** to go back in.

**iPhone 16 (Safari):**
7. On the Atlas, Heart, Lungs, Brain, Digestion or Solar System, tap the **eye** button → **AR — Place in Room** → **View in your room**. Apple's AR viewer opens with the model (it does not move there; pinch to resize it). Try the cut-open heart and the Solar System.

Tell me what feels slow or shaky, any model that looks too dark or too bright, and anything confusing.

# Project Progress — EduXR (Anatomy + Solar System)

Overall: 6 / 8 phases done (75%)
[███████████████░░░░░] 75%

| Phase | Name | Status | Completed on |
|---|---|---|---|
| 0 | Audit + plan | ✅ Done | 2026-11-11 |
| 1 | Mobile foundation | ✅ Done | 2026-11-11 |
| 2 | Anatomy module | ✅ Done | 2026-11-12 |
| 2b | Real physiology + UI redesign (extra, from your feedback) | ✅ Done | 2026-11-12 |
| 3 | AR — Place in Room | ✅ Done | 2026-11-12 |
| 4 | AR — Marker | ✅ Done | 2026-11-12 |
| 5 | Magic Window + Cardboard VR | ✅ Done | 2026-11-13 |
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

## Phase 4 — AR Marker  ✅
- [x] Vendored MindAR 1.2.5's browser build (MIT) in `public/vendor/mind-ar-1.2.5/` (unchanged, loaded only in Marker mode, cached for a year) and drive its `Controller` with our own code: the camera video sits behind the see-through 3D canvas, the 3D camera gets MindAR's field of view, and the card's pose moves the screen's own scene (same models, labels, animations and controls as in 3D)
- [x] Marker images. Changed: all four cards are our own renders (body, heart, brain, Solar System), because the AR-Anatomy pictures are stock images with unclear licences and two were weak for tracking (white areas; the heart was 225 px). Each card is a dense non-repeating pattern + the model + a title band, 3:4, printed 15×20 cm (`public/markers/*.jpg`, 1800×2400)
- [x] Feature-quality check per card (`npm run markers` prints it): all four have more features than the old `brain.jpg` (29 tracking / 219 matching points): body 58 / 448, heart 54 / 449, brain 53 / 423, solar 38 / 453. Changed: the solar card's dark render is inset in a framed window, which gave it enough detail
- [x] Compiled automatically in headless Chrome by `scripts/make-markers.mjs`. Changed: one `.mind` file per card (0.45–0.6 MB, compiled from a 600×800 copy) instead of one 2.8 MB `targets.mind`, so a screen downloads only its own card
- [x] heart card → Heart, brain card → Brain (its labelled left side faces you), body card → Anatomy Atlas (and Lungs, Digestion), Solar System card → Solar System (floating above the card, bigger planet names). Sizes: **On the card** / **Big**. Taps on parts open their cards
- [x] Smoothing (MindAR's One Euro filter set steadier: `filterMinCF` 0.0001, `filterBeta` 0.01); when the card is lost the model stays 0.8 s, then shrinks away, and pops back in when found; "Point the camera at the heart card" hint with the card's picture
- [x] Camera and tracker fully stopped on exit, on leaving the screen and when the app goes to the background (checked: no live camera tracks after exit; MindAR's worker is terminated). Rotating the phone restarts tracking with the new camera size
- [x] Camera blocked / no camera / camera busy → message + Back to 3D (checked with a blocked camera)
- [x] Printable page `public/markers/index.html` (open it from the start card: "Print the cards"): one card per A4 page with which screen it opens; works offline
- [x] `npm run lint` + `npm run build` clean (0 errors, 0 warnings); production build: every screen 0 console errors, 0 requests to other sites; screenshots in `screenshots/phase4/`; redeploy, PHASES.md updated, commit

Tested on a computer with Chrome's fake camera playing a video of each card lying on a table at an angle: every card was found in 1–2 s after the camera started (3.4–5.5 s from the button), the models stood on their cards, taps opened cards, and exit stopped the camera. Fixed on the way: MindAR reads frames with `drawImage(video, 0, 0, video.width, video.height)`, so the video's width/height attributes must be the camera's size (without them it saw a blank image); Vite's dev server refuses `import()` of files in `public/`, so MindAR loads with a module `<script>`; 3D labels vanished on cards (their size limits assumed metres); the Atlas Slice plane now follows the body in AR (clipping planes are in world space).

**Must be tested on the phones:** tracking from 20–60 cm and at an angle, jitter vs. lag (the filter settings), smoothness with the camera running, the camera permission prompt, and that the camera light goes off after Exit (iPhone: green dot).

## Phase 5 — Magic Window + Cardboard VR  ✅
- [x] Gyro controls: our own controller (`src/xr/vr/`): the phone's motion sensor turns the 3D camera, corrected for the screen's rotation and smoothed (a little in Magic Window, very little in the viewer, where lag makes people sick). **Recenter** button (top bar in Magic Window; 3D menu in VR). Touch still works: drag sideways to turn around the model (or turn your head on the sky / solar system screens), pinch to come closer. iPhone: an **Allow motion** card (changed: asked only where it is needed, because Chrome now has the same question but answers it itself). No motion data (a computer, sensor off): "drag to look around", up and down too
- [x] Magic Window on every 3D screen (11 views): the anatomy and physiology screens stand you in front of the model (framed as in 3D, with a wider 40° view so it stays in sight while you turn); Solar System: you float above the planets between Jupiter and Saturn and look around; Day/Night, Eclipses, Stars & Beyond (constellations from the centre of the sky; star life and black hole in front of you). The screen's own controls and info cards keep working; tapping a part opens its card; the Moon can still be dragged (the view does not turn then)
- [x] Cardboard: side-by-side stereo (three's `StereoEffect`) + the same motion controls; 80° per eye (close to a viewer's lenses: narrower makes the world swim), parallel eyes, eye distance scaled so the model looks about 1.2 m away; the page's own controls are hidden; a centre line helps to line the phone up
- [x] Gaze cursor: a dot on whatever you look at (at its depth, so both eyes agree); on something selectable a ring fills in 1.5 s, then it is selected with the screen's own tap handlers (same rules as a tap). Changed: a steady look at one spot counts (so on a big model like the body you can select one part, then another); nothing is selected in the first 2 s while the phone goes into the viewer; planets light up while you look at them
- [x] Floating 3D menu below eye level (look down): **Recenter** and **Exit VR**; it follows your turns and stays put while you look at it. The info card of what you selected floats below what you looked at (title, subtitle, short text, **Close**) and hides what is behind it from the gaze
- [x] **Turn your phone sideways** prompt; Start VR goes full screen and locks landscape (Android; iPhone has neither); the screen stays awake (already on in every 3D screen); "Tap anywhere to exit VR" hint, and a tap anywhere leaves VR (and full screen)
- [x] Physiology animations keep running in both modes (checked: the lungs breathe in VR, the heart beats)
- [x] Cardboard frame rate: one quality tier lower while the stereo view is on (fewer stars and asteroids, lower resolution), then the usual automatic adaptation. `?fps` in the address shows the frame rate on the phone. **The 45 fps target must be checked on the phones**
- [x] Headset "Enter VR" is back: the mode list shows **VR headset** only when `immersive-vr` is really supported on a headset (Quest, Pico…) or a computer with a VR headset; phones are left out on purpose (some report it, Cardboard works better there). It runs a WebXR session (loaded only then): the screen's viewpoint is put at your eyes, controllers or hands point at parts and select them, with the same 3D menu and card. Tested in the Quest 3 emulator only
- [x] `npm run lint` + `npm run build` clean (0 errors, 0 warnings); production build: all 11 views in both modes open with 0 console errors and 0 requests to other sites; screenshots in `screenshots/phase5/`; redeploy, PHASES.md updated, commit

Tested on a computer with headless Chrome and a simulated motion sensor (phone sizes, portrait and landscape): turning, looking up, Recenter, drag and pinch, taps, the Moon drag, the iPhone permission flow, Start VR, the sideways prompt, gaze selection on the Heart, Lungs, Brain, Atlas and Sun, Close and Exit VR by gaze, tap to exit, and AR Place / AR Marker again (unchanged). Fixed on the way: 3D text waits for its font, and outside a loading boundary that made the whole 3D view restart (the Atlas lost its graphics when VR started; also on a real GPU); after Cardboard the 3D view was squeezed into the right half (the stereo pass leaves the drawing area on the right eye); choosing Cardboard a second time skipped the Start card; long card titles overlapped the subtitle.

**Must be tested on the phones:** lag or drift of the motion sensor, Recenter, a real cardboard viewer (lining up, text size, comfort of the 1.5 s look), 45 fps in VR (`?fps`), the iPhone's motion question, and landscape on the iPhone (no full screen there).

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
- **Waiting on you:** test Magic Window and Cardboard VR on both phones (steps below), then your OK to start Phase 6 (Demo polish). Phases 3 (AR Place) and 4 (AR Marker) still need their phone tests too (steps in their sections).
- **AR on a computer (dev only):** `npm run dev`, then open `https://localhost:5173/?caps=ar#/anatomy/atlas?mode=ar-place`: an emulated headset in a synthetic room stands in for the phone. `?caps=ios,quicklook` shows the iPhone path. Use `localhost`, not the IP address (the emulator only runs there). AR Marker works with a webcam pointed at a card on screen or on paper.
- **Magic Window / VR on a computer (dev):** `https://localhost:5173/?caps=gyro#/space/solar?mode=magic` (no motion sensor: drag to look around) or `…?mode=cardboard`. `?caps=vr` turns the VR entry into **VR headset** with an emulated Quest 3 (dev, `localhost` only). `?fps` shows the frame rate (also on the live site).
- **AR cards:** `npm run markers` (with `npm run dev` running) renders the four cards from the app and compiles their tracking data into `public/markers/`.
- **GitHub + deploy:** your repo is https://github.com/ASIFALI0001/ARVR (branch `main`). Every push to `main` deploys to https://eduxr-delta.vercel.app automatically. Your teammate's repo stays as remote `upstream` (fetch-only).
- **Anatomy models:** all 12 zips are in `EDVR\raw-models\` (6 glTF + 6 original OBJ; git-ignored). The original Google Drive link is dead; the Sketchfab pages are in [docs/AUDIT.md](docs/AUDIT.md). The built phone models (2.7 MB) are in `public/models/anatomy/` and are committed. The three close-up zips you downloaded (heart, neuron, air sacs) are in `raw-models\` too; their built models (2.5 MB) are in `public/models/extra/`, committed.
- **Bundle (Phase 5 build, gzip):** home screen ≈ 78 KB in total (HTML + CSS + app shell + React). Opening the first 3D screen adds three.js + R3F + the shared scene kit ≈ 349 KB once (Magic Window and Cardboard are 5 KB of it), then 3–12 KB per screen. Headset VR loads 22 KB more when it is opened. AR Place loads 22 KB more when it is opened (10 KB more for the iPhone export); AR Marker loads MindAR (364 KB) and the card's tracking data (0.45–0.6 MB). Models load on demand: 0.2–0.8 MB per body system (shared by the Atlas and the physiology screens) plus 0.4–1.3 MB per close-up.
- **Defaults in use** (you didn't object): name "EduXR — Anatomy & Space"; near-black neutral UI with a coral accent (anatomy) and a soft blue accent (space); AR cards are our own renders (changed in Phase 4: the old marker pictures were stock images).
- **Phone checks done in emulation only:** layouts, taps and errors were checked on iPhone 16 / iQOO Neo 10 screen sizes in Chrome, and AR in the WebXR emulator. Real AR (camera, surfaces, anchors, smoothness) and Apple's AR viewer need your test below.

## How to test the last finished phase on my phone
Phase 5 is live at **https://eduxr-delta.vercel.app** (reload once if the app was open, so it picks up the new version).

**Magic Window (both phones: iQOO Neo 10 in Chrome, iPhone 16 in Safari):**
1. Open **Solar System**, tap the **eye** button at the top → **Motion (Magic Window)**. iPhone: tap **Allow motion**, then **Allow**.
2. Hold the phone up and turn around slowly (stand up and turn your whole body): the planets are around you, the Sun in front; look up and down. Drag sideways to turn without moving.
3. Tap the **Recenter** button (the round target, top right): the Sun is in front again. Tap a planet: its card opens.
4. Open **Heart** → eye → **Motion**: the heart is in front of you. Drag sideways to go around it, pinch to come closer, tap a part.

**Cardboard VR (with a cardboard viewer, or just hold the phone close):**
1. Open **Heart** → eye → **VR (Cardboard)** → **Start VR** (iPhone: Allow motion). Android goes full screen and sideways; on the iPhone turn the phone sideways.
2. Put the phone in the viewer. Look at a part and hold still: a ring fills and its card opens below. Look at **Close** on the card to close it.
3. Look down: **Recenter** and **Exit VR**. Look at **Exit VR**, or take the phone out and tap the screen.
4. Also try the **Solar System**, the **Anatomy Atlas** (look at a bone) and **Stars & Beyond** in VR.
5. Frame rate: open **https://eduxr-delta.vercel.app/?fps#/anatomy/atlas?mode=cardboard** → Start VR. The number at the bottom should stay at **45 or more**.

Tell me: does the view lag or drift, is it comfortable in the viewer (lined up, text readable), is the 1.5 s look too slow or too fast, and the fps numbers.

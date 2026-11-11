# Project Progress — EduXR (Anatomy + Solar System)

Overall: 0 / 8 phases done (0%)
[░░░░░░░░░░░░░░░░░░░░] 0%

| Phase | Name | Status | Completed on |
|---|---|---|---|
| 0 | Audit + plan | 🔄 In progress (waiting for your OK) | — |
| 1 | Mobile foundation | ⬜ Not started | — |
| 2 | Anatomy module | ⬜ Not started | — |
| 3 | AR — Place in Room | ⬜ Not started | — |
| 4 | AR — Marker | ⬜ Not started | — |
| 5 | Magic Window + Cardboard VR | ⬜ Not started | — |
| 6 | Demo polish | ⬜ Not started | — |
| 7 | QA pass + DEMO.md | ⬜ Not started | — |

Live app: **https://eduxr-delta.vercel.app** (auto-deploys on every push to `main`) · Repo: https://github.com/ASIFALI0001/ARVR · Audit + architecture plan: [docs/AUDIT.md](docs/AUDIT.md) · Screenshots: `ARVR/screenshots/<phase>/` (next to this repo folder)

Demo phones: **iQOO Neo 10** (Android, ARCore supported → all 5 view modes) and **iPhone 16** (3D, Magic Window, Cardboard, AR Marker + AR Quick Look; iPhone has no WebXR AR).

## Phase 0 — Audit + plan  🔄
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
- [ ] Your OK to start Phase 1

## Phase 1 — Mobile foundation  ⬜
Tooling
- [ ] Fix all 59 lint errors + 1 warning (no visible behaviour change)
- [ ] Code splitting: `React.lazy` per module, separate three/R3F chunk, bundle report (`rollup-plugin-visualizer`)
- [ ] Keep the WebXR emulator out of production builds (dev only)
- [ ] Self-host the 3D label font and the detect-gpu benchmark data (offline)
- [x] Vercel project `eduxr` + `vercel.json` (done in Phase 0)
- [ ] Netlify + GitHub Pages fallback config (correct `base`) and written deploy steps in the README
- [x] Pushed to your GitHub repo and connected it to Vercel, so every push auto-deploys (done in Phase 0)

App shell
- [ ] `APP_NAME` constant ("EduXR — Anatomy & Space"), page title, rename in UI
- [ ] Tiny hash router (`#/`, `#/anatomy`, `#/space/solar?mode=3d`, …): Back button + bookmarks work
- [ ] New home screen: two big cards (Human Anatomy, Solar System & Space) + "How to view" sheet
- [ ] QR code of the current URL on desktop ("Scan to open on your phone")
- [ ] Design system: tokens CSS (colours, radius, spacing, type) + Button, Chip, SegmentedControl, BottomSheet, Slider, Toast, Loader
- [ ] Mobile CSS: `dvh`, safe-area insets, no scroll bounce / pull-to-refresh, no double-tap zoom, no long-press callout, ≥ 48 px targets, ≥ 15 px text, portrait + landscape
- [ ] Error boundary per module ("Something went wrong — Back to Home") + WebGL context-loss recovery
- [ ] Lazy module loading with a progress loader (drei `useProgress`)
- [ ] Wake Lock while in a module (+ iOS fallback) and a Fullscreen button

Device + performance layer
- [ ] `useDeviceCapabilities()` → `{ webxrAR, webxrVR, gyro, gyroNeedsPermission, isIOS, isAndroid, gpuTier }`
- [ ] Quality tiers High / Medium / Low: DPR clamp `[1, 1.75]`, `PerformanceMonitor` + `AdaptiveDpr`, antialias, star/asteroid counts
- [ ] Shared `src/three/` helpers: texture loading with `colorSpace`, dispose helpers, pause rendering when the tab is hidden, `frameloop="demand"` on static screens
- [ ] Textures: starfield 4096 → 2048 px, WebP versions, max 2048 px (Sun/Earth/Jupiter) and 1024 px (rest)
- [ ] `XRViewer` + View Mode switcher (3D active; other modes greyed out with a reason)

Existing modules on phones (keep logic and data)
- [ ] Move into `src/modules/space/` and `src/modules/physiology/`
- [ ] Solar System: compact top bar, controls in a bottom sheet, planet info in a bottom-sheet card (replaces floating popups)
- [ ] Day/Night, Eclipses, Stars & Beyond and the 8 body sub-views: panels pinned to the screen (bottom sheet / top bar)
- [ ] Bug fixes: Stars autoplay timers, Day/Night per-frame `setState` + leaked lines, Moon drag rotating the camera, tap vs drag, overlapping headers, objects created during render
- [ ] Desktop hints replaced by touch hints; "Enter VR" only when a headset is really supported
- [ ] `npm run lint` + `npm run build` clean, screenshots in `screenshots/phase1/`, redeploy, PHASES.md updated, commit

## Phase 2 — Anatomy module  ⬜
Model pipeline
- [x] 6 Sketchfab glTF zips in `raw-models/` (verified)
- [ ] Part names: Sketchfab's glTF lost them (meshes merged by material) → take names from the "Original format" OBJ downloads (fallback: Z-Anatomy's Blender file)
- [ ] Inspection report per system: size, mesh / triangle / material counts, units, up-axis, name quality
- [ ] Split by material and keep each structure once (layer files repeat the skeleton)
- [ ] `scripts/build-models.mjs`: unzip glTF → dedup / prune / weld, merge per system, simplify (ratio tests with before/after renders), meshopt + quantize
- [ ] Budgets met: ≤ 150k triangles and ≤ 4 MB per system; ≤ 600k triangles with everything on
- [ ] All systems aligned (same origin, scale, up-axis); overlay check renders
- [ ] `scripts/extract-names.mjs` → part-name JSON per system (for tap-to-identify)
- [ ] Meshopt decoder works offline; README section on rebuilding the models
- [ ] Fallback: the primitive `HumanBodyModel` is used if models are missing

Module
- [ ] `anatomyData.ts`: ~40 key structures with simple facts
- [ ] Load each system on first toggle, cache it, spinner on its chip
- [ ] System chips (show/hide, overlay mode) with opacity sliders; clean "x-ray" look for see-through layers
- [ ] Next / Previous system stepper with title + 2-line description
- [ ] Tap a part → glow highlight + bottom-sheet info card (tap vs drag, haptic)
- [ ] Labels mode: 3D text with leader lines, always facing the camera (works in XR)
- [ ] Explode slider (organs move outward)
- [ ] Search box: camera flies to the part and highlights it
- [ ] Materials: ivory bone, deep-red muscle, yellow nerves, red arteries / blue veins, natural organ colours
- [ ] "Physiology animations" links: Beating Heart, Lungs, Brain, Digestion
- [ ] Z-Anatomy credit (CC BY-SA 4.0) in README
- [ ] Performance check: < 150 draw calls, FPS on the Medium tier
- [ ] `npm run lint` + `npm run build` clean, screenshots in `screenshots/phase2/`, redeploy, PHASES.md updated, commit

## Phase 3 — AR Place in Room  ⬜
- [ ] XR store set up: hit-test, DOM overlay, anchors if available, `offerSession` off
- [ ] Shown only when `immersive-ar` is supported; on iPhone, hidden with a pointer to AR Marker / AR Quick Look
- [ ] Reticle (soft ring + pulse) and "Move your phone slowly to find a surface" hint
- [ ] Tap to place, scale-up drop animation, contact shadow
- [ ] Gestures: drag = move on the surface, pinch = scale (0.1×–3×), twist = rotate
- [ ] "Re-place" and "Exit AR" always visible
- [ ] Anatomy: Life size (~1.7 m standing on the floor) / Tabletop (~30 cm)
- [ ] Solar System: ~1 m tabletop model floating above the surface, orbits keep running, tap a planet for its info card, "Walk inside" (Sun in the middle of the room), no starfield, true scale disabled
- [ ] Physiology animations can also be placed
- [ ] Failure paths: camera denied, ARCore missing, session ended by the OS, page backgrounded → friendly message + back to 3D
- [ ] Desktop smoke test with the WebXR emulator; list of what must be tested on the iQOO Neo 10
- [ ] iPhone 16: "View in your room" button using AR Quick Look with pre-exported `.usdz` files (anatomy model + solar system)
- [ ] `npm run lint` + `npm run build` clean, screenshots in `screenshots/phase3/`, redeploy, PHASES.md updated, commit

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
- **Waiting on you:** your OK to start Phase 1, and (before Phase 2) the 6 "Original format" downloads below.
- **GitHub + deploy:** your repo is https://github.com/ASIFALI0001/ARVR (branch `main`). Every push to `main` deploys to https://eduxr-delta.vercel.app automatically. Your teammate's repo stays as remote `upstream` (fetch-only).
- **Anatomy part names (needed for Phase 2's tap-to-identify):** the glTF zips you downloaded are good, but Sketchfab merged every mesh by material, so there are no names like "Femur" or "Biceps". The original OBJ files should still have them. On the same 6 pages, click **Download 3D Model → Original format** (~270 MB in total) and save the zips into `EDVR\raw-models\` next to the others. Don't unzip; any names are fine.
  - Myology (79 MB): https://sketchfab.com/3d-models/none-31b40fd809b14665b93773936d67c52c
  - Angiology (55 MB): https://sketchfab.com/3d-models/none-0caae8f894cc40b69f3f78adf14b9665
  - Neurology (44 MB): https://sketchfab.com/3d-models/none-3bfe9ac6efd84555a311f8ea50dd174d
  - Muscular insertions (28 MB): https://sketchfab.com/3d-models/none-5f2a69f2b0cc47c2ab9853cabdea881f
  - Splanchnology (27 MB): https://sketchfab.com/3d-models/none-5cfafb312f504815aa3fec55735607a6
  - Arthrology (24 MB): https://sketchfab.com/3d-models/none-a890d801336047d683d56d8bc676e894
- **Lint gate for Phase 0:** lint fails on 59 existing errors, and Phase 0 has no code changes. They are fixed in Phase 1, so Phase 0 is marked done when you give the OK.
- **Defaults in use** (you didn't object): name "EduXR — Anatomy & Space"; dark glass UI with teal accents (anatomy) and violet accents (space); keep `brain.jpg`, put the heart on a sharper marker card, replace the iStock body image with a render of our own Z-Anatomy model.
- **Disk:** drive D: has ~31 GB free, which is enough for the models (~260 MB of zips).

## How to test the last finished phase on my phone
- Phase 0 has no app changes. What's live is your teammate's original app, so you'll see the phone problems from the audit (Phase 1 fixes them).
- Open **https://eduxr-delta.vercel.app** on the iQOO Neo 10 and the iPhone 16, or scan `ARVR/screenshots/phase0-deploy/open-on-phone-qr.png` from your laptop screen.
- Try: the home page (can you scroll?), Space Science → Solar System Explorer (do the panels cover the planets?), Biology → Human Body Explorer → Whole Body (are the layer checkboxes visible?).

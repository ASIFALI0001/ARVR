# Project Progress — EduXR (Anatomy + Solar System)

Overall: 2 / 8 phases done (25%)
[█████░░░░░░░░░░░░░░░] 25%

| Phase | Name | Status | Completed on |
|---|---|---|---|
| 0 | Audit + plan | ✅ Done | 2026-11-11 |
| 1 | Mobile foundation | ✅ Done | 2026-11-11 |
| 2 | Anatomy module | ⬜ Not started | — |
| 3 | AR — Place in Room | ⬜ Not started | — |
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

## Phase 2 — Anatomy module  ⬜
Model pipeline
- [x] 6 Sketchfab glTF zips in `raw-models/` (verified)
- [x] 6 "Original format" zips downloaded; the OBJ keeps part names (checked Splanchnology: 322 named objects like `Frontal_bone`, `Mandible`)
- [ ] Part names: clean up OBJ names (`Parietal_bone.r_Generated_Mesh_From_X3D.642` → "Parietal bone (right)") and use them for tap-to-identify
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
- **Waiting on you:** your OK to start Phase 2 (everything it needs is downloaded).
- **GitHub + deploy:** your repo is https://github.com/ASIFALI0001/ARVR (branch `main`). Every push to `main` deploys to https://eduxr-delta.vercel.app automatically. Your teammate's repo stays as remote `upstream` (fetch-only).
- **Anatomy models:** all 12 zips are in `EDVR\raw-models\` (6 glTF + 6 original OBJ). The original Google Drive link is dead; the Sketchfab pages are in [docs/AUDIT.md](docs/AUDIT.md).
- **Bundle (Phase 1 build, gzip):** home screen ≈ 77 KB in total (HTML + CSS + app shell + React). Opening the first 3D screen adds three.js + R3F ≈ 294 KB once, then 3–17 KB per module.
- **Defaults in use** (you didn't object): name "EduXR — Anatomy & Space"; dark glass UI with teal accents (anatomy) and violet accents (space); keep `brain.jpg`, put the heart on a sharper marker card, replace the iStock body image with a render of our own Z-Anatomy model.
- **Phone checks done in emulation only:** layouts, taps and errors were checked on iPhone 16 / iQOO Neo 10 screen sizes in Chrome. Real-phone feel (smoothness, gyro, Safari quirks) needs your test below.

## How to test the last finished phase on my phone
Phase 1 (mobile foundation) is live at **https://eduxr-delta.vercel.app**. Open it on the iQOO Neo 10 (Chrome) and the iPhone 16 (Safari), or scan `ARVR/screenshots/phase0-deploy/open-on-phone-qr.png`.
1. **Home:** scroll down, tap **How to view** (it lists which view modes your phone supports), then open each topic.
2. **Solar System:** tap a planet → it flies there and shows an info sheet; tap **Fly here / Overview**; try the speed buttons and the sliders button (Controls); rotate with one finger, pinch to zoom. Turn the phone sideways.
3. **Human Body Explorer:** switch layers on and off (Whole body), tap an organ, swipe the tab strip to Heart / Brain / Digestion and play the animations.
4. **Eclipses:** drag the Moon around Earth — the camera must stay still. **Day & Night:** tap **Animate**.
5. Use the phone's **Back** gesture/button: it goes back one screen. The screen should not dim while you are in a 3D screen. On the iQOO, try the full-screen button.
6. Tell me anything that feels slow, small or confusing.

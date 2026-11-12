# EduXR — Anatomy & Space

Explore the human body and the Solar System in 3D, AR and VR, right on your phone. Built with React, Three.js and WebXR. One HTTPS link, no app install.

**Live:** https://eduxr-delta.vercel.app · **Progress:** [PHASES.md](PHASES.md) · **Audit & plan:** [docs/AUDIT.md](docs/AUDIT.md)

> This project builds on the original *Explore VR* app by our teammate (Space + Biology modules) and continues the ideas of our Unity *AR-Anatomy* app (marker AR, system toggles, overlay mode).

## Run it

```bash
npm install
npm run dev        # https://localhost:5173 (also on your Wi-Fi: https://<laptop-IP>:5173)
npm run build      # type-check + production build → dist/
npm run preview    # serve the build (HTTPS)
npm run lint       # must stay at 0 errors / 0 warnings
npm run analyze    # build + bundle treemap → stats.html
npm run textures   # rebuild the WebP textures from assets-src/textures
npm run models:build   # rebuild the anatomy models (needs the raw downloads, see below)
npm run models:names   # list all part names + check the anatomy info cards
npm run models:extra   # rebuild the heart / neuron / air-sac close-up models (needs the raw downloads)
npm run thumbs         # re-render the menu pictures from the app itself (dev server must be running)
npm run markers        # re-render the AR cards and compile their tracking data (dev server must be running)
```

### Test on your phone
- **Easiest:** open the live link (or scan the QR code shown on the home screen on a laptop).
- **Local:** `npm run dev`, connect the phone to the same Wi-Fi, open `https://<laptop-IP>:5173` and accept the certificate warning. Camera, motion sensors and WebXR need HTTPS. Offline mode (PWA) only works on the real deploy, not with this self-signed certificate.
- Fake a weaker device for testing: `?caps=noar,nogyro,ios` and/or `?tier=low` (e.g. `https://localhost:5173/?tier=low#/space/solar`). `?fps` shows the frame rate.
- AR on a computer: `npm run dev`, then open `https://localhost:5173/?caps=ar#/anatomy/atlas?mode=ar-place`. An emulated headset in a synthetic room stands in for the phone (dev only, and only on `localhost`). `?caps=ios,quicklook` shows the iPhone path (the USDZ file downloads instead of opening).
- Magic Window and Cardboard on a computer: `?caps=gyro` (no motion sensor there: drag to look around), e.g. `https://localhost:5173/?caps=gyro#/space/solar?mode=magic`. `?caps=vr` shows headset VR with an emulated Quest 3 (dev, `localhost` only).

## Deploy

| Where | How |
|---|---|
| **Vercel** (main) | The GitHub repo is connected to the Vercel project `eduxr`. Every push to `main` deploys to https://eduxr-delta.vercel.app automatically. Manual: `vercel deploy --prod`. |
| **Netlify** (backup) | New site → import the GitHub repo. `netlify.toml` sets the build (`npm run build`, publish `dist`). |
| **GitHub Pages** (backup) | Repo Settings → Pages → Source: *GitHub Actions*. Then Actions → *Deploy to GitHub Pages* → *Run workflow*. It builds with `BASE_PATH=/<repo>/` so it works under `https://<user>.github.io/<repo>/`. |

All screens use hash URLs (`#/space/solar`, `#/anatomy/heart`), so deep links work on every host without server rewrites.

## Project structure

```
src/
  config/app.ts          app name + accent colours (change the name here)
  router/                tiny hash router (Back button + bookmarks)
  ui/                    design system: tokens.css, buttons, chips, bottom sheet, sliders, toasts, layout
  xr/                    XRViewer (one viewer for every view mode), device capabilities, view modes
    ar/                  AR "Place in Room": placement, reticle, gestures, WebXR session, AR Quick Look export
    marker/              AR Marker: camera, MindAR tracking of the printed cards
    vr/                  Magic Window, Cardboard and headset VR: motion controls, viewpoints, stereo, gaze, 3D menu and cards
  three/                 shared 3D helpers: quality tiers, textures, labels (self-hosted font), dispose
  hooks/                 wake lock, full screen, page visibility, media queries
  pages/                 Home (+ desktop QR code)
  modules/
    anatomy/             Human Anatomy hub + Anatomy Atlas (Z-Anatomy models, info cards in anatomyData.ts)
    physiology/          Heart, Lungs, Brain, Digestion (Z-Anatomy organs + 3 close-up models)
    space/               Solar System, Day & Night, Eclipses, Stars & Beyond
public/                  textures (WebP), label font, GPU benchmark data, models/anatomy (6 GLB + parts.json),
                         models/extra (3 close-up GLB), thumbs (menu pictures rendered from the app),
                         markers (printable AR cards + tracking data), vendor/mind-ar-1.2.5 (MindAR, unchanged)
assets-src/              original full-size textures (not deployed)
scripts/                 texture + model pipelines (inspect-models, build-models, extract-names, build-extra-models),
                         render-thumbs (menu pictures), make-markers (AR cards)
raw-models/              the big Z-Anatomy downloads (git-ignored, not deployed)
```

## Modules

### Anatomy Atlas
The real 3D anatomy atlas **Z-Anatomy**, prepared for phones: six body systems (skeleton, muscles, nervous system, heart & blood vessels, organs, muscle attachments) with about 2,500 named parts, all lined up on the same body.
- **Systems:** coloured chips switch systems on and off: *One at a time* or *Overlay* (stack them like the layers of the body). A stepper at the bottom walks through the systems with a short explanation.
- **See-through layers:** an opacity slider per system with a clean x-ray look (only the outline of a faded layer stays visible), plus an "X-ray: everything" preset.
- **Tap any part** to see its name; 76 key structures (heart, femur, liver, cerebrum, …) have an info card with facts, and the heart, lungs, brain and digestive organs link to their physiology animations.
- **Labels:** 3D labels with leader lines for the key parts of the current system. They always face the camera and stay readable at any zoom (they work in AR/VR too).
- **Explode:** a slider pulls the organs apart.
- **Search:** find any part by name; the camera flies to it and it lights up (outer layers turn see-through when it is hidden inside them).
- **Phone-friendly:** each system is one mesh (one draw call; about a dozen draw calls with everything on), downloaded only when first shown (0.2–0.8 MB each, 2.7 MB for all six) and then kept in memory. Nothing comes from a CDN (the decoder is bundled); full offline mode arrives with the PWA in Phase 6. If a model cannot load, a message with *Try again* is shown.

### Solar System
The Sun, 8 planets, Pluto and major moons with NASA-based textures, bump maps, Earth's clouds and Saturn/Uranus rings. Elliptical orbits with real eccentricity (Kepler's equation), real orbital periods, axial tilts and rotation periods, plus an instanced asteroid belt. Switch between *Visual* (compressed) and *True scale* (1 AU = 8 units). Speed buttons and a time slider fast-forward the orbits. Tap any body to fly to it, follow it and read about it.

### Day, Night & Seasons
A tilted Earth orbiting the Sun with its real 23.4° axial tilt fixed in space. Sliders for the day of the year, time of day and the observer's latitude, plus quick buttons for equinoxes, solstices, the equator, tropics, Arctic Circle and pole. The panel shows date, season, where the Sun is overhead, day length, sunrise and sunset, including polar day and polar night. Real city lights glow on Earth's night side.

### Eclipses & Moon Phases
The Sun, Earth and a Moon you can drag around its orbit. A live "view of the Moon from Earth" shows the phase and how much is lit. Shadow cones explain eclipse geometry, and the app tells you when a solar or lunar eclipse is possible.

### Stars & Beyond
- **Constellations:** a planetarium sky with 8 famous constellations at their real star positions (RA/Dec). Tap a name or a star to learn about it.
- **Star life cycle:** 8 stages from nebula to neutron star or black hole, with auto-play.
- **Black hole:** event horizon, a glowing accretion disk spinning at Keplerian speeds, and a photon ring.

### Physiology: Heart, Lungs, Brain, Digestion
Four screens that bring the real Z-Anatomy organs to life, plus three detailed close-up models. Tap any part for a card; the labels button shows or hides 3D labels.
- **Heart:** the Z-Anatomy heart beats (atria, then ventricles) in step with a live ECG trace; choose a calm, normal or running heart rate. *Cut open* shows an animated, sliced-open heart with its four chambers and four valves labelled.
- **Lungs:** the lungs fill as the diaphragm flattens, inside a see-through rib cage, with air flowing through the trachea and a live breathing curve; choose resting, walking or running. *Air sacs* zooms into the alveoli: they swell with each breath, oxygen streams in and carbon dioxide streams out.
- **Brain:** *Lobes* colours the frontal, parietal, temporal and occipital lobes and the cerebellum (split the two halves apart); *Inside* shows the deep parts (brainstem, thalamus, corpus callosum, …); *Neuron* shows a nerve cell firing, with the signal jumping between the gaps in the myelin.
- **Digestion:** a five-step story from mouth to large intestine; the camera follows the food, the oesophagus squeezes in waves and the stomach churns.

The old shape-built *Human Body Explorer* is gone: its Whole Body and Organ Systems views are covered by the Anatomy Atlas, Cross-section became the Atlas' *Slice* tool, and old `#/anatomy/body` links open the matching new screen.

## AR: Place in Room

Every anatomy screen and the Solar System can be placed in the room: tap the **eye** button at the top → **AR — Place in Room**.
- **Android** (Chrome with *Google Play Services for AR*): WebXR AR. Move the phone until a ring appears on the floor or a table, tap to place, then drag to move, pinch to resize (0.1×–3×) and twist to turn. **Place again** and **Exit AR** stay at the top, with the screen's sizes between them (Atlas: life size / tabletop; organs: real size / big; Solar System: tabletop / walk inside). The model is kept on a WebXR anchor; the screen's own controls and info cards keep working over the camera image.
- **iPhone / iPad** (no WebXR AR): **View in your room** exports what the screen shows to a USDZ file on the phone and opens Apple's AR Quick Look (the model does not move there).
- If AR cannot start (camera blocked, AR services missing) or the phone stops it (switching apps), the screen says why and offers to start again or go back to 3D.

The XR library loads only when AR is opened. Code: `src/xr/ar/` (`ArStage` places the scene, `ArXr` runs hit tests and anchors, `useArController` handles the session, gestures and the iPhone export).

## AR: Marker (printed cards)

Works on every phone with a camera, iPhone included: tap the **eye** button → **AR — Marker** → **Start camera**, and point the camera at the screen's card. Print the cards from `/markers/index.html` (one per A4 page, 15×20 cm) or show one on another screen.
- Cards: **body** (Anatomy Atlas, Lungs, Digestion), **heart**, **brain**, **Solar System**. The screen's own scene stands on its card (sizes: on the card / big), with its labels, animations and controls; tap a part for its card.
- When the card leaves the view the model stays a moment, then shrinks away; it pops back when the card is found again. Exit, leaving the screen or switching apps turns the camera off.
- Tracking: [MindAR](https://github.com/hiukim/mind-ar-js) 1.2.5 (MIT), its browser build vendored unchanged in `public/vendor/mind-ar-1.2.5/` and driven by our own code (`src/xr/marker/`); it loads only in this mode (364 KB gzip + 0.45–0.6 MB per card).
- The cards are rendered from the app's own scenes and compiled by `npm run markers` (`scripts/make-markers.mjs`), which also reports how many features each card has (all four beat the old marker pictures).

## Magic Window and VR

- **Motion (Magic Window)**, phones with a motion sensor: move the phone to look around the scene; drag sideways to turn (around the model on anatomy screens), pinch to come closer, **Recenter** (top bar) puts the screen's subject in front again. iPhone asks once to **Allow motion**. Each screen has a viewpoint (`<VrViewpoint>`): in front of the model on the anatomy screens, floating above the planets on the Solar System, at the centre of the sky for the constellations.
- **VR (Cardboard)**: **Start VR**, turn the phone sideways and put it in a cardboard viewer. Side-by-side stereo with the same motion controls; look at a part and hold still for 1.5 s to select it (a ring fills), and its card floats below it (look at **Close**). Look down for **Recenter** and **Exit VR**, or take the phone out and tap the screen. Android goes full screen in landscape; the quality steps down one tier while two views are drawn.
- **VR headset** (Quest, Pico or a computer with a headset; never offered on phones): **Enter VR** starts WebXR; controllers or hands point at parts and select them, with the same 3D menu and cards.

Code: `src/xr/vr/` (`vrCamera` motion controls and viewpoints, `VrRig` stereo + gaze cursor, `VrPanels` 3D menu and card, `useVrController` permission, full screen and the headset session). Info sheets show in VR when they pass their text as `<BottomSheet vr=…>`.

## Anatomy models: how they are made

The Z-Anatomy downloads are 19 million triangles (1.4 GB of OBJ files). A Node pipeline turns them into six phone models of 40k–140k triangles each (590k in total, 2.7 MB), keeping every part's name:

1. Download the six Z-Anatomy *Original format* zips from Sketchfab into `raw-models/` (links in [docs/AUDIT.md](docs/AUDIT.md)).
2. `npm run models:inspect` → unzips them and reports what is inside.
3. `npm run models:build` → cleans the names, removes repeated structures, simplifies every part with the same error (meshoptimizer), merges each system into one mesh, compresses (quantization + meshopt) → `public/models/anatomy/`.
4. `npm run models:names` → lists all part names and checks the info cards.

Details, numbers and before/after comparisons: [docs/MODELS.md](docs/MODELS.md).

**Close-up models** (heart, neuron, air sacs): download the three Sketchfab zips (links in the credits below) into `raw-models/` as `beating-heart.zip`, `neuron.zip` and `alveoli_model.zip`, then run `npm run models:extra`. It converts the materials, shrinks textures to 1024 px WebP, simplifies the air sacs (618k → 62k triangles), scales everything to metres and compresses it → `public/models/extra/` (2.5 MB for all three).

## Credits & licences

- Planet and sky textures: **Solar System Scope** (https://www.solarsystemscope.com/textures/), **CC BY 4.0**, based on NASA data. Earth night lights from the same source.
- Additional Earth maps from the **three.js** example textures (MIT).
- 3D label font: **Inter** by Rasmus Andersson, **SIL Open Font License 1.1** (`public/fonts/OFL.txt`).
- GPU benchmark data: **detect-gpu** by pmndrs (MIT).
- Anatomy models: **Z-Anatomy** (https://www.z-anatomy.com/), **CC BY-SA 4.0**, based on BodyParts3D by the Database Center for Life Science (DBCLS). The simplified models and part table in `public/models/anatomy/` are adaptations and are shared under the same licence (CC BY-SA 4.0).
- Close-up models from Sketchfab, all **CC BY 4.0** (resized, recoloured or simplified for phones):
  - "Beating-heart" by jalmer: https://sketchfab.com/3d-models/beating-heart-d9845afb1ee64ad094adc96320c67d98
  - "Neuron" by Versal: https://sketchfab.com/3d-models/neuron-d40557a1e4154267b78117433bc51296
  - "Alveoli Model" by odesypt: https://sketchfab.com/3d-models/alveoli-model-bb1526fdcd204973ba5128b948eefc26
- AR card tracking: **MindAR** by hiukim (https://github.com/hiukim/mind-ar-js), **MIT**; licence in `public/vendor/mind-ar-1.2.5/LICENSE`.
- Model tools: **meshoptimizer** and **glTF Transform** (MIT); the app decodes the models with three.js' meshopt decoder (MIT).
- Astronomical data: NASA Planetary Fact Sheet, JPL Horizons, the IAU and standard star catalogues.

## Stack

React 19 · TypeScript (strict) · Vite 7 · three.js r182 · @react-three/fiber 9 · @react-three/drei 10 · @react-three/xr 6

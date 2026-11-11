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
```

### Test on your phone
- **Easiest:** open the live link (or scan the QR code shown on the home screen on a laptop).
- **Local:** `npm run dev`, connect the phone to the same Wi-Fi, open `https://<laptop-IP>:5173` and accept the certificate warning. Camera, motion sensors and WebXR need HTTPS. Offline mode (PWA) only works on the real deploy, not with this self-signed certificate.
- Fake a weaker device for testing: `?caps=noar,nogyro,ios` and/or `?tier=low` (e.g. `https://localhost:5173/?tier=low#/space/solar`).

## Deploy

| Where | How |
|---|---|
| **Vercel** (main) | The GitHub repo is connected to the Vercel project `eduxr`. Every push to `main` deploys to https://eduxr-delta.vercel.app automatically. Manual: `vercel deploy --prod`. |
| **Netlify** (backup) | New site → import the GitHub repo. `netlify.toml` sets the build (`npm run build`, publish `dist`). |
| **GitHub Pages** (backup) | Repo Settings → Pages → Source: *GitHub Actions*. Then Actions → *Deploy to GitHub Pages* → *Run workflow*. It builds with `BASE_PATH=/<repo>/` so it works under `https://<user>.github.io/<repo>/`. |

All screens use hash URLs (`#/space/solar`, `#/anatomy/body?view=heart`), so deep links work on every host without server rewrites.

## Project structure

```
src/
  config/app.ts          app name + accent colours (change the name here)
  router/                tiny hash router (Back button + bookmarks)
  ui/                    design system: tokens.css, buttons, chips, bottom sheet, sliders, toasts, layout
  xr/                    XRViewer (one viewer for every view mode), device capabilities, view modes
  three/                 shared 3D helpers: quality tiers, textures, labels (self-hosted font), dispose
  hooks/                 wake lock, full screen, page visibility, media queries
  pages/                 Home (+ desktop QR code)
  modules/
    anatomy/             Human Anatomy hub + Anatomy Atlas (Z-Anatomy models, info cards in anatomyData.ts)
    physiology/          Human Body Explorer: 8 views (whole body … scale zoom)
    space/               Solar System, Day & Night, Eclipses, Stars & Beyond
public/                  textures (WebP), label font, GPU benchmark data, models/anatomy (6 GLB + parts.json)
assets-src/              original full-size textures (not deployed)
scripts/                 texture + anatomy model pipelines (inspect-models, build-models, extract-names)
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
- **Phone-friendly:** each system is one mesh (one draw call; about a dozen draw calls with everything on), downloaded only when first shown (0.2–0.8 MB each, 2.7 MB for all six) and then kept in memory. Nothing comes from a CDN (the decoder is bundled); full offline mode arrives with the PWA in Phase 6. If the models cannot load, a simple body is shown instead.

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

### Human Body Explorer
A 3D human figure built from simple shapes, with 8 views:
- **Whole Body:** six layers to switch on and off (skin, muscle, skeleton, organs, nerves, blood vessels). Tap an organ to learn about it.
- **Organ Systems:** light up one of 7 systems; everything else dims.
- **Beating Heart:** four chambers beating in rhythm with blood flow (red = oxygen-rich, blue = oxygen-poor) and a heart-rate slider.
- **Lungs:** breathing lungs and an alveolus zoom with O₂/CO₂ exchange.
- **Brain:** six lobes (tap one) and a neuron with a travelling signal.
- **Digestion:** follow a bite of food from mouth to rectum.
- **Cross-section:** an MRI-style cutting plane through the body.
- **Scale Zoom:** from the whole body (~1.7 m) down to DNA (~2 nm).

## Anatomy models: how they are made

The Z-Anatomy downloads are 19 million triangles (1.4 GB of OBJ files). A Node pipeline turns them into six phone models of 40k–140k triangles each (590k in total, 2.7 MB), keeping every part's name:

1. Download the six Z-Anatomy *Original format* zips from Sketchfab into `raw-models/` (links in [docs/AUDIT.md](docs/AUDIT.md)).
2. `npm run models:inspect` → unzips them and reports what is inside.
3. `npm run models:build` → cleans the names, removes repeated structures, simplifies every part with the same error (meshoptimizer), merges each system into one mesh, compresses (quantization + meshopt) → `public/models/anatomy/`.
4. `npm run models:names` → lists all part names and checks the info cards.

Details, numbers and before/after comparisons: [docs/MODELS.md](docs/MODELS.md).

## Credits & licences

- Planet and sky textures: **Solar System Scope** (https://www.solarsystemscope.com/textures/), **CC BY 4.0**, based on NASA data. Earth night lights from the same source.
- Additional Earth maps from the **three.js** example textures (MIT).
- 3D label font: **Inter** by Rasmus Andersson, **SIL Open Font License 1.1** (`public/fonts/OFL.txt`).
- GPU benchmark data: **detect-gpu** by pmndrs (MIT).
- Anatomy models: **Z-Anatomy** (https://www.z-anatomy.com/), **CC BY-SA 4.0**, based on BodyParts3D by the Database Center for Life Science (DBCLS). The simplified models and part table in `public/models/anatomy/` are adaptations and are shared under the same licence (CC BY-SA 4.0).
- Model tools: **meshoptimizer** and **glTF Transform** (MIT); the app decodes the models with three.js' meshopt decoder (MIT).
- Astronomical data: NASA Planetary Fact Sheet, JPL Horizons, the IAU and standard star catalogues.

## Stack

React 19 · TypeScript (strict) · Vite 7 · three.js r182 · @react-three/fiber 9 · @react-three/drei 10 · @react-three/xr 6

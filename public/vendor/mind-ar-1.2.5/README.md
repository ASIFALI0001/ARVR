# MindAR 1.2.5 (image tracking), browser build

Unchanged copy of `dist/mindar-image.prod.js` and the two files it imports, from the npm package
`mind-ar@1.2.5` (https://github.com/hiukim/mind-ar-js, MIT licence, see LICENSE).
Vendored because its three.js wrapper does not work with three 0.182 and the npm package needs a
native `canvas` build. The app drives MindAR's `Controller` itself (`src/xr/marker/`), and
`scripts/make-markers.mjs` uses its `Compiler` to build `public/markers/targets.mind`.

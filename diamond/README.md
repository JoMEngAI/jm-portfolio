# Diamond portfolio — first-pass preview

This English-only prototype lives entirely under `diamond/`. The original
homepage, shared assets, assignment files, GitHub Pages settings, and workflows
are not changed. It uses the existing public résumé:
`../assets/resume/Joseph-Mendoza-Resume.pdf`.

## Preview

Run the existing **Start application** workflow and open `/diamond/` in
Replit's development Preview. No build step, backend, or new workflow is needed.
The same relative URLs work at `/websitetemplate/diamond/` on project Pages.
This pass does not publish the prototype.

## Interaction

- The static SVG and eight HTML chapter headings work without JavaScript.
- The first four chapters use the supplied copy. Chapters 5–8 have headings
  only; their additional copy, illustrations, and animations are deferred.
- **Explore in 3D** dynamically imports `scene.js`, which imports the local
  Three.js module. Neither is fetched or initialized before that click.
- With reduced motion enabled, the 3D control is hidden and WebGL is not
  initialized. A change to that preference also disposes an active scene.
- Dependency/network/WebGL failures keep the SVG, résumé, and HTML readable.
  A lost WebGL context returns to the still and offers a retry.
- Browser scroll position maps directly to 0°, 45°, 90°, and 135° at chapter
  anchors 1–4, linearly interpolating between them. Layer reveal follows the
  same position. The fourth state holds through chapters 5–8.
- No idle animation, inertia, accumulated rotation, scroll hijacking, orbit
  controls, external models, or external runtime assets are used.
- Anchor positions are remeasured on resize, layout changes, and page restore.
  Return-to-position equality assumes the same layout and viewport.
- Read-only `data-angle` and `data-reveal` attributes on `#scene-container`
  expose the mapped state; matching attributes on the canvas expose the
  rendered rotation/reveal. These are verification observables, not tracking.

## Dependency and license

Three.js **0.170.0 / r170**, MIT license, is self-hosted at
`vendor/three.module.min.js`. This version is a standalone ES module and does
not need additional runtime modules. The unmodified upstream license is
`vendor/THREE-LICENSE.txt`.

Download sources (development only; visitors do not contact these URLs):

- https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js
- https://cdn.jsdelivr.net/npm/three@0.170.0/LICENSE
- Upstream: https://github.com/mrdoob/three.js/tree/r170

SHA-256:

```text
08fd7545d13d2c7fb65ab691530a802dafefd638596501854f267d0fb13c39e7  three.module.min.js
4c40a1ef62450b857c3b2aaf294936304cd552d965fbcd9d32d4c5bcf4ba4454  THREE-LICENSE.txt
```

The SVG and scene geometry were created for this prototype. No Sen source
code, models, or assets were used. No analytics or private attachments were
added. No external font requests are made.

## Unit tests

With Python, `uv`, and QuickJS available:

```sh
PYTHONDONTWRITEBYTECODE=1 uv run --no-project --with quickjs python -m unittest discover -s diamond/tests -p 'test_*.py' -v
```

QuickJS is a test-only dependency; it is not shipped to the browser or added
to the root project configuration. The tests execute the actual JavaScript
mapping and cover exact stops, hold, reversal, exact return, reveal, unequal
spacing, clamping, and invalid anchors. Controller tests execute `main.js` with
a fake DOM and injected module loader, checking click-only loading, reduced
motion, module failure/retry, and context-loss fallback. Those are unit tests,
not browser or GPU tests.

## Browser acceptance suite

`tests/browser_check.py` contains Playwright checks for actual WebGL rotation,
hold/reversal/return, lazy network loading, keyboard activation/download,
mobile overflow, reduced motion, JavaScript disabled, failed module loading,
and context loss. In an environment with working Playwright/Chromium:

```sh
DIAMOND_TEST_URL=https://YOUR-DEVELOPMENT-HOST/diamond/ \
  uv run --no-project --with playwright python diamond/tests/browser_check.py
```

Use the actual development Preview host, not the example above. An optional
`DIAMOND_CHROMIUM` environment variable selects an installed browser executable.
This script reads the existing public PDF to verify its served bytes and does
not modify it.

## Verification recorded for this first pass

- **PASS:** 12 unit tests (seven mapping tests and five controller tests).
- **PASS:** development HTTP requests for `/diamond/`, its modules, the SVG,
  the self-hosted Three.js file, and the existing public PDF returned 200.
  The PDF response had the `application/pdf` content type.
- **PASS:** desktop (1440×1000) and mobile (390×844) initial views rendered in
  the screenshot browser without reported JavaScript errors. This is a visual
  check, not an exhaustive horizontal-overflow measurement.
- **PASS:** all 20 original tracked files matched their starting bytes, and
  every pending deliverable was under `diamond/`.
- **BLOCKED:** interactive browser automation could not start in this Nix
  environment. The specialized browser-testing service was unavailable; the
  local Playwright alternative failed during browser startup because of
  runtime-library/loader incompatibilities. No browser acceptance test ran.
- **NOT RUN:** actual rendered 3D hold/reversal/return, browser network
  observation before/after click, keyboard navigation/download, measured
  mobile overflow while scrolling, and browser-based fallback scenarios.
- **NOT RUN:** Safari/iOS-device testing, deployment, and the owner's final
  content/PDF review. None is implied by the unit or HTTP results.

The actual WebGL behavior remains unverified. Do not interpret the unit tests
or the presence of an acceptance-test script as a passing browser run.

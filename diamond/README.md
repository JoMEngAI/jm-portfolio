# Diamond portfolio — immersive 3D page

Visitors reach this page from **Explore in 3D** in the main site's hero
(`../index.html`). It is English-only, static, and needs no build step. All
paths are relative, so it also works at `/websitetemplate/diamond/` on Pages.

## Experience

1. **Arrival.** The screen starts white. A procedurally modelled round-brilliant
   diamond falls, lands with a generated "clink"
   (`assets/diamond-landing.mp3`), and comes to rest on its side. The misty
   studio backdrop, header, and title then fade in.
2. **Hero.** The stone rests on a soft shadow and caustic and tilts slightly
   toward the cursor.
3. **Journey.** Scrolling moves the camera into the stone to the core
   (Layer 01), then outward one layer at a time (Layers 02–08). Each layer is
   a nested diamond that takes on its own color when it is the focus. Outer
   layers peel away so the focused layer is clear; inner layers keep a soft tint
   so the growth rings show through.
4. **Now.** The camera pulls back to the whole clear stone with every inner
   layer softly lit, plus the résumé download and a link back to the main site.

Scroll position alone determines the camera and layer state
(`scroll-state.mjs`), so scrolling back reverses exactly and the same position
always looks the same. Only the intro and the small cursor tilt are time-based.

## Rendering

- Three.js 0.170.0 (MIT), self-hosted in `vendor/`. No external models,
  textures, fonts, or runtime URLs; the studio environment, shadow, and caustic
  are drawn on canvases at startup.
- Diamond material is a custom shader: Fresnel reflection plus a two-bounce
  pavilion light path with a separate IOR per color channel (fire).
- Inside the stone (Layers 01–08), a faceted interior surrounds the camera:
  silvery facets meeting in starbursts, thin bright edges, and rainbow fire
  streaks. It is procedural, modelled on the owner's reference photo; the
  photo itself is not shipped.
- Nested transparent shells use painter's ordering (back faces outer→inner,
  then front faces inner→outer).

## Fallbacks and accessibility

- Every chapter is real HTML in reading order; the page reads fully without
  JavaScript or WebGL.
- Reduced motion: 3D does not auto-load and there is no falling intro. A
  "View the 3D diamond" button loads it on request.
- Module, shader, or WebGL failure and lost GPU context return to the static
  page. The white intro screen times out after 3.5 s if 3D never starts.
- Sound plays only on impact; if the browser blocks it, the Sound toggle in
  the header switches to "off" and replays the clink when turned on.

## Review links

`?at=N` opens at stop N with no intro (0 hero, 1–8 layers, 9 "now"), e.g.
`/diamond/?at=4`.

## Tests

```
PYTHONDONTWRITEBYTECODE=1 uv run --no-project --with quickjs python -m unittest discover -s diamond/tests -p 'test_*.py' -v
```

`test_scroll.py` covers the pure journey mapping; `test_loading.py` runs the
real `main.js` controller against a fake DOM (auto-load, intro, sound,
reduced motion, failure, and context loss). QuickJS is test-only.

## Deferred

- Narrative copy for Layers 05–08 (headings only for now).
- Node/network labels inside the stone.

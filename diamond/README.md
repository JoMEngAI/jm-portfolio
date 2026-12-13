# Diamond portfolio — immersive 3D front page

The page itself is the site's root `index.html`; this folder holds its code.
The static template lives at `classic.html` (top bar: **Static site**), and
its **Explore in 3D** button links back here. `diamond/index.html` only
redirects old links to the root. English-only, static, no build step, all
paths relative (works under a GitHub Pages subpath).

## Experience

1. **Arrival.** A white screen asks "So you want to learn more about Joseph?".
   Clicking **Yes** accepts sound (it unlocks audio inside the click, which
   browsers require). After a beat of white, the round-brilliant diamond
   tumbles down, lands with a generated impact sound
   (`assets/diamond-landing.mp3`, ElevenLabs sound effect, trimmed) and two
   small bounces, then rests alone for ~1.5 s before the misty studio,
   header and title fade in.
2. **Hero.** The stone rests on a soft shadow and caustic and tilts slightly
   toward the cursor.
3. **Journey.** Each stop holds still for a stretch of scrolling (`holdAt`,
   the card is sticky over the same range), then the camera travels to the
   next. Scrolling moves the camera into the stone to the core
   (Layer 01), then outward one layer at a time (Layers 02–08). Each layer is
   a nested diamond that takes on its own color when it is the focus. Outer
   layers peel away so the focused layer is clear; inner layers keep a soft tint
   so the growth rings show through.
4. **Now.** The camera pulls back to the whole clear stone with every inner
   layer softly lit, plus the résumé download and a link back to the main site.

Scroll position alone determines the camera and layer state
(`scroll-state.mjs`), so scrolling back reverses exactly and the same position
always looks the same. Only the intro and the small cursor tilt are time-based.

## Layer nodes (content goes in `content.js`)

Each layer lists its nodes in the card on the right (chips at the bottom on
phones) and shows them as glowing dots on that layer's diamond. Clicking a
link or a dot turns the stone until that node faces the viewer and opens its
text in the card; **← All of layer NN** goes back. Mouse users can drag the
stone while paused. Leaving the layer closes the node and eases the stone
back, so a scroll position always looks the same.

Positions are a tier plus a clock hour, looking down on the top of the
stone (12 = far side, 6 = facing you): `table center`, `table 1–12`,
`crown 1–12`, `girdle 1–12`, `pavilion 1–12`, `culet`. Open `/?positions`
(or `/?positions&at=N`) to see all 50 labelled on a layer. A bad position
is skipped with a console warning, and `test_nodes.py` fails on it.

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
- Reduced motion: no question screen, 3D does not auto-load and there is no
  falling intro. A
  "View the 3D diamond" button loads it on request.
- Module, shader, or WebGL failure and lost GPU context return to the static
  page and remove the question screen. If the page script never starts, the
  question screen is removed after 6 s.
- Sound plays only on impact; if the browser blocks it, the Sound toggle in
  the header switches to "off" and replays the clink when turned on.

## Review links

`?at=N` opens at stop N with no question or intro (0 hero, 1–8 layers,
9 "now"), e.g. `/?at=4`. `?positions` shows the position map.

## Tests

```
PYTHONDONTWRITEBYTECODE=1 uv run --no-project --with quickjs python -m unittest discover -s diamond/tests -p 'test_*.py' -v
```

`test_scroll.py` covers the journey mapping and holds; `test_nodes.py` covers
positions and validates `content.js`; `test_loading.py` runs the real
`main.js` controller against a fake DOM (question screen, intro, sound,
holds, reduced motion, failure, context loss). QuickJS is test-only.

## Deferred

- Narrative copy for Layers 05–08 (headings only for now).
- Node text, links and final positions (Joseph is supplying them).

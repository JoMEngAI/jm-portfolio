# Diamond portfolio — immersive 3D front page

The page itself is the site's root `index.html`; this folder holds its code.
The static template lives at `classic.html` (top bar: **Static site**), and
its **Explore in 3D** button links back here. `diamond/index.html` only
redirects old links to the root. English-only, static, no build step, all
paths relative (works under a GitHub Pages subpath).

## Experience

1. **Arrival.** A white screen asks "So you want to learn more about Joseph?".
   **Yes, with sound** opts in to sound (it unlocks audio inside the click,
   which browsers require); **Enter silently** runs the same experience with
   sound off. Nothing plays on page load. After a beat of white, the round-brilliant diamond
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
always looks the same. Leaving and arriving at each pause is eased, so motion
never starts at full speed in one frame. Scroll anchors are measured with the
layout viewport (`clientHeight`), not `innerHeight`, so a phone's address bar
sliding in or out mid-swipe does not move the journey. Only the intro and the small cursor tilt are time-based.

## Layer nodes (content goes in `content.js`)

`content.js` holds 40 nodes: the 39 from Joseph's Nodes sheet, in sheet order,
plus the CSCP node on Layer 5 (added later, right after the Medline rotations):
`id`, `layer`, `name`, `position`, `text`, three `skills`, optional `link`.
`ACTIVE_LAYERS` lists the live layers (all eight). Page headings use the
sheet's layer names; the page keeps its own layer colours.

- Each live layer lists its nodes as buttons in the card (chips below the
  diamond on phones) and shows them as dots on that layer's diamond while
  the scroll is paused there.
- Choosing a node from either place turns the stone to face it, pulses the
  dot once and opens the story, followed by one bullet:
  "Skills demonstrated: a · b · c". **← Back to layer NN** returns to the list
  and eases the stone back to the angle for the current scroll position.
- Mouse drag inspects the stone without changing the chapter. As soon as
  normal scrolling resumes (40 px), the story closes and the scroll takes
  control again.
- On phones each card is a bottom sheet. It starts closed as a strip with the
  title and one preview line, so swipes move the page; the round ▲ button (or
  tapping the strip) opens it to 70% of the screen with the paragraph, node
  chips and stories. The visitor's open/closed choice carries to the next
  layers. Tapping a dot opens it; closing it closes any open story. Desktop
  and no-JavaScript visitors always see the full card.
- Reduced motion opens the story without turning or pulsing. Without WebGL
  the list and stories still work; without JavaScript, index.html carries a
  plain copy of each live layer's stories. After editing `content.js`, run
  `uv run --no-project --with quickjs python diamond/tools/build_fallback.py`
  (a test fails if the copy is stale).

Positions are proposals, written as in the sheet ("Crown, 12 o’clock",
"Table, center", "Culet, point"), looking down on the top of the stone
(12 = far side, 6 = facing you). Each snaps to a real corner of the cut: 8
table corners, 16 crown corners, 48 girdle points (every hour is exact) and
16 pavilion corners; ties go clockwise. `/?positions&at=N` labels every
corner on layer N with the names that land there ("≈" = snapped) and names
the live nodes. It is review-only and never shown otherwise.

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
- One Sound on/off control in the header covers both sounds: the landing
  clink and the "Glass Orbit" ambience (`assets/glass-orbit-ambience.wav`,
  Joseph's final 30 s stereo WAV, used unchanged, exactly 30.000 s). The
  ambience is one gapless Web Audio loop of the whole file, fetched only
  after the visitor chooses sound. It fades in over 1 s when the camera is
  inside the stone (the journey's `interior` state, after the intro), out
  over 1.5 s when it pulls back out, drops to a lower level while a story is
  open, and goes silent in a hidden tab. While silent the loop keeps running
  at zero volume (iPhone only resumes audio inside a tap), so it is never
  restarted; after an iOS interruption the next tap resumes it. On iPhone,
  "Yes, with sound" also asks Safari for playback audio, so the ambience is
  heard with the silent switch on, like the clink. Turning sound on inside
  the stone fades the ambience in without
  replaying the clink. If the browser blocks the clink, the control switches
  to "off". Without Web Audio, or if the file fails to load, the page simply
  stays quiet. Reduced motion and the static site never play sound.

## Releasing (cache version)

GitHub Pages lets phones keep files for 10 minutes, which can mix old and new
files right after a push. Every local stylesheet/module link carries the same
`?v=` version (index.html, `main.js` imports, `scene.js` imports). Change it
everywhere in one go before each push; a test checks they all match.

## Review links

`?at=N` opens at stop N with no question or intro (0 hero, 1–8 layers,
9 "now"), e.g. `/?at=4`. `?positions` shows the position map. `&sheet` opens
the phone panel.

## Tests

```
PYTHONDONTWRITEBYTECODE=1 uv run --no-project --with quickjs python -m unittest discover -s diamond/tests -p 'test_*.py' -v
```

`test_ambience.py` drives `ambience.js` with a fake Web Audio API (one source
started once, fades, lowering, rapid toggles, iPhone playback request,
wake after interruption, failed loads) and checks the cache versions match.
`test_scroll.py` covers the journey mapping and holds; `test_nodes.py` covers
anchors, validates `content.js` against the sheet's rules and checks the
index.html copy is current; `test_loading.py` runs the real `main.js`
controller against a fake DOM (question screen, intro, sound, holds, node
stories, release on scroll, phone sheet, sound opt-in and silent entry,
ambience inside the stone only, reduced motion, failure, context loss). QuickJS is
test-only.

## Deferred

- Approving each node's snapped position in the `?positions` review.

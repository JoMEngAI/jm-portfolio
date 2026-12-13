import { progressAt, holdAt, journeyState } from "./scroll-state.mjs?v=20261213b";
import { positionPoint, reviewAnchors } from "./nodes.mjs?v=20261213b";
import { ACTIVE_LAYERS, nodesForLayer } from "./content.js?v=20261213b";
import { createAmbience } from "./ambience.js?v=20261213b";

const root = document.documentElement;
root.classList.add("ctrl-ready"); // tells the inline safety timer the page script is running

const stage = document.querySelector("#stage");
const mount = document.querySelector("#scene-mount");
const overlay = document.querySelector("#node-layer");
const status = document.querySelector("#scene-status");
const soundToggle = document.querySelector("#sound-toggle");
const startButton = document.querySelector("#start-3d");
const enterButton = document.querySelector("#enter");
const silentButton = document.querySelector("#enter-silent");
const panels = [...document.querySelectorAll("[data-stop]")];
const cards = panels.map(panel => panel.querySelector(".card"));
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const wide = window.matchMedia("(min-width: 900px)");

const clink = new Audio(new URL("./assets/diamond-landing.mp3", import.meta.url).href);
clink.preload = "auto";
// Ambience inside the stone; fetched only after the visitor turns sound on.
const ambience = createAmbience(new URL("./assets/glass-orbit-ambience.wav", import.meta.url).href);

let anchors = [];
let progress = 0;
let scene = null;
let loading = null;
let soundOn = false; // nothing plays until the visitor chooses sound
let insideStone = false;
let pending = false;
let selected = null; // { layer, index }, layer is 0-based
// While a node is open or the stone was dragged, the scroll position it
// happened at. Scrolling away from it hands the diamond back to the scroll.
let heldAt = null;
let autoScrollUntil = 0;
const RELEASE_PX = 40;
// Phones: each layer's card is a bottom sheet, closed to a title strip by
// default. The visitor's open/closed choice carries over to later layers.
let sheetOpen = false;
const sheetToggles = [];

/* ---------- Scroll -> journey progress ---------- */

const now = () => (window.performance ? performance.now() : Date.now());

function measure() {
  // The layout viewport, not innerHeight: phone browsers change innerHeight
  // (and fire "resize") as the address bar slides in and out during a swipe,
  // while the page layout stays put. Measuring with it moved every anchor
  // ~40 px mid-swipe and made the camera jump.
  const vh = document.documentElement.clientHeight || window.innerHeight;
  const max = Math.max(0, document.documentElement.scrollHeight - vh);
  const raw = panels.map((panel, i) => {
    if (i === 0) return 0;
    const rect = panel.getBoundingClientRect();
    return Math.min(max, rect.top + window.scrollY + rect.height / 2 - vh / 2);
  });
  // Anchors must strictly increase even when the last panels hit the page end.
  for (let i = 1; i < raw.length; i += 1) raw[i] = Math.max(raw[i], raw[i - 1] + 1);
  anchors = raw;
  // Desktop: diamond on the left, layer content on the right.
  scene?.setLayout(wide.matches ? { offset: 9, raise: 0 } : { offset: 0, raise: 0.3 });
  schedule();
}

function update() {
  pending = false;
  if (anchors.length < 2) return;
  // Each layer holds still for a stretch of scrolling before the camera moves on.
  const f = holdAt(progressAt(window.scrollY, anchors));
  progress = f;
  stage.dataset.progress = f.toFixed(6);
  scene?.setProgress(f);
  // Lets the header keep contrast over the bright, busy interior facets.
  root.style.setProperty("--interior", scene ? journeyState(f).interior.toFixed(4) : "0");
  cards.forEach((card, i) => {
    if (card) card.style.setProperty("--near", Math.max(0, 1 - Math.abs(f - i) * 1.4).toFixed(4));
  });
  updateInside(f);
  if (heldAt !== null) {
    const y = window.scrollY;
    if (autoScrollUntil && (Math.abs(y - heldAt) < 2 || now() > autoScrollUntil)) autoScrollUntil = 0;
    if (!autoScrollUntil && Math.abs(y - heldAt) > RELEASE_PX) select(null);
  }
}

/** Ambience plays only while the camera is inside the stone, after the intro. */
function updateInside(f = progress) {
  const interior = scene ? journeyState(f).interior : 0;
  const introOver = !root.classList.contains("awaiting-enter") && !root.classList.contains("intro-pending");
  // A little hysteresis so a stop right at the surface does not flicker.
  insideStone = introOver && interior > (insideStone ? 0.4 : 0.6);
  ambience.setInside(insideStone);
}

function schedule() {
  if (!pending) {
    pending = true;
    requestAnimationFrame(update);
  }
}

/* ---------- Nodes: the card lists them; the diamond shows them ---------- */

const nodeUI = []; // nodeUI[layer] = { card, buttons, detail, ... }

function skillsLine(skills) {
  return `Skills demonstrated: ${skills.join(" · ")}`;
}

/**
 * index.html carries a plain, readable copy of each active layer's stories
 * (for no JavaScript). Here it is replaced by buttons plus one detail view.
 */
function buildNodes() {
  const layers = [];
  document.querySelectorAll(".nodes[data-layer]").forEach(box => {
    const j = Number(box.dataset.layer) - 1;
    if (!ACTIVE_LAYERS.includes(j + 1)) return;
    const nodes = nodesForLayer(j + 1).flatMap(node => {
      try {
        return [{ ...node, point: positionPoint(node.position) }];
      } catch (error) {
        console.warn(`Layer ${j + 1}, "${node.name}": ${error.message}`);
        return [];
      }
    });
    layers[j] = nodes;
    if (!nodes.length) return;

    const title = document.createElement("p");
    title.className = "nodes-title";
    title.textContent = "Explore this layer";
    const list = document.createElement("ul");
    list.className = "node-list";
    const buttons = nodes.map((node, i) => {
      const li = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "node-link";
      button.textContent = node.name;
      button.title = node.name; // chips may truncate on phones
      button.addEventListener("click", () => select(j, i, { scroll: true }));
      li.append(button);
      list.append(li);
      return button;
    });

    const detail = document.createElement("div");
    detail.className = "node-detail";
    detail.hidden = true;
    const back = document.createElement("button");
    back.type = "button";
    back.className = "node-back";
    back.textContent = `← Back to layer ${String(j + 1).padStart(2, "0")}`;
    const heading = document.createElement("h3");
    const text = document.createElement("p");
    text.className = "node-text";
    const skills = document.createElement("ul");
    skills.className = "node-skills";
    const skillsItem = document.createElement("li");
    skills.append(skillsItem);
    const more = document.createElement("a");
    more.className = "node-more";
    more.target = "_blank";
    more.rel = "noopener noreferrer";
    more.textContent = "Learn more";
    detail.append(back, heading, text, skills, more);

    back.addEventListener("click", () => {
      const was = selected;
      select(null);
      if (was) buttons[was.index]?.focus();
    });

    box.replaceChildren(title, list, detail);
    nodeUI[j] = { card: box.closest(".card"), buttons, detail, heading, text, skillsItem, more, nodes };
  });
  return layers;
}

function select(layer, index, { scroll = false } = {}) {
  nodeUI.forEach(ui => {
    if (!ui) return;
    ui.card.classList.remove("is-detail");
    ui.detail.hidden = true;
    ui.buttons.forEach(b => b.removeAttribute("aria-current"));
  });
  autoScrollUntil = 0;
  if (layer === null || !nodeUI[layer]) {
    selected = null;
    heldAt = null;
    ambience.setLowered(false);
    scene?.select(null); // the stone eases back to the angle for this scroll position
    return;
  }
  const ui = nodeUI[layer];
  const node = ui.nodes[index];
  selected = { layer, index };
  ambience.setLowered(true); // a story is open: the ambience steps back
  ui.heading.textContent = node.name;
  ui.text.textContent = node.text || "Details coming soon.";
  ui.text.classList.toggle("is-placeholder", !node.text);
  ui.skillsItem.parentElement.hidden = !node.skills?.length;
  ui.skillsItem.textContent = node.skills?.length ? skillsLine(node.skills) : "";
  ui.more.hidden = !node.link;
  if (node.link) ui.more.href = node.link;
  ui.buttons[index].setAttribute("aria-current", "true");
  ui.card.classList.add("is-detail");
  ui.detail.hidden = false;
  if (!sheetOpen) setSheet(true); // a tapped dot shows its story on phones
  // Reduced motion: open the story without spinning the stone.
  scene?.select(layer, index, { turn: !motion.matches });
  heldAt = window.scrollY;
  if (scroll && scene && anchors.length > layer + 1 && Math.abs(progress - (layer + 1)) > 0.2) {
    heldAt = anchors[layer + 1];
    autoScrollUntil = now() + 1500; // our own scroll to the layer must not close the story
    window.scrollTo({ top: heldAt, behavior: motion.matches ? "auto" : "smooth" });
  }
  ui.detail.querySelector(".node-back").focus({ preventScroll: true });
}

/* ---------- Phone bottom sheet ---------- */

function setSheet(open) {
  sheetOpen = open;
  root.classList.toggle("sheet-open", open);
  sheetToggles.forEach(button => {
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Show less" : "Show more about this layer");
  });
}

function buildSheets() {
  root.classList.add("has-sheet"); // without JavaScript the cards stay fully open
  cards.forEach(card => {
    if (!card) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sheet-toggle";
    button.addEventListener("click", event => {
      event?.stopPropagation?.();
      if (sheetOpen && selected) select(null);
      setSheet(!sheetOpen);
    });
    card.append(button);
    sheetToggles.push(button);
    // The whole closed strip opens it too (phones only; desktop never collapses).
    card.addEventListener("click", () => { if (!sheetOpen && !wide.matches) setSheet(true); });
  });
  setSheet(false);
}

buildSheets();
const nodeLayers = buildNodes();

/* ---------- Sound ---------- */

/** One control for both sounds: the landing clink and the ambience. */
function setSound(on) {
  soundOn = on;
  ambience.setEnabled(on);
  soundToggle.setAttribute("aria-pressed", String(on));
  soundToggle.querySelector(".sound-label").textContent = on ? "Sound on" : "Sound off";
  soundToggle.setAttribute("aria-label", on ? "Mute sound" : "Turn sound on");
}

function playClink() {
  if (!soundOn) return;
  clink.currentTime = 0;
  // Browsers may block sound until the visitor interacts with this page.
  clink.play().catch(() => setSound(false));
}

/** Called inside a click so later sound is allowed (incl. iOS). */
function unlockSound() {
  ambience.unlock();
  clink.muted = true;
  clink.play().then(() => {
    clink.pause();
    clink.currentTime = 0;
    clink.muted = false;
  }, () => { clink.muted = false; });
}

setSound(false);
soundToggle.addEventListener("click", () => {
  // Turning sound on inside the stone fades the ambience in; no clink replay.
  if (!soundOn) unlockSound();
  setSound(!soundOn);
});

/* ---------- 3D lifecycle ---------- */

function showStatic(message) {
  scene?.dispose();
  scene = null;
  stage.dataset.mode = "static";
  root.classList.remove("awaiting-enter", "intro-pending", "is-3d");
  document.body.classList.remove("is-3d");
  soundToggle.hidden = true;
  updateInside();
  startButton.hidden = !motion.matches;
  status.textContent = message;
}

function start() {
  if (scene) return Promise.resolve();
  if (loading) return loading;
  startButton.hidden = true;
  loading = (async () => {
    try {
      const { createScene } = await import("./scene.js?v=20261213b");
      scene = createScene(mount, () =>
        showStatic("The 3D view became unavailable. The layers are still listed below."),
      {
        overlay,
        onNodeClick: (j, i) => select(j, i),
        // Dragging only inspects; it holds until normal scrolling resumes.
        onInspect: () => { if (heldAt === null) heldAt = window.scrollY; },
      });
    } catch (error) {
      console.warn("3D diamond unavailable:", error.message);
      showStatic("3D could not load on this device. The layers are still listed below.");
      return;
    } finally {
      loading = null;
    }
    scene.setNodes(nodeLayers);
    root.classList.add("is-live");
    measure();
    update();
    stage.dataset.mode = "interactive";
    document.body.classList.add("is-3d");
    soundToggle.hidden = false;
    status.textContent = "3D diamond ready. Scroll to travel to the core and back out through each layer.";
  })();
  return loading;
}

async function enter(withSound) {
  silentButton?.removeEventListener("click", enterSilently);
  enterButton.removeEventListener("click", enterWithSound);
  if (withSound) unlockSound();
  setSound(withSound); // "Enter silently" runs the same experience with no audio
  root.classList.remove("awaiting-enter"); // the question fades; the screen stays white
  await start();
  if (!scene) return; // static page already shown
  if (window.scrollY > 8) {
    root.classList.remove("intro-pending");
    updateInside();
    return;
  }
  await scene.playIntro(playClink); // fall, land, sound, then a pause on the stone alone
  root.classList.remove("intro-pending"); // studio, header and title fade in
  updateInside();
}

const enterWithSound = () => enter(true);
const enterSilently = () => enter(false);
enterButton.addEventListener("click", enterWithSound);
silentButton?.addEventListener("click", enterSilently);
startButton.addEventListener("click", () => start());

motion.addEventListener("change", () => {
  if (motion.matches) showStatic("Reduced motion is on. The 3D view is paused; the layers are listed below.");
  else startButton.hidden = !!scene;
});

window.addEventListener("scroll", schedule, { passive: true });
document.addEventListener("visibilitychange", () => {
  ambience.setHidden(document.hidden);
  if (!document.hidden) ambience.wake();
});
// iOS can interrupt audio (a call, another app); the next tap brings it back.
document.addEventListener("touchend", () => ambience.wake(), { passive: true });
document.addEventListener("click", () => ambience.wake());
window.addEventListener("resize", measure, { passive: true });
window.addEventListener("pageshow", measure);
wide.addEventListener("change", measure);
new ResizeObserver(measure).observe(document.querySelector("main"));
document.fonts?.ready.then(measure);
measure();

// Review aids: ?at=N opens at stop N (0 hero … 9 "now") with no intro;
// ?positions labels every corner a position name can land on (review only).
const params = new URLSearchParams(window.location.search);
const reviewStop = params.get("at") ?? (params.get("positions") !== null ? "1" : null);

if (motion.matches) {
  showStatic("Reduced motion is on. Choose “View the 3D diamond” to load it without the falling intro.");
} else if (reviewStop !== null) {
  root.classList.add("review");
  if (params.get("positions") !== null) root.classList.add("show-positions");
  if (params.get("sheet") !== null) setSheet(true); // phone panel open
  root.classList.remove("awaiting-enter", "intro-pending");
  start().then(() => {
    if (params.get("positions") !== null) scene?.showPositions(reviewAnchors().map(a => [a.label, a.point]));
    measure();
    const n = Math.max(0, Math.min(anchors.length - 1, Number(reviewStop) || 0));
    window.scrollTo(0, anchors[n]);
  });
} else if (root.classList.contains("awaiting-enter")) {
  start(); // load behind the question so the drop starts right after "Yes"
} else {
  start().then(() => {
    root.classList.remove("intro-pending");
    updateInside();
  });
}

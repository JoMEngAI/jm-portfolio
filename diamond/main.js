import { progressAt, journeyState } from "./scroll-state.mjs";

const root = document.documentElement;
const stage = document.querySelector("#stage");
const mount = document.querySelector("#scene-mount");
const status = document.querySelector("#scene-status");
const soundToggle = document.querySelector("#sound-toggle");
const startButton = document.querySelector("#start-3d");
const panels = [...document.querySelectorAll("[data-stop]")];
const cards = panels.map(panel => panel.querySelector(".card"));
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const wide = window.matchMedia("(min-width: 900px)");

const clink = new Audio("./assets/diamond-landing.mp3");
clink.preload = "auto";

let anchors = [];
let scene = null;
let loading = false;
let soundOn = true;
let pending = false;

/* ---------- Scroll -> journey progress ---------- */

function measure() {
  const vh = window.innerHeight;
  const max = Math.max(0, document.documentElement.scrollHeight - vh);
  const raw = panels.map((panel, i) => {
    if (i === 0) return 0;
    const rect = panel.getBoundingClientRect();
    return Math.min(max, rect.top + window.scrollY + rect.height / 2 - vh / 2);
  });
  // Anchors must strictly increase even when the last panels hit the page end.
  for (let i = 1; i < raw.length; i += 1) raw[i] = Math.max(raw[i], raw[i - 1] + 1);
  anchors = raw;
  scene?.setLayout(wide.matches ? { offset: -9, raise: 0 } : { offset: 0, raise: 0.24 });
  schedule();
}

function update() {
  pending = false;
  if (anchors.length < 2) return;
  const f = progressAt(window.scrollY, anchors);
  stage.dataset.progress = f.toFixed(6);
  scene?.setProgress(f);
  // Lets the header keep contrast over the bright, busy interior facets.
  root.style.setProperty("--interior", scene ? journeyState(f).interior.toFixed(4) : "0");
  cards.forEach((card, i) => {
    if (card) card.style.setProperty("--near", Math.max(0, 1 - Math.abs(f - i) * 1.4).toFixed(4));
  });
}

function schedule() {
  if (!pending) {
    pending = true;
    requestAnimationFrame(update);
  }
}

/* ---------- Sound ---------- */

function setSound(on) {
  soundOn = on;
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

soundToggle.addEventListener("click", () => {
  setSound(!soundOn);
  if (soundOn) playClink();
});

/* ---------- 3D lifecycle ---------- */

function showStatic(message) {
  scene?.dispose();
  scene = null;
  stage.dataset.mode = "static";
  root.classList.remove("intro-pending", "is-3d");
  document.body.classList.remove("is-3d");
  soundToggle.hidden = true;
  startButton.hidden = !motion.matches;
  status.textContent = message;
}

async function start({ withIntro }) {
  if (scene || loading) return;
  loading = true;
  startButton.hidden = true;
  try {
    const { createScene } = await import("./scene.js");
    scene = createScene(mount, () =>
      showStatic("The 3D view became unavailable. The layers are still listed below."));
  } catch (error) {
    loading = false;
    console.warn("3D diamond unavailable:", error.message);
    showStatic("3D could not load on this device. The layers are still listed below.");
    return;
  }
  loading = false;
  root.classList.add("is-live");
  measure();
  update();
  stage.dataset.mode = "interactive";
  document.body.classList.add("is-3d");
  soundToggle.hidden = false;
  status.textContent = "3D diamond ready. Scroll to travel to the core and back out through each layer.";

  if (withIntro && window.scrollY < 8) {
    root.classList.add("intro-pending");
    await scene.playIntro(() => {
      playClink();
      root.classList.remove("intro-pending"); // studio, header and title fade in
    });
  } else {
    root.classList.remove("intro-pending");
  }
}

startButton.addEventListener("click", () => start({ withIntro: false }));

motion.addEventListener("change", () => {
  if (motion.matches) showStatic("Reduced motion is on. The 3D view is paused; the layers are listed below.");
  else startButton.hidden = !!scene;
});

window.addEventListener("scroll", schedule, { passive: true });
window.addEventListener("resize", measure, { passive: true });
window.addEventListener("pageshow", measure);
wide.addEventListener("change", measure);
new ResizeObserver(measure).observe(document.querySelector("main"));
document.fonts?.ready.then(measure);
measure();

// Review aid: ?at=N opens directly at stop N (0 hero … 9 outro), skipping the intro.
const reviewStop = new URLSearchParams(window.location.search).get("at");

if (motion.matches) {
  showStatic("Reduced motion is on. Choose “View the 3D diamond” to load it without the falling intro.");
} else if (reviewStop !== null) {
  root.classList.add("review");
  start({ withIntro: false }).then(() => {
    measure();
    const n = Math.max(0, Math.min(anchors.length - 1, Number(reviewStop) || 0));
    window.scrollTo(0, anchors[n]);
  });
} else {
  start({ withIntro: true });
}

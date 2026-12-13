import { sampleScroll } from "./scroll-state.mjs";

const button = document.querySelector("#explore");
const container = document.querySelector("#scene-container");
const status = document.querySelector("#scene-status");
const angleValue = document.querySelector("#angle-value");
const layerLabel = document.querySelector("#layer-label");
const chapters = [...document.querySelectorAll("[data-chapter]")];
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const layerNames = [
  "Architectural Drafting & Civic Leadership",
  "Global Political Economy & Quantitative Analysis",
  "Aerospace & Defense",
  "Making, Prototyping & Entrepreneurship",
];

let anchors = [];
let scene = null;
let pendingFrame = false;
let loadVersion = 0;
let loading = false;

function measure() {
  // Document coordinates are stable as scrolling moves the viewport.
  const firstTop = chapters[0].getBoundingClientRect().top + window.scrollY;
  const focusLine = Math.min(window.innerHeight * 0.45, firstTop);
  anchors = chapters.slice(0, 4).map(chapter =>
    chapter.getBoundingClientRect().top + window.scrollY - focusLine);
  schedule();
}

function update() {
  pendingFrame = false;
  if (anchors.length !== 4) return;
  const state = sampleScroll(window.scrollY, anchors);
  container.dataset.angle = state.angle.toFixed(9);
  container.dataset.reveal = state.reveal.map(value => value.toFixed(9)).join(",");
  container.dataset.layer = String(state.layer);
  if (angleValue) angleValue.textContent = `${state.angle.toFixed(1).replace(/\.0$/, "")}°`;
  if (layerLabel) layerLabel.textContent = layerNames[state.layer - 1];
  scene?.render(state);
}

function schedule() {
  if (!pendingFrame) {
    pendingFrame = true;
    requestAnimationFrame(update);
  }
}

function fallback(message, mode = "unavailable") {
  scene?.dispose();
  scene = null;
  container.dataset.mode = mode;
  status.textContent = message;
}

function applyMotionPreference() {
  if (motion.matches) {
    // Invalidate an in-flight import before it can create a WebGL context.
    loadVersion += 1;
    loading = false;
    fallback("Reduced motion is enabled. The static diamond and full timeline remain available.", "reduced");
    button.hidden = true;
  } else {
    button.hidden = false;
    button.disabled = false;
    button.textContent = "Explore in 3D";
    if (!scene && !loading) {
      container.dataset.mode = "static";
      status.textContent = "3D is optional. Explore the timeline below, or activate the interactive diamond.";
    }
  }
}

button.addEventListener("click", async () => {
  if (loading || scene || motion.matches) return;
  loading = true;
  const version = ++loadVersion;
  button.disabled = true;
  button.textContent = "Loading 3D…";
  container.dataset.mode = "loading";
  status.textContent = "Loading the optional 3D view. You can keep reading the timeline.";
  try {
    // This is the only path to scene.js and the self-hosted Three.js dependency.
    const { createScene } = await import("./scene.js");
    if (version !== loadVersion || motion.matches) return;
    scene = createScene(document.querySelector("#scene-mount"), () => {
      fallback("The 3D view became unavailable. The static diamond and timeline are still available.");
      button.disabled = false;
      button.textContent = "Retry 3D";
    });
    update(); // Successfully render before hiding the still.
    container.dataset.mode = "interactive";
    button.textContent = "3D enabled";
    status.textContent = "3D enabled. Scroll normally to turn the diamond; stop scrolling to hold its angle.";
  } catch (error) {
    if (version !== loadVersion || motion.matches) return;
    fallback("3D could not load on this device. The static diamond, résumé, and timeline remain available.");
    button.disabled = false;
    button.textContent = "Retry 3D";
    console.warn("Optional diamond view unavailable:", error.message);
  } finally {
    if (version === loadVersion) loading = false;
  }
});

window.addEventListener("scroll", schedule, { passive: true });
window.addEventListener("resize", measure, { passive: true });
window.addEventListener("pageshow", measure);
motion.addEventListener("change", applyMotionPreference);
new ResizeObserver(measure).observe(document.querySelector("main"));
document.fonts?.ready.then(measure);
applyMotionPreference();
measure();

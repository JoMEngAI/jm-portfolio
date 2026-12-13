/**
 * "Glass Orbit" ambience heard inside the stone.
 *
 * One looping Web Audio source, started once and never restarted. Its gain
 * follows four inputs: sound on/off, camera inside the stone, a story open
 * (lowered), and the tab hidden. While silent the loop keeps running at zero
 * volume, so it never has to be restarted or resumed outside a tap.
 *
 * Web Audio is used (not an <audio loop>) because it loops without a gap at
 * the seam and lets the volume fade on iPhone, where <audio> volume is fixed.
 * The file is uncompressed WAV: exactly 30 s, so there is no MP3 padding to
 * trim and every browser loops it on the same sample.
 *
 * iPhone: Web Audio follows the ring/silent switch unless the page asks for
 * "playback" audio (Safari 17+), which is what the visitor chose with
 * "Yes, with sound". The landing clink (<audio>) already plays in silent mode.
 */

export const LEVEL = 0.2;    // inside the stone: quiet, under the stories
export const LOWERED = 0.07; // while a story is open
const FADE_IN = 1.0;
const FADE_OUT = 1.5;
const LOWER_TIME = 0.6;

/** Target volume for the given state. */
export function ambienceTarget({ enabled, inside, lowered, hidden }) {
  if (!enabled || !inside || hidden) return 0;
  return lowered ? LOWERED : LEVEL;
}

/** Ask iOS to play this page's audio even with the silent switch on. */
export function preferPlayback(nav = globalThis.navigator) {
  try {
    if (nav?.audioSession && nav.audioSession.type !== "playback") nav.audioSession.type = "playback";
  } catch { /* not supported: nothing to do */ }
}

export function createAmbience(url, {
  AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext,
  fetchImpl = globalThis.fetch?.bind(globalThis),
  nav = globalThis.navigator,
} = {}) {
  const state = { enabled: false, inside: false, lowered: false, hidden: false };
  let ctx = null;
  let gain = null;
  let source = null;
  let loading = null;
  let failed = false;
  let current = 0;

  function fail(error) {
    failed = true;
    console.warn("Ambience unavailable:", error?.message || error);
  }

  function ensureContext() {
    if (ctx || failed) return ctx;
    if (!AudioContextClass || !fetchImpl) {
      failed = true;
      return null;
    }
    try {
      ctx = new AudioContextClass();
      gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
    } catch (error) {
      fail(error);
      ctx = null;
    }
    return ctx;
  }

  function load() {
    if (loading || failed || !ctx) return;
    loading = fetchImpl(url)
      .then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      // Callback form: older Safari has no promise-returning decodeAudioData.
      .then(data => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
      .then(buffer => {
        source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true; // the whole file, sample-exact
        source.connect(gain);
        source.start(0);
        current = 0;
        apply();
      })
      .catch(fail);
  }

  function apply() {
    if (!ctx || failed) return;
    const target = ambienceTarget(state);
    if (!source) {
      if (state.enabled) load(); // fetch only after the visitor chose sound
      return;
    }
    if (target > 0 && ctx.state !== "running") ctx.resume().catch(() => {});
    if (target !== current) {
      const seconds = target === 0 ? FADE_OUT : current === 0 ? FADE_IN : LOWER_TIME;
      const now = ctx.currentTime;
      const value = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(value, now);
      gain.gain.linearRampToValueAtTime(target, now + seconds);
      current = target;
    }
  }

  return {
    /** Call inside a click/tap so the browser allows audio (iPhone included). */
    unlock() {
      preferPlayback(nav);
      if (!ensureContext()) return;
      if (ctx.state !== "running") ctx.resume().catch(() => {});
      apply();
    },
    /** Any later tap: wake audio that iOS interrupted (call, other app, lock). */
    wake() {
      if (ctx && !failed && state.enabled && ctx.state !== "running") ctx.resume().catch(() => {});
    },
    setEnabled(on) { state.enabled = !!on; apply(); },
    setInside(on) { state.inside = !!on; apply(); },
    setLowered(on) { state.lowered = !!on; apply(); },
    setHidden(on) { state.hidden = !!on; apply(); },
    get level() { return current; },
    get failed() { return failed; },
  };
}

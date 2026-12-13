/**
 * "Glass Orbit" ambience heard inside the stone.
 *
 * One looping Web Audio source, started once and never restarted. Its gain
 * follows four inputs: sound on/off, camera inside the stone, a story open
 * (lowered), and the tab hidden. While silent, the audio context is suspended,
 * which pauses the loop where it is instead of restarting it.
 *
 * Web Audio is used (not an <audio loop>) because it loops an MP3 without a
 * gap at the seam and lets the volume fade on iPhone, where <audio> volume is
 * fixed.
 */

export const LEVEL = 0.2;    // inside the stone: quiet, under the stories
export const LOWERED = 0.07; // while a story is open
const FADE_IN = 1.0;
const FADE_OUT = 1.5;
const LOWER_TIME = 0.6;
const LOOP_SECONDS = 30;

// The first left-channel samples of the track. Some browsers keep the MP3
// encoder delay at the start of the decoded audio; finding these samples
// tells us where the music really starts, so the loop is exactly 30 s.
const FINGERPRINT = [
  0.2182, 0.2712, 0.211, 0.2723, 0.2468, 0.2334, 0.2622, 0.2304, 0.2408, 0.2429, 0.2291,
  0.2446, 0.2522, 0.2503, 0.2468, 0.2302, 0.2199, 0.2316, 0.23, 0.2353, 0.2386, 0.2273,
  0.2331, 0.2235, 0.2159, 0.2151, 0.2046, 0.2108, 0.2165, 0.2185, 0.2198, 0.2126,
];

/** Target volume for the given state. */
export function ambienceTarget({ enabled, inside, lowered, hidden }) {
  if (!enabled || !inside || hidden) return 0;
  return lowered ? LOWERED : LEVEL;
}

/** Seconds of encoder delay before the music starts in a decoded channel (0 if not found). */
export function findLoopStart(channel, sampleRate, maxOffset = 4096) {
  const n = FINGERPRINT.length;
  let best = 0;
  let bestError = Infinity;
  const last = Math.min(maxOffset, channel.length - n);
  for (let offset = 0; offset <= last; offset += 1) {
    let error = 0;
    for (let i = 0; i < n && error < bestError * n; i += 1) {
      const d = channel[offset + i] - FINGERPRINT[i];
      error += d * d;
    }
    error /= n;
    if (error < bestError) {
      bestError = error;
      best = offset;
    }
  }
  return bestError < 2e-5 ? best / sampleRate : 0;
}

export function createAmbience(url, {
  AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext,
  fetchImpl = globalThis.fetch?.bind(globalThis),
  timers = globalThis,
} = {}) {
  const state = { enabled: false, inside: false, lowered: false, hidden: false };
  let ctx = null;
  let gain = null;
  let source = null;
  let loading = null;
  let failed = false;
  let current = 0;
  let suspendTimer = null;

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
        const start = findLoopStart(buffer.getChannelData(0), buffer.sampleRate);
        source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = start;
        source.loopEnd = Math.min(buffer.duration, start + LOOP_SECONDS);
        source.connect(gain);
        source.start(0, start);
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
    timers.clearTimeout(suspendTimer);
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
    if (target === 0) {
      // Pause the loop (not restart it) once any fade-out has finished.
      suspendTimer = timers.setTimeout(() => {
        if (current === 0 && ctx.state === "running") ctx.suspend().catch(() => {});
      }, (FADE_OUT + 0.25) * 1000);
    }
  }

  return {
    /** Call inside a click/tap so the browser allows audio (iPhone included). */
    unlock() {
      if (!ensureContext()) return;
      if (ctx.state !== "running") ctx.resume().catch(() => {});
      apply();
    },
    setEnabled(on) { state.enabled = !!on; apply(); },
    setInside(on) { state.inside = !!on; apply(); },
    setLowered(on) { state.lowered = !!on; apply(); },
    setHidden(on) { state.hidden = !!on; apply(); },
    get level() { return current; },
    get failed() { return failed; },
  };
}

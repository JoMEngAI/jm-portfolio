"""The ambience controller against a fake Web Audio API (no real sound)."""
from pathlib import Path
import json
import subprocess
import unittest

import quickjs

ROOT = Path(__file__).resolve().parents[1]
ASSET = ROOT / "assets" / "glass-orbit-ambience.mp3"

FAKE_AUDIO = """
const log = [];
let contexts = 0, sources = 0, fetches = 0, failFetch = false;
let pendingTimers = [];
const timers = {
  setTimeout(fn, ms) { const t = { fn, ms }; pendingTimers.push(t); return t; },
  clearTimeout(t) { pendingTimers = pendingTimers.filter(x => x !== t); },
};
function runTimers() { const due = pendingTimers; pendingTimers = []; due.forEach(t => t.fn()); }
class FakeParam {
  constructor() { this.value = 0; this.ramps = []; }
  cancelScheduledValues() {}
  setValueAtTime(v) { this.value = v; }
  linearRampToValueAtTime(v, t) { this.ramps.push([v, +(t - ctxRef.currentTime).toFixed(3)]); this.value = v; }
}
let ctxRef = null;
class FakeContext {
  constructor() { contexts++; this.state = "suspended"; this.currentTime = 10; this.destination = {}; ctxRef = this; }
  createGain() { this.gainNode = { gain: new FakeParam(), connect() {} }; return this.gainNode; }
  resume() { this.state = "running"; log.push("resume"); return Promise.resolve(); }
  suspend() { this.state = "suspended"; log.push("suspend"); return Promise.resolve(); }
  decodeAudioData(data, ok) {
    // 30 s of music after 1105 samples of encoder delay, plus padding.
    const channel = new Float32Array(1105 + 64);
    FINGERPRINT.forEach((v, i) => { channel[1105 + i] = v; });
    ok({ duration: 30.04, sampleRate: 44100, getChannelData: () => channel });
  }
  createBufferSource() {
    sources++;
    const s = { connect() {}, start(when, offset) { log.push(["start", offset]); s.started = (s.started || 0) + 1; } };
    this.source = s;
    return s;
  }
}
function fetchImpl(url) {
  fetches++;
  if (failFetch) return Promise.resolve({ ok: false, status: 404 });
  return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
}
const console = { warn(...a) { log.push(["warn", a.join(" ")]); } };
"""


class Ambience(unittest.TestCase):
    def setUp(self):
        self.js = quickjs.Context()
        src = (ROOT / "ambience.js").read_text().replace("export ", "")
        self.js.eval(src)
        self.js.eval(FAKE_AUDIO)
        self.js.eval('const amb = createAmbience("a.mp3", { AudioContextClass: FakeContext, fetchImpl, timers });')

    def drain(self):
        for _ in range(40):
            if not self.js.execute_pending_job():
                break

    def ev(self, expr):
        return json.loads(self.js.eval(f"JSON.stringify({expr})"))

    def test_asset_is_the_uploaded_30_second_stereo_mix(self):
        try:
            out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=channels,sample_rate",
                                  "-of", "json", str(ASSET)], capture_output=True, text=True, check=True).stdout
        except (FileNotFoundError, subprocess.CalledProcessError):
            self.skipTest("ffprobe not available")
        stream = json.loads(out)["streams"][0]
        self.assertEqual((stream["channels"], stream["sample_rate"]), (2, "44100"))

    def test_target_levels(self):
        t = lambda **k: self.js.eval(f"ambienceTarget({json.dumps(k)})")
        base = dict(enabled=True, inside=True, lowered=False, hidden=False)
        self.assertEqual(t(**base), self.js.eval("LEVEL"))
        self.assertEqual(t(**{**base, "lowered": True}), self.js.eval("LOWERED"))
        for off in ("enabled", "inside"):
            self.assertEqual(t(**{**base, off: False}), 0)
        self.assertEqual(t(**{**base, "hidden": True}), 0)
        self.assertLess(self.js.eval("LOWERED"), self.js.eval("LEVEL"))
        self.assertLessEqual(self.js.eval("LEVEL"), 0.25)  # quiet, under the stories

    def test_nothing_loads_until_sound_is_chosen(self):
        self.js.eval("amb.setInside(true)")
        self.drain()
        self.assertEqual(self.ev("[contexts, fetches]"), [0, 0])
        self.js.eval("amb.unlock(); amb.setEnabled(true)")
        self.drain()
        self.assertEqual(self.ev("[contexts, fetches, sources]"), [1, 1, 1])

    def test_one_loop_started_once_at_the_music_start(self):
        self.js.eval("amb.unlock(); amb.setEnabled(true)")
        self.drain()
        self.assertEqual(self.ev("ctxRef.source.loop"), True)
        start = self.ev("ctxRef.source.loopStart")
        self.assertAlmostEqual(start, 1105 / 44100, places=6)
        self.assertAlmostEqual(self.ev("ctxRef.source.loopEnd") - start, 30.0, places=6)
        # Rapid toggles, layer moves and stories never create or restart a source.
        self.js.eval("""for (let i = 0; i < 25; i++) {
          amb.setEnabled(i % 2 === 0); amb.setInside(i % 3 !== 0); amb.setLowered(i % 4 === 0);
        }""")
        self.drain()
        self.assertEqual(self.ev("[sources, ctxRef.source.started, contexts, fetches]"), [1, 1, 1, 1])

    def test_fades(self):
        self.js.eval("amb.unlock(); amb.setEnabled(true)")
        self.drain()
        self.js.eval("amb.setInside(true)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [self.js.eval("LEVEL"), 1.0])
        self.js.eval("amb.setLowered(true)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [self.js.eval("LOWERED"), 0.6])
        self.js.eval("amb.setLowered(false)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [self.js.eval("LEVEL"), 0.6])
        self.js.eval("amb.setInside(false)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [0, 1.5])
        self.js.eval("runTimers()")
        self.assertEqual(self.ev("ctxRef.state"), "suspended")  # paused, not restarted
        self.js.eval("amb.setInside(true)")
        self.drain()
        self.assertEqual(self.ev("ctxRef.state"), "running")
        self.assertEqual(self.ev("ctxRef.source.started"), 1)

    def test_sound_off_inside_then_on_fades_back_in(self):
        self.js.eval("amb.unlock(); amb.setEnabled(true); ")
        self.drain()
        self.js.eval("amb.setInside(true); amb.setEnabled(false)")
        self.assertEqual(self.ev("amb.level"), 0)
        self.js.eval("amb.unlock(); amb.setEnabled(true)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [self.js.eval("LEVEL"), 1.0])

    def test_failed_load_stays_silent_without_throwing(self):
        self.js.eval("failFetch = true; amb.unlock(); amb.setEnabled(true); amb.setInside(true)")
        self.drain()
        self.assertTrue(self.ev("amb.failed"))
        self.assertEqual(self.ev("sources"), 0)
        self.js.eval("amb.setEnabled(false); amb.setEnabled(true); amb.setLowered(true)")  # still safe

    def test_no_web_audio_is_safe(self):
        self.js.eval('const bare = createAmbience("a.mp3", { AudioContextClass: undefined, fetchImpl, timers });'
                     "bare.unlock(); bare.setEnabled(true); bare.setInside(true);")
        self.assertTrue(self.ev("bare.failed"))
        self.assertEqual(self.ev("fetches"), 0)

    def test_loop_start_is_zero_when_the_decoder_already_trimmed_the_delay(self):
        self.assertEqual(self.ev("findLoopStart(Float32Array.from(FINGERPRINT.concat(new Array(100).fill(0.1))), 44100)"), 0)
        self.assertEqual(self.ev("findLoopStart(new Float32Array(500), 44100)"), 0)  # not found: start at 0


if __name__ == "__main__":
    unittest.main()

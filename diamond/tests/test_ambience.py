"""The ambience controller against a fake Web Audio API (no real sound)."""
from pathlib import Path
import json
import subprocess
import unittest

import quickjs

ROOT = Path(__file__).resolve().parents[1]
ASSET = ROOT / "assets" / "glass-orbit-ambience.wav"

FAKE_AUDIO = """
const log = [];
let contexts = 0, sources = 0, fetches = 0, failFetch = false;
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
  decodeAudioData(data, ok) { ok({ duration: 30, sampleRate: 44100 }); }
  createBufferSource() {
    sources++;
    const s = { connect() {}, start(when, offset) { log.push(["start", offset || 0]); s.started = (s.started || 0) + 1; } };
    this.source = s;
    return s;
  }
}
function fetchImpl(url) {
  fetches++;
  if (failFetch) return Promise.resolve({ ok: false, status: 404 });
  return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) });
}
const nav = { audioSession: { type: "auto" } };
const console = { warn(...a) { log.push(["warn", a.join(" ")]); } };
"""


class Ambience(unittest.TestCase):
    def setUp(self):
        self.js = quickjs.Context()
        src = (ROOT / "ambience.js").read_text().replace("export ", "")
        self.js.eval(src)
        self.js.eval(FAKE_AUDIO)
        self.js.eval('const amb = createAmbience("a.wav", { AudioContextClass: FakeContext, fetchImpl, nav });')

    def drain(self):
        for _ in range(40):
            if not self.js.execute_pending_job():
                break

    def ev(self, expr):
        return json.loads(self.js.eval(f"JSON.stringify({expr})"))

    def on_inside(self):
        self.js.eval("amb.unlock(); amb.setEnabled(true)")
        self.drain()
        self.js.eval("amb.setInside(true)")

    def test_asset_is_the_uploaded_30_second_stereo_wav(self):
        try:
            out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                                  "stream=codec_name,channels,sample_rate,duration_ts",
                                  "-of", "json", str(ASSET)], capture_output=True, text=True, check=True).stdout
        except (FileNotFoundError, subprocess.CalledProcessError):
            self.skipTest("ffprobe not available")
        s = json.loads(out)["streams"][0]
        self.assertEqual((s["codec_name"], s["channels"], s["sample_rate"], s["duration_ts"]),
                         ("pcm_s16le", 2, "44100", 30 * 44100))  # exactly 30.000 s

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
        self.assertEqual(self.ev("[contexts, fetches, nav.audioSession.type]"), [0, 0, "auto"])
        self.js.eval("amb.unlock(); amb.setEnabled(true)")
        self.drain()
        self.assertEqual(self.ev("[contexts, fetches, sources]"), [1, 1, 1])

    def test_unlock_asks_iphone_for_playback_audio(self):
        # Without this, iOS mutes Web Audio when the silent switch is on.
        self.js.eval("amb.unlock()")
        self.assertEqual(self.ev("nav.audioSession.type"), "playback")
        self.js.eval("preferPlayback({})")  # browsers without audioSession: no error
        self.js.eval("preferPlayback(undefined)")

    def test_one_whole_file_loop_started_once(self):
        self.js.eval("amb.unlock(); amb.setEnabled(true)")
        self.drain()
        self.assertEqual(self.ev("[ctxRef.source.loop, ctxRef.source.loopStart, ctxRef.source.loopEnd]"),
                         [True, None, None])  # loops the whole 30 s file
        self.js.eval("""for (let i = 0; i < 25; i++) {
          amb.setEnabled(i % 2 === 0); amb.setInside(i % 3 !== 0); amb.setLowered(i % 4 === 0);
        }""")
        self.drain()
        self.assertEqual(self.ev("[sources, ctxRef.source.started, contexts, fetches]"), [1, 1, 1, 1])

    def test_fades_and_silence_never_suspends(self):
        self.on_inside()
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [self.js.eval("LEVEL"), 1.0])
        self.js.eval("amb.setLowered(true)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [self.js.eval("LOWERED"), 0.6])
        self.js.eval("amb.setLowered(false)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [self.js.eval("LEVEL"), 0.6])
        self.js.eval("amb.setInside(false)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [0, 1.5])
        self.drain()
        # iPhone only resumes audio inside a tap, so silence keeps the context running.
        self.assertEqual(self.ev("[ctxRef.state, log.includes('suspend')]"), ["running", False])
        self.js.eval("amb.setInside(true)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [self.js.eval("LEVEL"), 1.0])
        self.assertEqual(self.ev("ctxRef.source.started"), 1)

    def test_wake_resumes_interrupted_audio_only_when_sound_is_on(self):
        self.on_inside()
        self.drain()
        self.js.eval('ctxRef.state = "interrupted"; amb.wake()')
        self.drain()
        self.assertEqual(self.ev("ctxRef.state"), "running")
        self.js.eval('amb.setEnabled(false); ctxRef.state = "interrupted"; amb.wake()')
        self.drain()
        self.assertEqual(self.ev("ctxRef.state"), "interrupted")
        self.js.eval('createAmbience("a.wav", { AudioContextClass: FakeContext, fetchImpl, nav }).wake()')  # before unlock

    def test_sound_off_inside_then_on_fades_back_in(self):
        self.on_inside()
        self.js.eval("amb.setEnabled(false)")
        self.assertEqual(self.ev("amb.level"), 0)
        self.js.eval("amb.unlock(); amb.setEnabled(true)")
        self.assertEqual(self.ev("ctxRef.gainNode.gain.ramps.pop()"), [self.js.eval("LEVEL"), 1.0])

    def test_failed_load_stays_silent_without_throwing(self):
        self.js.eval("failFetch = true; amb.unlock(); amb.setEnabled(true); amb.setInside(true)")
        self.drain()
        self.assertTrue(self.ev("amb.failed"))
        self.assertEqual(self.ev("sources"), 0)
        self.js.eval("amb.setEnabled(false); amb.setEnabled(true); amb.setLowered(true); amb.wake()")

    def test_no_web_audio_is_safe(self):
        self.js.eval('const bare = createAmbience("a.wav", { AudioContextClass: undefined, fetchImpl, nav });'
                     "bare.unlock(); bare.setEnabled(true); bare.setInside(true); bare.wake();")
        self.assertTrue(self.ev("bare.failed"))
        self.assertEqual(self.ev("fetches"), 0)


class CacheVersion(unittest.TestCase):
    """After a push, phones must not mix cached old files with new ones."""

    def test_every_local_module_and_stylesheet_uses_one_version(self):
        import re
        page = (ROOT.parent / "index.html").read_text()
        versions = set(re.findall(r'diamond/(?:styles\.css|main\.js)\?v=([\w.-]+)"', page))
        self.assertEqual(len(re.findall(r'diamond/(?:styles\.css|main\.js)\?v=', page)), 2)
        for name in ("main.js", "scene.js"):
            src = (ROOT / name).read_text()
            for spec in re.findall(r'(?:from |import\()"(\./[^"]+)"', src):
                with self.subTest(file=name, spec=spec):
                    if spec.startswith("./vendor/"):
                        continue  # vendored Three.js never changes
                    m = re.search(r"\?v=([\w.-]+)$", spec)
                    self.assertIsNotNone(m, "add the ?v= version")
                    versions.add(m.group(1))
        self.assertEqual(len(versions), 1, versions)


if __name__ == "__main__":
    unittest.main()

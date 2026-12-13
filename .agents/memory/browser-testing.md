---
name: Browser testing limits in this repl
description: What works for real-browser checks here (Playwright is broken; raw Chromium + CDP works, including WebGL).
---
- Playwright's driver crashes ("Connection closed while reading from the driver"); `chromium --dump-dom` dumps before async module code finishes.
- What works for scripted checks: launch `/repl/tools/bin/chromium --headless=new --no-sandbox --remote-debugging-port=PORT --remote-allow-origins=* --use-angle=swiftshader --enable-unsafe-swiftshader`, connect with `uv run --with websocket-client`, then use `Emulation.setDeviceMetricsOverride`, `Page.navigate` and `Runtime.evaluate` (awaitPromise) to scroll, click and read `#stage` / canvas `dataset.progress`. WebGL renders.
- Simulating a phone address-bar change: override `window.innerHeight` with defineProperty and dispatch `resize` (layout stays put, as on iOS).
- Frame timings under SwiftShader are meaningless for iPhone performance; audio can't be heard. Report those as needing Joseph's device test.

**Why:** took several attempts to find a working real-browser path.
**How to apply:** keep probe scripts in /tmp, never in the repo.

---
name: Browser testing limits in this repl
description: What works for real-browser checks here (Playwright is broken; the screenshot tool can run probe pages).
---
- Playwright's driver crashes ("Connection closed while reading from the driver"); headless `chromium --dump-dom` dumps before async module code finishes.
- What works: write a temporary probe HTML page at the repo root that runs the check and prints results into the page, screenshot it with the app-preview screenshot tool, then delete it.
- No tool here can click, drag, scroll or listen; report those as needing Joseph's device test.

**Why:** spent several attempts finding a way to verify Web Audio decoding in a real browser.
**How to apply:** use the probe-page approach for any real-browser API check; never leave the probe file in the repo.

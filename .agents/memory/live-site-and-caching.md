---
name: Live site location and phone caching
description: Where the diamond site is actually served, and why every release needs a new ?v= version.
---
The live diamond site is https://jomengai.github.io/websitetemplate/ (the bare jomengai.github.io returns 404). Curl its diamond/main.js to see what Joseph has actually pushed before blaming new code for a phone bug.

GitHub Pages serves files with max-age=600, so after a push a phone can mix old and new modules. All local module/stylesheet URLs share one `?v=` version and a test enforces that they match.

**Why:** a phone bug report on 2026-12-13 came from the live site, which still ran code from before the previous fix had been pushed.
**How to apply:** bump the `?v=` version everywhere in one go for each change set Joseph will push; tell him when a reported bug is in code he hasn't pushed yet.

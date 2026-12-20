---
title: "Read a comment-out counterfactual back from dist by the call form, not the token: the bundle keeps the now-unused named import"
description: "When a Discrimination counterfactual comments out one call (`resetListeners();` in `packages/router/lib/resetRouter.ts`) and rebuilds, `rg -c 'resetListeners' packages/router/dist/resetRouter.js` reads 1, not 0, because the per-module ESM bundle keeps the named import it no longer uses; read the call-site form instead (`rg -n '^\\s*resetListeners\\(\\);'` -> 0 call lines before and after the run, 1 after the restore), so a token count of 1 is not misread as a dist that never took the counterfactual."
tags: [tests, discrimination, counterfactual, dist, read-back, rg, bundle, router, unused-import]
confirmed: 2026-12-20
---

# Why

The Discrimination rule's read-back form (`rg -c '<new symbol>' dist/<file>.js` -> 0) is written
for a fix that adds a symbol. The comment-out shape, the usual counterfactual for a tests-only
unit pinning an existing `lib/` line, has no new symbol: the bundler leaves the named import in
the dist module even when its only call is gone, so a worker following the literal token form
reads 1 and either misreads the dist as not rebuilt or spends a round-trip doubting the rebuild.
The call form (`fn(`) excludes the import line, so it reaches 0 exactly when the counterfactual
is the code under test.

# Evidence

2026-12-20, base `v2` `bfb9c83e`, `node ./scripts/bundle.ts router --quiet` exit 0 on each build.
With `resetListeners();` commented out in `packages/router/lib/resetRouter.ts`:
`rg -c 'resetListeners' packages/router/dist/resetRouter.js` printed 1 (the surviving
`import { resetListeners } from "./router.js";` line), while
`rg -n '^\s*resetListeners\(\);' packages/router/dist/resetRouter.js` matched nothing both before
and after `./node_modules/.bin/vp test packages/router/tests/reset-router.test.ts` (that run
failed with `expected '/gone' to be '/'`, as the counterfactual requires). With the line restored
and rebuilt: the token count returned to 2 and the call form matched the single
`  resetListeners();` line before and after the passing re-run (`Tests 3 passed (3)`).

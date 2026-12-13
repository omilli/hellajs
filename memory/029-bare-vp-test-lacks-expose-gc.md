---
title: Bare vp test lacks --expose-gc; gc-canary tests false-alarm outside vp run coverage
description: "Bare `vp test` fails WeakRef/gc canary tests across core, dom, resource, and store with `ReferenceError: gc is not defined`; pass `NODE_OPTIONS=--expose-gc` mid-flight or verify via `vp run coverage <package>`."
tags: [testing, triage, gc, vitest, weakref]
confirmed: 2026-12-12
---

# Why

GC-canary tests call bare `gc?.()` to verify WeakRef release, which throws `ReferenceError: gc is not defined` unless Node runs with `--expose-gc` (optional chaining guards nullish values, not undeclared globals). `vite.config.ts` does not pass `--expose-gc` because `poolOptions.execArgv` does not propagate to Vitest worker forks; instead, `scripts/coverage.ts` (`runTests`) injects `NODE_OPTIONS=--expose-gc` when spawning `vp test`.

Bare `./node_modules/.bin/vp test` therefore false-alarms on GC-canary tests during mid-flight iteration. Treat `ReferenceError: gc is not defined` as a runner-environment artifact, not a regression: prepend `NODE_OPTIONS=--expose-gc` for mid-flight `vp test` runs or re-verify with `vp run coverage <package>`. Never add runtime gc-availability guards to tests — the coverage gate is the environment contract.

# Evidence

- `scripts/coverage.ts` (`runTests`): injects `--expose-gc` into `NODE_OPTIONS` before spawning `vp test` (noting `poolOptions.execArgv` does not propagate to worker forks).
- `vite.config.ts` (`test` block): configures `pool: "forks"` with no `--expose-gc` option.
- `guides/tests.md` (`### Async Tests`): documents that GC-determinism tests rely on `gc?.()` supplied via `NODE_OPTIONS=--expose-gc` by the coverage gate.
- `AGENTS.md` (`## Testing`): specifies `NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test` for mid-flight iteration to match the coverage gate.
- GC-canary tests invoking bare `gc?.()`:
  - `packages/core/tests/computed.test.ts` ("computed auto-GC releases every dependency for multi-dependency computeds", "computed auto-GC cascades dependency release into inner computeds")
  - `packages/dom/tests/reactive-dynamic-children.test.tsx` ("ForEach switch-away releases item objects held only by the list collections")
  - `packages/dom/tests/queue.test.tsx` ("cleared rows are collectable")
  - `packages/resource/tests/cache-scope-gc.test.ts` ("releases the fetcher once its expired entry is cleaned up")
  - `packages/store/tests/collections.test.ts` ("collects element stores after cleanup and reference drop")
- Verification commands: bare `./node_modules/.bin/vp test <file> --run` fails all 6 GC-canary tests across the 5 files with `ReferenceError: gc is not defined`; `NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test <file> --run` passes all 54 tests across those 5 files.

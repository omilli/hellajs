---
title: Read a multi-file scratch run's order from a verbose log, not its argument order
description: "Under vp test --no-file-parallelism Vitest's sequencer sets the execution order, not the argument order (uncached files largest-first; cached files failed-first then longest-first, and the results cache outlives rm -rf node_modules/.vitest-cache); a cross-file leak repro discriminates only while the leaking file runs before the probe, so read the order off a --reporter=verbose log before treating a pass as proof."
tags: [discovery, tests, vitest, sequencer, no-file-parallelism, verbose, discrimination, scratch, leak, module-state, worker]
confirmed: 2026-12-20
---

# Why

A cross-file leak repro has three parts: a file that leaves module state dirty, a probe
whose `beforeEach` must restore it, and the order leaver then probe. The third is not
controlled by listing the files in that order. Vitest sorts them through its sequencer;
`--no-file-parallelism` only makes the sorted list run one file at a time. In the wrong
order the probe passes against pre-fix code and the pass proves nothing, and the default
reporter prints only failing files, so the vacuous order is invisible in the log.

Two sequencer branches decide it. Files with no cached result run "unknown first", then
larger files first. Files with a cached result run failed first, then longest first, so a
probe that failed in the previous run leads the next one ahead of any leaver. Removing
`node_modules/.vitest-cache` before each run resets neither branch.

A third trap voids the scenario from the middle: a file placed between leaver and probe
that performs the restore itself. For the resource online flag that file is
`packages/resource/tests/reset-resource.test.ts`, whose "clears online callbacks" test
dispatches `window.dispatchEvent(new Event("online"))`.

# Evidence

2026-12-20, vitest 5.0.4, root `vite.config.ts` test block (`pool: "forks"`, `isolate:
false`). Source: `node_modules/vitest/dist/chunks/index.B8VfM7Mf.js` `sort(files)` reads
`if (!aState || !bState) { ... // run unknown first ... // run larger files first; return
sizeB - sizeA; }` then `// run failed first` then `// run longer first; return
bState.duration - aState.duration`.

Scratch files (deleted after) run as `./node_modules/.bin/vp test --no-file-parallelism
[--reporter=verbose] <files>`. Leaver = one test dispatching `offline` then asserting
`resourceCache.isOnline()` is `false`. Probe = `beforeEach(() => { resetTestState(); })`
plus `expect(resourceCache.isOnline()).toBe(true)`. Verbose output lists files in
execution order.

- `reset-resource.test.ts` (2450 B), leaver (1645 B), probe (550 B), cache directory
  removed first: order `reset-resource`, probe, leaver. The probe passed pre-fix (vacuous).
- Leaver padded with `await delay(150)`, one passing run first: order leaver (152 ms),
  `reset-resource`, probe. The probe's online test still passed pre-fix because the middle
  file dispatched `online`.
- The run after a failing probe run ordered probe, `reset-resource`, leaver ("failed
  first") although the cache directory had been removed before it.
- Pair only (leaver, probe), one post-fix pass first to overwrite the probe's cached
  failure: order leaver, probe. Pre-fix exit 1 `AssertionError: expected false to be
  true`; post-fix exit 0.

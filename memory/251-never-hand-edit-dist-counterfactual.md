---
title: "Never hand-edit dist for a counterfactual probe: the bundle cache fingerprints sources, not dist, so the mutation survives every rebuild"
description: "`scripts/bundle/cache.ts` `isCacheValid` fingerprints package.json, tsconfig.json, lib/**, registry/**, the package's git status, and the pipeline digest, never the dist bytes, and `orchestrate.ts` short-circuits on `cacheValid && distExists`: a dist file edited in place (deleting a guard to prove a test depends on it) is served untouched by `node ./scripts/bundle.ts <pkg> --quiet`, by the full `bundle.ts --quiet`, and so by `vp run coverage`; mutate the source per the Discrimination rule, or `rm -rf packages/<pkg>/.build-cache` and rebuild, then verify the pre-probe checksum"
tags: [bundle, cache, dist, counterfactual, build-cache, coverage, verification, probe]
confirmed: 2026-12-14
---
# Why

A counterfactual probe proves a pin depends on a line by deleting that line and watching the
test fail. Doing it on the built `dist/` file instead of the source is faster and leaves the tree
untouched, so it reads as self-restoring: the next bundle step rebuilds, and the gate re-bundles
before its tests. It does not. The per-package build cache decides freshness from source hashes
and git status alone; the output's bytes are never checked, so an edited dist with unchanged
sources is "valid" and every rebuild short-circuits. The mutated artifact then outlives the probe:
a later gate runs against it, and the only visible symptom is a test that should pass failing
(or, when the mutation happens to keep the tests green, a silently wrong artifact measured for
coverage). Restore by deleting the package's `.build-cache` and rebuilding, or by writing the
saved bytes back, and prove the restore with the checksum taken before the probe.

# Evidence

2026-12-14, component worktree at `v2` `8f4fda58`. Probe: `sed -i '90d'
packages/core/dist/internal/scheduler.js` removed `if (draining) return;` from `function flush()`
(122 to 121 lines); `NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test
packages/core/tests/flush.test.ts` then failed exactly the nested-flush ordering pin (`expected
[ 'writer:start', 'reader', ... ] to deeply equal [ 'writer:start', 'writer:end', ... ]`,
`Tests 1 failed | 4 passed (5)`). Restore attempts: `node ./scripts/bundle.ts core --quiet` exit 0
and `node ./scripts/bundle.ts --quiet` exit 0 both left the guard absent (`rg 'if \(draining\)
return;'` no match, 121 lines) and `sha256sum -c` FAILED against the pre-probe checksum.
`rm -rf packages/core/.build-cache && node ./scripts/bundle.ts core --quiet` restored 122 lines
and `sha256sum -c` OK, byte-identical to another clean build of the same source; all 57
`packages/core/dist` `.js` and `.d.ts` files then matched it. Source read the same date:
`scripts/bundle/cache.ts` `getAllSourceFiles` (its doc comment: package.json, tsconfig.json, every
`.ts`/`.tsx`/`.js`/`.jsx` under `lib/`, every registry asset) and `isCacheValid` (compares
`cacheData.hashes` over those files plus `getGitStatus(packageDir)` and
`calculatePipelineFingerprint()`; `dist/` is neither hashed nor git-visible),
`scripts/bundle/orchestrate.ts` `buildSinglePackageEntry` (`if (cacheValid && distExists) return
{ success: true, cached: true, ... }`), `scripts/bundle/config.ts` (`cacheDir: ".build-cache"`).

Related by file, not by mechanism: `vp run clean <pkg>` also removes `.build-cache/`, and the
Vitest transform cache (`node_modules/.vitest-cache`) is the separate stale-dist trap after a
real rebuild.

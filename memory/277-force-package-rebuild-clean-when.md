---
title: Force a package rebuild with --clean when dist was hand-edited or deleted
description: "`node ./scripts/bundle.ts <package>` (the mid-flight bundle form and the first stage of `vp run coverage <package>`) trusts a content-hash build cache: when every fingerprinted source file is unchanged the package build is skipped and `dist/` is left exactly as is, so a hand-edited dist module keeps its edit and a deleted dist module is not regenerated, while the command exits 0. Pass `--clean` (removes `dist/` and the cache, then builds) to restore the artifact, and verify with `rg` on the dist file rather than the exit status."
tags: [bundle, cache, dist, scripts, verification, probe, exit-status]
confirmed: 2026-12-20
---
# Why

`scripts/bundle/cache.ts` `isCacheValid` compares each fingerprinted source file's SHA256 against `build-cache.json`; on a full match the package build is skipped. The cache fingerprints sources only, never the outputs, so `dist/` is treated as a product of the last build even when it was changed afterwards. A scratch probe that marks one branch in a `dist/*.js` file, or an accidental deletion of one dist module, therefore survives a rebuild that reports success, and the next `vp test` run imports the stale or missing module. The exit status and the "Successfully built" line cannot detect this; reading the dist file can.

# Evidence

2026-12-20, a `packages/resource` worktree: `dist/resourceCache.js` carried a scratch `process._rawDebug` marker; `node ./scripts/bundle.ts resource --quiet` exited 0 with the marker count still 2; `rm dist/resourceCache.js` followed by the same command exited 0 with the file still missing; `node ./scripts/bundle.ts resource --clean` exited 0 and regenerated the file with 0 markers. `scripts/bundle/orchestrate.ts` documents the flag on `shouldClean`: "Remove `dist/` and the build cache before building".

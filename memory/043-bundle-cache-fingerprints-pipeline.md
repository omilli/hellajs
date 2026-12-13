---
title: Bundle cache fingerprints pipeline sources but not toolchain versions
description: The per-package build cache hashes package sources plus a pipeline digest (scripts/bundle, scripts/utils, plugins/compiler) — but node_modules toolchain versions stay outside, so after a build-tooling version bump run `vp run clean <pkg>` before trusting a rebuild.
tags: [bundle, cache, invalidation, toolchain, stale-dist, verification]
confirmed: 2026-12-12
---
# Why

`scripts/bundle/cache.ts::isCacheValid` compares three things: the package's own file hashes
(`package.json`, `tsconfig.json`, `lib/**`, `registry/**`), the package dir's git status, and a
`pipelineHash` digest over the pipeline's own sources (`scripts/bundle.ts`, `scripts/bundle/**`,
`scripts/utils/**`, `plugins/compiler/index.mjs` + `plugins/compiler/src/**`). Repo pipeline edits
therefore invalidate every package cache automatically. What the digest deliberately does NOT cover:
installed toolchain versions (esbuild, tsc, terser, and `hellajs-compiler` dependencies like
oxc-transform, acorn, and astring — anything under `node_modules`), the same boundary the
package-file hash set already has. A version bump that changes build output leaves the cache
"valid" and ships a stale-looking-but-wrong dist until cleared with `vp run clean <pkg>` (or
`vp run bundle <pkg> --clean`).

# Evidence

Source read 2026-12-12: `scripts/bundle/cache.ts` (`calculatePipelineFingerprint`,
`getAllSourceFiles`, `isCacheValid`, `updateCache`), `scripts/bundle/orchestrate.ts`
(`buildSinglePackageEntry` short-circuit on `isCacheValid && distExists` and `--clean` path),
`scripts/clean.ts` (`cleanPackage` removes `dist/` and `.build-cache/`),
`scripts/bundle/{esbuild-build,ssr-build,declarations,optimize,registry}.ts` and
`plugins/compiler/package.json` (external `node_modules` tools invoked outside the hashed source
set), and `scripts/AGENTS.md` (`bundle/cache.ts` row).

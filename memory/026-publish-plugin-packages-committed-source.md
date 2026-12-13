---
title: Publish plugin packages from committed source - no in-repo flatten step exists, so a plugin's files allowlist must include everything its index.mjs imports
description: Plugin workspaces have no build step - what ships is the committed index.mjs plus whatever the files allowlist includes; plugins under `plugins/` are invisible to `vp run bundle`, so a plugin whose index.mjs imports local modules (./src or sibling .mjs files) must list them in files or its npm tarball is broken.
tags: [plugins, packaging, npm-publish, compiler, bundle]
confirmed: 2026-12-12
---

# Why

`vp run bundle <name>` resolves package directories under `packages/` only — running it
with a plugin name fails with `package directory not found: .../packages/<name>`, and
`scripts/bundle.ts`'s build path never touches `plugins/`. `vp run release`
(`package.json`: `node ./scripts/bundle.ts --quiet && node ./scripts/release.ts`) runs
`changeset publish` directly with no plugin build or flatten step anywhere in
`scripts/` or `.github/workflows/ci.yml`. Consequences:

- A plugin package ships exactly what is committed, filtered only by its `package.json`
  `files` allowlist (plus npm's always-included `package.json` and `LICENSE`). If
  `index.mjs` imports `./src/...` or resolves sibling `.mjs` files via
  `import.meta.url` and `files` omits them, the npm tarball is broken for every
  non-workspace installer.
- Current multi-file plugins enforce this explicitly: `plugins/compiler`
  (`hellajs-compiler`) imports `./src/pipeline.mjs` and lists `"src"` in `files`;
  `plugins/astro` (`astro-plugin-hellajs`) imports `./frontmatter.mjs` (which imports
  `./evaluate.mjs`) and resolves `./client.mjs` and `./server.mjs` via
  `new URL(..., import.meta.url)`, listing all four in `files`. Single-file wrappers
  (`plugins/rollup`, `plugins/vite`) import only bare specifiers, so their `files`
  allowlists carry only `./index.d.ts`, `./index.mjs`, `README.md`.
- Any new plugin workspace (or an existing plugin gaining local helper modules) must
  list every relative module or `src` directory in `files` — never copy the 3-entry
  `rollup`/`vite` allowlist for a multi-file plugin — and verify with
  `npm pack --dry-run`, unless a real plugin build step is wired into `scripts/bundle/`.

# Evidence

- `cd plugins/compiler && npm pack --dry-run` (2026-12-12): 18 files including all 13
  `src/**/*.mjs` modules imported transitively from `plugins/compiler/index.mjs`
  (`export { transform } from "./src/pipeline.mjs"`), matching `"src"` in
  `plugins/compiler/package.json` `files`.
- `cd plugins/astro && npm pack --dry-run` (2026-12-12): 9 files including
  `frontmatter.mjs`, `evaluate.mjs`, `server.mjs`, and `client.mjs`, matching
  `plugins/astro/package.json` `files` and the imports/`import.meta.url` URLs in
  `plugins/astro/index.mjs` and `plugins/astro/frontmatter.mjs`.
- `cd plugins/rollup && npm pack --dry-run` and `cd plugins/vite && npm pack --dry-run`
  (2026-12-12): 5 files each (`LICENSE`, `README.md`, `index.d.ts`, `index.mjs`,
  `package.json`); both `index.mjs` files import only bare specifiers. Their local
  `package.json` `"bundle"` scripts point at a nonexistent `src/index.ts` and are
  never invoked by root `bundle` or `release`.
- `./node_modules/.bin/vp run bundle compiler` (2026-12-12): exits 1 with
  `Build failed for compiler: package directory not found: .../packages/compiler` —
  bundle resolution is `packages/`-only (`scripts/bundle.ts` `main`,
  `scripts/bundle/config.ts` `derivePackageGraph`, `scripts/bundle/orchestrate.ts`
  `buildAllPackagesFromOrder`/`buildSinglePackageEntry`,
  `scripts/utils/package-info.ts` `getPackageInfo`, `scripts/utils/paths.ts`
  `getPackagePaths`; `scripts/utils/paths.ts` `getPackagePath` maps only `@hellajs/*`
  and `*-plugin-hellajs` for `scripts/release.ts` dependency updates).
- `package.json` (`"release"`) + `scripts/release.ts` (`publish`) +
  `.github/workflows/ci.yml`: release runs `scripts/bundle.ts` then `changeset publish`
  with no plugin build or flatten step.

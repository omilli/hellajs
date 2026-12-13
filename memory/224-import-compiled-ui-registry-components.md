---
title: Import compiled ui registry components via the dist-less extensionless subpath
description: "@hellajs/ui exports ./* to ./dist/*.js and ./dist/*.d.ts, so import compiled registry components in workspace tests via the dist-less, extensionless bare subpath @hellajs/ui/registry/<name>/<style>/<name>."
tags: [ui, registry, imports, exports, subpath, dist, vite, testing]
confirmed: 2026-12-12
---
# Why

`packages/ui/package.json` declares `"./*": { "types": "./dist/*.d.ts", "import": "./dist/*.js" }`
alongside `"."` and `"./bundle"`. Wildcard substitution captures the full subpath after
`@hellajs/ui/` — including any `dist/` segment or `.js` suffix — and splices it verbatim into
`./dist/*.js` and `./dist/*.d.ts`:

- `@hellajs/ui/dist/registry/alert/css/alert.js` → `./dist/dist/registry/alert/css/alert.js.js`
- `@hellajs/ui/dist/registry/alert/css/alert` → `./dist/dist/registry/alert/css/alert.js`
- `@hellajs/ui/registry/alert/css/alert.js` → `./dist/registry/alert/css/alert.js.js`

All three fail with `vite:import-analysis` (`Failed to resolve import ... Does the file exist?`)
and Node ESM `ERR_MODULE_NOT_FOUND`. Because Vite's error omits the expanded path, appending `.js`
looks like a broken package export rather than extension doubling.

Omitting both `dist/` and `.js` — `@hellajs/ui/registry/<name>/<style>/<name>` — resolves cleanly
to `packages/ui/dist/registry/<name>/<style>/<name>.js` at runtime and `.d.ts` for types from both
foreign packages (e.g. `packages/dom/tests/`) and `packages/ui/tests/` under Vitest/Vite,
TypeScript (`vp check`, `moduleResolution: "bundler"`), and Node ESM (`import.meta.resolve` /
dynamic `import()`).

Two limits still hold:
1. Node CJS `require.resolve` rejects every `@hellajs/ui/*` subpath with
   `ERR_PACKAGE_PATH_NOT_EXPORTED` because `exports["./*"]` exposes only `types` and `import`
   (no `require` or `default`).
2. `packages/ui/package.json` `files` lists only top-level `dist/*` globs and `dist/internal` (not
   `dist/registry`), so `@hellajs/ui/registry/...` is strictly an in-repo workspace test/probe path
   populated by `vp run bundle ui`, never a published consumer import.

# Evidence

- `packages/ui/package.json` `exports` (`"."`, `"./bundle"`, `"./*": { "types": "./dist/*.d.ts", "import": "./dist/*.js" }`) and `files` (excludes `dist/registry`); `packages/ui/dist/registry/alert/css/{alert.js,alert.d.ts}` (re-imports `@hellajs/dom/runtime`, `@hellajs/css`, and `../../theme/tokens.js`).
- Vitest + `vp check` probes from a scratch `packages/dom/tests/*.test.tsx` (and from `packages/ui/tests/components/alert/`):
  - `@hellajs/ui/dist/registry/alert/css/alert.js`, `@hellajs/ui/dist/registry/alert/css/alert`, and `@hellajs/ui/registry/alert/css/alert.js` all failed with `vite:import-analysis` `Failed to resolve import`.
  - `@hellajs/ui/registry/alert/css/alert` and `@hellajs/ui/registry/alert/tailwind/alert` resolved, rendered `<div data-slot="alert" role="alert">` (`1 passed`), and typechecked under `./node_modules/.bin/vp check` (valid props passed; `Alert({ variant: "bogus" })` raised `TS2322` against `packages/ui/dist/registry/alert/css/alert.d.ts`).
- Node ESM probes (`node -e`): `import.meta.resolve("@hellajs/ui/registry/alert/css/alert")` resolved to `packages/ui/dist/registry/alert/css/alert.js`, and `await import("@hellajs/ui/registry/cn/cn")` loaded `{ cn }`; the dist-prefixed and `.js`-suffixed forms threw `ERR_MODULE_NOT_FOUND` with doubled `dist/dist/...` or `...js.js` paths.
- Node CJS `createRequire(import.meta.url).resolve(...)` threw `ERR_PACKAGE_PATH_NOT_EXPORTED` on all four forms.
- Existing in-package ui tests also use relative paths (`packages/ui/tests/cli/plainjs.test.ts` imports `../../dist/registry/button/css/button`; `packages/ui/tests/components/<name>/variants.ts` imports `../../../dist/registry/<name>/<style>/<name>`).

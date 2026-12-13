---
title: Import dom dist internals via the dist-less subpath
description: The dom package exports map expands ./* to ./dist/*.js (and ./dist/*.d.ts), so including dist/ or .js produces nonexistent doubled paths — import dist internals via the dist-less, extensionless subpath @hellajs/dom/internal/x.
tags: [dom, imports, exports, subpath, dist]
confirmed: 2026-12-12
---
# Why

`packages/dom/package.json` declares `"./*": { "types": "./dist/*.d.ts", "import": "./dist/*.js" }` alongside `"."`, `"./bundle"`, and `"./runtime"`. Package-exports wildcard substitution captures the entire subpath after `@hellajs/dom/` — including any `dist/` segment or `.js` extension — and splices it verbatim into `./dist/*.js` and `./dist/*.d.ts`:

- `@hellajs/dom/dist/internal/reset.js` → `./dist/dist/internal/reset.js.js`
- `@hellajs/dom/dist/internal/reset` → `./dist/dist/internal/reset.js`
- `@hellajs/dom/internal/reset.js` → `./dist/internal/reset.js.js`

All three fail module resolution (`ERR_MODULE_NOT_FOUND` in Node ESM; `ENOENT` in bundlers). The working specifier omits both `dist/` and `.js`: `@hellajs/dom/internal/reset` resolves to `./dist/internal/reset.js` at runtime and `./dist/internal/reset.d.ts` for types across Node ESM, TypeScript (`moduleResolution: "bundler"`), Vitest, and Rollup/Vite. The same rule governs every other wildcard subpath (`@hellajs/dom/mount`, `@hellajs/dom/features/custom-elements`, etc.).

# Evidence

`packages/dom/package.json` `exports` map (`"."`, `"./bundle"`, `"./runtime"`, `"./*": { "types": "./dist/*.d.ts", "import": "./dist/*.js" }`); `packages/dom/tests/features.test.ts` dynamically imports `@hellajs/dom/internal/reset`, `@hellajs/dom/mount`, `@hellajs/dom/ForEach`, and `@hellajs/dom/features/custom-elements` dist-less and extensionless; direct Node ESM verification (`node -e 'await import(...)'` against `packages/dom/dist/internal/reset.js`) threw `ERR_MODULE_NOT_FOUND` with doubled `dist/dist/internal/reset.js.js`, `dist/dist/internal/reset.js`, and `dist/internal/reset.js.js` paths for the dist-prefixed and `.js`-suffixed forms, while `@hellajs/dom/internal/reset` loaded cleanly and exported `resetDom`.

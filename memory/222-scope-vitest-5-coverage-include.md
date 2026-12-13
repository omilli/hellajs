---
title: Scope Vitest 5 coverage.include globs and exclude sourcemapped min.js
description: Setting coverage.include in Vitest 5 lists every matching file loaded or not (no coverage.all), so narrow include globs to the target scope and exclude sourcemapped *.min.js files to prevent 0% lib/*.ts placeholder rows.
tags: [discovery, vitest, coverage, vite-plus, sourcemaps]
confirmed: 2026-12-12
---
# Why

Vitest 5.0.4 has no `coverage.all` option (absent from `CoverageOptions`, `coverageConfigDefaults`, and CLI options; `--coverage.all=false` parses without error and is silently ignored). When `coverage.include` is unset, `BaseCoverageProvider.getUntestedFiles()` returns `[]` and only files loaded during tests appear. Once `coverage.include` is set, `V8CoverageProvider.generateCoverage()` invokes `getCoverageMapForUncoveredFiles()` for every non-excluded glob match — loaded or not — producing 0% rows for unloaded files, while `convertCoverage()` drops loaded files outside `include`. Two consequences follow for `scripts/coverage.ts`:

1. Scope a run by narrowing `--coverage.include` to the target workspace (`scopeFlags()`), never by post-filtering a wider table — sibling dists that tests or helpers load are skipped during conversion and stay absent from the report, while any unloaded file matching the scope's globs still renders as a 0% row.
2. Always exclude `**/*.min.js` alongside any dist `.js` include glob — even narrow `dist/*.js` + `dist/internal/*.js` globs match `*.min.js`. In `scripts/bundle/esbuild-build.ts`, only minified builds emit `--sourcemap` (`*.min.js` + `*.min.js.map` mapping back to `../lib/*.ts`); unminified `dist/*.js` files carry no sourcemaps. Without `--coverage.exclude=packages/*/dist/**/*.min.js`, unloaded `*.min.js` files enter `getCoverageMapForUncoveredFiles()` and remap into 0%-covered `packages/*/lib/*.ts` placeholder rows alongside real `dist/*.js` rows. Because `coverageConfigDefaults.excludeAfterRemap` is `false`, `--coverage.exclude=packages/*/lib/**` alone leaves those remapped rows present unless `--coverage.excludeAfterRemap=true` is also set; excluding `**/*.min.js` pre-remap prevents them from being processed at all (regardless of whether the include glob is narrow `dist/*.js` + `dist/internal/*.js` or broad `dist/**/*.{js,mjs}`).

# Evidence

Source (`vitest@5.0.4`, `@vitest/coverage-v8@5.0.4`):
- `node_modules/vitest/dist/chunks/plugin.d.C8mmycim.d.ts` (`CoverageOptions`), `node_modules/vitest/dist/chunks/defaults.B1FCaFfh.js` (`coverageConfigDefaults`: no `all`, `excludeAfterRemap: false`), `node_modules/vitest/dist/chunks/cac.DTXWs6Ni.js` (`cliOptionsConfig.coverage.subcommands`: no `all`).
- `node_modules/@vitest/coverage-v8/dist/provider.js` (`V8CoverageProvider.generateCoverage`, `getCoverageMapForUncoveredFiles`, `convertCoverage`), `node_modules/vitest/dist/chunks/cli-api.Bx28WXzL.js` (`BaseCoverageProvider.getUntestedFiles`).
- `scripts/bundle/esbuild-build.ts` (`buildWithEsbuild`: `--minify --sourcemap` only when `isMinified` is true; `packages/core/dist/signal.min.js.map` lists `"sources":["../lib/signal.ts"]`; zero non-min `.js` files under `packages/*/dist/` contain `sourceMappingURL`).
- `scripts/coverage.ts` (`repoFlags()` and `scopeFlags()` narrow `--coverage.include` per workspace and pass `--coverage.exclude=.../**/*.min.js`).

Probes against `./node_modules/.bin/vp test` (`vitest@5.0.4`, `NODE_OPTIONS=--expose-gc`, 2026-12-12):
- `plugins/astro/tests --coverage --coverage.include='plugins/astro/**/*.mjs' --coverage.exclude='plugins/astro/index.mjs'` (with and without `--coverage.all=false`): 4 rows (`plugins/astro/client.mjs` unloaded at 0%, `evaluate.mjs`, `frontmatter.mjs`, `server.mjs`), 0 dist rows despite loading `@hellajs/core`/`@hellajs/dom`/`@hellajs/ssr`; omitting `--coverage.include` yields 184 loaded files (166 dist files).
- `packages/core/tests --coverage --coverage.include='packages/*/dist/bundle.js'`: 9 rows (all 9 packages' `dist/bundle.js`; 8 unloaded at 0%, `packages/core/dist/bundle.js` at 3.11%).
- `packages/core/tests --coverage --coverage.include='packages/*/dist/*.js' --coverage.include='packages/*/dist/internal/*.js'` (no `.min.js` exclude): 144 `lib/*.ts` keys, all `lines.covered === 0` (18 when scoped to `packages/core/dist/*.js` + `packages/core/dist/internal/*.js`).
- `packages/core/tests --coverage --coverage.include='packages/*/dist/**/*.{js,mjs}'` (no `.min.js` exclude): 164 `lib/*.ts` keys, all `lines.covered === 0`; adding `--coverage.exclude='packages/core/lib/**'` on core leaves all 18 `lib/*.ts` keys present, while also adding `--coverage.excludeAfterRemap=true` drops them to 0.
- `packages/core/tests --coverage --coverage.include='packages/*/dist/**/*.{js,mjs}' --coverage.exclude='packages/*/dist/**/*.min.js'`: 489 dist keys, 0 `lib/*.ts` keys; the full `scripts/coverage.ts` `repoFlags()` set yields 320 keys (303 dist + 17 plugin, 0 `lib/*.ts` keys), and scoped `packages/ui/tests` with `scopeFlags("ui", "package")` yields 130 dist keys, 0 `lib/*.ts` keys.

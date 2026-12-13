---
title: Await fileExists checks in scripts - bare calls are always truthy
description: scripts/utils fileExists is async - `if (fileExists(path))` tests a Promise and always passes; await it or use fileExistsSync in sync code.
tags: [scripts, utils, fs, async, promise, truthiness]
confirmed: 2026-12-13
---
# Why

`scripts/utils/fs.ts` exports `fileExists` as an async helper (`fs.access` under the hood), so a bare call in a boolean position evaluates the Promise object, which is always truthy. The guarded branch then never runs: an install-if-missing check skipped its `npm install`, and the failure surfaced much later as `vite: not found` (exit 127) inside a downstream webServer command - far from the cause. Async pipelines must `await fileExists(...)`, while synchronous guards should call its synchronous twin `fileExistsSync(...)` (`existsSync` under the hood). Do not rely on runtime execution or `no-floating-promises` to catch a bare call: `node` runs `scripts/*.ts` via strip-types without type-checking, and `vite.config.ts` disables `typescript/no-floating-promises` (`"off"`), so check the export's async-ness before using it in `if` conditions and run `vp run lint` (`typeCheck: true`).

# Evidence

- `scripts/utils/fs.ts`: `export async function fileExists(filePath: string): Promise<boolean>` (`await fs.access(filePath, constants.F_OK)`) and its synchronous twin `export function fileExistsSync(filePath: string): boolean` (`existsSync(filePath)`).
- `scripts/e2e.ts` (`ensureExampleInstall`): guards install with `if (await fileExists(path.join(exampleDir, "node_modules"))) return;`; `scripts/bench/report.ts` (`appendReport`) awaits `fileExists(resultsPath)`; `scripts/AGENTS.md` (`fs.ts` row) notes that a bare `fileExists(p)` test reads a Promise as always-true.
- `vite.config.ts`: sets `"typescript/no-floating-promises": "off"` under `lint.rules`, with `lint.options: { typeAware: true, typeCheck: true }`.
- Reinstall check (2026-11-10): `rm -rf examples/counter/node_modules` then `vp run e2e counter` exited 1 with `sh: 1: vite: not found` (exit code 127) and no install line before the fix; awaiting `fileExists(...)` made the same command print `Installing dependencies for counter...` and exit 0 with 4 passed (`examples/counter/e2e/counter.spec.ts`).

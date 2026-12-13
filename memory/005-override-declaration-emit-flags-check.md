---
title: Override declaration-emit flags in check-only tsconfigs extending tsconfig.base.json under TypeScript 7
description: "TypeScript 7 fires TS6424 (declaration-emit serialization) even under `noEmit` when `declaration`/`emitDeclarationOnly` are inherited — a check-only tsconfig extending tsconfig.base.json must set both to `false`."
tags: [typescript, tsconfig, ts6424, doc-snippets, skills-check, false-positive, vite-plus]
confirmed: 2026-12-12
---
# Why

`tsconfig.base.json` sets `declaration: true` and `emitDeclarationOnly: true` (packages ship `.d.ts` files). Under TypeScript 7 (`~7.0.2`), the native compiler still runs declaration-emit **serialization analysis** for `.js` inputs even under `noEmit: true` / `--noEmit` and `checkJs: false`, so any `.js` module with multiple `module.exports` assignments errors with `TS6424` ("Multiple 'module.exports' assignments cannot be serialized for declaration emit.") even though nothing is ever emitted. Both flags must be disabled together: setting only `declaration: false` fails with `TS5069` (`emitDeclarationOnly` requires `declaration` or `composite`), while setting only `emitDeclarationOnly: false` still triggers `TS6424`. Restructuring flagged JS content (e.g. splitting multi-config doc examples) is wrong — the fix is flag-level: override `declaration: false, emitDeclarationOnly: false`. `scripts/snippets/tsc.ts` `writeTsconfig` does this for the generated corpus configs shared by `scripts/doc-snippets.ts` and `scripts/skills-check.ts`; any future check-only tsconfig (generated or hand-written) extending `tsconfig.base.json` needs the same pair.

# Evidence

- `tsconfig.base.json` declares `"emitDeclarationOnly": true` and `"declaration": true`; `package.json` pins `"typescript": "~7.0.2"` (`./node_modules/.bin/tsc --version` → `Version 7.0.2`).
- `scripts/snippets/tsc.ts` `writeTsconfig` extends `tsconfig.base.json` and overrides `noEmit: true`, `declaration: false`, `emitDeclarationOnly: false`; called via `typecheckDir` by `scripts/doc-snippets.ts` and `scripts/skills-check.ts`.
- Isolated repro with `./node_modules/.bin/tsc` (7.0.2) on a `.js` file with two `module.exports` assignments and a tsconfig extending `tsconfig.base.json` (`noEmit: true`, `allowJs: true`, `checkJs: false`, `--noEmit`): inheriting both flags → exit 1 with `TS6424` on both lines; `declaration: false` alone → exit 2 with `TS5069`; `emitDeclarationOnly: false` alone → exit 1 with `TS6424` on both lines; both `declaration: false` and `emitDeclarationOnly: false` → exit 0 with no diagnostics.
- Live corpus runs pass with the override in place: `node ./scripts/doc-snippets.ts` exits 0 (`checked 140 docs, 888 blocks (0 strict, 108 tutorial findings)`) and `node ./scripts/skills-check.ts` exits 0 (`checked 13 skill(s), 209 rule file(s), 209 blocks (0 findings)`).

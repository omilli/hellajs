---
title: Fix TS1361 export-function shadowing by dropping or aliasing import type
description: "TS7 (tsc 7 and oxlint-tsgolint behind vp check) emits TS1361 when export function X shadows a pure-type import type { X } and X is called or used in JSX — drop a dead type import or alias it instead of renaming the function."
tags: [ts1361, ts7, tsgolint, typescript, vp-check, import-type, jsx]
confirmed: 2026-12-12
---
# Why

When an inline `export function X` shares a name with a pure-type `import type { X }` (or `import { type X }`) in the same `.ts` or `.tsx` module, TS7 resolves value calls (`X(...)`) and JSX tags (`<X ... />`) inside that file to the type-only import and fails with `TS1361: 'X' cannot be used as a value because it was imported using 'import type'`. Because the repo runs TS7 for both `vp check` (`vite.config.ts` `lint.options.typeCheck: true`, backed by `oxlint-tsgolint`) and `tsc` (`package.json` `"typescript": "~7.0.2"`), both tools report the same error — checking against `tsc` does not exonerate the file. Renaming or restructuring the exported function breaks callers unnecessarily; fix the import line instead by dropping the name if unused or aliasing it (`import type { X as XType }`) if referenced. Scope boundaries: non-exported `function X` does not trigger TS1361 in TS7, and `class X` (local or exported) conflicts with `import type { X }` under `TS2440` in both TS6 and TS7.

# Evidence

- Repo toolchain: `package.json` (`"typescript": "~7.0.2"`, `"lint": "npx vp check && npm run lint:guards && npm run lint:structure"`), `vite.config.ts` (`lint.options: { typeAware: true, typeCheck: true }`), `./node_modules/.bin/tsc --version` (`Version 7.0.2`), `oxlint-tsgolint` `7.0.2004`.
- Repro against `packages/ui/registry/radio-group/radio-group-types.ts` (`export interface RadioGroupEntry`) using `./node_modules/.bin/vp check --no-fmt`, `./node_modules/.bin/vp lint`, and `./node_modules/.bin/tsc -p tsconfig.json --noEmit`:
  - `import type { RadioGroupEntry }` (or `import { type RadioGroupEntry }`) + `export function RadioGroupEntry` + `RadioGroupEntry(...)` / `<RadioGroupEntry />` (`.ts` and `.tsx`): `TS1361` in `tsc` 7.0.2 and `vp check`/`vp lint` (0 errors in `tsc` 6.0.3).
  - Non-exported `function RadioGroupEntry` with the same `import type`: 0 errors in `tsc` 7.0.2 and `vp lint`.
  - `class RadioGroupEntry` / `export class RadioGroupEntry` with the same `import type`: `TS2440` (plus `TS2395` when exported) in both `tsc` 6.0.3 and `tsc` 7.0.2 / `vp lint`.
  - `import type { RadioGroupEntry as RadioGroupEntryType }` + `export function RadioGroupEntry` + `<RadioGroupEntry />`: 0 errors in both `tsc` 7.0.2 and `vp lint`.
  - Historical precedent in git: commit `f942a959` cleared TS1361 in `packages/ui/registry/radio-group/radio-group.tsx` by dropping the unused `RadioGroupItem` name from the `import type` line without touching `export function RadioGroupItem`.

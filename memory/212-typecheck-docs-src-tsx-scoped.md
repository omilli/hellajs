---
title: "Typecheck docs/src TSX with a scoped tsc probe: vp run lint ignores docs and astro check refuses TypeScript 7"
description: "`vp run lint` neither lints nor type-checks `docs/**` (vite.config.ts lint.ignorePatterns) and `astro check` errors out under TypeScript 7.0 (`@astrojs/check` is not installed in docs/), so the site demos under docs/src/demos have no typecheck gate; typecheck a touched set with a temp tsconfig extending docs/tsconfig.json whose include is the touched glob, run `./node_modules/.bin/tsc -p <file> --noEmit`, and diff its error set against the same probe on HEAD (the demos carried 12 pre-existing TS2322/TS2345 errors on 2026-12-06)."
tags: [docs, typecheck, tsc, lint, astro-check, demos, verification, gate, sweep]
confirmed: 2026-12-13
---
# Why

A typecheck gate that silently skips a corpus makes every type-premised claim about that corpus
unprobed. A sweep DoD reading "the site build's typecheck (through `vp run lint`) surfaces a
TS2322" is false for `docs/src/**/*.tsx`: `vp run lint` reports 0 errors while the same files fail
`tsc` on the same machine. Lint is green, so a bare-getter rewrite (or any prop-type change) in
the site demos lands with no type evidence unless the worker builds the probe themselves. The
mechanical docs guards (`lint:structure`, `doc-links`, `em-dash`) police structure, links, and
typography over the demos, never types. `astro check` is not a fallback: it refuses TypeScript
7.0 and `@astrojs/check` is absent from `docs/node_modules`; the TypeScript 7.1+
`@astrojs/ts-content-mapper` route it now advertises is uninstalled and unreachable on the
pinned 7.0.2.

# Evidence

2026-12-06, component worktree cut from `v2`: `vp run lint` -> `vp run: 3/3 successful`, "Found 0
errors and 24 warnings in 983 files". `vite.config.ts` `lint.ignorePatterns` contains `"docs/**"`.
`docs/node_modules/.bin/astro check --help` -> "[ERROR] [check] astro check does not currently
support TypeScript 7.0. To continue using astro check, install TypeScript 6 instead." (it also
announces a future deprecation and points at `@astrojs/ts-content-mapper` for experimental
TypeScript 7.1+ checking; that package is absent from `docs/node_modules` and the root, so it is
no fallback either);
`docs/node_modules/@astrojs/check` does not exist; `node_modules/typescript/package.json` version
7.0.2 with no `lib/typescript.js` (Go-native port, so the checker source cannot be read for an
assignability rule; probe it empirically). Scoped probe: `docs/tsconfig.demos-probe.json` =
`{ "extends": "./tsconfig.json", "include": ["src/demos/**/*.tsx"], "exclude": ["dist"] }`, run
as `./node_modules/.bin/tsc -p docs/tsconfig.demos-probe.json --noEmit` -> exit 1 with 12 errors:
`calendar-demo.tsx` x2 (`onSelect` handler param vs `CalendarSelection`, single and range),
`direction-demo.tsx` (`Signal<"ltr" | "rtl">` into `"ltr" | "rtl" | undefined`),
`headless/messagescroller-demo.tsx` (`unknown` into `HellaChildren`), `headless/togglegroup-demo.tsx`
(`string | string[]` into `string`), `pagination-demo.tsx` x2 and `tabs-demo.tsx` x3 (`Element[]`
into `HellaChild` / `TabsItem[]`), `toggle-group-demo.tsx` x2 (`onValueChange` param width). The
same probe on the HEAD tree printed a byte-identical error set, unchanged on `v2` HEAD (12 errors,
same files and lines). Positive control: a scratch demo rendering `<Input aria-invalid={flag} />`
with `const flag = (): "true" | undefined => "true"` added exactly one TS2322 at that attribute (`HellaPrimitive<T>` function arm excludes
`undefined`). Under the same tsc, `Signal<T>` IS assignable to `() => T`, to `T | (() => T)`,
and to `HellaPrimitive<T>` with a matching `T` (`Signal<boolean>` to `HellaPrimitive<boolean>`,
`Signal<"open" | "closed">` to `HellaPrimitive<"open" | "closed">`); a mismatched `T` fails
TS2322 (`Signal<boolean>` into `HellaPrimitive<"open" | "closed">`: the function arm is
`(...args: unknown[]) => T`, no widening). A bare `Signal<T>` through a generic
`untracked<T>(g: () => T)` mis-infers (`h` came back `void`: the `(value: T): void` setter
overload is the signature inference picks), so the explicit type argument stays required there.

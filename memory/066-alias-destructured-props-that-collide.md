---
title: Alias destructured props that collide with registry style-module names
description: "In a ui registry canonical, a bare destructured prop matching a style-module export name (e.g. `month,`) is literal-substituted by the tailwind splice; alias the binding (`month: monthProp`)."
tags: [ui, registry, tailwind, splice, applyStyleVariant, transform, bundle]
confirmed: 2026-12-12
---
# Why

`applyStyleVariant` (`packages/ui/lib/internal/transform.ts`) moves every style-module string declaration whose name fails `bindsLocal` into `literals`, then `substituteLiterals` rewrites matching `"ref"` identifiers across the canonical's non-marker lines. Inside a destructured parameter (`Calendar({ ... })`), `codeMask` records the innermost open bracket as `"{"` (not `"("`), so `matchKind` skips its `ctx === "("` parameter-binding branch and classifies a bare destructured prop (`  month,` or `{ month }`) as `"ref"` (`p === -1` or `REF_PRECEDERS` before, `,` or `}` in `REF_FOLLOWERS` after) rather than `"binding"`. The style module's `month` class string then replaces the parameter name in BOTH the destructuring and every outside reference/shorthand (`  "flex w-full flex-col gap-4",`): `scripts/bundle/registry.ts` (`transformRegistrySource` via `hellajs-compiler`) fails with ``[hellajs-compiler] Expected `:` but found `,` `` pointing at the class string inside the parameter list. The `css` flavor skips `inlineStringDecls`/`substituteLiterals` (so it never corrupts syntax, though bare destructuring would still shadow a module-level style const used in the same function). Aliasing (`month: monthProp`) avoids both: `matchKind` classifies `name:` at line start or after `{`, `,`, `;` as `"noise"`, so aliased keys survive untouched.

# Evidence

- `packages/ui/lib/internal/transform.ts` (`codeMask`, `matchKind`, `bindsLocal`, `inlineStringDecls`, `substituteLiterals`, `applyStyleVariant`): only `style === "tailwind"` runs `inlineStringDecls`; `matchKind` treats `ctx === "("` as parameter bindings, `name:` after line-start/`{`/`,`/`;` as `"noise"`, and bare `name,` inside `{ ... }` as `"ref"`.
- `packages/ui/registry/calendar/calendar.tsx` (`Calendar` destructures `month: monthProp` and passes `month: monthProp` to `calendar(...)`) and `packages/ui/registry/calendar/calendar-tailwind.ts` (`export const month = "flex w-full flex-col gap-4";`).
- `scripts/bundle/registry.ts` (`compileFile` → `transformRegistrySource` → `hellajs-compiler` in `plugins/compiler/src/pipeline.mjs`): replacing `month: monthProp` with bare `month` in `calendar.tsx` produces `  "flex w-full flex-col gap-4",` in both the parameter list and `calendar({...})` call under `applyStyleVariant(..., "tailwind")` and throws ``Error: [hellajs-compiler] Expected `:` but found `,` ``, while `applyStyleVariant(..., "css")` keeps `month,` verbatim and compiles cleanly through `transformRegistrySource`.

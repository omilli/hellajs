---
title: "Prune an import only after listing the surviving call sites: rg -c 'fn(' already excludes the import line"
description: "When retiring call sites of a core import (`effect`, `isFunction`, `signal`), `rg -c '\\bfn\\(' file` counts CALLS only - the import line has `fn,` not `fn(` - so never subtract a guessed 'import line' from that count before dropping the symbol; list the surviving `fn(` sites by line and confirm each one is retired, or the bundle's tsc fails TS2304 at the unretired site."
tags: [imports, tsc, TS2304, refactor, headless, effect, rg, retirement, unused-import]
confirmed: 2026-12-13
---
# Why

Refactors that replace inline closures with shared helpers leave an import symbol with fewer uses, and the temptation is to drop it from the `@hellajs/core` import on a count. A `rg -c 'effect\('` count is already call-sites only: `import { effect, isBoolean, isFunction, isString, signal } from "@hellajs/core"` does not match `effect\(`. Treating one of the counted hits as "the import line" under-counts by one and removes an import that a remaining, unrelated call still needs - the package typecheck then fails at that site, and a worker that trusts the count ships a red bundle.

# Evidence

2026-12-03, `packages/headless/lib/menu.tsx`: `rg -c 'effect\(' menu.tsx` printed 4 (the three refocus effects being retired plus the menubar announcement effect); `effect` was dropped from the import on the assumption that 4 = import + 3. `./node_modules/.bin/tsc --noEmit -p packages/headless/tsconfig.json` failed with `menu.tsx(854,5): error TS2304: Cannot find name 'effect'`; restoring `effect` in the import took tsc to exit 0. The surviving site was the announcement effect, `effect(() => { ... dispatchEvent(new CustomEvent(OPEN_EVENT ...)) })` on the `announced` flag in `menubar()`'s `menu()` factory. The before/after is `git show 3cf802a5 -- packages/headless/lib/menu.tsx`: at the parent, `rg -n 'effect\('` prints lines 402, 629, 892 (the `subWasOpen`/`wasOpenForFocus` refocus effects, replaced by `refocusOnClose` from `./internal/refocus`) and 911 (the announcement effect, kept); the 854 in the tsc message is a mid-refactor working-tree line that was never committed. Re-verified 2026-12-13: `rg -c 'effect\(' packages/headless/lib/menu.tsx` prints 1 (line 816, the announcement effect), `rg -n '\beffect\b'` prints only the import line, two JSDoc prose mentions, and that call, and `./node_modules/.bin/tsc --noEmit -p packages/headless/tsconfig.json` exits 0.

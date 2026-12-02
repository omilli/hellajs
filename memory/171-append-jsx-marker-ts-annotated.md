---
title: Append a JSX marker to TS-annotated doc blocks before the dom-target probe transform
description: "Probe D for a `typescript` doc fence with annotations: hellajs-compiler `transform` returns null for JSX-free input even at `lang: "tsx"`, so the block runs uncompiled and throws `SyntaxError: Unexpected token ':'`; append `const __probeJsx = <br />;` so the transform strips the TS, and spy `window.scrollTo` (happy-dom defines it) to verify scroll comments, remembering `handleScroll` skips a same-path navigation."
tags: [doc-snippets, probe-d, docs, blocks, transform, tsx, null, jsx-marker, scrollTo, handleScroll, same-path, happy-dom, router]
confirmed: 2026-12-01
---

# Why

Executing a doc block's result comment means compiling the block's real text at the dom target and running it under happy-dom. The dom-target recipe (`transform(source, { filename: "probe.tsx", lang: "tsx", target: "dom" })` plus `runCompiledModule`-style import binding) handles TS annotations only when the input carries JSX: the compiler sniffs for `<` and returns `null` for JSX-free input, whatever `lang` says. A `typescript` fence with a parameter annotation (`(page: string) => ...`), a generic (`signal<string | null>(null)`), or a typed const then falls through uncompiled and fails at `new Function` with `SyntaxError: Unexpected token ':'` (or `ReferenceError: string is not defined` for a generic). Appending one harmless JSX line (`const __probeJsx = <br />;`) makes the sniff pass and the TS strip run; the dom runtime import the transform emits is bound like any other (`import * as domRuntime from "@hellajs/dom/runtime"`).

Two more construction facts for router-style blocks: `vi.spyOn(window, "scrollTo")` works under happy-dom (the method exists), so `// Scrolls to the top` comments are verified by the recorded call arguments; and `handleScroll` returns early when `previousPath()` equals the target path, so a `router()` call at `/` never scrolls and a `navigate('/')` from `/` never scrolls either, even with `scrollBehavior: "top"`.

# Evidence

`plugins/compiler/src/pipeline.mjs` JSX sniff (`code.includes("<")` -> null), read in the repo. 2026-12-01, router docs code-example sweep (worktree `../hellajs-wt/plans-code-examples`): the scratch probe `packages/router/tests/__probe.test.tsx` failed on `api/router.mdx:158` (`SyntaxError: Unexpected token ':'` at `const trackPageView = (page: string) =>`) and `:185` (`ReferenceError: string is not defined` at `signal<string | null>`) until the marker line was appended; the same file then reached `38 passed (38)` over every result comment the sweep added. The scroll facts come from `packages/router/lib/internal/scroll.ts handleScroll` (`if (fromPath === toPath) return;`) and the probe's `scrollCalls` arrays (`[]` at init, `[{ top: 0, left: 0 }]` only after a cross-path `navigate`).

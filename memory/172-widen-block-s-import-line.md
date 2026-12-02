---
title: Widen the block's import line when a standalone Probe D run throws ReferenceError for a core export
description: "A doc block that shows an import line but omits an export it calls (flush added to a block importing only signal, effect) passes vp run doc-snippets, because same-language blocks nest inside the earlier blocks' scope, yet throws ReferenceError when executed alone as an .mts; the fix is to widen the block's import to exactly the symbols it uses (E4), never to prepend the missing import to the probe."
tags: [docs, probe-d, doc-snippets, imports, E4, flush, blocks, verification, sweep]
confirmed: 2026-12-02
---

# Why

Executing a doc block's result comments (Probe D of the code-example sweep) means copying the block verbatim into a scratch `.mts` and running it under node, where nothing from the page is in scope. Two shapes of missing import look identical at the probe and take opposite fixes:

1. The block has **no** import line at all (a later block on the page legally omits what the first block showed, guide §Import Style "Subsequent examples in the same doc may omit if they're the same"). Here the probe is wrong, not the doc: prepend the omitted `import { ... } from "@hellajs/<pkg>"` to the probe source.
2. The block **has** an import line that lists some symbols and omits one it calls (`import { signal, effect } from "@hellajs/core"` above a `flush();` line). The doc is wrong: a partial import line misleads the reader, who copies it and gets the same ReferenceError. Widen the block's import to exactly the symbols used; do not paper over it in the probe.

`vp run doc-snippets` cannot tell the two apart: it concatenates a doc's same-language blocks into one module with each block nested inside the previous block's scope, so an export imported by any earlier block resolves in every later block. Only the standalone execution sees the gap. In the core docs sweep, three blocks (an effect cleanup example, a scope example, a fetch recipe) gained a `flush();` line during the rewrite and all three threw `ReferenceError: flush is not defined` on the first standalone run while their pages were green under doc-snippets.

# Evidence

`packages/core/docs/api/effect.mdx` (Returning a Cleanup), `packages/core/docs/concepts/reactivity.mdx` (Stopping Effects with scope), `packages/core/docs/patterns/reactivity.mdx` (Fetch Data as Input Changes), each run as a scratch `.mts` under node against `packages/core/dist` on 2026-12-01: `ReferenceError: flush is not defined` at the `flush();` line; after widening each import line to include `flush`, the same probes printed every commented result in order. `vp run doc-snippets` printed `checked 140 docs, 890 blocks (0 strict, 102 tutorial findings)` both before and after the widening, confirming it does not see the gap. The nesting behavior is `scripts/snippets/emit.ts` (later blocks emitted inside the previous block's scope).

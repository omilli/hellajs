---
title: Write export default function in island rule fences; skills-check hoists any export-bearing fence whole to module scope
description: "A Correct fence carrying any line matching /^(declare|export) /m is hoisted whole to module scope by scripts/snippets/emit.ts emitModules (the rule doc-snippets uses too), so `export default function Card(props): HellaNode` in a *-best-practices rule fence compiles; only export-free fences nest inside __doc(). Island fences must export the component the .astro page imports - a bare `const Card` is module-private and the page cannot use it."
tags: [skills-check, emit, hoist, export-default, best-practices-skills, astro, islands, fences, doc-snippets]
confirmed: 2026-12-02
---

# Why

Two authoring mistakes follow from not knowing the hoist rule. (1) Writing an island component fence as `const Card: ComponentFn = (props) => ...` under an after-text "Used as <Card> in the .astro page": Astro imports the component from its module, so a module-private const is unusable and an agent copying the fence hits a failed render (the astro-best-practices slot rule carried this shape until 2026-12-02). (2) Avoiding `export default` in rule fences for fear that an `export` inside the nested `__doc()` wrapper is a syntax error: it never is, because the emitter hoists the whole block before nesting the rest.

# Evidence

`scripts/snippets/emit.ts` `emitModules`: `const hoisted = scopes.filter((sc) => /^(declare|export) /m.test(sc)); const inline = scopes.filter((sc) => !hoisted.includes(sc));` and the module content `${imports}\n\n${hoisted.join("\n")}\n\nexport async function __doc() {\n${bodyText}\n}\n__doc();\n` (read 2026-12-02). The emitted module `.skills-snippets/run-*/astro-best-practices_render-hydrate-behind-client-directive.tsx` shows `export default function Counter(...)` at module scope above an empty `__doc()` body. After rewriting the astro slot rule's Correct fence to `import type { HellaChildren, HellaNode } from "@hellajs/dom"; type CardProps = { header?: HellaChildren; children?: HellaChildren }; export default function Card(props: CardProps): HellaNode { ... }`, `vp run skills-check` printed `checked 13 skill(s), 209 rule file(s), 209 blocks (0 findings)` and `vp run lint` exited 0.

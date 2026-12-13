---
title: Write export default function in island rule fences; skills-check hoists any export-bearing fence whole to module scope
description: "A Correct fence carrying any line matching /^(declare|export) /m is hoisted whole to module scope by scripts/snippets/emit.ts emitModules (the rule doc-snippets uses too), so `export default function Card(props): HellaNode` in a *-best-practices rule fence compiles; only declare/export-free fences nest inside __doc(). Island fences must export the component the .astro page imports - a bare `const Card` is module-private and the page cannot use it."
tags: [skills-check, emit, hoist, export-default, best-practices-skills, astro, islands, fences, doc-snippets]
confirmed: 2026-12-13
---

# Why

Two authoring mistakes follow from not knowing the hoist rule. (1) Writing an island component fence as `const Card: ComponentFn = (props) => ...` under an after-text "Used as <Card> in the .astro page": Astro imports the component from its module, so a module-private const is unusable and an agent copying the fence hits a failed render (the astro-best-practices slot rule carried this shape until 2026-12-02). (2) Avoiding `export default` in rule fences for fear that an `export` inside the nested `__doc()` wrapper is a syntax error: it never is, because the emitter hoists the whole block before nesting the rest.

# Evidence

`scripts/snippets/emit.ts` `emitModules` (called by both `scripts/skills-check.ts` and `scripts/doc-snippets.ts`): `const hoisted = scopes.filter((sc) => /^(declare|export) /m.test(sc)); const inline = scopes.filter((sc) => !hoisted.includes(sc));` and TS-family module content `${imports}\n\n${hoisted.join("\n")}\n\nexport async function __doc() {\n${bodyText}\n}\n__doc();\n` (verified 2026-12-13). Both `.agents/skills/astro-best-practices/rules/render-hydrate-behind-client-directive.md` (`export default function Counter(...)`) and `.agents/skills/astro-best-practices/rules/slot-consume-children-named-props.md` (multi-line `type CardProps` + `export default function Card(props: CardProps): HellaNode`) emit to module scope above an empty `__doc()` body in `.skills-snippets/run-*/astro-best-practices_render-hydrate-behind-client-directive.tsx` and `.skills-snippets/run-*/astro-best-practices_slot-consume-children-named-props.tsx`. Running `vp run skills-check` on 2026-12-13 printed `checked 13 skill(s), 209 rule file(s), 209 blocks (0 findings)` and exited 0.

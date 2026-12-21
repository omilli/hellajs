---
title: "Treat the told-in-full no-block sentence as an allowance: a smallest example beside the cross-reference stays in shape"
description: "`shape-lead-example-gaps` closes its exceptions with \"A section another page tells in full carries no block: one to three summary sentences plus a cross-reference.\" Read it as permission to drop the block, not a ban on keeping one: lead, smallest example, then zero-to-two gap sentences carrying the link is equally in shape for a concept section whose api-doc twin tells the topic in full, so a contract that trims a duplicated walkthrough to lead + smallest block + summary + link does not conflict with the rule."
tags: [docs, docs-writer, shape-lead-example-gaps, cross-reference, duplicate, audit-docs, worker, contract]
confirmed: 2026-12-21
---

# Why

Two wrong moves come from reading that sentence as prescriptive. A worker running the "Strategy conflicts with project rules" check on a docs unit that trims a duplicated concept section bounces a valid unit back to `plan` (an operator round-trip for nothing). An audit grades a correct smallest-example-plus-link section as a shape violation and pushes a redo that deletes the block the contract's DoD pins. Both miss where the sentence sits: last in the rule's "Exceptions (template-fixed, fence or list first by the guide)" list, which says when the example may be omitted, not when it must be.

The rule's own "never" list is the operative test for a section that keeps a block: no list before the first sentence, no heading into a fence, no prose restating a result a comment shows, no second block where one more comment line would do. A lead, one smallest block, and a one-paragraph summary with the link passes it.

# Evidence

- `.agents/skills/docs-writer/rules/shape-lead-example-gaps.md`, final paragraph: the sentence is the last entry of the exceptions list and cites `guides/docs.md` §Content Scope → Splitting & Duplicate Rules, whose operative wording is "Cross-reference rather than duplicate. If two docs cover the same topic, show a brief summary with a cross-reference."
- The no-block exemplar the rule names, read 2026-12-21: `packages/router/docs/concepts/routing.mdx ## Scroll Behavior` is one paragraph, two sentences plus `See [Scroll Behavior](/reference/router/router#scroll-behavior) for the examples and the `savedPosition` function.`
- Block-plus-link precedent, 2026-12-21, from a python scan of `packages/*/docs/concepts/*.mdx` for sections holding both a fence and a `](/reference/...#...)` link: `packages/core/docs/concepts/reactivity.mdx ## Handling Errors` (lead, then `See [error propagation](/reference/core/effect#error-propagation) and ...`, then its own `try/catch` block; this is the reference page every page is written to), `packages/resource/docs/concepts/resources.mdx ### Reactive Keys`, `packages/ssr/docs/concepts/ssr.mdx ## Control Flow on the Server`.
- Still a finding under either reading, so trim these: prose duplicated verbatim across the two pages beyond a one-sentence summary lead, an identifier the prose names that only the other page's example declares, and a paragraph that says "for the full contract" while carrying it. Probe: per page, take the section's prose outside fences, split it into sentences of six or more words with link markup stripped (`re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)`), and intersect the two sets; the expected residue is one line.

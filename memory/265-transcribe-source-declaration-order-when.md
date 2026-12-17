---
title: Transcribe in source declaration order when a verbatim DoD diffs rg -o matches
description: "`rg -o` prints matches in file order, so a verbatim-transcription DoD written as `diff <(rg -N -o '<decl> .+' source.d.ts) <(rg -N -o '<decl> .+' doc.mdx)` is an ordered equality and fails on a pure reorder (`2d1` / `3a3` hunks carrying identical text on both sides) when a contract's illustrative fence lists the lines in another order than the source declares them; run the same `rg -N -o` against the source before editing, place the lines in that order, and when the fence and the DoD disagree take the source order, the binary DoD being the primary contract."
tags: [worker, docs, verbatim, diff, rg, order, dod, transcription, api-signatures]
confirmed: 2026-12-15
---

# Why

A transcription contract pins its check as an empty-output `diff` of two `rg -N -o`
extractions, one over the source `.d.ts` and one over the doc. `rg -o` emits matches in
file order, so that `diff` is an ordered equality: it fails on a pure reorder even when
every line is byte-identical, and the hunks name the same text on both sides (`2d1` /
`3a3`). A contract's illustrative fence can list the declarations in reading order
(define-before-use) while the source declares them in another order, so following the
fence fails the contract's own DoD on order alone and costs an edit and a probe
round-trip. Read the source's order first with the same `rg -N -o` probe, place the lines
in it (that satisfies both the "verbatim from the source" delta and the binary DoD), and
when the two clauses disagree record the resolution in the tick note.

# Evidence

2026-12-15, component worktree, ripgrep 15.1.0.
`rg -N -o 'type ComponentReturn = .+|type ComponentRenderFn<T> = .+|type ComponentProps = .+' packages/dom/lib/types/nodes.d.ts`
prints, in this order, `type ComponentReturn = HellaNode | TemplateBuildFn;`,
`type ComponentProps = Record<string, HellaPrimitive>;`,
`type ComponentRenderFn<T> = (props: T) => ComponentReturn;` (five other declarations sit
between the first two). With the three lines placed in `packages/dom/docs/api/element.mdx`
as `ComponentReturn`, `ComponentRenderFn`, `ComponentProps` (each byte-identical to the
source), `diff <(rg -N -o '<pattern>' packages/dom/lib/types/nodes.d.ts) <(rg -N -o '<pattern>' packages/dom/docs/api/element.mdx)`
exited 1 with `2d1` and `3a3`, both naming `type ComponentProps = Record<string, HellaPrimitive>;`.
After reordering the doc to `ComponentReturn`, `ComponentProps`, `ComponentRenderFn`, the
same `diff` exited 0 and printed nothing.

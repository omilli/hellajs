---
title: Write API-doc openers as one sentence and never start a sentence with a code span under the prose probe
description: "The plain-language prose probe (OP2/P3/S30/H5/HBAN/HJUMP/EM/VOC/LINK2) disagrees with the written rules in four known ways: OP2 allows two-sentence openers where the API-doc rule allows one; S30 merges a sentence that opens with a backtick span into the previous one; HJUMP counts ## Basic Usage heading straight into its fence; EM/VOC also scan list items, so bold bullet labels need the **Label** colon form."
tags: [docs, prose, probe, sweep, openers, sentences]
confirmed: 2026-11-26
---

# Why

The prose probe is the mechanical floor of the plain-language docs sweep, but its counters are approximations of the written rules, so a green probe can still hide a rule violation and a rule-clean page can still read red:

1. **API-doc openers.** The opener rule says an API doc's one-line description under `# {export}` is one sentence. The probe's `OP2` only fires past two sentences or 45 prose words, so a two-sentence API opener passes the probe and fails the docs audit. Write every `packages/*/docs/api/*.mdx` opener as exactly one sentence and move the second sentence into the `## Basic Usage` lead or gap.
2. **Sentence splits.** The probe strips code spans before splitting on `[.!?]\s+(?=[A-Z0-9(<"*])`. A sentence that opens with a backtick span followed by a lowercase word (`... throws. `@import` takes a string ...`) begins with a space plus lowercase once the span is removed, so it never splits from the previous sentence and two short sentences count as one `S30` hit. Start such sentences with a plain word (`A block-less statement such as `@import` takes ...`).
3. **Basic Usage needs a lead.** `## Basic Usage` is not in the probe's template-fixed heading set, so a `## Basic Usage` heading going straight into its fence counts as `HJUMP`. Every Basic Usage section opens with one lead sentence before the fence (concept and pattern `###` sections too).
4. **List items.** `EM` and `VOC` scan list items as well as paragraphs, while `P3` and `S30` skip them. A bold bullet label passes only in the `**Label**:` form (`- **Returns**: ...`, `- **`scoped`**: ...`); `- **Conditional** (`@media` ...)` is an `EM` hit.

# Evidence

Probe source read and confirmed against `packages/css/docs` on 2026-11-26. Baseline `HJUMP=15` was exactly the 14 `## Basic Usage` -> fence hits plus one list-first section. An `S30` hit in `packages/css/docs/api/css.mdx` ("... or the call throws. `@import` and other block-less statements take a string value ...") vanished when reworded to "A block-less statement such as `@import` takes a string value ...". Ten two-sentence API openers read `OP2=0` on the probe and were cut to one sentence each in the audit redo pass. Final counters after the fixes: `TOTAL files=17 OP2=0 P3=0 S30=0 H5=0 HBAN=0 HJUMP=0 EM=0 VOC=0 LINK2=0`.

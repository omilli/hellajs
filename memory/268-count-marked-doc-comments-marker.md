---
title: Count ❌/✅-marked doc comments with a marker-aware rg pattern
description: "The Good/Bad marker sits between the comment slashes and the text (`// ❌ Throws: two roots`), so a fixed-string probe such as `rg -c -F '// Once mounted'` cannot match a marked line and reads low or zero against the very rewrite it checks. Probe a comment rewrite with `rg -c '// (❌ |✅ )?<text>'` and take the baseline from the HEAD blobs."
tags: [rg, docs, comments, good-bad-patterns, probe, dod, baseline, worker]
confirmed: 2026-12-15
---
# Why

`guides/docs.md` §Good/Bad Patterns and the docs-writer comment rule put `❌` or `✅` directly after `// ` and before the reason. A check written as a fixed string that starts at the slashes therefore sees only unmarked comments. Against a delta that rewrites two unmarked and six marked comments it reports the unmarked two, and a file whose rewritten comments are all marked drops out of the output entirely, because rg omits zero-count files.

Read literally, that is a failed check against the contract's own verbatim text. Reshaping the comments to fit the probe would break the marker convention. The invariant is what the probe stands for, that every rewritten comment starts with the phrase, so verify it with a pattern that admits the optional marker and cite both readings.

# Evidence

2026-12-15, ripgrep 15.1.0, three dom api pages whose result comments were rewritten to start with `Once mounted` (two unmarked, six marked with `❌` or `✅`).

- `rg -c -F '// Once mounted' packages/dom/docs/api/portal.mdx packages/dom/docs/api/lazy.mdx packages/dom/docs/api/foreach.mdx` printed `packages/dom/docs/api/lazy.mdx:3` and `packages/dom/docs/api/portal.mdx:1`, and nothing for `foreach.mdx`, exit 0. The expected reading was 2, 3, 3.
- `rg -c '// (❌ |✅ )?Once mounted'` over the same three files printed `foreach.mdx:3`, `lazy.mdx:3`, `portal.mdx:2`. Over `git show HEAD:<file>` for the same three files it printed nothing for each, exit 1.
- `rg -n 'Once mounted' <files> | rg -v '// (❌ |✅ )?Once mounted'` printed nothing, so no fourth shape inflated the count.

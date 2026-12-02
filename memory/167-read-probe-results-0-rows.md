---
title: "Read Probe A results:0 rows by eye; its regex misses comments starting with hash, angle bracket, arrow, or dash, and indented continuation lines"
description: "The code-example sweep's block-inventory probe counts a result comment with RESULT_RE = \\/\\/\\s*(?:Logs?:|Throws|No update|Updates?|Initial run|Nothing logged|Returns?|renders?|→|\\d|[\"'`\\[{(]|\\w+\\s*[:;,]?\\s*(?:\\w|$)); a comment that begins with #app, <tag>, =>, or --var, and any indented continuation line of a multi-line result, scores results:0 although the result is present (a comment that begins with any word character matches, because \w+ backtracks so two word characters suffice), so every results:0 row still needs a read before it becomes a C2 finding."
tags: [docs, sweep, probe, blocks-mjs, results, regex, false-positive, disposition]
confirmed: 2026-12-01
---

# Why

The per-block inventory behind the code-example critique method flags `results:0` rows as C2 candidates ("the block's result is not shown"). The counter is a heuristic over trailing `//` comments: it matches `// Logs:`, `// 0`, `// "text"`, `// undefined`, and any comment that starts with a word character (`\w+` backtracks, so `// Renders <div>` and `// tokens.bg === 'var(--bg)'` match), but a result comment that starts with a non-word character the class does not list (`#`, `<`, `=`, `-`), or an indented continuation line (`//   .a:hover { ... }`), is invisible to it. In the dom docs, 8 of the 62 `results:0` rows were such misses (`// #app holds <p>Ready</p>`, `// <my-note> holds ...`, `// => '<main>...'`, `// --spacing-small remains registered`), 5 more carried their result in the adjacent `html` usage block, and 23 were signature, ❌-marked, single-call, or `declare`-only blocks the method exempts; only 26 were real C2 rows. Treating the counter as the verdict would have produced 13 false findings; the method's own rule (a candidate that fails its test is dropped) only works if the row is read.

The mirror image matters at the end of a sweep: a DoD that reads "every flagged row now shows `results:` >= 1" cannot be met by a correct comment the regex cannot see, so word the comment to start with two words (`// A portal into #modals now finds its target` matches; `// <Portal to="#modals"> now finds its target` does not).

# Evidence

2026-12-01, dom docs sweep (worktree `../hellajs-wt/plans-code-examples`): `node .cache/blocks.mjs packages/dom/docs` printed `# 27 docs, 194 blocks, 1 export-bearing`; the 62 code-lang `results:0` rows were dispositioned one by one in the findings report, 8 as regex misses and 5 as companion-`html`-block results (verified with `node -e` against the regex: `// First matched element` and `// Renders <div>` match, `// #app ...`, `// <my-note> ...`, `// => ...`, `// --spacing ...` do not; re-verified 2026-12-01). After the rewrite, `portal.mdx`'s new `// <Portal to="#modals"> ...` comment scored `results:0` until reworded to a two-word opening, then `results:1`.

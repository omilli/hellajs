---
title: "Append `|| echo 0` to the per-skill skills-check probe: rg -c prints nothing at a zero count"
description: "The per-skill typecheck-block probe `ls -td .skills-snippets/run-*/ | head -1 | xargs -I{} sh -c 'ls {} | rg -c \"^<skill>_\"'` prints an empty line, not 0, for a skill that contributes zero checkable blocks (rg -c omits zero-count files and exits 1, so xargs returns 123); pipe it through `|| echo 0` so the no-drop check reads as a number."
tags: [skills-check, skills-snippets, probe, rg-c, zero-count, xargs, plugin-skills, checkableBlocks, external-import]
confirmed: 2026-12-02
---

# Why

Plugin-target `*-best-practices` skills whose every fence imports a non-`@hellajs/*` bare specifier (compiler, rollup) contribute zero typecheck blocks to `vp run skills-check` by construction: `scripts/skills-check.ts` `checkableBlocks` drops any block whose import matches `scripts/snippets/emit.ts` `EXTERNAL_IMPORT_RE`, so no module is emitted for the skill at all. The per-skill probe used to prove "the typechecked count did not drop" counts emitted modules under `.skills-snippets/run-*/` with `rg -c "^<skill>_"`. `rg -c` prints a count only for files with at least one match: at zero it prints nothing and exits 1, so the `xargs -I{} sh -c` leg returns 123 and stdout is empty. A worker told the probe "prints a number not below 0" meets a blank line and has to reason out whether blank means zero or a broken probe before it can tick the no-drop item.

# Evidence

2026-12-02, compiler-best-practices code-example sweep (component worktree): after a green `vp run skills-check` (`checked 13 skill(s), 209 rule file(s), 209 blocks (0 findings)`), `ls -td .skills-snippets/run-*/ | head -1 | xargs -I{} sh -c 'ls {} | rg -c "^compiler-best-practices_"'` exited 123 with empty stdout; the same pipeline with `|| echo 0` appended inside the `sh -c` body printed `0`. The by-skill census of the same run dir (`ls <run> | sed 's/-.*//' | sort | uniq -c`) listed astro 9, core 14, css 26, dom 25, headless 29, resource 27, router 26, ssr 17, store 19, ui 16, vite 1 and no compiler or rollup row, which is the zero stated a second way.

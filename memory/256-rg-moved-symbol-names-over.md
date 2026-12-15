---
title: "Rg moved symbol names over best-practices rules on a symbol move: skills Reference checks validate the path token only"
description: "`*-best-practices` rule `Reference:` lines are `path symbol` anchors, but `scripts/skills-build.ts` validates only the first whitespace-delimited token of each backticked cite (the path) and `skills-check` adds only freshness — so moving a symbol to another file leaves every rule anchor path-valid and symbol-stale while both gates stay green; on a symbol move, `rg` the moved symbol names over `.agents/skills/<pkg>-best-practices/rules/`, not just the old path."
tags: [skills-build, skills-check, reference-anchor, best-practices, symbol-move, refactor, blast-radius]
confirmed: 2026-12-15
---

# Why

A rule's `Reference:` line grounds the rule in source as `` `packages/<pkg>/lib/<file>.ts <symbol>` ``. The validator never reads the symbol: a worker who checks "does every cited path still resolve?" (the literal gate semantics) concludes nothing needs editing, the gates agree, and the compiled skill ships anchors naming a file that no longer holds the symbol — a dangling cross-reference no guard reports. The worker-side rule ("every citing rule still reads true or is edited in the same unit") is only as good as the probe behind it, and a path-existence probe cannot see a symbol move.

# Evidence

- `scripts/skills-build.ts` (`validateSkill`, Reference check): `for (const m of line.matchAll(/`([^`]+)`/g)) paths.push(m[1]!.split(/\s+/)[0]!);` then `fileExistsSync(path.resolve(projectRoot, cited))` per entry — the first token only; the symbol after the path is dropped before validation.
- `vp run skills-check` recomputes the compiled `AGENTS.md` and byte-compares it (freshness); it inherits the same path-only Reference check, so a symbol-stale anchor passes both `vp run skills-build <skill>` and `vp run lint`.
- 2026-12-15, moving `process`, `UNITLESS_PROPERTIES`, `CONDITIONAL_AT_RULES` out of `packages/css/lib/css.ts` and `adoptElementRules` out of `packages/css/lib/internal/sheet.ts` (both files kept): five rule anchors went symbol-stale with zero gate signal — `rules/css-global-selectors.md` and `rules/style-function-values.md` (`css.ts process`), `rules/css-at-rule-semantics.md` (`css.ts CONDITIONAL_AT_RULES`), `rules/css-value-semantics.md` (`css.ts UNITLESS_PROPERTIES`), `rules/ssrcss-adoption-id.md` (`internal/sheet.ts adoptElementRules`). Found only by `rg -n 'css\.ts process|css\.ts CONDITIONAL|css\.ts UNITLESS|sheet\.ts adoptElementRules' .agents/skills/css-best-practices/rules/`; retargeted through `rules/*.md`, then `vp run skills-build css-best-practices` (exit 0) regenerated the compiled artifact and `vp run lint` exited 0.
- Probe shape for any move: `rg -n '<old-file> <moved-symbol>' .agents/skills/<pkg>-best-practices/rules/` per moved symbol (the anchor is `path symbol`, one space), plus `rg -l '<old-file>' .agents/skills/<pkg>-best-practices/rules/` for deleted files — a deleted file is the only case the existing gate catches.

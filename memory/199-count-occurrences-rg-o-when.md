---
title: Count occurrences with rg -o when a DoD pins zero mentions on a single-line-bullet file
description: "`rg -c` counts matching LINES, and `packages/ui/AGENTS.md` gotchas are single-line bullets hundreds of words long, so a baseline of `1` can hide three occurrences on that line; a removal DoD phrased as "`rg -c` prints 0" is satisfied only when every occurrence on the line is gone, so probe `rg -n -o '<name>'` before writing the delta and list every clause that names the removed thing."
tags: [plans, dod, rg, ui, agents-md, removals, occurrences, line-count]
confirmed: 2026-12-13
---

# Why

A removal plan usually states its DoD as a line count (`rg -c '<name>' <file>` prints `0`, baseline `1`) and its delta as the one clause the author had in mind. On a file whose unit of prose is one very long line per bullet, the count says nothing about how many times the name occurs: the baseline `1` reads as "one mention" while the line may carry several, and a worker who edits only the clause the delta names leaves the other mentions in place and fails the DoD, or concludes the plan is broken. The same name tends to recur inside one bullet as a contrast ("no `keyBy` prop there", "carry no `keyBy` prop") that the delta author did not re-read after deciding the removal. When the removed thing no longer exists anywhere, those contrasts are void by the same reasoning that voided the named clause, so dropping them is in-contract, not scope expansion; record each extra clause in the tick note.

# Evidence

2026-12-04, `git show ac66f0c5^:packages/ui/AGENTS.md | rg -o 'keyBy'` (the tree before the `keyBy` removal commit) printed three, all on line 80, while `rg -c 'keyBy'` on the same text printed one (line 80, the `ForEach` gotcha bullet): the `` `keyBy?: "value"` `` clause the delta named, plus "no `keyBy` prop there" (Tabs sentence) and "carry no `keyBy` prop" (listbox-family sentence). After the three edits `rg -o 'keyBy' packages/ui/AGENTS.md` printed nothing (`rg -c` printed nothing too, exit 1: on zero matches `-c` omits the file rather than printing `0`, so a "prints 0" DoD is really a no-output check) and `rg -n -o 'Items key by value' packages/ui/AGENTS.md` printed line 80 once; `vp run lint` exit 0.

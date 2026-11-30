---
title: Write wrapper descriptions as YAML plain scalars for the --leads probe
description: "The plain-language prose probe's `--leads <pkg>` compares the wrapper's `description:` text as written (its norm strips only backticks and asterisks), so a quoted description or one containing `: ` / a leading YAML indicator either mismatches or breaks the frontmatter; put the opener's first sentence in the description unquoted and reword any opener whose first sentence needs quoting."
tags: [docs, sweep, probe, wrapper, description, frontmatter, yaml, leads]
confirmed: 2026-11-26
---

# Why

T4 of every sweep unit syncs each `docs/src/pages/**` wrapper's `description:` to its package doc's opener and gates on `--leads <pkg>` printing `LEADS mismatches=0`. A `description:` is a YAML scalar: a value containing `: ` or starting with an indicator (`@`, `!`, `&`, `*`, `[`, `{`, `|`, `>`, `#`, a quote) must be quoted to parse. The probe's `norm()` keeps quote characters, so the quoted form never equals the opener and the page reads `MISMATCH` forever. The only state that satisfies both the frontmatter parser and the probe is an unquoted plain scalar: the opener's first sentence with no `: `, no ` #`, and a plain leading letter. When an opener's first sentence does not fit, reword the opener (split it into two sentences and let a later sentence carry the colon list), then re-sync the description; never quote the description to make YAML happy.

# Evidence

2026-11-26, dom sweep: two rewritten openers had a colon list in their first sentence (`Animate content in and out with CSS classes: an enter class...` and `Give an attribute behavior instead of a value: on: and e:...`). Both were split so a later sentence carries the list, then the sync script (asserting `': ' not in desc`) wrote the descriptions; `python3 node_modules/.cache/prose-probe.py --leads dom` printed `LEADS mismatches=0` (from 27) and `yq -r '.description'` parsed all 27 wrappers, including one description carrying a bare `@hellajs/dom` mid-scalar. Probe source: `norm(t)` in the plan's prose probe is `re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', t)` then `re.sub(r'[`*]', '', t).strip()`; quotes survive.

---
title: Sync ui astro wrapper leads from the doc's first prose line by script
description: "The `--leads ui` probe compares the first `<p>...</p>` of each `docs/src/pages/ui/<name>.astro` page (regex `<p>([^<]*)</p>`, so the lead must contain no `<`) with the package doc's first prose line after `norm` strips backticks, link syntax, and asterisks; write the opener in the mdx (backticks allowed), derive every `<p>` by script, keep `description:` only on the four `.mdx` wrappers (cli, installation, theming, index) as unquoted plain scalars, and expect `plain-javascript.mdx` to have no wrapper at all."
tags: [docs, sweep, probe, leads, ui, wrapper, astro, mdx, opener, description]
confirmed: 2026-11-30
---

# Why

A ui sweep unit gates on `python3 <prose probe> --leads ui` printing `LEADS mismatches=0`, and the ui section has two wrapper shapes. The 59 component pages are `.astro`: their `const description` is site boilerplate that stays, and only the one-sentence `<p>` lead after the `<h1>` is the opener. The four config pages are `.mdx` wrappers whose `description:` is the opener's first sentence. Hand-syncing 63 leads invites two failures: an opener written with backticks (correct for the mdx, where identifiers must be backticked) looks different from a `<p>` typed without them, and a quoted `description:` never matches because the probe's `norm` keeps quote characters. A script that reads each doc's first prose line, applies the probe's own normalization, and writes the `<p>` body (asserting no `<` in the text) or the unquoted `description:` (asserting no `: `, no ` #`, no leading YAML indicator) reaches zero mismatches on the first run.

# Evidence

2026-11-30, ui docs sweep worktree: baseline `LEADS mismatches=63`; the sync script (first prose line per `packages/ui/docs/concepts/<name>.mdx` via the probe's `prose_lines` skip rules, `norm` = strip `[text](url)` to `text`, remove backticks and `*`) rewrote 59 `.astro` `<p>` leads and three `.mdx` descriptions; `docs/src/pages/ui/index.mdx` needed its quoted two-sentence description cut to the unquoted first sentence by hand because the package index lives at `packages/ui/docs/index.mdx`, outside the concepts glob; the rerun printed `LEADS mismatches=0`. `yq -r '.description'` parsed the three `.mdx` wrappers' frontmatter; the index wrapper's body made bare `yq` fail on the whole file, so its frontmatter was checked after slicing between the `---` lines. Probe source: `docs.get(f)` is the first `prose_lines` entry of the package doc; for ui concepts `same = p and norm(p.group(1)).rstrip('.') == o.rstrip('.')`; for the config pages `show()` compares `norm(desc)` with the first sentence split on `(?<=[.!?])\s`.

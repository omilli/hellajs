---
title: Sync ui astro wrapper leads from the doc's first prose line by script
description: "A leads check compares the first `<p>...</p>` of each `docs/src/pages/ui/<name>.astro` page (regex `<p>([^<]*)</p>`, so the lead must contain no `<`) with the package doc's first prose line after `norm` strips backticks, link syntax, and asterisks; write the opener in the mdx (backticks allowed), derive every `<p>` by script, keep `description:` only on the four `.mdx` pages (cli, installation, theming, index) as unquoted plain scalars holding the opener's first sentence, and expect `plain-javascript.mdx` to have no wrapper at all."
tags: [docs, sweep, probe, leads, ui, wrapper, astro, mdx, opener, description]
confirmed: 2026-12-13
---

# Why

A ui docs sweep gates its wrapper leads on a check printing `LEADS mismatches=0`, and the ui section has two wrapper shapes. The 59 component pages are `.astro`: their `const description` is site boilerplate that stays, and only the one-sentence `<p>` lead after the `<h1>` is the opener. The four config pages are `.mdx` wrappers whose `description:` is the opener's first sentence. Hand-syncing 63 leads invites two failures: an opener written with backticks (correct for the mdx, where identifiers must be backticked) looks different from a `<p>` typed without them, and a quoted `description:` never matches because the comparison keeps quote characters. A script that reads each doc's first prose line, applies the same normalization, and writes the `<p>` body (asserting no `<` in the text) or the unquoted `description:` (asserting no `: `, no ` #`, no leading YAML indicator) reaches zero mismatches on the first run.

# Evidence

2026-11-30: baseline `LEADS mismatches=63`; a sync script reading each doc's first prose line (`packages/ui/docs/concepts/<name>.mdx`; `norm` = strip `[text](url)` to `text`, remove backticks and `*`) rewrote 59 `.astro` `<p>` leads and three `.mdx` descriptions; `docs/src/pages/ui/index.mdx` needed its quoted two-sentence description cut to the unquoted first sentence by hand because the package index lives at `packages/ui/docs/index.mdx`, outside the concepts glob; the rerun printed `LEADS mismatches=0`. `yq -r '.description'` parses `cli.mdx`, `installation.mdx`, and `theming.mdx`; `index.mdx` is site-authored (no package-doc import, full body prose), and that body makes bare `yq` fail on the whole file (`yaml: line 14, column 23: mapping values are not allowed in this context`), so slice between the `---` lines first. The `--leads ui` probe and the sync script were scratch files and are no longer in the tree (2026-12-13: absent from the main tree, the worktrees, and git history); re-create the check from the rules here: the opener is the doc's first prose line (skip fences, blank lines, headings, tables, list items, imports, and tags); a ui concept page matches when `norm(<p> body).rstrip('.') == norm(opener).rstrip('.')`; a config page matches when its raw `description:` value equals the opener's first sentence, split on `(?<=[.!?])\s`. Re-implemented on 2026-12-13, this prints `LEADS astro=59 mdx=4 mismatches=0 []`:

```bash
python3 -c '
import glob, os, re
norm = lambda s: re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s).replace("`", "").replace("*", "").strip()
def lead(t):  # first prose line: skip fences, blanks, headings, tables, lists, imports, tags
    fence = False
    for l in t.splitlines():
        s = l.strip()
        if s.startswith("```"): fence = not fence; continue
        if fence or not s or s.startswith(("#", "|", "-", "*", "import ", "<")): continue
        return s
page = lambda n: "docs/src/pages/ui/" + n
doc = lambda n: "packages/ui/docs/index.mdx" if n == "index" else "packages/ui/docs/concepts/" + n + ".mdx"
astro = [os.path.basename(f)[:-6] for f in glob.glob("docs/src/pages/ui/*.astro")]
mdx = [os.path.basename(f)[:-4] for f in glob.glob("docs/src/pages/ui/*.mdx")]
a_bad = [n for n in astro if norm(re.search(r"<p>([^<]*)</p>", open(page(n) + ".astro").read()).group(1)).rstrip(".") != norm(lead(open(doc(n)).read())).rstrip(".")]
m_bad = [n for n in mdx if re.search(r"^description: (.*)$", open(page(n) + ".mdx").read(), re.M).group(1).rstrip(".") != re.split(r"(?<=[.!?])\s", norm(lead(open(doc(n)).read())))[0].rstrip(".")]
print("LEADS astro=%d mdx=%d mismatches=%d" % (len(astro), len(mdx), len(a_bad) + len(m_bad)), a_bad + m_bad)
'
```

Later `<p>`s inside `<Component>` slots sit after the lead, so the first-match regex still lands on it. Openers may carry backticks (four component docs on 2026-12-13, e.g. `button`) and their `<p>` leads drop them. Standing rule: `.agents/skills/docs-writer/SKILL.md` §Revising an existing page (sync the wrapper lead with the new opener in the same pass: `description:` in a `.mdx` wrapper, the `<p>` lead in a ui `.astro` page); page contract: `guides/docs.md` §Website Wrapper Pages (UI-section page: `<h1>{Name}</h1>` plus a one-sentence `<p>` description).

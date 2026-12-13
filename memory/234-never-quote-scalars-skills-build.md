---
title: Never quote scalars in skills-build frontmatter; use block scalars for colon-space values
description: "scripts/skills-build.ts parseFrontmatter never strips YAML quotes, so any quoted scalar (title, impact, SKILL.md name) keeps its quote chars and fails validateSkill; leave scalars unquoted and use a > or >- block scalar (or reword) for colon-space values so they also remain valid YAML."
tags: [skills-build, frontmatter, best-practices-skills, rules, yaml, validation]
confirmed: 2026-12-13
---
# Why

`parseFrontmatter` in `scripts/skills-build.ts` is a minimal regex parser (`^([A-Za-z][\w-]*):\s*(.*)$`) that supports folded/literal block scalars (`>`, `>-`, `|`, `|-`, joining trimmed indented continuation lines with `" "`) and otherwise stores `data.set(key, value.trim())` with no YAML quote-stripping. Any single-line YAML-quoted scalar in a `*-best-practices` rule file or `SKILL.md` retains its literal quote characters in the parsed value and fails `validateSkill`'s exact-string checks:

- `title: "A: B"`, `title: 'A: B'`, or even colon-free `title: "Plain title"` fails `h2s[0] !== \`## ${title}\`` with the misleading error `expected exactly one H2 equal to the title`.
- `impact: "LOW"` fails `IMPACT_LEVELS.has(impact)` (`impact ""LOW"" not in {CRITICAL, HIGH, MEDIUM, LOW}`).
- `SKILL.md` `name: "pkg-best-practices"` fails folder-name equality and `SKILL_NAME_RE`.

Colons themselves are not rejected by `skills-build`:

- Bare colons without a trailing space (such as `:host`, `:param?`, `client:only`, `client:*`) are valid unquoted YAML and pass both `validateSkill` and strict YAML parsers (`yq`).
- Unquoted `: ` (colon + space) passes `parseFrontmatter`'s greedy `(.*)` capture and validates clean under `skills-build`, but is invalid YAML (`yq --front-matter=extract` rejects it with `mapping values are not allowed in this context`).
- When a frontmatter value needs `: ` and must remain valid YAML without quote characters, use a folded block scalar (`>` or `>-` with indented content on the next line, as `SKILL.md` `description: >` already does) or reword without `: `. Both `validateSkill` and `compileSkill` fold `title: >-` cleanly to the unquoted string for H2 matching, TOC entries, and `### n.m` headings.

# Evidence

- Source: `scripts/skills-build.ts` `parseFrontmatter` (regex `^([A-Za-z][\w-]*):\s*(.*)$`; `>`/`>-`/`|`/`|-` block-scalar fold branch; `data.set(key, value.trim())` with no quote stripping), `validateSkill` (`h2s[0] !== \`## ${title}\``, `IMPACT_LEVELS.has(impact)`, `name !== sources.name`), and `compileSkill` (`ruleTitle` via `parseFrontmatter`). `scripts/skills-check.ts` imports `validateSkill` and `compileSkill` directly and uses no separate frontmatter parser.
- Direct `validateSkill`/`compileSkill` probes via `node --input-type=module` against `scripts/skills-build.ts`:
  - `title: "Plain title"`, `title: "A: B"`, and `title: 'A: B'` with matching unquoted H2s each fail with `expected exactly one H2 equal to the title`.
  - `impact: "LOW"` fails with `impact ""LOW"" not in {CRITICAL, HIGH, MEDIUM, LOW}`; `SKILL.md` `name: "test-best-practices"` fails both name checks.
  - `title: A: B` (unquoted `: `), `title: >-\n  A: B`, `title: >\n  A: B`, and `title: Scope :host rules` all pass `validateSkill` (`[]`), and `compileSkill` emits `  - 1.1 A: B (\`foo-bar\`)` and `### 1.1 A: B` for `title: >-`.
- Corpus and YAML-parser checks across `.agents/skills/*-best-practices/rules/*.md` (238 non-`_` rule files, 13 skills):
  - `listSkills`/`loadSkill`/`validateSkill` returns 0 problems across all 13 skills with 16 rule titles containing colons (4 bare colons such as `.agents/skills/css-best-practices/rules/vars-shadow-root.md` `:host`, plus 12 unquoted `: ` titles such as `.agents/skills/dom-best-practices/rules/err-onerror-global.md` and `.agents/skills/compiler-best-practices/rules/target-pick-by-environment.md`).
  - `yq --front-matter=extract '.'` exits 0 on bare-colon titles (`vars-shadow-root.md`) and on `title: >-\n  ...` folded scalars, and exits 1 (`mapping values are not allowed in this context`) on 15 rule files carrying unquoted `: ` (12 in `title`, 3 in `impactDescription`).

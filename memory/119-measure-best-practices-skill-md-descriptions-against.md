---
title: Measure best-practices SKILL.md descriptions against the 1024 cap before the skills-build gate
description: "A comprehensive trigger description drafts at ~1200 chars while siblings run 846-1023 (12 of 13 in 953-1023) against the hard 1024 cap - count the string length before running vp run skills-build, not after it reds."
tags: [skills-build, best-practices-skills, SKILL.md, frontmatter, description]
confirmed: 2026-12-13
---

# Why

The `*-best-practices` SKILL.md frontmatter `description` is the skill's trigger and is hard-capped at 1024 chars by `skills-build` validation (also run by `skills-check`). The natural first draft - export names, when-to-apply, misuse surfaces, and the full "Use ONLY for" gate chain - runs well past the cap, while the delivered siblings press against the ceiling (846-1023 chars; 12 of 13 in 953-1023). Eyeball-trimming undershoots twice; measuring the string length before writing lands under the cap in one pass. Squeeze the gate chain and the misuse-surface list first - they compress hardest.

# Evidence

`scripts/skills-build.ts` `validateSkill` (`description.length > 1024` -> `"${skillRel}: description is ${description.length} chars, max 1024"`), also invoked by `scripts/skills-check.ts`. All 13 `.agents/skills/*-best-practices/SKILL.md` description lengths measured via `scripts/skills-build.ts` `listSkills`/`loadSkill`/`parseFrontmatter` (2026-12-13): 846 (`core`) through 1023 (`vite`), with 12 of 13 in 953-1023 (`dom` 953, `astro` 957, `css` 994, `ui` 999, `store` 1015, `headless` 1016, `rollup` 1017, `resource` 1019, `router` 1019, `compiler` 1020, `ssr` 1022, `vite` 1023). The rollup skill's description red the gate at 1233 and again at 1186 before a measured rewrite landed at 1017 (2026-11-05, unchanged).

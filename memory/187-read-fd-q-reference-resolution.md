---
title: Read fd -q Reference resolution by exit status, with -H for .agents paths and -I for dist artifacts
description: "`fd --full-path -q \"<path>$\"` is quiet mode (exit 0 when found, empty stdout always), skips hidden dirs like .agents/ without -H, and skips gitignored dist/ outputs without -I - judge resolution by the exit code and pass both flags, or a resolving Reference path reads as PATH-MISSING."
tags: [fd, quiet, exit-status, hidden, no-ignore, reference, skills-build, skills-check, probe, existsSync, fileExistsSync]
confirmed: 2026-12-13
---

# Why

Skill-rule `Reference:` lines are checked with an `fd --full-path -q "<path>$"` lookup. Three properties of that invocation produce false PATH-MISSING readings when it is judged by stdout: `-q` is `--quiet`, so a hit prints nothing; fd ignores hidden directories by default, so every `.agents/skills/<name>` directory Reference misses without `--hidden`; and fd honors `.gitignore`, so a Reference to a built artifact under `dist/` misses without `--no-ignore` even when the file exists. `scripts/skills-build.ts` `validateSkill` (also invoked by `scripts/skills-check.ts`) resolves Reference paths with `fileExistsSync(path.resolve(projectRoot, cited))` (`scripts/utils/fs.ts`, wrapping `node:fs` `existsSync`), which has none of those filters - so fd's verdict and the gate's verdict disagree exactly on those three path kinds. A Reference to a gitignored `dist/` artifact therefore passes the gate only after the owning package is bundled.

# Evidence

- `fd --help` (2026-12-02): `-I, --no-ignore`, `-q, --quiet`, and the hidden-directory default (`--no-ignore --hidden` shown as the way to include everything).
- Observed 2026-12-02 while resolving a plugin skill's Reference lines: `fd --full-path -q 'plugins/vite/index.mjs$' .` with a stdout-non-empty check reported PATH-MISSING for every path; the same command judged by exit code reported OK for tracked paths; `.agents/skills/compiler-best-practices` reported PATH-MISSING until `-H` was added; `packages/headless/dist/avatar.js` (`.gitignore:13` `dist`) reported PATH-MISSING until `-I` was added, while `vp run skills-build` passed on the same line because the artifact was built.
- `scripts/skills-build.ts` (`validateSkill`) checks every backticked `Reference:` path via `fileExistsSync(path.resolve(projectRoot, cited))`, where `scripts/utils/fs.ts` (`fileExistsSync`) delegates directly to `node:fs` `existsSync`; `scripts/skills-check.ts` calls `validateSkill` from `./skills-build.ts`.
- Verified 2026-12-13: `fd --full-path -q 'plugins/vite/index.mjs$' .` exits 0 with empty stdout; `.agents/skills/compiler-best-practices` (cited by `.agents/skills/vite-best-practices/rules/bound-transform-semantics-are-compiler-owned.md`) exits 1 without `-H` and 0 with `-H`; `packages/headless/dist/avatar.js` (`.gitignore:13` `dist`, cited by `.agents/skills/vite-best-practices/rules/res-declare-runtime-packages.md` and `res-bare-specifiers-no-alias.md`) exits 1 without `-I` and 0 with `-I`; `node ./scripts/skills-check.ts` passes (`checked 13 skill(s), 209 rule file(s), 209 blocks (0 findings)`).
- Working form: `fd -I -H --full-path -q "<path>$" .` judged by exit status, then `rg -w -q "<symbol>" <file>` for the symbol token.

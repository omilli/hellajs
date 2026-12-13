---
title: "Trap the scratch-file cleanup in a set -e probe script: a no-match rg exits 1 before the rm line"
description: "Under set -euo pipefail a scratch probe file written into a package's lib/ (for a tsc typecheck) stays behind when the pipeline that follows it ends in rg finding nothing - rg exits 1, pipefail fails the pipeline, set -e aborts the script before rm; install trap 'rm -f <probe>' EXIT before writing."
tags: [probe, scratch-file, set-e, pipefail, rg, tsc, cleanup, lib, trap, bundle]
confirmed: 2026-12-13
---

# Why

A throwaway type probe for a plan's type premise (the `plan` skill's §Phase 3 rule 3, "Type premises get a probe": a scratch `.tsx` under the package's `lib/` so the package tsconfig includes it - `packages/headless/tsconfig.json` lists `./lib/**/*.tsx` - then `tsc --noEmit -p packages/<pkg>/tsconfig.json`, deleted after) is run as one bash call that writes the file, runs tsc piped into `rg <probe-name>` to surface only the probe's diagnostics, and removes the file last. A clean probe prints NO diagnostic lines, so `rg` exits 1; under `set -euo pipefail` that exit fails the pipeline and aborts the script before the `rm` runs. The scratch file then survives into the next `tsc` run (which still exits 0, so the leftover looks like a clean baseline), into `git status` as an untracked file inside `lib/` (not gitignored), and into the next bundle: `scripts/bundle/esbuild-build.ts` scans every `lib/**/*.tsx` and `scripts/bundle/cache.ts` fingerprints every `.ts`/`.tsx` under `lib/`. The `dead-exports` and `visibility` guards do NOT see a `.tsx` probe - `scripts/dead-exports.ts` `collectDeclFiles` collects `lib/` by the exact extname `.ts` through `walkFiles` (`scripts/utils/fs.ts`), and `scripts/type-visibility.ts` `findTypeFiles` reads only `lib/types/*.d.ts` - so a clean-looking guard run proves nothing about the leftover (a `.ts` probe would enter the `dead-exports` scan set).

# Evidence

2026-12-02: `packages/headless/lib/__probe.tsx` (a `<Toggle.Root disabled={() => locked()}>` typecheck probe - `Toggle.Root` is the `toggle()` factory's Root in `packages/headless/lib/press.tsx`, and `disabled` is `HellaPrimitive<boolean>` via `ButtonHTMLAttributes` in `packages/dom/lib/types/attributes.d.ts`) survived its own `rm` because the preceding `tsc ... | rg '__probe' | head` returned rg's 1 under `set -euo pipefail`; the follow-up `ls` showed the file still present and the second tsc run compiled WITH it (exit 0). Removing it by hand restored the baseline.

2026-12-13 re-verified against the mechanism and the tree: `bash -c 'set -euo pipefail; printf "irrelevant TS2322 line\n" | rg "__probe" | head; echo AFTER'` printed nothing and exited 1 (`AFTER` never reached); the same script without `pipefail` printed `AFTER` and exited 0 (`head` masks rg's status); `rg` alone exits 1 on no match. `git check-ignore packages/headless/lib/__probe.tsx` exits 1 (not ignored, so it surfaces untracked). The probe ritual still stands in `.agents/skills/plan/SKILL.md` §Phase 3 rule 3 ("throwaway `tsc` probe ... deleted after"), so the hazard is live on every type-premise contract.

Correct shape: `trap 'rm -f packages/headless/lib/__probe.tsx' EXIT` before the heredoc that writes the file, so every exit path - including the no-match filter - cleans up; alternatively run tsc to a log file, check its own exit code, then `rg` the log (the global agent config's §Shell & tool economy rule, "never read `$?` after a pipe").

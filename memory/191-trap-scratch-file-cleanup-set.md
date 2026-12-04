---
title: "Trap the scratch-file cleanup in a set -e probe script: a no-match rg exits 1 before the rm line"
description: "Under set -euo pipefail a scratch probe file written into a package's lib/ (for a tsc typecheck) stays behind when the pipeline that follows it ends in rg finding nothing - rg exits 1, pipefail fails the pipeline, set -e aborts the script before rm; install trap 'rm -f <probe>' EXIT before writing."
tags: [probe, scratch-file, set-e, pipefail, rg, tsc, cleanup, lib]
confirmed: 2026-12-02
---

# Why

A throwaway type probe for a plan's type premise (`guides/code.md`-style: a scratch `.tsx` under the package's `lib/` so the package tsconfig includes it, then `tsc --noEmit -p packages/<pkg>/tsconfig.json`) is run as one bash call that writes the file, runs tsc piped into `rg <probe-name>` to surface only the probe's diagnostics, and removes the file last. A clean probe prints NO diagnostic lines, so `rg` exits 1; under `set -euo pipefail` that exit fails the pipeline and aborts the script before the `rm` runs. The scratch file then survives into the next `tsc` run (which still exits 0, so the leftover looks like a clean baseline) and into `git status` as an untracked file inside `lib/` - the exact tree the bundle and the `dead-exports`/`visibility` guards read.

# Evidence

2026-12-02: `packages/headless/lib/__probe.tsx` (a `<Toggle.Root disabled={() => locked()}>` typecheck probe) survived its own `rm` because the preceding `tsc ... | rg '__probe' | head` returned rg's 1 under `set -euo pipefail`; the follow-up `ls` showed the file still present and the second tsc run compiled WITH it (exit 0). Removing it by hand restored the baseline. Correct shape: `trap 'rm -f packages/headless/lib/__probe.tsx' EXIT` before the heredoc that writes the file, so every exit path - including the no-match filter - cleans up; alternatively run tsc to a log file, check its own exit code, then `rg` the log (the global config's "never read `$?` after a pipe" rule).

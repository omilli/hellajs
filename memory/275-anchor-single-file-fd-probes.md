---
title: "Anchor single-file fd probes: the pattern is an unanchored regex"
description: "fd applies its pattern as a regular expression anywhere in the path, so `fd suspense.test.tsx packages/dom/tests` also lists `hydrate-suspense.test.tsx`; a DoD probe worded `fd <file> <dir>` prints the file (baseline: nothing) carries a false baseline and an ambiguous post-state. Probe one exact file with `fd '^<file>$' <dir>` or `fd --glob <file> <dir>` (both verified), never the bare name."
tags: [fd, probes, dod, file-lookup, discovery, tests, contracts]
confirmed: 2026-12-16
---

# Why

`fd` treats its pattern as a regular expression matched against the path, unanchored by default, so a shorter file name matches every longer name that contains it. A check worded as "`fd <file> <dir>` prints the file (baseline: nothing)" is wrong on both ends: before the edit the longer sibling file already prints, and after it two lines print, with nothing in the output (and nothing in the exit status, which is 0 with or without matches) saying which line is the new file. A worker re-taking the baseline therefore reads output where the contract promised none and has to guess whether the premise drifted. `--fixed-strings` is no fix: it is documented as a substring comparison too. Anchor the pattern (`^<file>$`) or use `--glob` with the bare name, which matches the exact file name.

# Evidence

fd 10.4.2, `fd --help`: the search pattern "is either a regular expression (default) or a glob pattern"; `--fixed-strings` "also performs substring comparison. If you want to match on an exact filename, consider using '--glob'"; there is no `--exact` flag (`fd --exact` errors: "unexpected argument"). Run 2026-12-16 in a `packages/dom/tests` holding `hydrate-suspense.test.tsx`: `fd suspense.test.tsx packages/dom/tests` printed `packages/dom/tests/hydrate-suspense.test.tsx` before any `suspense.test.tsx` existed, and both files after one was created; `fd -F suspense.test.tsx packages/dom/tests` printed both as well; `fd '^suspense\.test\.tsx$' packages/dom/tests` and `fd --glob suspense.test.tsx packages/dom/tests` each printed only `packages/dom/tests/suspense.test.tsx`.

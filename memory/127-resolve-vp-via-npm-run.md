---
title: Resolve vp via npm run or node_modules bin in agent shells
description: Bare `vp` is not on PATH in agent shells; invoke scripts as `npm run <name>` (or `./node_modules/.bin/vp`) instead.
tags: [scripts, tooling, shell]
confirmed: 2026-12-13
---

# Why

Root AGENTS.md (§Core rules, §Scripts) names `vp run <name>` as the canonical
invocation, but agent shells get no global `vp` install (`vite-plus` is a local
`devDependency` in `package.json`): the bare command fails with `vp: command not found`
after the harness has already loaded AGENTS.md, costing a round-trip per session that
trusts it.

# Evidence

`vp run lint:structure` → `/bin/bash: line 1: vp: command not found` (exit 127,
2026-12-13); `npm run --silent lint:structure`, `./node_modules/.bin/vp run lint:structure`,
and `./node_modules/.bin/vp check` (0 errors) all exited 0 immediately after in the same
shell. `package.json` installs `vite-plus` locally (`./node_modules/.bin/vp` symlink);
`scripts/AGENTS.md` notes the same PATH absence.

---
title: Prefix sort and comm with LC_ALL=C under uutils coreutils
description: "On this machine `sort` and `comm` are uutils coreutils 0.10.0; under the default en_US.UTF-8 locale `sort` orders by locale collation while `comm` validates byte order, so a `sort | comm` set-difference probe exits 1 with `file 1 is not in sorted order` and prints both inputs after the error — prefix BOTH stages with `LC_ALL=C`."
tags: [shell, uutils, coreutils, sort, comm, locale, LC_ALL, set-difference]
confirmed: 2026-12-15
---
# Why

File-list comparisons (`fd`/`rg` output piped through `sort` into `comm -23` / `comm -13`,
the standard "listed-but-missing" and "unlisted" probe over a docs file map) reject their
own input under the default locale: the two stages disagree on collation, not on the data.
`comm` reports `file 1 is not in sorted order`, continues in line-by-line comparison mode,
prints every input line after the error messages, and exits 1 — so the probe's output reads
as a result while being noise, and a `set -e` or `&&` chain after it aborts. `sort --version`
and `comm --version` naming the same uutils build does not rule this out; the fix is the
locale, not the tool pairing.

# Evidence

2026-12-15, `sort --version` and `comm --version` both print `uutils coreutils) 0.10.0`
(`/usr/bin/sort`, `/usr/bin/comm`), `LANG=en_US.UTF-8`.
`printf '%s\n' 'bind-props.test.tsx' 'bundle.test.ts' 'a-x.ts' 'ab.ts' | sort | comm -23 - /dev/null`
printed `comm: file 1 is not in sorted order`, then `ab.ts`, `a-x.ts`, `bind-props.test.tsx`,
`bundle.test.ts`, then `comm: input is not in sorted order`, exit status 1. The same pipeline
with `LC_ALL=C` on both `sort` and `comm` printed `a-x.ts`, `ab.ts`, `bind-props.test.tsx`,
`bundle.test.ts` and exited 0.

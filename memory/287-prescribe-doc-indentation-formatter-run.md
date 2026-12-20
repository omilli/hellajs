---
title: Prescribe doc indentation from a formatter run on a scratch copy, not from the brace line
description: "oxfmt (`vp fmt` on a scratch copy) moves an expression-bodied arrow's call onto its own line when the call's object argument expands (`(todo) =>` newline `fetch(url, {`, members +2 from the `fetch` line, closer at its column); a nit fixed by indenting only the member lines under the original arrow line yields a shape the formatter never produces, and the formatter's shape costs one more line, which a 30-line block cap has to budget."
tags: [docs, oxfmt, indentation, arrow-body, examples, block-length, audit, nit]
confirmed: 2026-12-20
---
# Why

A docs audit reads fetch-option members indented +2 from the line holding the opening brace (`(todo) => fetch('/api/todos', {` at two spaces, members at four) as misaligned only by comparison with the formatter's layout. The formatter reaches that layout by moving the arrow body to its own line, not by indenting the members further. A contract that prescribes "+2 on the member lines" alone lands the members two levels under a brace line at one level, with the closing `})` back at one level: no rule and no formatter produces that shape. Before prescribing an indent, run the formatter on a scratch copy of the block (`./node_modules/.bin/vp fmt <scratch .ts>` from the repo root; delete the scratch after, never format the mdx itself) and prescribe the layout it prints, or drop the nit; count the lines it adds against any block-length cap before choosing.

# Evidence

2026-12-20, `./node_modules/.bin/vp fmt` on a scratch `.ts` with the input `(todo: Omit<Todo, 'id'>) => fetch('/api/todos', {` (two spaces), members at four spaces, `}).then(...)` at two: output `(todo: Omit<Todo, "id">) =>` on its own line, `fetch("/api/todos", {` at four, members at six, `}).then(...)` at four; one line longer than the input. The bare `./node_modules/.bin/oxfmt --config vite.config.ts` refused the config ("JS functions cannot be represented as a serde_json::Value"), so `vp fmt` is the form that carries the repo config. `guides/docs.md` §Example Code Style breaks object literals with two or more members one member per line and states no indentation for a call's object argument; `vite.config.ts` `fmt.ignorePatterns` excludes `**/*.md` and `**/*.mdx`, so no gate formats doc fences.

---
title: Read a source-delegated toThrow cell from the source template, never from the test's string
description: "toThrow(\"…\") with a string matches by substring, so a test's expected message can be a strict prefix of the real throw; when a contract delegates an expected-message cell to whatever the source throws, the fence's placeholder is usually that prefix, so read the source's template and land the full text or the row cannot discriminate its input"
tags: [tests, to-throw, substring, expected-message, test-each, worker, contract, router]
confirmed: 2026-12-21
---

# Why

`expect(() => fn()).toThrow("…")` with a string passes on a substring, so an existing test's
expected message is evidence only that the throw *contains* that text. A task contract that
delegates a table cell to "whatever the source throws for this input" tends to quote, as its
placeholder, today's test string, which is that prefix rather than the throw. Landing the
placeholder verbatim yields a `test.each` row that cannot discriminate its input (every invalid
input of the same kind contains the same prefix), and a later change that lengthens the message
slides past the row unnoticed. Read the source's throw template instead: a `typeof`-interpolated
suffix makes each invalid input's message distinct (`null`, `undefined`, `string`, `object`,
`number`), and the row carries that full text so a changed suffix fails the row loudly.

# Evidence

2026-12-21, `packages/router/lib/router.ts` `router()`:
`` `[router] router: config must be an object, received ${isNull(config) ? "null" : typeof config}` ``
(`isNull` from `packages/core/lib/internal/utils.ts`);
`packages/router/lib/navigate.ts` `navigate()` uses the same shape for
`[router] navigate: path must be a string, received …`. For `[]` the throw reads
`… received object` (`typeof []`), while the pre-existing test expected only
`[router] router: config must be an object` and passed. The `test.each` row
`[[], "[router] router: config must be an object, received object"]` passed under
`NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/router/tests/validation.test.ts --reporter=verbose`
(title rendered `throws when config is []`), and `vp run coverage router` printed
`Tests 278 passed (278)`.

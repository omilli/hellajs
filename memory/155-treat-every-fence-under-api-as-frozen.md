---
title: Treat every fence under ## API as frozen when a sweep unit gates on the API identity probe
description: "The plain-language overhaul's API identity probe (python3 api-identity.py <pkg>) byte-compares every fenced block and table row from `## API` to the next `## `, so a multi-method `###` example fence counts too; fixing an example bug inside `## API` flips `changed=1` and must route to plan instead."
tags: [docs, sweep, probe, api-identity, api-section, examples]
confirmed: 2026-11-26
---

# Why

Each sweep unit's T3 task carries two DoDs that read narrower than the probe they cite: "`## API` signature fences and prop tables byte-identical to HEAD" and "API identity probe prints `changed=0`". The probe is the contract: `api_part()` slices from `^## API` to the next `## ` and keeps every fence line and table row in that slice, whatever the fence contains. A multi-method export's `### <method>` sections live under `## API` by the guide's template, so their runnable example fences are frozen as well. An accuracy fix inside one of them (a `js` example stringifying a signal instead of calling it) passes every prose rule, then fails the identity DoD with `API-BLOCKS-CHANGED <file>` and `changed=1`. The worker cannot tick around it and must not edit the probe: revert the edit and route the example fix to `plan` as a scope-expanding finding.

# Evidence

2026-11-26, `packages/dom/docs/api/registry.mdx`: changing one line of the `### addEffect` example fence (`` `Count: ${count}` `` to `` `Count: ${count()}` ``) turned `python3 node_modules/.cache/api-identity.py dom` from `API identity files=27 changed=0` to `API-BLOCKS-CHANGED packages/dom/docs/api/registry.mdx` / `changed=1`; reverting the line restored `changed=0`. Prose under `## API` (parameter bullets, method descriptions) is not in the identity set: editing those bullets in `api/{mount,hydrate,foreach}.mdx` kept `changed=0`.

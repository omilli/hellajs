---
title: Wrap Lazy in a host element inside a ForEach use callback
description: "A ForEach use callback that returns <Lazy .../> directly throws [dom] ForEach: use must return a single element at mount: Lazy(props) returns an isDynamic function that appends its own anchor and returns nothing, so the item build resolves to a fragment. Return <div><Lazy .../></div> (any one host element) and the list mounts and resolves per item."
tags: [dom, ForEach, Lazy, single-root, dynamic, docs, runtime]
confirmed: 2026-12-01
---

# Why

`ForEach` rejects any `use` result that is not exactly one node (`packages/dom/lib/ForEach.ts`: `if (resolved.nodeType === Node.DOCUMENT_FRAGMENT_NODE) throw new Error("[dom] ForEach: use must return a single element")` at the hydrate-adopt, fresh-build, and keyed-reuse paths). `Lazy(props)` (`packages/dom/lib/Lazy.ts`) is not an element: it returns a function flagged `isDynamic = true` whose body appends its own text-node anchor to the parent and inserts `loading`/content before it, returning `undefined`. Passing `<Lazy>` straight back from `use` therefore fails the single-root check on the first render. The composed pattern works when each item wraps its `Lazy` in one carrying element. The same applies to `<Portal>` at item position.

# Evidence

2026-12-01, scratch probe under happy-dom (`packages/dom/tests/__dbg.test.ts`, deleted after) with `signal([{ id: 1 }, { id: 2 }])` and resolved loaders: `use={(item) => (<Lazy loader={...} loading={<li>loading</li>} />)}` THREW `[dom] ForEach: use must return a single element`; the same tree with `use={(item) => (<li><Lazy .../></li>)}` mounted to `<ul><li><span>loading</span></li><li><span>loading</span></li></ul>` and resolved to `<ul><li><li id="i1">Item 1</li></li><li><li id="i2">Item 2</li></li></ul>`. Source read the same day: `lib/ForEach.ts` lines 168/229/285 (the three single-element checks) and `lib/Lazy.ts` (`const fn = ((parent: Element) => { ... if (!hctx) parent.appendChild(anchor); ... }) as JSX.Element; fn.isDynamic = true;`). `packages/dom/docs/api/lazy.mdx` "In Lists" was corrected to the host-element form on that evidence.

---
title: "Treat get(i) on a collection as a positional read: push, pop, and splice re-run every reader that reaches a field through it"
description: "A reader written as col.get(0)!.field() subscribes to the collection's structural version before the element's field signal, so push, pop, and splice re-run it even when that field's value never changed; only a reader that holds the element store in a variable and reads the field off it stays asleep through a structural write. Doc tables and example comments that say a field's readers sleep through push/pop/splice are false for every get(i)-shaped reader."
tags: [core, signalArray, signalMap, signalSet, store, collections, get, positional read, push, wake, effect, docs, comments]
confirmed: 2026-12-21
---

# Why

A collection example almost always reads a field through the position: `todos.get(0)!.completed()`. That call is two reads: the container's structural version first, then the element node at that position. The version read is what makes `push`, `pop`, and `splice` correct for a reader of `get(0)` itself and for a `length()` reader, and it is taken by the field reader too, so a structural write re-runs that effect with the same field value. The element store at a surviving position is reused across the write (the same object before and after `push`), so the wake is never a replaced element; a reader that captured the element store (`const first = todos.get(0); first.completed()`) reads only the field signal and stays asleep.

Ignored, a "Which reads wake" table puts "stay asleep" in the structural-write row for field readers, and an example comment blames a silent push line on "the first element's fields did not change" when the push alone re-runs the reader. The fix is in the text, not the runtime: state the positional contract, and when an example must show a field reader asleep through a structural write, have it hold the element store.

# Evidence

- `packages/core/lib/signalArray.ts` `container.get`: `version(); const node = nodes[i]; return node ? node() : undefined;` - the version read precedes the element read. `packages/store/lib/internal/deep.ts` `installCollection` builds the container through `signalArray(value, hooks)` / `signalMap(value, hooks)` / `signalSet(value, { wrap })` and adds no read of its own, so what a store collection's `get(i)` subscribes to is core's.
- Node probe 2026-12-21 against built `packages/core/dist` and `packages/store/dist` (`@hellajs/core` `effect`/`flush`, `@hellajs/store` `store`, one `store({ todos: [{ id: 1, text: 'a', completed: false }] })` per case, four effects recording `get(0)?.text()`, `held.text()` on a captured element store, `get(0)`, and `length()`, then `write(s); flush()`):
  - `get(0).text('x')`, `set(0, { text: 'y' })`, and a whole-array write of the same length woke `["field(held element store .text)","field(via get(0).text)"]` only.
  - `push({ id: 2, ... })`, `pop()`, and `splice(0, 1)` each woke `["field(via get(0).text)","get(0)","length()"]`; the held-element field reader stayed asleep. `get(0) === held` held `true` after `push` and `false` after `pop`/`splice` (position 0 gone).
- Each block confirmed as its own program (verbatim `.mts` under gitignored `.cache/`, batch draining at program end): an effect over `todos.get(0)!.completed()` logs `false` on mount and `true` again after a `push` of a different element, with no field write in between.
- Documented in `packages/store/docs/concepts/state.mdx` `### Which Reads Wake` (row "Add or remove, `push`, `pop`, `splice`": wake when reached through `get(i)`; a reader holding the element store itself stays asleep) and `packages/store/docs/patterns/state.mdx` `### Deep Todo Lists`.

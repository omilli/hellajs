---
title: Expect a stored state that throws partway through persistStore hydration to leave the earlier keys applied and get saved back; only a parse failure keeps the whole initial state
description: "Hydration is one $update(deserialize(raw)) inside a try: the key loop writes in stored order and throws at the first bad key (a readonly key, a non-object value on a store key), the catch clears storage and reports through onError, and lastWritten stays unset so the write-through saves the partial state. A stored value that only fails to parse applies nothing. Any text pairing a clear with 'keeps the initial state' is false for the apply-failure case."
tags: [store, persistStore, hydration, corrupt state, $update, partial application, readonly, write-through, outdated state, docs, skill rules, comments]
confirmed: 2026-12-21
---

# Why

A reader told that corrupt stored state "clears storage and keeps the initial state" expects a clean store after `onError` fires. What they get is a store holding every stored key that came before the failing one, and that partial state is then written back to storage, so the original stored value is gone. A readonly key or a string landing on a nested-store key anywhere in the stored object triggers it; the keys ordered before it are applied, the ones after it are not.

The neighbouring cases are not failures at all: an outdated stored state (a key missing, or an extra key the store never declared) merges with no clear and no error, a changed primitive type applies silently, and a class instance stored as its JSON string comes back as that string. Only a value that fails to parse applies nothing, because the throw happens before the first key is written.

Ignored, a doc page, a best-practices rule, a lib header comment, or a package AGENTS.md one-liner states the clean-store contract, and a reader debugging a "corrupt" load looks for a reset that never happened.

# Evidence

- `packages/store/lib/persistStore.ts` `settle`: the `try` holds one `store.$update(deserialize(raw))` followed by `lastWritten = serialize(partialize(store.$snapshot()))`; the `catch` calls `adaptor.clear()` and `onError?.(error)` and leaves `lastWritten` unset, so the persist effect's next run finds `s !== lastWritten` and writes the store's current state.
- `packages/store/lib/internal/create.ts` `$update`: `while (i < len)` over `Object.entries(resolvedPartial)`, one key per iteration, throwing inside the loop (`[store] readonly key "..."`, `[store] $update: store key "..." requires an object value`, `[store] $update: unknown key "..."`); a throw at index `n` leaves keys `0..n-1` written.
- Node probe 2026-12-21 against built `packages/store/dist` with an in-memory `window.localStorage` stub, each case its own store and adaptor, read after a `setTimeout(0)` drain:
  - stored `{"theme":"dark","locked":"x"}` on `store({ theme: 'light', locked: 'init' }, { readonly: ['locked'] })` gives `{"theme":"dark","locked":"init"}`, one `onError` (`[store] readonly key "locked"`), one `clear()`, and storage holding `{"theme":"dark","locked":"init"}` afterwards.
  - stored `{"count":1,"user":"x"}` on `store({ count: 0, user: { name: 'init' } })` gives `{"count":1,"user":{"name":"init"}}`, one `onError`, one `clear()`, and the partial state written back.
  - stored `{"theme":"dark"}` on `store({ theme: 'light', fontSize: 12 })` gives `{"theme":"dark","fontSize":12}`, no error, no clear; stored `{"theme":"dark","legacy":true}` on `store({ theme: 'light' })` adds `legacy` with no error.
  - stored `{"count":"abc"}` on `store({ count: 0 })` gives `{"count":"abc"}` and stored `{"startedAt":"2024-01-01T00:00:00.000Z"}` on `store({ startedAt: new Date(2026, 0, 1) })` gives the string, both with no error and no clear.
- `packages/store/tests/persist.test.ts` "clears storage, keeps initial state, and fires onError when deserialize throws" pins the parse-failure case only (`theme()` stays `'light'`, `clear` once, `onError` once).
- Stated in `packages/store/docs/api/persiststore.mdx` `### Corrupt Stored State`, `### Readonly Keys Clear Storage`, `### Shape Changes`, and `packages/store/docs/concepts/state.mdx` `## Persistence`.

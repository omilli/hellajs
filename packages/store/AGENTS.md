<store-package>
Deeply reactive state over `@hellajs/core`. `store(initial)` walks a plain object and converts each property into a granular reactive primitive: primitives/arrays → signals, nested plain objects → nested stores, functions → preserved as-is. No proxies — store properties ARE the signals/stores, accessed directly.

## Files

| File | Role |
|---|---|
| `lib/index.ts` | Barrel — exports `store`, `persistStore`, `localStorageAdaptor`, `sessionStorageAdaptor`, re-exports types |
| `lib/store.ts` | Public `store()` overloads; all delegate to `createStore` |
| `lib/persistStore.ts` | `persistStore` — pure composition over `$snapshot`/`$update`, zero `createStore` coupling |
| `lib/localStorageAdaptor.ts` | `localStorageAdaptor(key)` — `StoreAdaptor` factory backed by `window.localStorage` |
| `lib/sessionStorageAdaptor.ts` | `sessionStorageAdaptor(key)` — `StoreAdaptor` factory backed by `window.sessionStorage` |
| `lib/internal/storage.ts` | `storageAdaptor` — shared `@internal` factory behind both adaptor factories; storage touched only inside the returned methods, never at factory time |
| `lib/internal/create.ts` | `createStore` factory: `$snapshot` computed over a keys signal, `$update` (incl. unknown-key materialization via the shared `materializeKey` closure), `$cleanup`, `$subscribe`, recursive init; `materializeKey`'s collection branch delegates to `installCollection` |
| `lib/internal/deep.ts` | `installCollection` (collection dispatch + container construction with threaded wrap/merge/equals hooks, container-level middleware wrapper, fail-closed readonly guard, `collectionMarker`), `convertElement` (local: plain object → element store, nested collection → `installCollection`, else raw), `plainify` (snapshot deep-plain pass), `cleanupMembers` (element-store teardown across array/Map/Set members + nested containers) |
| `lib/internal/draft.ts` | `deepClone` + `structurallyEqual` + `extractChanges` — used by the draft-mutator path and the `equals` `'structural'` leaf branch |
| `lib/internal/utils.ts` | `reservedKeys` Set, `isStore`, `isObjectOrFunction`, `applyUpdate`, `wrapWithMiddleware`, `defineStoreProperty` |
| `lib/types.d.ts` | `Store<T,R>` (its `$update` member carries the widening `<P>` overload + `Simplify`, both shaping returned refs), `Reactive<E>` + non-exported `WriteForm<U>` (collection-key mapping: reads give element stores, writes take raw/partial), `SettableKeyOf<T>` (non-exported, `$subscribe`-only) + `Simplify` (non-exported), `PartialDeep`, `Snapshot`, `StoreMiddleware`, `StoreEquals`, `StoreOptions`, `ReadonlyKeys`, `StoreAdaptor`, `PersistOptions`, `PersistHandle` |
| `lib/internal/core.ts` | Re-exports `signal`/`computed`/`effect`/`untracked`/`isFunction`/`isPlainObject`/`isObject`/`hasWindow`/`signalArray`/`signalMap`/`signalSet` + `Signal`/`CollectionOptions` types from core |

## `store()` overloads (`lib/store.ts`)

| Options | Return type |
|---|---|
| _none_ / `{ readonly?: false }` | `Store<T, never>` |
| `{ readonly: true }` | `Store<T, keyof T>` |
| `{ readonly: R }` | `Store<T, R[number]>` |
| `{ middleware }` | `Store<T, never>` |
| `{ readonly: R; middleware }` | `Store<T, R[number]>` |
| any of the above + `equals` | same as the base shape — `equals?: StoreEquals<T>` never changes the return type |

## Property mapping — `Store<T, R>` (`lib/types.d.ts`)

For each key `K` of `T` (R = set of readonly keys, default `never`):

| `T[K]` shape | Writable (`K ∉ R`) | Readonly (`K ∈ R`) |
|---|---|---|
| function | `T[K]` (preserved) | `T[K]` (preserved) |
| Array/Map/Set | `Reactive<T[K]>` (collection container; object elements as element stores) | `() => T[K]` |
| plain object | `Store<T[K]>` | `K ∈ R ? Store<T[K], keyof T[K]> : Store<T[K]>` |
| primitive | `Signal<T[K]>` | `() => T[K]` |

Plus built-ins: `$snapshot: () => Snapshot<T>` (composed nested stores unwrap to their data types), `$update: (PartialDeep<T> partial) => Store<Simplify<T & Omit<P, keyof T>>, R>` (widening) or `((draft: Snapshot<T>) => void) => Store<T, R>`, `$cleanup: () => void`, `$subscribe: <K extends SettableKeyOf<T>>(key: K, callback: (next: T[K], prev: T[K]) => void) => () => void`.

- **"plain object"** = a value `isPlainObject` returns true for (excludes arrays, `null`, functions, and class instances). `Date`/`Map`/`Set`/`RegExp`/custom instances fall into the primitive row → become a `Signal`, not a nested store.
- **`R` propagates into nested plain objects, not composed stores** — a plain-object key under `R` is typed `Store<T[K], keyof T[K]>`: each nested level derives its own full key set, so no name-collision false lockdown (the reverted design threaded the parent's `R` down verbatim, typing a nested key readonly merely for sharing a name with a top-level readonly key — near-guaranteed under `readonly: true`, where `R = keyof T`). Composed stores pass through with their own config: their data properties are function-typed and land in the function-preservation row regardless of `R`, matching adoption semantics at the runtime.

## `createStore` pipeline (`lib/internal/create.ts`)

Resolves: `readonlyAll = options.readonly === true`; `readonlyKeys = Array.isArray(options.readonly) ? options.readonly : []`; `middlewares = options.middleware`; `equalsOptions = options.equals`.

**$snapshot** — a `computed` defined non-writable as `result.$snapshot` (return type `Snapshot<T>`). Iterates `keysSignal()` (a `signal<string[]>`; init writes `Object.keys(result)` once, the update add-branch appends a fresh array per materialization), skips reserved keys, and for each key takes the FIRST matching branch: (1) `initial[key]` is a function AND the key is not settable (a preserved user function) → use the **original** `initial` value — the settable-keys registry is the discriminator, since under composition `initial`'s signal properties are functions too; (2) store value is a store (`isStore`) → delegate to `value.$snapshot()`, chaining computeds so the parent subscribes to the nested snapshot and through it to the full composed tree; (3) store value is a function → call `value()` and `plainify` the result (`lib/internal/deep.ts`): collection containers resolve to deep-plain arrays/Maps/Sets (element stores → `$snapshot()`, nested containers recurse, raw values pass); (4) anything else (externally replaced plain values) → mirror as-is. The computed subscribes to every signal it reads (directly or through chained nested snapshot computeds), so any property change re-runs it and re-flattens the whole tree. Reference-inequality array writes mean every materialization invalidates the computed exactly once; keys replaced/defined externally AFTER creation never enter the array, so the snapshot never sees them. Reactive across composed store boundaries; composed leaves unwrap to plain values.

**$update(partial)** — two paths:
- *Draft path* (`isFunction(partial)`): calls `this.$snapshot()` (materializes the full snapshot), `deepClone`s it, runs `partial(draft)`, then `extractChanges(snapshot, draft)` produces the resolved partial.
- *Direct path*: uses `partial` as-is.

Then for each `[key, value]`: if `isPlainObject(value)` AND `current = this[key]` is a truthy object with `Object.hasOwn(current, "$update")` → recurse via `current.$update(value)`; if `settableKeys.has(key)` → `applyUpdate(current, value, middlewares, key)`; reserved key → `[store] $update: reserved key "<key>"`; own function key of `initial` → `"<key>" is a function property, not state — assign it directly`; object with own `$update` (store key given a non-object value) → `store key "<key>" requires an object value`; `current === undefined` → **add-branch** (readonly `readonlyAll`/listed throws `[store] readonly key "<key>"`, function value throws `[store] $update: key "<key>" cannot hold a function`, both before any mutation, else `materializeKey(key, value, true)` + keys-signal append); `current !== undefined` (externally replaced) → `unknown key "<key>"` — the only surviving unknown-key throw. Both paths end `return this` — the declared overloads in `lib/types.d.ts` type the return: `<P extends Record<string, unknown>>(partial: PartialDeep<T> & P): Store<Simplify<T & Omit<P, keyof T>>, R>` widens by the partial's new keys (existing keys Omit-stripped, so their declared types never leak literals); the mutator overload returns `Store<T, R>` (draft adds materialize at runtime but the mutator is typed against the current shape). The throw fires at the first offending key in partial-key order — earlier keys are already applied (no atomicity). The recursion check uses `isPlainObject`, so partial plain objects recurse and collection values fall to the `settableKeys` branch: `applyUpdate` writes through the container's reconcile-setter, so changed positions patch their element stores and untouched positions write nothing (structural differences still wake positional readers). Added keys join the settable registry inside `materializeKey`, so later writes take the `applyUpdate` branch and the add-branch can never re-fire for a materialized key.

**$cleanup()** — defines and runs `deepCleanup(this)`: walks own keys, skips reserved, and for each value: function AND settable (a collection container — the registry gates it, so preserved user functions are never invoked) → `cleanupMembers` (`lib/internal/deep.ts`: untracked container call, `$cleanup` each element store, recurse into nested marked containers; signals no-op); object with own `$cleanup` → call it (nested stores); other object → recurse. Individual signals are functions, so they are **never disposed** — they keep working post-cleanup. Idempotent; does not null properties, the store object stays intact.

**$subscribe(key, callback)** — thin wrapper over a core `effect`: gates on `settableKeys` (throws `[store] $subscribe: "<key>" is not a settable key` for nested-store keys, function props, reserved keys, unknown keys), reads `result[key]` inside the effect. The effect's immediate first run is suppressed via a `started` flag (captures the initial value into `prev`); later runs fire `callback(next, prev)` inside `untracked` so cb-internal signal reads never widen the subscription, then update `prev`. The wrapper returns nothing (a function-returning user cb can't be captured as effect cleanup). Returns the core effect disposer — double-unsubscribe safe, and registerable with an outer `scope()` via core's `addScopeEffect`. Equality-skipped writes never re-run the effect. Readonly keys are in the registry — subscribing is legal read-only observation that never fires. Impl note: the impl generic is `<K extends keyof T>` (assignable to the declared `<K extends SettableKeyOf<T>>`; `& string` is NOT — TS can't prove the deferred conditional string-only for generic `T`), with one `key as string` cast at the `Set<string>` registry boundary.

**Init pass** — iterates `Object.entries(initial)`, skipping reserved keys (throwing the collision error unless `isStore(initial)`), and calls the shared `materializeKey(key, value, false)` closure for everything else. `materializeKey` is the single per-key transformation, shared with $update's add-branch (its third arg `applyMiddleware` distinguishes them: init stores the raw value — initial values bypass middleware; the add-branch write transforms a leaf value, while a collection value materializes as given and its container middleware applies to later whole-collection setter calls):
- Function value → `defineStoreProperty` as-is (writable — the function-swap contract); settable only when the source store backed it (composition `sourceSettable`).
- `isPlainObject` value → recurse `createStore(value, nestedOptions)`, defined `writable: false` — `nestedOptions` carries the nested middleware, the nested equals (a nested map — any other value throws `[store] store: equals for "<key>" must be a nested equals map, received …` when materialized), and, when `readonlyAll` or the key is listed, `readonly: true` (deep propagation). A composed store reached on this path ignores the threading: its `isStore(initial)` adoption preserves signals verbatim, so it keeps its own readonly/writable config. Nested-store keys are NOT added to the settable registry.
- Array/Map/Set value → `installCollection(value, { key, readonly, equals?, middleware? })` (`lib/internal/deep.ts`), defined `writable: false` and added to the settable registry. Threads: `wrap: convertElement` (plain-object elements → element stores with readonly threaded; nested collections recurse), `merge` (element-store + plain-object write → `$update` patch, per-field wakes), per-element `equals` (`'structural'` pre-resolved to `structurallyEqual`; collection keys validate the same `[store] store: equals for …` shape as leaves), and container-level middleware (whole-callable setter only; container methods bypass it, mirroring the leaf signal's middleware wrapper). Readonly collection keys get a guard callable: reads forward to the container, any write call throws, and every reflected method forwards only the reader set (`collectionReaders`) with all other methods as throwing stubs (fail-closed against future core mutators). The outermost wrapper carries `collectionMarker` (symbol, non-enumerable) — the discriminator `plainify`/`cleanupMembers` use to tell containers from raw function elements and preserved user functions.
- Else (primitive/`Date`/`RegExp`/class instance) → `signal(value)` with an optional per-key write-equality comparator from `options.equals` — `'structural'` maps to `structurallyEqual`, a function passes through, any other value throws `[store] store: equals for "<key>" must be a function or "structural", received …` — optionally middleware-wrapped; readonly keys get an arity-0 guard `function (...args) { if (args.length > 0) throw new Error('[store] readonly key "<key>"'); return ro(); }` wrapping `computed(() => wrapped())` — reads are unchanged (`key.length === 0`), any write call throws. Leaf props are defined `writable: false` and join the settable registry.

After the loop, the settable registry is attached and `keysSignal` is written once with `Object.keys(result)`.

The four store methods ($snapshot/$update/$cleanup/$subscribe) are defined via the same non-writable descriptor (spying on them in tests requires `Object.defineProperty` — `configurable: true` stays). `defineStoreProperty` uses `{ writable, enumerable: true, configurable: true }` — signal-backed leaves, readonly guards, nested stores, and methods are non-writable (strict-mode reassignment throws TypeError); preserved functions (including adopted composed-store signals) stay writable.

## Composition (store-of-store)

Passing an existing store as a value inside another store's initial object: the nested store is `isPlainObject` (its object-literal base has `Object.prototype`), so the init pass recurses into `createStore(nestedStore)`. There `isStore(initial)` is true → the nested store's own reserved keys (`$snapshot`/`$update`/`$cleanup`/`$subscribe`) are skipped rather than throwing, and its data properties (all signals = functions) are preserved as-is. The composed store gets fresh top-level methods but **shares every data signal reference** with the original — writes propagate bidirectionally. This is the mechanism behind `appStore.user.name("Bob")` also updating `userStore.name()`. Subscription follows the same ownership: `appStore.$subscribe("user", …)` throws (`user` is a nested-store key, absent from the parent's registry), and while the adopted reference `appStore.user` carries the threaded registry at runtime, its composed type (`Store<Store<…>>`, all members function-typed) yields `SettableKeyOf = never` — subscribe on the owning store instance (`userStore.$subscribe`), which types cleanly.

## `$update()` gotchas

- **Every out-of-contract write throws, every absent key adds** — no silent drops. `applyUpdate` runs only for registry keys; absent keys materialize via `materializeKey`; the update loop throws on the first offending key (partial application of earlier keys stands). Direct-path throws: reserved / function property / store-key-non-object / function value on a new key / readonly (`[store] readonly key` fires for readonly keys AND new keys on a readonly store — the guard is the throw site; readonly keys ARE settable) / replaced-signal (`applyUpdate` throws `[store] update: settable key "<key>" must hold a signal, received …` when a registry key's property was externally replaced) / unknown key (externally-replaced properties only). The draft path inherits all of them through `extractChanges`.
- **$update() writes only settable keys, adds the rest** — each store tracks its signal-backed keys in a non-enumerable registry (`settableRegistry` symbol, `lib/internal/create.ts`); reserved keys and preserved user functions never enter it, so `$update({ $snapshot: ... })` cannot hijack the store and `$update({ onSave: fn })` throws without invoking the function. An absent key materializes exactly once (earlier branches own every materialized case). Composition threads the source store's registry so composed leaves stay writable. Functions swap via direct assignment.
- **The widening is typed on the RETURN, not the original ref** — `$update` returns `this` (same object); `Store<Simplify<T & Omit<P, keyof T>>, R>` types added keys on the returned reference only. The original reference's type stays stale (the `Object.assign` seam) while its runtime `$snapshot()` sees added keys immediately. Draft mutators are typed against the current shape: draft adds materialize at runtime but stay untyped — the direct path is the typed way to grow a store. Added keys get whatever `StoreMiddleware<T>`/`StoreEquals<T>` declare for them: a declared-optional key's entries apply, and an undeclared key can carry none without a cast. `Simplify`'s default matters: `Record<string, never>` would leak a `string` index into `keyof T` and destroy typo safety on plain stores.
- **`isPlainObject` gates deep-merge**: partial plain objects recurse; collection values write through the container's reconcile-setter (changed positions patch, untouched positions no-op).
- **`extractChanges` compares structurally** (`lib/internal/draft.ts`). Arrays, Dates, Maps, Sets, RegExps, and class instances compare by content — untouched values are never rewritten and their subscribers do not fire; mutated values are recorded as the draft clone.
- **Draft path materializes the snapshot** — calls `this.$snapshot()`, subscribing the active reactive context (if any) to every signal.
- **Draft writes auto-batch per tick**: each extracted change is a separate signal write, and core's microtask drain fires effects once with final values; `flush()` forces the drain synchronously.
- **`extractChanges` array equality is structural per element** — equal-content arrays are skipped, so a collection key whose content did not change writes nothing; a changed array records the whole plain clone and reconciles through the container's setter (changed positions patch, untouched positions no-op).

## Middleware

- `StoreMiddleware<T>` maps each key to a transform fn, recursing into object values (nested middleware is passed to the nested store via `nestedOptions`).
- Runs on **set only**: `wrapWithMiddleware` returns `wrapped(value?)` — 0 args → `sig()`, 1 arg → `sig(middleware(value))`.
- Also applied through `$update()` via `applyUpdate`'s per-key lookup — to added keys too whenever `middlewares[key]` exists: a declared-optional key's entry, or a cast-in one. A key outside the type's shape cannot declare an entry.
- A middleware that **throws** rejects the write (propagates to caller); the signal is unchanged.
- Combines with readonly: the middleware-wrapped signal is further wrapped in `computed(() => wrapped())`.
- Combines with `equals` on the same key: the comparator runs **inside the signal, after middleware** — it sees the transformed value (`wrapWithMiddleware` writes `sig(mw(value))`), and every write path (direct call, `$update(partial)`, draft) inherits it.

## `deepClone` & `extractChanges` (`lib/internal/draft.ts`)

- **deepClone**: primitives/functions/`null`/`undefined` returned as-is; arrays mapped recursively; `Date` → `new Date(getTime())`; `RegExp` → `new RegExp(source, flags)`; `Map` → new map with **values** deep-cloned (keys kept by reference, not cloned); `Set` → new set with deep-cloned values; other objects (plain or class instances) → own keys cloned onto `Object.create(getPrototypeOf(obj))` — class instances keep their prototype.
- **`extractChanges`: iterates draft keys. Arrays, built-ins, and objects compare via `structurallyEqual` (content equality); plain-object pairs recurse, recording only if nested changes exist.**

## Other non-obvious behaviors

- **Reserved keys throw at create time** for any non-store-shaped `initial` and any value type (including functions); skipped silently when `isStore(initial)`.
- **Functions in snapshot**: $snapshot stores the **original** `initial` function reference (`lib/internal/create.ts`), not the store property — a swapped-in replacement (`data.onSave = fn`) is not what `$snapshot()` returns.
- **No cycle detection**: self-referential initial objects recurse until stack overflow; initial state must be a tree.
- **null/undefined** become signals like any primitive.
- **Readonly is creation-time config, runtime-enforced by a throwing guard**: the arity-0 wrapper around `computed(() => wrapped())` returns the value on read and throws `[store] readonly key "<key>"` on any write call (setter call or `$update()`). Propagates deep into nested plain objects; composed stores keep their own config.
- **Data properties and methods are non-writable**: external reassignment (`store.count = 5`, `store.$cleanup = fn`) throws TypeError in strict-mode ESM. Function-valued props are the exemption — including a composed store's adopted signal functions (`parent.user.name = fn` stays possible); the function-writability rule is the documented contract. `configurable: true` stays, so `Object.defineProperty` redefinition (test spies) works.
- **No proxies, no diffing on the hot path** — direct property access; only the draft path diffs.

## Persistence (`lib/persistStore.ts`)

`persistStore(store, adaptor, options?)` — composition over the public surface; `createStore` untouched. One core `effect` over `serialize(partialize(store.$snapshot()))` is simultaneously dirty-detector, write-through, and hydrate-echo suppressor: the immediate run captures the baseline serialization; pre-hydration runs mark `dirty` when the serialization drifts off baseline and never write; post-hydration runs dedupe against `lastWritten`. The `hydrated` flag is a plain `let` mirrored into the public signal at settle time — the flip itself never re-runs the effect. Hydration applies through a bare `$update(deserialize(raw))` — core's deferred drain runs the effect post-tick and its write-back dedupes against `lastWritten`, so hydration never echoes to storage; middleware/`equals`/settable-registry run on hydrated values, and stored keys beyond the initial shape materialize (no clear, no `onError`). Sync (plain-value) reads settle before `persistStore` returns; thenable reads apply on resolve unless `dirty` (in-memory wins). Corrupt state (`deserialize` or `$update` throws — e.g. a readonly key in the stored shape; shape drift alone materializes instead) → `adaptor.clear()` + `onError` + keep initial; read/write failures → `onError` only. `!hasWindow()` → inert handle (zero adaptor calls, `hydrated()` true, `ready` resolved). Adaptor factories (`localStorageAdaptor`/`sessionStorageAdaptor`, shared `@internal` `storageAdaptor` helper in `lib/internal/storage.ts`) access storage lazily inside methods — import-safe and factory-safe on the server. `dispose()` kills the effect, cancels a pending debounced write, removes the `pagehide` flush; disposing before an async read settles abandons `ready`.

## Testing

Tests live in `tests/` (17 behavior files: `data`, `equals`, `functions`, `future`, `update`, `snapshot`, `nested`, `cleanup`, `readonly`, `middleware`, `draft`, `reserved`, `subscribe`, `collections`, `persist`, `persist-errors`, `persist-adaptors`) and import `store`/`persistStore`/adaptors from the bare entry `@hellajs/store`; `tests/bundle.test.ts` is the one `/bundle` loader, pinning export parity with the entry. Shared test helpers live in `tests/helpers.ts` (`spyCleanup`, `withoutWindow`, `effectRuns`, `createAdaptor`). Generic conventions live in `guides/tests.md`.

- Cover each `$update()` path (partial, draft, middleware) independently.
- Snapshot reactivity tested flat and deeply nested.
- Cleanup: nested disposed (collection cleanup asserts element-store teardown through `spyCleanup` and that raw container members are never invoked), signals stay alive, idempotent.
- Readonly: setter calls and `$update()` throw; propagates deep into nested plain objects (composed stores keep their own config).
- Track effect runs through `effectRuns(read)` in `tests/helpers.ts`.
- Future keys (`future.test.ts`): one behavior per test (materialization, nested stores, draft path, snapshot invalidation, every add-path throw, subscribe before/after, a cast-in middleware entry transforms a materialized primitive key (typed creation-keyed maps never carry one), cleanup); hydration of stored extra keys lives in `persist.test.ts`; the externally-replaced unknown-key throw lives in `future.test.ts`, the composed-wrapper replaced-leaf throw in `update.test.ts`.
- Persistence lifecycle (`persist.test.ts`): debounce-window reset, empty async read, resolve-after-dispose, repeated dispose, pending-write cancel, pagehide with nothing pending, pagehide listener parity; the error channel lives in `persist-errors.test.ts`.

Run with `vp run coverage store`.

Style cross-refs: `guides/code.md` (source/types), `guides/tests.md` (tests), `guides/docs.md` (docs).
</store-package>

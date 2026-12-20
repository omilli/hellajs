<resource-package-instructions>
Reactive async data fetching over `@hellajs/core`. Cache-first pipeline with fetcher-scoped TTL/LRU cache, request deduplication, abort/timeout, retry, polling, focus/reconnect refetch, SWR, structural sharing, and promise-based mutations. Dependency: `@hellajs/core` (peer). Source truth is `lib/`; tests/docs serve it.

## File map

| Path | Responsibility |
|---|---|
| `lib/resource.ts` | `resource()` factory (URL + fetcher overloads), the `run()` fetch pipeline, abort/timeout/retry wiring, `mutate`, `setData`, `status`. |
| `lib/resourceCache.ts` | Module-level `cacheMap`, `PUBLIC_SCOPE`, `flatView`, the `resourceCache` singleton; TTL predicates `isStale`/`isExpired`, scoped accessors `getCacheEntry`/`deleteCacheData`, `updateGlobal`; `isOnline`/`onOnlineChange` delegate to `lib/internal/online.ts`. |
| `lib/index.ts` | Barrel: `export { resource, resourceCache, resetResource }` + type-only re-exports. |
| `lib/resetResource.ts` | `resetResource()` — the factory reset: `resetCacheState()` (cache map, online callbacks, `lastCleanupTime`) + `resetDedupe()` (in-flight registrations). |
| `lib/types/resource.d.ts` | `Resource`, `ResourceOptions`, `ResourceError`, `ResourceErrorCategory`, `Fetcher`, `ResourceStatus`, `FetchOptions`. |
| `lib/types/cache.d.ts` | `CacheEntry`, `CacheConfig`, `CacheUpdate`, `CacheMapView`, `PrefetchOptions`, `ResourceCache`. |
| `lib/internal/core.ts` | Thin re-export from `@hellajs/core`: `signal/computed/effect/untracked/isFunction/isPlainObject/isString/isNumber/isBoolean/isObject/isNull/hasDocument/hasNavigator/hasWindow`. |
| `lib/internal/dedupe.ts` | `ongoingRequestsMap` (`WeakMap<object, Map<key, OngoingRequest>>`) + `createOngoing` (per-request deferred + registration) + `getOngoing/setOngoing/deleteOngoingIf` (compare-and-delete — a superseded request's settle never deletes its replacement's registration) + `resetDedupe()` (reassigns a fresh `WeakMap` — no `clear()` on a `WeakMap`; the dedup half of `resetResource()`). `OngoingRequest<T> = { promise, abortController }`. |
| `lib/internal/key.ts` | `stableKey(key)` — normalize-at-boundary helper: primitives unchanged; arrays/plain objects → `"\u0000"`-prefixed deterministic serialization (object keys sorted, array order kept, nested dates ISO, nested non-plain values abort hashing → reference fallback); every other top-level shape unchanged (reference identity). |
| `lib/internal/retry.ts` | `resolveRetryConfig(retry, retryDelay)` → `{ maxRetries, shouldRetry, getDelay }`. Boolean→count, function→predicate. `fetchWithRetry(start, { signal, retryConfig })` — shared race-against-abort + retry loop (used by `run`, `mutate`, and `prefetch`). |
| `lib/internal/abort.ts` | `wireRequestControls(controller, { timeout?, abortSignal? })` → release() clearing timer + external listener (shared by `run`/`mutate`/`prefetch`); `raceAbort(promise, signal)` — races live signals only (callers pre-check `aborted`). |
| `lib/internal/polling.ts` | `createPolling` — recursive `setTimeout`, visibility-aware, dynamic interval via `untracked(data)`. |
| `lib/internal/lifecycle.ts` | `LifecycleController` (`@internal`: `{ setup, clear }`, shared with `createPolling`), `createFocus` (visibilitychange→visible + window `focus`), `createReconnect` (`lib/internal/online.ts` `onOnlineChange`→online). |
| `lib/internal/online.ts` | `isOnline`/`onOnlineChange`/`resetOnline` — the module-level `onlineStatus` flag, `onlineCallbacks`, and the window `online`/`offline` listeners registered once at load (`setOnline`). |
| `lib/internal/structural.ts` | `structuralShare(prev, next)` — reference-preserving deep merge over arrays/plain objects. |
| `lib/internal/errors.ts` | `isAbortError` (DOMException+AbortError), `categorizeError` (regex `HTTP N:` → statusCode → category). |

## Architecture

### The fetch pipeline (`run(force, manual)`, resource.ts)

1. **SSR guard** — `if (!hasWindow()) return;` (first line). On the server there is no fetch — resources embedded in a server-rendered tree never trigger network calls. Fetch server-side data directly and pass it as `initialData`.
2. **Guard** — `if (!untracked(isEnabled) && !(manual && enabledIsFn)) return;`. Manual fetch bypasses `enabled` **only in getter form**; a static `enabled:false` blocks even manual fetch.
3. **Offline deferral** (only when `pauseWhenOffline`) — right after the guards, before the cache phase: offline → `paused(true)`, stash the `force` flag in a closure var, `return` (no fetcher call, no error state — even a cache hit defers). Online → `paused(false)` and proceed. The per-resource `onOnlineChange` listener replays `run(stashedForce)` on reconnect.
4. **Cache phase** (skipped when `force`) — only if `cacheTime > 0`: `cleanupExpiredCache()`, lookup entry; on TTL-valid hit → update `lastAccess`, push to `rawData`, `applyState()` (clears error/loading/fetching). Then **SWR**: if `staleTime !== undefined && isStale(entry) && revalidateOnStale` → `isFetching(true)` + un-awaited `run(true)` (force, re-enters dedup). Return.
5. **Dedup phase** (skipped when `force`) — if `deduplicate`, `getOngoing(fetcherFn, normalizedKey)`; on hit → adopt shared `abortController` (`cleanAbort`), `applyState(undefined, !hasData, true)`, `await promise` (unless already aborted) → success/abort handler. Return.
6. **Request phase** — `currentAbortController = cleanAbort()`; `wireRequestControls` wires external `abortSignal` (immediate-abort if already aborted) and `timeout`, returning a `release()` cleared on every settle path; capture `currentSignal`; `applyState(undefined, !hasData, true)`. `createOngoing(fetcherFn, normalizedKey, controller, deduplicate)` builds the deferred and registers it via `setOngoing` only when `deduplicate`; its `release()` compare-and-deletes at settle (`settleRun`).
7. **Request loop** — delegated to `fetchWithRetry(fetcherFn(rawKey), { signal, retryConfig })` (fetcher receives the **raw** resolved key; cache/dedup use the `stableKey`-normalized form): per-attempt pre-abort check; race against abort-reject; on success the caller applies optional `structuralShare`, `setCacheData(..., cacheTime, staleTime ?? Infinity)`, guarded `handleSuccess`, resolves promise via `settleRun`; on error: abort→handle+reject; else count++ (starts at 1), `shouldRetry` false→handle+reject; else abort-interruptible delay, top-of-loop abort check exits.

Key internal helpers: `applyState(err?, loading?, fetching?)` sets error/loading/fetching and fires `onError` only for a truthy error; `handleSuccessError` clears loading/fetching for AbortError **without** setting error, else delegates to `applyState`; `handleSuccess` writes `rawData`, clears flags, fires `onSuccess`; `cleanAbort(controller?)` aborts the prior controller and returns `controller ?? new AbortController()`; `clearListeners()` is the shared teardown prologue of `abort`/`reset`/`dispose` (polling, focus, reconnect, offline-pause listener, `paused` flag).

### Cache (`cacheMap`, lib/resourceCache.ts)

- `cacheMap = new Map<unknown, Map<unknown, CacheEntry>>()` — **strong Map**, outer key = fetcher function reference, inner key = the `stableKey`-normalized cache key (structural equality for arrays/plain objects; reference for everything else). Fetchers are retained while their scope holds entries; `cleanupExpiredCache` reaps a scope once its last entry expires, and `getScope` recreates it on the next write (agent: avoid unbounded unique-fetcher patterns — live entries still pin their fetcher).
- `PUBLIC_SCOPE = Symbol("public")` — target scope for `resourceCache.set()`.
- `setCacheData(scope, key, data, cacheTime=0, staleTime=0)`: **no-op if `cacheTime` is 0**; else sets `{data, timestamp, cacheTime, staleTime, lastAccess}` and runs global LRU eviction if over `maxSize`.
- `getCacheData`: TTL-valid check, deletes expired, refreshes `lastAccess` on hit.
- `updateCacheData`: returns `false` on miss/expired (deletes expired), `true` on success; mutates `entry.data` in place.
- `cleanupExpiredCache`: throttled to 60s (`lastCleanupTime` module var), 100-entry cap enforced per entry, within and across scopes, deletes where `isExpired` (`now - timestamp >= cacheTime`), then reapes scopes left empty (`cacheMap.delete(scope)`) — the only empty-scope reap site; scopes emptied by invalidation or LRU eviction are released by the next throttled pass (≤60 s + next cache write).
- `isStale(entry)`: `staleTime === Infinity` → false; else `now - timestamp > staleTime`.
- `isExpired(entry, now = Date.now())`: `now - timestamp >= cacheTime` — the one TTL predicate (readers, cleanup, `getCacheEntry`); `isStale` is its `staleTime` sibling.
- `getCacheEntry(scope, key)`: TTL-valid scoped lookup that leaves an expired entry in place (`run`'s cache phase never deletes on read); `deleteCacheData(scope, key)`: scoped delete used by `invalidate`.

### Deduplication (`ongoingRequestsMap`, lib/internal/dedupe.ts)

- `WeakMap<object, Map<key, {promise, abortController}>>` — GCs with the fetcher. Inner keys are `stableKey`-normalized, so equal-shaped object keys join. **No subscriber list**; joiners simply `await` the shared promise and share the shared `abortController`.
- `force` skips the *lookup* but `setOngoing` still registers the in-flight promise, so later non-force fetches join a force request while it runs.
- `createOngoing(fetcher, key, controller, register)` builds each request's deferred + registration for `run` and `prefetch`; `promise.catch(() => {})` is attached unconditionally — a rejecting request with no joiner must not surface an unhandled rejection (`fetch()` never rejects by contract). `release()` compare-and-deletes.

### Abort / timeout / external signal

- Reads share one internal `AbortController` (`currentAbortController`) — a new read aborts the prior via `cleanAbort`. Each `mutate()` owns a separate controller tracked in `mutationControllers` (added at start, self-removed on settle): concurrent mutations never abort each other, and reads and mutations never abort each other. `abort()` aborts the read controller and every live mutation controller. External `abortSignal` and `timeout` wire onto each controller; already-aborted external signal aborts immediately.
- Fetcher is raced against a promise that rejects with `DOMException("...","AbortError")` on `currentSignal.addEventListener("abort", ...)`.
- AbortError path clears `isLoading`/`isFetching` and **does not** set `error()` (status stays derived, typically `idle`).

### Retry (retry.ts)

- `retry`: `number` = max retries (N retries, up to N+1 attempts: `shouldRetry` is `count <= maxRetries` with `count` starting at 1); `true`=1 retry, `false`=0 (default); `(count, error)=>boolean` used directly as `shouldRetry`.
- `retryDelay`: fixed ms (default 1000) or `(attempt, error)=>number`. Delay is abort-interruptible (listener clears timeout, post-delay check exits the loop). `retryCount` resets per request; resets to 0 on success.

### Polling / focus / reconnect (polling.ts, lifecycle.ts)

- `createPolling`: recursive `setTimeout`; skips tick when `document.visibilityState === "hidden"` unless `refetchIntervalInBackground`; `getInterval` resolves the fixed/dynamic interval via `untracked(data)` for the initial arm and every tick. Each tick replaces the single `cleanup` (no per-tick closure chain). `false`/`0`/`undefined` disable.
- `createFocus`: `visibilitychange` → `run(false)` only when becoming visible; window `focus` → `run(false)` unconditionally (app-switch without tab hide). A tab return fires both — dedup absorbs the duplicate.
- `createReconnect`: subscribes via `lib/internal/online.ts` `onOnlineChange` → `run(false)` on transition to online.
- **Offline pausing** (`pauseWhenOffline`): a per-resource `resourceCache.onOnlineChange` listener registered at creation (only when the flag is set). On `online` it fires **only for a live deferral** (`paused()` true): `paused(false)` + `run(stashedForce)` — an online event with nothing stashed never fetches (that is `refetchOnReconnect`'s job; with both set, cache/dedupe absorbs the overlap). The stashed force flag is last-write-wins — a polling tick's deferred `run(false)` overwrites a stashed `true`.
- **Setup gates differ**: `polling.setup()` requires `isEnabled() && refetchInterval` — it works standalone, no auto-fetch opt-in — and arms **once**: at creation when enabled, otherwise on the first truthy enabled evaluation inside the effect (an `enabled` getter flipping false→true starts polling); key changes never reset the cadence. `focus.setup()` and `reconnect.setup()` require only their own boolean flags (work without auto-fetch). All three are cleared by `abort`/`reset`/`dispose`; `reset()` re-arms polling, `abort()` does not (recreate to resume). The offline-pause listener follows the same lifecycle (cleared by `abort`/`reset`/`dispose`, never re-armed; `reset()`/`abort()` also clear `paused`).

### LRU eviction (lib/resourceCache.ts `setCacheData`)

Global, lazy, on every `setCacheData` that pushes `totalSize()` over `maxSize` (when `enableLRU`): flatten every entry across all scopes → sort by `lastAccess` ascending → delete the N oldest from their owning scope. O(n log n) full sort, no heap.

### Structural sharing (structural.ts)

Opt-in (`structuralSharing`, default false). On fetch-success only: returns `prev` when structurally equal, reusing unchanged plain-object/array subtree references so dependent computeds skip re-evaluation. Primitives use `Object.is`; `Map`/`Set`/`Date`/class instances use strict equality (never merged); key-set mismatch → fresh value. **Not** applied to `setData`/`mutate`.

### Transform

`transform: (data: T) => TTransformed`. `data` is a `computed` over `rawData` applying the transform (returns `undefined` when `rawData` is undefined). Cache stores raw `T`; `setData`/`mutate` operate on raw `T`. Multiple resources sharing the same fetcher + key share the raw cache entry while exposing different transforms.

## Data structures

### `Resource<TTransformed, T>`

| Member | Signature | Note |
|---|---|---|
| `data` | `() => TTransformed \| undefined` | Always a `computed` (even without transform). |
| `error` | `() => ResourceError \| undefined` | Never set on AbortError. |
| `isLoading` | `() => boolean` | True only when no data at all (initial load). |
| `isFetching` | `() => boolean` | True for any network activity (incl. background). |
| `isIdle` | `() => boolean` | `status() === "idle"`. |
| `isPaused` | `() => boolean` | True while a fetch is deferred by `pauseWhenOffline`. |
| `status` | `() => ResourceStatus` | Reads `rawData()` (not `data()`); transform-invisible. |
| `fetch` | `(opts?: { force? }) => Promise<T \| undefined>` | Manual; `force` bypasses cache + dedup lookup. Resolves data (raw type) on success/cache-hit/dedup-join, `undefined` on error/skip/abort — never rejects. |
| `abort` | `() => void` | Aborts, resets data to `initialData`, clears flags/listeners. |
| `invalidate` | `() => void` | Deletes this fetcher's cache entry for the key, then `run(true)`. |
| `setData` | `(T \| ((old) => T)) => void` | Updates `rawData`; caches only if `cacheTime > 0`. |
| `cacheKey` | `() => unknown` | `untracked(resolveKey)` — the raw key, not the normalized cache form. |
| `mutate` | `<V>(vars) => Promise<T>` | Bypasses cache + dedup; result not cached; honors `retry`/`retryDelay`; concurrent calls run independently. |
| `reset` | `() => void` | Clears timers/listeners + state; does not abort in-flight (unlike `abort`); reusable. |
| `dispose` | `() => void` | One-way teardown of effects/timers/listeners; does **not** abort in-flight, does **not** clear cache. |

### `CacheEntry<T>`

| Field | Type | Purpose |
|---|---|---|
| `data` | `T` | Cached value. |
| `timestamp` | `number` | Creation time; drives TTL (`cacheTime`) and `staleTime`. |
| `cacheTime` | `number` | TTL in ms (`0` = uncached). |
| `staleTime` | `number` | Freshness in ms (`Infinity` = never stale). |
| `lastAccess` | `number` | Last read; drives LRU. |

### `CacheConfig`

| Field | Default | Purpose |
|---|---|---|
| `maxSize` | `1000` | Global entry cap across all scopes. |
| `enableLRU` | `true` | Toggle eviction. |

### `CacheMapView` (`resourceCache.map`)

| Member | Behavior |
|---|---|
| `size` | `totalSize()` across all scopes. |
| `get(key)` | First TTL-valid `CacheEntry` across scopes; **does not** refresh `lastAccess`. |
| `has(key)` | TTL-valid existence check across scopes. |
| `clear()` | `cacheMap.clear()`. |

## `ResourceOptions<T, K, TTransformed>`

| Option | Default | Note |
|---|---|---|
| `key` | `() => undefined` | `(() => K) \| K`. Function or static value. Arrays/plain objects compare structurally (recursively, key order insensitive, nested dates ISO); other shapes reference-keyed. |
| `enabled` | `true` | `boolean \| () => boolean`. Getter re-evaluated reactively in the key-change effect. |
| `refetchOnKeyChange` | `false` | Gates auto-fetch and the reactive key-tracking effect. |
| `keepPreviousData` | `true` | Keep the previous key's data during a key-change refetch. `false` clears `rawData` to `undefined` (never `initialData`) before the auto-fetch — a loading window. Only meaningful with `refetchOnKeyChange`. |
| `initialData` | `undefined` | Seeds `rawData`; status stays `idle` while `rawData === initialData`. |
| `cacheTime` | `0` | TTL ms. `0` disables caching entirely. |
| `staleTime` | `Infinity` (resource) | Freshness ms. `0` = always stale. (`resourceCache.set` defaults this to `0`.) |
| `revalidateOnStale` | `true` | Background refetch when stale. |
| `timeout` | `undefined` | Ms before internal abort. |
| `abortSignal` | `undefined` | External `AbortSignal` wired onto the internal controller. |
| `deduplicate` | `true` | Join in-flight same-fetcher+key requests. |
| `structuralSharing` | `false` | Preserve unchanged subtree references on fetch success. |
| `retry` | `0` | `number \| boolean \| (count, error) => boolean`. Fetches and mutations alike. |
| `retryDelay` | `1000` | `number \| (attempt, error) => number`. |
| `transform` | `—` | `(data: T) => TTransformed`. |
| `onSuccess` / `onError` | `—` | `(data) => void` / `(err) => void`. |
| `refetchInterval` | `undefined` | `number \| false \| ((data?) => number \| false)`. |
| `refetchIntervalInBackground` | `false` | Keep polling when tab hidden. |
| `refetchOnWindowFocus` | `false` | Refetch on tab visible or window focus. |
| `refetchOnReconnect` | `false` | Refetch on network online. |
| `pauseWhenOffline` | `false` | Defer fetches while offline; resume on reconnect with the stashed force flag (`isPaused()`). Mutations are not paused. Listener follows the focus/reconnect lifecycle. |
| `onMutate` | `—` | `(variables) => context`; runs before mutation, enables optimistic updates. |
| `onSettled` | `—` | `(data?, error?, variables?, context?) => ...`; **skipped on mutation abort**. |
| `invalidates` | `—` | `Array<string \| RegExp>`; on mutate success, strings → `resourceCache.invalidateByPrefix`, RegExp → `invalidateByPattern`. Deletes cache entries only (no mounted-resource refetch); no invalidation on error/abort. |

## Status machine

| Status | Condition (reads `rawData()`, not `data()`) |
|---|---|
| `idle` | `rawData === initialData`, or `rawData` undefined and no error/loading. |
| `loading` | `isLoading()` true (initial fetch, no data yet). |
| `success` | `rawData !== undefined && rawData !== initialData`. |
| `error` | `error()` set (never on abort). |

`abort()`/`reset()` → `idle` (data restored to `initialData`); `invalidate()` → cache delete + immediate refetch (stays `success` if data arrives).

## Public exports

| Export | Kind | Note |
|---|---|---|
| `resource` | function | `resource(url, options?)` or `resource(fetcher, options?)`. URL overload wraps a fresh `async (key) => fetch(key)` closure and uses the URL as `key`; the URL overload's options type is `Omit<ResourceOptions<T, string, TTransformed>, "key">` so a `key` option cannot be silently overridden. Validates `cacheTime`/`staleTime` as non-negative numbers (throws, mirrors `resourceCache.set`). |
| `resourceCache` | object | Global cache singleton (see `CacheMapView` + methods below). |
| `resetResource` | function | Factory-reset: clears `cacheMap`, `ongoingRequestsMap`, `onlineCallbacks` (via `resetOnline`), and resets `lastCleanupTime` to `0`. Unlike `invalidateAll`, which only clears the cache map. |
| `types` | type-only | `Resource`, `ResourceOptions`, `ResourceError`, `ResourceErrorCategory`, `Fetcher`, `FetchOptions`, `ResourceStatus`; `CacheEntry`, `CacheConfig`, `CacheUpdate`, `CacheMapView`, `ResourceCache`, `PrefetchOptions`. |

### `resourceCache` methods

`set(key, data, cacheTime, staleTime=0)` → `key` (writes `PUBLIC_SCOPE`; `cacheTime` required — omission throws, explicit `0` is a documented no-op; validates non-negative numbers). `get<T>(key)` (searches all scopes, refreshes `lastAccess`, deletes expired). `update(key, updater)`/`updateMultiple(updates)` → `boolean`/void (first-scope hit wins; throws on `undefined` updater). `cleanup()`. `invalidate(key)`/`invalidateMultiple(keys)` (all scopes). All key-taking methods normalize via `stableKey` first (structural for arrays/plain objects). `invalidateByPrefix(prefix)` / `invalidateByPattern(regex)` → count (**string keys only** — hashed object/array keys are opaque to both). `invalidateAll()` → count. `invalidateResources([...])` (calls `.invalidate()` on each). `setConfig(partial)`. `prefetch<T,K>(opts) => Promise<T>` (fetches via `fetcher(key)` with the raw key, caches the normalized form under the fetcher's own scope without creating a resource; dedup/retry/abort like `resource()`). `isOnline()` / `onOnlineChange(cb) => unsub`.

## Non-obvious behaviors

**Fetch & cache**
- `fetch({force:true})` skips cache + dedup **lookup** but still calls `setOngoing`, so later non-force fetches join it while in flight. (resource.ts `run`)
- SWR background call is `run(true)` (force): it skips the cache lookup but re-enters dedup. (resource.ts `run` cache phase)
- With `cacheTime=0` (default), every non-force `fetch()` falls through to dedup/network — no cache phase runs. (resource.ts `run` cache phase)
- `setData` always updates `rawData`; cache write is gated on `cacheTime > 0`. With an expired cache entry, `setData`'s `getCacheData` deletes the stale entry and the updater still sees `rawData()` as the old value, then re-creates the entry. (resource.ts `setData`, tests/set-data.test.ts)
- `mutate` results are **not** cached and do not dedup; `handleSuccess` fires (and `onSuccess`) but `setCacheData` is never called. (resource.ts `mutate`)
- Cache + dedup are keyed by **fetcher reference identity**. Each `resource("url")` call builds a fresh fetcher closure → two URL resources with the same URL get **separate** cache/dedup scopes. Share a named fetcher function to share scope (needed for transform-sharing). (resource.ts URL-overload closure)
- Within a fetcher scope, keys compare **structurally** for arrays/plain objects — `run`/`setData`/`invalidate` and every `resourceCache` key-taking method normalize through `stableKey` (`lib/internal/key.ts`), so `key: () => ({ ...filters() })` rebuilds hit the same entries. Primitives pass through byte-identical (the whole backward-compat story); top-level `Date`/`Map`/`Set`/class instances — and objects **containing** non-plain values (incl. symbol-keyed properties) — fall back to reference identity (a nested non-plain value aborts hashing for the whole key). The fetcher still receives the **raw** key; `cacheKey()` returns it too. Hashed keys are opaque strings — `invalidateByPrefix`/`invalidateByPattern` cannot meaningfully match them.
- `resourceCache.set()` targets `PUBLIC_SCOPE`; a manual entry and a resource entry with the same key coexist as two entries. (lib/resourceCache.ts `set`, tests/collision.test.ts `resourceCache.set and resource cache do not collide on same key`)
- `resourceCache.map.get` does **not** refresh `lastAccess`; `resourceCache.get` does. They are different code paths. (lib/resourceCache.ts `flatView.get` vs `getCacheData`)

**Abort & error**
- AbortError never sets `error()`; status falls back to data-derived (typically `idle`). Check `isIdle() && !isFetching()` rather than `error()` after abort/timeout. (resource.ts `handleSuccessError`)
- A success-path `onSettled` throw rejects `mutate` with the callback's own error and fires `onSettled` exactly once: settlement lives outside the error-mapping catch, so `error()`/`isLoading`/`isFetching` stay untouched (resource stays `success`, committed data stands) and `invalidates` is skipped. (resource.ts `mutate`)
- `onError` fires only when a truthy error reaches `applyState` — never on the state-clearing calls (fetch start, cache hit, dedup join, abort, reset).
- `dispose()` does **not** abort in-flight requests and does **not** touch the cache; a resolving fetcher promise still updates `rawData` after dispose. It clears polling/focus/reconnect, the offline-pause listener, and the key-change effect. One-way (resource is dead after). (resource.ts `dispose`, fetching.test.ts)
- Dedup joiners adopt the shared `abortController`; aborting one joined resource aborts the shared controller and resets **all** joiners to their `initialData`. (resource.ts `run` dedup phase, tests/deduplication.test.ts `resets every joiner to its initialData when one aborts`)
- `onSettled` is skipped on mutation abort — even if `onMutate` already ran and produced a context for rollback. (resource.ts `mutate`, tests/mutation-abort.test.ts `onSettled is not called when mutation is aborted after onMutate ran`)
- Concurrent `mutate()` calls are independent — per-call abort controller, per-call `onMutate` context threaded to that call's `onSettled` (no shared `mutationContext` closure); only `abort()`, `timeout`, or the external signal cancels a mutation. (resource.ts `mutate`)
- External `abortSignal` already-aborted at call time → internal controller aborted synchronously before the fetcher runs. (resource.ts `run` request phase)
- `timeout` and external `abortSignal` compose: both attach listeners to the same internal controller. (resource.ts `run` request phase)
- Late fetcher resolution after `abort()` is ignored: both success paths check the adopted signal after their await — the request phase (`currentSignal.aborted`) and the dedup-join phase (the shared `abortController.signal`, re-checked after `await promise`). (resource.ts `run`, errors.test.ts, tests/deduplication.test.ts)

**Lifecycle & reactivity**
- `data` is **always** a `computed` (with or without transform); reading `data()` inside an effect tracks `rawData`. (resource.ts `data` computed)
- `status()` reads `rawData()` directly, so `transform` cannot change status. A fetch returning a value equal to `initialData` leaves status `idle`. (resource.ts `status`)
- Manual `fetch()` bypasses `enabled` **only when `enabled` is a getter**; static `enabled:false` blocks manual fetch too (guard: `manual && enabledIsFn`). (resource.ts `run` guard, tests/fetching.test.ts `respects enabled flag`)
- Auto-fetch requires `refetchOnKeyChange:true`. With an explicit `key`, the effect skips fetches while the key resolves to `null`/`undefined`; with **no** explicit key (default `() => undefined`) it always fetches. (resource.ts key-change effect, fetching.test.ts)
- `keepPreviousData: false` clears `rawData(undefined)` when the tracked key changes, before the auto `run(false)` — the fetch window reads `data()` `undefined`, `isLoading()` true, `status()` `"loading"`. `initialData` is deliberately not re-applied (a key change is a refetch, not the never-fetched state). The effect's `prevKey`/`hasPrevKey` closure updates on every key evaluation with the `stableKey`-normalized form, so the first evaluation and enabled flips with a structurally unchanged key never clear (object keys included); a key passing through `null`/`undefined` still counts as changed on the next non-null value. (resource.ts key-change effect, keep-previous-data.test.ts)
- `polling.setup()` is gated on `isEnabled() && refetchInterval` (standalone — no auto-fetch opt-in) and armed via a `pollingArmed` flag: creation-time arm, or first truthy enabled evaluation in the effect; not re-armed by key changes or after `abort`, re-armed by `reset()`. `focus`/`reconnect` setup are gated only on their own flags and work without auto-fetch. (resource.ts setup gates, focus.test.ts)
- `pauseWhenOffline` defers at `run()` entry only — in-flight requests are not paused (they fail into `error()` as usual), and the deferral check precedes the cache phase, so even TTL-fresh cache hits defer while offline. `isPaused()` self-heals: any `run()` that proceeds online, plus `abort()`/`reset()`/`dispose()`, clears it. (resource.ts `run` offline deferral, offline-pausing.test.ts)
- `cacheMap` is a strong `Map` keyed by fetcher (fetchers retained while their scope holds entries — reaped once empty); `ongoingRequestsMap` is a `WeakMap<object,...>` (GCs with fetcher). (lib/resourceCache.ts `cacheMap`, lib/internal/dedupe.ts `ongoingRequestsMap`)
- Cache entries are module-level and survive `dispose()`/resource recreation. (lib/resourceCache.ts `cacheMap`)

**Cache invalidation**
- `invalidateByPrefix` / `invalidateByPattern` match **string keys only**; non-string keys are skipped silently. `invalidateByPattern` is flag-independent — `key.search(pattern)`, never `pattern.test` (a `g` flag would skip every other key). (lib/resourceCache.ts `invalidateByPrefix` / `invalidateByPattern`, tests/invalidate-by-prefix.test.ts `does not match numeric keys with string prefix`, tests/invalidate-by-pattern.test.ts `invalidates every matching key with a g-flagged pattern`)
- `update`/`updateCacheData` return `false` on miss or expired entry (and delete the expired entry in passing). (lib/resourceCache.ts `updateCacheData`)
- LRU eviction is **global** across all scopes; runs only when `totalSize()` exceeds `maxSize` after a `setCacheData`. (lib/resourceCache.ts `setCacheData` eviction, tests/resource-cache-lru.test.ts `evicts the oldest entry globally across fetcher scopes`)
- `cleanupExpiredCache` is throttled (60s) and capped at 100 deletions per pass, counted per entry; invoked lazily from `setCacheData` and the cache-lookup phase of `run`; reaps scopes it empties, while invalidation/LRU-emptied scopes await the next throttled pass. (lib/resourceCache.ts `cleanupExpiredCache`)
- `staleTime` default differs by entry point: resources pass `staleTime ?? Infinity` (never stale); `resourceCache.set` defaults `staleTime` to `0` (always stale). (resource.ts `run`, lib/resourceCache.ts `set`)
- `invalidateResources` calls `.invalidate()` on each member synchronously (no batching/dedup of the resulting refetches). (lib/resourceCache.ts `invalidateResources`)

## Performance & memory

- **Early cache return**: two-level `Map` lookup, no promise allocation on hit. (resource.ts `run` cache phase)
- **Dedup**: shared promise + shared controller eliminate thundering-herd fetches.
- **Lazy LRU**: full sort only on `maxSize` overflow; acceptable for configured limits.
- **Throttled cleanup**: 60s + 100-entry batch.
- **Signal capture**: `currentSignal` captured before async work avoids repeated `aborted` checks.
- **Computed transform**: applied per `data()` read; always consistent with `rawData`.
- **Manual loop unrolling** (`while (i < len)` + indexed access) across cache/dedupe/flatView hot paths.
- Memory: fetcher-scoped strong `cacheMap` retains fetchers until their scope empties and cleanup reaps it; `WeakMap` dedup releases them. `dispose()` clears effects/timers/listeners but not the cache or in-flight promise.

## Testing

Follow `guides/tests.md` (rules) and `guides/code.md` (source); generic import/mock conventions live there. Tests import from the bare entry `@hellajs/resource`; `tests/bundle.test.ts` is the one `/bundle` loader, pinning export key/kind parity with the entry. Coverage target is `dist/`. `resetTestState()` also restores `resourceCache`'s default config (`maxSize: 1000`, `enableLRU: true`) and marks the browser online — both survive `resetResource()` — so no test file re-asserts either; a test that changes the config or dispatches `offline` needs no restore hook. Shared fixtures, assertion helpers, and setup helpers in `tests/helpers.ts` (`mockUser`, `mockPosts`, `expectAbortError`, `expectErrorMessage`, `expectNoUnhandledRejection` — spies Node's `unhandledRejection` event, the assertable form of a never-rejects contract; `countingFetcher`, `trackStatus`, `setVisibility`/`restoreVisibility`, `countingSignal`, `waitFor`, `track`/`disposeTracked`). The lifecycle suites (`focus`, `polling`, `reconnect`, `offline-pausing`) wrap every resource in `track(resource(…))` and register `afterEach(disposeTracked)` — `resetTestState()` reaches none of a resource's `document`/`window` listeners or polling timers, so an undisposed resource leaks them into later tests; a mid-test `abort()`/`reset()`/`dispose()` followed by the hook's second dispose is safe. The deferred-promise handshake is `deferred()` from `@utils/test-helpers.js`. Time-sensitive cache/TTL tests mock `Date.now`. GC assertions use a WeakRef on the dropped reference: the canary rides an async IIFE that fully unwinds (a direct test-local fetcher survives every `gc()` — V8 conservative stack scanning pins objects from stale words in still-live frames), then an async macrotask hop precedes repeated `gc()` passes (a single pass can leave weak targets un-swept; `NODE_OPTIONS=--expose-gc` delivers `gc()` to vp-test forks), and no post-settle access to the resource under test (see `tests/cache-scope-gc.test.ts`). Assert settlement via module state (e.g. `resourceCache.map.size`), never via the resource, and run hop+GC+deref only after the function that created or accessed the resource has returned: conservative stack scanning retains the closure graph of still-live frames, so an in-body deref false-pins even with no hellajs-owned reference left. Run with `vp run coverage resource`.
</resource-package-instructions>

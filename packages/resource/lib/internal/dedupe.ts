/**
 * Request deduplication map and accessors, keyed by fetcher then cache key.
 *
 * The outer container is a WeakMap keyed by fetcher function so entries are
 * reclaimed when a fetcher is garbage-collected. The inner map stays a strong
 * Map since inner keys can be primitives. WeakMap has no .clear(); a full
 * reset (`resetDedupe`) reassigns a new instance rather than iterating.
 */

/**
 * An in-flight request shared between deduplicated callers.
 * @template T - The value the shared promise settles with
 * @internal
 */
export interface OngoingRequest<T = unknown> {
  promise: Promise<T>;
  abortController: AbortController;
}

/** Nested WeakMap tracking ongoing requests keyed by fetcher then cache key to prevent cross-fetcher collisions. */
let ongoingRequestsMap = new WeakMap<object, Map<unknown, OngoingRequest>>();

/**
 * @internal
 * Resets the deduplication map, releasing all in-flight request registrations.
 * Since WeakMap has no .clear(), a new instance is assigned.
 */
export function resetDedupe() {
  ongoingRequestsMap = new WeakMap();
}

/**
 * @internal
 * Gets the ongoing (in-flight) request for a fetcher + cache key, if one exists.
 * @template T - The value the shared promise settles with
 * @param fetcher - The fetcher function identifying the cache scope
 * @param cacheKey - The cache key within the fetcher scope
 * @returns The ongoing request, or undefined if none exists
 */
export function getOngoing<T>(fetcher: object, cacheKey: unknown): OngoingRequest<T> | undefined {
  return ongoingRequestsMap.get(fetcher)?.get(cacheKey) as OngoingRequest<T> | undefined;
}

/**
 * @internal
 * Registers an ongoing request for a fetcher + cache key so concurrent callers can deduplicate against it.
 * @param fetcher - The fetcher function identifying the cache scope
 * @param cacheKey - The cache key within the fetcher scope
 * @param request - The in-flight request to share
 */
export function setOngoing(fetcher: object, cacheKey: unknown, request: OngoingRequest): void {
  let fetcherMap = ongoingRequestsMap.get(fetcher);
  if (!fetcherMap) {
    fetcherMap = new Map();
    ongoingRequestsMap.set(fetcher, fetcherMap);
  }
  fetcherMap.set(cacheKey, request);
}

/**
 * @internal
 * Removes the ongoing request entry for a fetcher + cache key only when the
 * registered entry is still the given request — a superseding registration
 * (e.g. a force fetch overwriting the slot) is left intact.
 * @param fetcher - The fetcher function identifying the cache scope
 * @param cacheKey - The cache key within the fetcher scope
 * @param request - The in-flight request expected to still be registered
 */
export function deleteOngoingIf(fetcher: object, cacheKey: unknown, request: OngoingRequest): void {
  const fetcherMap = ongoingRequestsMap.get(fetcher);
  if (fetcherMap?.get(cacheKey) === request) fetcherMap.delete(cacheKey);
}

/**
 * @internal
 * Builds one request's deferred promise and dedup registration — the single
 * source for `run` and `prefetch`. The rejection handler is attached whether
 * the request is registered or not: a request that fails with no joiner must
 * not surface a global unhandled rejection (`fetch()` never rejects by
 * contract; `prefetch()` rethrows to its caller). `release()` compare-and-deletes
 * the registration, so a force fetch that superseded this request keeps its own.
 * @template T - The value the request settles with
 * @param fetcher - The fetcher function identifying the cache scope
 * @param cacheKey - The cache key within the fetcher scope
 * @param abortController - The controller the request runs under; joiners adopt it
 * @param register - Whether to register the request for deduplication
 * @returns The request's promise, its settle functions, the registration, and `release()`
 */
export function createOngoing<T>(
  fetcher: object,
  cacheKey: unknown,
  abortController: AbortController,
  register: boolean,
): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
  request: OngoingRequest<T>;
  release: () => void;
} {
  let resolveRequest!: (value: T) => void;
  let rejectRequest!: (error: unknown) => void;
  const promise = new Promise<T>((resolve, reject) => {
    resolveRequest = resolve;
    rejectRequest = reject;
  });
  promise.catch(() => {});

  const request: OngoingRequest<T> = { promise, abortController };
  if (register) setOngoing(fetcher, cacheKey, request);

  const release = () => {
    if (register) deleteOngoingIf(fetcher, cacheKey, request);
  };

  return { promise, resolve: resolveRequest, reject: rejectRequest, request, release };
}

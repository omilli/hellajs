import {
  signal,
  computed,
  effect,
  untracked,
  isFunction,
  isString,
  isNumber,
  isObject,
  hasWindow,
} from "./internal/core";
import type {
  ResourceOptions,
  Resource,
  ResourceError,
  Fetcher,
  FetchOptions,
} from "./types/resource";
import {
  cleanupExpiredCache,
  setCacheData,
  getCacheData,
  isStale,
  getCacheEntry,
  deleteCacheData,
  resourceCache,
} from "./resourceCache";
import { isAbortError, categorizeError } from "./internal/errors";
import { resolveRetryConfig, fetchWithRetry } from "./internal/retry";
import { wireRequestControls } from "./internal/abort";
import { createPolling } from "./internal/polling";
import { createFocus, createReconnect } from "./internal/lifecycle";
import { createOngoing, getOngoing } from "./internal/dedupe";
import { stableKey } from "./internal/key";
import { structuralShare } from "./internal/structural";

/**
 * Creates a reactive resource for data fetching with string URL.
 * Provides cache-first fetching, manual control, and reactive state management.
 * @template T - The expected data type
 * @template TTransformed - The transformed data type after transform
 * @param url - The URL endpoint to fetch from
 * @param options - Configuration options for the resource
 * @returns A resource object with reactive state and control methods
 * @throws {Error} When fetcher is not a string URL or function, options is not an object, or cacheTime/staleTime is not a non-negative number.
 */
export function resource<T = unknown, TTransformed = T>(
  url: string,
  options?: Omit<ResourceOptions<T, string, TTransformed>, "key">,
): Resource<TTransformed, T>;

/**
 * Creates a reactive resource for data fetching with custom fetcher.
 * Provides cache-first fetching, manual control, and reactive state management.
 * @template T - The expected data type
 * @template K - The cache key type
 * @template TTransformed - The transformed data type after transform
 * @param fetcher - Custom async function that performs the data fetching
 * @param options - Configuration options for the resource
 * @returns A resource object with reactive state and control methods
 * @throws {Error} When fetcher is not a string URL or function, options is not an object, or cacheTime/staleTime is not a non-negative number.
 */
export function resource<T, K = undefined, TTransformed = T>(
  fetcher: Fetcher<T, K>,
  options?: ResourceOptions<T, K, TTransformed>,
): Resource<TTransformed, T>;

export function resource<T, K = undefined, TTransformed = T>(
  fetcher: Fetcher<T, K> | string,
  options: ResourceOptions<T, K, TTransformed> = {},
): Resource<TTransformed, T> {
  if (!isString(fetcher) && !isFunction(fetcher))
    throw new Error(
      "[resource] resource: fetcher must be a string URL or function, received " + typeof fetcher,
    );
  if (!isObject(options) || Array.isArray(options))
    throw new Error("[resource] resource: options must be an object, received " + options);
  if (
    options.cacheTime !== undefined &&
    (!isNumber(options.cacheTime) || Number.isNaN(options.cacheTime) || options.cacheTime < 0)
  )
    throw new Error(
      "[resource] resource: cacheTime must be a non-negative number, received " + options.cacheTime,
    );
  if (
    options.staleTime !== undefined &&
    (!isNumber(options.staleTime) || Number.isNaN(options.staleTime) || options.staleTime < 0)
  )
    throw new Error(
      "[resource] resource: staleTime must be a non-negative number, received " + options.staleTime,
    );

  if (isString(fetcher))
    return resource<T, string, TTransformed>(
      async (key: string) => {
        const { ok, status, statusText, json } = await fetch(key);
        if (!ok) throw new Error(`HTTP ${status}: ${statusText}`);
        return json();
      },
      { ...options, key: fetcher } as unknown as ResourceOptions<T, string, TTransformed>,
    );

  // Always a function after the string overload; the const preserves the Fetcher
  // type across closures so it satisfies the dedupe WeakMap's object key.
  const fetcherFn: Fetcher<T, K> = fetcher;

  const rawData = signal<T | undefined>(options.initialData);
  const transformFn = options.transform;
  const data = transformFn
    ? computed(() => {
        const current = rawData();
        return current === undefined ? undefined : transformFn(current);
      })
    : computed(() => rawData() as unknown as TTransformed);

  const error = signal<ResourceError | undefined>(undefined);
  const isLoading = signal(false);
  const isFetching = signal(false);
  const paused = signal(false);
  const {
    enabled = true,
    refetchOnKeyChange = false,
    keepPreviousData = true,
    deduplicate = true,
    structuralSharing = false,
    cacheTime = 0,
    staleTime,
    revalidateOnStale = true,
    timeout,
    abortSignal,
    retry = 0,
    retryDelay = 1000,
    refetchInterval,
    refetchIntervalInBackground = false,
    refetchOnWindowFocus = false,
    refetchOnReconnect = false,
    pauseWhenOffline = false,
    invalidates,
    key = () => undefined as unknown as K,
  } = options;

  /**
   * Resolves the key value, handling both function and static value cases
   */
  const resolveKey = () => (isFunction(key) ? (key as () => K)() : key);

  const enabledIsFn = isFunction(enabled);
  /**
   * Resolves the enabled flag, evaluating the getter reactively when provided as a function
   */
  const isEnabled = () => (enabledIsFn ? (enabled as () => boolean)() : enabled);

  /**
   * Writes error/loading/fetching state; fires onError only for a truthy error
   */
  const applyState = (err?: unknown, loading?: boolean, fetching?: boolean) => {
    error(err ? categorizeError(err) : undefined);
    isLoading(loading ?? false);
    isFetching(fetching ?? false);
    if (err) options.onError?.(err);
  };

  /**
   * Handles success/abort scenarios with special abort error handling
   */
  const handleSuccessError = (err?: unknown) => {
    if (isAbortError(err)) {
      isLoading(false);
      isFetching(false);
    } else {
      applyState(err);
    }
  };

  /**
   * Handles successful data retrieval
   */
  const handleSuccess = (result: T) => {
    rawData(result);
    isLoading(false);
    isFetching(false);
    options.onSuccess?.(result);
  };

  /**
   * Cleans up current abort controller and returns new one
   */
  const cleanAbort = (controller?: AbortController) => {
    // Switching to the controller already held — a dedup join onto this
    // resource's own in-flight request — must not abort it
    if (currentAbortController && currentAbortController !== controller)
      currentAbortController.abort();
    return controller || new AbortController();
  };

  /** Settles the deferred promise and cleans up this request's dedup registration. */
  const settleRun = <R>(settle: (value: R) => void, value: R, request: { release: () => void }) => {
    settle(value);
    request.release();
  };

  let currentAbortController: AbortController | undefined;
  /** Live mutation controllers — one per in-flight `mutate()`, self-removed on settle. */
  let mutationControllers: Set<AbortController> | undefined;
  /** Force flag of the fetch deferred by offline pausing — replayed on reconnect. */
  let stashedForce = false;

  const polling = createPolling<TTransformed>({
    refetchInterval,
    refetchIntervalInBackground,
    data,
    run,
  });
  const focus = createFocus(run);
  const reconnect = createReconnect(run);

  /**
   * Core fetch logic with caching, deduplication, and abort handling.
   * @param force - When true, bypasses cache and deduplication
   * @param manual - When true, bypasses reactive enabled checks (manual fetch)
   * @returns Promise resolving with the data on cache hit (including SWR-stale), dedup join, or network success; `undefined` on error, skip, SSR, offline-defer (`pauseWhenOffline`), or abort-supersede. Never rejects — errors surface via `error()`/`onError`.
   */
  async function run(force = false, manual = false) {
    if (!hasWindow()) return;
    if (!untracked(isEnabled) && !(manual && enabledIsFn)) return;

    // Offline deferral: stash the fetch intent for the reconnect listener — no
    // fetcher call, no error state. Proceeding online clears the deferral flag.
    if (pauseWhenOffline) {
      if (!resourceCache.isOnline()) {
        paused(true);
        stashedForce = force;
        return;
      }
      paused(false);
    }

    const rawKey = untracked(resolveKey);
    // Structural key: cache and dedup compare plain objects/arrays by shape,
    // while the fetcher receives the raw key unchanged
    const normalizedKey = stableKey(rawKey);

    if (!force) {
      if (cacheTime) {
        cleanupExpiredCache();
        const entry = getCacheEntry<T>(fetcherFn, normalizedKey);

        if (entry) {
          entry.lastAccess = Date.now();
          rawData(entry.data);
          applyState();

          // SWR: Only when staleTime is explicitly configured and triggers background refetch
          if (staleTime !== undefined && isStale(entry) && revalidateOnStale) {
            isFetching(true);
            // Don't await - background fetch
            run(true);
          }

          return entry.data;
        }
      }

      if (deduplicate) {
        const ongoing = getOngoing<T>(fetcherFn, normalizedKey);

        if (ongoing) {
          const { promise, abortController } = ongoing;
          currentAbortController = cleanAbort(abortController);
          // isLoading only true if no data at all, isFetching always true
          const hasData = untracked(rawData) !== undefined;
          applyState(undefined, !hasData, true);
          try {
            if (!abortController.signal.aborted) {
              const shared = await promise;
              // The owner settles before this continuation runs; an abort in between must win.
              if (abortController.signal.aborted) {
                isLoading(false);
                isFetching(false);
                return;
              }
              handleSuccess(shared);
              return shared;
            }
            // Joined an already-aborted request: the shared await is skipped
            // and the owner's settle never clears this resource's flags —
            // mirror handleSuccessError's AbortError path.
            isLoading(false);
            isFetching(false);
          } catch (err) {
            handleSuccessError(err);
          }
          return;
        }
      }
    }

    currentAbortController = cleanAbort();
    const releaseControls = wireRequestControls(currentAbortController, { timeout, abortSignal });

    const currentSignal = currentAbortController.signal;
    // isLoading only true if no data at all, isFetching always true
    const hasData = untracked(rawData) !== undefined;
    applyState(undefined, !hasData, true);

    const retryConfig = resolveRetryConfig(retry, retryDelay);

    const request = createOngoing<T>(fetcherFn, normalizedKey, currentAbortController, deduplicate);

    // Request loop shared with prefetch; post-processing order preserved.
    try {
      const result = await fetchWithRetry(() => fetcherFn(rawKey), {
        signal: currentSignal,
        retryConfig,
      });

      const shared = structuralSharing
        ? structuralShare<T>(untracked<T | undefined>(rawData), result)
        : result;
      setCacheData(fetcherFn, normalizedKey, shared, cacheTime, staleTime ?? Infinity);
      !currentSignal.aborted && handleSuccess(shared);
      settleRun(request.resolve, shared, request);
      // Superseded-by-abort fetches never applied the data — resolve without it
      return currentSignal.aborted ? undefined : shared;
    } catch (err) {
      handleSuccessError(err);
      settleRun(request.reject, err, request);
    } finally {
      releaseControls();
    }
  }

  /**
   * Clears cache entry and triggers fresh request
   */
  const invalidate = () => {
    deleteCacheData(fetcherFn, stableKey(untracked(resolveKey)));
    run(true);
  };

  // Initialize effect system with optional key-change refetching
  // When user provides an explicit key, skip fetches while it's null/undefined
  const hasExplicitKey = Object.hasOwn(options, "key");

  // Polling arms on (refetchInterval, enabled) alone — independent of auto-fetch.
  // Arms once: at creation when enabled, or on the first truthy enabled evaluation
  // inside the effect. Key changes never reset the cadence; reset() re-arms, abort() does not.
  let pollingArmed = false;

  // Key-change tracking for keepPreviousData:false — updated on every key
  // evaluation inside the effect; enabled flips re-run with an unchanged key.
  let hasPrevKey = false;
  let prevKey: unknown;

  /** Arms the polling timer once, keyed on refetchInterval and enabled alone. */
  const armPolling = () => {
    if (refetchInterval && !pollingArmed) {
      pollingArmed = true;
      polling.setup();
    }
  };

  const cleanupEffect = effect(() => {
    if (isEnabled()) {
      armPolling();
      if (refetchOnKeyChange) {
        const keyVal = resolveKey(); // Track key reactively
        // Same identity the cache and dedup use: a rebuilt object key with the same
        // shape is not a change; reference-keyed shapes keep reference semantics.
        const normalized = stableKey(keyVal);
        const keyChanged = hasPrevKey && normalized !== prevKey;
        prevKey = normalized;
        hasPrevKey = true;
        if (!hasExplicitKey || keyVal != null) {
          // A key change with keepPreviousData:false is a fresh load — the old
          // key's data no longer describes the resource
          if (keyChanged && !keepPreviousData) rawData(undefined);
          run(false); // Auto-fetch on key change
        }
      }
    }
  });

  // Set up polling synchronously during initialization
  if (untracked(isEnabled)) armPolling();

  // Set up focus listener synchronously during initialization
  if (refetchOnWindowFocus) {
    focus.setup();
  }

  // Set up reconnect listener synchronously during initialization
  if (refetchOnReconnect) {
    reconnect.setup();
  }

  // Set up offline-pause listener synchronously during initialization.
  // Fires only for a live deferral — an online event with nothing stashed never
  // triggers a fetch (that is refetchOnReconnect's job).
  const clearOfflinePause = pauseWhenOffline
    ? resourceCache.onOnlineChange((online) => {
        if (online && paused()) {
          paused(false);
          run(stashedForce);
        }
      })
    : undefined;

  /** Clears polling, focus, reconnect, and offline-pause listeners and the paused flag. */
  const clearListeners = () => {
    polling.clear();
    focus.clear();
    reconnect.clear();
    clearOfflinePause?.();
    paused(false);
  };

  /**
   * Aborts current request and resets resource to initial state.
   * Polling stops permanently — unlike reset(), it does not re-arm;
   * recreate the resource to resume polling.
   */
  const abort = () => {
    clearListeners();
    if (currentAbortController) {
      currentAbortController.abort();
      currentAbortController = undefined;
    }
    mutationControllers?.forEach((controller) => controller.abort());
    rawData(options.initialData);
    applyState();
  };

  /**
   * Computed status based on current isLoading, error, and data states
   */
  const status = () => {
    if (isLoading()) return "loading";
    if (error()) return "error";

    const currentData = rawData();
    // Check if we're still in initial state
    if (currentData === options.initialData) return "idle";
    if (currentData !== undefined) return "success";
    return "idle";
  };

  /** Gets the current cache key without creating a reactive dependency. */
  const cacheKey = () => untracked(resolveKey);

  /**
   * Sets the resource data to a new value or updates it using a function.
   * @param updater - New data or updater function to modify existing cached data
   */
  const setData = (updater: T | ((old: T | undefined) => T)) => {
    if (updater === undefined)
      throw new Error("[resource] setData: updater is required, received undefined");
    const key = stableKey(cacheKey());
    let value: T;

    if (isFunction(updater)) {
      // Get old value from cache first, fallback to current rawData
      const cachedOld = cacheTime ? (getCacheData(fetcherFn, key) as T | undefined) : undefined;
      const oldValue = cachedOld !== undefined ? cachedOld : rawData();
      value = (updater as (old: T | undefined) => T)(oldValue);
    } else {
      value = updater as T;
    }

    rawData(value);
    setCacheData(fetcherFn, key, value, cacheTime, staleTime ?? Infinity);
  };

  /**
   * Executes a mutation against the resource's fetcher with abort, timeout, and retry support.
   * Invokes onMutate, onSuccess/onError, and onSettled hooks; bypasses cache and deduplication.
   * Concurrent mutations run independently — each call owns its abort controller and its
   * onMutate context; only `abort()` (or per-call timeout/abortSignal) cancels it.
   * @param variables - Argument passed to the fetcher for the mutation
   * @returns The raw fetcher result on success
   * @throws {Error} Rejects with the mutation error on failure, with a `DOMException` (AbortError)
   * when aborted, or with a throwing callback's own error — a success-path `onSettled` throw
   * never flips the resource to `error`, and `invalidates` is skipped.
   */
  const mutate = async <TVariables = unknown>(variables: TVariables): Promise<T> => {
    const controller = new AbortController();
    (mutationControllers ??= new Set()).add(controller);
    const releaseControls = wireRequestControls(controller, { timeout, abortSignal });
    const requestSignal = controller.signal;
    const retryConfig = resolveRetryConfig(retry, retryDelay);
    // Per-call rollback context: concurrent mutations never see each other's snapshots
    let ctx: unknown;

    try {
      const hasData = untracked(rawData) !== undefined;
      applyState(undefined, !hasData, true);

      // Fetch-only region: failures here map to resource error state and the
      // error-flavor onSettled. The settlement below must never route back in —
      // a success-path onSettled throw rejects without a second settlement.
      let result: T;
      try {
        ctx = options.onMutate ? await options.onMutate(variables) : undefined;
        result = await fetchWithRetry(
          () => (fetcherFn as unknown as (vars: TVariables) => Promise<T>)(variables),
          { signal: requestSignal, retryConfig },
        );
      } catch (err) {
        if (!requestSignal.aborted) {
          handleSuccessError(err);
          await options.onSettled?.(undefined, err, variables, ctx);
        }

        throw err;
      }

      if (requestSignal.aborted) throw new DOMException("Mutation was aborted", "AbortError");

      handleSuccess(result);
      await options.onSettled?.(result, undefined, variables, ctx);
      if (invalidates) {
        let i = 0;
        const len = invalidates.length;
        while (i < len) {
          const item = invalidates[i++]!;
          if (isString(item)) {
            resourceCache.invalidateByPrefix(item);
          } else {
            resourceCache.invalidateByPattern(item);
          }
        }
      }
      return result;
    } finally {
      // Abort path never reaches handleSuccessError (the catch guards on
      // !requestSignal.aborted), so clear both activity flags here; error stays
      // unset for AbortError.
      if (requestSignal.aborted) {
        isLoading(false);
        isFetching(false);
      }
      mutationControllers?.delete(controller);
      releaseControls();
    }
  };

  /**
   * Returns the resource to its initial state. Reusable after calling.
   * Resets data to initialData and clears error state; focus/reconnect listeners are cleared.
   * Polling restarts at its interval (abort() stops it permanently; recreate to resume).
   */
  const reset = () => {
    clearListeners();
    pollingArmed = false;
    armPolling();
    rawData(options.initialData);
    applyState();
  };

  /** Returns true when the resource status is idle (never fetched or reset to initial state). */
  const isIdle = () => status() === "idle";

  /**
   * One-way teardown. The resource is dead after calling.
   * Clears all timers, listeners, and reactive effects. The resource cannot be reused.
   * Use reset() to return to initial state while keeping the resource usable.
   */
  const dispose = () => {
    clearListeners();
    cleanupEffect();
  };

  return {
    data,
    error,
    isLoading,
    isFetching,
    isIdle,
    isPaused: paused,
    status,
    fetch: (opts?: FetchOptions) => run(opts?.force ?? false, true),
    abort,
    invalidate,
    setData,
    cacheKey,
    mutate,
    reset,
    dispose,
  };
}

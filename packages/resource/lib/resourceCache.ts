import type {
  CacheEntry,
  CacheConfig,
  CacheUpdate,
  ResourceCache,
  CacheMapView,
  PrefetchOptions,
} from "./types/cache";
import type { Resource } from "./types/resource";
import { isFunction, isString, isNumber, isBoolean, isObject } from "./internal/core";
import { resolveRetryConfig, fetchWithRetry } from "./internal/retry";
import { wireRequestControls } from "./internal/abort";
import { createOngoing, getOngoing } from "./internal/dedupe";
import { stableKey } from "./internal/key";
import { isOnline, onOnlineChange, resetOnline } from "./internal/online";

let cacheConfig: CacheConfig = {
  maxSize: 1000,
  enableLRU: true,
};

const PUBLIC_SCOPE = Symbol("public");

/** @internal Two-level Map<scope, Map<key, CacheEntry>> — the global cache store. */
export const cacheMap = new Map<unknown, Map<unknown, CacheEntry<unknown>>>();

let lastCleanupTime = 0;

/** Gets the inner cache Map for a scope, creating and registering it on first access. */
function getScope(scope: unknown): Map<unknown, CacheEntry<unknown>> {
  let inner = cacheMap.get(scope);
  if (!inner) {
    inner = new Map();
    cacheMap.set(scope, inner);
  }
  return inner;
}

/** Counts the total number of cache entries across all fetcher scopes. */
function totalSize(): number {
  let size = 0;
  const scopes = Array.from(cacheMap.values());
  let i = 0;
  const len = scopes.length;
  while (i < len) size += scopes[i++]!.size;
  return size;
}

/** @internal Entry TTL check: true when now - timestamp > staleTime (Infinity = never stale). */
export function isStale<T>(entry: CacheEntry<T>): boolean {
  if (entry.staleTime === Infinity) return false;
  return Date.now() - entry.timestamp > entry.staleTime;
}

/** @internal Entry TTL check: true when now - timestamp >= cacheTime (expired). */
export function isExpired<T>(entry: CacheEntry<T>, now = Date.now()): boolean {
  return now - entry.timestamp >= entry.cacheTime;
}

/** @internal Batch deletes TTL-expired entries and reaps emptied scopes; throttled to 60s, 100-entry cap. */
export function cleanupExpiredCache() {
  const now = Date.now();

  if (lastCleanupTime && now - lastCleanupTime < 60000) return;

  lastCleanupTime = now;
  let cleanedCount = 0;

  const scopes = Array.from(cacheMap.entries());
  let si = 0;
  const sLen = scopes.length;
  while (si < sLen) {
    const [scope, inner] = scopes[si++]!;
    const entries = Array.from(inner.entries());
    let i = 0;
    const len = entries.length;
    while (i < len) {
      if (cleanedCount >= 100) break;
      const [key, entry] = entries[i++]!;
      if (isExpired(entry, now)) {
        inner.delete(key);
        cleanedCount++;
      }
    }
    if (inner.size === 0) cacheMap.delete(scope);
  }
}

/** @internal Writes data to the cache scope; no-op when cacheTime is 0. */
export function setCacheData<T>(
  scope: unknown,
  key: unknown,
  data: T,
  cacheTime = 0,
  staleTime = 0,
): void {
  if (!cacheTime) return;

  cleanupExpiredCache();

  const now = Date.now();
  getScope(scope).set(key, {
    data,
    timestamp: now,
    cacheTime,
    staleTime,
    lastAccess: now,
  } as CacheEntry<T>);

  const maxSize = cacheConfig.maxSize;
  if (maxSize && cacheConfig.enableLRU) {
    const size = totalSize();
    if (size > maxSize) {
      const entriesToEvict = size - maxSize;

      const allEntries: Array<{ scope: unknown; key: unknown; lastAccess: number }> = [];
      const scopeEntries = Array.from(cacheMap.entries());
      let si = 0;
      const sLen = scopeEntries.length;
      while (si < sLen) {
        const [scopeRef, inner] = scopeEntries[si++]!;
        const innerEntries = Array.from(inner.entries());
        let i = 0;
        const len = innerEntries.length;
        while (i < len) {
          const [entryKey, entry] = innerEntries[i++]!;
          allEntries.push({ scope: scopeRef, key: entryKey, lastAccess: entry.lastAccess });
        }
      }
      allEntries.sort((a, b) => a.lastAccess - b.lastAccess);

      let i = 0;
      while (i < entriesToEvict) {
        const entry = allEntries[i++]!;
        cacheMap.get(entry.scope)?.delete(entry.key);
      }
    }
  }
}

/** @internal TTL-valid lookup that refreshes lastAccess and deletes expired entries. */
export function getCacheData<T = unknown>(scope: unknown, key: unknown): T | undefined {
  const inner = cacheMap.get(scope);
  if (!inner) return undefined;

  const entry = inner.get(key) as CacheEntry<T> | undefined;
  if (!entry) return undefined;

  if (isExpired(entry)) {
    inner.delete(key);
    return undefined;
  }

  entry.lastAccess = Date.now();
  return entry.data;
}

/** @internal In-place entry mutation; returns false on miss or TTL expiry. */
export function updateCacheData<T>(
  scope: unknown,
  key: unknown,
  updater: T | ((old: T | undefined) => T),
): boolean {
  const inner = cacheMap.get(scope);
  if (!inner) return false;

  const entry = inner.get(key) as CacheEntry<T> | undefined;
  if (!entry) return false;

  if (isExpired(entry)) {
    inner.delete(key);
    return false;
  }

  const newData = isFunction(updater)
    ? (updater as (old: T | undefined) => T)(entry.data)
    : (updater as T);

  entry.data = newData;
  entry.lastAccess = Date.now();
  return true;
}

/** @internal TTL-valid scoped lookup; an expired entry is left in place for cleanupExpiredCache (run's cache phase does not delete on read). */
export function getCacheEntry<T>(scope: unknown, key: unknown): CacheEntry<T> | undefined {
  const entry = cacheMap.get(scope)?.get(key) as CacheEntry<T> | undefined;
  if (!entry) return undefined;
  if (isExpired(entry)) return undefined;
  return entry;
}

/** @internal Deletes one key from one scope; no-op on a missing scope or key. */
export function deleteCacheData(scope: unknown, key: unknown): void {
  cacheMap.get(scope)?.delete(key);
}

const flatView: CacheMapView = {
  get size() {
    return totalSize();
  },
  get(key: unknown) {
    const normalized = stableKey(key);
    const scopes = Array.from(cacheMap.values());
    let i = 0;
    const len = scopes.length;
    while (i < len) {
      const inner = scopes[i++]!;
      const entry = inner.get(normalized) as CacheEntry<unknown> | undefined;
      if (entry && !isExpired(entry)) return entry;
    }
    return undefined;
  },
  has(key: unknown) {
    return flatView.get(key) !== undefined;
  },
  clear() {
    cacheMap.clear();
  },
};

/**
 * @internal
 * Resets cache state: clears the cache map, online callbacks, and cleanup throttle.
 */
export function resetCacheState() {
  cacheMap.clear();
  resetOnline();
  lastCleanupTime = 0;
}

/** Removes every entry matching a key from all fetcher scopes. */
function invalidateGlobal(key: unknown): void {
  const normalized = stableKey(key);
  const scopes = Array.from(cacheMap.values());
  let i = 0;
  const len = scopes.length;
  while (i < len) scopes[i++]!.delete(normalized);
}

/** Updates the first TTL-valid entry matching a key across every fetcher scope. */
function updateGlobal(key: unknown, updater: unknown): boolean {
  const scopes = Array.from(cacheMap.entries());
  let i = 0;
  const len = scopes.length;
  while (i < len) {
    const [scope] = scopes[i++]!;
    if (updateCacheData(scope, key, updater)) return true;
  }
  return false;
}

/** Global cache singleton with cross-scope set/get/update/invalidate operations. */
export const resourceCache: ResourceCache = {
  get map() {
    return flatView;
  },
  get config() {
    return { ...cacheConfig };
  },
  setConfig: (config: Partial<CacheConfig>) => {
    if (!isObject(config) || Array.isArray(config))
      throw new Error("[resource] setConfig: config must be an object, received " + config);
    if (
      config.maxSize !== undefined &&
      (!isNumber(config.maxSize) || Number.isNaN(config.maxSize) || config.maxSize < 0)
    )
      throw new Error(
        "[resource] setConfig: maxSize must be a non-negative number, received " + config.maxSize,
      );
    if (config.enableLRU !== undefined && !isBoolean(config.enableLRU))
      throw new Error(
        "[resource] setConfig: enableLRU must be a boolean, received " + config.enableLRU,
      );
    cacheConfig = { ...cacheConfig, ...config };
  },
  set: <K, T>(key: K, data: T, cacheTime: number, staleTime = 0) => {
    if (cacheTime === undefined)
      throw new Error("[resource] set: cacheTime is required, received undefined");
    if (!isNumber(cacheTime) || Number.isNaN(cacheTime) || cacheTime < 0)
      throw new Error(
        "[resource] set: cacheTime must be a non-negative number, received " + cacheTime,
      );
    if (
      staleTime !== undefined &&
      (!isNumber(staleTime) || Number.isNaN(staleTime) || staleTime < 0)
    )
      throw new Error(
        "[resource] set: staleTime must be a non-negative number, received " + staleTime,
      );
    setCacheData(PUBLIC_SCOPE, stableKey(key), data, cacheTime, staleTime);
    return key;
  },
  get: <T = unknown>(key: unknown): T | undefined => {
    const normalized = stableKey(key);
    const scopeEntries = Array.from(cacheMap.entries());
    let i = 0;
    const len = scopeEntries.length;
    while (i < len) {
      const [, inner] = scopeEntries[i++]!;
      const entry = inner.get(normalized) as CacheEntry<T> | undefined;
      if (!entry) continue;
      if (isExpired(entry)) {
        inner.delete(normalized);
        continue;
      }
      entry.lastAccess = Date.now();
      return entry.data;
    }
    return undefined;
  },
  update: <T>(key: unknown, updater: T | ((old: T | undefined) => T)): boolean => {
    if (updater === undefined)
      throw new Error("[resource] update: updater is required, received undefined");
    return updateGlobal(stableKey(key), updater);
  },
  cleanup: cleanupExpiredCache,
  updateMultiple: <T>(updates: Array<CacheUpdate<T>>) => {
    let i = 0;
    const len = updates.length;
    while (i < len) {
      if (updates[i++]!.updater === undefined)
        throw new Error("[resource] updateMultiple: updater is required, received undefined");
    }
    let ui = 0;
    const uLen = updates.length;
    while (ui < uLen) {
      const { key, updater } = updates[ui++]!;
      updateGlobal(stableKey(key), updater);
    }
  },
  invalidate: invalidateGlobal,
  invalidateMultiple: (keys: unknown[]) => {
    let i = 0;
    const len = keys.length;
    while (i < len) invalidateGlobal(keys[i++]!);
  },
  invalidateByPrefix: (prefix: string) => {
    let count = 0;
    const scopes = Array.from(cacheMap.values());
    let si = 0;
    const sLen = scopes.length;
    while (si < sLen) {
      const inner = scopes[si++]!;
      const keysToDelete: unknown[] = [];
      const keys = Array.from(inner.keys());
      let i = 0;
      const len = keys.length;
      while (i < len) {
        const key = keys[i++]!;
        if (isString(key) && key.startsWith(prefix)) {
          keysToDelete.push(key);
        }
      }
      let ki = 0;
      const kLen = keysToDelete.length;
      while (ki < kLen) {
        inner.delete(keysToDelete[ki++]!);
        count++;
      }
    }
    return count;
  },
  invalidateByPattern: (pattern: RegExp) => {
    let count = 0;
    const scopes = Array.from(cacheMap.values());
    let si = 0;
    const sLen = scopes.length;
    while (si < sLen) {
      const inner = scopes[si++]!;
      const keysToDelete: unknown[] = [];
      const keys = Array.from(inner.keys());
      let i = 0;
      const len = keys.length;
      while (i < len) {
        const key = keys[i++]!;
        if (isString(key) && key.search(pattern) !== -1) {
          keysToDelete.push(key);
        }
      }
      let ki = 0;
      const kLen = keysToDelete.length;
      while (ki < kLen) {
        inner.delete(keysToDelete[ki++]!);
        count++;
      }
    }
    return count;
  },
  invalidateAll: () => {
    const count = totalSize();
    cacheMap.clear();
    return count;
  },
  invalidateResources: (resources: Array<Pick<Resource<unknown>, "invalidate">>) => {
    let i = 0;
    const len = resources.length;
    while (i < len) resources[i++]!.invalidate();
  },
  isOnline,
  onOnlineChange,
  prefetch: async <T, K>(options: PrefetchOptions<T, K>): Promise<T> => {
    if (!isObject(options))
      throw new Error("[resource] prefetch: options must be an object, received " + typeof options);
    if (!isFunction(options.fetcher))
      throw new Error(
        "[resource] prefetch: fetcher must be a function, received " + typeof options.fetcher,
      );

    const {
      fetcher,
      key,
      cacheTime = 0,
      staleTime,
      timeout,
      abortSignal,
      retry = 0,
      retryDelay = 1000,
      deduplicate = true,
    } = options;
    // Structural key: dedup and cache compare plain objects/arrays by shape,
    // while the fetcher receives the raw key unchanged
    const normalizedKey = stableKey(key);

    // Dedup: join an in-flight same-fetcher+key request
    if (deduplicate) {
      const ongoing = getOngoing<T>(fetcher, normalizedKey);
      if (ongoing) return ongoing.promise;
    }

    const abortController = new AbortController();
    const releaseControls = wireRequestControls(abortController, { timeout, abortSignal });
    const signal = abortController.signal;

    const request = createOngoing<T>(fetcher, normalizedKey, abortController, deduplicate);

    const retryConfig = resolveRetryConfig(retry, retryDelay);

    try {
      const result = await fetchWithRetry(() => fetcher(key), { signal, retryConfig });
      setCacheData(fetcher, normalizedKey, result, cacheTime, staleTime ?? Infinity);
      request.resolve(result);
      return result;
    } catch (err) {
      request.reject(err);
      throw err;
    } finally {
      releaseControls();
      request.release();
    }
  },
};

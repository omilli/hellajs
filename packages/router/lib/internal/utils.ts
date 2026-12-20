import { isPlainObject, isString } from "./core";
import type { Crumb, Params, RouteValue, RouteWithHooks, Routes } from "../types";

/**
 * Frozen empty parameters object for memory efficiency.
 * @internal
 */
export const EMPTY_OBJECT = Object.freeze({}) as Params;

/**
 * Frozen empty crumbs array for memory efficiency.
 * @internal
 */
export const EMPTY_CRUMBS: ReadonlyArray<Crumb> = Object.freeze([]);

/**
 * Checks if a route value has nested children.
 * @internal
 * @param routeValue The route value to check.
 * @returns True if the route has children.
 */
export function hasChildren(
  routeValue: RouteValue,
): routeValue is RouteWithHooks & { children: Routes } {
  return isPlainObject(routeValue) && !!routeValue.children;
}

/**
 * Strips the base path prefix from a URL path, preserving the query string.
 * @internal
 * @param path URL path including any query string.
 * @param basePath Normalized base path (no trailing slash); empty string is an identity no-op.
 * @returns The base-less path, or the original path when the base does not prefix it.
 */
export function stripBase(path: string, basePath: string): string {
  if (!basePath) return path;
  if (path === basePath) return "/";
  if (path.startsWith(basePath + "/")) return path.slice(basePath.length);
  if (path.startsWith(basePath + "?")) return "/" + path.slice(basePath.length);
  return path;
}

/**
 * Extracts the path from the hash portion of the URL.
 * @internal
 * @returns The path from hash (without #), or "/" if empty.
 */
export function getHashPath(): string {
  const hash = window.location.hash;
  return hash ? hash.slice(1) : "/";
}

/**
 * Sorts routes by specificity for proper matching precedence.
 * @param a First route entry.
 * @param b Second route entry.
 * @returns Sort comparison result.
 */
function sortRoutesBySpecificity(
  [patternA]: [string, unknown],
  [patternB]: [string, unknown],
): number {
  const aHasWildcard = patternA.includes("*");
  const bHasWildcard = patternB.includes("*");
  if (aHasWildcard && !bHasWildcard) {
    return 1;
  }
  if (!aHasWildcard && bHasWildcard) {
    return -1;
  }

  const aSpecificity = patternA.split("/").filter(Boolean).length;
  const bSpecificity = patternB.split("/").filter(Boolean).length;
  return bSpecificity - aSpecificity;
}

/**
 * Cached route-entry lists for one route map: `nested` — sorted entries that
 * have children (nested phase); `child` — sorted non-string entries (nested
 * child levels, where childless handler objects are legitimate candidates);
 * `raw` — unsorted entries in insertion order (string-redirect scan).
 */
interface RouteEntryCache {
  nested: [string, RouteValue][];
  child: [string, RouteValue][];
  raw: [string, RouteValue | string][];
}

/**
 * Route-entry lists keyed weakly by the route-map object itself — a `router()`
 * re-init passes a fresh map (fresh cache entry), abandoned maps GC.
 */
const entryCache = new WeakMap<Routes, RouteEntryCache>();

/**
 * Checks if a route entry's value is a route (a handler or hooks object), not a redirect string.
 * @param entry The route-map entry to check.
 */
function isRouteEntry(entry: [string, RouteValue | string]): entry is [string, RouteValue] {
  return !isString(entry[1]);
}

/**
 * Returns a route map's cached entry lists, building every variant on first
 * sight of the map. In-place mutation of a registered map is not visible —
 * reconfigure `router()` with a new routes object.
 * @internal
 * @param routeMap The route map to read entries for.
 * @returns The map's cached entry lists.
 */
export function getCachedRouteEntries(routeMap: Routes): RouteEntryCache {
  let cache = entryCache.get(routeMap);
  if (!cache) {
    const raw = Object.entries(routeMap);
    cache = {
      nested: raw
        .filter(isRouteEntry)
        .filter(([, value]) => hasChildren(value))
        .sort(sortRoutesBySpecificity),
      child: raw.filter(isRouteEntry).sort(sortRoutesBySpecificity),
      raw,
    };
    entryCache.set(routeMap, cache);
  }
  return cache;
}

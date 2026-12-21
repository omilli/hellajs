import { isString, isObject, isNull, isFunction, hasWindow } from "./internal/core";
import type { RouterConfig, RouteInfo, HistoryMode } from "./types";
import {
  hooks,
  routes,
  redirects,
  notFound,
  mode,
  base,
  scrollBehavior,
  previousPath,
  inheritMeta,
} from "./internal/state";
import { route } from "./route";
import { updateRoute, historyUrl } from "./internal/resolve";
import { getHashPath, stripBase } from "./internal/utils";
import { navigate } from "./navigate";

let cleanupListener: (() => void) | null = null;

/**
 * Detaches the popstate/hashchange and click listeners via the composed cleanup closure.
 * @internal
 */
export function resetListeners() {
  cleanupListener?.();
  cleanupListener = null;
}

/**
 * Initializes the router with a map of routes and optional hooks.
 * @param config Router configuration object containing routes, hooks, redirects, and notFound handler.
 * @returns The initial route information after first resolution.
 * @throws {Error} When config is null, undefined, an array, or not an object.
 */
export function router(config: RouterConfig): RouteInfo {
  if (Array.isArray(config)) {
    throw new Error("[router] router: config must be an object, received array");
  }
  if (!isObject(config)) {
    throw new Error(
      `[router] router: config must be an object, received ${isNull(config) ? "null" : typeof config}`,
    );
  }
  if (config.base !== undefined && (!isString(config.base) || !config.base.startsWith("/"))) {
    throw new Error(
      `[router] router: base must be a '/'-prefixed string, received ${JSON.stringify(config.base)}`,
    );
  }
  routes(config.routes);
  hooks(config.hooks || {});
  redirects(config.redirects || []);
  notFound(config.notFound || null);
  scrollBehavior(config.scrollBehavior);
  inheritMeta(config.inheritMeta ?? false);

  const routerMode: HistoryMode = config.mode || "history";
  mode(routerMode);
  base(isString(config.base) ? config.base.replace(/\/+$/, "") : "");

  const intercept: boolean = config.intercept !== false;

  let initialPath: string;
  if (config.url !== undefined) {
    let parsedInitial: URL;
    try {
      parsedInitial = new URL(config.url, "http://hellajs.local");
    } catch {
      throw new Error(`[router] router: invalid url, received ${JSON.stringify(config.url)}`);
    }
    initialPath = stripBase(parsedInitial.pathname + parsedInitial.search, base());
  } else {
    initialPath =
      hasWindow() && routerMode !== "memory"
        ? routerMode === "hash"
          ? getHashPath()
          : stripBase(window.location.pathname + window.location.search, base())
        : "/";
  }

  // An explicit `url` (SSR) always re-resolves against it; the `!route().handler`
  // guard is for client re-init only, so without it a 2nd+ `router({ url })` call in
  // one process keeps the first request's route. See router SSR tests.
  if (config.url !== undefined || !route().handler) {
    route({
      ...route(),
      path: initialPath,
    });
  }

  previousPath(initialPath);

  attachListeners(routerMode, intercept);

  updateRoute();

  return route();
}

/**
 * Detaches the previous mode's listeners, then attaches the popstate/hashchange
 * listener for the active mode and, unless disabled, the same-origin click
 * interceptor — each removal composed into `cleanupListener`.
 * @param routerMode Active history mode (memory attaches nothing).
 * @param intercept Whether same-origin `<a>` clicks route through `navigate()`.
 */
function attachListeners(routerMode: HistoryMode, intercept: boolean): void {
  if (hasWindow() && isFunction(window.removeEventListener)) resetListeners();

  // Memory mode attaches no listeners: no popstate/hashchange and no click
  // interception — the route is driven by navigate() alone.
  if (hasWindow() && routerMode !== "memory") {
    let eventType: string;
    let handler: () => void;

    if (routerMode === "hash") {
      eventType = "hashchange";
      handler = () => {
        // Plain anchors (#section) change the hash without a route path — skip
        // resolution so they don't churn notFound. Only #/… hashes are routes.
        const hashPath = getHashPath();
        if (!hashPath.startsWith("/")) return;
        const verdict = updateRoute(hashPath, { isPop: true });
        if (verdict === "cancelled") {
          window.history.replaceState(null, "", historyUrl(previousPath()));
        }
      };
    } else {
      eventType = "popstate";
      handler = () => {
        const verdict = updateRoute(
          stripBase(window.location.pathname + window.location.search, base()),
          { isPop: true },
        );
        if (verdict === "cancelled") {
          window.history.replaceState(null, "", historyUrl(previousPath()));
        }
      };
    }

    window.addEventListener(eventType, handler);
    cleanupListener = () => window.removeEventListener(eventType, handler);

    if (intercept) attachClickInterceptor(routerMode);
  }
}

/**
 * Attaches the same-origin `<a>` click interceptor and composes its removal into `cleanupListener`.
 * @param routerMode Active history mode — hash mode routes `#/…` hashes, history mode base-stripped paths.
 */
function attachClickInterceptor(routerMode: HistoryMode): void {
  const clickHandler = (event: MouseEvent) => {
    if (event.defaultPrevented) return;

    const anchor = event.target instanceof Element ? event.target.closest("a") : null;
    if (!anchor) return;

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (anchor.target && anchor.target !== "_self") return;
    if (anchor.hasAttribute("download")) return;

    const href = anchor.getAttribute("href");
    if (isNull(href)) return;

    let parsedURL: URL;
    try {
      parsedURL = new URL(anchor.href, window.location.href);
    } catch (error) {
      // Malformed href — skip interception
      console.error("[router] intercept: malformed href, skipping", error);
      return;
    }

    if (parsedURL.protocol !== "http:" && parsedURL.protocol !== "https:") return;
    if (parsedURL.origin !== window.location.origin) return;

    let resolvedPath: string;
    if (routerMode === "hash") {
      const hash = parsedURL.hash;
      if (!hash || !hash.startsWith("#/")) return;
      resolvedPath = hash.slice(1);
    } else {
      // Same URL differing only by hash (in-page anchor): leave the native
      // jump alone instead of re-navigating the current path.
      if (
        parsedURL.hash &&
        parsedURL.pathname === window.location.pathname &&
        parsedURL.search === window.location.search
      )
        return;
      resolvedPath = stripBase(parsedURL.pathname + parsedURL.search, base());
    }

    event.preventDefault();
    navigate(resolvedPath);
  };

  document.addEventListener("click", clickHandler);
  const prevCleanup = cleanupListener;
  cleanupListener = () => {
    prevCleanup?.();
    document.removeEventListener("click", clickHandler);
  };
}

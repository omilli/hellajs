import { isString, hasWindow } from "./core";
import { routes, notFound, redirects, inheritMeta, mode, base } from "./state";
import { route, activeFn } from "../route";
import { matchRoute, matchNestedEntry } from "./match";
import type { RouteMatch } from "./match";
import { buildPath, stripQuery } from "./path";
import {
  extractHandler,
  extractMeta,
  extractInheritMeta,
  extractScroll,
  executeRouteWithHooks,
  runGuards,
  setMatchedChain,
} from "./matched";
import type { GuardVerdict, GuardResolution } from "./matched";
import { handleScroll, takeSavedScroll, scrollStack } from "./scroll";
import { EMPTY_OBJECT, EMPTY_CRUMBS, getCachedRouteEntries, hasChildren } from "./utils";
import type {
  Crumb,
  ScrollBehavior,
  Handler,
  Params,
  RouteInfo,
  Routes,
  ScrollPosition,
  NavigateOptions,
} from "../types";

/**
 * Resolution verdict propagated up from `tryMatchRoute`/`updateRoute` to `go` and the popstate
 * handler. `"matched"` commits the navigation (signal written, history updated); `"cancelled"`
 * means a guard blocked (no signal write, no history change from this call); `"redirected"` means
 * a guard or redirect rule issued a nested `go` that handled history itself (possibly through a
 * deferral); `"deferred"` means an async guard is holding the commit — the continuation owns the
 * signal write, history, and the `pending` flag from here.
 */
type RouteVerdict = "matched" | "cancelled" | "redirected" | "deferred";

/**
 * Navigation options threaded from `go` (inline navigate options) and the pop handlers
 * through matching, guards, commit, and scroll.
 */
interface NavContext {
  /** Inline navigate({ scroll }) — highest scroll priority; false disables */
  scroll?: ScrollBehavior | false;
  /** Inline navigate({ meta }), merged over the resolved route meta */
  meta?: Record<string, unknown>;
  /** True for popstate/hashchange entries — pops the saved-scroll stack */
  isPop?: boolean;
  /** navigate({ force: true }) — skips leave guards; incoming guards still run */
  force?: boolean;
}

/**
 * What a matching phase hands to the commit step: the root→leaf chain (a flat match is
 * one element), the resolved path, the navigation context, and the log-prefix family.
 */
interface MatchCommit {
  matches: RouteMatch[];
  currentPath: string;
  ctx?: NavContext;
  /** Selects the log-prefix family the phases have always used (`Nested …` vs the flat `hook`/`handler`). */
  nested: boolean;
}

/**
 * Fields the commit writes and the hooks receive, derived from the chain's leaf and meta fold.
 */
interface ResolvedCommit {
  handler: Handler | null;
  params: Params;
  query: Params;
  meta: Record<string, unknown> | undefined;
  crumbs: ReadonlyArray<Crumb>;
  routeScroll: ScrollBehavior | false | undefined;
}

/** Caps synchronous re-entrant resolutions so cyclic redirect/guard configs cancel instead of overflowing the stack. */
const MAX_REDIRECT_HOPS = 20;
let resolveDepth = 0;

/**
 * Bumped at every `updateRoute` entry. A deferred continuation whose captured epoch no longer
 * matches abandons — a newer navigation owns the URL and the `pending` flag.
 */
let navEpoch = 0;

/** Deferred redirect hops since the last terminal commit/cancel — the sync `resolveDepth` counter cannot see across awaits. */
let asyncHops = 0;

/**
 * History-commit closure of the `go` call currently resolving. A deferred pipeline captures it
 * for the continuation (the awaited pass commits history); every other verdict clears it.
 * Popstate/hashchange entries never set it — the browser already committed.
 */
let pendingHistoryCommit: (() => void) | null = null;

/**
 * Kills in-flight deferred navigations (the epoch bump abandons their continuations) and
 * resets the async redirect-hop counter. Called by `resetRouter()`.
 * @internal
 */
export function resetAsyncNavigation(): void {
  navEpoch++;
  asyncHops = 0;
  pendingHistoryCommit = null;
}

/**
 * Clears a stale `pending` flag after a terminal cancellation — a superseded deferral may
 * have left it set. No signal write unless a deferral is actually in flight.
 */
function clearPending(): void {
  if (route().pending) {
    route({ ...route(), pending: false });
  }
}

/**
 * Restores the URL after a deferred popstate/hashchange navigation cancels — the browser
 * already moved the address bar, so the continuation replace-states back to the from-path
 * captured at deferral time. Mirrors the synchronous restore in `router.ts` handlers.
 * @param isPop True when the deferred navigation came from browser back/forward.
 * @param fromPath The pre-navigation path (query included), captured at deferral time.
 */
function restorePopUrl(isPop: boolean | undefined, fromPath: string): void {
  if (!isPop || !hasWindow()) {
    return;
  }
  window.history.replaceState(null, "", historyUrl(fromPath));
}

/**
 * Constructs RouteInfo with the shared active-link predicate attached.
 * @param fields Route fields excluding `pending` and `active`.
 * @returns Complete RouteInfo with the active predicate.
 */
function buildRouteInfo(fields: Omit<RouteInfo, "pending" | "active">): RouteInfo {
  return { ...fields, pending: false, active: activeFn };
}

/**
 * Executes the notFound handler with error handling — a throw is caught and logged so it
 * never escapes `router()` init, `navigate()`, or the click interceptor.
 * @param handler The notFound handler function to execute.
 * @param path The path that failed to match a route.
 */
function executeNotFound(handler: (path: string) => void, path: string): void {
  try {
    handler(path);
  } catch (error) {
    console.error("[router] notFound:", error);
  }
}

/**
 * Resolves the current URL through redirects, route matching (running guards), and notFound.
 * @internal
 * @param nextPath Optional new path. When omitted, reads from route().path.
 * @param ctx Navigation context (inline scroll/meta, pop origin, force).
 * @returns The resolution verdict: `"matched"`, `"cancelled"` (a guard blocked), `"redirected",
 * or `"deferred"` (an async guard holds the commit — the continuation owns the rest).
 */
export function updateRoute(nextPath?: string, ctx?: NavContext): RouteVerdict {
  navEpoch++;
  if (resolveDepth >= MAX_REDIRECT_HOPS) {
    console.error(
      "[router] redirect loop detected:",
      new Error(`exceeded ${MAX_REDIRECT_HOPS} hops resolving ${nextPath ?? route().path}`),
    );
    clearPending();
    asyncHops = 0;
    return "cancelled";
  }
  resolveDepth++;
  try {
    const currentPath = nextPath ?? route().path;

    if (tryRedirect(currentPath)) {
      return "redirected";
    }

    const matchVerdict = tryMatchRoute(currentPath, ctx);
    if (matchVerdict !== "none") {
      return matchVerdict;
    }

    const notFoundValue = notFound();

    if (isString(notFoundValue)) {
      go(notFoundValue, { replace: true });
      return "redirected";
    }

    setMatchedChain(null);
    route(
      buildRouteInfo({
        handler: notFoundValue as Handler | null,
        params: EMPTY_OBJECT,
        query: EMPTY_OBJECT,
        path: currentPath,
        meta: ctx?.meta,
        crumbs: EMPTY_CRUMBS,
      }),
    );

    asyncHops = 0;
    notFoundValue && executeNotFound(notFoundValue, currentPath);
    handleScroll(currentPath, ctx?.scroll, undefined, ctx?.isPop, takeSavedScroll(ctx?.isPop));
    return "matched";
  } finally {
    resolveDepth--;
  }
}

/**
 * Maps a logical (base-free) route path onto the URL the History API takes —
 * `#<path>` in hash mode, the base-prefixed path otherwise. The one mapping behind
 * `go`'s commits, `restorePopUrl`, and the `router.ts` pop handlers' cancelled-pop restore.
 * @internal
 * @param path Logical route path (query included), never carrying the base or a hash.
 * @returns The URL to hand to `pushState`/`replaceState`.
 */
export function historyUrl(path: string): string {
  return mode() === "hash" ? `#${path}` : base() + path;
}

/**
 * Resolves a URL through the route pipeline and, only on a committed match (guards passed),
 * updates the browser history. A cancelled guard produces no history change; a redirect's nested
 * `go` already updated history, so the outer call skips. A deferred navigation (async guard)
 * leaves history to the continuation, which commits only on the awaited `"matched"` verdict.
 * Memory mode performs no history commit.
 * @internal
 * @param to The URL to navigate to.
 * @param options Navigation options (`NavigateOptions` without `params`/`query`).
 */
export function go(to: string, options: Omit<NavigateOptions, "params" | "query"> = {}): void {
  const { replace = false, scroll, meta, force } = options;
  const routerMode = mode();
  const finalTo = historyUrl(to);
  const action = replace ? "replaceState" : "pushState";

  // Capture the position of the page being left before guards/handlers run — it becomes
  // the `savedPosition` a later pop restores.
  const capturedScroll: ScrollPosition | null = hasWindow()
    ? { top: window.scrollY, left: window.scrollX }
    : null;

  // The commit runs only on a "matched" verdict — synchronously below, or from the
  // deferred continuation (which captures this closure) after an async guard passes.
  const historyCommit = () => {
    if (hasWindow() && routerMode !== "memory") {
      window.history[action](null, "", finalTo);
      if (!replace && capturedScroll) {
        scrollStack.push(capturedScroll);
      }
    }
  };

  pendingHistoryCommit = historyCommit;
  const verdict = updateRoute(to, { scroll, meta, force });

  if (verdict === "deferred") {
    return; // the deferral consumed the closure — its continuation owns history
  }
  pendingHistoryCommit = null;
  if (verdict === "matched") {
    historyCommit();
  }
}

/**
 * Derives the fields the commit writes and the hooks receive from the matched chain:
 * the meta fold (root→leaf — the first level's meta, then each level's meta merged
 * when its `inheritMeta` or the global default is on, replacing otherwise), the
 * crumb chain (one per level, cumulative query-free paths), the inline `navigate({ meta })`
 * merged over the folded meta, and the leaf's handler, params, query, and scroll.
 * Pure reads of plain route values — evaluated only once a verdict passes.
 * @param commit The matched chain, resolved path, and navigation context.
 * @returns The leaf handler/params/query, merged meta, frozen crumbs, and route-level scroll.
 */
function resolveCommit(commit: MatchCommit): ResolvedCommit {
  const { matches, currentPath, ctx } = commit;
  const leaf = matches[matches.length - 1]!;

  let routeMeta: Record<string, unknown> | undefined;
  let i = 0;
  const len = matches.length;
  while (i < len) {
    const match = matches[i]!;
    const segmentMeta = extractMeta(match.routeValue);
    if (i === 0) {
      routeMeta = segmentMeta;
    } else if (extractInheritMeta(match.routeValue) ?? inheritMeta()) {
      if (segmentMeta) routeMeta = { ...(routeMeta ?? {}), ...segmentMeta };
    } else {
      routeMeta = segmentMeta;
    }
    i++;
  }

  const pathWithoutQuery = stripQuery(currentPath);
  const crumbs = new Array<Crumb>(len);
  i = 0;
  while (i < len) {
    const match = matches[i]!;
    crumbs[i] = {
      segment: match.pattern,
      path: pathWithoutQuery.slice(0, pathWithoutQuery.length - match.remainingPath.length),
      params: match.params,
    };
    i++;
  }

  const ctxMeta = ctx?.meta;
  return {
    handler: extractHandler(leaf.routeValue),
    params: leaf.params,
    query: leaf.query,
    meta: ctxMeta !== undefined ? { ...routeMeta, ...ctxMeta } : routeMeta,
    crumbs: Object.freeze(crumbs),
    routeScroll: extractScroll(leaf.routeValue),
  };
}

/**
 * The deferred continuation of `commitMatch`: interprets the awaited guard resolution
 * captured at deferral time. A superseded continuation (epoch mismatch) abandons silently —
 * the newer navigation owns the URL and the pending flag; `false` cancels (clearing `pending`
 * and restoring the URL on a deferred pop); a string redirect chains via `go` under the
 * async-hop cap (a loop logs, cancels, and restores like a `false`); a pass commits through
 * `commitMatch` and then runs the captured history commit.
 * @param resolved The awaited guard resolution.
 * @param commit The matched chain, resolved path, and navigation context, captured at deferral time.
 * @param historyCommit The `go` history closure captured at deferral time — runs only on the awaited pass.
 * @param fromPath The pre-navigation path (query included), captured at deferral time.
 * @param epoch The navigation epoch captured at deferral time — a mismatch means superseded.
 */
function settleDeferral(
  resolved: GuardResolution,
  commit: MatchCommit,
  historyCommit: (() => void) | null,
  fromPath: string,
  epoch: number,
): void {
  if (epoch !== navEpoch) {
    return; // superseded — a newer navigation owns the URL and the pending flag
  }
  if (resolved === "cancel") {
    clearPending();
    restorePopUrl(commit.ctx?.isPop, fromPath);
    asyncHops = 0;
    return;
  }
  if (resolved !== "pass") {
    asyncHops++;
    if (asyncHops > MAX_REDIRECT_HOPS) {
      console.error(
        "[router] async redirect loop detected:",
        new Error(
          `exceeded ${MAX_REDIRECT_HOPS} async redirect hops resolving ${commit.currentPath}`,
        ),
      );
      clearPending();
      restorePopUrl(commit.ctx?.isPop, fromPath);
      asyncHops = 0;
      return;
    }
    go(resolved.redirect, { replace: true });
    return;
  }
  commitMatch("pass", commit);
  historyCommit?.();
}

/**
 * Shared post-match pipeline for both matching phases: maps the guard verdict (cancel/redirect/
 * deferred) and, only on a pass, commits the match — route signal write, handler + after-hooks,
 * scroll. A deferred verdict hands the continuation to `settleDeferral`: it writes `pending: true`
 * (the one documented non-commit `route()` write — match fields preserved via spread), then
 * interprets the awaited resolution — `false` cancels (restoring the URL on a deferred pop), a
 * string redirect chains via `go` (hop-capped), a pass commits through this same function plus
 * the captured history commit. Both sync and deferred passes funnel through the commit below.
 * @param guardVerdict Verdict from the phase's guard chain.
 * @param commit The matched chain, resolved path, and navigation context.
 * @returns The resolution verdict: `"matched"`, `"cancelled"`, or `"redirected"`.
 */
function commitMatch(guardVerdict: GuardVerdict, commit: MatchCommit): RouteVerdict {
  if (guardVerdict === "cancel") {
    clearPending();
    asyncHops = 0;
    return "cancelled";
  }
  if (guardVerdict !== "pass") {
    if ("deferred" in guardVerdict) {
      // Fast-path deferral: the first Promise-returning guard defers the commit. The
      // epoch check makes double-navigate races safe — the first continuation abandons
      // silently; the superseding navigation's own terminal state owns the final clear.
      const epoch = navEpoch;
      const historyCommit = pendingHistoryCommit;
      const fromPath = route().path;
      pendingHistoryCommit = null;
      if (!route().pending) {
        route({ ...route(), pending: true });
      }
      guardVerdict.deferred.then((resolved) =>
        settleDeferral(resolved, commit, historyCommit, fromPath, epoch),
      );
      return "deferred";
    }
    go(guardVerdict.redirect, { replace: true });
    return "redirected";
  }

  asyncHops = 0;
  const fromPath = route().path;
  const { handler, params, query, meta, crumbs, routeScroll } = resolveCommit(commit);
  route(
    buildRouteInfo({
      handler,
      params,
      query,
      path: commit.currentPath,
      meta,
      crumbs,
    }),
  );
  setMatchedChain(commit.matches.map((match) => match.routeValue));
  executeRouteWithHooks(commit.matches, commit.currentPath, fromPath, commit.nested);
  handleScroll(
    commit.currentPath,
    commit.ctx?.scroll,
    routeScroll,
    commit.ctx?.isPop,
    takeSavedScroll(commit.ctx?.isPop),
  );
  return "matched";
}

/**
 * Attempts global and string redirects. Global `from` entries match as route patterns —
 * captured params substitute into `to` (query dropped); route-map strings redirect statically.
 * @param currentPath The current URL path.
 * @returns True if a redirect was issued.
 */
function tryRedirect(currentPath: string): boolean {
  const globalRedirects = redirects();
  let i = 0;
  const len = globalRedirects.length;
  while (i < len) {
    const redirect = globalRedirects[i]!;
    i++;
    let fi = 0;
    const fLen = redirect.from.length;
    while (fi < fLen) {
      const match = matchRoute(redirect.from[fi]!, currentPath);
      fi++;
      if (match) {
        go(buildPath(redirect.to, match.params, EMPTY_OBJECT), { replace: true });
        return true;
      }
    }
  }

  const routeMap = routes();
  if (!routeMap) {
    return false;
  }

  {
    const entries = getCachedRouteEntries(routeMap).raw;
    let i = 0;
    const len = entries.length;
    while (i < len) {
      const [pattern, value] = entries[i]!;
      i++;
      if (isString(value) && matchRoute(pattern, currentPath)) {
        go(value, { replace: true });
        return true;
      }
    }
  }

  return false;
}

/**
 * Attempts nested route matching, running guards before the route signal is written.
 * @param routeMap The route map to match against.
 * @param currentPath The current URL path.
 * @param ctx Navigation context (inline scroll/meta, pop origin, force).
 * @returns `"matched"` (guards passed, signal written), `"cancelled"` (a guard blocked),
 * `"redirected"` (a guard redirected via a nested `go`), or `"none"` (no nested route matched).
 */
function matchNestedPhase(
  routeMap: Routes,
  currentPath: string,
  ctx?: NavContext,
): "none" | RouteVerdict {
  const routeEntries = getCachedRouteEntries(routeMap).nested;

  let i = 0;
  const len = routeEntries.length;
  while (i < len) {
    const [pattern, routeValue] = routeEntries[i]!;
    i++;

    const matches = matchNestedEntry(pattern, routeValue, currentPath);
    if (matches) {
      return commitMatch(runGuards(matches, currentPath, ctx?.force, true), {
        matches,
        currentPath,
        ctx,
        nested: true,
      });
    }
  }

  return "none";
}

/**
 * Attempts flat route matching, running guards before the route signal is written.
 * @param routeMap The route map to match against.
 * @param currentPath The current URL path.
 * @param ctx Navigation context (inline scroll/meta, pop origin, force).
 * @returns `"matched"` (guards passed, signal written), `"cancelled"` (a guard blocked),
 * `"redirected"` (a guard redirected via a nested `go`), or `"none"` (no flat route matched).
 */
function matchFlatPhase(
  routeMap: Routes,
  currentPath: string,
  ctx?: NavContext,
): "none" | RouteVerdict {
  const entries = getCachedRouteEntries(routeMap).raw;
  let i = 0;
  const len = entries.length;
  while (i < len) {
    const [pattern, routeValue] = entries[i]!;
    i++;
    if (isString(routeValue) || hasChildren(routeValue)) {
      continue;
    }
    const match = matchRoute(pattern, currentPath);
    if (!match) {
      continue;
    }
    const matches: RouteMatch[] = [
      { routeValue, pattern, params: match.params, query: match.query, remainingPath: "" },
    ];
    return commitMatch(runGuards(matches, currentPath, ctx?.force, false), {
      matches,
      currentPath,
      ctx,
      nested: false,
    });
  }
  return "none";
}

/**
 * Attempts nested then flat route matching, running guards before the route signal is written.
 * @param currentPath The current URL path.
 * @param ctx Navigation context (inline scroll/meta, pop origin, force).
 * @returns `"matched"` (guards passed, signal written), `"cancelled"` (a guard blocked),
 * `"redirected"` (a guard redirected via a nested `go`), or `"none"` (no route matched).
 */
function tryMatchRoute(currentPath: string, ctx?: NavContext): "none" | RouteVerdict {
  const routeMap = routes();
  if (!routeMap) {
    return "none";
  }

  const nestedVerdict = matchNestedPhase(routeMap, currentPath, ctx);
  if (nestedVerdict !== "none") {
    return nestedVerdict;
  }

  return matchFlatPhase(routeMap, currentPath, ctx);
}

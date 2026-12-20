import { isFunction, isString, isPlainObject, isNull, hasWindow } from "./core";
import { hooks } from "./state";
import { callByArity, executeHook } from "./hooks";
import { stripQuery } from "./path";
import { route } from "../route";
import type { GlobalHooks, Handler, Params, RouteWithHooks, ScrollBehavior } from "../types";
import type { RouteMatch } from "./match";

/**
 * Root→leaf route values of the last committed match (flat commits record a
 * single-element chain); null after a notFound commit or `resetRouter`. Leave
 * guards read it before the route signal is written, so it always describes
 * the route being left.
 */
let lastMatchedChain: unknown[] | null = null;

/**
 * Records the root→leaf matched route values leave guards run against — flat
 * commits record a single-element chain — or clears the snapshot (notFound
 * commit, `resetRouter`).
 * @internal
 * @param chain Root→leaf route values of the committed match, or null to clear.
 */
export function setMatchedChain(chain: unknown[] | null): void {
  lastMatchedChain = chain;
}

/**
 * Extracts handler function from a route value.
 * @internal
 * @param routeValue The route value to extract handler from.
 * @returns The handler function or null.
 */
export function extractHandler(routeValue: unknown): Handler | null {
  if (isFunction(routeValue)) {
    return routeValue;
  }

  if (isPlainObject(routeValue)) {
    return isFunction(routeValue.handler) ? routeValue.handler : null;
  }

  return null;
}

/**
 * Extracts meta from a route value.
 * @internal
 * @param routeValue The route value to extract meta from.
 * @returns The meta object or undefined.
 */
export function extractMeta(routeValue: unknown): Record<string, unknown> | undefined {
  if (isPlainObject(routeValue)) {
    return (routeValue as RouteWithHooks).meta;
  }
  return undefined;
}

/**
 * Extracts the per-route inheritMeta flag from a route value.
 * @internal
 * @param routeValue The route value to extract the flag from.
 * @returns The inheritMeta flag or undefined.
 */
export function extractInheritMeta(routeValue: unknown): boolean | undefined {
  if (isPlainObject(routeValue)) {
    return (routeValue as RouteWithHooks).inheritMeta;
  }
  return undefined;
}

/**
 * Extracts scroll behavior from a route value.
 * @internal
 * @param routeValue The route value to extract scroll from.
 * @returns The scroll behavior or undefined.
 */
export function extractScroll(routeValue: unknown): ScrollBehavior | false | undefined {
  if (isPlainObject(routeValue)) {
    return (routeValue as RouteWithHooks).scroll;
  }
  return undefined;
}

/**
 * Extracts before, after, and leave hooks from a route value.
 * @internal
 * @param routeValue The route value to extract hooks from.
 * @returns Object containing before, after, and leave hook functions.
 */
export function extractRouteHooks(routeValue: unknown): {
  before: Handler | null;
  after: Handler | null;
  leave: Handler | null;
} {
  const isObj = isPlainObject(routeValue);
  return {
    before: isObj ? (routeValue as RouteWithHooks).before || null : null,
    after: isObj ? (routeValue as RouteWithHooks).after || null : null,
    leave: isObj ? (routeValue as RouteWithHooks).leave || null : null,
  };
}

/**
 * Sync resolution of a single guard's return value: `false` cancels, a non-empty
 * string redirects, anything else proceeds.
 * @internal
 */
export type GuardResolution = "pass" | "cancel" | { redirect: string };

/**
 * Result of evaluating a guard chain. On the client, a `Promise`-returning guard defers
 * the navigation — `deferred` resolves to that guard's interpreted verdict (rejection
 * resolves to `"cancel"` after logging).
 * @internal
 */
export type GuardVerdict = GuardResolution | { deferred: Promise<GuardResolution> };

/**
 * Interprets a single guard's return value into a verdict. On the client a `Promise` return
 * BLOCKS — the navigation defers and the wrapped resolution is interpreted as the verdict
 * (`false` cancels, non-empty string redirects, else proceeds; rejection cancels + logs).
 * With no window (SSR `url` mode) a `Promise` does NOT block — the pipeline must stay
 * synchronous, so navigation proceeds and only a rejection is logged.
 * @param result The guard's returned value.
 * @param errorPrefix Prefix for rejection logging.
 */
function interpretGuardResult(result: unknown, errorPrefix: string): GuardVerdict {
  if (result instanceof Promise) {
    if (!hasWindow()) {
      result.catch((error) => console.error(`[router] ${errorPrefix}:`, error));
      return "pass";
    }
    return {
      deferred: result.then(
        (value: unknown) => interpretSyncResult(value),
        (error: unknown) => {
          console.error(`[router] ${errorPrefix}:`, error);
          return "cancel";
        },
      ),
    };
  }
  return interpretSyncResult(result);
}

/**
 * Interprets a non-Promise guard return: `false` cancels, a non-empty string redirects,
 * anything else proceeds.
 * @param result The guard's synchronous (or awaited) return value.
 */
function interpretSyncResult(result: unknown): GuardResolution {
  if (result === false) {
    return "cancel";
  }
  if (isString(result) && result.length > 0) {
    return { redirect: result };
  }
  return "pass";
}

/**
 * Invokes a global hook as a guard — `hookFn(to, from)`; a throw cancels and logs, the
 * return value is interpreted like every guard verdict (a Promise defers on the client).
 * @param hookFn The global hook, or undefined/absent.
 * @param to The path navigated to (query included).
 * @param from The pre-commit path navigated from (query included).
 * @param errorPrefix Prefix for error/rejection logging.
 * @returns The verdict: `"pass"`, `"cancel"`, `{ redirect }`, or `{ deferred }`.
 */
function invokeGlobalGuard(
  hookFn: GlobalHooks["before"],
  to: string,
  from: string,
  errorPrefix: string,
): GuardVerdict {
  if (!isFunction(hookFn)) {
    return "pass";
  }
  let result: unknown;
  try {
    result = hookFn(to, from);
  } catch (error) {
    console.error(`[router] ${errorPrefix}:`, error);
    return "cancel";
  }
  return interpretGuardResult(result, errorPrefix);
}

/**
 * Invokes a route-level guard with arity dispatch through `callByArity` and interprets its
 * result. A throw cancels and logs.
 * @param guard The route-level before hook.
 * @param params Cumulative parameters at this nesting level.
 * @param query Query parameters.
 * @param errorPrefix Prefix for error/rejection logging.
 */
function invokeRouteGuard(
  guard: Handler,
  params: Params,
  query: Params,
  errorPrefix: string,
): GuardVerdict {
  let result: unknown;
  try {
    result = callByArity(guard, params, query);
  } catch (error) {
    console.error(`[router] ${errorPrefix}:`, error);
    return "cancel";
  }
  return interpretGuardResult(result, errorPrefix);
}

/**
 * Runs the global `before` hook and interprets its verdict. The hook receives `to` (the incoming
 * path, query included) and `from` (`route().path` pre-commit — the previous route).
 * @param toPath The path being navigated to (query included).
 * @returns The verdict: `"pass"`, `"cancel"`, or `{ redirect }`.
 */
function runGlobalBefore(toPath: string): GuardVerdict {
  return invokeGlobalGuard(hooks().before, toPath, route().path, "Global before");
}

/**
 * Runs leave guards for the route being departed: the global `leave` hook first
 * (receiving `(to, from)` paths), then the last matched chain's `leave` hooks
 * child→parent (teardown order, mirroring `after`) with the departed route's
 * params/query. Shares the guard verdict contract — `false` cancels, a non-empty
 * string redirects (replace), a throw cancels and logs, and on the client a `Promise`
 * defers the navigation (its resolution is the verdict; on the server it proceeds
 * with only its rejection logged). No-op when `force` is set (`navigate({ force: true })`
 * override), when no chain is recorded (init/SSR/notFound/reset), or when the
 * target equals the current path (query ignored) — same-path navigation leaves
 * nothing.
 * @param toPath The path being navigated to (query included).
 * @param force True to skip leave guards entirely.
 * @returns The verdict: `"pass"`, `"cancel"`, or `{ redirect }`.
 */
function runLeaveGuards(toPath: string, force?: boolean): GuardVerdict {
  const chain = lastMatchedChain;
  if (force || isNull(chain)) {
    return "pass";
  }

  const fromRoute = route();
  if (stripQuery(toPath) === stripQuery(fromRoute.path)) {
    return "pass";
  }

  const globalVerdict = invokeGlobalGuard(hooks().leave, toPath, fromRoute.path, "Global leave");
  if (globalVerdict !== "pass") {
    return globalVerdict;
  }

  const params = fromRoute.params;
  const query = fromRoute.query;
  let i = chain.length - 1;
  while (i >= 0) {
    const leave = extractRouteHooks(chain[i]!).leave;
    i--;
    if (isFunction(leave)) {
      const verdict = invokeRouteGuard(leave, params, query, "leave");
      if (verdict !== "pass") {
        return verdict;
      }
    }
  }

  return "pass";
}

/**
 * Runs the before-guard chain for a matched route chain, flat or nested: leave
 * guards of the departed route, global before, then each level's before top-down
 * (a flat match is a one-element chain), returning the first non-pass verdict.
 * Guards run BEFORE the route signal is written so a cancel/redirect never
 * produces an observable route change. `nested` selects the log-prefix family
 * only (`Nested before` for a nested chain, the flat `hook` otherwise).
 * @internal
 * @param matches The root→leaf match chain (one element for a flat route).
 * @param toPath The path being navigated to (query included), passed to the global hooks.
 * @param force True to skip leave guards (incoming before guards still run).
 * @param nested True for a nested chain — selects the log-prefix family only.
 * @returns The verdict: `"pass"`, `"cancel"`, or `{ redirect }`.
 */
export function runGuards(
  matches: RouteMatch[],
  toPath: string,
  force: boolean | undefined,
  nested: boolean,
): GuardVerdict {
  const leaveVerdict = runLeaveGuards(toPath, force);
  if (leaveVerdict !== "pass") {
    return leaveVerdict;
  }

  const globalVerdict = runGlobalBefore(toPath);
  if (globalVerdict !== "pass") {
    return globalVerdict;
  }

  const errorPrefix = nested ? "Nested before" : "hook";
  let i = 0;
  const len = matches.length;
  while (i < len) {
    const { routeValue, params, query } = matches[i]!;
    i++;
    const before = extractRouteHooks(routeValue).before;
    if (isFunction(before)) {
      const verdict = invokeRouteGuard(before, params, query, errorPrefix);
      if (verdict !== "pass") {
        return verdict;
      }
    }
  }

  return "pass";
}

/**
 * Executes the route handler and after-hooks for a matched route chain, flat or
 * nested — only on a pass: the leaf handler, then each level's `after` bottom-up
 * (LIFO), then the global `after` hook with `(to, from)` paths. The before chain
 * is run separately by `runGuards` before the route signal is written. `nested`
 * selects the log-prefix family only (`Nested handler`/`Nested after` for a
 * nested chain, the flat `handler`/`hook` otherwise).
 * @internal
 * @param matches The root→leaf match chain (one element for a flat route).
 * @param toPath The path navigated to (query included), passed to the global after hook.
 * @param fromPath The pre-commit path navigated from (query included).
 * @param nested True for a nested chain — selects the log-prefix family only.
 */
export function executeRouteWithHooks(
  matches: RouteMatch[],
  toPath: string,
  fromPath: string,
  nested: boolean,
): void {
  const leaf = matches[matches.length - 1]!;
  executeHook(
    extractHandler(leaf.routeValue),
    leaf.params,
    leaf.query,
    nested ? "Nested handler" : "handler",
  );

  const afterPrefix = nested ? "Nested after" : "hook";
  let i = matches.length - 1;
  while (i >= 0) {
    const { routeValue, params, query } = matches[i]!;
    executeHook(extractRouteHooks(routeValue).after, params, query, afterPrefix);
    i--;
  }

  invokeGlobalGuard(hooks().after, toPath, fromPath, "Global after");
}

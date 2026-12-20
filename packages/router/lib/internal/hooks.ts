import type { Params, Handler } from "../types";

/**
 * Calls a route handler or hook with arity dispatch: params present → `(params, query)`;
 * params empty and `handler.length >= 2` → `(undefined, query)`; otherwise `(query)`.
 * Declaring `(params, query)` is the only signature that reliably receives query on static routes.
 * @internal
 * @param handler Handler or hook to call.
 * @param params Route parameters extracted from the URL path.
 * @param query Query parameters from the URL search string.
 * @returns The callee's return value; a Promise is returned as-is.
 */
export function callByArity(handler: Handler, params: Params, query: Params): unknown {
  const fn = handler as (a?: Params, b?: Params) => unknown;
  if (Object.keys(params).length > 0) {
    return fn(params, query);
  }
  if (handler.length >= 2) {
    return fn(undefined, query);
  }
  return fn(query);
}

/**
 * Executes a route or hook handler with proper error handling and parameter passing.
 * @internal
 * @param handler The handler function to execute.
 * @param params Route parameters extracted from URL path.
 * @param query Query parameters from URL search string.
 * @param errorPrefix Error message prefix for console logging.
 * @returns The result of the handler execution or undefined.
 */
export function executeHook(
  handler: Handler | null | undefined,
  params: Params,
  query: Params,
  errorPrefix: string,
): unknown {
  if (!handler) return;

  try {
    const hookResult = callByArity(handler, params, query);
    if (hookResult instanceof Promise) {
      hookResult.catch((error) => console.error(`[router] ${errorPrefix}:`, error));
    }
    return hookResult;
  } catch (error) {
    console.error(`[router] ${errorPrefix}:`, error);
  }
}

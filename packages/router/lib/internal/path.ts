import type { Params } from "../types";

/**
 * Builds a URL from a route pattern by substituting params and appending a serialized query string.
 * @internal
 * @param path The route pattern to substitute into.
 * @param params Parameters substituted for `:param` and `:param?` tokens (encoded); the `"*"` key inserts raw.
 * @param query Query parameters appended with `?` when non-empty.
 * @returns The built URL string.
 */
export function buildPath(path: string, params: Params, query: Params): string {
  let result = path;

  // Whole-token substitution only: a per-key `replace(`:${key}`)` splices the
  // value into any longer token with the key as a prefix (`:id` inside `:idx`).
  // Tokens without a matching param are left for the strip phases below.
  result = result.replace(/:([^/]+)/g, (token, name: string) => {
    const key = name.endsWith("?") ? name.slice(0, -1) : name;
    return Object.hasOwn(params, key) ? encodeURIComponent(params[key]!) : token;
  });

  // Replace wildcard * pattern: not encoded since wildcards contain raw path segments with /
  // Replacer function form — a string replacement would interpret $&, $$, etc. in the value.
  if (params["*"] !== undefined) {
    result = result.replace("*", () => params["*"]!);
  }

  // An absent optional `:param?` token strips together with its preceding
  // slash ("/users/:id?" without id → "/users"); unmatched required tokens
  // keep the slash-less strip below.
  result = result.replace(/\/:[^/?]+\?/g, "");
  if (result === "") {
    result = "/";
  }

  result = result.replace(/:([^/]+)/g, "");

  return Object.keys(query).length
    ? `${result}?${Object.entries(query)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join("&")}`
    : result;
}

/**
 * Splits a route path at its first `?` — a query value may itself carry `?`
 * (`?next=/a?b=1`), so only the first one separates path from query.
 * @internal
 * @param path Path with an optional query string.
 * @returns The query-free path and the raw query string, undefined when absent.
 */
export function splitPath(path: string): [path: string, query: string | undefined] {
  const q = path.indexOf("?");
  return q === -1 ? [path, undefined] : [path.slice(0, q), path.slice(q + 1)];
}

/**
 * Returns the path without its query string (everything after the first `?`).
 * @internal
 */
export function stripQuery(path: string): string {
  return splitPath(path)[0];
}

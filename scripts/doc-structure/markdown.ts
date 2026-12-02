/**
 * Markdown regexes read by two or more checks. Every pattern with a single
 * consumer moves with it; only what is shared lives here.
 */

/** Fence line (opening or closing): three backticks at column 0. */
export const FENCE_RE = /^```/;
/** Package-doc import through a site alias (`@core/` through `@examples/`). */
export const PACKAGE_DOC_IMPORT_RE =
  /^import\s.+from\s+["']@(core|css|dom|headless|resource|router|store|ssr|ui|examples)\/([^"']+)["']/;

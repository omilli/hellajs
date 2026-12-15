import type { CSSVarInputObject, VarsOptions } from "./types";
import { hash, stringify } from "./internal/identity";
import {
  varsRegistryReactive,
  varsResultReactive,
  varsRegistryStatic,
  cache,
  removeFromScope,
} from "./internal/vars";
import { hostQualifier } from "./internal/sheet";
import { isPlainObject } from "./internal/core";

/**
 * Removes CSS custom properties by decrementing the reference count.
 * The variables are removed from the stylesheet only when the reference count reaches zero.
 * Registration state is decremented on both platforms; the stylesheet drops
 * at zero references (a no-op without a DOM).
 * @template T
 * @param vars Object containing CSS variable definitions. For reactive vars, must be the same reference passed to vars; for static vars, a structurally equal object matches by hash.
 * @param options Configuration options. Reactive entries are matched by vars reference and use the options recorded at the first vars call; `options` is consulted only to locate the static entry by hash.
 * @throws {Error} When vars is not a plain object.
 */
export function removeVars<T extends CSSVarInputObject>(vars: T, options: VarsOptions = {}): void {
  if (!isPlainObject(vars))
    throw new Error(`[css] removeVars: expected a plain object, received ${String(vars)}`);

  const reactiveEntry = varsRegistryReactive.get(vars);
  if (reactiveEntry) {
    reactiveEntry.refCount--;
    if (reactiveEntry.refCount > 0) return;

    if (reactiveEntry.cleanup) reactiveEntry.cleanup();
    removeFromScope(reactiveEntry.flatKeys, reactiveEntry);
    varsRegistryReactive.delete(vars);
    varsResultReactive.delete(vars);
    return;
  }

  const inputHash = hash(stringify(vars) + stringify(options) + hostQualifier(options.host));
  const staticEntry = varsRegistryStatic.get(inputHash);
  if (!staticEntry) return;

  staticEntry.refCount--;
  if (staticEntry.refCount > 0) return;

  cache.delete(inputHash);
  removeFromScope(staticEntry.flatKeys, staticEntry);
  varsRegistryStatic.delete(inputHash);
}

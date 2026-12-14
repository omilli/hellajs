import { setActiveScope } from "./internal/context";
import { isFunction } from "./internal/utils";
/**
 * Effect scope for collecting effects and disposing them together.
 * @internal
 */
export interface EffectScope {
  effects?: Set<() => void>;
}

/** Shared no-op cleanup for scopes with no effects */
const NOOP = () => {};

/**
 * Creates an effect scope that collects all effects created within the callback.
 * Returns a cleanup function to dispose all collected effects.
 * Uses lazy Set allocation - only creates Set when effects are registered.
 * @param fn The callback function to execute within the scope.
 * @returns A cleanup function to stop all effects in the scope.
 * @throws {Error} When fn is not a function.
 */
export function scope(fn: () => void): () => void {
  if (!isFunction(fn)) {
    throw new Error(`[core] scope: fn must be a function, received ${typeof fn}`);
  }
  const scopeState: EffectScope = {
    effects: undefined,
  };

  const prevScope = setActiveScope(scopeState);

  try {
    fn();
  } finally {
    setActiveScope(prevScope);
  }

  // Return shared no-op if no effects were registered
  if (!scopeState.effects) return NOOP;

  return () => {
    const effects = scopeState.effects!;
    let firstError: unknown;
    let thrown = false;
    effects.forEach((cleanup) => {
      try {
        cleanup();
      } catch (error) {
        if (!thrown) {
          thrown = true;
          firstError = error;
        }
      }
    });
    effects.clear();
    if (thrown) throw firstError;
  };
}

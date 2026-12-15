import { cleanupVarsEffects } from "./internal/reactive";
import { VARS_ID, resetSheet } from "./internal/sheet";
import {
  scopedVarsRulesMap,
  cache,
  varsRegistryStatic,
  resetReactiveRegistries,
} from "./internal/vars";

/**
 * Clears all CSS variables, caches, and reactive effects, resetting the CSS variables system to initial state.
 */
export function resetVars() {
  cleanupVarsEffects();
  scopedVarsRulesMap.clear();
  resetSheet(VARS_ID);
  cache.clear();
  varsRegistryStatic.clear();
  resetReactiveRegistries();
}

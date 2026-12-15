import type { ErrorConfig, ErrorContext } from "../types/nodes";
import type { TemplateBuildFn } from "../runtime";

/**
 * Error-dispatch signature — the errors feature's `dispatchError` implementation.
 */
type DispatchErrorFn = (error: Error, context: ErrorContext) => TemplateBuildFn | null;

/**
 * Boundary-lookup signature — the errors feature's `findBoundary` implementation.
 */
type FindBoundaryFn = (origin: Element | undefined) => Element | null;

/**
 * Error-config lookup signature — the errors feature's `resolveErrorConfig` implementation.
 */
type ResolveErrorConfigFn = (origin: Element) => ErrorConfig | undefined;

/**
 * Handler-reset signature — the errors feature's `resetErrorState` implementation.
 */
type ResetErrorStateFn = () => void;

/**
 * @internal
 * Clears all registered error handlers. The default (errors feature not loaded) does
 * nothing — the handler set only exists when the feature does.
 *
 * Exported `let` is deliberate: swapped at module init by the errors feature via
 * {@link setErrorDispatch} while every importer keeps the live binding.
 */
export let resetErrorState: ResetErrorStateFn = () => {};

/**
 * @internal
 * Dispatches an error for UI handling. The default is the no-feature path — log and
 * continue without a UI change; the errors feature (`lib/features/errors.ts`, loaded by
 * `lib/error.ts` or `error:` JSX via the compiler) installs boundary detection,
 * handler iteration, and fallback rendering.
 *
 * Exported `let` is deliberate: the feature swaps the implementation at module init
 * through {@link setErrorDispatch} (the injection pattern) while every
 * importer keeps the live binding.
 * @param error The error that occurred
 * @param context The error context with phase, element, and event info
 * @returns Fallback flagged build fn to render, or null for no UI change
 */
export let dispatchError: DispatchErrorFn = (error) => {
  console.error("[dom]", error);
  return null;
};

/**
 * @internal
 * Finds the nearest error boundary element by walking up the DOM tree. The default
 * (errors feature not loaded) finds none — boundary configs only exist when the
 * feature does.
 * @param origin The element where the error occurred
 * @returns The boundary element, or null if none found
 */
export let findBoundary: FindBoundaryFn = () => null;

/**
 * @internal
 * Resolves error config by walking up the DOM tree. The default (errors feature not
 * loaded) resolves none.
 * @param origin The element where the error occurred
 * @returns The error config, or undefined if none found
 */
export let resolveErrorConfig: ResolveErrorConfigFn = () => undefined;

/**
 * The errors feature's dispatch implementations, registered at its module init.
 */
interface ErrorDispatch {
  dispatchError: DispatchErrorFn;
  findBoundary: FindBoundaryFn;
  resolveErrorConfig: ResolveErrorConfigFn;
  resetErrorState: ResetErrorStateFn;
}

/**
 * @internal
 * Registers the errors feature's dispatch machinery (the injection
 * pattern — the implementations live in `lib/features/errors.ts` so unused error
 * wiring tree-shakes out of bundles that never load the feature).
 * @param impl The error dispatch implementations
 */
export function setErrorDispatch(impl: ErrorDispatch): void {
  dispatchError = impl.dispatchError;
  findBoundary = impl.findBoundary;
  resolveErrorConfig = impl.resolveErrorConfig;
  resetErrorState = impl.resetErrorState;
}

/**
 * @internal
 * Normalizes any thrown value to an Error object.
 * @param e The thrown value
 * @returns Error object
 */
export function toError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e));
}

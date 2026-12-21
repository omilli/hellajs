import { isFunction, isObject } from "./core";

/**
 * @internal
 * Property names reserved by the store implementation
 */
export const RESERVED_KEYS = new Set(["$snapshot", "$update", "$cleanup", "$subscribe"]);

/**
 * @internal
 * The shape `isStore` checks: the three reserved methods every store carries.
 */
export interface StoreShape {
  $snapshot: () => unknown;
  $update: (partial: Record<string, unknown>) => unknown;
  $cleanup: () => void;
}

/**
 * @internal
 * Detects store-shaped values: objects with $snapshot/$update/$cleanup methods.
 * Used to allow store composition without triggering reserved key collision.
 * @param value The value to check.
 * @returns True if value looks like a store.
 */
export function isStore(value: unknown): value is StoreShape {
  return (
    isObject(value) &&
    Object.hasOwn(value, "$snapshot") &&
    Object.hasOwn(value, "$update") &&
    Object.hasOwn(value, "$cleanup") &&
    isFunction((value as StoreShape).$snapshot) &&
    isFunction((value as StoreShape).$update) &&
    isFunction((value as StoreShape).$cleanup)
  );
}

/**
 * @internal
 * Wraps a settable callable — a leaf signal or a collection container — with
 * middleware that transforms values on set. Getter when called with no args,
 * setter when called with one arg.
 */
export function wrapWithMiddleware(
  target: (...args: unknown[]) => unknown,
  middleware: (value: unknown) => unknown,
) {
  function wrapped(value?: unknown) {
    return arguments.length === 0 ? target() : target(middleware(value));
  }
  return wrapped;
}

/** @internal Descriptor options for `defineStoreProperty`. */
export interface DefinePropertyOptions {
  writable?: boolean;
}

/**
 * @internal
 * Defines a property on the store object with full descriptors.
 * @param result Store object receiving the property.
 * @param key Property name.
 * @param value Property value (signal, readonly guard, nested store, preserved function, or reserved method).
 * @param options.writable Whether external assignment may replace the property — false for signal-backed leaves, readonly guards, nested stores, and reserved methods; functions stay swappable.
 */
export function defineStoreProperty(
  result: Record<string, unknown>,
  key: string,
  value: unknown,
  options?: DefinePropertyOptions,
) {
  return Object.defineProperty(result, key, {
    value,
    writable: options?.writable ?? true,
    enumerable: true,
    configurable: true,
  });
}

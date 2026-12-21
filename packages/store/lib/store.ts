import type { Store, StoreOptions, StoreMiddleware, StoreEquals } from "./types";
import { createStore } from "./internal/create";

/**
 * Creates a reactive store with specific readonly properties. Listed plain-object keys propagate deep — every nested level below them is readonly too.
 * @template T
 * @template R
 * @param initial Initial object to transform into a reactive store
 * @param options Object with readonly array of property keys to make readonly
 * @throws {Error} When initial contains a reserved key ($snapshot, $update, $cleanup, or $subscribe) and is not itself a store.
 * @throws {Error} When an equals entry is invalid — leaf keys accept a comparator function or "structural"; object keys accept a nested equals map.
 */
export function store<T extends Record<string, unknown>, R extends readonly (keyof T)[]>(
  initial: T,
  options: { readonly: R; equals?: StoreEquals<T> },
): Store<T, R[number]>;

/**
 * Creates a reactive store with all properties readonly. Readonly propagates deep — every plain-object level below the top is readonly too; composed stores keep their own config.
 * @template T
 * @param initial Initial object to transform into a reactive store
 * @param options Object with readonly: true to make all properties readonly
 * @throws {Error} When initial contains a reserved key ($snapshot, $update, $cleanup, or $subscribe) and is not itself a store.
 * @throws {Error} When an equals entry is invalid — leaf keys accept a comparator function or "structural"; object keys accept a nested equals map.
 */
export function store<T extends Record<string, unknown>>(
  initial: T,
  options: { readonly: true; equals?: StoreEquals<T> },
): Store<T, keyof T>;

/**
 * Creates a reactive store with middleware for value transformation and all properties writable.
 * @template T
 * @param initial Initial object to transform into a reactive store
 * @param options Object with middleware functions for property transformations and an optional explicit `readonly: false`
 * @throws {Error} When initial contains a reserved key ($snapshot, $update, $cleanup, or $subscribe) and is not itself a store.
 * @throws {Error} When an equals entry is invalid — leaf keys accept a comparator function or "structural"; object keys accept a nested equals map.
 */
export function store<T extends Record<string, unknown>>(
  initial: T,
  options: {
    readonly?: false | undefined;
    middleware: StoreMiddleware<T>;
    equals?: StoreEquals<T>;
  },
): Store<T, never>;

/**
 * Creates a reactive store with both readonly properties and middleware.
 * @template T
 * @template R
 * @param initial Initial object to transform into a reactive store
 * @param options Object with readonly array and middleware functions
 * @throws {Error} When initial contains a reserved key ($snapshot, $update, $cleanup, or $subscribe) and is not itself a store.
 * @throws {Error} When an equals entry is invalid — leaf keys accept a comparator function or "structural"; object keys accept a nested equals map.
 */
export function store<T extends Record<string, unknown>, R extends readonly (keyof T)[]>(
  initial: T,
  options: { readonly: R; middleware: StoreMiddleware<T>; equals?: StoreEquals<T> },
): Store<T, R[number]>;

/**
 * Creates a reactive store with all properties readonly and middleware for value transformation. Readonly propagates deep — every plain-object level below the top is readonly too; composed stores keep their own config.
 * @template T
 * @param initial Initial object to transform into a reactive store
 * @param options Object with readonly: true and middleware functions for property transformations
 * @throws {Error} When initial contains a reserved key ($snapshot, $update, $cleanup, or $subscribe) and is not itself a store.
 * @throws {Error} When an equals entry is invalid — leaf keys accept a comparator function or "structural"; object keys accept a nested equals map.
 */
export function store<T extends Record<string, unknown>>(
  initial: T,
  options: { readonly: true; middleware: StoreMiddleware<T>; equals?: StoreEquals<T> },
): Store<T, keyof T>;

/**
 * Creates a reactive store with all properties writable.
 * @template T
 * @param initial Initial object to transform into a reactive store
 * @param options Optional configuration object
 * @throws {Error} When initial contains a reserved key ($snapshot, $update, $cleanup, or $subscribe) and is not itself a store.
 * @throws {Error} When an equals entry is invalid — leaf keys accept a comparator function or "structural"; object keys accept a nested equals map.
 */
export function store<T extends Record<string, unknown>>(
  initial: T,
  options?: { readonly?: false | undefined; equals?: StoreEquals<T> },
): Store<T, never>;

export function store<T extends Record<string, unknown>>(
  initial: T,
  options?: StoreOptions<T>,
): Store<T, never> {
  return createStore(initial, options);
}

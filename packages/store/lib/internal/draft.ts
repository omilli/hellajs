import { isPlainObject, isObject } from "./core";

/**
 * @internal
 * Deep clones an object, handling nested objects, arrays, and built-in types.
 * Correctly clones Date, RegExp, Map, and Set instances; class instances keep
 * their prototype.
 */
export function deepClone<T>(obj: T): T {
  if (!isObject(obj)) return obj;
  if (Array.isArray(obj)) return obj.map((item) => deepClone(item)) as T;
  if (obj instanceof Date) return new Date(obj.getTime()) as T;
  if (obj instanceof RegExp) return new RegExp(obj.source, obj.flags) as T;
  if (obj instanceof Map) {
    const entries = Array.from(obj.entries());
    const cloned = new Map<unknown, unknown>();
    let i = 0;
    const len = entries.length;
    while (i < len) {
      const [key, value] = entries[i]!;
      cloned.set(key, deepClone(value));
      i++;
    }
    return cloned as T;
  }
  if (obj instanceof Set) {
    const values = Array.from(obj.values());
    const cloned = new Set<unknown>();
    let i = 0;
    const len = values.length;
    while (i < len) {
      cloned.add(deepClone(values[i]!));
      i++;
    }
    return cloned as T;
  }
  const clone = Object.create(Object.getPrototypeOf(obj)) as T;
  const keys = Object.keys(obj as Record<string, unknown>);
  let i = 0;
  const len = keys.length;
  while (i < len) {
    const key = keys[i]!;
    (clone as Record<string, unknown>)[key] = deepClone((obj as Record<string, unknown>)[key]);
    i++;
  }
  return clone;
}

/**
 * @internal
 * Structural equality: built-ins (Date, RegExp, Map, Set) and objects compare
 * by content, everything else by reference. Inputs are deepClone output of a
 * store snapshot — a tree, so no cycle guard is needed.
 */
export function structurallyEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!isObject(a) || !isObject(b)) return false;

  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof RegExp && b instanceof RegExp)
    return a.source === b.source && a.flags === b.flags;

  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    const entries = Array.from(a.entries());
    let i = 0;
    const len = entries.length;
    while (i < len) {
      const [key, value] = entries[i]!;
      if (!b.has(key) || !structurallyEqual(value, b.get(key))) return false;
      i++;
    }
    return true;
  }

  if (a instanceof Set && b instanceof Set) {
    if (a.size !== b.size) return false;
    const members = Array.from(a);
    const remaining = Array.from(b);
    let i = 0;
    const len = members.length;
    while (i < len) {
      const member = members[i]!;
      let matched = false;
      let ri = 0;
      while (ri < remaining.length) {
        const candidate = remaining[ri]!;
        if (
          candidate === member ||
          (candidate !== candidate && member !== member) ||
          structurallyEqual(member, candidate)
        ) {
          matched = true;
          remaining.splice(ri, 1);
          break;
        }
        ri++;
      }
      if (!matched) return false;
      i++;
    }
    return true;
  }

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    let i = 0;
    const len = a.length;
    while (i < len) {
      if (!structurallyEqual(a[i], b[i])) return false;
      i++;
    }
    return true;
  }

  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  const aKeys = Object.keys(a as Record<string, unknown>);
  const bKeys = Object.keys(b as Record<string, unknown>);
  if (aKeys.length !== bKeys.length) return false;
  let i = 0;
  const len = aKeys.length;
  while (i < len) {
    const key = aKeys[i]!;
    if (!Object.hasOwn(b, key)) return false;
    if (
      !structurallyEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])
    )
      return false;
    i++;
  }
  return true;
}

/**
 * @internal
 * Extracts only the changed properties between original and draft.
 * Recursively builds partial objects for nested changes. A draft that lacks
 * an original key throws before any change is recorded.
 */
export function extractChanges<T extends Record<string, unknown>>(
  original: T,
  draft: T,
): Partial<T> {
  const originalKeys = Object.keys(original);
  let oi = 0;
  const oLen = originalKeys.length;
  while (oi < oLen) {
    const key = originalKeys[oi]!;
    if (!Object.hasOwn(draft, key)) {
      throw new Error(
        `[store] $update: draft cannot remove key "${key}", received a draft without it`,
      );
    }
    oi++;
  }

  const changes: Partial<T> = {};

  const keys = Object.keys(draft);
  let i = 0;
  const len = keys.length;
  while (i < len) {
    const key = keys[i]! as keyof T;

    const origVal = original[key];
    const draftVal = draft[key];

    if (isPlainObject(draftVal)) {
      if (!isPlainObject(origVal)) {
        changes[key] = draftVal;
      } else {
        const nestedChanges = extractChanges(
          origVal as Record<string, unknown>,
          draftVal as Record<string, unknown>,
        );
        if (Object.keys(nestedChanges).length > 0) {
          changes[key] = nestedChanges as T[Extract<keyof T, string>];
        }
      }
    } else if (!structurallyEqual(origVal, draftVal)) {
      changes[key] = draftVal;
    }

    i++;
  }

  return changes;
}

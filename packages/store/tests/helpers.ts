// Shared store test helpers.

import { vi } from "vite-plus/test";
import { effect } from "@hellajs/core";

/**
 * Spies on a store's `$cleanup` method: captures the original, redefines it (store methods are
 * non-writable — `Object.defineProperty` with `configurable: true` keeps redefinition possible)
 * with a wrapper that fires the returned tracker, then forwards to the original.
 */
export const spyCleanup = (target: { $cleanup: () => void }) => {
  const original = target.$cleanup;
  const tracker = vi.fn(() => {});
  Object.defineProperty(target, "$cleanup", {
    value: function (this: unknown) {
      tracker();
      original.call(this);
    },
    writable: false,
    enumerable: true,
    configurable: true,
  });
  return tracker;
};

/**
 * Runs `fn` with `globalThis.window` deleted (SSR simulation), restoring it afterwards.
 */
export const withoutWindow = <T>(fn: () => T): T => {
  const win = globalThis.window;
  Reflect.deleteProperty(globalThis, "window");
  try {
    return fn();
  } finally {
    globalThis.window = win;
  }
};

/**
 * Runs an effect that reads `read` on every run and returns the run tracker
 * (a side-effect-free `vi.fn()` — assert `toHaveBeenCalledTimes`).
 */
export const effectRuns = (read: () => unknown) => {
  const tracker = vi.fn(() => {});
  effect(() => {
    read();
    tracker();
  });
  return tracker;
};

/** In-memory StoreAdaptor with vi.fn members; storage holds `initial` until a member changes it. */
export const createAdaptor = (initial: string | null) => {
  let stored: string | null = initial;
  const read = vi.fn(() => stored);
  const write = vi.fn((value: string) => {
    stored = value;
  });
  const clear = vi.fn(() => {
    stored = null;
  });
  return { read, write, clear };
};

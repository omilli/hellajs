import { expect, vi } from "vite-plus/test";
import { effect } from "@hellajs/core";
import { delay } from "@utils/test-helpers.js";

export const mockUser = { id: 1, name: "John Doe" };
export const mockPosts = [
  { id: 1, title: "Post 1" },
  { id: 2, title: "Post 2" },
];

// Rejection-assert helpers shared by the mutations/mutation-abort/prefetch tests:
// settle the promise and pin the rejection shape in one step. Must be awaited.
export async function expectAbortError(promise: Promise<unknown>): Promise<void> {
  try {
    await promise;
    expect(true).toBe(false);
  } catch (err) {
    expect(err).toBeInstanceOf(DOMException);
    expect((err as DOMException).name).toBe("AbortError");
  }
}

export async function expectErrorMessage(
  promise: Promise<unknown>,
  message: string,
): Promise<void> {
  try {
    await promise;
    expect(true).toBe(false);
  } catch (err) {
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe(message);
  }
}

// Unhandled-rejection spy shared by the deduplication/prefetch tests: awaits the
// callback under a listener on Node's `unhandledRejection` event (removed even
// when the callback throws), then asserts the listener never fired. Must be awaited.
export async function expectNoUnhandledRejection(fn: () => Promise<void>): Promise<void> {
  const onUnhandled = vi.fn();
  process.on("unhandledRejection", onUnhandled);
  try {
    await fn();
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  expect(onUnhandled).not.toHaveBeenCalled();
}

/** A fetcher spy whose nth call resolves to `data-<n>` after `ms` (0 = one macrotask hop). */
export function countingFetcher(ms = 5) {
  const fetcher = vi.fn(() => delay(ms).then(() => `data-${fetcher.mock.calls.length}`));
  return fetcher;
}

/** Reads the resource's status inside an effect — the subscription a mounted component provides; returns the disposer. */
export function trackStatus(r: { status: () => string }): () => void {
  return effect(() => {
    r.status();
  });
}

/** Patches happy-dom's read-only `document.visibilityState` and fires `visibilitychange`. */
export function setVisibility(state: "visible" | "hidden"): void {
  Object.defineProperty(document, "visibilityState", {
    value: state,
    writable: true,
    configurable: true,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

/** Restores the `document.visibilityState` captured before the first `setVisibility` call. */
export function restoreVisibility(saved: string): void {
  Object.defineProperty(document, "visibilityState", {
    value: saved,
    writable: true,
    configurable: true,
  });
}

/** An AbortSignal stand-in counting its add/removeEventListener calls — pins listener release. */
export function countingSignal() {
  const counts = { added: 0, removed: 0 };
  const signal = {
    aborted: false,
    addEventListener: () => {
      counts.added++;
    },
    removeEventListener: () => {
      counts.removed++;
    },
  } as unknown as AbortSignal;
  return { signal, counts };
}

/** Macrotask poll (10 ms steps) until `condition` holds or `hops` run out — the no-fixed-timing wait. */
export async function waitFor(condition: () => boolean, hops = 50): Promise<void> {
  for (let i = 0; i < hops; i++) {
    if (condition()) break;
    await delay(10);
  }
}

const tracked: Array<{ dispose: () => void }> = [];

/** Remembers `r` for `disposeTracked` — wrap every resource a test creates so a failing
 * assertion cannot leak its listeners or timers into later tests; returns `r` unchanged. */
export function track<T extends { dispose: () => void }>(r: T): T {
  tracked.push(r);
  return r;
}

/** The file's `afterEach`: disposes every tracked resource (a second dispose is a no-op). */
export function disposeTracked(): void {
  while (tracked.length) tracked.pop()?.dispose();
}

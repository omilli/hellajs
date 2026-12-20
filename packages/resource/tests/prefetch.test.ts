import { describe, test, expect, beforeEach, afterEach, vi } from "vite-plus/test";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource, resourceCache } from "@hellajs/resource";
import {
  countingSignal,
  expectAbortError,
  expectErrorMessage,
  expectNoUnhandledRejection,
} from "./helpers";

describe("resourceCache", () => {
  describe("prefetch", () => {
    let originalFetch: typeof globalThis.fetch;

    beforeEach(() => {
      resetTestState();
      originalFetch = globalThis.fetch;
    });

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    test("prefetched entries are reused by a resource sharing the fetcher reference", async () => {
      const fetcher = vi.fn(async (id: number) => ({ id, name: "John" }));
      await resourceCache.prefetch({ fetcher, key: 1, cacheTime: 60000 });

      const r = resource(fetcher, { key: 1, cacheTime: 60000 });
      r.fetch();
      await delay(10);

      expect(r.data()).toEqual({ id: 1, name: "John" });
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test.each([
      [undefined, Infinity],
      [500, 500],
    ])("prefetch stores a staleTime of %s as %s", async (given, stored) => {
      const fetcher = vi.fn(async (id: number) => ({ id }));
      await resourceCache.prefetch({ fetcher, key: 1, cacheTime: 60000, staleTime: given });
      expect(resourceCache.map.get(1)?.staleTime).toBe(stored);
    });

    test("URL overload cannot share a prefetched entry", async () => {
      const fetchMock = vi.fn(async (url: string) => ({
        ok: true,
        status: 200,
        statusText: "OK",
        json: async () => ({ from: "network", url }),
      }));
      globalThis.fetch = fetchMock as unknown as typeof globalThis.fetch;

      const namedFetcher = vi.fn(async () => ({ from: "prefetch" }));
      await resourceCache.prefetch({ fetcher: namedFetcher, key: "/api/x", cacheTime: 60000 });

      const r = resource("/api/x", { cacheTime: 60000, refetchOnKeyChange: true });
      await delay(10);

      expect(r.data()).toEqual({ from: "network", url: "/api/x" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    test("concurrent prefetch calls with the same fetcher and key share one request", async () => {
      const fetcher = vi.fn(async (id: number) => {
        await delay(10);
        return { id };
      });

      const [a, b] = await Promise.all([
        resourceCache.prefetch({ fetcher, key: 1, cacheTime: 60000 }),
        resourceCache.prefetch({ fetcher, key: 1, cacheTime: 60000 }),
      ]);

      expect(a).toEqual({ id: 1 });
      expect(b).toEqual({ id: 1 });
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("retries on failure", async () => {
      const retryingFetcher = vi.fn(async (id: number) => {
        if (retryingFetcher.mock.calls.length === 1) throw new Error("transient");
        return { id };
      });
      const retried = await resourceCache.prefetch({
        fetcher: retryingFetcher,
        key: 1,
        retry: 2,
        retryDelay: 1,
      });
      expect(retried).toEqual({ id: 1 });
      expect(retryingFetcher).toHaveBeenCalledTimes(2);
    });

    test("aborts on signal", async () => {
      const controller = new AbortController();
      const hangingFetcher = vi.fn(() => new Promise<{ done: boolean }>(() => {}));
      const hanging = resourceCache.prefetch({
        fetcher: hangingFetcher,
        key: 2,
        abortSignal: controller.signal,
      });
      await delay(1);
      controller.abort();
      await expectAbortError(hanging);
    });

    // prefetch is async: the validation throws a rejection, never a sync throw
    test("rejects non-object options", async () => {
      // @ts-expect-error intentionally invalid options
      await expect(resourceCache.prefetch(null)).rejects.toThrow("[resource] prefetch: options");
    });

    test("rejects a non-function fetcher", async () => {
      // @ts-expect-error fetcher must be a function
      await expect(resourceCache.prefetch({ fetcher: "nope", key: 1 })).rejects.toThrow(
        "[resource] prefetch: fetcher",
      );
    });

    test("aborts via timeout", async () => {
      const fetcher = vi.fn(() => new Promise<{ done: boolean }>(() => {}));
      const p = resourceCache.prefetch({ fetcher, key: 1, timeout: 10 });
      await expectAbortError(p);
    });

    test("aborts immediately with a pre-aborted signal", async () => {
      const controller = new AbortController();
      controller.abort();
      const fetcher = vi.fn(async (id: number) => ({ id }));
      await expectAbortError(
        resourceCache.prefetch({ fetcher, key: 1, abortSignal: controller.signal }),
      );
    });

    test("rejects when retries are exhausted", async () => {
      const fetcher = vi.fn(async () => {
        throw new Error("always fails");
      });
      await expectErrorMessage(
        resourceCache.prefetch({ fetcher, key: 1, retry: 1, retryDelay: 1 }),
        "always fails",
      );
    });

    test("rejects a failing prefetch to its caller without an unhandled rejection when deduplicate is false", async () => {
      await expectNoUnhandledRejection(async () => {
        const prefetch = resourceCache.prefetch({
          fetcher: () => Promise.reject(new Error("boom")),
          key: "k",
          deduplicate: false,
        });

        await expect(prefetch).rejects.toThrow("boom");
        await delay(20);
      });
    });

    test("aborts during a retry delay", async () => {
      const controller = new AbortController();
      const fetcher = vi.fn(async () => {
        throw new Error("fail");
      });
      const p = resourceCache.prefetch({
        fetcher,
        key: 1,
        retry: 3,
        retryDelay: 50,
        abortSignal: controller.signal,
      });
      await delay(5);
      controller.abort();
      await expectAbortError(p);
    });

    test("external-signal listeners are released when prefetch settles", async () => {
      const { signal, counts } = countingSignal();

      const fetcher = async (key: number) => `user-${key}`;

      await resourceCache.prefetch({ fetcher, key: 1, cacheTime: 60000, abortSignal: signal });
      await resourceCache.prefetch({ fetcher, key: 2, cacheTime: 60000, abortSignal: signal });
      await resourceCache.prefetch({ fetcher, key: 3, cacheTime: 60000, abortSignal: signal });

      expect(counts.added).toBe(3);
      expect(counts.removed).toBe(3);
    });
  });
});

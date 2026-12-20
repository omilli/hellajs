import { describe, test, expect, beforeEach, afterEach, vi } from "vite-plus/test";
import { effect, signal } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource } from "@hellajs/resource";
import { mockUser, mockPosts } from "./helpers";

describe("resource", () => {
  describe("fetching", () => {
    let originalFetch: typeof globalThis.fetch;

    beforeEach(() => {
      resetTestState();
      originalFetch = globalThis.fetch;
    });

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    test("throws when options is null", () => {
      // @ts-expect-error — intentionally invalid options
      expect(() => resource(async () => mockUser, null)).toThrow(
        "[resource] resource: options must be an object",
      );
    });

    test("throws when cacheTime is negative", () => {
      expect(() => resource(async () => mockUser, { cacheTime: -100 })).toThrow(
        "[resource] resource: cacheTime must be a non-negative number, received -100",
      );
    });

    test("throws when staleTime is negative", () => {
      expect(() => resource(async () => mockUser, { staleTime: -1 })).toThrow(
        "[resource] resource: staleTime must be a non-negative number, received -1",
      );
    });

    test("accepts staleTime Infinity", async () => {
      const r = resource(() => delay(mockUser), { staleTime: Infinity });
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toEqual(mockUser);
      expect(r.status()).toBe("success");
    });

    test("fetches data successfully", async () => {
      const r = resource(() => delay(mockUser));
      r.fetch({ force: true });
      expect(r.isLoading()).toBe(true);
      await delay(20);
      expect(r.data()).toEqual(mockUser);
      expect(r.status()).toBe("success");
      expect(r.isLoading()).toBe(false);
      expect(r.error()).toBeUndefined();
    });

    test("refetches data", async () => {
      let page = 1;
      const r = resource(() => delay(`Page ${page}`));
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toBe("Page 1");
      page = 2;
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toBe("Page 2");
    });

    test("invalidates on key change", async () => {
      const userId = signal(1);
      const r = resource((id) => delay({ id, name: `User ${id}` }), { key: userId });
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()?.name).toBe("User 1");
      userId(2);
      r.invalidate();
      await delay(20);
      expect(r.data()?.name).toBe("User 2");
    });

    test("respects enabled flag", async () => {
      const fetcher = vi.fn(() => delay(mockUser));
      const r = resource(fetcher, { enabled: false });
      r.fetch({ force: true });
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(0);
      expect(r.status()).toBe("idle");
    });

    test("calls onSuccess callback", async () => {
      const onSuccess = vi.fn(() => {});
      const successR = resource(() => delay(mockUser), { onSuccess });
      successR.fetch({ force: true });
      await delay(20);
      expect(onSuccess).toHaveBeenCalledTimes(1);
      expect(onSuccess).toHaveBeenCalledWith(mockUser);
    });

    test("calls onError callback", async () => {
      const onError = vi.fn(() => {});
      const errorR = resource(() => Promise.reject("Error"), { onError });
      errorR.fetch({ force: true });
      await delay(20);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith("Error");
    });

    test("shows initial data", () => {
      const r = resource(() => delay(mockPosts), { initialData: [] });
      expect(r.data()).toEqual([]);
    });

    test("transitions status correctly", async () => {
      const r = resource(() => delay("ok"));
      r.fetch({ force: true });
      expect(r.status()).toBe("loading");
      await delay(20);
      expect(r.status()).toBe("success");
    });

    test("fetches from URL", async () => {
      globalThis.fetch = (async (url: RequestInfo) => ({
        ok: true,
        json: async () => ({ message: `Data from ${url}` }),
      })) as unknown as typeof globalThis.fetch;

      const r = resource("https://api.example.com/data");
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toEqual({ message: "Data from https://api.example.com/data" });
      expect(r.status()).toBe("success");
    });

    test("rejects a key option on the URL overload at compile time", () => {
      const r = resource("/api/user");
      const cached = resource("/api/user", { cacheTime: 60_000 });
      // @ts-expect-error the URL form derives key from the URL
      resource("/api/user", { key: "ignored" });

      expect(r.status()).toBe("idle");
      expect(cached.status()).toBe("idle");
    });

    test("keeps the URL as the key when options carry no key", () => {
      const r = resource("/api/x", { cacheTime: 60_000 });
      expect(r.cacheKey()).toBe("/api/x");
    });

    test("timeout does not interfere with fast response", async () => {
      const r = resource(() => delay("response", 10), {
        timeout: 1000,
        initialData: "initial",
      });

      r.fetch({ force: true });
      await delay(30);

      expect(r.data()).toBe("response");
      expect(r.status()).toBe("success");
    });

    test("handles external AbortSignal", async () => {
      const controller = new AbortController();
      let resolvePromise: (value: string) => void = () => {};
      const slowPromise = new Promise<string>((resolve) => {
        resolvePromise = resolve;
      });

      const r = resource(() => slowPromise, {
        abortSignal: controller.signal,
        initialData: "initial",
      });

      r.fetch({ force: true });
      // Has initialData, so isLoading=false but isFetching=true
      expect(r.isLoading()).toBe(false);
      expect(r.isFetching()).toBe(true);

      controller.abort();
      await delay(10);

      expect(r.data()).toBe("initial");
      expect(r.isLoading()).toBe(false);
      expect(r.status()).toBe("idle");

      resolvePromise("late response");
      await delay(10);
      expect(r.data()).toBe("initial");
    });

    test("reset returns resource to initial state", async () => {
      const r = resource(() => delay(mockUser), { initialData: {} as typeof mockUser });
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toEqual(mockUser);
      expect(r.status()).toBe("success");

      r.reset();

      expect(r.data()).toEqual({} as typeof mockUser);
      expect(r.status()).toBe("idle");
      expect(r.error()).toBeUndefined();
    });

    test("auto-fetch disabled by default", async () => {
      const userId = signal(1);

      const fetcher = vi.fn((id: number) => delay({ id, name: `User ${id}` }));
      const r = resource(fetcher, {
        key: userId,
      });

      const cleanup = effect(() => {
        r.data();
      });
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(0);
      expect(r.status()).toBe("idle");
      cleanup?.();
    });

    test("auto-fetch triggers on key change", async () => {
      const userId = signal(1);

      const fetcher = vi.fn((id: number) => delay({ id, name: `User ${id}` }));
      const r = resource(fetcher, {
        key: userId,
        refetchOnKeyChange: true,
      });

      const cleanup = effect(() => {
        r.status();
      });

      // Initial auto-fetch
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(r.data()?.name).toBe("User 1");

      // Change key triggers auto-fetch
      userId(2);
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(r.data()?.name).toBe("User 2");

      cleanup?.();
    });

    test("auto-fetch respects enabled flag", async () => {
      const userId = signal(1);

      const fetcher = vi.fn((id: number) => delay({ id, name: `User ${id}` }));
      const r = resource(fetcher, {
        key: userId,
        refetchOnKeyChange: true,
        enabled: false,
      });

      const cleanup = effect(() => {
        r.status();
      });
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(0);
      expect(r.status()).toBe("idle");
      cleanup?.();
    });

    test("accepts static key value", async () => {
      const r = resource((key) => delay({ key, data: `Data for ${key}` }), {
        key: () => "static-key",
        cacheTime: 100,
      });

      r.fetch({ force: true });
      await delay(20);

      expect(r.data()).toEqual({ key: "static-key", data: "Data for static-key" });
      expect(r.cacheKey()).toBe("static-key");
    });

    test("skips fetch when key is undefined or null", async () => {
      const userId = signal<number | undefined>(undefined);

      const fetcher = vi.fn((id: number | undefined) => delay({ id, name: `User ${id}` }));
      const r = resource(fetcher, {
        key: userId,
        refetchOnKeyChange: true,
      });

      const cleanup = effect(() => {
        r.status();
      });
      await delay(20);

      // No fetch with undefined key
      expect(fetcher).toHaveBeenCalledTimes(0);
      expect(r.status()).toBe("idle");

      // Still no fetch with null key
      userId(null as unknown as number);
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(0);
      expect(r.status()).toBe("idle");

      // Fetches once key has a real value
      userId(1);
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(r.data()?.name).toBe("User 1");

      cleanup?.();
    });

    test("dispose during ongoing request", async () => {
      let resolvePromise: (value: string) => void = () => {};
      const promise = new Promise<string>((resolve) => {
        resolvePromise = resolve;
      });

      const r = resource(() => promise, {
        initialData: "initial",
        refetchOnKeyChange: true,
        refetchInterval: 20,
      });

      effect(() => {
        r.status();
      });

      r.fetch({ force: true });
      expect(r.isFetching()).toBe(true);

      // dispose cleans up effects and timers but does NOT abort
      r.dispose();

      // Resolve the promise: signal still updates since dispose doesn't cancel
      resolvePromise("resolved");
      await delay(20);

      expect(r.data()).toBe("resolved");
      expect(r.status()).toBe("success");
    });

    test("external-signal listeners are released when a fetch settles", async () => {
      const listenerCounts = { added: 0, removed: 0 };
      const fakeSignal = {
        aborted: false,
        addEventListener: () => {
          listenerCounts.added++;
        },
        removeEventListener: () => {
          listenerCounts.removed++;
        },
      } as unknown as AbortSignal;

      const r = resource(() => delay("data", 5), { abortSignal: fakeSignal });

      await r.fetch({ force: true });
      await r.fetch({ force: true });
      await r.fetch({ force: true });

      expect(listenerCounts.added).toBe(3);
      expect(listenerCounts.removed).toBe(3);
    });

    test("resolves with fetched data", async () => {
      const r = resource(() => delay(mockUser));
      const data = await r.fetch({ force: true });
      expect(data).toEqual(mockUser);
      expect(r.data()).toEqual(mockUser);
    });

    test("resolves with cached data without refetching", async () => {
      const fetcher = vi.fn(() => delay(mockUser));
      const r = resource(fetcher, { cacheTime: 1000 });

      const first = await r.fetch({ force: true });
      const second = await r.fetch();

      expect(second).toBe(first);
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("resolves undefined on failure without rejecting", async () => {
      const r = resource(() => Promise.reject(new Error("boom")));
      const data = await r.fetch({ force: true });
      expect(data).toBeUndefined();
      expect(r.error()?.message).toBe("boom");
    });

    test("resolves undefined when statically disabled", async () => {
      const r = resource(() => delay(mockUser), { enabled: false });
      const data = await r.fetch({ force: true });
      expect(data).toBeUndefined();
    });

    test("failed fire-and-forget fetch produces no unhandled rejection", async () => {
      const r = resource(() => Promise.reject(new Error("boom")));
      r.fetch({ force: true });
      await delay(20);
      expect(r.error()?.message).toBe("boom");
    });
  });
});

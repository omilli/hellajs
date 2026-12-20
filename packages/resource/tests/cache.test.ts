import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource, resourceCache } from "@hellajs/resource";
import { mockUser } from "./helpers";

describe("resource", () => {
  describe("cache", () => {
    const keyedFetcher = () => vi.fn((key: number) => delay(`data-${key}`, 5));

    beforeEach(() => {
      resetTestState();
    });

    test("caches data", async () => {
      const fetcher = vi.fn(() => delay(mockUser, 5));
      const r = resource(fetcher, { cacheTime: 100 });
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toEqual(mockUser);
      expect(fetcher).toHaveBeenCalledTimes(1);
      r.fetch();
      expect(r.data()).toEqual(mockUser);
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("skips cache when disabled", async () => {
      const fetcher = vi.fn(() => delay(`Call ${fetcher.mock.calls.length}`, 5));
      const r = resource(fetcher, { cacheTime: 0 });
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toBe("Call 1");
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toBe("Call 2");
      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    test("returns cached data immediately", async () => {
      const fetcher = vi.fn((k: string) => delay({ key: k, data: `Data for ${k}` }, 5));
      const r = resource(fetcher, { cacheTime: 1000, key: () => "user-1" });

      r.fetch({ force: true });
      await delay(20);
      expect(r.data()?.data).toBe("Data for user-1");
      expect(fetcher).toHaveBeenCalledTimes(1);

      r.fetch();
      expect(r.data()?.data).toBe("Data for user-1");
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("invalidate deletes only this fetcher's entry", async () => {
      const fetcherA = vi.fn(() => delay("a", 30));
      const fetcherB = vi.fn(() => delay("b", 5));
      const a = resource(fetcherA, { key: () => "shared", cacheTime: 60000 });
      const b = resource(fetcherB, { key: () => "shared", cacheTime: 60000 });
      await a.fetch({ force: true });
      await b.fetch({ force: true });
      expect(resourceCache.map.size).toBe(2);

      a.invalidate();
      // Asserted before a's slow refetch settles and re-caches its entry
      expect(resourceCache.map.size).toBe(1);

      await delay(50);
      expect(resourceCache.map.size).toBe(2);
      expect(fetcherA).toHaveBeenCalledTimes(2);
      expect(fetcherB).toHaveBeenCalledTimes(1);
    });

    test("invalidate refetches a resource with no cache entry", async () => {
      const fetcherC = vi.fn(() => delay("c", 5));
      const c = resource(fetcherC, { cacheTime: 0 });
      c.invalidate();
      await delay(20);
      expect(fetcherC).toHaveBeenCalledTimes(1);
    });

    test("refetches once the cached entry has expired", async () => {
      const fetcher = vi.fn(() => delay(`Call ${fetcher.mock.calls.length}`, 5));
      const r = resource(fetcher, { cacheTime: 30 });
      await r.fetch();
      expect(fetcher).toHaveBeenCalledTimes(1);

      await delay(60);
      await r.fetch();
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(r.data()).toBe("Call 2");
    });

    test("refetches once the cache entry expires", async () => {
      const fetcher = vi.fn(() => delay(`Call ${fetcher.mock.calls.length}`, 5));
      const r = resource(fetcher, { cacheTime: 30 });

      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toBe("Call 1");
      expect(fetcher).toHaveBeenCalledTimes(1);

      await delay(50);

      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toBe("Call 2");
      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    test("respects cache size limits with LRU eviction", async () => {
      resourceCache.setConfig({ maxSize: 2, enableLRU: true });

      const fetcher = keyedFetcher();

      const r1 = resource(fetcher, { key: () => 1, cacheTime: 60000 });
      const r2 = resource(fetcher, { key: () => 2, cacheTime: 60000 });
      const r3 = resource(fetcher, { key: () => 3, cacheTime: 60000 });

      r1.fetch({ force: true });
      await delay(20);
      r2.fetch({ force: true });
      await delay(20);

      expect(r1.data()).toBe("data-1");
      expect(r2.data()).toBe("data-2");
      expect(fetcher).toHaveBeenCalledTimes(2);

      r3.fetch({ force: true });
      await delay(20);
      expect(r3.data()).toBe("data-3");
      expect(fetcher).toHaveBeenCalledTimes(3);

      const r1Again = resource(fetcher, { key: () => 1, cacheTime: 60000 });
      r1Again.fetch();
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(4);
    });

    test("does not evict when cache is under limit", async () => {
      resourceCache.setConfig({ maxSize: 10, enableLRU: true });

      const fetcher = keyedFetcher();

      const resources = [];
      for (let i = 0; i < 5; i++) {
        const r = resource(fetcher, { key: () => i, cacheTime: 60000 });
        resources.push(r);
        r.fetch({ force: true });
        await delay(20);
      }

      expect(fetcher).toHaveBeenCalledTimes(5);

      for (let i = 0; i < 5; i++) {
        const r = resource(fetcher, { key: () => i, cacheTime: 60000 });
        r.fetch();
        await delay(20);
      }

      expect(fetcher).toHaveBeenCalledTimes(5);
    });

    test("disables LRU eviction when configured", async () => {
      resourceCache.setConfig({ maxSize: 2, enableLRU: false });

      const fetcher = keyedFetcher();

      const r1 = resource(fetcher, { key: () => 1, cacheTime: 60000 });
      const r2 = resource(fetcher, { key: () => 2, cacheTime: 60000 });
      const r3 = resource(fetcher, { key: () => 3, cacheTime: 60000 });

      r1.fetch({ force: true });
      await delay(20);
      r2.fetch({ force: true });
      await delay(20);
      r3.fetch({ force: true });
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(3);

      const r1Again = resource(fetcher, { key: () => 1, cacheTime: 60000 });
      r1Again.fetch();
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(3);
    });

    test("updates last access time on cache hits", async () => {
      resourceCache.setConfig({ maxSize: 2, enableLRU: true });

      const fetcher = keyedFetcher();

      const r1 = resource(fetcher, { key: () => 1, cacheTime: 60000 });
      const r2 = resource(fetcher, { key: () => 2, cacheTime: 60000 });

      r1.fetch({ force: true });
      await delay(20);
      r2.fetch({ force: true });
      await delay(20);

      r1.fetch();
      await delay(20);

      const r3 = resource(fetcher, { key: () => 3, cacheTime: 60000 });
      r3.fetch({ force: true });
      await delay(20);

      const r1Again = resource(fetcher, { key: () => 1, cacheTime: 60000 });
      r1Again.fetch();
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(3);
      expect(r1Again.data()).toBe("data-1");

      const r2Again = resource(fetcher, { key: () => 2, cacheTime: 60000 });
      r2Again.fetch();
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(4);
    });

    test("throws when cacheTime is omitted", () => {
      // @ts-expect-error — cacheTime is now required; JS callers hit the runtime guard
      expect(() => resourceCache.set("k", { a: 1 })).toThrow(
        "[resource] set: cacheTime is required",
      );
    });

    test("explicit cacheTime 0 remains a documented no-op returning key", () => {
      const key = { id: "k" };
      expect(resourceCache.set(key, { a: 1 }, 0)).toBe(key);
      expect(resourceCache.get(key)).toBeUndefined();
    });

    test("throws when cacheTime is null", () => {
      expect(() => resourceCache.set("k", 1, null as unknown as number)).toThrow(
        "[resource] set: cacheTime must be a non-negative number, received null",
      );
    });

    test("throws when staleTime is negative", () => {
      expect(() => resourceCache.set("k", 1, 1000, -1)).toThrow(
        "[resource] set: staleTime must be a non-negative number, received -1",
      );
    });
  });
});

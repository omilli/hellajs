import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource, resourceCache } from "@hellajs/resource";

describe("resource", () => {
  describe("stale", () => {
    beforeEach(() => {
      resetTestState();
    });

    test("returns cached data without refetch within staleTime", async () => {
      const fetcher = vi.fn(() => delay(`data-${fetcher.mock.calls.length}`, 10));
      const r = resource(fetcher, { staleTime: 500, cacheTime: 1000, key: () => "test-key" });

      r.fetch({ force: true });
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(r.data()).toBe("data-1");

      // Within staleTime - no refetch
      r.fetch();
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1); // No second fetch
      expect(r.data()).toBe("data-1");
    });

    test("triggers background refetch when data is stale", async () => {
      const fetcher = vi.fn(() => delay(`data-${fetcher.mock.calls.length}`, 10));
      const r = resource(fetcher, { staleTime: 1, cacheTime: 1000, key: () => "test-key" });

      r.fetch({ force: true });
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(r.data()).toBe("data-1");
      expect(r.isFetching()).toBe(false);

      // Wait for data to become stale (> 1ms)
      await delay(50);

      // fetch() should return stale data immediately and trigger background fetch
      r.fetch();

      // Immediately after fetch(): has stale data, isFetching should be true
      expect(r.data()).toBe("data-1"); // Stale data returned immediately
      expect(r.isFetching()).toBe(true); // Background fetch in progress
      expect(r.isLoading()).toBe(false); // Not loading since we have data

      // Wait for background fetch to complete
      await delay(30);

      expect(fetcher).toHaveBeenCalledTimes(2); // Background fetch happened
      expect(r.data()).toBe("data-2"); // Updated from background
      expect(r.isFetching()).toBe(false);
    });

    test("revalidateOnStale false prevents background fetch", async () => {
      const fetcher = vi.fn(() => delay(`data-${fetcher.mock.calls.length}`, 10));
      const r = resource(fetcher, {
        staleTime: 1,
        cacheTime: 1000,
        revalidateOnStale: false,
        key: () => "test-key",
      });

      r.fetch({ force: true });
      await delay(20);

      // Wait for stale
      await delay(50);

      r.fetch();
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1); // No background fetch
      expect(r.isFetching()).toBe(false);
    });

    test("staleTime Infinity never refetches on fetch", async () => {
      const fetcher = vi.fn(() => delay(`data-${fetcher.mock.calls.length}`, 10));
      const r = resource(fetcher, { staleTime: Infinity, cacheTime: 1000, key: () => "test-key" });

      r.fetch({ force: true });
      await delay(20);

      await delay(100);

      r.fetch();
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(r.isFetching()).toBe(false);
    });

    test("staleTime 0 always triggers background fetch on fetch", async () => {
      const fetcher = vi.fn(() => delay(`data-${fetcher.mock.calls.length}`, 10));
      const r = resource(fetcher, { staleTime: 0, cacheTime: 1000, key: () => "test-key" });

      r.fetch({ force: true });
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(r.data()).toBe("data-1");

      // Wait a bit to ensure time has passed (staleTime 0 means any time > 0 is stale)
      await delay(5);

      // staleTime 0 means always stale
      r.fetch();

      // Background fetch triggered immediately
      expect(r.isFetching()).toBe(true);
      expect(r.data()).toBe("data-1"); // Stale data returned

      await delay(30);

      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(r.data()).toBe("data-2");
    });

    test.each([
      [500, 500],
      [undefined, Infinity],
      [0, 0],
    ])("stores a staleTime of %s on the cache entry as %s", async (given, stored) => {
      const r = resource(() => delay("data"), {
        cacheTime: 1000,
        key: () => "test-key",
        staleTime: given,
      });

      r.fetch({ force: true });
      await delay(20);

      expect(resourceCache.map.get("test-key")?.staleTime).toBe(stored);
    });

    test.each([
      [500, 500],
      [undefined, 0],
    ])("resourceCache.set stores a staleTime of %s as %s", (given, stored) => {
      resourceCache.set("manual", "data", 1000, given);
      expect(resourceCache.map.get("manual")?.staleTime).toBe(stored);
    });
  });
});

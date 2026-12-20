import { describe, test, expect, beforeEach, afterEach, vi } from "vite-plus/test";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource, resourceCache } from "@hellajs/resource";

describe("resourceCache", () => {
  let mockTime = 0;
  let originalNow: typeof Date.now;

  beforeEach(() => {
    resetTestState();
    originalNow = Date.now;
  });

  afterEach(() => {
    Date.now = originalNow;
  });

  describe("LRU eviction", () => {
    test("runs the expired-entry sweep only after the 60 s throttle", () => {
      mockTime = Date.now() + 100000;
      Date.now = () => mockTime;

      resourceCache.cleanup();

      resourceCache.set("key1", "data1", 10);
      mockTime += 5;
      resourceCache.cleanup();
      expect(resourceCache.map.size).toBe(1);

      mockTime += 30;
      resourceCache.cleanup();
      expect(resourceCache.map.size).toBe(1);

      mockTime += 60000;
      resourceCache.cleanup();
      expect(resourceCache.map.size).toBe(0);
    });

    test("evicts oldest entries when exceeding maxSize", () => {
      resourceCache.setConfig({ maxSize: 3, enableLRU: true });

      mockTime = 1000;
      Date.now = () => mockTime;

      resourceCache.set("key1", "data1", 60000);
      mockTime += 100;
      resourceCache.set("key2", "data2", 60000);
      mockTime += 100;
      resourceCache.set("key3", "data3", 60000);

      mockTime += 100;
      resourceCache.get("key1");

      mockTime += 100;
      resourceCache.set("key4", "data4", 60000);
      mockTime += 100;
      resourceCache.set("key5", "data5", 60000);

      expect(resourceCache.map.size).toBe(3);
      expect(resourceCache.get<string>("key1")).toBe("data1");
      expect(resourceCache.get("key2")).toBeUndefined();
      expect(resourceCache.get("key3")).toBeUndefined();
      expect(resourceCache.get<string>("key4")).toBe("data4");
      expect(resourceCache.get<string>("key5")).toBe("data5");
    });

    test("evicts the oldest entry globally across fetcher scopes", async () => {
      resourceCache.setConfig({ maxSize: 2, enableLRU: true });

      const fetcherA = vi.fn((key: string) => delay(`a-${key}`, 5));
      const fetcherB = (key: string) => delay(`b-${key}`, 5);

      const rA = resource(fetcherA, { key: () => "1", cacheTime: 60000 });
      const rB = resource(fetcherB, { key: () => "2", cacheTime: 60000 });
      const rC = resource(fetcherA, { key: () => "3", cacheTime: 60000 });

      rA.fetch({ force: true });
      await delay(20);
      rB.fetch({ force: true });
      await delay(20);
      // The third entry crosses maxSize: the oldest (rA's) goes, whichever scope it sits in
      rC.fetch({ force: true });
      await delay(20);
      expect(resourceCache.map.size).toBe(2);
      expect(resourceCache.map.has("1")).toBe(false);
      expect(resourceCache.map.has("3")).toBe(true);

      // rC's entry survives → cache; rA's is gone → network. One spy reads both (same fetcher).
      rC.fetch();
      await delay(20);
      expect(fetcherA).toHaveBeenCalledTimes(2);
      rA.fetch();
      await delay(20);
      expect(fetcherA).toHaveBeenCalledTimes(3);
    });

    test("cleanup deletes at most 100 expired entries per pass within one scope", () => {
      mockTime = 1000;
      Date.now = () => mockTime;

      for (let i = 0; i < 150; i++) resourceCache.set(`k${i}`, i, 10);
      // Past every entry's cacheTime and the 60 s throttle armed by the first set()
      mockTime += 60000;
      resourceCache.cleanup();
      expect(resourceCache.map.size).toBe(50);

      mockTime += 60000;
      resourceCache.cleanup();
      expect(resourceCache.map.size).toBe(0);
    });

    test("deletes an entry exactly at its cacheTime", () => {
      mockTime = 1000;
      Date.now = () => mockTime;

      resourceCache.set("key", "data", 60000);
      // Exactly cacheTime later, when the 60 s throttle armed by set() has elapsed
      mockTime += 60000;
      resourceCache.cleanup();
      expect(resourceCache.map.size).toBe(0);
    });
  });
});

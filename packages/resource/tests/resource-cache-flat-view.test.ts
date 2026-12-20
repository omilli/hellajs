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

  describe("flat view", () => {
    test("map.get skips expired scope and finds fresh entry in another scope", async () => {
      mockTime = 1000;
      Date.now = () => mockTime;

      const fetcherA = () => delay("stale", 5);
      const fetcherB = () => delay("fresh", 5);

      // First scope gets entry with short TTL
      const rA = resource(fetcherA, { key: () => "shared-key", cacheTime: 30 });
      rA.fetch({ force: true });
      await delay(20);

      // Second scope gets entry with long TTL
      const rB = resource(fetcherB, { key: () => "shared-key", cacheTime: 60000 });
      rB.fetch({ force: true });
      await delay(20);

      // Advance past scope A's TTL but not scope B's
      mockTime += 50;

      // flatView.get should skip scope A's expired entry and return scope B's entry
      const entry = resourceCache.map.get("shared-key");
      expect(entry).toBeDefined();
      expect(entry?.data).toBe("fresh");
    });

    test("map.get returns undefined for a key no scope holds", () => {
      expect(resourceCache.map.get("no-such-key")).toBeUndefined();
    });

    test("map.has returns false for a key no scope holds", () => {
      expect(resourceCache.map.has("no-such-key")).toBe(false);
    });

    test("clear empties every scope", async () => {
      const fetcherA = vi.fn(async (k: string) => `a-${k}`);
      const fetcherB = vi.fn(async (k: string) => `b-${k}`);
      const rA = resource(fetcherA, { key: "k", cacheTime: 60000 });
      const rB = resource(fetcherB, { key: "k", cacheTime: 60000 });
      rA.fetch({ force: true });
      rB.fetch({ force: true });
      await delay(10);
      expect(resourceCache.map.size).toBe(2);

      resourceCache.map.clear();

      expect(resourceCache.map.size).toBe(0);
      await rA.fetch();
      await rB.fetch();
      expect(fetcherA).toHaveBeenCalledTimes(2);
      expect(fetcherB).toHaveBeenCalledTimes(2);
    });
  });
});

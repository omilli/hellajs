import { describe, test, expect, beforeEach, afterEach } from "vite-plus/test";
import { resetTestState } from "@utils/test-helpers.js";
import { resourceCache } from "@hellajs/resource";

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

  describe("set/get", () => {
    test("set with cacheTime=0 does nothing", () => {
      resourceCache.set("key1", "data1", 0);
      expect(resourceCache.map.size).toBe(0);
    });

    test("get updates lastAccess for LRU", () => {
      mockTime = 1000;
      Date.now = () => mockTime;

      resourceCache.set("key1", "data1", 60000);
      const entry = resourceCache.map.get("key1");
      const originalAccess = entry?.lastAccess;

      mockTime += 100;
      resourceCache.get("key1");
      const updatedEntry = resourceCache.map.get("key1");
      expect(updatedEntry?.lastAccess).toBeGreaterThan(originalAccess!);
    });

    test("get returns undefined and removes expired entry", () => {
      mockTime = 1000;
      Date.now = () => mockTime;

      resourceCache.set("expiring-key", "data", 10);
      mockTime += 20;

      const result = resourceCache.get<string>("expiring-key");
      expect(result).toBeUndefined();
      expect(resourceCache.map.has("expiring-key")).toBe(false);
    });

    test("get removes expired entries stored under structured keys", () => {
      mockTime = 1000;
      Date.now = () => mockTime;

      resourceCache.set({ team: 1 }, "roster", 10);
      expect(resourceCache.map.size).toBe(1);
      mockTime += 20;

      const result = resourceCache.get<string>({ team: 1 });
      expect(result).toBeUndefined();
      expect(resourceCache.map.size).toBe(0);
    });
  });
});

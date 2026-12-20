import { describe, test, expect, beforeEach, afterEach } from "vite-plus/test";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource, resourceCache } from "@hellajs/resource";

describe("resource", () => {
  let mockTime = 0;
  let originalNow: typeof Date.now;

  beforeEach(() => {
    resetTestState();
    originalNow = Date.now;
  });

  afterEach(() => {
    Date.now = originalNow;
  });

  describe("setData", () => {
    test.each([
      [
        "a function updater",
        (old: string | undefined) => (old ? `${old}-updated` : "updated"),
        "initial-updated",
      ],
      ["a direct value", "replaced", "replaced"],
    ])("setData accepts %s and updates the cached data", async (_, updater, expected) => {
      const r = resource(() => delay("initial"), { cacheTime: 60000, key: () => "test-key" });

      r.fetch({ force: true });
      await delay(20);
      r.setData(updater);

      expect(resourceCache.get<string>("test-key")).toBe(expected);
    });

    test("setData with function when cache miss and cacheTime > 0", () => {
      const r = resource(() => delay("initial"), { cacheTime: 60000, key: () => "test-key" });

      r.setData((old: string) => (old ? `${old}-updated` : "new"));
      expect(resourceCache.get<string>("test-key")).toBe("new");
    });

    test("setData ignores update when cacheTime is 0", () => {
      const r = resource(() => delay("initial"), { cacheTime: 0, key: () => "test-key" });

      r.setData("should-not-be-cached");
      expect(resourceCache.get<string>("test-key")).toBeUndefined();
    });

    test("setData with function updater re-creates expired cache entry", async () => {
      mockTime = 1000;
      Date.now = () => mockTime;

      const r = resource(() => delay("initial", 5), { cacheTime: 100, key: () => "expiring-key" });

      r.fetch({ force: true });
      await delay(20);

      // Entry exists and is fresh
      expect(resourceCache.get<string>("expiring-key")).toBe("initial");

      // Advance past TTL so cache entry expires
      mockTime += 200;

      // setData calls getCacheData internally which deletes the expired entry
      // At this point rawData() still has "initial", so the updater receives "initial"
      r.setData((old: string) => `${old}-updated`);

      // The cache entry was re-created with the new value
      expect(resourceCache.get<string>("expiring-key")).toBe("initial-updated");
    });

    test("throws when updater is undefined", () => {
      const r = resource(async () => "a");
      expect(() => r.setData(undefined as unknown as string)).toThrow(
        "[resource] setData: updater is required, received undefined",
      );
    });

    test("reports idle after setData clears the data", async () => {
      const r = resource(() => delay("data"), { initialData: "init" });
      r.fetch({ force: true });
      await delay(20);
      expect(r.status()).toBe("success");

      r.setData(() => undefined as unknown as string);

      expect(r.data()).toBeUndefined();
      expect(r.isLoading()).toBe(false);
      expect(r.status()).toBe("idle");
    });
  });
});

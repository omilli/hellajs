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

  describe("update", () => {
    test.each([
      ["a function updater", (old: string | undefined) => `${old}-updated`, "initial-updated"],
      ["a direct value", "replaced", "replaced"],
    ])("update accepts %s", (_, updater, expected) => {
      resourceCache.set("key1", "initial", 60000);

      const success = resourceCache.update("key1", updater);

      expect(success).toBe(true);
      expect(resourceCache.get<string>("key1")).toBe(expected);
    });

    test("update returns false for non-existent key", () => {
      const success = resourceCache.update("nonexistent", "value");
      expect(success).toBe(false);
    });

    test("update returns false for expired entry", () => {
      mockTime = 1000;
      Date.now = () => mockTime;

      resourceCache.set("key1", "data", 10);
      mockTime += 20;

      const success = resourceCache.update("key1", "updated");
      expect(success).toBe(false);
      expect(resourceCache.map.has("key1")).toBe(false);
    });

    test("updateMultiple processes array of updates", () => {
      resourceCache.set("key1", "data1", 60000);
      resourceCache.set("key2", "data2", 60000);

      resourceCache.updateMultiple([
        { key: "key1", updater: (old) => `${old}-updated` },
        { key: "key2", updater: "replaced" },
      ]);

      expect(resourceCache.get<string>("key1")).toBe("data1-updated");
      expect(resourceCache.get<string>("key2")).toBe("replaced");
    });

    test.each([
      ["update", () => resourceCache.update("k", undefined as unknown as string)],
      [
        "updateMultiple",
        () => resourceCache.updateMultiple([{ key: "k", updater: undefined as unknown as string }]),
      ],
    ])("%s throws on an undefined updater", (method, call) => {
      expect(call).toThrow(`[resource] ${method}: updater is required, received undefined`);
    });
  });
});

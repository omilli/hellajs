import { describe, test, expect, vi } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { store } from "@hellajs/store";
import { spyCleanup, effectRuns } from "./helpers";

describe("store", () => {
  describe("cleanup", () => {
    test("calls nested store cleanup methods", () => {
      const data = store({
        level1: { level2: { value: "deep" } },
      });

      const level1Cleaned = spyCleanup(data.level1);
      const level2Cleaned = spyCleanup(data.level1.level2);

      data.$cleanup();

      expect(level1Cleaned).toHaveBeenCalledTimes(1);
      expect(level2Cleaned).toHaveBeenCalledTimes(1);
    });

    test("signals remain usable after cleanup", () => {
      const data = store({ count: 0 });

      data.$cleanup();

      data.count(99);
      expect(data.count()).toBe(99);
    });

    test("cleanup does not dispose individual signals: effects still fire", () => {
      const data = store({ nested: { count: 0 } });
      const tracker = effectRuns(() => data.nested.count());

      expect(tracker).toHaveBeenCalledTimes(1);

      data.nested.count(1);
      flush();
      expect(tracker).toHaveBeenCalledTimes(2);

      // Cleanup only disposes nested store references, not individual signals
      data.$cleanup();

      data.nested.count(2);
      flush();
      // Signal still works: effect still fires
      expect(tracker).toHaveBeenCalledTimes(3);
    });

    test("cleanup is idempotent", () => {
      const data = store({ nested: { value: "a" } });

      expect(() => {
        data.$cleanup();
        data.$cleanup();
        data.$cleanup();
      }).not.toThrow();
    });

    test("cleans up a flat store without touching its signals", () => {
      const data = store({ x: 1, y: 2 });
      expect(() => data.$cleanup()).not.toThrow();
      expect(data.x()).toBe(1);
    });

    test("cleanup recurses into plain object values defined via defineProperty", () => {
      const inner = store({ count: 0 });
      const innerCleaned = spyCleanup(inner);
      const data = store({ nested: { count: 0 } });

      Object.defineProperty(data, "nested", {
        value: { group: inner },
        writable: false,
        enumerable: true,
        configurable: true,
      });

      data.$cleanup();

      expect(innerCleaned).toHaveBeenCalledTimes(1);
    });

    test("skips preserved function properties without invoking them", () => {
      const onSave = vi.fn((): string => "saved");
      const data = store({ count: 0, onSave, nested: { value: 1 } });
      const nestedCleaned = spyCleanup(data.nested);

      data.$cleanup();

      expect(onSave).not.toHaveBeenCalled();
      expect(nestedCleaned).toHaveBeenCalledTimes(1);
    });
  });
});

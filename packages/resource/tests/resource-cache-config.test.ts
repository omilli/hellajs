import { describe, test, expect, beforeEach } from "vite-plus/test";
import { resetTestState } from "@utils/test-helpers.js";
import { resourceCache } from "@hellajs/resource";

describe("resourceCache config", () => {
  beforeEach(() => {
    resetTestState();
  });

  test("setConfig merges configuration", () => {
    resourceCache.setConfig({ maxSize: 500 });
    expect(resourceCache.config.maxSize).toBe(500);
    expect(resourceCache.config.enableLRU).toBe(true);

    resourceCache.setConfig({ enableLRU: false });
    expect(resourceCache.config.maxSize).toBe(500);
    expect(resourceCache.config.enableLRU).toBe(false);
  });

  test.each([
    ["a string", "config"],
    ["null", null],
    ["an array", [1, 2]],
    ["a negative maxSize", { maxSize: -1 }],
    ["a NaN maxSize", { maxSize: Number.NaN }],
    ["a string enableLRU", { enableLRU: "yes" }],
  ])("setConfig rejects %s", (_, input) => {
    expect(() => {
      // @ts-expect-error — intentionally invalid config shapes
      resourceCache.setConfig(input);
    }).toThrow("[resource] setConfig:");
  });

  test("setConfig rejection leaves config untouched and cache writes still work", () => {
    expect(() => resourceCache.setConfig({ maxSize: -1 })).toThrow("[resource] setConfig:");
    expect(resourceCache.config.maxSize).toBe(1000);

    resourceCache.set("key1", "data1", 60000);
    expect(resourceCache.map.size).toBe(1);
  });

  test("config returns a copy — mutation cannot corrupt LRU", () => {
    (resourceCache.config as { maxSize: number }).maxSize = -1;

    resourceCache.set("k", 1, 60000);

    expect(resourceCache.map.size).toBe(1);
  });

  test("CacheConfig fields are readonly at the type surface", () => {
    // @ts-expect-error CacheConfig fields are readonly
    resourceCache.config.maxSize = 5;
    expect(resourceCache.config.maxSize).toBe(1000);
  });
});

import { describe, test, expect, beforeEach } from "vite-plus/test";
import { resetTestState } from "@utils/test-helpers.js";
import { resourceCache } from "@hellajs/resource";

describe("resourceCache", () => {
  beforeEach(() => {
    resetTestState();
  });

  describe("isOnline", () => {
    test("returns navigator.onLine value", () => {
      expect(resourceCache.isOnline()).toBe(navigator.onLine);
    });

    test("tracks online status changes from window events", () => {
      window.dispatchEvent(new Event("offline"));
      expect(resourceCache.isOnline()).toBe(false);

      window.dispatchEvent(new Event("online"));
      expect(resourceCache.isOnline()).toBe(true);
    });
  });
});

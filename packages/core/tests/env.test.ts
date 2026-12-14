import { describe, test, expect, beforeEach, afterEach } from "vite-plus/test";
import { hasWindow, hasDocument, hasNavigator } from "@hellajs/core";

describe("core", () => {
  describe("env", () => {
    const g = globalThis as unknown as Record<string, unknown>;
    let windowDesc: PropertyDescriptor | undefined;
    let documentDesc: PropertyDescriptor | undefined;
    let navigatorDesc: PropertyDescriptor | undefined;

    beforeEach(() => {
      windowDesc = Object.getOwnPropertyDescriptor(globalThis, "window");
      documentDesc = Object.getOwnPropertyDescriptor(globalThis, "document");
      navigatorDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    });

    afterEach(() => {
      if (windowDesc) Object.defineProperty(globalThis, "window", windowDesc);
      if (documentDesc) Object.defineProperty(globalThis, "document", documentDesc);
      if (navigatorDesc) Object.defineProperty(globalThis, "navigator", navigatorDesc);
    });

    test.each([
      { name: "hasWindow", key: "window", probe: hasWindow },
      { name: "hasDocument", key: "document", probe: hasDocument },
      { name: "hasNavigator", key: "navigator", probe: hasNavigator },
    ])("$name returns true in DOM environment", ({ probe }) => {
      expect(probe()).toBe(true);
    });

    test.each([
      { name: "hasWindow", key: "window", probe: hasWindow },
      { name: "hasDocument", key: "document", probe: hasDocument },
      { name: "hasNavigator", key: "navigator", probe: hasNavigator },
    ])("$name returns false when $key is absent", ({ key, probe }) => {
      delete g[key];
      expect(probe()).toBe(false);
    });
  });
});

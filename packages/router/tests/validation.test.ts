import { describe, test, expect, beforeEach } from "vite-plus/test";
import { router, navigate, route, href } from "@hellajs/router";
import { setupRouterEnv } from "./helpers";

describe("router", () => {
  describe("validation", () => {
    beforeEach(() => {
      setupRouterEnv();
    });

    test.each([
      [null, "[router] router: config must be an object"],
      [undefined, "[router] router: config must be an object, received undefined"],
      ["routes", "[router] router: config must be an object"],
      [[], "[router] router: config must be an object, received object"],
    ] as const)("throws when config is %j", (config, message) => {
      expect(() =>
        // @ts-expect-error - intentionally invalid config
        router(config),
      ).toThrow(message);
    });

    test.each([
      [null, "[router] navigate: path must be a string"],
      [undefined, "[router] navigate: path must be a string, received undefined"],
      [42, "[router] navigate: path must be a string, received number"],
    ] as const)("throws when navigate path is %s", (path, message) => {
      expect(() =>
        // @ts-expect-error - intentionally invalid path
        navigate(path),
      ).toThrow(message);
    });

    test("accepts a valid minimal config without throwing", () => {
      const info = router({ routes: {} });
      expect(info.handler).toBeNull();
      expect(typeof info.active).toBe("function");
    });

    test("navigates to a valid path without throwing", () => {
      router({ routes: { "/path": () => {} } });
      expect(() => navigate("/path")).not.toThrow();
      expect(route().path).toBe("/path");
    });

    test.each([
      [undefined, "undefined"],
      [42, "number"],
    ] as const)("throws when href path is %s", (path, kind) => {
      expect(() =>
        // @ts-expect-error - intentionally invalid: non-string path
        href(path),
      ).toThrow(`[router] href: path must be a string, received ${kind}`);
    });
  });
});

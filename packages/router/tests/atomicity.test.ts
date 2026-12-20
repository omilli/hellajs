import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { effect, flush } from "@hellajs/core";
import { router, route, navigate } from "@hellajs/router";
import { setupRouterEnv } from "./helpers";

describe("router", () => {
  describe("atomicity", () => {
    const usersHandler = vi.fn(() => {});
    const aboutHandler = vi.fn(() => {});

    beforeEach(() => {
      setupRouterEnv();
      router({
        routes: {
          "/users/:id": usersHandler,
          "/about": aboutHandler,
        },
      });
    });

    test("navigate fires route subscribers exactly once per navigation", () => {
      const tracker = vi.fn(() => {
        route().path;
      });
      effect(tracker);
      tracker.mockClear();
      navigate("/users/123");
      flush();
      expect(tracker).toHaveBeenCalledTimes(1);
    });

    test("route signal never exposes stale handler alongside new path", () => {
      const snapshots: Array<{ path: string; handler: unknown }> = [];
      effect(() => {
        snapshots.push({ path: route().path, handler: route().handler });
      });

      navigate("/users/123");
      flush();
      navigate("/about");
      flush();

      expect(snapshots).toEqual([
        { path: "/", handler: null },
        { path: "/users/123", handler: usersHandler },
        { path: "/about", handler: aboutHandler },
      ]);
    });

    test("popstate fires route subscribers exactly once per navigation", () => {
      const tracker = vi.fn(() => {
        route().path;
      });
      effect(tracker);
      tracker.mockClear();
      history.pushState({}, "", "/users/123");
      window.dispatchEvent(new Event("popstate"));
      flush();
      expect(tracker).toHaveBeenCalledTimes(1);
    });
  });
});

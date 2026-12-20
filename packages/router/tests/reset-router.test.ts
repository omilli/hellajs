import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { router, route, navigate, resetRouter } from "@hellajs/router";
import { setupRouterEnv } from "./helpers";

describe("resetRouter", () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    const env = setupRouterEnv();
    container = env.container;
  });

  test("resets config signals — after reset routes are empty so new navigation yields no match", () => {
    router({
      routes: {
        "/test": () => {
          container.textContent = "test";
        },
      },
    });
    navigate("/test");
    expect(container.textContent).toBe("test");
    expect(route().handler).not.toBeNull();

    resetRouter();

    navigate("/test");
    expect(route().handler).toBeNull();
  });

  test("detaches prior listeners so re-init does not double-fire", () => {
    const handler = vi.fn(() => {});
    router({
      routes: { "/": handler },
    });
    handler.mockClear();

    resetRouter();
    expect(route().handler).toBeNull();
    history.pushState(null, "", "/gone");
    window.dispatchEvent(new Event("popstate"));
    expect(route().path).toBe("/");

    router({
      routes: { "/": handler },
    });
    handler.mockClear();
    history.pushState(null, "", "/");
    window.dispatchEvent(new Event("popstate"));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test("does not mutate window.location or history", () => {
    const pathBefore = window.location.pathname;
    const lengthBefore = history.length;

    resetRouter();

    expect(window.location.pathname).toBe(pathBefore);
    expect(history.length).toBe(lengthBefore);
  });
});

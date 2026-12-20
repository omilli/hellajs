import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { router, navigate, route } from "@hellajs/router";
import { setupRouterEnv } from "./helpers";

describe("router", () => {
  let container: HTMLDivElement;
  let render: (content: string) => void;
  let testHandler: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    const env = setupRouterEnv();
    container = env.container;
    render = env.render;
    testHandler = vi.fn(() => render("test-page"));
  });

  describe("history integration", () => {
    test("handles browser popstate events", () => {
      const originalWindow = global.window;
      const mockAddEventListener = vi.fn(() => {});
      const mockRemoveEventListener = vi.fn(() => {});
      const mockLocation = { pathname: "/", search: "" };
      global.window = {
        addEventListener: mockAddEventListener,
        removeEventListener: mockRemoveEventListener,
        location: mockLocation,
      } as unknown as typeof global.window;

      try {
        router({
          routes: {
            "/test": testHandler,
          },
        });

        expect(route().path).toBe("/");
        expect(mockAddEventListener).toHaveBeenCalledWith("popstate", expect.any(Function));

        const calls = mockAddEventListener.mock.calls as unknown as [string, () => void][];
        mockLocation.pathname = "/test";
        mockLocation.search = "?q=hello";
        calls[0]![1]();

        expect(route().path).toBe("/test?q=hello");
        expect(route().handler).toBe(testHandler);
        expect(testHandler).toHaveBeenCalledTimes(1);
      } finally {
        global.window = originalWindow;
      }
    });

    test("sets handler reference on route signal", () => {
      const homeHandler = () => render("home");
      const aboutHandler = () => render("about");

      router({
        routes: {
          "/": homeHandler,
          "/about": aboutHandler,
        },
      });

      navigate("/");
      expect(route().handler as () => void).toBe(homeHandler);

      navigate("/about");
      expect(route().handler as () => void).toBe(aboutHandler);
    });

    test("navigates with replace option affecting history", () => {
      router({
        routes: {
          "/": () => render("home"),
          "/page1": () => render("page1"),
          "/page2": () => render("page2"),
        },
      });

      navigate("/");
      const initialLength = window.history.length;

      navigate("/page1");
      navigate("/page2", { replace: true });

      expect(window.history.length).toBe(initialLength + 1);
    });

    test("defaults to history mode when not specified", () => {
      router({
        routes: {
          "/": () => render("home"),
          "/test": () => render("test-page"),
        },
      });

      navigate("/test");
      expect(route().path).toBe("/test");
      expect(container.textContent).toBe("test-page");
      expect(window.location.pathname).toBe("/test");
      expect(window.location.hash).toBe("");
    });
  });
});

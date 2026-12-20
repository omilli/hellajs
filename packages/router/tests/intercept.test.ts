import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { suppressConsole } from "@utils/test-helpers.js";
import { router, route } from "@hellajs/router";
import { setupRouterEnv, expectLoggedError, clickAnchor } from "./helpers";

describe("router", () => {
  describe("anchor interception", () => {
    let container: HTMLDivElement;
    let render: (content: string) => void;

    beforeEach(() => {
      const env = setupRouterEnv();
      container = env.container;
      render = env.render;
    });

    test("intercepts same-origin anchor click and navigates", () => {
      router({
        routes: {
          "/": () => render("home"),
          "/about": () => render("about"),
        },
      });

      const event = clickAnchor("/about");

      expect(event.defaultPrevented).toBe(true);
      expect(route().path).toBe("/about");
      expect(container.textContent).toBe("about");
    });

    test("does not intercept cross-origin anchor clicks", () => {
      router({
        routes: { "/": () => render("home") },
      });

      const pathBefore = route().path;
      const event = clickAnchor("https://external.example.com/path");

      expect(event.defaultPrevented).toBe(false);
      expect(route().path).toBe(pathBefore);
    });

    test("does not intercept mailto: links", () => {
      router({
        routes: { "/": () => render("home") },
      });

      const pathBefore = route().path;
      const event = clickAnchor("mailto:test@example.com");

      expect(event.defaultPrevented).toBe(false);
      expect(route().path).toBe(pathBefore);
    });

    test("does not intercept tel: links", () => {
      router({
        routes: { "/": () => render("home") },
      });

      const pathBefore = route().path;
      const event = clickAnchor("tel:+1234567890");

      expect(event.defaultPrevented).toBe(false);
      expect(route().path).toBe(pathBefore);
    });

    test.each([["metaKey"], ["ctrlKey"], ["shiftKey"], ["altKey"]] as const)(
      "does not intercept %s modifier key clicks",
      (modifier) => {
        router({
          routes: { "/": () => render("home") },
        });

        const event = clickAnchor("/about", {
          event: { bubbles: true, cancelable: true, [modifier]: true },
        });

        expect(event.defaultPrevented).toBe(false);
      },
    );

    test("does not intercept target=_blank clicks", () => {
      router({
        routes: { "/": () => render("home") },
      });

      const event = clickAnchor("/about", { target: "_blank" });

      expect(event.defaultPrevented).toBe(false);
    });

    test("does not intercept target=_parent clicks", () => {
      router({
        routes: { "/": () => render("home") },
      });

      const event = clickAnchor("/about", { target: "_parent" });

      expect(event.defaultPrevented).toBe(false);
    });

    test("does not intercept download links", () => {
      router({
        routes: { "/": () => render("home") },
      });

      const event = clickAnchor("/file.pdf", { download: true });

      expect(event.defaultPrevented).toBe(false);
    });

    test("intercept: false disables anchor interception", () => {
      router({
        routes: { "/": () => render("home"), "/about": () => render("about") },
        intercept: false,
      });

      const pathBefore = route().path;
      const event = clickAnchor("/about");

      expect(event.defaultPrevented).toBe(false);
      expect(route().path).toBe(pathBefore);
    });

    test("interception works after re-calling router()", () => {
      router({
        routes: { "/": () => render("home") },
      });

      router({
        routes: { "/": () => render("home"), "/about": () => render("about") },
      });

      const event = clickAnchor("/about");

      expect(event.defaultPrevented).toBe(true);
      expect(route().path).toBe("/about");
    });

    test("re-calling router() removes previous click listener", () => {
      const origRemoveEventListener = document.removeEventListener.bind(document);
      const removeSpy = vi.fn(() => {});

      const mockRemoveEventListener = ((...args: unknown[]) => {
        removeSpy();
        return (origRemoveEventListener as (...args: unknown[]) => void)(...args);
      }) as unknown as typeof document.removeEventListener;

      document.removeEventListener = mockRemoveEventListener;

      try {
        router({
          routes: { "/": () => render("home") },
        });

        removeSpy.mockClear();

        router({
          routes: { "/": () => render("home"), "/about": () => render("about") },
        });

        expect(removeSpy).toHaveBeenCalledTimes(1);
      } finally {
        document.removeEventListener =
          origRemoveEventListener as unknown as typeof document.removeEventListener;
      }
    });

    test("does not intercept same-page hash anchors", () => {
      setupRouterEnv("http://localhost/docs");
      router({
        routes: { "/docs": () => render("docs") },
      });

      const pathBefore = route().path;
      const event = clickAnchor("#faq");

      expect(event.defaultPrevented).toBe(false);
      expect(route().path).toBe(pathBefore);
    });

    test("does not intercept full-href links differing only by hash", () => {
      setupRouterEnv("http://localhost/docs");
      router({
        routes: { "/docs": () => render("docs") },
      });

      const pathBefore = route().path;
      const event = clickAnchor("http://localhost/docs#faq");

      expect(event.defaultPrevented).toBe(false);
      expect(route().path).toBe(pathBefore);
    });

    test("treats hash-only hrefs as anchors in history mode", () => {
      router({
        routes: { "/": () => render("home") },
      });

      const pathBefore = route().path;
      const event = clickAnchor("#/about");

      expect(event.defaultPrevented).toBe(false);
      expect(route().path).toBe(pathBefore);
    });

    test("intercepts hash-mode anchor clicks", () => {
      router({
        routes: {
          "/": () => render("home"),
          "/about": () => render("about"),
        },
        mode: "hash",
      });

      const event = clickAnchor("#/about");

      expect(event.defaultPrevented).toBe(true);
      expect(route().path).toBe("/about");
    });

    test("does not intercept clicks on non-anchor elements", () => {
      router({
        routes: { "/": () => {} },
      });

      const el = document.createElement("div");
      el.textContent = "Not a link";
      document.body.appendChild(el);

      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      el.dispatchEvent(event);

      expect(event.defaultPrevented).toBe(false);
    });

    test("does not intercept click when already defaultPrevented", () => {
      router({
        routes: { "/": () => {} },
      });

      const el = document.createElement("a");
      el.href = "/about";
      el.textContent = "About";
      document.body.appendChild(el);

      const pathBefore = route().path;
      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      event.preventDefault();
      el.dispatchEvent(event);

      expect(route().path).toBe(pathBefore);
    });

    test("does not intercept clicks on anchors with a malformed href", () => {
      const sup = suppressConsole();
      try {
        router({
          routes: { "/": () => render("home") },
        });

        const pathBefore = route().path;
        const event = clickAnchor("http://[");

        expect(event.defaultPrevented).toBe(false);
        expect(route().path).toBe(pathBefore);
        expectLoggedError(sup, "[router] intercept: malformed href, skipping");
      } finally {
        sup.restore();
      }
    });

    test("treats hash-only hrefs as anchors in hash mode", () => {
      router({
        mode: "hash",
        routes: { "/": () => render("home"), "/about": () => render("about") },
      });

      const pathBefore = route().path;
      const event = clickAnchor("#faq");

      expect(event.defaultPrevented).toBe(false);
      expect(route().path).toBe(pathBefore);
    });

    test("ignores clicks whose target is not an Element", () => {
      router({
        routes: { "/": () => render("home"), "/about": () => render("about") },
      });

      const pathBefore = route().path;
      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      document.dispatchEvent(event);

      expect(event.defaultPrevented).toBe(false);
      expect(route().path).toBe(pathBefore);
    });
  });
});

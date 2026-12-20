import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { delay, resetTestState, deferred } from "@utils/test-helpers.js";
import { mount, onError } from "@hellajs/dom";
import { withCapturedConsoleAsync } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("async mount", () => {
    test("renders content from async component function", async () => {
      mount(async () => <div id="async-loaded">loaded</div>);
      expect(document.getElementById("async-loaded")).toBeNull();
      await delay();
      expect(document.getElementById("async-loaded")?.textContent).toBe("loaded");
    });

    test("async mount returns a handle with container and flush before attaching", async () => {
      const app = mount(async () => {
        await delay(10);
        return <div>async</div>;
      });

      expect(app.container).toBeInstanceOf(Element);
      expect(typeof app.flush).toBe("function");

      await delay(20);
      expect(app.container.textContent).toBe("async");
    });

    test("routes rejection through dispatchError when no onError handler", async () => {
      const { errors } = await withCapturedConsoleAsync(async () => {
        mount(async () => {
          throw new Error("async mount fail");
        });
        await delay();
      });
      expect(errors.length).toBe(1);
      expect(errors[0]?.[1]).toBeInstanceOf(Error);
      expect((errors[0]?.[1] as Error).message).toBe("async mount fail");
    });

    test("routes rejection through onError handler when registered", async () => {
      const handler = vi.fn(() => null);
      onError(handler);
      mount(async () => {
        throw new Error("handler test");
      });
      await delay();
      expect(handler).toHaveBeenCalledTimes(1);
      expect((handler.mock.calls[0] as unknown[])?.[0]).toBeInstanceOf(Error);
      onError(null);
    });
    test("unmount before an async mount attaches cancels the late resolution", async () => {
      const { promise, resolve: resolveMount } = deferred<void>();
      const slow = () => promise.then(() => <div id="late">late</div>);

      const handle = mount(slow);
      handle.unmount();
      resolveMount();
      await delay();

      expect(document.getElementById("late")).toBeNull();
      expect(document.getElementById("app")?.childElementCount).toBe(0);
    });
  });
});

import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { delay, resetTestState, setupContainer, deferred } from "@utils/test-helpers.js";
import { mount, onError, Suspense } from "@hellajs/dom";
import { component } from "@hellajs/dom/runtime";
import type { HellaNode } from "@hellajs/dom";
import { withCapturedConsoleAsync } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("Suspense", () => {
    test("mounts sync children directly with no fallback shown", () => {
      const handler = vi.fn(() => {});
      const App = () => (
        <div id="root">
          <Suspense fallback={<i>wait</i>}>
            <button id="btn" on:click={handler}>
              go
            </button>
          </Suspense>
        </div>
      );
      const container = setupContainer();
      mount(<App></App>, container);
      expect(container.querySelector("#btn")).not.toBeNull();
      expect(container.querySelector("i")).toBeNull(); // fallback is server-stream-only
      document.getElementById("btn")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(handler).toHaveBeenCalledTimes(1);
    });

    test("renders a JSX array child instead of stringifying it", () => {
      // JSX compiles <Suspense><b/></Suspense> to component(Suspense, { children: [<b/>] }) — an array.
      // resolveNode must mount the element, not fall through to a stringified text node.
      const handler = vi.fn(() => {});
      const container = setupContainer();
      mount(
        <div>
          {component(Suspense, {
            fallback: <i>wait</i>,
            children: [
              <button id="jsx-one" on:click={handler}>
                go
              </button>,
            ],
          })}
        </div>,
        container,
      );
      const btn = container.querySelector("#jsx-one");
      expect(btn).not.toBeNull();
      expect(container.textContent).not.toContain("[object Object]");
      btn!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(handler).toHaveBeenCalledTimes(1);
    });

    test("renders multiple JSX array children in document order", () => {
      const container = setupContainer();
      mount(
        <div>
          {component(Suspense, { children: [<b id="jsx-first">A</b>, <i id="jsx-second">B</i>] })}
        </div>,
        container,
      );
      const ordered = Array.from(container.querySelectorAll("#jsx-first, #jsx-second")).map(
        (el) => el.id,
      );
      expect(ordered).toEqual(["jsx-first", "jsx-second"]);
      expect(container.textContent).not.toContain("[object Object]");
    });

    test("Promise child shows the fallback, then swaps the resolved content in", async () => {
      const container = setupContainer();
      mount(
        <div>
          <Suspense fallback={<i id="fb">wait</i>}>
            {() => Promise.resolve(<p id="p">data</p>)}
          </Suspense>
        </div>,
        container,
      );
      expect(container.querySelector("#fb")).not.toBeNull(); // fallback shown immediately
      await delay(0);
      expect(container.querySelector("#fb")).toBeNull(); // fallback removed
      expect(container.querySelector("#p")!.textContent).toBe("data"); // resolved swapped in
    });

    test("function child returning a sync node renders the node (not [object Object])", () => {
      const container = setupContainer();
      mount(
        <div>
          <Suspense fallback={<i>wait</i>}>{() => <b id="b">sync</b>}</Suspense>
        </div>,
        container,
      );
      const b = container.querySelector("#b");
      expect(b).not.toBeNull();
      expect(b!.textContent).toBe("sync");
      expect(container.textContent).not.toContain("[object");
    });

    test("Promise child as a JSX array (children: [fn]) suspends instead of stringifying", async () => {
      // the compiler compiles <Suspense>{() => …}</Suspense> to component(Suspense, { children: [fn] }) — an array.
      // The fresh mount branch must unwrap the length-1 array and evaluate the producer, not stringify it.
      const container = setupContainer();
      mount(
        <div>
          {component(Suspense, {
            fallback: <i id="fb">wait</i>,
            children: [() => Promise.resolve(<p id="p">data</p>)],
          })}
        </div>,
        container,
      );
      expect(container.querySelector("#fb")).not.toBeNull();
      await delay(0);
      expect(container.querySelector("#fb")).toBeNull();
      expect(container.querySelector("#p")!.textContent).toBe("data");
      expect(container.textContent).not.toContain("[object");
    });

    test("Promise child with no fallback shows nothing until resolve", async () => {
      const container = setupContainer();
      mount(
        <div>
          <Suspense>{() => Promise.resolve(<p id="p">data</p>)}</Suspense>
        </div>,
        container,
      );
      expect(container.querySelector("#p")).toBeNull(); // nothing while pending
      await delay(0);
      expect(container.querySelector("#p")!.textContent).toBe("data");
    });

    test("Promise rejection bubbles to onError and renders its fallback", async () => {
      const handler = vi.fn(() => <p id="err">failed</p>);
      const off = onError(handler);
      const container = setupContainer();
      mount(
        <div>
          <Suspense fallback={<i id="fb">wait</i>}>
            {() => Promise.reject(new Error("boom"))}
          </Suspense>
        </div>,
        container,
      );
      expect(container.querySelector("#fb")).not.toBeNull(); // pending fallback shown
      await delay(0);
      expect(handler).toHaveBeenCalledTimes(1); // bubbled to onError
      expect(container.querySelector("#fb")).toBeNull(); // pending fallback removed
      expect(container.querySelector("#err")!.textContent).toBe("failed"); // error fallback rendered
      off();
    });

    test("Promise rejection with no boundary logs and renders nothing", async () => {
      const { errors } = await withCapturedConsoleAsync(async () => {
        const container = setupContainer();
        mount(
          <div>
            <Suspense fallback={<i id="fb">wait</i>}>
              {() => Promise.reject(new Error("boom"))}
            </Suspense>
          </div>,
          container,
        );
        await delay(0);
        expect(container.querySelector("#fb")).toBeNull(); // pending fallback removed
        expect(container.querySelector("i")).toBeNull(); // nothing rendered
      });
      expect(errors.length).toBeGreaterThan(0); // [dom] logged
    });

    test("unmount before resolve discards the late resolution", async () => {
      const { promise: pending, resolve: resolvePromise } = deferred<HellaNode>();
      const handle = mount(
        <div id="c">
          <Suspense fallback={<i id="fb">wait</i>}>{() => pending}</Suspense>
        </div>,
      );
      const container = document.getElementById("c")!;
      expect(container.querySelector("#fb")).not.toBeNull(); // pending fallback shown
      handle.unmount(); // suspenseCleanup → cancelled
      resolvePromise(<p id="late">late</p>); // resolve after unmount
      await pending;
      await delay(0);
      expect(container.querySelector("#late")).toBeNull(); // cancelled — resolved content never inserted
    });

    test("unmount before reject suppresses the onError dispatch", async () => {
      const { promise: pending, reject: rejectPromise } = deferred<HellaNode>();
      const handler = vi.fn(() => <p id="err"></p>);
      const off = onError(handler);
      const handle = mount(
        <div id="c">
          <Suspense fallback={<i>wait</i>}>{() => pending}</Suspense>
        </div>,
      );
      handle.unmount(); // suspenseCleanup → cancelled
      rejectPromise(new Error("boom")); // reject after unmount
      await delay(0);
      expect(handler).not.toHaveBeenCalled(); // cancelled → no dispatchError
      off();
    });
  });
});

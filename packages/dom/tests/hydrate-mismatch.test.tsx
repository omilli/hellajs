import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { delay, resetTestState, deferred } from "@utils/test-helpers.js";
import { hydrate, onError } from "@hellajs/dom";
import type { TemplateBuildFn } from "@hellajs/dom";
import { twoTargetContainer, suppressWarn, fallbackHandler } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("hydrate mismatch and degradation", () => {
    test("throws the mismatch error when a static subtree's tag mismatches the server HTML", async () => {
      const { container, client } = await twoTargetContainer(`
        const App = () => (
          <div id="s">
            <span>server</span>
          </div>
        );
        const __out = { App };
      `);
      container.innerHTML = "<section><span>server</span></section>";

      // The flagged adoption contract: a root claim against a mismatching server element is
      // divergence — the walker-era warn + subtree-replace does not exist for imperative roots.
      expect(() =>
        suppressWarn(() => {
          hydrate(client.App as TemplateBuildFn, container);
        }),
      ).toThrow("[dom] hydrate: unmatched server DOM for imperative root");
    });

    test("routes a throwing function-ref prop through the boundary fallback on hydrate", async () => {
      const { container, client } = await twoTargetContainer(`
        import { signal } from "@hellajs/core";
        const shouldThrow = signal(false);
        const App = () => (
          <div error:fallback={() => <span>Caught</span>}>
            <span
              id="p"
              data-x={() => {
                if (shouldThrow()) throw new Error("prop");
                return "ok";
              }}
            ></span>
          </div>
        );
        const __out = { App, shouldThrow };
      `);
      hydrate(client.App as TemplateBuildFn, container);
      expect(container.querySelector("#p")?.getAttribute("data-x")).toBe("ok");

      fallbackHandler();
      (client.shouldThrow as (v: boolean) => void)(true);
      flush();

      expect(container.textContent).toBe("Caught");
    });

    test("re-renders a hydrated reactive region through the proxy path when it resolves to an isDynamic component", async () => {
      const { container, client } = await twoTargetContainer(`
        import { signal } from "@hellajs/core";
        const toggle = signal(null);
        const App = () => <div id="host">{toggle}</div>;
        const __out = { App, toggle };
      `);
      hydrate(client.App as TemplateBuildFn, container);

      const Dyn = ((parent: Element) => {
        parent.appendChild(document.createElement("span")).textContent = "dyn";
      }) as (() => void) & { isDynamic: boolean; nodeType?: number };
      Dyn.isDynamic = true;
      Dyn.nodeType = 1;

      (client.toggle as (v: unknown) => void)(Dyn);
      flush();

      expect(container.querySelector("#host span")?.textContent).toBe("dyn");
      expect(container.textContent).not.toContain("[object");
    });

    test("dispatches a hydrated reactive region that throws on re-run", async () => {
      const { container, client } = await twoTargetContainer(`
        import { signal } from "@hellajs/core";
        const shouldThrow = signal(false);
        const App = () => (
          <div>
            {() => {
              if (shouldThrow()) throw new Error("region");
              return "ok";
            }}
          </div>
        );
        const __out = { App, shouldThrow };
      `);
      hydrate(client.App as TemplateBuildFn, container);
      expect(container.textContent).toBe("ok");

      const handler = vi.fn(() => null);
      onError(handler);
      (client.shouldThrow as (v: boolean) => void)(true);
      flush();

      expect(handler).toHaveBeenCalledTimes(1);
      const context = ((handler.mock.calls[0] as unknown[])[1] as { phase: string }).phase;
      expect(context).toBe("mount");
      onError(null);
    });

    test("renders the boundary fallback for a hydrated reactive region that throws on re-run", async () => {
      const { container, client } = await twoTargetContainer(`
        import { signal } from "@hellajs/core";
        const shouldThrow = signal(false);
        const App = () => (
          <div id="b" error:fallback={(e) => <span>FB:{e.message}</span>}>
            <b id="pre">pre</b>
            {() => {
              if (shouldThrow()) throw new Error("region");
              return "ok";
            }}
            <b id="post">post</b>
          </div>
        );
        const __out = { App, shouldThrow };
      `);
      fallbackHandler();
      hydrate(client.App as TemplateBuildFn, container);
      (client.shouldThrow as (v: boolean) => void)(true);
      await delay();
      onError(null);
      expect(container.textContent).toBe("preFB:regionpost"); // fallback seated at the anchor, siblings preserved
    });

    test("renders the boundary fallback for a hydrated reactive region whose getter throws on first run", async () => {
      const { container, client } = await twoTargetContainer(`
        import { signal } from "@hellajs/core";
        const shouldThrow = signal(__HELLA_ARM !== "server");
        const App = () => (
          <div id="b" error:fallback={(e) => <span>FB:{e.message}</span>}>
            <b id="pre">pre</b>
            {() => {
              if (shouldThrow()) throw new Error("region");
              return "ok";
            }}
            <b id="post">post</b>
          </div>
        );
        const __out = { App, shouldThrow };
      `);
      fallbackHandler();
      hydrate(client.App as TemplateBuildFn, container); // server rendered "ok"; the client getter throws on the effect's first run
      expect(container.textContent).toBe("preFB:regionpost");

      (client.shouldThrow as (v: boolean) => void)(false);
      await delay();
      onError(null);
      expect(container.textContent).toBe("preokpost"); // the recovered run replaces the fallback
    });

    test("throws the mismatch error when a raw child's region markers are missing", async () => {
      const { container, client } = await twoTargetContainer(`
        import { raw } from "@hellajs/dom";
        const App = () => <div id="rawhost">{raw("<b>client</b>")}</div>;
        const __out = { App };
      `);
      container.innerHTML = '<div id="rawhost"><b>server</b></div>';

      // Raw regions are always marker-bounded; a missing marker is divergence.
      expect(() =>
        suppressWarn(() => {
          hydrate(client.App as TemplateBuildFn, container);
        }),
      ).toThrow("[dom] hydrate: unmatched server DOM for imperative root");
    });

    test("warns and fresh-mounts a reactive child when its region markers are missing", async () => {
      const { container, client } = await twoTargetContainer(`
        const App = () => <div id="rh">{() => "client"}</div>;
        const __out = { App };
      `);
      container.innerHTML = '<div id="rh">server</div>';

      const { warnings } = suppressWarn(() => {
        hydrate(client.App as TemplateBuildFn, container);
      });

      expect(container.querySelector("#rh")?.textContent).toContain("client");
      expect(warnings.length).toBe(1);
    });

    test("gathers nested regions depth-aware when a fragment contains a direct reactive child", async () => {
      const { container, client } = await twoTargetContainer(`
        const Frag = () => (
          <>
            {() => "a"}
            <i>b</i>
          </>
        );
        const App = () => (
          <div id="ng">
            <Frag></Frag>
          </div>
        );
        const __out = { App };
      `);

      hydrate(client.App as TemplateBuildFn, container);

      expect(container.querySelectorAll("#ng i")).toHaveLength(1);
      expect(container.textContent).toContain("a");
      expect(container.textContent).toContain("b");
    });

    test("adopts the region content when an open marker has no matching close", async () => {
      const { container, client } = await twoTargetContainer(`
        const App = () => <div id="ur">{() => "client"}</div>;
        const __out = { App };
      `);
      container.innerHTML = '<div id="ur"><!--[-->server</div>';

      hydrate(client.App as TemplateBuildFn, container);

      expect(container.querySelector("#ur")?.textContent).toContain("server");
    });

    test("throws the mismatch error on a root tag mismatch", async () => {
      const { container, client } = await twoTargetContainer(`
        const App = () => <div id="root">content</div>;
        const __out = { App };
      `);
      container.innerHTML = `<span id="root">server-span</span>`;

      // The flagged adoption contract: a root claim against a mismatching server element is
      // divergence — the walker-era warn + subtree-replace does not exist for imperative roots.
      expect(() =>
        suppressWarn(() => {
          hydrate(client.App as TemplateBuildFn, container);
        }),
      ).toThrow("[dom] hydrate: unmatched server DOM for imperative root");
    });

    test("throws the mismatch error when a claimed child has no server node", async () => {
      const { container, client } = await twoTargetContainer(`
        import { signal } from "@hellajs/core";
        const cls = signal("c");
        const App = () => (
          <div id="root">
            <span id="s" class={cls}>
              x
            </span>
          </div>
        );
        const __out = { App, cls };
      `);
      container.innerHTML = `<div id="root"></div>`;

      // The flagged adoption contract: a claim with no matching server node is divergence —
      // the walker-era warn + fresh-mount degradation does not exist for imperative roots.
      expect(() =>
        suppressWarn(() => {
          hydrate(client.App as TemplateBuildFn, container);
        }),
      ).toThrow("[dom] hydrate: unmatched server DOM for imperative root");
    });

    test("throws the mismatch error when a non-static element's tag mismatches the server HTML", async () => {
      const { container, client } = await twoTargetContainer(`
        const App = () => (
          <div id="ns">
            <span>{() => "client"}</span>
          </div>
        );
        const __out = { App };
      `);
      container.innerHTML = "<section><span>server</span></section>";

      expect(() =>
        suppressWarn(() => {
          hydrate(client.App as TemplateBuildFn, container);
        }),
      ).toThrow("[dom] hydrate: unmatched server DOM for imperative root");
    });

    test("dispatches a throwing beforeMount hook during hydrate and continues mounting", async () => {
      const handler = vi.fn(() => null);
      onError(handler);
      const { container, client } = await twoTargetContainer(`
        const App = () => (
          <div
            id="bm"
            hook:beforeMount={() => {
              throw new Error("beforeMount hydrate");
            }}
          >
            x
          </div>
        );
        const __out = { App };
      `);

      hydrate(client.App as TemplateBuildFn, container);

      expect(handler).toHaveBeenCalledTimes(1);
      expect(container.querySelector("#bm")?.textContent).toBe("x");
      onError(null);
    });

    test("adopts children in place when a fragment's markers are missing", async () => {
      const { container, client } = await twoTargetContainer(`
        const Frag = () => (
          <>
            <i>a</i>
            <i>b</i>
          </>
        );
        const App = () => (
          <div id="fg">
            <Frag></Frag>
          </div>
        );
        const __out = { App };
      `);
      container.innerHTML = '<div id="fg"><i>a</i><i>b</i></div>';

      // Fragment builds claim their static roots positionally — markers are not required.
      hydrate(client.App as TemplateBuildFn, container);

      expect(container.querySelectorAll("#fg i")).toHaveLength(2);
    });

    test("unmount before an async hydrate attaches cancels the late resolution", async () => {
      const { container, client } = await twoTargetContainer(`
        const App = () => <div id="hlate">late</div>;
        const __out = { App };
      `);
      container.innerHTML = "<div>server</div>";
      const { promise, resolve: resolveHydrate } = deferred<void>();
      const slow = () => promise.then(() => client.App as TemplateBuildFn);

      const handle = hydrate(slow, container);
      handle.unmount();
      resolveHydrate();
      await delay();

      expect(container.textContent).toBe("server");
    });
  });
});

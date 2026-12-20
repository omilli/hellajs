import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { hydrate, onError } from "@hellajs/dom";
import type { TemplateBuildFn } from "@hellajs/dom";
import {
  twoTargetStreamed,
  twoTargetContainer,
  suppressWarn,
  withCapturedConsole,
} from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom hydrate <Suspense>", () => {
  test("swaps staged children in, removes the template, and hydrates them reactively", async () => {
    const { container, client } = await twoTargetStreamed(`
      import { Suspense } from "@hellajs/dom";
      import { signal } from "@hellajs/core";
      const count = signal(0);
      const App = () => (
        <div id="root">
          <Suspense fallback={<span id="fb">loading</span>}>
            {
              <b id="b" data-n={count}>
                x
              </b>
            }
          </Suspense>
        </div>
      );
      const __out = { App, count };
    `);
    expect(container.querySelector("#fb")).not.toBeNull(); // fallback present pre-hydrate

    hydrate(client.App as TemplateBuildFn, container);
    expect(container.querySelector("#fb")).toBeNull(); // fallback swapped out
    expect(container.querySelector("template")).toBeNull(); // template removed
    const b = container.querySelector("#b")!;
    expect(b.getAttribute("data-n")).toBe("0");

    (client.count as (v: number) => void)(7);
    flush();
    expect(b.getAttribute("data-n")).toBe("7"); // children hydrated + reactive
  });

  test("degrades to a client re-suspend when the streamed stage never arrives", async () => {
    // Per-arm child identity proves the CLIENT arm's own child rendered: the server's
    // resolved copy rides the staged <template> — stripped here to simulate the dead stream.
    const { container, client } = await twoTargetStreamed(`
      import { Suspense } from "@hellajs/dom";
      const child = () =>
        Promise.resolve(
          __HELLA_ARM === "server" ? <p id="p-server">data</p> : <p id="p-client">late</p>,
        );
      const App = () => (
        <div id="root">
          <Suspense fallback={<span id="fb">loading</span>}>{child}</Suspense>
        </div>
      );
      const __out = { App };
    `);
    expect(container.querySelector("template")).not.toBeNull();
    container.querySelector("template")!.remove();

    const { warns } = withCapturedConsole(() => {
      hydrate(client.App as TemplateBuildFn, container);
    });
    expect(warns.some((w) => String(w[0]).includes("suspense stage missing"))).toBe(true);

    await delay();
    expect(container.querySelector("#p-client")!.textContent).toBe("late");
    expect(container.querySelector("#p-server")).toBeNull(); // server copy died with the template
    expect(container.querySelector("#fb")).toBeNull(); // fallback cleared on settle
  });

  test("bubbles a degradation rejection to onError and drops the fallback", async () => {
    const { container, client } = await twoTargetStreamed(`
      import { Suspense } from "@hellajs/dom";
      import { signal } from "@hellajs/core";
      const failNow = signal(false);
      const App = () => (
        <div>
          <Suspense fallback={<p>loading</p>}>
            {() => (failNow() ? Promise.reject(new Error("stage boom")) : Promise.resolve(<b>ok</b>))}
          </Suspense>
        </div>
      );
      const __out = { App, failNow };
    `);
    container.querySelector("template")?.remove();

    const handler = vi.fn(() => null);
    onError(handler);
    (client.failNow as (v: boolean) => void)(true);
    suppressWarn(() => {
      hydrate(client.App as TemplateBuildFn, container);
    });
    // a synchronously-rejected promise chains .then(f).catch(g) over two microtask hops —
    // delay(0) crosses a macrotask boundary, draining the pending microtask queue before firing
    await delay(0);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain("loading");
    expect(container.textContent).not.toContain("[object");
    onError(null);
  });

  test("hydrates async-resolved children (Promise getter) from the staged template", async () => {
    const { container, client } = await twoTargetStreamed(`
      import { Suspense } from "@hellajs/dom";
      const App = () => (
        <div id="root">
          <Suspense fallback={<i>wait</i>}>{() => Promise.resolve(<p id="p">data</p>)}</Suspense>
        </div>
      );
      const __out = { App };
    `);

    hydrate(client.App as TemplateBuildFn, container);
    expect(container.querySelector("#p")!.textContent).toBe("data");
    expect(container.querySelector("i")).toBeNull(); // fallback gone
  });

  test("hydrates a fragment child (multiple resolved nodes)", async () => {
    const { container, client } = await twoTargetStreamed(`
      import { Suspense } from "@hellajs/dom";
      const App = () => (
        <div id="root">
          <Suspense fallback={<i>wait</i>}>
            {
              <>
                <b id="b1">1</b>
                <b id="b2">2</b>
              </>
            }
          </Suspense>
        </div>
      );
      const __out = { App };
    `);

    hydrate(client.App as TemplateBuildFn, container);
    expect(container.querySelector("#b1")!.textContent).toBe("1");
    expect(container.querySelector("#b2")!.textContent).toBe("2");
  });

  test("hydrates array children and wires each reactive binding", async () => {
    // JSX compiles multiple children to an array; hydrate must bind each swapped child, not just place it.
    const { container, client } = await twoTargetStreamed(`
      import { Suspense } from "@hellajs/dom";
      const hits = { n: 0 };
      const App = () => (
        <div id="root">
          <Suspense fallback={<i>wait</i>}>
            <button id="hx-a" on:click={() => { hits.n++; }}>
              A
            </button>
            <button id="hx-b" on:click={() => { hits.n++; }}>
              B
            </button>
          </Suspense>
        </div>
      );
      const __out = { App, hits };
    `);

    hydrate(client.App as TemplateBuildFn, container);
    container.querySelector("#hx-a")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    container.querySelector("#hx-b")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect((client.hits as { n: number }).n).toBe(2);
  });

  test("adopts children from an ssr.async render (no stage — children already present)", async () => {
    const { container, client } = await twoTargetContainer(`
      import { Suspense } from "@hellajs/dom";
      const hits = { n: 0 };
      const App = () => (
        <div id="root">
          <Suspense fallback={<i>wait</i>}>
            <button id="btn" on:click={() => { hits.n++; }}>
              go
            </button>
          </Suspense>
        </div>
      );
      const __out = { App, hits };
    `); // sync ssr → children present, no template
    expect(container.querySelector("#btn")).not.toBeNull();

    hydrate(client.App as TemplateBuildFn, container);
    container.querySelector("#btn")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect((client.hits as { n: number }).n).toBe(1);
  });

  test("adopts inline children without re-suspending under non-streamed ssr", async () => {
    const { container, client } = await twoTargetContainer(`
      import { Suspense } from "@hellajs/dom";
      const App = () => (
        <div>
          <Suspense fallback={<p>loading</p>}>{<b id="nb">inline</b>}</Suspense>
        </div>
      );
      const __out = { App };
    `);

    const { warnings } = suppressWarn(() => {
      hydrate(client.App as TemplateBuildFn, container);
    });

    expect(container.querySelectorAll("#nb")).toHaveLength(1);
    expect(container.textContent).toContain("inline");
    expect(warnings.length).toBe(0);
  });
});

import { describe, test, expect, vi } from "vite-plus/test";
import { signal } from "@hellajs/core";
import { suppressConsole } from "@utils/test-helpers.js";
import { ForEach, Transition, Portal, Lazy } from "@hellajs/dom";
import { ssr } from "@hellajs/ssr";
import type { HellaNode } from "@hellajs/dom";
import { collect, parityCases, attributeCases, unknownKindNode } from "./helpers";

describe("ssr.async", () => {
  test("resolves a static node to the same HTML as ssr", async () => {
    expect(await ssr.async(<div>hi</div>)).toBe("<div>hi</div>");
  });

  test("returns a Promise<string>", () => {
    const result = ssr.async(<div></div>);
    expect(result instanceof Promise).toBe(true);
  });

  test("awaits a Promise-returning child in a marker-bounded region", async () => {
    expect(await ssr.async(<p>{() => Promise.resolve(5)}</p>)).toBe("<p><!--[-->5<!--]--></p>");
  });

  test('escapes an awaited Promise value inside the region (<, >, &, ")', async () => {
    expect(await ssr.async(<p>{() => Promise.resolve('<b>&"x')}</p>)).toBe(
      "<p><!--[-->&lt;b&gt;&amp;&quot;x<!--]--></p>",
    );
  });

  test("awaits a Promise-returning function-ref prop value as an attribute", async () => {
    expect(await ssr.async(<input value={() => Promise.resolve("x")} />)).toBe('<input value="x">');
  });

  test("awaits the Promise nodes that warn under sync ssr with zero warns", async () => {
    // Same child + prop shapes the sync tests assert warn on — the async walker awaits them (no warn, resolved output).
    const suppressed = suppressConsole();
    try {
      expect(await ssr.async(<div>{() => Promise.resolve(5)}</div>)).toBe(
        "<div><!--[-->5<!--]--></div>",
      );
      expect(await ssr.async(<input value={() => Promise.resolve("x")} />)).toBe(
        '<input value="x">',
      );
      expect(suppressed.warns).toHaveLength(0);
    } finally {
      suppressed.restore();
    }
  });

  test("awaits a Promise-returning ForEach each and renders items in a marker region", async () => {
    const node = (
      <ul>
        <ForEach
          each={() => Promise.resolve([1, 2, 3]) as unknown as number[]}
          use={(n: number) => <li>{n}</li>}
        ></ForEach>
      </ul>
    );
    expect(await ssr.async(node)).toBe("<ul><!--[--><li>1</li><li>2</li><li>3</li><!--]--></ul>");
  });

  test("renders the Transition child when a Promise show resolves true", async () => {
    const node = (
      <div>
        <Transition show={() => Promise.resolve(true) as unknown as boolean}>
          {<p>on</p>}
        </Transition>
      </div>
    );
    expect(await ssr.async(node)).toBe("<div><!--[--><p>on</p><!--]--></div>");
  });

  test("emits an empty marker region when a Promise show resolves false", async () => {
    const node = (
      <div>
        <Transition show={() => Promise.resolve(false) as unknown as boolean}>
          {<p>on</p>}
        </Transition>
      </div>
    );
    expect(await ssr.async(node)).toBe("<div><!--[--><!--]--></div>");
  });

  test("awaits a Promise resolving to a HellaNode and recurses", async () => {
    expect(await ssr.async(<div>{() => Promise.resolve(<b>on</b>)}</div>)).toBe(
      "<div><!--[--><b>on</b><!--]--></div>",
    );
  });

  test("fully unwraps nested thenables (Promise resolving to a Promise)", async () => {
    expect(await ssr.async(<p>{() => Promise.resolve(Promise.resolve(1))}</p>)).toBe(
      "<p><!--[-->1<!--]--></p>",
    );
  });

  test("propagates a rejected Promise to the caller", async () => {
    await expect(ssr.async(<p>{() => Promise.reject(new Error("boom"))}</p>)).rejects.toThrow(
      "boom",
    );
  });

  test("parity: ssr.async matches ssr for non-Promise trees (static)", async () => {
    const node = (
      <div>
        <span>hi</span>there
      </div>
    );
    expect(await ssr.async(node)).toBe(ssr(node));
  });

  test("parity: ssr.async matches ssr for a signal child", async () => {
    const count = signal(5);
    const node = <p>{count}</p>;
    expect(await ssr.async(node)).toBe(ssr(node));
  });

  test("parity: ssr.async matches ssr for ForEach", async () => {
    const node = (
      <ul>
        <ForEach each={[1, 2, 3]} use={(n: number) => <li>{n}</li>}></ForEach>
      </ul>
    );
    expect(await ssr.async(node)).toBe(ssr(node));
  });

  test("parity: ssr.async matches ssr for Transition", async () => {
    const node = (
      <div>
        <Transition show={true}>{<p>on</p>}</Transition>
      </div>
    );
    expect(await ssr.async(node)).toBe(ssr(node));
  });

  test("parity: ssr.async matches ssr for Portal (empty region)", async () => {
    const node = (
      <div>
        <Portal to="#x">{<p>p</p>}</Portal>
      </div>
    );
    expect(await ssr.async(node)).toBe(ssr(node));
  });

  test("parity: ssr.async matches ssr for a component", async () => {
    const Card = (props: { title: string }) => (
      <section>
        <h1>{props.title}</h1>
      </section>
    );
    const node = (
      <div>
        <Card title="Hi"></Card>
      </div>
    );
    expect(await ssr.async(node)).toBe(ssr(node));
  });

  test("serializes static props (covers the props loop)", async () => {
    expect(await ssr.async(<div class={"card"}>x</div>)).toBe('<div class="card">x</div>');
  });

  test("skips dom-routed prefixed prop keys — handler never resolved", async () => {
    // Component-forwarded prefixed props ("on:click" via a {...props} spread) are DOM/runtime-only:
    // the async walker must skip the key before resolving, never calling the handler server-side.
    const handler = vi.fn(() => "EMITTED");
    const node = {
      tag: "button",
      props: {
        "on:click": handler,
        "e:input": handler,
        "hook:afterMount": handler,
        "error:catch": handler,
        disabled: true,
      },
      children: [],
    } as unknown as HellaNode;
    expect(await ssr.async(node)).toBe("<button disabled></button>");
    expect(handler).not.toHaveBeenCalled();
  });

  test("renders an empty marker region and warns for an unknown ssr kind", async () => {
    const sup = suppressConsole();
    try {
      expect(await ssr.async(unknownKindNode())).toBe("<div><!--[--><!--]--></div>");
      expect(sup.warns).toHaveLength(1);
      expect(sup.warns[0]).toEqual(["[ssr] unknown isDynamic kind: unknown"]);
    } finally {
      sup.restore();
    }
  });

  test("Lazy awaits the loader and renders the loaded component (plain-node form)", async () => {
    const loader = vi.fn(() => Promise.resolve(<b id="loaded">loaded</b>));
    const node = (
      <div>
        a<Lazy loader={loader} loading={<span>…</span>}></Lazy>b
      </div>
    );
    expect(await ssr.async(node)).toBe('<div>a<!--[--><b id="loaded">loaded</b><!--]-->b</div>');
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test("Lazy calls a function loader result with props and renders its return", async () => {
    let receivedSignal: AbortSignal | undefined;
    const Loaded = (p: Record<string, unknown>) => <b>{p.x as number}</b>;
    const loader = vi.fn((o?: { signal?: AbortSignal }) => {
      receivedSignal = o?.signal;
      return Promise.resolve(Loaded);
    });
    const node = (
      <div>
        <Lazy loader={loader} props={{ x: 7 }}></Lazy>
      </div>
    );
    expect(await ssr.async(node)).toBe("<div><!--[--><b>7</b><!--]--></div>");
    expect(receivedSignal).toBeInstanceOf(AbortSignal);
  });

  // Destructures its props: the default applies only when `Lazy` passes an object, so an omitted
  // `props` must arrive as `{}`, never `undefined`.
  const DestructuringLoaded = ({ title = "Default" }: { title?: string }) => <b>{title}</b>;

  test("Lazy passes an empty object to a function loader result when props is omitted", async () => {
    const node = (
      <div>
        <Lazy loader={() => Promise.resolve(DestructuringLoaded)}></Lazy>
      </div>
    );
    expect(await ssr.async(node)).toBe("<div><!--[--><b>Default</b><!--]--></div>");
  });

  test("Lazy with a fallback still renders a destructuring component when props is omitted", async () => {
    const node = (
      <div>
        <Lazy loader={() => Promise.resolve(DestructuringLoaded)} fallback={<p>err</p>}></Lazy>
      </div>
    );
    expect(await ssr.async(node)).toBe("<div><!--[--><b>Default</b><!--]--></div>");
  });

  test("Lazy renders its fallback when the loader rejects", async () => {
    const node = (
      <div>
        <Lazy loader={() => Promise.reject(new Error("chunk failed"))} fallback={<p>fb</p>}></Lazy>
      </div>
    );
    expect(await ssr.async(node)).toBe("<div><!--[--><p>fb</p><!--]--></div>");
  });

  test("Lazy rejection without a fallback rejects ssr.async", async () => {
    const node = (
      <div>
        <Lazy loader={() => Promise.reject(new Error("boom"))}></Lazy>
      </div>
    );
    await expect(ssr.async(node)).rejects.toThrow("boom");
  });

  test("rejects when node is null", async () => {
    await expect(ssr.async(null as unknown as HellaNode)).rejects.toThrow(
      "[ssr] ssr.async: node is required",
    );
  });

  test("rejects when the root is a function (uninvoked component)", async () => {
    await expect(ssr.async((() => ({ tag: "div" })) as unknown as HellaNode)).rejects.toThrow(
      /^\[ssr\] ssr\.async: node must be a HellaNode/,
    );
  });

  test.each(parityCases)("parity: ssr.async matches ssr for $name", async ({ node }) => {
    expect(await ssr.async(node)).toBe(ssr(node));
  });

  test.each(attributeCases)(
    "parity: ssr.async matches ssr for attribute serialization ($name)",
    async ({ node }) => {
      expect(await ssr.async(node)).toBe(ssr(node));
    },
  );

  test("skips dom-routed prefixed props and key on hoisted meta/link without calling handlers", async () => {
    // Same hand-built link as the sync case — the awaited hoist must skip the prefixed keys before resolving.
    const handler = vi.fn(() => "RAN");
    const link = {
      tag: "link",
      props: {
        rel: "stylesheet",
        href: "/a.css",
        "on:load": handler,
        "e:error": handler,
        key: "k1",
      },
    } as unknown as HellaNode;
    const node = (
      <div>
        {link}
        <b>keep</b>
      </div>
    );
    const asyncHead = ssr.head();
    expect(await ssr.async(node, { head: asyncHead })).toBe("<div><b>keep</b></div>");
    expect(asyncHead.links).toEqual([{ rel: "stylesheet", href: "/a.css" }]);
    const streamHead = ssr.head();
    expect(await collect(ssr.stream(node, { head: streamHead }))).toBe("<div><b>keep</b></div>");
    expect(streamHead.links).toEqual([{ rel: "stylesheet", href: "/a.css" }]);
    expect(handler).toHaveBeenCalledTimes(0);
  });

  test("hoists title when a Promise child resolves to an array of text parts", async () => {
    const head = ssr.head();
    const node = (
      <div>
        <title>{() => Promise.resolve(["Async ", () => Promise.resolve("Title")])}</title>
        <b>keep</b>
      </div>
    );
    expect(await ssr.async(node, { head })).toBe("<div><b>keep</b></div>");
    expect(head.title).toBe("Async Title");
  });
});

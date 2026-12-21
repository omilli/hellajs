import { describe, test, expect, beforeEach } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { setupContainer, resetTestState } from "@utils/test-helpers.js";
import { Suspense, hydrate } from "@hellajs/dom";
import { component } from "@hellajs/dom/runtime";
import { ssr } from "@hellajs/ssr";
import type { HellaNode, TemplateBuildFn } from "@hellajs/dom";
import { collect, drainReader, extractSwapIds, readUntil, twoTargetStreamed } from "./helpers";

beforeEach(() => {
  resetTestState();
});

/** Extracts the swap id + evaluated `$hs` bootstrap from streamed HTML (ids are global-counter — extracted, never hardcoded). */
function swapRuntime(html: string): { id: string; $hs: (id: string) => void } {
  const id = html.match(/<!--(hs\d+)-->/)![1]!;
  const boot = html.match(/<script>(function \$hs[\s\S]*?)<\/script>/)![1]!;
  const $hs = new Function(boot + "; return $hs")() as (id: string) => void;
  return { id, $hs };
}

describe("ssr <Suspense>", () => {
  test("ssr (sync) renders children directly, fallback dropped", () => {
    const node = (
      <div>
        <Suspense fallback={<span>loading</span>}>{<b>resolved</b>}</Suspense>
      </div>
    );
    expect(ssr(node)).toBe("<div><!--[--><b>resolved</b><!--]--></div>");
  });

  test("ssr.async renders children directly, fallback dropped", async () => {
    const node = (
      <div>
        <Suspense fallback={<span>loading</span>}>{<b>resolved</b>}</Suspense>
      </div>
    );
    expect(await ssr.async(node)).toBe("<div><!--[--><b>resolved</b><!--]--></div>");
  });

  test("ssr.stream emits fallback + sentinel region, then a staged template with the resolved children", async () => {
    const node = (
      <div>
        <Suspense fallback={<span>loading</span>}>{<b>resolved</b>}</Suspense>
      </div>
    );
    const out = await collect(ssr.stream(node));
    const { sentinels, templates } = extractSwapIds(out);
    expect(sentinels).toHaveLength(1);
    expect(new Set(sentinels)).toEqual(new Set(templates)); // sentinel id matches the <template> id
    expect(out.startsWith("<div><!--[--><span>loading</span><!--")).toBe(true); // shell: fallback then sentinel
    expect(out).toContain(`<template id="${sentinels[0]!}"><b>resolved</b></template>`);
    const id = sentinels[0]!;
    // the emitted `$hs` body carries no `<`, so `[^<]*` pins the bootstrap to its own closing tag (minified JS unpinned)
    const boot = out.match(/<script>(function \$hs[^<]*)<\/script>/)![1]!;
    expect(out).toBe(
      `<div><!--[--><span>loading</span><!--${id}--><!--]--></div><script>${boot}</script><template id="${id}"><b>resolved</b></template><script>$hs("${id}")</script>`,
    ); // exact streamed shape: shell, bootstrap, staged template + swap script
  });

  test("ssr.stream resolves async children into the staged template", async () => {
    const node = (
      <div>
        <Suspense fallback={<i>wait</i>}>{() => Promise.resolve(<b>data</b>)}</Suspense>
      </div>
    );
    const out = await collect(ssr.stream(node));
    const { sentinels, templates } = extractSwapIds(out);
    expect(sentinels).toHaveLength(1);
    expect(new Set(sentinels)).toEqual(new Set(templates));
    expect(out.startsWith("<div><!--[--><i>wait</i><!--")).toBe(true);
    expect(out).toContain(`<template id="${sentinels[0]!}"><!--[--><b>data</b><!--]--></template>`);
  });

  test("multiple Suspense boundaries get unique staged-template ids", async () => {
    const node = (
      <div>
        <Suspense fallback={<i>a</i>}>{<b>A</b>}</Suspense>
        <Suspense fallback={<i>b</i>}>{<b>B</b>}</Suspense>
      </div>
    );
    const out = await collect(ssr.stream(node));
    const { sentinels, templates } = extractSwapIds(out);
    expect(sentinels).toHaveLength(2);
    expect(new Set(sentinels).size).toBe(2); // sentinel ids are unique
    expect(new Set(sentinels)).toEqual(new Set(templates)); // each sentinel matches a <template>
    expect(out).toContain(`<template id="${sentinels[0]!}"><b>A</b></template>`);
    expect(out).toContain(`<template id="${sentinels[1]!}"><b>B</b></template>`);
  });

  test("ssr.stream progressive flush: fallback chunk arrives before async children resolve", async () => {
    let resolveLate!: () => void;
    const delayed = new Promise<HellaNode>((r) => {
      resolveLate = () => r(<b>late</b>);
    });
    const node = (
      <div>
        <Suspense fallback={<i>wait</i>}>{() => delayed}</Suspense>
      </div>
    );
    const reader = ssr.stream(node).getReader();
    const pre = await readUntil(reader, "<i>wait</i>");
    expect(pre).toContain("<i>wait</i>"); // fallback arrived before resolveLate() (not yet called)
    resolveLate();
    const rest = pre + (await drainReader(reader));
    const { sentinels, templates } = extractSwapIds(rest);
    expect(sentinels).toHaveLength(1);
    expect(new Set(sentinels)).toEqual(new Set(templates));
    expect(rest).toContain(`<template id="${sentinels[0]!}">`);
    expect(rest).toContain("<b>late</b>");
  });

  test("ssr (sync) renders direct-call single child directly (children: child)", () => {
    // compiled JSX wraps a component's children in an array (`children: [child]`); the unwrapped single-child
    // shape reaches the walk only through a direct call — the JSX-authored tests above cover the array shape
    const node = (
      <div>
        {component(Suspense as unknown as (props: Record<string, unknown>) => HellaNode, {
          fallback: <span>loading</span>,
          children: <b>resolved</b>,
        })}
      </div>
    );
    expect(ssr(node)).toBe("<div><!--[--><b>resolved</b><!--]--></div>");
  });

  test("ssr.async renders direct-call single child directly (children: child)", async () => {
    const node = (
      <div>
        {component(Suspense as unknown as (props: Record<string, unknown>) => HellaNode, {
          fallback: <span>loading</span>,
          children: <b>resolved</b>,
        })}
      </div>
    );
    expect(await ssr.async(node)).toBe("<div><!--[--><b>resolved</b><!--]--></div>");
  });

  test("ssr.stream stages direct-call single child (children: getter)", async () => {
    const node = (
      <div>
        {component(Suspense as unknown as (props: Record<string, unknown>) => HellaNode, {
          fallback: <i>wait</i>,
          children: () => Promise.resolve(<b>data</b>),
        })}
      </div>
    );
    const out = await collect(ssr.stream(node));
    const id = extractSwapIds(out).sentinels[0]!; // ids come from a global counter — extracted, never hardcoded
    const boot = out.match(/<script>(function \$hs[^<]*)<\/script>/)![1]!;
    expect(out).toBe(
      `<div><!--[--><i>wait</i><!--${id}--><!--]--></div><script>${boot}</script><template id="${id}"><!--[--><b>data</b><!--]--></template><script>$hs("${id}")</script>`,
    );
  });

  test("ssr (sync) emits an empty marker region when Suspense children are omitted", () => {
    // a direct call may omit `children` entirely — the sync walk renders the empty region, never the fallback
    const node = (
      <div>
        {component(Suspense as unknown as (props: Record<string, unknown>) => HellaNode, {
          fallback: <span>loading</span>,
        })}
      </div>
    );
    expect(ssr(node)).toBe("<div><!--[--><!--]--></div>");
  });

  test("$hs swaps the fallback region for the staged template content (bootstrap extracted from the emitted stream)", async () => {
    const node = (
      <div>
        <Suspense fallback={<p>loading</p>}>{() => Promise.resolve(<b>resolved</b>)}</Suspense>
      </div>
    );
    const out = await collect(ssr.stream(node));
    const { id, $hs } = swapRuntime(out);
    const container = setupContainer();
    container.innerHTML = out; // HappyDOM parses; inline scripts do NOT execute
    expect(container.querySelector("template")).not.toBeNull(); // template present before the swap
    $hs(id);
    expect(container.querySelector("template")).toBeNull(); // template consumed
    expect(container.textContent).toContain("resolved");
    expect(container.textContent).not.toContain("loading");
  });

  test("$hs balance-walks region bounds when the fallback nests a dynamic region", async () => {
    // the fallback contains a nested <!--[-->…<!--]--> region; $hs must skip it and swap the OUTER region
    const node = (
      <div>
        <Suspense fallback={<div>{() => "loading"}</div>}>
          {() => Promise.resolve(<b>resolved</b>)}
        </Suspense>
      </div>
    );
    const out = await collect(ssr.stream(node));
    const { id, $hs } = swapRuntime(out);
    const container = setupContainer();
    container.innerHTML = out;
    $hs(id);
    expect(container.querySelector("template")).toBeNull();
    expect(container.textContent).toContain("resolved");
    expect(container.textContent).not.toContain("loading");
  });

  test("$hs swap + hydrate adopts the resolved content without stringifying the getter’s Promise (no [object Promise])", async () => {
    // the regression: after $hs swaps (simulating the browser’s inline script) and hydrate runs, the
    // Suspense getter must NOT be re-evaluated into a Promise → text. $hs wraps the inserted content in an
    // extra marker pair so hydrate’s consumeRegion leaves the getter’s reactive-region markers intact.
    const { container, client } = await twoTargetStreamed(`
      import { Suspense } from "@hellajs/dom";
      const App = () => (
        <div id="root">
          <Suspense fallback={<p>loading</p>}>{() => Promise.resolve(<b>resolved</b>)}</Suspense>
        </div>
      );
      const __out = { App };
    `);
    const { id, $hs } = swapRuntime(container.innerHTML);
    $hs(id); // simulate the browser running the inline swap script on arrival
    hydrate(client.App as TemplateBuildFn, container); // then the client entry hydrates
    flush();
    expect(container.querySelector("#root b")!.textContent).toBe("resolved");
    expect(container.textContent).not.toContain("[object Promise]");
  });
});

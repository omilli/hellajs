import { signal } from "@hellajs/core";
import * as coreNs from "@hellajs/core";
import { compileJsx, runCompiledModule, setupContainer } from "@utils/test-helpers.js";
import { ForEach, Transition, raw } from "@hellajs/dom";
import * as domNs from "@hellajs/dom";
import * as domRuntimeNs from "@hellajs/dom/runtime";
import { component } from "@hellajs/dom/runtime";
import { ssr } from "@hellajs/ssr";
import type { HellaNode } from "@hellajs/dom";
import type { HeadOptions } from "@hellajs/ssr";

/** Collects all chunks from a ReadableStream<string> into a single string. */
export async function collect(stream: ReadableStream<string>): Promise<string> {
  return drainReader(stream.getReader());
}

/** Reads chunks from an open reader until accumulated text includes `marker` (or the stream closes). */
export async function readUntil(
  reader: ReadableStreamDefaultReader<string>,
  marker: string,
): Promise<string> {
  let out = "";
  let chunk = await reader.read();
  while (!chunk.done) {
    out += chunk.value;
    if (out.includes(marker)) break;
    chunk = await reader.read();
  }
  return out;
}

/** Drains all remaining chunks from an open reader into a single string. */
export async function drainReader(reader: ReadableStreamDefaultReader<string>): Promise<string> {
  let out = "";
  let chunk = await reader.read();
  while (!chunk.done) {
    out += chunk.value;
    chunk = await reader.read();
  }
  return out;
}

/** Extracts `<Suspense>` swap ids from streamed HTML: sentinel-comment ids (nodeValue) and `<template>` ids. */
export function extractSwapIds(out: string): { sentinels: string[]; templates: string[] } {
  return {
    sentinels: [...out.matchAll(/<!--(hs\d+)-->/g)].map((m) => m[1]!),
    templates: [...out.matchAll(/<template id="(hs\d+)">/g)].map((m) => m[1]!),
  };
}

/** An isDynamic function carrying no `ssr` meta — every walker must render it as an empty marker region. */
const bareDynamicFn = (() => {
  const fn = () => "";
  (fn as { isDynamic?: true }).isDynamic = true;
  return fn;
})();

/** The vendored-component codegen shape: children re-interpolated through the compiled JSX path. */
export const SlotBox = (props: { children?: unknown }) => <div>{() => props.children}</div>;

/** A head-tag component wrapper: forwards its compiled children array into a `<title>`. */
export const TitleBox = (props: { children?: unknown }) => <title>{props.children}</title>;

/** Parity node cases — inputs every walker (`ssr`/`ssr.async`/`ssr.stream`) must render byte-identically. */
export const parityCases: { name: string; node: HellaNode }[] = [
  { name: "falsy child (false)", node: (<div>{false}</div>) as HellaNode },
  { name: "number child", node: (<p>{5}</p>) as HellaNode },
  { name: "boolean true child", node: (<div>{true}</div>) as HellaNode },
  { name: "escaped text child", node: (<p>{signal('<b>&"x')}</p>) as HellaNode },
  {
    name: "fragment child among siblings",
    node: (
      <div>
        a
        {
          <>
            <b></b>
            <c></c>
          </>
        }
        d
      </div>
    ),
  },
  {
    name: "reactive child resolving to an element",
    node: <div>{signal(<b></b>)}</div>,
  },
  {
    name: "reactive child resolving to raw HTML",
    node: <div>{signal(raw("<b>r</b>"))}</div>,
  },
  {
    name: "reactive getter returning an array of nodes",
    node: <ul>{() => [1, 2, 3].map((n) => <li>{n}</li>)}</ul>,
  },
  {
    name: "reactive getter through a component child slot",
    node: (
      <ul>
        <SlotBox>{() => [1, 2].map((n) => <li>{n}</li>)}</SlotBox>
      </ul>
    ),
  },
  {
    name: "reactive child resolving to a non-HellaNode object",
    node: <div>{signal({ notag: true } as unknown as HellaNode)}</div>,
  },
  {
    name: "reactive getter returning an isDynamic component",
    node: <div>{() => ForEach({ each: signal([1, 2, 3]), use: (n: number) => <li>{n}</li> })}</div>,
  },
  {
    name: "isDynamic function without ssr meta (empty region)",
    node: <div>{bareDynamicFn}</div>,
  },
  {
    name: "Transition with direct-call single child (children: child)",
    node: (
      <div>
        {component(Transition as unknown as (props: Record<string, unknown>) => HellaNode, {
          show: true,
          children: <p>on</p>,
        })}
      </div>
    ),
  },
  {
    // Hand-built: JSX element position routes the four prefixes into dom's event buckets — a
    // component-position spread carries them verbatim onto element props, where they must be skipped.
    name: "prefixed props keys skipped (handlers never resolved)",
    node: {
      tag: "button",
      props: {
        "on:click": () => {},
        "e:input": () => {},
        "hook:afterMount": () => {},
        "error:catch": () => {},
        disabled: true,
      },
      children: [],
    } as unknown as HellaNode,
  },
  { name: "direct raw HTML child", node: <div>{raw('<b>&"r</b>')}</div> },
  { name: "reactive child resolving to null", node: <div>{signal(null)}</div> },
  { name: "reactive child resolving to false", node: <div>{signal(false)}</div> },
  { name: "reactive child resolving to undefined", node: <div>{signal(undefined)}</div> },
  {
    name: "reactive getter returning bare isDynamic without ssr meta",
    node: <div>{() => bareDynamicFn}</div>,
  },
  {
    name: "ForEach with nullish each",
    node: (
      <ul>
        <ForEach
          each={() => null as unknown as number[]}
          use={(n: number) => <li>{n}</li>}
        ></ForEach>
      </ul>
    ),
  },
];

/** Attribute-serialization parity cases — exercise the `serializeProp` branches (void / boolean / array / falsy). */
export const attributeCases: { name: string; node: HellaNode }[] = [
  { name: "void element", node: (<img src={"a.jpg"} />) as HellaNode },
  { name: "boolean attribute", node: (<input disabled={true} />) as HellaNode },
  { name: "array attribute", node: (<div class={["a", "b"]}></div>) as HellaNode },
  { name: "falsy attributes", node: (<div class={false} id={undefined}></div>) as HellaNode },
  {
    name: "style object with kebab-case and falsy declaration skipped",
    node: (<div style={{ color: "red", fontSize: "12px", display: undefined }}></div>) as HellaNode,
  },
  {
    name: "all-falsy style object omitted",
    node: (<div style={{ color: "", display: undefined }}></div>) as HellaNode,
  },
  { name: "plain string style attribute", node: (<div style="color:red"></div>) as HellaNode },
  {
    name: "all-falsy array attribute omitted",
    node: (<div class={[false, null, ""]}></div>) as HellaNode,
  },
];

/**
 * Head-collection parity cases — trees every walker must hoist identically into an `ssr.head()` collection.
 * `body`/`collection` pin the sync walk's exact output (the baseline the async and stream members are compared
 * against live): getter attrs resolve, reactive title text resolves, marker wrapping of the reactive
 * sibling is unchanged, array children flatten to text, and non-text children leave a
 * `<title>`/`<style>` rendered in place.
 */
export const headParityCases: {
  name: string;
  node: HellaNode;
  body: string;
  collection: HeadOptions;
}[] = [
  {
    name: "head tags among body content",
    node: (
      <div>
        <title>Page - {signal("Home")}</title>
        <meta charset="utf-8" />
        <meta name={() => "viewport"} content={() => "width=device-width"} />
        <link rel="icon" href="/f.ico" />
        <style>{"a > b { color: red }"}</style>
        <p>count: {signal(5)}</p>
      </div>
    ),
    body: "<div><p>count: <!--[-->5<!--]--></p></div>",
    collection: {
      title: "Page - Home",
      meta: [{ charset: "utf-8" }, { name: "viewport", content: "width=device-width" }],
      links: [{ rel: "icon", href: "/f.ico" }],
      styles: ["a > b { color: red }"],
    },
  },
  {
    name: "non-text head children stay in place",
    node: (
      <div>
        <title>{<b>T</b>}</title>
        <style>{<i>s</i>}</style>keep
      </div>
    ),
    body: "<div><title><b>T</b></title><style><i>s</i></style>keep</div>",
    collection: { title: undefined, meta: [], links: [], styles: [] },
  },
  {
    // Array children: the wrapper forwards its compiled children array into the `<title>` and the
    // `<style>` child is a literal array — both flatten to text and hoist like flat text children.
    name: "array children flatten to text through a component wrapper",
    node: (
      <div>
        <TitleBox>Page - {signal("Ada")}</TitleBox>
        <style>{["a { ", () => "color: red", " }"]}</style>
        <p>body</p>
      </div>
    ),
    body: "<div><p>body</p></div>",
    collection: { title: "Page - Ada", meta: [], links: [], styles: ["a { color: red }"] },
  },
  {
    name: "array child holding an element stays in place",
    node: (
      <div>
        <title>{["prefix ", <b>no</b>]}</title>
      </div>
    ),
    body: "<div><title>prefix <b>no</b></title></div>",
    collection: { title: undefined, meta: [], links: [], styles: [] },
  },
  {
    // A static empty head tag compiles with no `children` key — it hoists as empty text.
    name: "children-less head tag hoists as empty text",
    node: (
      <div>
        <title />
      </div>
    ),
    body: "<div></div>",
    collection: { title: "", meta: [], links: [], styles: [] },
  },
];

/** Builds a HellaNode wrapping an isDynamic function with an unknown ssr kind (renders an empty region; the walk warns). */
export function unknownKindNode(): HellaNode {
  const fn = (() => {
    throw new Error("fn should not be called");
  }) as unknown as { isDynamic?: true; ssr?: { kind: "unknown"; props: object } };
  fn.isDynamic = true;
  fn.ssr = { kind: "unknown", props: {} };
  return <div>{fn}</div>;
}

/** Module bindings for the in-test compiler: the real core/dom namespaces, so stripped bare imports bind. */
const TWO_TARGET_MODULES = {
  "@hellajs/core": coreNs,
  "@hellajs/dom": domNs,
  "@hellajs/dom/runtime": domRuntimeNs,
};

/** Compiles one app source at both plugin targets and returns both arms' exports (see twoTarget). */
const compileArms = async (
  source: string,
): Promise<[Record<string, unknown>, Record<string, unknown>]> => {
  const serverOut = runCompiledModule(
    await compileJsx(source),
    { ...TWO_TARGET_MODULES, __HELLA_ARM: "server" },
    "__out",
  ) as Record<string, unknown>;
  const client = runCompiledModule(
    await compileJsx(source, { target: "dom" }),
    { ...TWO_TARGET_MODULES, __HELLA_ARM: "client" },
    "__out",
  ) as Record<string, unknown>;
  return [serverOut, client];
};

/**
 * Compiles one app source at both plugin targets — the wrapper's per-environment split,
 * in-test: the server arm (default ast) feeds `ssr()`; the client arm (target "dom") yields
 * the flagged build `hydrate` consumes. The source's last statement binds the exports
 * object (`const __out = { App, ... }`); the CLIENT arm's entries are the live ones.
 * @param source The app module source (plain JS; imports from `@hellajs/core` / `@hellajs/dom`)
 * @returns The ssr-filled container + the client module's exports
 */
export const twoTarget = async (
  source: string,
): Promise<{ container: Element; client: Record<string, unknown> }> => {
  const [serverOut, client] = await compileArms(source);
  const container = setupContainer();
  container.innerHTML = ssr((serverOut.App as () => unknown)() as never);
  return { container, client };
};

/** {@link twoTarget} with the `ssr.stream()` fill — streamed HTML (fallbacks, sentinels, staged templates). */
export const twoTargetStreamed = async (
  source: string,
): Promise<{ container: Element; client: Record<string, unknown> }> => {
  const [serverOut, client] = await compileArms(source);
  const container = setupContainer();
  container.innerHTML = await collect(ssr.stream((serverOut.App as () => unknown)() as never));
  return { container, client };
};

/** {@link twoTarget} with the `ssr.async()` fill — awaited regions (Lazy loaders, Promise getters) resolved in the server HTML. */
export const twoTargetAsync = async (
  source: string,
): Promise<{ container: Element; client: Record<string, unknown> }> => {
  const [serverOut, client] = await compileArms(source);
  const container = setupContainer();
  container.innerHTML = await ssr.async((serverOut.App as () => unknown)() as never);
  return { container, client };
};

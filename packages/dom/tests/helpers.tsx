import { vi, expect } from "vite-plus/test";
import { signal } from "@hellajs/core";
import * as coreNs from "@hellajs/core";
import { setupContainer, compileJsx, runCompiledModule, delay } from "@utils/test-helpers.js";
import { ForEach, onError, peekState } from "@hellajs/dom";
import * as domNs from "@hellajs/dom";
import { ssr } from "@hellajs/ssr";
import * as domRuntimeNs from "@hellajs/dom/runtime";
import * as domFeatureErrorsNs from "@hellajs/dom/features/errors";
import * as domFeatureHooksNs from "@hellajs/dom/features/hooks";
import * as domFeatureDirectNs from "@hellajs/dom/features/direct-events";
import * as domFeatureRawNs from "@hellajs/dom/features/raw";
import * as domFeatureNamespacesNs from "@hellajs/dom/features/namespaces";
import * as domFeatureCustomElementsNs from "@hellajs/dom/features/custom-elements";
import type { HellaChild, HellaNode } from "@hellajs/dom";

/** ForEach fixture row: `id` keys the row, `name`/`label` render as text. */
export interface TestItem {
  id: number;
  name?: string;
  label?: string;
}

/**
 * Renders `items` through ForEach inside a `<ul>` — the default renderer wraps each item in a keyed
 * `<li>`; pass `itemRenderer` to control the per-item markup. Shared by the ForEach test files.
 */
export const createList = <T,>(
  items: T[] | (() => T[]),
  itemRenderer?: (item: T) => HellaChild,
): JSX.Element => (
  <ul>
    <ForEach
      each={items}
      use={itemRenderer || ((item: T) => <li key={item}>Item {item}</li>)}
    ></ForEach>
  </ul>
);

/**
 * Renders `items` through ForEach with a `key` extractor inside a `<ul>` — the default renderer
 * wraps each item in a keyless `<li>` (the extractor supersedes the vnode `key` prop); pass
 * `itemRenderer` to control the per-item markup. Shared by the ForEach test files.
 */
export const createKeyedList = <T,>(
  items: T[] | (() => T[]),
  getKey: (item: T, index: number) => unknown,
  itemRenderer?: (item: T) => HellaChild,
): JSX.Element => (
  <ul>
    <ForEach
      each={items}
      key={getKey}
      use={itemRenderer || ((item: T) => <li>Item {item}</li>)}
    ></ForEach>
  </ul>
);

/** Text content of every `<li>` currently in the document, in DOM order. */
export const getListTexts = () =>
  Array.from(document.querySelectorAll("li")).map((li) => li.textContent);

export const fallbackHandler = (def: JSX.Element | (() => JSX.Element) | null = null) =>
  onError(
    (error: Error, context) => context.config?.fallback?.(error) ?? (def as JSX.Element | null),
  );

/**
 * A signal-reading effect body with its call tracker — the component-scope disposal fixture.
 * `initial` seeds the signal (`0` by default); write `count`, drain, then assert `runs`.
 */
export const trackedEffect = <T = number,>(initial: T = 0 as T) => {
  const count = signal(initial);
  const runs = vi.fn(() => {});
  return {
    count,
    runs,
    body: () => {
      runs();
      count();
    },
  };
};

/** Microtask-hop poll until the node's ElementState is gone, then the mirror assert
 * (guides/tests.md §Async Tests — never a macrotask wait between staged removals). */
export const awaitCleaned = async (node: Node): Promise<void> => {
  for (let __i = 0; __i < 50; __i++) {
    if (peekState(node) === undefined) break;
    await delay();
  }
  expect(peekState(node)).toBeUndefined();
};
/** The positive twin — polls until the node carries state, then asserts it does. */
export const untilState = async (node: Node): Promise<void> => {
  for (let __i = 0; __i < 50; __i++) {
    if (peekState(node) !== undefined) break;
    await delay();
  }
  expect(peekState(node)).toBeDefined();
};

/**
 * Runs fn with console.error/console.warn captured, restoring both even on throw. The async
 * twin keeps the capture alive across the body's awaits (a sync finally would restore early).
 */
export const withCapturedConsole = <T,>(
  fn: () => T,
): { result: T; errors: unknown[][]; warns: unknown[][] } => {
  const origError = console.error;
  const origWarn = console.warn;
  const errors: unknown[][] = [];
  const warns: unknown[][] = [];
  console.error = (...args: unknown[]) => {
    errors.push(args);
  };
  console.warn = (...args: unknown[]) => {
    warns.push(args);
  };
  try {
    return { result: fn(), errors, warns };
  } finally {
    console.error = origError;
    console.warn = origWarn;
  }
};
/** The async twin of {@link withCapturedConsole}. */
export const withCapturedConsoleAsync = async <T,>(
  fn: () => Promise<T>,
): Promise<{ result: T; errors: unknown[][]; warns: unknown[][] }> => {
  const origError = console.error;
  const origWarn = console.warn;
  const errors: unknown[][] = [];
  const warns: unknown[][] = [];
  console.error = (...args: unknown[]) => {
    errors.push(args);
  };
  console.warn = (...args: unknown[]) => {
    warns.push(args);
  };
  try {
    return { result: await fn(), errors, warns };
  } finally {
    console.error = origError;
    console.warn = origWarn;
  }
};
/** {@link withCapturedConsole} returning only the warnings — the mismatch-degrade assertions' shape. */
export const suppressWarn = <T,>(fn: () => T): { result: T; warnings: unknown[][] } => {
  const { result, warns } = withCapturedConsole(fn);
  return { result, warnings: warns };
};

/**
 * Produces a fresh container whose innerHTML is the REAL `ssr()` output for `node` — marker-bearing
 * (`<!--[->…<!--]-->`) server HTML that `hydrate(node, container)` consumes. Use this whenever the
 * tree has dynamic children: it reproduces the exact contract `ssr` ships, including region markers.
 */
export const ssrContainer = (node: HellaNode | (() => HellaNode)): Element => {
  const resolved = typeof node === "function" ? (node as () => HellaNode)() : node;
  const container = setupContainer();
  container.innerHTML = ssr(resolved);
  return container;
};

/**
 * Produces a fresh container whose innerHTML is the REAL `ssr.async()` output for `node` — server HTML
 * with awaited regions resolved (Lazy loaders, Promise-returning getters). Use this for hydrate tests of
 * async-rendered content (e.g. the Lazy no-flash contract).
 */
export const ssrAsyncContainer = async (node: HellaNode | (() => HellaNode)): Promise<Element> => {
  const resolved = typeof node === "function" ? (node as () => HellaNode)() : node;
  const container = setupContainer();
  container.innerHTML = await ssr.async(resolved);
  return container;
};

/**
 * Produces a fresh container whose innerHTML is the REAL `ssr.stream()` output for `node` — the streamed
 * HTML including `<Suspense>` fallbacks, sentinel comments, and staged `<template>`s that `hydrate`
 * swaps in. Use this for streaming/hydrate-swap tests (β).
 */
export const streamContainer = async (node: HellaNode | (() => HellaNode)): Promise<Element> => {
  const resolved = typeof node === "function" ? (node as () => HellaNode)() : node;
  const container = setupContainer();
  const reader = ssr.stream(resolved).getReader();
  let html = "";
  let chunk = await reader.read();
  while (!chunk.done) {
    html += chunk.value;
    chunk = await reader.read();
  }
  container.innerHTML = html;
  return container;
};

/** Module bindings for `runCompiledModule` over two-target sources: the runtime namespaces plus the REAL feature modules (importing them loads the registrations the stripped bare imports would have). */
export const TWO_TARGET_MODULES: Record<string, unknown> = {
  "@hellajs/dom/runtime": domRuntimeNs,
  "@hellajs/dom": domNs,
  "@hellajs/core": coreNs,
  "@hellajs/dom/features/errors": domFeatureErrorsNs,
  "@hellajs/dom/features/hooks": domFeatureHooksNs,
  "@hellajs/dom/features/direct-events": domFeatureDirectNs,
  "@hellajs/dom/features/raw": domFeatureRawNs,
  "@hellajs/dom/features/namespaces": domFeatureNamespacesNs,
  "@hellajs/dom/features/custom-elements": domFeatureCustomElementsNs,
};

/**
 * Compiles `source` at both targets and runs each arm through `runCompiledModule` with the given
 * binding table (plus `__HELLA_ARM`). Server-first so the client arm is always the live module.
 */
export const compileTwoTarget = async (
  source: string,
  modules: Record<string, unknown> = TWO_TARGET_MODULES,
  outName = "__out",
): Promise<{ server: Record<string, unknown>; client: Record<string, unknown> }> => {
  const server = runCompiledModule(
    await compileJsx(source),
    { ...modules, __HELLA_ARM: "server" },
    outName,
  ) as Record<string, unknown>;
  const client = runCompiledModule(
    await compileJsx(source, { target: "dom" }),
    { ...modules, __HELLA_ARM: "client" },
    outName,
  ) as Record<string, unknown>;
  return { server, client };
};

/**
 * Compiles one app source at both plugin targets — the wrapper's per-environment split, in-test:
 * the server arm (default ast) feeds `ssrContainer` (marker-bearing server HTML); the client arm
 * (target "dom") yields the flagged build `hydrate` consumes. The source's last statement binds
 * an exports object (`const __out = { App, count }` — name overridable); the CLIENT arm's entries
 * are the live ones the test drives. Signals live at module scope so both arms initialize to the
 * same values the server rendered.
 * @param source The app module source (imports from `@hellajs/core` / `@hellajs/dom` only)
 * @param outName The exports-object binding name (default `__out`)
 * @returns The ssr-filled container + the client module's exports
 */
export const twoTargetContainer = async (
  source: string,
  outName = "__out",
): Promise<{
  container: Element;
  client: Record<string, unknown>;
  server: Record<string, unknown>;
}> => {
  const { server, client } = await compileTwoTarget(source, TWO_TARGET_MODULES, outName);
  const serverApp = server.App;
  // An async component arm resolves to its AST only after awaiting — ssr needs the node.
  const serverNode =
    typeof serverApp === "function" ? await (serverApp as () => unknown)() : serverApp;
  return { container: ssrContainer(serverNode as HellaNode), client, server };
};

/** {@link twoTargetContainer} with the `ssr.async()` fill — awaited regions (Lazy loaders, Promise getters) resolved in the server HTML. */
export const twoTargetAsyncContainer = async (
  source: string,
  outName = "__out",
): Promise<{
  container: Element;
  client: Record<string, unknown>;
  server: Record<string, unknown>;
}> => {
  const { server, client } = await compileTwoTarget(source, TWO_TARGET_MODULES, outName);
  const serverApp = server.App;
  const serverNode =
    typeof serverApp === "function" ? await (serverApp as () => unknown)() : serverApp;
  const container = setupContainer();
  container.innerHTML = await ssr.async(serverNode as HellaNode);
  return { container, client, server };
};

/** {@link twoTargetContainer} with the `ssr.stream()` fill — streaming HTML (Suspense fallbacks, sentinels, staged templates). */
export const twoTargetStreamed = async (
  source: string,
  outName = "__out",
): Promise<{
  container: Element;
  client: Record<string, unknown>;
  server: Record<string, unknown>;
}> => {
  const { server, client } = await compileTwoTarget(source, TWO_TARGET_MODULES, outName);
  return { container: await streamContainer(server.App as HellaNode), client, server };
};

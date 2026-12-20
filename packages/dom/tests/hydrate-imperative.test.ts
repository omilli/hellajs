import { describe, test, expect, beforeEach } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { delay, resetTestState, setupContainer } from "@utils/test-helpers.js";
import { hydrate } from "@hellajs/dom";
import { ssr } from "@hellajs/ssr";
import { component } from "@hellajs/dom/runtime";
import * as runtimeNs from "@hellajs/dom/runtime";
import * as domNs from "@hellajs/dom";
import * as coreNs from "@hellajs/core";
import type { HellaNode, ComponentFn, TemplateBuildFn } from "@hellajs/dom";
import { compileTwoTarget, suppressWarn } from "./helpers";

/** Fixture sources publish their internal signals here so tests can flip them post-hydrate. */
const controls: Record<string, (v: unknown) => void> = {};

type Fixture = { source: string; host: string; props?: Record<string, unknown> };

const MODULES = {
  "@hellajs/dom/runtime": runtimeNs,
  "@hellajs/dom": domNs,
  "@hellajs/core": coreNs,
  "@hellajs/test-controls": { controls },
};

const fixtureByName = (name: string): Fixture => FIXTURES[name]!;

/**
 * Representative compiled shapes (the unit-02 golden emissions): the same fixture source runs in
 * both arms — the ast arm through `ssr()`'s serializer, the dom arm through `hydrate`'s adoption
 * context claiming the serialized output.
 */
const FIXTURES: Record<string, Fixture> = {
  "bench row": {
    host: "tbody",
    props: { row: { id: 1, label: "Alpha" } },
    source: `import { signal } from "@hellajs/core";
      import { controls } from "@hellajs/test-controls";
      const App = (props) => {
        const selected = signal(0);
        controls.selected = selected;
        return (
          <tr class={selected() === props.row.id ? "danger" : "dim"}>
            <td>{props.row.id}</td>
            <td><a class="lbl" on:click={() => selected(props.row.id)}>{props.row.label}</a></td>
          </tr>
        );
      };`,
  },
  "static subtree": {
    host: "div",
    source: `const App = () => (
        <div id="static-box" class="box"><span>hi</span><p>deep <b>static</b></p></div>
      );`,
  },
  "fragment root": {
    host: "div",
    source: `import { signal } from "@hellajs/core";
      import { controls } from "@hellajs/test-controls";
      const App = () => {
        const label = signal("x");
        controls.label = label;
        return (<>count {label}</>);
      };`,
  },
  "reactive text and prop regions": {
    host: "div",
    source: `import { signal } from "@hellajs/core";
      import { controls } from "@hellajs/test-controls";
      const App = () => {
        const cls = signal("a");
        const label = signal("on");
        controls.cls = cls;
        controls.label = label;
        return (<div id="wired" class={cls}>{label}</div>);
      };`,
  },
  "nested component": {
    host: "div",
    source: `import { signal } from "@hellajs/core";
      const Badge = (props) => <b class={props.kind}>tag</b>;
      const App = () => {
        const kind = signal("hot");
        return (<div><Badge kind={kind} /><span>tail</span></div>);
      };`,
  },
  "region swap": {
    host: "div",
    source: `import { signal } from "@hellajs/core";
      import { controls } from "@hellajs/test-controls";
      const App = () => {
        const cond = signal(true);
        controls.cond = cond;
        return (<div id="swap">{cond() ? <a id="ta" /> : <b id="tb" />}<span>tail</span></div>);
      };`,
  },
  "raw child": {
    host: "div",
    source: `import { raw } from "@hellajs/dom";
      const App = () => <div id="raw-box">{raw('<u id="ru">raw</u>')}</div>;
    `,
  },
};

const parityHost = (tag: string): HTMLElement => {
  if (tag === "tbody") {
    const table = document.createElement("table");
    const body = document.createElement("tbody");
    table.appendChild(body);
    document.body.appendChild(table);
    return body;
  }
  const container = setupContainer();
  return container;
};

/** Fills a fresh `fixture.host` container with the server arm's `ssr()` output for `App`. */
const renderServer = (fixture: Fixture, App: unknown): HTMLElement => {
  const container = parityHost(fixture.host);
  container.innerHTML = ssr((App as ComponentFn)(fixture.props ?? {}) as HellaNode);
  return container;
};

/** The call under test: `hydrate(() => component(App, props), container)` over the client arm's `App`. */
const hydrateImperative = (container: HTMLElement, fixture: Fixture, App: unknown) =>
  hydrate(() => component(App as ComponentFn, fixture.props ?? {}) as TemplateBuildFn, container);

/** Server HTML minus ssr's region markers. */
const stripMarkers = (html: string) => html.replaceAll("<!--[-->", "").replaceAll("<!--]-->", "");

describe("hydrate", () => {
  beforeEach(() => {
    resetTestState();
  });

  test.each(Object.entries(FIXTURES))(
    "adopts %s identically to the ast output",
    async (_name, fixture) => {
      const { server, client } = await compileTwoTarget(fixture.source, MODULES, "App");
      const container = renderServer(fixture, server);
      const serverHtml = stripMarkers(container.innerHTML);
      hydrateImperative(container, fixture, client);
      await delay();
      expect(container.innerHTML).toBe(serverHtml);
    },
  );

  test("claims the existing server nodes with no clone churn", async () => {
    const fixture = fixtureByName("bench row");
    const { server, client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const tbody = renderServer(fixture, server);
    const root = tbody.querySelector("tr");
    const link = tbody.querySelector("a");
    hydrateImperative(tbody, fixture, client);
    await delay();
    expect(tbody.querySelector("tr")).toBe(root);
    expect(tbody.querySelector("a")).toBe(link);
  });

  test("dispatches on: handlers on the claimed node and flips its prop in place", async () => {
    const fixture = fixtureByName("bench row");
    const { server, client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const tbody = renderServer(fixture, server);
    hydrateImperative(tbody, fixture, client);
    await delay();
    const root = tbody.querySelector("tr")!;
    const link = tbody.querySelector("a")!;
    expect(root.className).toBe("dim");
    link.click();
    flush();
    expect(root.className).toBe("danger");
  });

  test("updates claimed text and prop regions on signal changes", async () => {
    const fixture = fixtureByName("reactive text and prop regions");
    const { server, client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const container = renderServer(fixture, server);
    hydrateImperative(container, fixture, client);
    await delay();
    const el = document.getElementById("wired")!;
    expect(el.className).toBe("a");
    expect(el.textContent).toBe("on");
    controls.cls!("b");
    flush();
    expect(el.className).toBe("b");
    controls.label!("off");
    flush();
    expect(el.textContent).toBe("off");
  });

  test("swaps a region ternary ahead of its anchor without disturbing siblings", async () => {
    const fixture = fixtureByName("region swap");
    const { server, client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const container = renderServer(fixture, server);
    hydrateImperative(container, fixture, client);
    await delay();
    expect(document.getElementById("ta")).not.toBeNull();
    expect(document.getElementById("tb")).toBeNull();
    controls.cond!(false);
    flush();
    expect(document.getElementById("ta")).toBeNull();
    expect(document.getElementById("tb")).not.toBeNull();
    const swap = document.getElementById("swap")!;
    expect(swap.lastElementChild!.textContent).toBe("tail");
  });

  test("throws the documented mismatch when a claim has no matching server node", async () => {
    const fixture = fixtureByName("static subtree");
    const { client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const container = setupContainer();
    container.innerHTML = "<section></section>";
    expect(() => hydrateImperative(container, fixture, client)).toThrow(
      "[dom] hydrate: unmatched server DOM for imperative root",
    );
  });

  test("drains claimed-node effects when the hydrated root unmounts", async () => {
    const fixture = fixtureByName("reactive text and prop regions");
    const { server, client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const container = renderServer(fixture, server);
    const handle = hydrateImperative(container, fixture, client);
    await delay();
    const el = document.getElementById("wired")!;
    expect(el.className).toBe("a");
    handle.unmount();
    controls.cls!("b");
    controls.label!("off");
    flush();
    expect(el.className).toBe("a");
    expect(el.textContent).toBe("on");
    expect(el.isConnected).toBe(false);
  });

  test("adopts a raw child opaquely, leaving its nodes unwired in place", async () => {
    const fixture = fixtureByName("raw child");
    const { server, client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const container = renderServer(fixture, server);
    const serverHtml = stripMarkers(container.innerHTML);
    hydrateImperative(container, fixture, client);
    await delay();
    const rawEl = document.getElementById("ru");
    expect(container.innerHTML).toBe(serverHtml);
    expect(rawEl?.isConnected).toBe(true);
  });

  test("throws the documented mismatch when a raw child has no marker", async () => {
    const fixture = fixtureByName("raw child");
    const { server, client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const container = parityHost(fixture.host);
    container.innerHTML = stripMarkers(renderServer(fixture, server).innerHTML);
    expect(() => hydrateImperative(container, fixture, client)).toThrow(
      "[dom] hydrate: unmatched server DOM for imperative root",
    );
  });

  test("warns and remounts a reactive region whose marker is missing", async () => {
    const fixture = fixtureByName("reactive text and prop regions");
    const { server, client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const container = parityHost(fixture.host);
    container.innerHTML = stripMarkers(renderServer(fixture, server).innerHTML);
    const { warnings } = suppressWarn(() => hydrateImperative(container, fixture, client));
    expect(warnings.length).toBeGreaterThan(0);
    const el = container.querySelector("#wired")!;
    expect(el.textContent).toContain("on");
    controls.cls!("b");
    flush();
    expect(el.className).toBe("b");
  });

  test("mounts a flagged root fresh when the container is empty", async () => {
    const fixture = fixtureByName("static subtree");
    const { client } = await compileTwoTarget(fixture.source, MODULES, "App");
    const container = setupContainer();
    hydrateImperative(container, fixture, client);
    const box = document.getElementById("static-box");
    expect(box).not.toBeNull();
    expect(box!.className).toBe("box");
  });
});

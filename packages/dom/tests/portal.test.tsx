import { describe, test, expect, beforeEach } from "vite-plus/test";
import { flush, signal } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { mount, hydrate, Portal } from "@hellajs/dom";
import { component } from "@hellajs/dom/runtime";
import type { TemplateBuildFn } from "@hellajs/dom";
import { twoTargetContainer } from "./helpers";

beforeEach(() => {
  resetTestState('<div id="app"></div><div id="modal-root"></div>');
});

describe("dom", () => {
  describe("Portal", () => {
    type InsertType = "append" | "prepend" | "replace" | "before" | "after";
    const getResult: Record<InsertType, (target: string) => string | null | undefined> = {
      append: (target) => document.querySelector(target)?.lastElementChild?.textContent,
      prepend: (target) => document.querySelector(target)?.firstElementChild?.textContent,
      replace: (target) => document.querySelector(target)?.textContent,
      before: (target) => document.querySelector(target)?.previousElementSibling?.textContent,
      after: (target) => document.querySelector(target)?.nextElementSibling?.textContent,
    };

    test.each([
      {
        name: "append",
        initial: '<div id="app"></div><div id="modal-root"><span>Existing</span></div>',
        target: "#modal-root",
        type: "append" as const,
        expected: "Last",
      },
      {
        name: "prepend",
        initial: '<div id="app"></div><div id="modal-root"><span>Existing</span></div>',
        target: "#modal-root",
        type: "prepend",
        expected: "First",
      },
      {
        name: "replace",
        initial: '<div id="app"></div><div id="modal-root"><span>Old</span></div>',
        target: "#modal-root",
        type: "replace",
        expected: "New",
      },
      {
        name: "before",
        initial: '<div id="app"></div><div id="target"></div>',
        target: "#target",
        type: "before",
        expected: "Before",
      },
      {
        name: "after",
        initial: '<div id="app"></div><div id="target"></div>',
        target: "#target",
        type: "after",
        expected: "After",
      },
    ] as const)("renders target with $name insert type", ({ initial, target, type, expected }) => {
      resetTestState(initial);
      const portal =
        type === "append" ? (
          <div>
            <Portal to={target}>
              <b>{expected}</b>
            </Portal>
          </div>
        ) : (
          <div>
            <Portal to={target} type={type}>
              <b>{expected}</b>
            </Portal>
          </div>
        );
      mount(portal);
      expect(getResult[type](target)).toBe(expected);
    });

    test("reactive content updates", () => {
      const text = signal("initial");

      mount(
        <div>
          <Portal to="#modal-root">{text}</Portal>
        </div>,
      );
      expect(document.querySelector("#modal-root")?.textContent).toBe("initial");

      text("updated");
      flush();
      expect(document.querySelector("#modal-root")?.textContent).toBe("updated");
    });

    test("preserves DOM nodes across signal updates", () => {
      const text = signal("initial");

      mount(
        <div>
          <Portal to="#modal-root">{text}</Portal>
        </div>,
      );

      const nodeBefore = document.querySelector("#modal-root")!.firstChild!;
      expect(nodeBefore.textContent).toBe("initial");

      text("updated");
      flush();

      const nodeAfter = document.querySelector("#modal-root")!.firstChild!;
      expect(nodeAfter.textContent).toBe("updated");
      expect(nodeAfter).toBe(nodeBefore);
    });

    test("cleans up portaled content when the anchor unmounts", () => {
      const app = mount(
        <div id="wrapper">
          <Portal to="#modal-root">
            <span id="portal-span">Content</span>
          </Portal>
        </div>,
      );

      expect(document.querySelector("#modal-root #portal-span")).not.toBeNull();

      app.unmount();

      expect(document.querySelector("#modal-root #portal-span")).toBeNull();
    });

    test("works with JSX markup", () => {
      const content = signal("initial");

      mount(
        <div>
          <Portal to="#modal-root" type="prepend">
            <span>{content}</span>
          </Portal>
        </div>,
      );

      expect(document.querySelector("#modal-root span")?.textContent).toBe("initial");
      content("updated");
      flush();
      expect(document.querySelector("#modal-root span")?.textContent).toBe("updated");
    });

    test("two portals into one target update independently", () => {
      resetTestState('<div id="app"></div><div id="target"></div>');
      const a = signal("A");
      const b = signal("B");

      mount(
        <div>
          <Portal to="#target">
            <span id="pa">{a}</span>
          </Portal>
          <Portal to="#target">
            <span id="pb">{b}</span>
          </Portal>
        </div>,
      );

      const target = document.querySelector("#target")!;
      expect(target.querySelector("#pa")?.textContent).toBe("A");
      expect(target.querySelector("#pb")?.textContent).toBe("B");

      a("X");
      flush();
      expect(target.querySelector("#pa")?.textContent).toBe("X");
      expect(target.querySelector("#pb")?.textContent).toBe("B");
    });

    test("replace type with multiple children", () => {
      resetTestState('<div id="app"></div><div id="target"><p>Old 1</p><p>Old 2</p></div>');

      mount(
        <div>
          <Portal to="#target" type="replace">
            <span>New A</span>
            <span>New B</span>
            <span>New C</span>
          </Portal>
        </div>,
      );

      const target = document.querySelector("#target")!;
      expect(target.querySelectorAll("p").length).toBe(0);
      expect(target.querySelectorAll("span").length).toBe(3);
      expect(target.textContent).toBe("New ANew BNew C");
    });

    // JSX compiles <Portal><b/></Portal> to component(Portal, { children: [<b/>] }) — an array.
    test("renders a single JSX array child into the portal target", () => {
      mount(<div>{component(Portal, { to: "#modal-root", children: [<b id="pjsx">x</b>] })}</div>);

      expect(document.querySelector("#modal-root #pjsx")?.textContent).toBe("x");
    });

    // component(Portal, { children: <b/> }) is the non-array arm — every JSX child path compiles to an array.
    test("renders a bare direct-call child into the portal target", () => {
      mount(<div>{component(Portal, { to: "#modal-root", children: <b id="p-bare">x</b> })}</div>);

      expect(document.querySelector("#modal-root #p-bare")?.textContent).toBe("x");
    });

    test("renders inside reactive conditional", () => {
      const show = signal(true);

      mount(
        <div>
          {() =>
            show() && (
              <Portal to="#modal-root">
                <span id="cond-portal">Conditional</span>
              </Portal>
            )
          }
        </div>,
      );

      expect(document.querySelector("#modal-root #cond-portal")).not.toBeNull();

      // Toggle off - portal marker is removed synchronously, doesn't crash
      show(false);
      flush();
      expect(document.querySelector("#modal-root #cond-portal")).toBeNull();
    });

    test("throws on an invalid insert type", () => {
      expect(() => Portal({ to: "#app", type: "apend" as never, children: [] })).toThrow(
        "[dom] Portal: type must be one of",
      );
    });

    test("cleans nested portal content when the ancestor unmounts", async () => {
      const inner = (
        <div id="outer-panel">
          <Portal to="#modal-root">
            <p id="nested-panel">nested</p>
          </Portal>
        </div>
      );
      const handle = mount(
        <div>{component(Portal, { to: "#modal-root", children: [inner] })}</div>,
      );

      await delay();
      expect(document.querySelector("#nested-panel")?.isConnected).toBe(true);

      handle.unmount();
      await delay();
      // The outer portal's cleanup unwinds its subtree's state before
      // detaching it, so the nested portal's own cleanup fires and its
      // content leaves the document too (no stranded remote nodes).
      expect(document.querySelector("#outer-panel")).toBeNull();
      expect(document.querySelector("#nested-panel")).toBeNull();
    });

    test("throws when target does not exist", () => {
      resetTestState('<div id="app"></div>');

      expect(() => {
        mount(
          <div>
            <Portal to="#nonexistent">
              <span>Content</span>
            </Portal>
          </div>,
        );
      }).toThrow('[dom] Portal: target "#nonexistent" not found in document');
    });

    test("re-mounts a Portal into its target on hydrate", async () => {
      const target = document.createElement("div");
      target.id = "portal-target";
      document.body.appendChild(target);
      const { container, client } = await twoTargetContainer(`
        import { Portal } from "@hellajs/dom";
        const App = () => (
          <div id="root">
            before<Portal to="#portal-target">{<span id="ported">ported</span>}</Portal>after
          </div>
        );
        const __out = { App };
      `);
      expect(target.querySelector("#ported")).toBeNull();

      hydrate(client.App as TemplateBuildFn, container);
      flush();
      expect(target.querySelector("#ported")!.textContent).toBe("ported");
    });
  });
});

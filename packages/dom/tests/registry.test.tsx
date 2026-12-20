import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { flush, signal } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { mount, registry } from "@hellajs/dom";
import type { HellaElement } from "@hellajs/dom";
import { trackedEffect } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("registry", () => {
    test("effect is disposed when its element unmounts", () => {
      const { count, runs, body } = trackedEffect();

      const app = mount(
        <div id="container">
          <span id="target">0</span>
        </div>,
      );

      const target = document.getElementById("target")! as HellaElement;
      registry.addEffect(target, body);

      expect(runs).toHaveBeenCalledTimes(1);

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      app.unmount();

      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("multiple effects on element all dispose on cleanup", () => {
      const { count: countA, runs: runsA, body: bodyA } = trackedEffect();
      const { count: countB, runs: runsB, body: bodyB } = trackedEffect();

      const app = mount(<div id="multi-effect">Content</div>);
      const el = document.getElementById("multi-effect")! as HellaElement;

      registry.addEffect(el, bodyA);
      registry.addEffect(el, bodyB);

      expect(runsA).toHaveBeenCalledTimes(1);
      expect(runsB).toHaveBeenCalledTimes(1);

      app.unmount();

      countA(1);
      countB(1);
      flush();
      expect(runsA).toHaveBeenCalledTimes(1);
      expect(runsB).toHaveBeenCalledTimes(1);
    });

    test("multiple hooks of same type all execute in order", () => {
      const calls: string[] = [];

      const app = mount(<div id="stacked">Content</div>);
      const el = document.getElementById("stacked")! as HellaElement;

      registry.addHook(el, "afterMount", () => calls.push("first"));
      registry.addHook(el, "afterMount", () => calls.push("second"));
      registry.addHook(el, "afterMount", () => calls.push("third"));

      app.flush();

      expect(calls).toEqual(["first", "second", "third"]);
    });

    test("update hooks fire when registered after a hook-free mount", () => {
      const beforeUpdate = vi.fn(() => {});
      const afterUpdate = vi.fn(() => {});
      const count = signal(0);

      mount(
        <div id="late-hooks">
          <span id="late-target">{() => String(count())}</span>
        </div>,
      );
      const el = document.getElementById("late-target")! as HellaElement;

      registry.addHook(el, "beforeUpdate", beforeUpdate);
      registry.addHook(el, "afterUpdate", afterUpdate);

      count(1);
      flush();

      expect(beforeUpdate).toHaveBeenCalledTimes(1);
      expect(afterUpdate).toHaveBeenCalledTimes(1);
    });

    test("beforeDestroy and afterDestroy hooks fire on cleanup", () => {
      const calls: string[] = [];

      const app = mount(<div id="destroy-hooks">Content</div>);
      const el = document.getElementById("destroy-hooks")! as HellaElement;

      registry.addHook(el, "beforeDestroy", () => calls.push("before"));
      registry.addHook(el, "afterDestroy", () => calls.push("after"));

      app.unmount();

      expect(calls).toEqual(["before", "after"]);
    });

    test("afterMount hook receives element as argument", () => {
      let receivedEl: Element | undefined;

      const app = mount(<div id="hook-arg">Content</div>);
      const el = document.getElementById("hook-arg")! as HellaElement;

      registry.addHook(el, "afterMount", (node) => {
        receivedEl = node;
      });

      app.flush();

      expect(receivedEl).toBe(el);
    });

    test("beforeMount hook receives no argument", () => {
      const fn = vi.fn(() => {});

      mount(
        <div id="before-mount-no-arg" hook:beforeMount={fn}>
          Content
        </div>,
      );

      // beforeMount was already called synchronously during mount, with no defined arguments
      const definedArgs = (fn.mock.calls[0] ?? []).filter((a) => a !== undefined);
      expect(definedArgs).toHaveLength(0);
    });

    test("moved elements are not cleaned up", async () => {
      const { count, runs, body } = trackedEffect();

      mount(
        <div>
          <div id="source">
            <span id="moveable">Content</span>
          </div>
          <div id="dest"></div>
        </div>,
      );

      const moveable = document.getElementById("moveable")! as HellaElement;
      registry.addEffect(moveable, body);

      expect(runs).toHaveBeenCalledTimes(1);

      // Move element to new parent (still connected)
      const dest = document.getElementById("dest")!;
      dest.appendChild(moveable);

      // Let observer fire and cleanup run - should skip since element is still connected
      await delay(0);

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("cleanup traverses descendants", () => {
      const { count: parentCount, runs: parentCalls, body: parentBody } = trackedEffect();
      const { count: childCount, runs: childCalls, body: childBody } = trackedEffect();

      const app = mount(
        <div id="parent-clean">
          <span id="child-clean">Content</span>
        </div>,
      );

      const parent = document.getElementById("parent-clean")! as HellaElement;
      const child = document.getElementById("child-clean")! as HellaElement;

      registry.addEffect(parent, parentBody);
      registry.addEffect(child, childBody);

      expect(parentCalls).toHaveBeenCalledTimes(1);
      expect(childCalls).toHaveBeenCalledTimes(1);

      app.unmount();

      parentCount(1);
      childCount(1);
      flush();
      expect(parentCalls).toHaveBeenCalledTimes(1);
      expect(childCalls).toHaveBeenCalledTimes(1);
    });

    test("afterMount fires at mount; flush() is idempotent", () => {
      const afterMountCalls = vi.fn(() => {});

      const app = mount(
        <div>
          <span id="mount-queue-test" hook:afterMount={afterMountCalls}>
            Content
          </span>
        </div>,
      );

      // afterMount fires during mount() — flush() is an optional no-op escape hatch
      expect(afterMountCalls).toHaveBeenCalledTimes(1);

      app.flush();
      expect(afterMountCalls).toHaveBeenCalledTimes(1);
    });
  });
});

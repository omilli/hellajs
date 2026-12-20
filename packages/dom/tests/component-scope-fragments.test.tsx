import { describe, test, expect, beforeEach } from "vite-plus/test";
import { effect, flush } from "@hellajs/core";
import { resetTestState } from "@utils/test-helpers.js";
import { mount, ForEach } from "@hellajs/dom";
import { awaitCleaned, trackedEffect } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("component scope fragments", () => {
    test("disposes a static-fragment-root component's scope on subtree removal", async () => {
      const { count, runs, body } = trackedEffect();
      const FragRoot = () => {
        effect(body);
        return <>a b</>;
      };

      mount(
        <div id="frag-root-wrapper">
          <FragRoot></FragRoot>
        </div>,
      );
      expect(runs).toHaveBeenCalledTimes(1);

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      const wrapper = document.getElementById("frag-root-wrapper")!;
      const text = wrapper.firstChild!;
      wrapper.remove();
      await awaitCleaned(text);

      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("disposes a multi-root fragment component's scope on subtree removal", async () => {
      const { count, runs, body } = trackedEffect();
      const MultiRoot = () => {
        effect(body);
        return (
          <>
            <b id="frag-first">A</b>
            <i id="frag-second">B</i>
          </>
        );
      };

      mount(
        <div id="multi-root-wrapper">
          <MultiRoot></MultiRoot>
        </div>,
      );
      expect(runs).toHaveBeenCalledTimes(1);

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      const carrier = document.getElementById("frag-second")!;
      document.getElementById("multi-root-wrapper")!.remove();
      await awaitCleaned(carrier);

      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("keeps a reactive-first fragment-root component's scope across child swaps", async () => {
      const { count, runs, body } = trackedEffect();
      const ReactiveFirst = () => {
        effect(body);
        return <>{count} tail</>;
      };

      mount(
        <div id="reactive-first-wrapper">
          <ReactiveFirst></ReactiveFirst>
        </div>,
      );
      expect(runs).toHaveBeenCalledTimes(1);

      // The leading child swaps its rendered node — the scope must ride past it.
      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
      expect(document.getElementById("reactive-first-wrapper")!.textContent).toBe("1 tail");

      // A second write proves the scope survived the first swap (a scope that died
      // with the swapped-out node would freeze the mock at 2).
      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
      expect(document.getElementById("reactive-first-wrapper")!.textContent).toBe("2 tail");

      // The carrier is the static tail (the fragment's last child).
      const carrier = document.getElementById("reactive-first-wrapper")!.lastChild!;
      document.getElementById("reactive-first-wrapper")!.remove();
      await awaitCleaned(carrier);

      count(3);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
    });

    test("keeps a ForEach-first fragment-root component's scope across list reconciliation", async () => {
      const { count: list, runs, body } = trackedEffect(["a", "b"]);
      const ForEachFirst = () => {
        effect(body);
        return <>{ForEach({ each: list, use: (item: string) => <b>{item}</b> })} tail</>;
      };

      mount(
        <div id="foreach-first-wrapper">
          <ForEachFirst></ForEachFirst>
        </div>,
      );
      expect(runs).toHaveBeenCalledTimes(1);

      // Full positional reconciliation rebuilds every item — the scope must ride past it.
      list(["b", "c"]);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
      expect(document.getElementById("foreach-first-wrapper")!.textContent).toBe("bc tail");

      // A second reconciliation proves the scope survived the first rebuild.
      list(["d"]);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
      expect(document.getElementById("foreach-first-wrapper")!.textContent).toBe("d tail");

      // The carrier is the static tail (the fragment's last child — the ForEach anchor precedes it).
      const carrier = document.getElementById("foreach-first-wrapper")!.lastChild!;
      document.getElementById("foreach-first-wrapper")!.remove();
      await awaitCleaned(carrier);

      list(["e"]);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
    });

    test("keeps a single-reactive-child fragment-root component's scope across swaps", async () => {
      const { count, runs, body } = trackedEffect();
      const SingleReactive = () => {
        effect(body);
        return <>{count}</>;
      };

      mount(
        <div id="single-reactive-wrapper">
          <SingleReactive></SingleReactive>
        </div>,
      );
      expect(runs).toHaveBeenCalledTimes(1);

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
      expect(document.getElementById("single-reactive-wrapper")!.textContent).toBe("1");

      // A second write proves the scope survived the swap of its only child's node.
      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
      expect(document.getElementById("single-reactive-wrapper")!.textContent).toBe("2");

      // The carrier is the reactive branch's persistent anchor (the last child).
      const carrier = document.getElementById("single-reactive-wrapper")!.lastChild!;
      document.getElementById("single-reactive-wrapper")!.remove();
      await awaitCleaned(carrier);

      count(3);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
    });

    test("disposes a static-first reactive-tail fragment-root component only on removal", async () => {
      const { count, runs, body } = trackedEffect();
      const StaticFirst = () => {
        effect(body);
        return <>head {count} tail</>;
      };

      mount(
        <div id="static-first-wrapper">
          <StaticFirst></StaticFirst>
        </div>,
      );
      expect(runs).toHaveBeenCalledTimes(1);

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
      expect(document.getElementById("static-first-wrapper")!.textContent).toBe("head 1 tail");

      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);

      // The carrier is the static tail — this shape's old carrier was the leading
      // static text, so the test guards the carrier switch end-to-end.
      const carrier = document.getElementById("static-first-wrapper")!.lastChild!;
      document.getElementById("static-first-wrapper")!.remove();
      await awaitCleaned(carrier);

      count(3);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
    });
  });
});

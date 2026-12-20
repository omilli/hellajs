import { describe, test, expect, beforeEach } from "vite-plus/test";
import { effect, flush } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { mount } from "@hellajs/dom";
import { component } from "@hellajs/dom/runtime";
import type { HellaElement } from "@hellajs/dom";
import { awaitCleaned, trackedEffect } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("component scope", () => {
    test("cleans up effects when component removed from DOM", () => {
      const { count, runs, body } = trackedEffect();

      const Comp = () => {
        effect(body);
        return <div id="comp">Component</div>;
      };

      const app = mount(
        <div id="wrapper">
          <Comp></Comp>
        </div>,
      );
      expect(runs).toHaveBeenCalledTimes(1);

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      app.unmount();

      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("multiple components have independent scopes", async () => {
      const { count: countA, runs: aCalls, body: bodyA } = trackedEffect();
      const { count: countB, runs: bCalls, body: bodyB } = trackedEffect();

      const CompA = () => {
        effect(bodyA);
        return <div id="comp-a">A</div>;
      };
      const CompB = () => {
        effect(bodyB);
        return <div id="comp-b">B</div>;
      };

      mount(
        <div>
          <div id="wrapper-a">
            <CompA></CompA>
          </div>
          <div id="wrapper-b">
            <CompB></CompB>
          </div>
        </div>,
      );

      expect(aCalls).toHaveBeenCalledTimes(1);
      expect(bCalls).toHaveBeenCalledTimes(1);

      const compA = document.getElementById("comp-a")!;
      const wrapperA = document.getElementById("wrapper-a")!;
      wrapperA.remove();
      await awaitCleaned(compA);

      countA(1);
      countB(1);
      flush();

      expect(aCalls).toHaveBeenCalledTimes(1);
      expect(bCalls).toHaveBeenCalledTimes(2);
    });

    test("nested components with isolated scopes", async () => {
      const { count: trigger1, runs: effect1Runs, body: body1 } = trackedEffect();
      const { count: trigger2, runs: effect2Runs, body: body2 } = trackedEffect();

      const Inner = () => {
        effect(body2);
        return <span id="inner">Inner</span>;
      };

      const Outer = () => {
        effect(body1);
        return (
          <div id="outer">
            <Inner></Inner>
          </div>
        );
      };

      mount(<Outer></Outer>);
      expect(effect1Runs).toHaveBeenCalledTimes(1);
      expect(effect2Runs).toHaveBeenCalledTimes(1);

      trigger1(1);
      trigger2(1);
      flush();
      expect(effect1Runs).toHaveBeenCalledTimes(2);
      expect(effect2Runs).toHaveBeenCalledTimes(2);

      const inner = document.getElementById("inner") as HellaElement;
      inner.remove();
      await awaitCleaned(inner);

      trigger1(2);
      trigger2(2);
      flush();
      expect(effect1Runs).toHaveBeenCalledTimes(3);
      expect(effect2Runs).toHaveBeenCalledTimes(2);

      const outer = document.getElementById("outer") as HellaElement;
      outer.remove();
      await awaitCleaned(outer);

      trigger1(3);
      flush();
      expect(effect1Runs).toHaveBeenCalledTimes(3);
    });

    test("html component scope cleanup", async () => {
      const { count, runs, body } = trackedEffect();

      const Counter = () => {
        effect(body);
        return <div id="html-counter">{count}</div>;
      };

      mount(<Counter></Counter>);
      expect(runs).toHaveBeenCalledTimes(1);

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      const counter = document.getElementById("html-counter") as HellaElement;
      counter.remove();
      await awaitCleaned(counter);

      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("disposes both instances' scopes for a static-root component", async () => {
      const { count, runs, body } = trackedEffect();
      const Static = () => {
        effect(body);
        return <div class="static-root">Static</div>;
      };

      const app = mount(
        <div>
          {component(Static, {})}
          {component(Static, {})}
        </div>,
      );
      expect(runs).toHaveBeenCalledTimes(2);

      app.unmount();
      await delay();

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("wires the scope on the staticDom clone path", async () => {
      const { count, runs, body } = trackedEffect();
      const Static = () => {
        effect(body);
        return <div class="clone-root">Clone</div>;
      };

      // One component() call, its result mounted twice: the second mount serves
      // the staticDom cache clone — both elements need the scope wired.
      const node = component(Static, {});
      const app = mount(
        <div>
          {node}
          {node}
        </div>,
      );
      expect(runs).toHaveBeenCalledTimes(1);

      app.unmount();
      await delay();

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(1);
    });

    test("chains scopes when a component returns another component's result directly", async () => {
      const { count: outerCount, runs: outerRuns, body: outerBody } = trackedEffect();
      const { count: innerCount, runs: innerRuns, body: innerBody } = trackedEffect();

      const Inner = () => {
        effect(innerBody);
        return <span id="direct-inner">Inner</span>;
      };
      const Outer = () => {
        effect(outerBody);
        return component(Inner, {}) as JSX.Element;
      };

      mount(
        <div id="direct-wrapper">
          <Outer></Outer>
        </div>,
      );
      expect(outerRuns).toHaveBeenCalledTimes(1);
      expect(innerRuns).toHaveBeenCalledTimes(1);

      outerCount(1);
      innerCount(1);
      flush();
      expect(outerRuns).toHaveBeenCalledTimes(2);
      expect(innerRuns).toHaveBeenCalledTimes(2);

      const inner = document.getElementById("direct-inner")!;
      document.getElementById("direct-wrapper")!.remove();
      await awaitCleaned(inner);

      outerCount(2);
      innerCount(2);
      flush();
      expect(outerRuns).toHaveBeenCalledTimes(2);
      expect(innerRuns).toHaveBeenCalledTimes(2);
    });

    test("chains scopes when a fragment root's first child is an inner component", async () => {
      const { count: outerCount, runs: outerRuns, body: outerBody } = trackedEffect();
      const { count: innerCount, runs: innerRuns, body: innerBody } = trackedEffect();

      const Inner = () => {
        effect(innerBody);
        return <span id="frag-child-inner">Inner</span>;
      };
      const Outer = () => {
        effect(outerBody);
        return (
          <>
            <Inner></Inner>tail
          </>
        );
      };

      mount(
        <div id="frag-child-wrapper">
          <Outer></Outer>
        </div>,
      );
      expect(outerRuns).toHaveBeenCalledTimes(1);
      expect(innerRuns).toHaveBeenCalledTimes(1);

      outerCount(1);
      innerCount(1);
      flush();
      expect(outerRuns).toHaveBeenCalledTimes(2);
      expect(innerRuns).toHaveBeenCalledTimes(2);

      const inner = document.getElementById("frag-child-inner")!;
      document.getElementById("frag-child-wrapper")!.remove();
      await awaitCleaned(inner);

      outerCount(2);
      innerCount(2);
      flush();
      expect(outerRuns).toHaveBeenCalledTimes(2);
      expect(innerRuns).toHaveBeenCalledTimes(2);
    });
  });
});

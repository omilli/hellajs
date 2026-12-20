import { describe, test, expect, beforeEach } from "vite-plus/test";
import { resetTestState, delay } from "@utils/test-helpers.js";
import { hydrate } from "@hellajs/dom";
import type { TemplateBuildFn } from "@hellajs/dom";
import { twoTargetContainer, twoTargetAsyncContainer, withCapturedConsoleAsync } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("hydrate Lazy", () => {
    test("re-runs a Lazy loader and replaces the server loading node on resolve", async () => {
      const { container, client } = await twoTargetContainer(`
        import { Lazy } from "@hellajs/dom";
        const loaderHits = { n: 0 };
        let settleLoader = () => {};
        const loader = () =>
          new Promise((resolve) => {
            loaderHits.n++;
            settleLoader = resolve;
          });
        const Loaded = () => <span id="loaded">loaded</span>;
        const App = () => (
          <div id="root">
            <Lazy loader={loader} loading={<span id="loading">loading</span>}></Lazy>
          </div>
        );
        const __out = { App, loaderHits, Loaded, settleLoader: (v) => settleLoader(v) };
      `);
      expect(container.querySelector("#loading")).not.toBeNull();

      hydrate(client.App as TemplateBuildFn, container);
      await delay(); // sync-rendered loading UI stays visible while the loader runs (not cleared at hydrate)
      expect(container.querySelector("#loading")).not.toBeNull();
      (client.settleLoader as (v: unknown) => void)(client.Loaded);
      await delay(0);
      expect((client.loaderHits as { n: number }).n).toBe(1);
      expect(container.querySelector("#loaded")!.textContent).toBe("loaded");
      expect(container.querySelector("#loading")).toBeNull();
    });

    test("keeps server-rendered Lazy content until the loader re-run replaces it", async () => {
      const { container, client } = await twoTargetAsyncContainer(`
        import { Lazy } from "@hellajs/dom";
        let settleClient;
        const loader = () =>
          __HELLA_ARM === "server"
            ? Promise.resolve(<b id="c">server</b>)
            : new Promise((resolve) => {
                settleClient = resolve;
              });
        const Fresh = () => <span id="fresh">fresh</span>;
        const App = () => (
          <div id="root">
            <Lazy loader={loader} loading={<i>loading</i>}></Lazy>
          </div>
        );
        const __out = { App, Fresh, resolveClient: (v) => settleClient(v) };
      `);
      const serverNode = container.querySelector("#c")!;
      expect(container.textContent).toBe("server"); // async render awaited the loader — loaded content shipped

      hydrate(client.App as TemplateBuildFn, container);
      await delay(); // client loader pending — server content adopted, loading never inserted
      expect(container.querySelector("#c")).toBe(serverNode);
      expect(container.textContent).toBe("server");
      expect(container.textContent).not.toContain("loading");

      (client.resolveClient as (v: unknown) => void)(client.Fresh);
      await delay(0);
      expect(container.textContent).toBe("fresh"); // fresh render replaced the server content
      expect(container.querySelector("#c")).toBeNull();
    });

    test("replaces server-rendered Lazy content with the fallback when the loader rejects", async () => {
      const { container, client } = await twoTargetAsyncContainer(`
        import { Lazy } from "@hellajs/dom";
        let rejectClient;
        const loader = () =>
          __HELLA_ARM === "server"
            ? Promise.resolve(<b id="c">server</b>)
            : new Promise((_resolve, reject) => {
                rejectClient = reject;
              });
        const App = () => (
          <div id="root">
            <Lazy loader={loader} fallback={<p id="fb">fb</p>}></Lazy>
          </div>
        );
        const __out = { App, reject: (e) => rejectClient(e) };
      `);
      expect(container.textContent).toBe("server");

      hydrate(client.App as TemplateBuildFn, container);
      await delay();
      (client.reject as (e: Error) => void)(new Error("boom"));
      await delay(0);
      expect(container.textContent).toBe("fb");
      expect(container.querySelector("#c")).toBeNull();
    });

    test("keeps server-rendered Lazy content and logs when the loader rejects without a fallback", async () => {
      const { container, client } = await twoTargetAsyncContainer(`
        import { Lazy } from "@hellajs/dom";
        let rejectClient;
        const loader = () =>
          __HELLA_ARM === "server"
            ? Promise.resolve(<b id="c">server</b>)
            : new Promise((_resolve, reject) => {
                rejectClient = reject;
              });
        const App = () => (
          <div id="root">
            <Lazy loader={loader}></Lazy>
          </div>
        );
        const __out = { App, reject: (e) => rejectClient(e) };
      `);
      const serverNode = container.querySelector("#c")!;

      const { errors } = await withCapturedConsoleAsync(async () => {
        hydrate(client.App as TemplateBuildFn, container);
        await delay();
        (client.reject as (e: Error) => void)(new Error("boom"));
        await delay(0);
      });
      expect(container.querySelector("#c")).toBe(serverNode); // no fallback — server content stays (static degradation)
      expect(container.textContent).toBe("server");
      expect(errors).toHaveLength(1);
      expect(errors[0]![0]).toBe("[dom] Lazy:");
    });

    test("renders the loaded content after the adopted Lazy server node moved out of the region", async () => {
      const { container, client } = await twoTargetAsyncContainer(`
        import { Lazy } from "@hellajs/dom";
        let settleClient;
        const loader = () =>
          __HELLA_ARM === "server"
            ? Promise.resolve(<b id="c">server</b>)
            : new Promise((resolve) => {
                settleClient = resolve;
              });
        const Fresh = () => <span id="fresh">fresh</span>;
        const App = () => (
          <div id="root">
            <Lazy loader={loader} loading={<i>loading</i>}></Lazy>
          </div>
        );
        const __out = { App, Fresh, resolveClient: (v) => settleClient(v) };
      `);
      hydrate(client.App as TemplateBuildFn, container);
      await delay();
      const elsewhere = document.createElement("aside");
      document.body.appendChild(elsewhere);
      const serverNode = container.querySelector("#c")!;
      elsewhere.appendChild(serverNode); // the app re-parents the adopted node before the loader settles

      const { errors } = await withCapturedConsoleAsync(async () => {
        (client.resolveClient as (v: unknown) => void)(client.Fresh);
        await delay(0);
      });
      expect(errors).toEqual([]);
      expect(container.querySelector("#root")?.textContent).toBe("fresh");
      expect(serverNode.parentNode).toBe(elsewhere);
    });
  });
});

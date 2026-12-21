import { describe, test, expect, vi } from "vite-plus/test";
import { suppressConsole } from "@utils/test-helpers.js";
import { Suspense } from "@hellajs/dom";
import { ssr, doc } from "@hellajs/ssr";
import type { HeadOptions } from "@hellajs/ssr";
import type { HellaNode } from "@hellajs/dom";
import { collect, headParityCases } from "./helpers";

describe("ssr.head", () => {
  test("ssr.head() returns a fresh empty collection each call", () => {
    const a = ssr.head();
    const b = ssr.head();
    expect(a).not.toBe(b); // fresh — two walks never share a collection
    expect(a.meta).toEqual([]);
    expect(a.links).toEqual([]);
    expect(a.styles).toEqual([]);
    expect(a.title).toBeUndefined();
  });

  test.each(headParityCases)(
    "hoists $name into the collection and omits them from the body",
    ({ node, body, collection }) => {
      const head = ssr.head();
      expect(ssr(node, { head })).toBe(body); // exact body — hoisted tags absent, sibling markers unchanged / non-text tags in place
      expect(head).toEqual(collection); // exact collection — resolved attrs, resolved title text, unescaped CSS ('>' survives)
    },
  );

  test("last title wins when two title elements hoist", () => {
    const head = ssr.head();
    const node = (
      <div>
        <title>First</title>
        <section>
          <title>Second</title>
        </section>
      </div>
    );
    expect(ssr(node, { head })).toBe("<div><section></section></div>");
    expect(head.title).toBe("Second");
  });

  test("drops falsy prop values on hoisted meta and link tags under sync ssr", () => {
    const head = ssr.head();
    const node = (
      <div>
        <meta name="m" content={false} charset={undefined} httpEquiv={() => null} />
        <link rel="icon" href="/f.ico" media={false} />
      </div>
    );
    expect(ssr(node, { head })).toBe("<div></div>");
    expect(head.meta).toEqual([{ name: "m" }]);
    expect(head.links).toEqual([{ rel: "icon", href: "/f.ico" }]);
  });

  test("skips dom-routed prefixed props and key on hoisted meta/link without calling handlers", () => {
    // Hand-built: JSX element position routes the four prefixes into dom's event buckets, so only a
    // component-position spread lands them on a hoisted tag's props — the hoist must skip them before
    // resolving (the handler never runs server-side) and drop the reconciliation `key`, like the element walkers.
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
    const head = ssr.head();
    const body = ssr(
      <div>
        {link}
        <b>keep</b>
      </div>,
      { head },
    );
    expect(body).toBe("<div><b>keep</b></div>");
    expect(handler).toHaveBeenCalledTimes(0);
    expect(head.links).toEqual([{ rel: "stylesheet", href: "/a.css" }]);
    expect(doc({ body, head })).not.toContain("on:load");
    expect(doc({ body, head })).not.toContain("key=");
  });
  test("initializes missing collection arrays on a hand-written empty head object under sync ssr", () => {
    const head: HeadOptions = {};
    const node = (
      <div>
        <meta charset="utf-8" />
        <link rel="icon" href="/f.ico" />
        <style>{".a{color:red}"}</style>
      </div>
    );
    expect(ssr(node, { head })).toBe("<div></div>");
    expect(head.meta).toEqual([{ charset: "utf-8" }]);
    expect(head.links).toEqual([{ rel: "icon", href: "/f.ico" }]);
    expect(head.styles).toEqual([".a{color:red}"]);
  });

  test("concatenates number children in hoisted title and style tags under sync ssr", () => {
    const head = ssr.head();
    const node = (
      <div>
        <title>Page {2}</title>
        <style>
          {".a{"}
          {4}
          {"}"}
        </style>
      </div>
    );
    expect(ssr(node, { head })).toBe("<div></div>");
    expect(head.title).toBe("Page 2");
    expect(head.styles).toEqual([".a{4}"]);
  });

  test("skips nullish and boolean children in hoisted title and style tags under sync ssr", () => {
    const head = ssr.head();
    const node = (
      <div>
        <title>
          T{false}
          {null}
          {undefined}x
        </title>
        <style>
          {".a{"}
          {false}
          {null}
          {undefined}
          {"}"}
        </style>
      </div>
    );
    expect(ssr(node, { head })).toBe("<div></div>");
    expect(head.title).toBe("Tx");
    expect(head.styles).toEqual([".a{}"]);
  });

  test("warns once per occurrence and still stringifies a Promise-resolving hoisted meta/link attr under sync ssr", () => {
    // The head-hoist path warns like the inline one — each Promise-resolving getter, the collection still receives the stringified attr.
    const suppressed = suppressConsole();
    try {
      const head = ssr.head();
      const node = (
        <div>
          <meta name="m" content={() => Promise.resolve("y")} />
          <link rel="icon" href={() => Promise.resolve("/f")} />
          <b>keep</b>
        </div>
      );
      expect(ssr(node, { head })).toBe("<div><b>keep</b></div>");
      expect(head.meta).toEqual([{ name: "m", content: "[object Promise]" }]);
      expect(head.links).toEqual([{ rel: "icon", href: "[object Promise]" }]);
      expect(suppressed.warns).toHaveLength(2);
      expect(suppressed.warns[0]).toEqual([
        "[ssr] Promise value under sync ssr - use ssr.async or ssr.stream, got [object Promise] emitted",
      ]);
      expect(suppressed.warns[1]).toEqual([
        "[ssr] Promise value under sync ssr - use ssr.async or ssr.stream, got [object Promise] emitted",
      ]);
    } finally {
      suppressed.restore();
    }
  });

  test("awaits Promise props and children on hoisted head tags", async () => {
    const head = ssr.head();
    const node = (
      <div>
        <title>{() => Promise.resolve("Async Page")}</title>
        <meta name="p" content={() => Promise.resolve("q")} />
        <b>keep</b>
      </div>
    );
    expect(await ssr.async(node, { head })).toBe("<div><b>keep</b></div>");
    expect(head.title).toBe("Async Page"); // awaited title text
    expect(head.meta).toEqual([{ name: "p", content: "q" }]); // awaited getter attr
  });

  test("drops falsy prop values on hoisted meta and link tags under ssr.async", async () => {
    const head = ssr.head();
    const node = (
      <div>
        <meta
          name="m"
          content={() => Promise.resolve(false)}
          charset={undefined}
          httpEquiv={() => null}
        />
        <link rel="icon" href="/f.ico" media={false} />
      </div>
    );
    expect(await ssr.async(node, { head })).toBe("<div></div>");
    expect(head.meta).toEqual([{ name: "m" }]);
    expect(head.links).toEqual([{ rel: "icon", href: "/f.ico" }]);
  });

  test("collects a props-less meta tag as an empty attribute map under ssr.async", async () => {
    const head = ssr.head();
    expect(await ssr.async(<meta />, { head })).toBe("");
    expect(head.meta).toEqual([{}]);
  });

  test("initializes missing collection arrays on a hand-written empty head object under ssr.async", async () => {
    const head: HeadOptions = {};
    const node = (
      <div>
        <meta charset="utf-8" />
        <link rel="icon" href="/f.ico" />
        <style>{".a{color:red}"}</style>
      </div>
    );
    expect(await ssr.async(node, { head })).toBe("<div></div>");
    expect(head.meta).toEqual([{ charset: "utf-8" }]);
    expect(head.links).toEqual([{ rel: "icon", href: "/f.ico" }]);
    expect(head.styles).toEqual([".a{color:red}"]);
  });

  test("sets an empty title when a title element has no children under ssr.async", async () => {
    const head = ssr.head();
    expect(await ssr.async(<title />, { head })).toBe("");
    expect(head.title).toBe("");
  });

  test("concatenates number children in hoisted title and style tags under ssr.async", async () => {
    const head = ssr.head();
    const node = (
      <div>
        <title>Page {2}</title>
        <style>
          {".a{"}
          {4}
          {"}"}
        </style>
      </div>
    );
    expect(await ssr.async(node, { head })).toBe("<div></div>");
    expect(head.title).toBe("Page 2");
    expect(head.styles).toEqual([".a{4}"]);
  });

  test("skips nullish and boolean children in hoisted title and style tags under ssr.async", async () => {
    const head = ssr.head();
    const node = (
      <div>
        <title>
          T{false}
          {null}
          {undefined}x
        </title>
        <style>
          {".a{"}
          {false}
          {null}
          {undefined}
          {"}"}
        </style>
      </div>
    );
    expect(await ssr.async(node, { head })).toBe("<div></div>");
    expect(head.title).toBe("Tx");
    expect(head.styles).toEqual([".a{}"]);
  });

  test.each(headParityCases)("head parity: ssr.async matches ssr for $name", async ({ node }) => {
    const syncCollection = ssr.head();
    const asyncCollection = ssr.head();
    const syncBody = ssr(node, { head: syncCollection });
    expect(await ssr.async(node, { head: asyncCollection })).toBe(syncBody); // identical body HTML…
    expect(asyncCollection).toEqual(syncCollection); // …and identical resulting collection
  });

  test("fills the head collection during the stream and omits hoisted tags from the chunks", async () => {
    // Stream limitation: the collection fills as the walk proceeds, but a streamed document emits its <head>
    // up front (doc's prefix) — collected entries are post-hoc; streaming callers pass head entries to
    // `doc` explicitly. See the ssr reference's stream section.
    const head = ssr.head();
    const node = (
      <div>
        <title>Stream</title>
        <meta charset="utf-8" />
        <p>body</p>
      </div>
    );
    expect(await collect(ssr.stream(node, { head }))).toBe("<div><p>body</p></div>"); // hoisted tags absent from the stream
    expect(head.title).toBe("Stream");
    expect(head.meta).toEqual([{ charset: "utf-8" }]);
  });

  test("hoists head tags emitted inside a staged <Suspense> swap under ssr.stream", async () => {
    const head = ssr.head();
    const node = (
      <div>
        <Suspense fallback={<i>wait</i>}>
          {() =>
            Promise.resolve(
              <div>
                <title>Staged</title>
                <b>ok</b>
              </div>,
            )
          }
        </Suspense>
      </div>
    );
    const out = await collect(ssr.stream(node, { head }));
    expect(head.title).toBe("Staged");
    expect(out).not.toContain("<title>Staged</title>"); // hoisted out of the stream entirely…
    expect(out).toMatch(
      /<template id="hs\d+"><!--\[--><div><b>ok<\/b><\/div><!--\]--><\/template>/,
    ); // …while the staged swap still carries the rest of its content
  });

  test.each(headParityCases)(
    "head parity: collecting ssr.stream matches ssr for $name",
    async ({ node }) => {
      const syncCollection = ssr.head();
      const streamCollection = ssr.head();
      const syncBody = ssr(node, { head: syncCollection });
      expect(await collect(ssr.stream(node, { head: streamCollection }))).toBe(syncBody); // identical body HTML…
      expect(streamCollection).toEqual(syncCollection); // …and identical resulting collection
    },
  );
});

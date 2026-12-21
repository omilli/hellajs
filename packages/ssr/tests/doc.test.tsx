import { describe, test, expect, vi } from "vite-plus/test";
import { delay } from "@utils/test-helpers.js";
import { Suspense } from "@hellajs/dom";
import { ssr, doc } from "@hellajs/ssr";
import type { DocOptions } from "@hellajs/ssr";
import { collect, drainReader } from "./helpers";

/** A ReadableStream<string> that emits the given chunks then closes — a deterministic body. */
function streamOf(...chunks: string[]): ReadableStream<string> {
  return new ReadableStream<string>({
    start(controller) {
      let i = 0;
      while (i < chunks.length) {
        controller.enqueue(chunks[i]!);
        i++;
      }
      controller.close();
    },
  });
}

/** Collects a stream's chunks as an array — preserves emission boundaries for ordering asserts. */
async function collectChunks(stream: ReadableStream<string>): Promise<string[]> {
  const reader = stream.getReader();
  const out: string[] = [];
  let chunk = await reader.read();
  while (!chunk.done) {
    out.push(chunk.value);
    chunk = await reader.read();
  }
  return out;
}

/** Extracts the hella-data payload text — the content between the payload open tag and its closing `</script>`. */
function payloadOf(page: string): string {
  const open = '<script type="application/json" id="hella-data">';
  return page.slice(page.indexOf(open) + open.length, page.indexOf("</script></body>"));
}

/** Builds a self-referencing object — JSON.stringify throws on it. */
function circular(): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  obj.self = obj;
  return obj;
}

describe("doc", () => {
  test("emits a stable skeleton with an empty head for a minimal body", () => {
    expect(doc({ body: "X" })).toBe("<!DOCTYPE html><html><head></head><body>X</body></html>");
  });

  test("emits <html lang> when lang is set", () => {
    expect(doc({ body: "X", lang: "en" })).toBe(
      '<!DOCTYPE html><html lang="en"><head></head><body>X</body></html>',
    );
  });

  test("renders head.title inside a <title> element", () => {
    expect(doc({ body: "X", head: { title: "Home" } })).toBe(
      "<!DOCTYPE html><html><head><title>Home</title></head><body>X</body></html>",
    );
  });

  test('escapes head.title text (<, >, &, ")', () => {
    expect(doc({ body: "X", head: { title: '<b>&"' } })).toContain(
      "<title>&lt;b&gt;&amp;&quot;</title>",
    );
  });

  test("renders one void <meta> per head.meta entry, in order", () => {
    expect(doc({ body: "X", head: { meta: [{ name: "a" }, { name: "b" }] } })).toContain(
      '<meta name="a"><meta name="b">',
    );
  });

  test("renders a charset meta tag", () => {
    expect(doc({ body: "X", head: { meta: [{ charset: "utf-8" }] } })).toContain(
      '<meta charset="utf-8">',
    );
  });

  test("escapes head.meta attribute values", () => {
    expect(doc({ body: "X", head: { meta: [{ name: "x", content: "<a>" }] } })).toContain(
      '<meta name="x" content="&lt;a&gt;">',
    );
  });

  test("renders void <link> tags in order", () => {
    expect(
      doc({
        body: "X",
        head: {
          links: [
            { rel: "stylesheet", href: "/a.css" },
            { rel: "icon", href: "/f.ico" },
          ],
        },
      }),
    ).toBe(
      '<!DOCTYPE html><html><head><link rel="stylesheet" href="/a.css"><link rel="icon" href="/f.ico"></head><body>X</body></html>',
    );
  });

  test("joins head.styles into one <style> without re-escaping", () => {
    expect(doc({ body: "X", head: { styles: [".a{x:1}", ".b{y:<}"] } })).toContain(
      "<style>.a{x:1}.b{y:<}</style>",
    );
  });

  test("omits <style> when head.styles is empty", () => {
    expect(doc({ body: "X", head: { styles: [] } })).toBe(
      "<!DOCTYPE html><html><head></head><body>X</body></html>",
    );
  });

  test("renders an external script from { src }", () => {
    expect(doc({ body: "X", head: { scripts: [{ src: "/app.js" }] } })).toBe(
      '<!DOCTYPE html><html><head><script src="/app.js"></script></head><body>X</body></html>',
    );
  });

  test("renders an inline script from { content } without escaping", () => {
    expect(doc({ body: "X", head: { scripts: [{ content: "if(a<b){}" }] } })).toBe(
      "<!DOCTYPE html><html><head><script>if(a<b){}</script></head><body>X</body></html>",
    );
  });

  test("drops src when content is set (inline wins — a <script src> would ignore its body)", () => {
    expect(
      doc({
        body: "X",
        head: { scripts: [{ src: "/a.js", content: "console.log(1)" }] },
      }),
    ).toBe(
      "<!DOCTYPE html><html><head><script>console.log(1)</script></head><body>X</body></html>",
    );
  });

  test("keeps non-src attrs on an inline script when content is set", () => {
    expect(
      doc({
        body: "X",
        head: { scripts: [{ src: "/a.js", type: "module", content: "x" }] },
      }),
    ).toBe(
      '<!DOCTYPE html><html><head><script type="module">x</script></head><body>X</body></html>',
    );
  });

  test.each([
    {
      label: "async true",
      script: { src: "/a.js", async: true },
      expected: '<script src="/a.js" async></script>',
    },
    {
      label: "async false",
      script: { src: "/a.js", async: false },
      expected: '<script src="/a.js"></script>',
    },
    {
      label: "defer true",
      script: { src: "/a.js", defer: true },
      expected: '<script src="/a.js" defer></script>',
    },
    {
      label: "defer false",
      script: { src: "/a.js", defer: false },
      expected: '<script src="/a.js"></script>',
    },
  ])("serializes script boolean attribute ($label)", ({ script, expected }) => {
    expect(doc({ body: "X", head: { scripts: [script] } })).toBe(
      `<!DOCTYPE html><html><head>${expected}</head><body>X</body></html>`,
    );
  });

  test("appends head.raw verbatim inside <head>", () => {
    expect(doc({ body: "X", head: { raw: "<!--ga-->" } })).toBe(
      "<!DOCTYPE html><html><head><!--ga--></head><body>X</body></html>",
    );
  });

  test("places body verbatim without re-escaping", () => {
    expect(doc({ body: '<b>a&b"c</b>' })).toContain('<body><b>a&b"c</b></body>');
  });

  test("omits absent optional head fields", () => {
    const out = doc({ body: "X", head: { title: "T" } });
    expect(out).not.toContain("<meta");
    expect(out).not.toContain("<style");
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<link");
  });

  test("throws when body is omitted", () => {
    expect(() => doc({} as DocOptions & { body: string })).toThrow(
      /^\[ssr\] doc: body is required, received undefined$/,
    );
  });

  test.each([
    { label: "undefined", options: undefined },
    { label: "null", options: null },
  ])("throws when the options object is $label", ({ options }) => {
    expect(() => doc(options as unknown as DocOptions & { body: string })).toThrow(
      /^\[ssr\] doc: body is required, received undefined$/,
    );
  });

  test("throws when body is null", () => {
    expect(() => doc({ body: null } as unknown as DocOptions & { body: string })).toThrow(
      /^\[ssr\] doc: body is required, received null$/,
    );
  });

  test.each([
    { label: "HellaNode", body: <div>hi</div>, expected: "object" },
    { label: "number", body: 123, expected: "number" },
    { label: "function", body: () => "", expected: "function" },
  ])("throws when body is neither a string nor a ReadableStream ($label)", ({ body, expected }) => {
    expect(() => doc({ body } as unknown as DocOptions & { body: string })).toThrow(
      `[ssr] doc: body must be a string or ReadableStream, received ${expected}`,
    );
  });

  test.each([
    { mount: "#app", expected: '<div id="app">X</div>' },
    { mount: "main#app", expected: '<main id="app">X</main>' },
    { mount: ".wrap.x", expected: '<div class="wrap x">X</div>' },
    { mount: "section.wrap", expected: '<section class="wrap">X</section>' },
    { mount: "main#app.wrap.x", expected: '<main id="app" class="wrap x">X</main>' },
    { mount: "#app.wrap", expected: '<div id="app" class="wrap">X</div>' },
  ])('wraps the body in the mount element for "$mount"', ({ mount, expected }) => {
    expect(doc({ body: "X", mount })).toBe(
      `<!DOCTYPE html><html><head></head><body>${expected}</body></html>`,
    );
  });

  test("string mode equals the streamed mode byte-for-byte for the same body", async () => {
    expect(doc({ body: "X", lang: "en", mount: "#app", head: { title: "T" } })).toBe(
      await collect(doc({ body: streamOf("X"), lang: "en", mount: "#app", head: { title: "T" } })),
    );
  });

  test("wraps streamed body chunks in the full document skeleton, in emission order", async () => {
    expect(await collect(doc({ body: streamOf("a", "b", "c") }))).toBe(
      "<!DOCTYPE html><html><head></head><body>abc</body></html>",
    );
  });

  test("emits <html lang> for a streamed body when lang is set", async () => {
    expect(await collect(doc({ body: streamOf("X"), lang: "en" }))).toBe(
      '<!DOCTYPE html><html lang="en"><head></head><body>X</body></html>',
    );
  });

  test("renders the streamed head through the shared builder", async () => {
    const out = await collect(
      doc({
        body: streamOf("X"),
        head: {
          title: "Home",
          meta: [{ charset: "utf-8" }],
          styles: [".x{color:red}"],
          scripts: [{ src: "/c.js", type: "module" }],
        },
      }),
    );
    expect(out).toBe(
      '<!DOCTYPE html><html><head><title>Home</title><meta charset="utf-8"><style>.x{color:red}</style><script src="/c.js" type="module"></script></head><body>X</body></html>',
    );
  });

  test('wraps a streamed body in <div id="app"> for an id-only mount', async () => {
    expect(await collect(doc({ body: streamOf("X"), mount: "#app" }))).toContain(
      '<body><div id="app">X</div></body>',
    );
  });

  test("emits the mount's tag for a tag#id mount (streamed body)", async () => {
    expect(await collect(doc({ body: streamOf("X"), mount: "main#app" }))).toContain(
      '<body><main id="app">X</main></body>',
    );
  });

  test.each([
    { mount: "a > b" },
    { mount: "[x]" },
    { mount: ":hover" },
    { mount: "" },
    { mount: "#a#b" },
    { mount: "#a[x]" },
    { mount: ".a[x]" },
    { mount: "1div" },
    { mount: "#" },
    { mount: "." },
  ])('throws the mount error for unsupported selector "$mount" in both modes', ({ mount }) => {
    expect(() => doc({ body: "X", mount })).toThrow(
      `[ssr] doc: mount supports tag/#id/.class only, received "${mount}"`,
    );
    expect(() => doc({ body: streamOf("X"), mount })).toThrow(
      `[ssr] doc: mount supports tag/#id/.class only, received "${mount}"`,
    );
  });

  test.each([
    { label: "null", mount: null, expected: "null" },
    { label: "number", mount: 123, expected: "123" },
  ])("throws when mount is not a string ($label) in both modes", ({ mount, expected }) => {
    expect(() => doc({ body: "X", mount } as unknown as DocOptions & { body: string })).toThrow(
      `[ssr] doc: mount supports tag/#id/.class only, received ${expected}`,
    );
    expect(() =>
      doc({ body: streamOf("X"), mount } as unknown as DocOptions & {
        body: ReadableStream<string>;
      }),
    ).toThrow(`[ssr] doc: mount supports tag/#id/.class only, received ${expected}`);
  });

  test("throws when a streamed call omits body", () => {
    expect(() => doc({} as unknown as { body: ReadableStream<string> })).toThrow(
      "[ssr] doc: body is required, received undefined",
    );
  });

  test("errors the document stream when the body stream errors", async () => {
    const body = new ReadableStream<string>({
      start(controller) {
        controller.error(new Error("boom"));
      },
    });
    await expect(collect(doc({ body }))).rejects.toThrow("boom");
  });

  test("cancels the body stream when the document stream is cancelled", async () => {
    const cancelBody = vi.fn(() => {});
    const body = new ReadableStream<string>({ cancel: cancelBody });
    const stream = doc({ body });
    await stream.getReader().cancel("gone");
    expect(cancelBody).toHaveBeenCalledTimes(1);
  });

  test("resolves cleanly when cancelled while parked on an in-flight body read", async () => {
    const body = new ReadableStream<string>({ start() {} }); // never enqueues — every body read parks
    const reader = doc({ body }).getReader();
    await reader.read(); // the document shell
    const parked = reader.read(); // parks the document pull on a body read
    await delay(0); // lets the read-ahead pull settle onto the body read
    await reader.cancel("gone");
    expect((await parked).done).toBe(true);
  });

  test("holds the suffix until staged <Suspense> swaps flush", async () => {
    const node = (
      <div>
        <Suspense fallback={<i>wait</i>}>{() => delay(5).then(() => <b>late</b>)}</Suspense>
      </div>
    );
    const chunks = await collectChunks(doc({ mount: "#app", body: ssr.stream(node) }));
    expect(chunks[chunks.length - 1]!).toBe("</div></body></html>");
    const swapIndex = chunks.findIndex((chunk) => chunk.includes('<template id="hs'));
    expect(swapIndex).toBeGreaterThan(-1);
    expect(swapIndex).toBeLessThan(chunks.length - 1);
  });

  test("propagates backpressure — the body producer stays parked while the document consumer idles", async () => {
    const step = vi.fn(() => Promise.resolve("b")); // each call = the body walk reached that child
    const body = ssr.stream(
      <div>
        {step}
        {step}
        {step}
        {step}
        {step}
        {step}
      </div>,
    );
    const reader = doc({ body }).getReader();
    const first = await reader.read(); // the document shell — pulls the prefix only, not the body walk
    expect(first.value).toContain("<!DOCTYPE html>");
    await delay(25); // a start()-drained body finishes all six getters inside this window
    expect(step.mock.calls.length).toBeLessThanOrEqual(2); // read-ahead bounded by the two queues' high-water marks
    await drainReader(reader); // resume consuming — the document and body advance with the reads
    expect(step).toHaveBeenCalledTimes(6); // draining the document drains (and completes) the body
  });

  test("emits the data payload after the mount wrapper, before </body> (string mode)", () => {
    expect(doc({ body: "X", mount: "#app", head: { title: "T" }, data: { user: "Ada" } })).toBe(
      '<!DOCTYPE html><html><head><title>T</title></head><body><div id="app">X</div><script type="application/json" id="hella-data">{"user":"Ada"}</script></body></html>',
    );
  });

  test("emits nothing when data is omitted", () => {
    expect(doc({ body: "X", mount: "#app" })).toBe(
      '<!DOCTYPE html><html><head></head><body><div id="app">X</div></body></html>',
    );
  });

  test("joins the payload to the suffix in stream mode, before </body></html>", async () => {
    const page = await collect(doc({ body: streamOf("X"), mount: "#app", data: { user: "Ada" } }));
    expect(page).toBe(
      '<!DOCTYPE html><html><head></head><body><div id="app">X</div><script type="application/json" id="hella-data">{"user":"Ada"}</script></body></html>',
    );
    expect(JSON.parse(payloadOf(page))).toEqual({ user: "Ada" });
  });

  test("escapes < in the payload so </script> cannot break out", () => {
    const hostile = "</script><script>alert(1)</script>";
    const page = doc({ body: "X", data: { s: hostile } });
    expect(payloadOf(page)).toBe('{"s":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"}');
    expect(JSON.parse(payloadOf(page))).toEqual({ s: hostile });
  });

  test.each([
    { label: "null", value: null, json: "null" },
    { label: "false", value: false, json: "false" },
    { label: "zero", value: 0, json: "0" },
    { label: "empty string", value: "", json: '""' },
  ])("serializes falsy $label data as a JSON payload", ({ value, json }) => {
    expect(doc({ body: "X", data: value })).toBe(
      `<!DOCTYPE html><html><head></head><body>X<script type="application/json" id="hella-data">${json}</script></body></html>`,
    );
  });

  test.each([
    { label: "circular data", make: circular },
    { label: "function data", make: () => () => 1 },
    { label: "BigInt data", make: () => 1n },
    { label: "symbol data", make: () => Symbol("s") },
  ])("throws the wrapped error for data JSON.stringify cannot serialize ($label)", ({ make }) => {
    expect(() => doc({ body: "X", data: make() })).toThrow(
      "[ssr] doc: data must be JSON-serializable",
    );
    expect(() => doc({ body: streamOf("X"), data: make() })).toThrow(
      "[ssr] doc: data must be JSON-serializable",
    );
  });

  test("emits a collection filled by ssr into <head> end-to-end (string mode)", () => {
    const head = ssr.head();
    const body = ssr(
      <div>
        <title>Collected</title>
        <meta name="description" content="d" />
        <style>{"a{color:red}"}</style>
        <p>x</p>
      </div>,
      { head },
    );
    expect(doc({ body, head, mount: "#app" })).toBe(
      '<!DOCTYPE html><html><head><title>Collected</title><meta name="description" content="d"><style>a{color:red}</style></head><body><div id="app"><div><p>x</p></div></div></body></html>',
    );
  });

  test("omits <style> when an ssr.head() collection hoisted no style tags (both modes)", async () => {
    const head = ssr.head();
    const body = ssr(
      <div>
        <title>Collected</title>
        <p>x</p>
      </div>,
      { head },
    );
    const page =
      '<!DOCTYPE html><html><head><title>Collected</title></head><body><div id="app"><div><p>x</p></div></div></body></html>';
    expect(doc({ body, head, mount: "#app" })).toBe(page);
    expect(await collect(doc({ body: streamOf(body), head, mount: "#app" }))).toBe(page);
  });
});

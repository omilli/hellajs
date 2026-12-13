---
title: Read test-fixture files via import.meta.dirname, never new URL(import.meta.url), under vp test
description: Under vp test's happy-dom client environment, Vite and Vitest rewrite literal new URL(relative, import.meta.url) against self.location (http://localhost:3000/), so node:fs throws ERR_INVALID_URL_SCHEME — resolve fixture paths with join(import.meta.dirname, relative) instead.
tags: [vitest, testing, fixtures, import-meta, happy-dom, module-runner]
confirmed: 2026-12-12
---
# Why

`vite.config.ts` sets `test.environment: "happy-dom"`, so `vp test` transforms test files
in Vitest's `client` environment. Although `import.meta.url` itself is still a `file://`
URL in the module runner, any static `new URL("<literal>", import.meta.url)` call is
rewritten at transform time: Vite's `vite:asset-import-meta-url` plugin converts it to a
root-relative URL against `'' + import.meta.url`, and Vitest's `vitest:normalize-url`
post-plugin replaces `import.meta.url` with `self.location` (`http://localhost:3000/` in
happy-dom). Feeding that `http:` URL to `node:fs` (`readFileSync`, etc.) throws
`TypeError: The URL must be of scheme file` — at module evaluation when called at top
level, failing the suite with 0 tests before any test runs. (Template literals with
`${...}` are similarly rewritten via `import.meta.glob(..., { query: "?url" })` to a
root-relative path that resolves to `file:///...` without the repo prefix.)

`import.meta.dirname` is untouched by those transforms, resolves to the file's real
directory under `vp test`, and is the established in-repo pattern for module-relative
reads (`packages/ui/lib/loadRegistry.ts` anchors `REGISTRY_DIR` with it).

# Evidence

- `vite.config.ts` (`test.environment: "happy-dom"`).
- Transform plugins: Vite's `vite:asset-import-meta-url` (`environment.config.consumer === "client"`)
  and Vitest's `vitest:normalize-url` (`this.environment.name === "client"`, replacing
  `import.meta.url` with `self.location` inside literal `new URL(..., import.meta.url)`).
- Failing probe (2026-12-12): module-scope
  `readFileSync(new URL("../../../../../docs/src/components/ui/accordion.tsx", import.meta.url), "utf8")`
  in `packages/ui/tests/components/accordion/` under `./node_modules/.bin/vp test` transforms
  to `new URL("/docs/src/components/ui/accordion.tsx", '' + self.location  )`
  (`http://localhost:3000/docs/src/components/ui/accordion.tsx`) and aborts suite load with
  `TypeError: The URL must be of scheme file` (0 tests run). Direct `import.meta.url`
  evaluates to `file:///.../packages/ui/tests/...` (indirect `const base = import.meta.url;
  new URL(..., base)` yields a `file://` URL and succeeds, confirming the static transform
  rather than `import.meta.url` is the cause).
- Passing form: `packages/ui/tests/components/accordion/accordion-hydrate.test.tsx` reads
  `join(import.meta.dirname, "../../../../../docs/src/components/ui/accordion.tsx")` —
  `./node_modules/.bin/vp test packages/ui/tests/components/accordion/accordion-hydrate.test.tsx`
  passes 3/3.
- Precedents: `packages/ui/lib/loadRegistry.ts` (`REGISTRY_DIR = join(import.meta.dirname, "..", "registry")`),
  `packages/ui/tests/cli/compile.test.ts`, `main.test.ts`, `registry.test.ts` (all lead
  `vite-plus/test` then `node:fs`/`node:path` and anchor with `import.meta.dirname`),
  `packages/ui/tests/helpers/cli.ts`, and `plugins/rollup/tests/target-option.test.ts`.

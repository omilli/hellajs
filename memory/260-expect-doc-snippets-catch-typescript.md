---
title: Expect doc-snippets to catch a typescript fence carrying JSX only in docs that keep no jsx or tsx block
description: "vp run doc-snippets emits every TS-family fence tag (typescript, ts, tsx, jsx) of a doc into ONE module whose extension is .tsx whenever any block is jsx or tsx and .ts otherwise, so the TS1161 the language-tag rule promises for a typescript fence with JSX fires only in docs with no jsx or tsx block; the gate never sees jsx-without-JSX, jsx-with-TypeScript, or tsx-with-neither, so it is not an enforcement path for fence tags."
tags: [doc-snippets, docs, fences, language-tags, jsx, tsx, typescript, TS1161, emit, lint:structure, guard, blind-spot]
confirmed: 2026-12-15
---

# Why

`guides/docs.md` §Code Examples → Language Tags assigns `typescript` to pure API code, `jsx` to JSX, and `tsx` to TypeScript features with JSX, justifying the split with "a `typescript` fence parses JSX as type assertions (TS1161)". Read as a guard guarantee, that sentence over-promises: whether a mis-tagged `typescript` fence is caught depends on the OTHER fences in the same doc, not on the fence itself.

`scripts/snippets/emit.ts` groups every TS-family tag into one family and writes one module per doc. The module's extension is chosen by `isTsx = familyBlocks.some((b) => b.lang === "tsx" || b.lang === "jsx")`. A doc that keeps even one `jsx` or `tsx` block compiles as `.tsx`, and a `typescript` fence in it may carry `<div>…</div>` with no diagnostic. Only a doc whose blocks are ALL `typescript`/`ts` gets a `.ts` module, where JSX fails with TS1161. Four consequences:

- A sweep retagging `jsx` -> `typescript` by regex cannot rely on `vp run doc-snippets` to flag a block that still contains JSX: in a mixed doc the module stays `.tsx` and the slip passes. The sweep's own scanner is the only check.
- The three wrong-tag shapes a sweep targets (`jsx` without JSX, `jsx` carrying TypeScript, `tsx` with neither) are invisible to the gate in every doc, because all three tags sit in the same `LANGS_TS` family and the emitted text is identical regardless of which of the three the fence wore.
- `lint:structure`'s function-wrapped-attribute detector scopes to `jsx`/`tsx` fences (`JSX_FENCE_RE`) and its css-docs hug/break detectors use `CODE_FENCE_RE` (which includes `typescript`), so a retag moves a block out of the first check and keeps it in the second; neither check validates the tag itself.
- A mechanical check for fence tags must parse each fence under both the plain-TypeScript and the TypeScript+jsx grammars and compare (`scripts/utils/object-literals.ts` `parseAttempts` already owns both attempts); `doc-snippets` cannot be that check.

# Evidence

2026-12-15, read against source in a component worktree at `v2` tip `20694478`:

- `scripts/snippets/emit.ts`: `export const LANGS_TS = new Set(["typescript", "ts", "tsx", "jsx"]);` (line 24); `emitModules` iterates `[["ts", LANGS_TS], ["js", LANGS_JS]]`, `familyBlocks = blocks.filter((b) => langs.has(b.lang))` (line 183); `const isTsx = familyBlocks.some((b) => b.lang === "tsx" || b.lang === "jsx");` (line 201) and `const file = family === "ts" ? \`${outFileBase}${isTsx ? ".tsx" : ".ts"}\` : \`${outFileBase}.js\`;` (line 202). The module body nests every block's statements inside one `export async function __doc()` with a merged doc-wide import union.
- `scripts/doc-snippets.ts`: `const ALL_LANGS = new Set([...LANGS_TS, ...LANGS_JS]);` (line 79) feeds `extractBlocks(doc, ALL_LANGS)` (line 112); its header comment states "Per doc, fenced blocks with lang in {typescript, ts, tsx, jsx} are emitted into ONE `.ts`/`.tsx` module". `collectDocs` walks `packages/*/docs` (`.mdx`) and `docs/src/pages`, so READMEs and `*-comparison.md` files are outside the gate entirely.
- `scripts/doc-structure/check-example-conventions.ts`: `JSX_FENCE_RE = /^```(jsx|tsx)\b/` gates the function-wrapped-attribute finding; `CODE_FENCE_RE = /^```(?:typescript|javascript|ts|tsx|js|jsx)\b/` gates the css-docs single-line-object, dangling-call, and lone-opener findings.
- Observed the same day over the css docs surface: after retagging 60 `jsx` fences to `typescript` and 4 to `tsx`, `node ./scripts/doc-snippets.ts` printed `checked 140 docs, 891 blocks (0 strict, 108 tutorial findings)`, and a supplementary probe found six pre-existing `typescript`/`tsx` fences whose generics (`<T extends …>`, `<V extends …>`) match a naive `<[A-Za-z]` JSX regex, so a tag validator must parse, not regex.

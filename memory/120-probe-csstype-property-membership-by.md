---
title: Probe csstype property membership by grepping index.d.ts, never require()
description: "csstype is a types-only package (no runtime export), so require() always fails; verify whether a CSS property name is valid by grepping node_modules/csstype/index.d.ts for the Property key instead."
tags: [csstype, css, docs, typecheck, doc-examples]
confirmed: 2026-12-15
---

# Why

Doc examples in `@hellajs/css` (and any package styling docs) claim CSS property names that must be real `csstype` `Properties` keys or valid emitted CSS. Two traps meet here: `csstype` ships no runtime export (`index.d.ts` and `index.js.flow` only, `"main": ""`), so `node -e "require('csstype')"` throws `MODULE_NOT_FOUND` from any directory; and the `CSSObject`/`StyleObject` index signatures include `(string & {})` selector keys, so a non-property like `translateY` still *typechecks* while emitting CSS the browser drops (`translateY: '-10px'` emits `translate-y: -10px;`, which is not a CSS declaration; `transform: 'translateY(-10px)'` is). The correct probe is one grep: `rg -n 'translateY\b|^\s*(translate|scale|rotate)\b.*:' node_modules/csstype/index.d.ts` — membership in the `Properties` interface is the ground truth for whether a docs example property name is real.

# Evidence

`ls node_modules/csstype/` and `node_modules/csstype/package.json` (`"main": ""`, `"types": "index.d.ts"`, `"files": ["index.d.ts", "index.js.flow"]`) confirm no `index.js` exists; `node -e "require('csstype')"` throws `MODULE_NOT_FOUND` from both the repo root and `packages/css/`. `rg -n 'rotate\?:|scale\?:|translate\?:' node_modules/csstype/index.d.ts` matches `Property.Rotate`/`Property.Scale`/`Property.Translate` members on `StandardLonghandProperties` (extended by `Properties` via `StandardProperties`) and `StandardLonghandPropertiesHyphen`; `rg -w 'translateY' node_modules/csstype/index.d.ts` exits 1 with no matches. In `packages/css/lib/types.d.ts`, `CSSSelector` includes `(string & {})` and both `CSSObject` and `StyleObject` intersect `CSS.Properties` with `[key in CSSSelector]?: CSSValue`; in `packages/css/lib/internal/emit.ts`, `process()` kebab-cases unknown non-`--` keys via `CAMEL_REGEX` (`style({ translateY: "-10px" })` emits `translate-y: -10px;`), which browsers discard at parse.

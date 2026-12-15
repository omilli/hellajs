---
title: Expect distinct @hellajs/css objects to be able to share a hashed name; registration never detects it
description: "@hellajs/css derives class and keyframes names from a 32-bit DJB2 hash, so two distinct objects can produce one name (style({ padding: 'wxsmyfc' }) and style({ padding: 'pwqojgy' }) both return gsbjtgf) and both rules register under it undetected; never word a doc, comparison page, rule, or JSDoc claim as collision-free, never collide, or impossible by construction."
tags: [css, hash, collision, djb2, docs-accuracy, keyframes, style]
confirmed: 2026-12-15
---
# Why

`style()` class segments and `keyframes()` names are the base-26 re-encoding of a 32-bit hash of the canonicalized object. A 32-bit hash is not injective over strings, so distinct objects can land on one name (the birthday bound puts an even chance at tens of thousands of distinct objects). The registration path never compares a registering object against an existing same-name entry, so both rules coexist and the later declaration wins by cascade order. The practical risk at UI scale is nil, but any wording that says the names cannot collide overclaims the implementation. The accurate wording keeps the reader's takeaway and drops the absolute: the name is derived from the content, so no hand-picked name clashes.

# Evidence

- `packages/css/lib/internal/shared.ts` `hash()`: DJB2 (`h = 5381; h = (h * 33) ^ str.charCodeAt(--i)`), narrowed with `h >>> 0` to 32 bits, then re-encoded as bijective base-26. Its JSDoc claims injectivity "on the unsigned 32-bit domain" only: distinct 32-bit values encode distinctly; distinct input strings are not guaranteed distinct hashes.
- `packages/css/lib/internal/identity.ts` `scopedClassName` builds the class as `hash(stringify(obj))`; `packages/css/lib/keyframes.ts` `keyframesRule` builds the name as `kf-${hash(stringify(steps))}`. Neither compares against existing registrations, and `packages/css/lib/internal/sheet.ts` keys `indexMap` by rule text, so two same-class rules with different declarations both register.
- Repro against the built package from the repo root, verified 2026-12-15: `node --input-type=module -e "import { style, cssText, resetCss } from '@hellajs/css'; resetCss(); const a = style({ padding: 'wxsmyfc' }); const b = style({ padding: 'pwqojgy' }); console.log(a === b, JSON.stringify(cssText()));"` prints `true` and `".gsbjtgf {\n  padding: wxsmyfc;\n}\n\n.gsbjtgf {\n  padding: pwqojgy;\n}"`.
- Equal content sharing one name is the true, tested half of the contract: `packages/css/tests/keyframes.test.ts` "repeat call with a structurally equal object returns the same name and injects one rule".

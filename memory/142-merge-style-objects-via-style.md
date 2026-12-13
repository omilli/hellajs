---
title: Merge style objects via style([base, override]); no base/override overload and no mergeStyles export
description: Deep-merging style objects is a first-class documented feature in vanilla-extract and Panda (factory and recipe-override use cases) while Emotion, styled-components, and Stitches compose classes instead; HellaJS keeps the capability behind an array in style()'s first slot, removing the ambiguous style(base, override) overload and adding no new export.
tags: [css, style, composition, api-design, competitors]
confirmed: 2026-12-13
---
# Why

Records the chosen door for deep-merging style objects, `style([base, override], options?)`, and the two rejected shapes, the `style(base, override, options?)` overload and a standalone `mergeStyles` export, together with the competitor evidence that keeps the capability at all. A later reader should neither re-litigate the removal nor re-derive the research: stitches.dev answers 503, styled-components' site is unreachable from the agent sandbox, and the unauthenticated GitHub API budget is finite.

Also records the transferable lesson: zero first-party call sites is not evidence that a public capability is unneeded. Competitor documentation is the decisive check before recommending removal; the in-repo signal alone pointed at "remove" and the external evidence reversed it.

# Evidence

Competitor docs, read from each repo's default branch via raw.githubusercontent.com:

- vanilla-extract `site/docs/api/style.mdx`, section "Style merging": "When passing an array of style objects they will be deep merged into a single class. This is useful when creating utilities to help construct consistent styles", shown with a `responsiveStyle()` factory. "Style composition" is the separate class-name-array form.
- Panda CSS `website/content/docs/styling/merging-styles.mdx` (default branch `v2`), page "Merging Styles": `css(style1, style2)`; "Merging cva + css styles" via `css(buttonStyles.raw({ ... }), overrideStyles)`; `css.raw` objects spread inside nested selectors.
- Emotion `docs/composition.mdx` and `docs/object-styles.mdx`: composition is `css={[danger, base]}` class arrays; object arrays are CSS fallback values (`background: ['red', 'linear-gradient(...)']`). No object merge.
- styled-components `packages/styled-components/CHANGELOG.md`: extension wraps `styled(Component)`, the base CSS is duplicated, and `:where()` zero-specificity wrapping makes the extension win regardless of injection order. No object merge.
- Stitches `packages/core/src/features/css.js` (`css` function): every object argument becomes its own composer (`internals.composers.add(createComposer(arg, ...))`), i.e. class composition. The docs site is offline, so "documented" was not assessable.

In-repo facts (`packages/css`):

- Zero first-party runtime call sites of the old overload (or the array form) across `packages/*/lib`, `plugins/` runtime modules, `examples/`, `docs/src`, headless, and the ui registry (the only non-css callers were two test fixtures in `plugins/astro/tests/frontmatter.test.ts`, retargeted to `style([base, ...])`). `mergeStyles` stays module-private in `packages/css/lib/style.ts`, called only through `resolveStyle` by `style()` and `removeStyle()`; `cva` (`packages/css/lib/cva.ts`) never touches it.
- `isPlainObject([])` is false (`packages/core/lib/internal/utils.ts`, `isPlainObject`: an array prototype fails the check; re-exported via `packages/css/lib/internal/core.ts`) and `StyleObject` in `packages/css/lib/types.d.ts` has no array shape, so `style([a, b])` threw at runtime and failed typecheck before the array overload existed: the array slot carried no prior meaning.
- `isOptionBag` in `packages/css/lib/style.ts` existed only because slot two could be either an options object or an override. With the array in slot one, slot two is always the options object on the array and single-object overloads (and the style object on the positional-label overload), and `isOptionBag` is gone. `style('label', base, override)` was never a valid call (nor is `style('label', [base, override])`): the positional label and the merge are mutually exclusive in slot one.
- `cva` `base?: StyleObject | string` (`packages/css/lib/types.d.ts`) passes strings through verbatim (`packages/css/lib/cva.ts`, the `isString(base)` branch), so the recipe-plus-override case is `cva({ base: style([defaults, overrides]) })` with no cva change.

Decision:

- The third `style` overload is `style(objs: readonly StyleObject[], options?: StyleOptions): string` (`packages/css/lib/style.ts`): one or more plain style objects deep-merged left to right by module-private `mergeStyles` (later wins, nested plain objects recurse, arrays and scalars replace). An empty array throws `[css] style: expected at least one style object`; a non-object element (a class string, `null`) throws `[css] style: expected a CSS object, received ...`. Class strings are excluded on purpose: composing existing classes is `cx`, and `style()` returns exactly one class. `removeStyle(objs: readonly StyleObject[], options?: StyleOptions): void` (`packages/css/lib/removeStyle.ts`) mirrors it through `resolveStyle`. Pinned by `packages/css/tests/style-merge.test.ts`.
- The `style(base, override, options?)` overload and its `removeStyle` mirror were removed in a semver-major (`BREAKING CHANGE:` footer, no deprecation shim; commit `65dbc0b8`). A standalone `mergeStyles` export was rejected (`packages/css/lib/index.ts` does not export it): the array form adds no barrel entry, no reference page, and no function-count edits, and matches vanilla-extract's call shape; a self-documenting name was its only advantage.
- The documented use cases are not variants (those belong to `cx` base + modifier, or to `cva`): style-utility factories whose returned object is merged into one class, and a recipe base merged with overrides (`packages/css/docs/api/style.mdx`, `packages/css/docs/concepts/styling.mdx`, `.agents/skills/css-best-practices/rules/style-merge-arrays.md`).
- Known trade-off: Emotion arrays compose classes (two rules) while vanilla-extract arrays deep-merge objects (one rule), so the docs state the deep-merge semantics and class-string rejection explicitly (`packages/css/docs/api/style.mdx`, `packages/css/docs/api/removestyle.mdx`, `packages/css/docs/concepts/styling.mdx`).

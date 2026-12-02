<scripts-instructions>

  Build tooling and CI automation. These scripts bundle, test, lint, and release the nine packages. They run under bare `node` in dev and CI (canonical invocation `vp run <name>` — in agent shells that is `./node_modules/.bin/vp`, bare `vp` is not on PATH), are authored in TS (one concern per file, shared utils), and follow `guides/scripts.md`.

  ## Scripts (CLI entries under `scripts/`)

  | Script | What it does |
  |---|---|
  | `bundle.ts` | Thin entry (55 lines): parse args → call `bundle/orchestrate.ts` → report. Flags: `[package]`, `--size-mode` (minified bundle variant only), `--clean` (purge dist + cache first). Callers pass `--quiet` but bundle does not read it. |
  | `coverage.ts` | bundle, then `vp test --coverage` — no lint; `vp run lint` is its own gate. Coverage instruments the entry-graph per-module dist artifacts (`packages/*/dist/*.js` + `dist/internal/*.js` + `dist/utils/*.js`), the ui registry minus `cn.js`/`tokens*.js`, and `plugins/**/*.mjs` via include flags (`bundle.js`/`*.min.js` excluded — `bundle.js` is verified by each package's `tests/bundle.test.ts` smoke test, not measured), reporting through vitest's stock text reporter (uncovered-line numbers included — they reference the dist files, near-verbatim lib copies; `reportOnFailure` keeps the table on red runs; `--coverage` must precede the `--coverage.*` flags on the command line or they are silently ignored). With `[package|plugin]`: tests scope to it and the includes narrow to the workspace (`packages/<p>/dist/**`; ui adds the registry minus cn/tokens; `plugins/<p>/**/*.mjs` — plugins have no dist), so the stock table scopes itself and `All files` is vitest's count-weighted total over the scope (sibling dists loaded by test helpers stay uninstrumented — `plugins/astro` tests import `@hellajs/core`'s dist, so the bundle stage runs for plugins too). Plugin scope resolves via `isValidPlugin` after `isValidPackage`; plugins without suites (`vite`/`rollup`) fail the tests-dir check. CI runs coverage + lint, both unscoped (the badge step greps the `All files` row's `% Stmts` field from the stock text format). Unscoped runs continue into `e2e.ts` as a subprocess after the vitest run (`timeout: 0` — the 120s default cannot hold eight browser suites; requires system Chrome); scoped runs never execute e2e. |
  | `bench.ts` | Thin entry: parse args (`--runs`, `--throttle`, `--label`, `--ops`, `--headed`) → build + stage → serve → drive → report. Playwright + system Chrome macro-benchmark over `examples/bench`; appends self-describing entries to `.bench/results.md`. |
  | `e2e.ts` | Thin entry: parse `[example]`/`--headed` → bundle → per-example install-if-missing → root `node_modules/.bin/playwright test` with cwd = example → summary/exit. Also fired by unscoped `coverage.ts`. |
  | `clean.ts` | Remove `dist/` + `.build-cache/` per package. `vp run clean [package]` scopes to one workspace. |
  | `release.ts` | Update `@hellajs/core` peer deps + `hellajs-compiler` deps across packages, commit (`--no-verify`), then `changeset publish`. Run via `vp run release` (the npm script bundles first). |
  | `type-visibility.ts` | Guard (`vp run visibility`): fail if any `lib/types*.d.ts` that is wholesale re-exported (`export type * from "./types[…]"`) contains `@internal`-tagged types — those would leak as public. No package scoping; scans every package. |
  | `dead-exports.ts` | Guard (`vp run dead-exports`): fail if any exported `function`/`const`/`let`/`class` across packages and plugins has zero value-position references across all source, tests, and docs. No package scoping; type-only exports out of scope. |
  | `jsdoc-params.ts` | Guard (`vp run jsdoc-params`): fail if any `function` declaration's JSDoc carries a `@param` tag whose name does not match an actual parameter (catches the `@param boundaryElement` vs `currentBoundary` drift that `vp lint` misses). No package scoping; arrow-function `const`s, class methods, and destructuring params out of scope (conservative skip). |
  | `doc-structure.ts` | Thin entry (`vp run lint:structure`): `runDocStructureChecks()` → print each finding (`<relpath> — <message>`) → exit 0 on `Docs structure clean (<N> mdx files, 8 checks)`, 1 on `<N> structure finding(s)`. The eight checks — fence parity, tutorial Complete-Code parity, anchor resolution, wrapper validity, nav/index registration, example conventions, table delimiter parity, object-literal break — and their corpora live in `scripts/doc-structure/` (§Doc-structure pipeline). No package scoping; scans every package, example, and site page. |
  | `doc-snippets.ts` | Audit tool (`vp run doc-snippets` — informational, not composed into guards): typechecks package-doc + site-page code blocks. Per-doc emission: fenced ts/tsx/jsx blocks → one `.tsx` module (doc-wide import union hoisted + merged; blocks nested `{ }` scopes inside an async IIFE — chaining legal, same-name reuse shadows), js-tagged blocks → sibling `.js` module parsed with `checkJs: false`. Skips ❌ blocks, exercise-blank blocks, signature-only blocks, and blocks importing externals. Two-pass tsc (`jsx: preserve`, `@hellajs/*` path mappings): grammar-error files quarantined via config exclude, then semantics. Relative-specifier TS2307 exempted (notional doc-internal modules). Diagnostics carry `// AUDITSRC` breadcrumbs (mdx line). Strict tier (package docs + site pages) gates exit; tutorials report only. Writes gitignored `.doc-snippets/` into a per-run `run-<pid>-<suffix>/` scratch dir — stale dead-run dirs are pruned at start (live-pid probe), so concurrent runs can never wipe each other's corpus. |
  | `docs-ui.ts` | Thin entry (`vp run docs-ui [entry ...]`): regenerates the docs ui section's generated sources — two display dirs + the live component set, all byte-exact public `addComponent` output. Component names come from the registry `files` discriminator (entries with a top-level `files` key — excludes `theme`/`cn`); no args = all 59, pruning the two variant dirs and `docs/src/components/ui` before generating; named args validate against that set (exit 1 + valid-name list) and overwrite only those files (plus `tokens.ts`). Display dirs: public `addComponent` per entry × variant (css-jsx, tailwind-jsx) in a gitignored scratch project (`docs/.tmp/docs-ui`, peers manifest so `checkPeers` passes; removed on exit, failure or not), copying each entry's own canonical file to `docs/src/ui-install/<variant>/` (dependency files ignored). Live set: one css-jsx `addComponent` call over the full name list (dependencies resolve once, `checkPeers` once), copying every `<name>.tsx` + `tokens.ts` to `docs/src/components/ui/` (60 files; byte-exact `add` output — never hand-edited). Requires `packages/ui/dist` (`vp run bundle ui` first). |
  | `doc-links.ts` | Guard (`vp run doc-links`), two checks. Export-name: fail if a doc link's display name is not a barrel export of its target package — catches `streamSsr` vs `ssr` rename drift that `vp lint` misses. Recognizes `/reference/<pkg>/<slug>` (`.mdx`), the flat headless section (`/headless/<slug>` → the `headless` barrel), and `/@hellajs/<pkg>` (JSDoc); skips non-identifier display names, package-root links (incl. the `/headless` section root), and `#`-anchor member links (conservative skip). Page-existence: fail if an internal site URL (`/learn`, `/ui`, `/headless`, `/reference`, `/plugins`, plus the retired `/components` as a tripwire — a stale `/components/…` link resolves to no page and fails loudly; markdown link or `href`) matches no `.mdx`/`.astro` under `docs/src/pages/` (an `index` page serves its directory URL; anchors/queries stripped) — catches renamed-page, wrong-slug, and dropped-wrapper link rot. No package scoping; scans every package's `docs/` + `lib/`, every plugin's `src/`, `docs/src/pages/`, and each example's `tutorial.mdx`. |
  | `em-dash.ts` | Guard (`vp run em-dash`): fail if any user-facing file contains an em/en dash or its HTML entity (`—`, `–`, `&mdash;`, `&ndash;`, `&#8212;`, `&#8213;`, `&#x2014;`, `&#x2013;`), fences included (tutorial code comments are user-visible). Reports `{relpath}:{line}` per hit. Allowlist-include scan (no package scoping): root + site READMEs, `packages/{pkg}/docs/**/*.mdx` + `README.md` + `CHANGELOG.md` + `{pkg}-comparison.md`, `plugins/{p}/README.md`, `examples/*/tutorial.mdx`, `docs/src/pages/**/*.mdx`, `.changeset/*.md`. Agent-only files (AGENTS.md, guides, memory, plans, source) exempt; rewrite conventions in `guides/docs.md` §Typography. |
  | `skills-build.ts` | Compiler + validator (`vp run skills-build [skill]`, imports shared `snippets/blocks.ts`): every `.agents/skills/*-best-practices/` dir with a `rules/` folder is validated — SKILL.md frontmatter (name == folder, lowercase-hyphen, <= 64; description <= 1024), metadata.json keys (`version`/`organization`/`date`/`abstract`), `rules/_sections.md` table (`\| prefix \| title \| impact \| description \|` header, unique prefixes, >= 1 row), per non-`_` rule file (frontmatter keys + impact enum, exactly one H2 == title, >= 1 ts/tsx/jsx fence, Reference lines with backticked in-repo paths that resolve) — then compiled into a deterministic `AGENTS.md` (header, impact legend, TOC with numeric n.m ids and filename-stem rule ids, rules inlined verbatim under `### n.m` headings + Impact line). Idempotent (sorted, no timestamps); `rules/` is the source of truth. `[skill]` scopes to one corpus dir; zero corpus exits 0 ("no skills found"). Exports `listSkills`/`loadSkill`/`validateSkill`/`compileSkill` for skills-check's freshness gate. |
  | `skills-check.ts` | Guard (`vp run skills-check`, composed into `lint:guards`; imports shared `snippets/*` + `utils/object-literals.ts` + `skills-build.ts` exports): freshness — recompiles each skill's `AGENTS.md`, byte-compares against the committed artifact, mismatch exits 1 ("stale compiled artifact; run vp run skills-build"); object-literal break — the same AST check `doc-structure.ts` runs over docs, over every `.agents/skills/<skill>/SKILL.md` (first-party included) and every rule file, Incorrect examples included; typecheck — per rule file emits one module (ts/tsx/jsx fences, `// RULESRC <skill>/<rule-file>:<line>` breadcrumbs) into `.skills-snippets/run-<pid>-<suffix>/` (per-run scratch dir, dead runs pruned at start — same lifecycle as doc-snippets) and compiles via the shared pipeline. Skips (marking, not fixing): blocks under an `**Incorrect` bold label (intentionally wrong — the label-position discriminator from `snippets/blocks.ts`), ❌-marked blocks, signature-only blocks, external bare-specifier imports, `rules/_*` files entirely. Strict: any finding exits 1; zero corpus exits 0. |

  The arg-taking entries parse argv through `utils/args.ts` `parseArgs(process.argv.slice(2))` → `{ positionals, flags }`: the first positional is the package/scope name (`e2e` an example, `docs-ui` one or more component names, `skills-build` a skill dir), `flags` the `--flag` booleans and `--key=value` options verbatim. Each validates the name before any work (`isValidPackage`; `coverage` additionally resolves plugins via `isValidPlugin`; `bundle` through `getPackageInfo`; `e2e`/`skills-build`/`docs-ui` against their own registries). `bench.ts` keeps its validating `--key=value` parser (per-key range checks), not the shared split.

  ## Shared utils (`scripts/utils/`, all `.ts`)

  | File | Exports |
  |---|---|
  | `index.ts` | `export *` barrel — the single import path scripts use |
  | `logger.ts` | `logger.{info,success,warn,error}` (emoji-prefixed console wrappers); `Logger` |
  | `exec.ts` | `execCommand` (capture), `execCommandInherited` (passthrough); `ExecOptions`, `ExecResult` |
  | `fs.ts` | `fileExists`, `fileExistsSync`, `ensureDir`, `ensureDirSync`, `readJson`, `readJsonSync`, `writeJson`, `writeJsonSync`, `scanDirRecursive`, `walkFiles(dir, exts?, { exclude })`; async pipelines call the async helpers, synchronous guards and tools call the `*Sync` twins (a bare `fileExists(p)` test reads a Promise as always-true), and `walkFiles` is the single recursive file collector (`node_modules`/`dist` excluded by default) |
  | `paths.ts` | `projectRoot`, `packagesDir`, `pluginsDir`, `testsDir`, `scriptsDir`, `changesetDir`, `getPackagePath`, `getPackagePaths` |
  | `packages.ts` | `getAllPackages`, `getPackageDirectories`, `getPluginDirectories`, `getWorkspaceDirectories`, `getPackagesWithChangesets`; `PackageEntry` |
  | `package-info.ts` | `getPackageInfo`, `isValidPackage`, `isValidPlugin`; `PackageInfo` |
  | `args.ts` | `parseArgs(argv): { positionals, flags }` (positionals = the non-`--` args in order; flags = `--flag` / `--key=value` verbatim) |
  | `object-literals.ts` | `prepareCode(code, lang)`, `parseFence(code, lang)`, `findUnbrokenLiterals(code, lang)`, `findUnbrokenLiteralsInBlocks(blocks)`; `OBJECT_LITERAL_LANGS` (JS/TS tags + `astro`), `CodeBlock`, `UnbrokenLiteral` — AST scan (`@babel/parser`) for object literals, type literals, and interface bodies with 2+ members not broken one member per line. Fences are prepared before parsing without moving any token (astro keeps its frontmatter; the empty block comment of an exercise blank becomes `null`; a statement-level JSX closer followed by another element gets a trailing `;` because Babel applies no ASI before `<`), then the tag's plugins are tried with the TS+JSX superset as fallback — a `jsx` tag carrying TypeScript throws under jsx-only plugins even with `errorRecovery`, and a swallowed parse failure reads as "no findings". Only pseudo-syntax or bare-member fragments stay unparseable (callers treat null as unchecked). Consumers pair it with `snippets/blocks.ts` `extractBlocks` |

  `projectRoot = path.resolve(process.cwd())` — scripts assume cwd is the repo root (npm scripts guarantee this).

  ## Bundle pipeline (`scripts/bundle/`, one concern per file)

  Entry `bundle.ts` → `orchestrate.ts::buildSinglePackageEntry` (retry up to `BUILD_CONFIG.maxRetries`):

  ```
  buildSinglePackageEntry(packageName, cwd)
    ├─ getPackageInfo(packageName)                  // utils/package-info.ts
    ├─ if --clean: cleanBuildDir(distDir) + cleanCache(cacheDir)
    ├─ isCacheValid(dir, cacheDir) && distExists?   → return cached
    ├─ cleanBuildDir(distDir)
    ├─ buildBundle(packageInfo, cwd, bundleMode)    // esbuild lib/index.ts → bundle.js (+ bundle.min.js via terser)
    ├─ buildIndividualModules(packageInfo, cwd)     // esbuild per lib/**/*.ts → dist/**, .js imports fixed (+ .min.js); .tsx packages add the ast-target dist/ssr mirror via buildSsrModules
    ├─ buildDeclarations(packageInfo, cwd)          // node_modules/.bin/tsc --emitDeclarationOnly
    ├─ copyDeclarationFiles(packageInfo)            // lib/**/*.d.ts → dist/
    ├─ compileRegistry(packageInfo)                 // ui only: registry → dist/registry (+ .d.ts)
    ├─ validateBuildArtifacts(dir)                  // non-empty bundle.js + index.d.ts + sourcemaps
    ├─ calculateMetrics(packageInfo, metrics)       // → dist/sizes.json
    └─ updateCache(dir, cacheDir, metrics)          // → .build-cache/build-cache.json
  ```

  Parallel orchestration: `buildPackagesParallel` respects `derivePackageGraph()` (Kahn topological sort over `@hellajs/*` deps declared in each `packages/*/package.json`), runs up to `maxParallel` (min CPUs, 4) concurrently, and aborts if `core` fails (every other package depends on it).

  ### Module layout

  | File | Concern |
  |---|---|
  | `bundle.ts` | Thin entry: args → orchestrate → report → exit |
  | `bundle/config.ts` | `BUILD_CONFIG`, `VARIANTS`, `BuildResult`/`BuildSummary`/`PackageGraph`/`BuildMetrics` types, `derivePackageGraph()` |
  | `bundle/orchestrate.ts` | `buildSinglePackageEntry` (retry), `buildPackagesParallel` (dependency-aware), `buildAllPackagesFromOrder`, `reportSummary`/`reportSingleResult` (print the outcome and return the exit code; `bundle.ts` performs the exit) |
  | `bundle/esbuild-build.ts` | `buildBundle` + `buildIndividualModules` + inline minified-path rewriting; per-module import-extension fixup shared from `ssr-build.ts` |
  | `bundle/ssr-build.ts` | `buildSsrModules` (ast-target per-module `dist/ssr/**` emission for `.tsx` packages, regular variant only) + `fixRelativeImports` (the shared extension fixup) |
  | `bundle/optimize.ts` | `applyTerser` (node_modules/.bin/terser) + `fixMinifiedImports` (4-pass regex) |
  | `bundle/declarations.ts` | `buildDeclarations` (node_modules/.bin/tsc) + `copyDeclarationFiles` |
  | `bundle/registry.ts` | `compileRegistry` (ui-only): canonical registry files per style spliced with their conventional style module through the vite-mirror engine transform via `applyStyleVariant` → `dist/registry/<name>/{css,tailwind}`, verbatim theme/cn copies, shared dep modules alongside tailwind output (canonical-carrying component deps skipped: self-contained, compiled at their own dist paths), `.d.ts` via tsc over staged generated sources (the splice typecheck gate; also the canonicals' only typecheck). |
  | `bundle/cache.ts` | `calculateFileHash` + `calculatePipelineFingerprint` + `isCacheValid` + `cleanCache` + `updateCache`. Hash set: package.json + tsconfig + `lib/**` + `registry/**` (every source dir a build step reads must join — untracked packages have constant git status, so only hash-set membership invalidates), PLUS a `pipelineHash` digest over the pipeline's own sources (`scripts/bundle.ts`, `scripts/bundle/**`, `scripts/utils/**`, `plugins/compiler` entry + `src/**`) — a pipeline edit invalidates every package cache, so a transform change (the `target: "dom"` switch shipped stale AST dist three times over) can never hide behind a "valid" cache. |
  | `bundle/validate.ts` | `validateBuildArtifacts` |
  | `bundle/metrics.ts` | `calculateFileMetrics` + `calculateMetrics` → `dist/sizes.json` |

  ## Known fragile point

  - **Minified-import rewriting is regex on built JS**, duplicated in `optimize.ts::fixMinifiedImports` (4 passes: `from "…"` and `import(…)` for extension-adding and `.js`→`.min.js`) and inline in `esbuild-build.ts::buildBundle`/`buildIndividualModules`. Breaks silently if esbuild's output format changes. Target: emit correct extensions directly via esbuild `--out-extension` / `--entry-names` and delete the regex.

  ## Bench pipeline (`scripts/bench/`, one concern per file)

  Entry `bench.ts` → `build.ts` (rebuild all packages + the example variant, stage into `.bench/current/`) → `serve.ts` (static server on an ephemeral port) → `driver.ts` (Playwright, system Chrome, CDP CPU throttle) → `report.ts` (stdout + append-only `.bench/results.md`). The tool never mutates git state; the only git it runs is the read-only sha/dirty descriptor that labels each entry. Manual A/B protocol: `git checkout <ref>` → `vp run bench` → checkout feature → `vp run bench` → read `.bench/results.md`.

  | File | Concern |
  |---|---|
  | `bench.ts` | Thin entry: args → build → serve → drive → report → exit |
  | `bench/build.ts` | `vp run bundle` (all packages — examples bundle against `dist/`, which is gitignored and survives checkouts) + variant build (`jsx`) + staging into `.bench/current/` |
  | `bench/serve.ts` | `node:http` server on an ephemeral port; `/<label>/` → `index.html`, other paths → files under `.bench/` |
  | `bench/ops.ts` | The 8 op definitions: setup clicks, pre-click capture, measured click, in-page end-state predicate |
  | `bench/driver.ts` | Playwright driver: capture-phase click listener (t0), rAF predicate poll (t1), 30s watchdog, CDP throttle, warmup + measured runs |
  | `bench/report.ts` | Env header + per-op median/mean table to stdout; append-only self-describing entry to `.bench/results.md` (only after every op verified) |

  ## Shared snippet pipeline (`scripts/snippets/`, one concern per file)

  The markdown-fence extraction, module emission, and tsc driver shared by `doc-snippets.ts` (audit) and `skills-check.ts` (guard) — ported verbatim out of `doc-snippets.ts`; skip policy, corpus roots, and diagnostic exemptions stay with each consumer. No CLI entry.

  | File | Concern |
  |---|---|
  | `snippets/blocks.ts` | `extractBlocks(file, langs)`: fenced-block collection (source path, 1-based line, lang, text) + label context — the nearest preceding `**Incorrect`/`**Correct` bold label line outside any fence (the skills Incorrect-skip discriminator) |
  | `snippets/emit.ts` | `emitModules(blocks, outFileBase, breadcrumb)`: import-union hoisting + merge (`splitImports`/`EXTERNAL_IMPORT_RE`), per-block `{ }` scopes inside an async IIFE (ambient declarations hoist), defensive `;` after statement-ending JSX/template closers (backtick parity), `isExecutableBlock` signature-only classification; ts/js family split |
  | `snippets/tsc.ts` | `writeTsconfig` (extends `tsconfig.base.json`, `jsx: preserve`, `@hellajs/*` path mappings), raw `spawnSync` `runTsc` (tsc exits 2 on findings — captured, not rejected), `parseDiagnostics`, `typecheckDir` two-pass grammar quarantine |

  ## Doc-structure pipeline (`scripts/doc-structure/`, one concern per file)

  The eight docs-structure checks behind `doc-structure.ts`, one check per file; corpus collection, the shared file read, and the regexes two or more checks read live beside them. No CLI entry. Placement rule: a symbol read by one check moves with it; read by two or more moves to `corpus.ts` (paths, `readFileOrNull`) or `markdown.ts` (regexes).

  | File | Concern |
  |---|---|
  | `doc-structure.ts` | Thin entry: `runDocStructureChecks()` → report → exit 0/1 |
  | `doc-structure/index.ts` | `runDocStructureChecks(): { findings, corpusSize }` — collects the mdx corpus once, spreads the eight checks in reporting order (the anchor check collects its own); carries the guard's eight-check overview JSDoc |
  | `doc-structure/finding.ts` | `Finding { file, message }` |
  | `doc-structure/corpus.ts` | Path constants (`docsPagesDir`, `demosDir`, `examplesDir`, `navFile`; private `guidesDir`), `readFileOrNull` (null on read failure, so the entry's try/catch stays the only one), `collectMdxCorpus` (package docs + `examples/*/tutorial.mdx` + `docs/src/pages`), `collectObjectLiteralCorpus` (root/site READMEs, package `README.md` + `{pkg}-comparison.md`, plugin READMEs, `guides/*.md`) |
  | `doc-structure/markdown.ts` | The regexes two or more checks read: `FENCE_RE`, `PACKAGE_DOC_IMPORT_RE` |
  | `doc-structure/check-fence-parity.ts` | Check 1 `checkFenceParity(corpus)`: every mdx in packages/docs, examples' `tutorial.mdx`, `docs/src/pages` has an even top-level fence count |
  | `doc-structure/check-tutorial-parity.ts` | Check 2 `checkTutorialParity()`: `### src/...` blocks byte-match the real files; undocumented real files flagged; `vite-env.d.ts` exempt; single-file apps — no src headings, exactly one src file — fall back to the Complete-Code section's lone fence, which must byte-match that file |
  | `doc-structure/check-anchors.ts` | Check 3 `checkAnchors()`: site `#`-fragments resolve against the target page's heading-derived slugs — thin wrappers contribute their imported package docs' headings, one alias hop (`ALIAS_DIRS`) |
  | `doc-structure/check-wrappers.ts` | Check 4 `checkWrappers()`: frontmatter `title`/`description`/`layout` everywhere; import-rendering wrappers carry only imports, component tags, and `<hr />` dividers; site-authored content pages and `index.mdx` enumeration pages exempt |
  | `doc-structure/check-registration.ts` | Check 5 `checkRegistration()`: every learn/reference/plugins/headless/ui page appears in `docs/src/nav.ts` and every nav entry has a page; headless/ui slugs sit flat under the section root; learn content pages also appear in `learn/index.mdx` / `learn/patterns/index.mdx` |
  | `doc-structure/check-example-conventions.ts` | Check 6 `checkExampleConventions(corpus)` (user-facing mdx only): `children??: unknown` prop types banned, `<summary>Internal Mechanics</summary>` details blocks banned, `<span>⚠️</span>`/`<span>ℹ️</span>` alert icon spans banned, `> ⚠️` blockquote markers banned, function-wrapped `class`/`style`/`title`/`href`/`id` attributes inside jsx/tsx fences banned, single-line `css()`/`style()` object arguments banned — multiline required; in `packages/css/docs` styling calls never dangle and object literals never open on their own line — the object argument's opening brace hugs the call line (`style({`, `style('card', {`, `}, {` join); real source (tests, example `src/`) follows the formatter (sole-arg hug, multi-arg one-per-line) and Complete-Code tutorial fences mirror their files; JSX is the only example syntax, the rule stays audit-enforced |
  | `doc-structure/check-table-parity.ts` | Check 7 `checkTableParity(corpus)`: outside code fences, a header row starting with \| whose next line is a delimiter row must match its cell count; escaped \| honored — GFM refuses the table otherwise |
  | `doc-structure/check-object-literals.ts` | Check 8 `checkObjectLiterals(corpus)`: object literals, type literals, and interface bodies with two or more members in ts/tsx/js/jsx fences must break one member per line — AST-accurate via `utils/object-literals.ts` + `snippets/blocks.ts`; corpus = the mdx corpus + `collectObjectLiteralCorpus` + the site demos under `docs/src/demos/`; skill fences belong to `skills-check.ts` |

  Adding a check: a new `check-<name>.ts` exporting `checkX(…): Finding[]`, spread into `index.ts` in reporting order; the entry's success line hard-codes the count (`8 checks`) — bump it with the row above.

  ## Testing

  Scripts have no dedicated tests. Each entry guards execution with `if (process.argv[1] === import.meta.filename)`, so importing a script (e.g. from a test) does not run it. Coverage instruments `dist/` (the package bundles), not the scripts — script correctness is validated by the coverage gate.
</scripts-instructions>

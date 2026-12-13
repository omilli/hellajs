---
title: ui docs keep npx-primary with commented bunx alternatives; sweeps treat them as survivors
description: "The `# bunx @hellajs/ui ...` commented lines (and the `# Bun` runner row) in ui docs/README are intentional npx-primary mirrors of InstallSection's commandCode survivor — do not clean them up; bun-sweep DoDs expect them."
tags: [ui, docs, npx, bunx, sweeps, install-conventions]
confirmed: 2026-12-12
---
# Why

The user-decided CLI convention (2026-10-16): docs invocations are npx-primary, with Bun named only as an explicit commented alternative mirroring `docs/src/components/InstallSection.astro`'s `commandCode` (`npx ...` / `# bunx ...` / `# pnpm dlx ...`). bun-sweep DoDs exclude `bunx @hellajs/ui` and `# bunx` from residue wholesale. A future pass that greps `bunx @hellajs` and deletes the commented lines as "leftover bun" would be destroying sanctioned content and diverging from the InstallSection convention; registry token headers (`npx @hellajs/ui add theme`) are the npx-primary form, not alternatives.

# Evidence

Verified via `rg -n 'bunx' packages/ui docs/src/components/InstallSection.astro`:

- `docs/src/components/InstallSection.astro` (`commandCode`): `npx @hellajs/ui add ${entry}` with `# bunx @hellajs/ui add ${entry}` and `# pnpm dlx @hellajs/ui add ${entry}`.
- `packages/ui/docs/concepts/installation.mdx`: 4 `bunx @hellajs/ui` lines (`# bunx @hellajs/ui init`, `# bunx @hellajs/ui add button`, `# Bun` + `bunx @hellajs/ui add dialog` runner row, `# bunx @hellajs/ui add theme`).
- `packages/ui/docs/index.mdx`: 2 lines (`# bunx @hellajs/ui init`, `# bunx @hellajs/ui add button`).
- `packages/ui/docs/concepts/theming.mdx`: 1 line (`# bunx @hellajs/ui init --theme-mode dark`).
- `packages/ui/README.md`: 1 line (`# bunx @hellajs/ui init`).
- `packages/ui/registry/theme/tokens.ts` and `packages/ui/registry/theme/tokens.dark.ts`: JSDoc headers use the npx-primary form (`npx @hellajs/ui add theme`).

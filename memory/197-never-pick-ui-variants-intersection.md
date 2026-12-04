---
title: "Never Pick from the ui variants intersection prop supertypes: optional props become required (TS2741)"
description: "The ui component-test `variants.ts` prop supertypes (e.g. `SidebarPartVariantProps`) are `Omit<A, ...> & Omit<B, ...> & {...}` intersections; `Pick<Supertype, \"open\" | \"mobile\">` drops the `?` on every picked prop (homomorphic mapped types preserve optionality only over a single object type), so a helper parameter typed with it fails `vp run lint` with TS2741 \"Property 'mobile' is missing\". Type the helper's parameter shape explicitly instead (`{ open: () => boolean; mobile?: () => boolean }`)."
tags: [ui, tests, typescript, Pick, intersection, TS2741, variants, helper-params]
confirmed: 2026-12-04
---

# Why

`packages/ui/tests/components/<name>/variants.ts` builds its part-prop supertype by intersecting `Omit`-ed copies of several prop interfaces (`SidebarPartVariantProps = Omit<SidebarVariantProps, "variant"> & Omit<SidebarMenuButtonVariantProps, "variant"> & {...}`). Both members declare `open?: () => boolean` and `mobile?: () => boolean`, yet `Pick<SidebarPartVariantProps, "open" | "mobile">` resolves to `{ open: ...; mobile: ... }` with both REQUIRED: a homomorphic mapped type carries the `?` modifier only when its source is a single object type, never an intersection. A test helper parameter typed with that `Pick` then rejects the common call `helper(variant, { open: () => false })` under `tsgolint` (`vp run lint`'s type stage) with `typescript(TS2741): Property 'mobile' is missing in type '{ open: () => boolean; }' but required in type 'Pick<SidebarPartVariantProps, "mobile" | "open">'` - reported at the call site, not the `Pick`, so the error site misleads. `vp test` never sees it (strip-types, no typecheck); only lint does, so the first coverage run is green and the lint gate goes red. Declare the parameter shape explicitly, mirroring the pre-existing helper signatures in the same file.

# Evidence

`packages/ui/tests/components/sidebar/variants.ts` `SidebarPartVariantProps` (the `Omit<...> & Omit<...> & {...}` shape) and `SidebarMenuButtonVariantProps` / `SidebarVariantProps` (both declare `open?` / `mobile?`). `vp run lint` red with the TS2741 line above at `packages/ui/tests/components/sidebar/sidebar.test.tsx` `mountTooltipButton`'s `props: Pick<SidebarPartVariantProps, "open" | "mobile">`; replacing it with `props: { open: () => boolean; mobile?: () => boolean }` took `vp run lint` to exit 0 with no other change (2026-12-04).

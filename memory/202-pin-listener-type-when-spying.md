---
title: Pin the listener type when spying removeEventListener on a factory-owned panel
description: "A `vi.spyOn(panel, removeEventListener)` on a headless dialog/drawer/sheet panel already records the factory's own removals at destroy (animationend, transitionend, keydown), so a bare `toHaveBeenCalled()` leak assert is vacuously green on a leaky build; assert the one listener the scenario encodes with `toHaveBeenCalledWith(<type>, expect.any(Function))`."
tags: [ui, tests, headless, listeners, spy, removeEventListener, drawer, onDrag, discrimination, leak]
confirmed: 2026-12-04
---
# Why

A leak-regression scenario on a panel a headless factory owns (`dialog()`, and the drawer/sheet compositions over it) cannot assert "the spy was called": the factory's own exit-machine listeners live on the same node and are removed correctly at destroy, so the spy records three or four calls before the leaked wiring's missing call is ever missed. `expect(removeSpy).toHaveBeenCalled()` passes on the leaky build and on the fixed build alike, ticking a DoD it never verified. The discriminating assertion names the leaked listener's event type; `toHaveBeenCalledWith` scans every recorded call, so the factory's own calls do not interfere. This is the node-local sibling of the window add/remove-count parity rule: install the spy after the panel mounts (it is portaled and exists only then), unmount, hop with `await delay()` until `peekState(panel)` is `undefined` (`clean()` deletes the state last), then assert the typed call. Restore the spy in `finally`.

# Evidence

`packages/headless/lib/utils/onDrag.ts`: the disposer removes five listeners (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`, `lostpointercapture`) from `el` alone. `packages/dom/lib/internal/cleanup.ts` `clean(node)` runs the `beforeDestroy` hooks first, disposes the node effects, and ends in `deleteState(node)`. Running `packages/ui/tests/components/drawer/drawer.test.tsx` against a ui dist whose drag wiring still returned its handle from a `registry.addEffect` body (dropped under the hooks feature): `2 failed | 38 passed` with `expected "removeEventListener" to be called with arguments: [ 'pointerdown', Any<Function> ]`, the received calls being `animationend`, `transitionend`, `keydown` (a bare `toHaveBeenCalled()` would have passed); after routing the handle to the panel's `hook:beforeDestroy`: `40 passed (40)` (2026-12-04).

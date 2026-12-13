---
title: "Assert times with UTC getters: bun test normalized TZ to UTC, vitest inherits the system zone"
description: "Time-of-day assertions on parsed or constructed dates must use getUTC*/setUTC* — bun test masked the system timezone, vitest/node forks expose it."
tags: [testing, timezone, vitest, dates]
confirmed: 2026-12-12
---
# Why

`bun test` ran test processes with UTC-normalized local time, so tests asserting `new Date("...Z").getHours() === 12` passed on any host. Under the vitest (node forks) runner those same assertions read the host zone — on a UTC+7 host `getHours()` returns 19 and the test reds. The bug is the assertion, not the runner: local getters on UTC-parsed dates are host-dependent. Always assert with `getUTCHours()`/`getUTCMonth()`/etc. and mutate with `setUTCHours(...)` (or construct with the local `new Date(y, m, d, h)` form consistently on both sides, which round-trips any zone).

# Evidence

- Runner config: `vite.config.ts` runs Vitest with `environment: "happy-dom"` and `pool: "forks"` with no `TZ` override; `scripts/coverage.ts` (`runTests`) forwards `process.env` unchanged aside from `NODE_OPTIONS=--expose-gc`; `.github/workflows/ci.yml` sets no `TZ`.
- Empirical, same host (`Asia/Bangkok`, UTC+7): `node -e`, `bun -e`, and a `vp test` probe all evaluate `new Date("2024-01-15T12:00:00Z").getHours()` to `19` (`getUTCHours()` = `12`), whereas `bun test` normalizes `Intl.DateTimeFormat().resolvedOptions().timeZone` to `UTC` (`getHours()` = `12`).
- `packages/store/tests/draft.test.ts` (`clones Date in draft update`) constructs `new Date("2024-01-15T12:00:00Z")` and uses `setUTCHours`/`getUTCHours` (passes under `vp run coverage store`, 200/200 tests); local-calendar tests (`packages/headless/tests/calendar.test.ts`) consistently use `new Date(y, m, d)` on both sides.

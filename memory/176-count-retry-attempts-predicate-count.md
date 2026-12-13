---
title: "Count retry attempts from the predicate: count < 3 means two retries, and a retryDelay third value is never used"
description: "The resource retry predicate receives the failure count starting at 1 on the first failure and is consulted after each failure; `(count) => count < 3` retries failures 1 and 2 and gives up on 3, so a resource makes three attempts with two waits (getDelay(1), getDelay(2)), and a comment such as `// 1s, 2s, 4s` on an exponential retryDelay overstates the schedule by one value."
tags: [resource, retry, retryDelay, predicate, attempts, docs, comments, accuracy]
confirmed: 2026-12-13
---

# Why

Doc and rule examples pair a predicate retry with an exponential `retryDelay` and can overstate the delay schedule as if every value were used. The predicate is evaluated once per failure with the count of failures so far; `count < 3` is false on the third failure, so the wait computed for attempt 3 never happens. A reader who expects a third wait, or an author who writes "four attempts", is wrong by one attempt and one delay (contrast numeric `retry: 3`, which normalizes to `count <= maxRetries` and makes four attempts with three waits). For `count < 3` with exponential backoff starting at `1000ms`, a failing resource makes three attempts, schedules two delays (`1000ms`, then `2000ms`), and resolves `fetch()` with `undefined`.

# Evidence

`packages/resource/lib/internal/retry.ts fetchWithRetry`: `retryCount++` runs after each non-abort failure, then `if (!retryConfig.shouldRetry(retryCount, categorizedError)) throw err`, and only when true schedules `setTimeout(resolve, retryConfig.getDelay(retryCount, categorizedError))`. `resolveRetryConfig` passes a function `retry` directly as `shouldRetry` (numeric `retry` becomes `(count) => count <= maxRetries`) and a function `retryDelay` as `getDelay`. `packages/resource/lib/resource.ts run` catches the rethrown error from `fetchWithRetry`, calls `handleSuccessError(err)`, and resolves `fetch()` with `undefined`. `packages/resource/tests/retry.test.ts` (`"conditional retry for server errors"`) asserts `retry: (c, e) => e.category === "server" && c < 3` calls the fetcher 3 times. `packages/resource/docs/concepts/resources.mdx` (`Automatic Retry`) and `.agents/skills/resource-best-practices/rules/ctl-retry-shapes.md` reflect the same count (`1s, then 2s`; three attempts / up to two retries).

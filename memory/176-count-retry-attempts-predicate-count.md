---
title: "Count retry attempts from the predicate: count < 3 means two retries, and a retryDelay third value is never used"
description: "The resource retry predicate receives the failure count starting at 1 on the first failure and is consulted after each failure; `(count) => count < 3` retries failures 1 and 2 and gives up on 3, so a resource makes three attempts with two waits (getDelay(1), getDelay(2)), and a comment such as `// 1s, 2s, 4s` on an exponential retryDelay overstates the schedule by one value."
tags: [resource, retry, retryDelay, predicate, attempts, docs, comments, accuracy]
confirmed: 2026-12-02
---

# Why

Doc and rule examples pair a predicate retry with an exponential `retryDelay` and describe the delay function's sequence as if every value were used. The predicate is evaluated once per failure with the count of failures so far; `count < 3` is false on the third failure, so the wait computed for attempt 3 never happens. A reader who expects a third wait, or an author who writes "four attempts", is wrong by one attempt and one delay. Verified by executing the block under node with timers shrunk: three fetches, two delay schedules (1000ms, then 2000ms), then `undefined` from `fetch()`.

# Evidence

`packages/resource/lib/internal/retry.ts fetchWithRetry`: `retryCount++; ... if (!retryConfig.shouldRetry(retryCount, categorizedError)) throw err; ... retryConfig.getDelay(retryCount, categorizedError)`; `resolveRetryConfig` passes the predicate through as `shouldRetry`. 2026-12-02, worktree `../hellajs-wt/plans-code-examples`: `concepts/resources.mdx` Automatic Retry block under the probe printed `[net] GET /api/data` three times with `[timer] setTimeout 1000ms` and `[timer] setTimeout 2000ms` between, then `undefined`.

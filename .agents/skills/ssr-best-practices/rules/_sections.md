| prefix | title | impact | description |
|---|---|---|---|
| render | The ssr walk | HIGH | member choice by Promise shape, invoked component roots, control-flow semantics (Lazy, Portal, Suspense), raw HTML trust |
| doc | Document assembly | MEDIUM | mount selector pairing with hydrate, JSON data channel, stream body overloads and response encoding |
| collect | CSS and head collection | HIGH | cssText delivery through the hella-css id, ssr.head() collection hoisting, post-hoc head under streaming |
| islnd | Islands and hydration parity | CRITICAL | hydrate-not-mount over server HTML, server data seeding, streamed Suspense adoption with CSP nonces |
| server | Server semantics | HIGH | resource fetch no-op with direct fetch, compiling the server entry to HellaNode, read-once props with no effects |

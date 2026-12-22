# 038 – Test shared requests and recovery after failed loads

## Status

todo

## Problem / motivation

The client already tests index retries. The demo also tests that dropdowns remain usable after the selector fails. Two shopper actions still need direct coverage. Several lookups can request the same make at once, and someone can resume typing after a failed search without refreshing the page.

## Scope and approach

Extend [test/client.test.ts](../test/client.test.ts) with a small in-memory index and two make files. Use a controllable promise to hold the first make load while other calls start. Count loader calls by path and assert the results each caller receives. Keep the existing index recovery test.

Extend [the demo Playwright tests](../examples/react-vite/test/demo.spec.ts) with a route that fails the first selector request and serves the real file on retry. Exercise the visible controls and network requests. Use request events and assertions instead of elapsed-time sleeps.

## Acceptance criteria

- [ ] Concurrent `models()`, `years()` and `make()` calls for the same make on one client share a single pending request. A successful response is reused.
- [ ] When that request rejects, all waiting callers receive the error. A subsequent lookup retries once and succeeds. The loaded index and another successfully cached make remain available.
- [ ] In model, family and hybrid modes, unknown makes, choices and years return the documented empty arrays or `undefined` as appropriate. Unknown makes trigger no make-file request. Reuse existing coverage in `test/model-families.test.ts`.
- [ ] After a selector error, the next nonempty input retries, clears the error and shows suggestions. Selecting a result loads its years. Subsequent typing reuses the successful selector response.
- [ ] The existing dropdown fallback and late-response tests continue to pass.

## Out of scope

Automatic retry loops, new cache controls, cross-client caching or public API changes. If a test exposes a defect, limit the fix to the failing behavior.

## How to verify

Run browser checks from a clean implementation commit with the cached register available.

```sh
npm run check
npm run build:if-stale
npm run package:stage
npm run package:smoke:browser
```

Confirm request counts in the tests and verify the successful retry happens on the same page and client instance.

## Depends on

Required 026 and 034. Recommended 036.

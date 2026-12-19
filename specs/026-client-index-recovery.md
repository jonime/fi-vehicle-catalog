# 026 – Recover from failed index loads

## Status

todo

## Problem / motivation

The published `0.1.0` client caches the promise for `index.json`. When the first request fails, later lookups on that client reuse the rejected promise and never make another request. A transient failure can leave a shop's vehicle selector unusable until the page reloads. Per-make file loads already recover on a later call.

## Scope and approach

- In `src/index.ts`, keep sharing the in-flight and successful index load across calls. When that load rejects, clear it from the cache and propagate the failure to its callers, following the existing per-make behavior. The next explicit call should start a fresh request.
- Add focused coverage in `test/` using a `fetchJson` stub. Exercise concurrent calls, a transient index failure, a successful follow-up, and reuse of the recovered index. Update the consumer documentation with the retry behavior.

## Acceptance criteria

- [ ] Concurrent `index()` and `makes()` calls share a single request to `index.json`, and both reject with the load error when it fails.
- [ ] A later catalog call on the same client starts one fresh index load. After success, subsequent lookups reuse the successful index and per-make requests remain lazy and cached.
- [ ] `npm run check` passes.

## Out of scope

- Automatic retry, backoff, timeout, or cache invalidation settings.
- Catalog data changes and npm publishing.

## How to verify

```sh
npm run check
```

## Depends on

18.

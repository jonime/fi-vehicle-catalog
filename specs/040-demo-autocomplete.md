# 040 – Extract the demo autocomplete

## Status

done

## Problem / motivation

[demo/search.ts](../demo/search.ts) handles both the suggestion list and its integration with the year, variant and measurement controls. Suggestion requests and vehicle lookups have independent lifetimes. Separating them will make keyboard and accessibility changes easier to review.

## Scope and approach

Move suggestion state, event handlers, per-mode search instances and the guard against stale selector responses into `demo/autocomplete.ts`. Pass in the input, list and status elements, the current mode getter, a selector loader and a callback receiving a `VehicleSearchResult`. Expose a reset operation for external selection changes.

Keep the dropdown updates in `demo/main.ts` and the shared JSON request cache, vehicle revision guard and measurement rendering in `demo/vehicle-details.ts`. The selection callback must still pass canonical names to the existing model and year flow. Keep the selector lazy and reuse it across modes.

## Acceptance criteria

- [ ] Keyboard and pointer selection, Escape, blur, status announcements, active option and focus behavior match the existing demo.
- [ ] Changing the mode, make or model clears stale suggestions. A delayed selector response cannot reopen them after reset. Add a Playwright regression test for that race.
- [ ] A failed selector load remains retryable. Selecting another make while vehicle data is pending still displays only the latest choice.
- [ ] Existing request-count checks pass. The initial page load still avoids the selector and per-make data. The npm package remains unchanged.

## Out of scope

Redesigning the demo, adding a framework, publishing a UI component or changing matching and ranking.

## How to verify

On a clean implementation commit with cached register data, run the browser tests against the built demo.

```sh
npm run check
npm run build:if-stale
npm run package:stage
npm run package:smoke:browser
```

Check the delayed response test in `examples/react-vite/test/demo.spec.ts` with the selector request held until after the mode changes.

## Depends on

Required 034. Recommended 038.

# 034 – Vehicle search and autocomplete

## Status

done

## Problem / motivation

A shopper who types `skoda oct` or `vw golf` should be able to pick a vehicle without knowing the catalog's exact spelling or scrolling through two dropdowns. The compact selector already contains all published make, model and family names. Use it to suggest choices locally and pass the selected names straight to the existing client for years and measurements.

## Scope and approach

### Public API

Add an optional ESM entry point with TypeScript declarations for Node.js 24+ and Vite.

```js
import { createVehicleSearch } from 'fi-vehicle-catalog/search';

const search = createVehicleSearch();
search('skoda oct'); // Includes { make: 'Škoda', model: 'Octavia' }
search('vw golf'); // Includes { make: 'Volkswagen', model: 'Golf' }
search('toyota chr'); // Includes { make: 'Toyota', model: 'C-HR' }

const grouped = createVehicleSearch({ selection: 'hybrid', limit: 5 });
grouped('bmw 3 ser'); // Includes { make: 'BMW', model: '3 Series' }
```

`createVehicleSearch({ selection = 'model', limit = 10 } = {})` returns a synchronous function `(query: string) => VehicleSearchResult[]`. Export types for the options and result. Reuse `SelectionMode` and reject nonpositive or noninteger limits with a `RangeError`. Each result contains just two strings, `make` and `model`. Return a fresh array and objects on every call.

Use `entry.models` in model mode and `entry.families ?? entry.models` in both family and hybrid modes. Only search choices visible in that mode. A hybrid shopper selects a family, then a year, then a variant when needed. The selector has no variant-to-family mapping, so a variant query such as `bmw 320d` must not infer `3 Series`.

### Matching and order

Build search keys once per search instance. Preserve original display strings for results.

1. Normalize the query and search keys with Unicode decomposition, removal of combining marks, case folding and removal of punctuation and spaces. Keep letters and digits. Return `[]` for an empty normalized query or no matches.
2. Compare the normalized query with the model alone and with the make followed by the model. Include equivalent combined keys for `VW` (Volkswagen) and `Mercedes` (Mercedes-Benz). Keep these shopper aliases separate from register cleanup rules.
3. Rank exact matches ahead of prefix matches. For example, `bmw 320d` should place `320d` ahead of `320d xDrive` when both exist. Break ties in selector order, first by make and then by choice within that make. Return each canonical pair once, even when several keys match. Apply the limit after ranking and deduplication.

### Packaging and demo

- Put the matching logic in `src/search.ts` so tests and the static demo can supply selector data. Wire the npm entry point to the packaged `data/selector.json` in `scripts/package.ts`. Adjust `tsconfig.package.json` and the package file checks. Keep the root export and selector format unchanged. Add no runtime dependencies.
- In `demo/index.html` and `demo/main.ts`, add a labeled autocomplete alongside the existing dropdowns. Load the local selector once on first use. Support pointer selection, arrow keys, Enter and Escape, announce results and expose the active option to assistive technology. Keep the dropdowns usable when search data fails to load.
- On selection, set the exact make and model, clear stale year, variant and measurement state, and populate years through the existing client. Respect the demo's revision guard when selections change quickly. Clear suggestions on mode changes and use the new mode for subsequent queries.
- Document both individual and grouped search in `README.md` and `docs/package-README.md`, including how to pass a result to `client.years(make, model)` in the same mode.

## Acceptance criteria

- [x] Unit tests cover the examples above, model-only queries, mixed case, accents, punctuation, aliases, empty input, no matches, ranking, ties, duplicate matches and limits. Separate body styles remain separate results.
- [x] Tests cover all three modes, makes without a separate family list, and a family alongside standalone models. Every returned pair is selectable by the corresponding client on the same snapshot.
- [x] A packed Node.js consumer typechecks and runs the documented API. A production Vite fixture importing only search emits no catalog index or per-make data and sends no requests while typing. The existing client-only fixture still loads no selector.
- [x] The demo supports keyboard and pointer selection, clearing and changing modes. Verify a standalone model and a hybrid BMW selection through year and variant choice. A delayed response cannot overwrite a newer choice.
- [x] Report the raw and gzip sizes of the production search fixture alongside the selector-only fixture from the same build.

## Out of scope

Typo correction, substring or out-of-order matching, searching by year or dimensions, changing catalog names or family mappings, and shipping a framework-specific picker.

## How to verify

Run on a clean implementation commit with the cached Traficom archive available.

```sh
npm run check
npm run build:if-stale
npm run package:stage
npm run package:smoke
npm run package:smoke:browser
npm run site
```

Serve `site/` locally and check the demo flows above. Use the network panel to confirm that typing after the selector loads makes no requests and that selecting a result loads only the chosen make if uncached.

The browser smoke tests also cover those flows and log the sizes of both production JavaScript bundles. The table shows the results for the 2026-09-30 Traficom snapshot and Vite 8.4.4.

| Fixture       | Raw bytes | Gzip bytes |
| ------------- | --------: | ---------: |
| Selector only |    21,049 |      6,984 |
| Search only   |    21,692 |      7,419 |

## Depends on

Required 033 (compact make and model selector data).

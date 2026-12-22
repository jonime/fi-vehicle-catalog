# 033 – Compact make and model selector data

## Status

done

## Problem / motivation

A form that asks only for make and model currently loads the index and then a full make file for each make the user tries. The second dropdown needs only names. Offer one optional JSON file so a form can switch makes and choose between individual models and grouped families locally and ship without measurement data.

On the 2026-09-30 snapshot, projecting all 64 makes and 1,523 models with both selection modes took 19,928 bytes (6,378 gzipped). Family choices added just 210 gzipped bytes over individual models alone. The index plus Toyota took 196,504 bytes (24,672 gzipped), while the index plus Dacia took 30,532 bytes (4,588 gzipped). These are minified JSON sizes with each file compressed separately using Node's default gzip settings. For 38 of 64 makes, the current index plus one make was smaller over gzip. Keep this opt-in for forms that value predictable size and instant switching.

## Scope and approach

Generate `dist/data/selector.json` in `scripts/split.ts` from the same published `catalog.makes` used for the full files. Write a minified array in catalog order. Each entry contains the make's display name and its ordered model names. Include a separate `families` array only when the grouped choices differ from `models` in content or order. For example, a shortened list looks like this.

```json
[
  { "name": "BMW", "models": ["320d xDrive", "520d xDrive"], "families": ["3 Series", "5 Series"] },
  { "name": "Toyota", "models": ["Corolla", "Yaris"] }
]
```

Match the default client's `makes()` and `models(make)` exactly. Preserve accents, body styles and individual BMW and Mercedes-Benz variants. Include a model whenever it has a published year, even if measurements are incomplete. Keep the existing per-year thresholds and normalization.

For grouped selection, `families ?? models` must match `createCatalogClient({ selection: 'family' }).models(make)` exactly. Include each mapped family once alongside all standalone models. Reuse the family naming and Finnish numeric sort logic in `src/client.ts` by extracting a shared helper. Only BMW and Mercedes-Benz need the extra array in the measured snapshot. Determine this from the lists for each build.

Use the existing npm `./data/*` export and static site copy. Keep the generated client loader and index unchanged. In `scripts/package-data.ts`, include the selector file digest in the ordered file digests and update the package and release tests. Preserve the existing manifest format and attribution.

Show this two-dropdown example in `README.md` and `docs/package-README.md` for Vite and Node.js 24+.

```js
import selector from 'fi-vehicle-catalog/data/selector.json' with { type: 'json' };

const makes = selector.map(({ name }) => name);
function modelsFor(make, selection = 'model') {
  const entry = selector.find(({ name }) => name === make);
  if (!entry) return [];
  return selection === 'model' ? entry.models : (entry.families ?? entry.models);
}

modelsFor('BMW'); // Includes 320d xDrive
modelsFor('BMW', 'family'); // Includes 3 Series
modelsFor('BMW', 'hybrid'); // Includes 3 Series
```

Clear the previous model when the make or selection mode changes. Document how to copy just this file for static hosting and retain the Traficom credit. The npm install still includes the full catalog.

## Acceptance criteria

- [x] Compare every make and model list with the default client on the same build. Test accents, separate body styles, mapped variants and a model with missing height.
- [x] Compare grouped choices for every make against the family client, including order. Test multiple variants in one family, self-mappings, standalone models alongside families, and fallback when both lists match.
- [x] Assert the exact JSON shape. Exclude years, counts, dimensions, masses and build timestamps. Repeated splits of the same input produce identical bytes.
- [x] Verify the packed file matches the split output and changing only its bytes changes the data hash.
- [x] A production Vite fixture importing only the selector emits no full index or per-make data. Switching makes or modes needs no further requests. Existing client consumers load no selector data.
- [x] Report raw and gzip sizes for the selector and the current index plus Toyota file on the same snapshot. The selector must be smaller for that flow.

## Out of scope

- A separate npm package, new client methods, changes to coverage, family-to-variant drill-down, year selection or a UI component.

## How to verify

Run on a clean implementation commit with the Traficom archive available.

```sh
npm run check
npm run build:if-stale
npm run package:stage
npm run package:smoke
npm run package:smoke:browser
```

## Depends on

Required 031 and 032.

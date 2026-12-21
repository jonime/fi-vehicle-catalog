# 032 – Optional model families and flexible vehicle selection

## Status

done

## Problem / motivation

BMW alone has 266 model entries in the examined catalog snapshot. A webshop estimating vehicle dimensions may only need a BMW 3 Series. Another application may need to distinguish a 320d from a 320d xDrive because their weights differ.

Let each application choose the precision it needs while preserving every published variant, its measurements and existing client behavior.

## Scope and approach

### 1. Selection modes

| Mode              | Selection flow                      | Result                       |
| ----------------- | ----------------------------------- | ---------------------------- |
| `model` (default) | BMW → 320d xDrive → 2018            | Existing model statistics    |
| `family`          | BMW → 3 Series → 2018               | Aggregated family statistics |
| `hybrid`          | BMW → 3 Series → 2018 → 320d xDrive | Individual model statistics  |

Configure each client independently. In the hybrid flow, select the sole matching model automatically when only one is available for the chosen year.

### 2. Family mappings

Maintain make-specific mappings in `data/model-families.csv` with the header `make,model,family`. Match canonical names after existing normalization. Review the complete published model lists for BMW and Mercedes-Benz. Examples include the following mappings.

| Make          | Model          | Family   |
| ------------- | -------------- | -------- |
| BMW           | 116i           | 1 Series |
| BMW           | 320d xDrive    | 3 Series |
| BMW           | 530e           | 5 Series |
| BMW           | X3 xDrive30e   | X3       |
| BMW           | i4 eDrive40    | i4       |
| BMW           | M3 Competition | M3       |
| Mercedes-Benz | A 180          | A-Class  |
| Mercedes-Benz | C 220 d        | C-Class  |
| Mercedes-Benz | E 300 e        | E-Class  |
| Mercedes-Benz | GLC 300 e      | GLC      |

- Preserve distinct body styles wherever reliably identifiable. Keep dedicated BMW M models separate from ordinary numbered series.
- Leave uncertain or unmapped models under their existing names.
- Reject ambiguous or conflicting mappings, including family names that would hide an unrelated standalone model.
- Allow additional makes through mapping data alone.

### 3. Catalog data and statistics

Extend `src/types.ts` with optional family metadata.

```ts
interface ModelEntry {
  name: string;
  family?: string;
  years: YearEntry[];
}

interface FamilyEntry {
  name: string;
  models: string[];
  years: YearEntry[];
}

interface MakeEntry {
  name: string;
  models: ModelEntry[];
  families?: FamilyEntry[];
}
```

During catalog generation in `src/catalog.ts`, group vehicles by make, family and year of first use. Include only vehicles from published model/year groups. Apply the existing publication threshold before pooling variants.

Compute medians directly from the underlying plausible vehicle measurements. Combining variant medians can give the wrong result, especially when populations differ. For length, width, height, kerb mass, technical maximum mass and legal maximum mass, retain the minimum, maximum and valid sample count (`n`). Omit measurements without valid samples. Preserve the existing `vehicles` and `complete` semantics.

Keep all model statistics and catalog totals unchanged. Reuse standalone models' year entries without duplicating statistics. Include family data in the existing per-make files for lazy loading. Invalidate the build cache when the mapping file changes.

### 4. Public package API

Expose optional configuration through `src/index.ts` and share the lookup behavior in `src/client.ts` with the demo.

```ts
type SelectionMode = 'model' | 'family' | 'hybrid';

interface CatalogClientOptions {
  selection?: SelectionMode;
}

declare function createCatalogClient(options?: CatalogClientOptions): CatalogClient;
```

Existing usage remains valid.

```ts
const catalog = createCatalogClient();
await catalog.models('BMW');
// ['114d', '116d', '116i', ...]
```

**Family selection**

```ts
const catalog = createCatalogClient({ selection: 'family' });
await catalog.models('BMW');
// ['1 Series', '2 Series', '3 Series', ...]

await catalog.years('BMW', '3 Series');
await catalog.vehicle('BMW', '3 Series', 2018);
// Aggregated family YearEntry
```

**Hybrid selection**

```ts
const catalog = createCatalogClient({ selection: 'hybrid' });
await catalog.models('BMW');
await catalog.variants('BMW', '3 Series', 2018);
// ['318d', '318i', '320d', '320d xDrive', ...]

await catalog.variant('BMW', '320d xDrive', 2018);
// Individual model YearEntry
```

Add these methods to `CatalogClient` in every mode.

```ts
interface CatalogClient {
  families(make: string): Promise<string[]>;
  variants(make: string, family: string, year?: number): Promise<string[]>;
  variant(make: string, model: string, year: number): Promise<YearEntry | undefined>;
}
```

In `family` and `hybrid` modes, `models()` returns the same choices as `families()`, and `years()` and `vehicle()` use family-level lookup. Hybrid applications complete selection with `variants()` and `variant()`. Without a year, `variants()` lists all family members. With a year, list only models published for that year. Keep `make()` available for the underlying data. Unknown selections return empty lists or `undefined` for single entries.

### 5. Automatic fallback

Return a sorted, deduplicated list combining mapped families and unmapped models. Treat each standalone model as a family containing only itself. Makes without mappings and older catalogs without family metadata work in every mode without special handling by consumers.

```ts
const catalog = createCatalogClient({ selection: 'family' });
await catalog.models('Toyota');
// Existing Toyota model names
```

### 6. Demo and documentation

Add a selection-mode switch to the interactive picker in `demo/`.

```text
Selection mode

○ Individual models
● Model families
○ Families with variants

Make        [ BMW             ▾ ]
Model       [ 3 Series        ▾ ]
Year        [ 2018            ▾ ]

Vehicle dimensions (family aggregate)
Length                   …
Width                    …
Height                   …
Kerb mass                …
Technical maximum mass   …
Legal maximum mass       …

[ Specify exact variant ]
```

- Show measurement ranges and vehicle counts. Clearly label family aggregates.
- Allow optional refinement from family to individual model. Hide redundant variant selectors and clear dependent selections when changing mode or vehicle.
- Include examples for all three modes in `README.md` and `docs/package-README.md`. Explain how applications can compare observed ranges with their own dimensional or weight limits. Catalog statistics describe observed vehicles and cannot guarantee an individual vehicle's measurements.
- When implementing this spec, update the grouping decision in `AGENTS.md` to document optional family selection while preserving individual variants and the default model flow.

## Acceptance criteria

- [x] Existing `createCatalogClient()` consumers continue working unchanged.
- [x] All three selection modes are supported and documented.
- [x] BMW and Mercedes-Benz have reviewed family mappings.
- [x] BMW family selection reduces initial choices by at least 75% against the same snapshot.
- [x] Every existing model remains accessible individually.
- [x] Unmapped models remain selectable in every mode.
- [x] Manufacturers without mappings require no consumer-specific handling.
- [x] Distinct identifiable body styles remain separate.
- [x] Family statistics use underlying vehicle measurements.
- [x] Existing model statistics and vehicle totals remain unchanged.
- [x] Year-filtered variant lists contain only available models.
- [x] Generated types and the bundled package support the new API.
- [x] The interactive demo demonstrates all three flows.
- [x] Catalog size and selection counts are reported before and after implementation.
- [x] Project decisions document optional family grouping while preserving individual variants.

## Out of scope

- Removing or permanently merging existing BMW or Mercedes-Benz variants.
- Mandatory family mappings for all manufacturers.
- Webshop-specific weight limits, pricing or eligibility rules.
- Guessing missing body styles or vehicle generations.
- Changing existing measurement definitions or year semantics.
- Publishing a new npm release as part of this spec.

## How to verify

```sh
npm run check
npm run build
npm run split
npm run report
npm run sanity
npm run package:stage
npm run package:smoke
npm run package:smoke:browser
```

Add automated tests covering the following cases.

- Default behavior and backward compatibility.
- Family mapping and ambiguous-rule detection.
- Unmapped and partially mapped manufacturers.
- Correct aggregation with unequal variant populations.
- Missing measurements and incomplete groups.
- Year-specific variant availability.
- Single-variant families and unknown selections.
- Loading older catalogs without family metadata.

Compare generated catalogs using the same Traficom snapshot and build settings. Check model/year statistics and vehicle totals for equality. Report catalog sizes and initial choice counts for both makes, including standalone models. With 266 BMW models, a 75% reduction allows at most 66 choices. Manually verify all three demo flows.

## Verification results

Compared with main at `55b9fb2` using the September 30, 2026 Traficom snapshot, `MIN_YEAR=1950`, and `MIN_VEHICLES=10`. The builds had identical statistics for all 9,902 model/year entries and the same 2,613,638 vehicles. The curation worklist and the split index's make summaries matched.

| Make          | Individual choices | Family choices | Mapped families | Standalone choices |
| ------------- | -----------------: | -------------: | --------------: | -----------------: |
| BMW           |                266 |             39 |              31 |                  8 |
| Mercedes-Benz |                406 |             55 |              33 |                 22 |

BMW family selection reduced initial choices by 85.3%. The family choices retain BMW Active Tourer, Gran Tourer, Compact, and dedicated M models, as well as Mercedes-Benz All-Terrain and GLE Coupé. The mappings use body-style distinctions identifiable in the published names.

| Uncompressed JSON       | Before (bytes) | After (bytes) |
| ----------------------- | -------------: | ------------: |
| Full catalog            |      3,969,042 |     4,278,583 |
| Split catalog and index |      3,973,629 |     4,283,170 |
| BMW make file           |        537,829 |       687,156 |
| Mercedes-Benz make file |        691,165 |       851,379 |

In the demo, the 2018 BMW 3 Series showed 1,263 vehicles in family mode. Refining to the 320d xDrive showed the same 200 vehicles as individual and hybrid mode. Hybrid mode also selected the standalone BMW M3 automatically and hid the variant selector.

The catalog sanity check, Node package smoke test, and four packaged React + Vite browser tests passed. The browser suite used the locally installed Chromium because the Cloud network blocked the Playwright download.

## Depends on

- [018 – npm package and catalog client](018-npm-package-release.md) (done)
- [031 – Bundled catalog loader](031-bundled-catalog-loader.md) (done)

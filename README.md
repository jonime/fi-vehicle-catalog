# fi-vehicle-catalog

[![npm version](https://img.shields.io/npm/v/fi-vehicle-catalog)](https://www.npmjs.com/package/fi-vehicle-catalog)

Build a make → model → first-use year picker for passenger cars in Finnish traffic. The [npm package](https://www.npmjs.com/package/fi-vehicle-catalog) includes a JavaScript ESM client, TypeScript types, and precomputed dimensions and masses from Traficom open data. The client loads a small index and fetches each make's JSON when needed.

[Try the live vehicle picker](https://jonime.github.io/fi-vehicle-catalog/) · [React + Vite example](examples/react-vite/README.md) · [Release notes](https://github.com/jonime/fi-vehicle-catalog/releases)

## Get started

Install version 0.2 or newer. To try the client before that release is available, follow the [staged package instructions](examples/react-vite/README.md#test-a-repository-build).

```sh
npm install fi-vehicle-catalog@^0.2.0
```

Use the package in a Vite app or a Node.js ESM project. Vite serves the matching catalog with your app and loads each make when first selected.

```js
import { createCatalogClient } from 'fi-vehicle-catalog';

const catalog = createCatalogClient();
const makes = await catalog.makes();
const models = await catalog.models('Toyota');
const years = (await catalog.years('Toyota', 'Corolla')).map(({ year }) => year);
const vehicle = await catalog.vehicle('Toyota', 'Corolla', 2019);

console.log({ makes, models, years, medianLengthMm: vehicle?.dimensions.length?.median });
```

Use the exact make and model names returned by the client, including accents and case. For the full API, see the [npm guide source](docs/package-README.md). The release process fills in the package name and version.

## Choose a selection mode

`createCatalogClient()` defaults to individual models. Pass `selection: 'family'` for family statistics or `selection: 'hybrid'` to select a family and year before choosing a variant.

```js
const individual = createCatalogClient();
const modelResult = await individual.vehicle('BMW', '320d xDrive', 2018);

const family = createCatalogClient({ selection: 'family' });
const families = await family.models('BMW');
const familyResult = await family.vehicle('BMW', '3 Series', 2018);

const hybrid = createCatalogClient({ selection: 'hybrid' });
const variants = await hybrid.variants('BMW', '3 Series', 2018);
const selectedVariant = variants.length === 1 ? variants[0] : undefined;
// When several variants are available, let the user choose one.
const variantResult = selectedVariant ? await hybrid.variant('BMW', selectedVariant, 2018) : undefined;
```

In family and hybrid modes, `models()` offers families and standalone models, and `years()` and `vehicle()` return statistics for that choice. Without a year, `variants()` lists all family members. With a year, it lists the variants available that year. Standalone models, including those for makes without mappings, appear as one-member families in every mode.

Family statistics pool the observed measurements from variants published for the selected year. Compare a measurement's `min` and `max` with your own size or weight limit. If the range straddles the limit, ask for a variant or a vehicle-specific measurement. Even a range entirely below a limit describes the observed sample only. Confirm the individual vehicle's measurement when a hard limit matters.

## How to read the data

- **Year** means the year of first use recorded in the Finnish vehicle register. The catalog groups passenger cars (M1 and M1G) by make, model, and first-use year. Each published group has at least 10 vehicles.
- **Measurements** summarize the group. Length, width, and height use millimetres. Kerb mass (`mass`), technical maximum mass (`technicalMaxMass`), and legal maximum mass (`legalMaxMass`) use kilograms. Each available value has a median, minimum, maximum, and sample count (`n`).
- **Missing values** are omitted. `complete` indicates that length, width, height, and kerb mass are all available. An individual car's dimensions can differ from the group median.
- **Snapshot** details are in the package's `data-manifest.json`. Coverage reflects the vehicles in the underlying register snapshot and can change between releases.

## License and attribution

The code is [MIT-licensed](LICENSE). The data comes from Traficom vehicle register open data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The catalog filters, normalizes, and aggregates the source records. Include the following credit when using or publishing the data. The package's `ATTRIBUTION.md` provides the source archive URL and snapshot date.

> Source: Traficom, vehicle register open data (CC BY 4.0).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) to build the catalog, run checks, or correct data. See [FINDINGS.md](FINDINGS.md) for the source data analysis.

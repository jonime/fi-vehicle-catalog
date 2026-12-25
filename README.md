# fi-vehicle-catalog

[![npm version](https://img.shields.io/npm/v/fi-vehicle-catalog)](https://www.npmjs.com/package/fi-vehicle-catalog)

Build a make → model → first-use year picker for passenger cars in Finnish traffic. The [npm package](https://www.npmjs.com/package/fi-vehicle-catalog) includes a JavaScript ESM client, TypeScript types, and precomputed dimensions and masses from Traficom open data. The client loads a small index and fetches each make's JSON when needed.

[Dropdown demo](https://jonime.github.io/fi-vehicle-catalog/) · [Search demo](https://jonime.github.io/fi-vehicle-catalog/search/) · [React + Vite example](examples/react-vite/README.md) · [Release notes](https://github.com/jonime/fi-vehicle-catalog/releases)

## Get started

Install the package from npm.

```sh
npm install fi-vehicle-catalog@^0.3.0
```

Use the package in a Vite app or a Node.js 24+ ESM project. Vite serves the matching catalog with your app and loads each make when first selected.

```js
import { createCatalogClient } from 'fi-vehicle-catalog';

const catalog = createCatalogClient();
const makes = await catalog.makes();
const models = await catalog.models('Toyota');
const years = (await catalog.years('Toyota', 'Corolla')).map(({ year }) => year);
const vehicle = await catalog.vehicle('Toyota', 'Corolla', 2019);

console.log({ makes, models, years, medianLengthMm: vehicle?.dimensions.length?.median });
```

Use the exact make and model names returned by the client, including accents and case. For the full API, see the [package guide on npm](https://www.npmjs.com/package/fi-vehicle-catalog#api).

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

## Make and model dropdowns

With package versions that include `data/selector.json`, import the compact selector in Vite or a Node.js 24+ ESM project. It contains the published names for all makes, so switching makes or selection modes takes no further data requests.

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

Populate the make dropdown from `makes` and the model dropdown from `modelsFor(make, selection)`. Clear the selected model whenever the make or selection mode changes. The npm install still includes the full catalog.

For static hosting, copy `node_modules/fi-vehicle-catalog/data/selector.json` into your site's public files and load it once. Display the credit below where you use the data and retain the source details from the package's `ATTRIBUTION.md`.

## Search by make or model

With package versions that include vehicle search, import the optional `/search` entry point to suggest published names as someone types. It runs synchronously in Vite and Node.js 24+ and uses only the compact selector. Searches accept model names on their own or with a make prefix, including `vw` for Volkswagen and `mercedes` or `mb` for Mercedes-Benz. Matching ignores case, accents, punctuation, and spaces. Exact matches come first, followed by prefix matches.

```js
import { createCatalogClient } from 'fi-vehicle-catalog';
import { createVehicleSearch } from 'fi-vehicle-catalog/search';

const search = createVehicleSearch();
const models = search('skoda oct'); // Includes Škoda Octavia

const selection = 'hybrid'; // Use 'family' to look up family statistics.
const groupedSearch = createVehicleSearch({ selection, limit: 5 });
const families = groupedSearch('bmw 3 ser'); // Includes BMW 3 Series

// Pass the result the user chooses to a client configured for the same mode.
const picked = families[0];
const catalog = createCatalogClient({ selection });
const years = picked ? await catalog.years(picked.make, picked.model) : [];
```

Search defaults to individual models and returns up to 10 `{ make, model }` results. Set `limit` to a positive integer to change that maximum. Family and hybrid search include family names and standalone models. In hybrid mode, use the chosen year to list the available variants with `catalog.variants(picked.make, picked.model, year)`.

## How to read the data

- **Year** means the year of first use recorded in the Finnish vehicle register. The catalog groups passenger cars (M1 and M1G) by make, model, and first-use year. Each published group has at least 10 vehicles.
- **Measurements** summarize the group. Length, width, and height use millimetres. Kerb mass (`mass`), technical maximum mass (`technicalMaxMass`), and legal maximum mass (`legalMaxMass`) use kilograms. Each available value has a median, minimum, maximum, and sample count (`n`).
- **Missing values** are omitted. `complete` indicates that length, width, height, and kerb mass are all available. An individual car's dimensions can differ from the group median.
- **Snapshot** details are in the package's `data-manifest.json`. Coverage reflects the vehicles in the underlying register snapshot and can change between releases.

## License and attribution

The code is [MIT-licensed](LICENSE). The data comes from Traficom vehicle register open data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The catalog filters, normalizes, and aggregates the source records. Include the following credit when using or publishing the data. The package's `ATTRIBUTION.md` provides the source archive URL and snapshot date.

> Source: Traficom, vehicle register open data (CC BY 4.0).

## Contributing

See the [roadmap](ROADMAP.md) for planned improvements and [CONTRIBUTING.md](CONTRIBUTING.md) to build the catalog, run checks, or correct data. See [FINDINGS.md](FINDINGS.md) for the source data analysis.

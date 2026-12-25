# fi-vehicle-catalog

Build a make → model → first-use year picker for passenger cars in Finnish traffic. The package includes a JavaScript ESM client, TypeScript types, and precomputed dimensions and masses from Traficom open data. The client loads the index first and fetches each make's JSON when needed.

[Try the live vehicle picker](https://jonime.github.io/fi-vehicle-catalog/) · [React + Vite example](https://github.com/jonime/fi-vehicle-catalog/tree/{{sourceCommit}}/examples/react-vite)

## Install

```sh
npm install {{name}}@{{version}}
```

## Get started

Use the same code in a Vite app or a Node.js 24+ ESM project. Vite serves the index and make chunks from your app, using the configured deployment base path. Node.js loads the same catalog from the installed package.

```js
import { createCatalogClient } from '{{name}}';

const catalog = createCatalogClient();
const makes = await catalog.makes();
const models = await catalog.models('Toyota');
const years = (await catalog.years('Toyota', 'Corolla')).map(({ year }) => year);
const vehicle = await catalog.vehicle('Toyota', 'Corolla', 2019);

console.log({ makes, models, years, medianLengthMm: vehicle?.dimensions.length?.median });
```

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

For a form with two dropdowns, import the compact selector in Vite or a Node.js 24+ ESM project. It contains the published names for all makes, so switching makes or selection modes takes no further data requests.

```js
import selector from '{{name}}/data/selector.json' with { type: 'json' };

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

For static hosting, copy `node_modules/{{name}}/data/selector.json` into your site's public files and load it once. Display the credit below where you use the data and retain the source details from the package's `ATTRIBUTION.md`.

## Search by make or model

Import the optional `/search` entry point to suggest published names as someone types. It runs synchronously in Vite and Node.js 24+ and uses only the compact selector. Searches accept model names on their own or with a make prefix, including `vw` for Volkswagen and `mercedes` or `mb` for Mercedes-Benz. Matching ignores case, accents, punctuation, and spaces. Exact matches come first, followed by prefix matches.

```js
import { createCatalogClient } from '{{name}}';
import { createVehicleSearch } from '{{name}}/search';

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

## API

| API                             | Result or option                                                      |
| ------------------------------- | --------------------------------------------------------------------- |
| `createCatalogClient(options?)` | Creates a reusable client. `selection` defaults to `model`.           |
| `index()`                       | Index with make summaries, generation time, and source metadata.      |
| `makes()`                       | Make names.                                                           |
| `make(make)`                    | The make entry with models and years, or `undefined`.                 |
| `models(make)`                  | Selection names for the configured mode, or an empty array.           |
| `years(make, model)`            | First-use year entries for the selection, or an empty array.          |
| `vehicle(make, model, year)`    | The matching selection's year entry, or `undefined`.                  |
| `families(make)`                | Family and standalone model names in every mode.                      |
| `variants(make, family, year?)` | Individual models in a family, optionally filtered by first-use year. |
| `variant(make, model, year)`    | Statistics for the exact individual model and year, or `undefined`.   |

Pass the exact make and model names returned by the catalog, including case, spacing, and accents. A data load failure rejects the affected promise. Handle those errors separately from an empty result.

Concurrent calls share an in-flight load, and the client caches successful loads. In the browser, reload the page if a catalog chunk fails to load.

## Measurements and attribution

The year is the year of first use recorded in the Finnish vehicle register. The catalog groups passenger cars (M1 and M1G) by make, model, and first-use year. The published package includes groups of at least 10 vehicles from one register snapshot.

Length, width, and height use millimetres. Kerb mass (`mass`), technical maximum mass (`technicalMaxMass`), and legal maximum mass (`legalMaxMass`) use kilograms. Each available measurement has a `median`, `min`, `max`, and `n` (the number of vehicles contributing a plausible measurement). The group's `vehicles` count can exceed `n`. An individual car's dimensions can differ from the group median.

A measurement is absent when the group has no plausible value for it. Show it as unavailable. `complete` indicates that length, width, height, and kerb mass are all available. The included `data-manifest.json` records the snapshot date when known, the source archive, and the package's build provenance.

The code is MIT-licensed. The catalog filters, normalizes, and aggregates the source records. Include the following credit when using or publishing the data. The package's `ATTRIBUTION.md` provides the source archive URL and snapshot date.

> Source: Traficom, vehicle register open data ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

[Repository](https://github.com/jonime/fi-vehicle-catalog) · [Issues](https://github.com/jonime/fi-vehicle-catalog/issues) · [Release notes](https://github.com/jonime/fi-vehicle-catalog/releases)

# fi-vehicle-catalog

Build a make → model → first-use year picker for passenger cars in Finnish traffic. The package includes a JavaScript ESM client, TypeScript types, and precomputed dimensions and masses from Traficom open data. The client loads the index first and fetches each make's JSON when needed.

[Try the live vehicle picker](https://jonime.github.io/fi-vehicle-catalog/) · [React + Vite example](https://github.com/jonime/fi-vehicle-catalog/tree/{{sourceCommit}}/examples/react-vite)

## Install

```sh
npm install {{name}}@{{version}}
```

## Browser quickstart

Copy the package's `data/` directory into your site's static assets. For a project that serves `public/` at the site root, run these commands from the app directory.

```sh
mkdir -p public/vehicle-data
cp -R node_modules/{{name}}/data/. public/vehicle-data/
```

In an app that bundles npm imports, set `baseUrl` to the URL where it serves `index.json` and `makes/`. For a site deployed under a subpath, include it in the URL, for example `/shop/vehicle-data/`.

```js
import { createCatalogClient } from '{{name}}';

const catalog = createCatalogClient({ baseUrl: '/vehicle-data/' });
const makes = await catalog.makes();
const models = await catalog.models('Toyota');
const years = (await catalog.years('Toyota', 'Corolla')).map(({ year }) => year);
const vehicle = await catalog.vehicle('Toyota', 'Corolla', 2019);

console.log({ makes, models, years, medianLengthMm: vehicle?.dimensions.length?.median });
```

For a quick trial, use `https://cdn.jsdelivr.net/npm/{{name}}@{{version}}/data` as `baseUrl` to load the JSON for the installed version from jsDelivr.

## Use local data from Node ESM

Run this in a Node.js ESM project or save it as a `.mjs` file. The loader reads the installed JSON from disk.

```js
import { readFile } from 'node:fs/promises';
import { createCatalogClient } from '{{name}}';

const data = new URL('.', import.meta.resolve('{{name}}/data/index.json'));
const catalog = createCatalogClient({
  baseUrl: data.href,
  fetchJson: async (url) => JSON.parse(await readFile(new URL(url), 'utf8')),
});

const vehicle = await catalog.vehicle('Toyota', 'Corolla', 2019);
console.log(vehicle?.dimensions.length);
```

The package smoke tests use a local file loader in Node.js ESM and browser HTTP requests in a production Vite build.

## API

| API                            | Result or option                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------- |
| `createCatalogClient(options)` | Creates a reusable client with its own index and make caches.                    |
| `baseUrl`                      | Required URL or path to the directory containing `index.json` and `makes/`.      |
| `fetchJson(url)`               | Optional async JSON loader. The default uses `fetch` and checks the HTTP status. |
| `index()`                      | Index with make summaries, generation time, and source metadata.                 |
| `makes()`                      | Make names.                                                                      |
| `make(make)`                   | The make entry with models and years, or `undefined`.                            |
| `models(make)`                 | Model names, or an empty array for an unknown make.                              |
| `years(make, model)`           | First-use year entries, or an empty array for an unknown make or model.          |
| `vehicle(make, model, year)`   | The matching year entry, or `undefined`.                                         |

Pass the exact make and model names returned by the catalog, including case, spacing, and accents. Failed HTTP requests, JSON parsing, and custom-loader errors reject the affected promise. Handle those errors separately from an empty result.

After a load fails, call the catalog again on the same client to retry. Concurrent calls share an in-flight load, and the client caches successful loads.

## Measurements and attribution

The year is the year of first use recorded in the Finnish vehicle register. The catalog groups passenger cars (M1 and M1G) by make, model, and first-use year. The published package includes groups of at least 10 vehicles from one register snapshot.

Length, width, and height use millimetres. Kerb mass (`mass`), technical maximum mass (`technicalMaxMass`), and legal maximum mass (`legalMaxMass`) use kilograms. Each available measurement has a `median`, `min`, `max`, and `n` (the number of vehicles contributing a plausible measurement). The group's `vehicles` count can exceed `n`. An individual car's dimensions can differ from the group median.

A measurement is absent when the group has no plausible value for it. Show it as unavailable. `complete` indicates that length, width, height, and kerb mass are all available. The included `data-manifest.json` records the snapshot date when known, the source archive, and the package's build provenance.

The code is MIT-licensed. The catalog filters, normalizes, and aggregates the source records. Include the following credit when using or publishing the data. The package's `ATTRIBUTION.md` provides the source archive URL and snapshot date.

> Source: Traficom, vehicle register open data ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

[Repository](https://github.com/jonime/fi-vehicle-catalog) · [Issues](https://github.com/jonime/fi-vehicle-catalog/issues) · [Release notes](https://github.com/jonime/fi-vehicle-catalog/releases)

# Finnish vehicle catalog

```sh
npm install {{name}}@{{version}}
```

```ts
import { createCatalogClient } from '{{name}}';

const catalog = createCatalogClient({ baseUrl: '/vehicle-data' });
const makes = await catalog.makes();
const corolla = await catalog.vehicle('Toyota', 'Corolla', 2019);
console.log(makes, corolla?.dimensions.length?.median);
```

## Serve the browser data

For production, copy the installed package's entire `data/` directory into your site's static assets. Keep `index.json` and the `makes/` directory together. Set `baseUrl` to the URL where you serve them on your site's origin, for example `/shop/vehicle-data/`.

For evaluation, set `baseUrl` to `https://cdn.jsdelivr.net/npm/{{name}}@{{version}}/data` to use the JSON for this exact version from jsDelivr.

The client fetches the small index first, then loads and caches individual make files on demand. See the [React + Vite example](https://github.com/jonime/fi-vehicle-catalog/tree/{{sourceCommit}}/examples/react-vite) for an asset-copy script and a make, model, and first-use year picker.

## Use local data from Node ESM

```ts
import { readFile } from 'node:fs/promises';
import { createCatalogClient } from '{{name}}';

const data = new URL('.', import.meta.resolve('{{name}}/data/index.json'));
const catalog = createCatalogClient({
  baseUrl: data.href,
  fetchJson: async (url) => JSON.parse(await readFile(new URL(url), 'utf8')),
});

console.log(await catalog.models('Toyota'));
```

The packaged client is tested in Node.js ESM with a local file loader and in Chromium with the default HTTP loader in a production Vite build. The client includes TypeScript declarations. Repository build scripts require Node.js 24 or newer and use the version in `.nvmrc` in CI.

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

The year is the year of first use recorded in the Finnish vehicle register. Each group aggregates vehicles from one register snapshot. Length, width, and height use millimetres. Kerb mass (`mass`), technical maximum mass, and legal maximum mass use kilograms. Each available measurement has a `median`, `min`, `max`, and `n` (the number of vehicles contributing a plausible measurement). The group's `vehicles` count can exceed `n`.

A measurement is absent when the group has no plausible value for it. Show it as unavailable. `complete` indicates that length, width, height, and kerb mass are all available. The included `data-manifest.json` records the snapshot date when known, the source archive, and the package's build provenance.

Include this credit where you publish or use the data. Source: Traficom, vehicle register open data ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The data was filtered, normalized, and aggregated. The package's `ATTRIBUTION.md` includes the source archive URL and snapshot date.

[Repository](https://github.com/jonime/fi-vehicle-catalog) · [Issues](https://github.com/jonime/fi-vehicle-catalog/issues) · [Release notes](https://github.com/jonime/fi-vehicle-catalog/releases)

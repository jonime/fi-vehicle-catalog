# fi-vehicle-catalog

Build a make → model → first-use year picker for passenger cars in Finnish traffic. The [npm package](https://www.npmjs.com/package/fi-vehicle-catalog) includes a JavaScript ESM client, TypeScript types, and precomputed dimensions and masses from Traficom open data. The client loads a small index and fetches each make's JSON when needed.

[Try the live vehicle picker](https://jonime.github.io/fi-vehicle-catalog/) · [React + Vite example](examples/react-vite/README.md) · [Release notes](https://github.com/jonime/fi-vehicle-catalog/releases)

## Get started

```sh
npm install fi-vehicle-catalog
```

Copy the installed package's `data/` directory into your site's static assets. For a project that serves `public/` at the site root, run these commands from the app directory.

```sh
mkdir -p public/vehicle-data
cp -R node_modules/fi-vehicle-catalog/data/. public/vehicle-data/
```

In an app that bundles npm imports, set `baseUrl` to the URL where it serves the copied `index.json` and `makes/` directory.

```js
import { createCatalogClient } from 'fi-vehicle-catalog';

const catalog = createCatalogClient({ baseUrl: '/vehicle-data/' });
const makes = await catalog.makes();
const models = await catalog.models('Toyota');
const years = (await catalog.years('Toyota', 'Corolla')).map(({ year }) => year);
const vehicle = await catalog.vehicle('Toyota', 'Corolla', 2019);

console.log({ makes, models, years, medianLengthMm: vehicle?.dimensions.length?.median });
```

Use the exact make and model names returned by the client, including accents and case. For Node.js, CDN hosting, and the full API, see the [npm guide source](docs/package-README.md). The release process fills in the package name and version.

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

# React + Vite vehicle picker

Use Node.js 24 or newer. From this directory, install the example dependencies and the catalog release with the parameterless client (0.2 or newer).

```sh
npm ci
npm install --no-save 'fi-vehicle-catalog@^0.2.0'
npm run dev
```

Open the URL Vite prints. Choose a make, model, and first-use year to see the median dimensions and masses. Vite serves the catalog directly from the installed package.

To build and preview the example at `/shop/`, run:

```sh
npm run typecheck
npm run build -- --base /shop/ --manifest
npm run preview -- --base /shop/
```

Open [the production preview](http://localhost:4173/shop/). For a real deployment, serve `dist/` under the path you supplied to `--base`. Vite places the catalog chunks under that path.

## Test a repository build

From the repository root, after committing package source changes:

```sh
npm run download
npm run build
npm run package:stage
npm run package:smoke:browser
```

The smoke check tests the staged tarball in a Node consumer and an isolated copy of this example. It runs the picker in Vite development mode and a production preview under `/shop/`. To install the staged tarball into the checkout’s example, run `npm pack ./dist-pkg --pack-destination .cache` from the repository root, then install the resulting tarball with `npm install --no-save <tarball>` in the example instead of installing from npm.

On a fresh Linux CI image, pass `-- --with-deps` to the browser smoke command to install Chromium’s system libraries.

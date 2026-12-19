# React + Vite vehicle picker

Use Node.js 24 or newer. From this directory, run the example with the pinned public npm release.

```sh
npm ci
npm run dev
```

Open the URL Vite prints. Choose a make, model, and first-use year to see the median dimensions and masses. Both `npm run dev` and `npm run build` copy the installed data into `public/vehicle-data/`. Use `npm run copy:data` to refresh it on demand.

To build and preview the example at `/shop/`, run:

```sh
npm run typecheck
npm run build -- --base /shop/
npm run preview -- --base /shop/
```

Open [the production preview](http://localhost:4173/shop/). For a real deployment, serve the contents of `dist/` under the path you supplied to `--base`. Vite's `BASE_URL` places the catalog requests under the same path.

To verify a repository build, run these commands from the repository root after committing your staged-package source changes:

```sh
npm run download
npm run build
npm run package:stage
npm run package:smoke:browser
```

The smoke check verifies the tarball in the Node consumer, then installs that same tarball into an isolated copy of this example. It type-checks and builds the example, installs headless Chromium if needed, and tests the production preview at `/shop/`. The catalog requests use local files. On a fresh Linux CI image, pass `-- --with-deps` to also install Chromium's system libraries.

# 002 – Set the Node major with `.nvmrc`

## Status

in-progress

## Problem / motivation

The project needs Node ≥ 24 (native TypeScript type stripping, `engines` in `package.json`). Nothing tells version managers (nvm, fnm, asdf, mise) or CI which version to use, so a contributor can run an older Node and get confusing errors.

## Scope and approach

- Add `.nvmrc` containing `24`. Local version managers and CI can select the latest available Node 24.x release.
- Change both workflows to `node-version-file: .nvmrc` in `actions/setup-node` instead of the hard-coded `node-version: 24`.
- Mention `.nvmrc` in the `README.md` Usage section (one line).

## Acceptance criteria

- [ ] `.nvmrc` exists and contains `24`.
- [ ] `build-catalog.yml` and `pages.yml` read the Node version from `.nvmrc`.
- [ ] `README.md` mentions it.

## Out of scope

- Changing `engines.node` in `package.json`.
- Adding `.node-version` (one file is enough).

## How to verify

```sh
cat .nvmrc
grep -n "node-version" .github/workflows/*.yml
npm run typecheck && npm test
```

## Depends on

None.

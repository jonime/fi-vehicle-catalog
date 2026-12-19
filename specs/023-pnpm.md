# 023 – Migrate repository tooling to pnpm

## Status

done

## Scope and approach

- Pin pnpm in `package.json` and import the locked dependency versions into `pnpm-lock.yaml`.
- Use frozen pnpm installs and cache its store in CI. Worktrees share the pnpm store and keep separate `node_modules` directories.
- Audit the pnpm lockfile with the existing high and critical production gate and full-tree job summary.
- Include pnpm inputs in workflow triggers and catalog build fingerprints.
- Keep the npm CLI for packing and testing the npm consumer tarball, registry checks, and Trusted Publishing.

## How to verify

```sh
pnpm install --frozen-lockfile
pnpm run check
node scripts/ci-audit.ts
pnpm run download
pnpm run build
pnpm run sanity
pnpm run site
pnpm run package:stage
pnpm run package:smoke
```

## Depends on

010, 011, 019.

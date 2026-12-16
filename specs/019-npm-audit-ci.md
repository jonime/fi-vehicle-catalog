# 019 – `npm audit` in CI

## Status

todo

## Problem / motivation

Once the npm package exists (spec 018), consumers will install it, so known vulnerabilities in its runtime dependency (`csv-parse` today; the client may add none) and in the dev tooling should be caught in CI. Today the repo is private and nothing consumes it, so this is not urgent before 018.

## Scope and approach

- Add a CI step (in `build-catalog.yml`, or a small separate `audit.yml` on pull requests, pushes to `main` and a weekly schedule) running `npm audit --omit=dev --audit-level=high` as a **blocking** check and `npm audit --audit-level=high` as a **non-blocking** report (`continue-on-error: true`, visible in the job summary).
- Alternatively use `actions/dependency-review-action` on pull requests; choose one and say why in the PR.
- Document in `AGENTS.md` Useful facts how to handle a finding (update the dependency; if no fix exists, add a dated note and an exception with a reason).
- Works together with Dependabot (spec 006).

## Acceptance criteria

- [ ] CI fails on a high or critical vulnerability in production dependencies.
- [ ] Dev-dependency findings are reported but do not block.
- [ ] The step needs no secrets and runs on fork PRs.
- [ ] `AGENTS.md` describes how to handle findings.

## Out of scope

- Fixing existing findings beyond what the audit reports at implementation time.
- Secret scanning, CodeQL.

## How to verify

```sh
npm audit --omit=dev --audit-level=high; echo "exit=$?"
npm run check
```

Open a PR and confirm the audit step runs.

## Depends on

018 (the package must exist); 006 (preferred).

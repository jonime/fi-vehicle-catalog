# 019 – `npm audit` in CI

## Status

todo

## Problem / motivation

The packaged client and the repository's build tooling have different dependency sets. Catch high-severity findings in dependencies installed by consumers, and report findings in catalog build tools and other dev dependencies.

## Scope and approach

- Add a small `audit.yml` workflow on pull requests, pushes to `main`, and a weekly schedule. It runs from the committed lockfile with read-only permissions. Use the consumer dependency boundary from 018 so `npm audit --omit=dev --audit-level=high` blocks for high and critical runtime findings.
- Also run `npm audit --audit-level=high` and show its output in the job summary. Keep that report non-blocking and run it even if the production check finds a vulnerability. Surface registry or command failures separately from vulnerability findings.
- Document triage in `AGENTS.md` Useful facts. Prefer updating the affected dependency. If a fix is unavailable, record the advisory, reason, and review date. Any temporary policy exception requires an explicit change to the audit gate.

## Acceptance criteria

- [ ] CI fails on a high or critical vulnerability in production dependencies.
- [ ] Dev-dependency findings are reported but do not block.
- [ ] The audit runs with read-only permissions and without secrets on fork PRs, and scheduled runs audit the full locked dependency tree.
- [ ] `AGENTS.md` describes how to handle findings.

## Out of scope

- Fixing existing findings beyond what the audit reports at implementation time.
- Secret scanning, CodeQL.

## How to verify

```sh
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high
npm run check
```

Open a PR and confirm the audit step runs.

## Depends on

Required: 018. Recommended: 006 for Dependabot and pinned actions.

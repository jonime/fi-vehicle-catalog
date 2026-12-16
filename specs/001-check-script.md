# 001 – `npm run check` script

## Status

done

## Problem / motivation

Contributors, agents and CI all run `npm run typecheck && npm test` by hand. The command is repeated in `AGENTS.md`, `README.md` and both workflows, and it can drift.

## Scope and approach

- Add `"check": "npm run typecheck && npm test"` to `package.json` scripts.
- Use `npm run check` in `AGENTS.md` ("Run … before finishing"), `README.md` usage block, and the typecheck/test steps in `.github/workflows/build-catalog.yml` and `.github/workflows/pages.yml` (replace the separate steps with one `npm run check` step).
- Later specs that say "run `npm run check`" rely on this script.

## Acceptance criteria

- [ ] `npm run check` runs typecheck, then tests, and fails if either fails.
- [ ] `AGENTS.md`, `README.md` and both workflows use `npm run check` instead of the two separate commands.
- [ ] The check works with dependencies installed and without a downloaded Traficom archive. Existing tests, workflow triggers, and build steps keep their behavior.

## Out of scope

- Adding lint, formatting or audit steps (see specs 007 and 019).

## How to verify

```sh
npm run check
rg -n 'npm run check' AGENTS.md README.md .github/workflows
```

## Depends on

None.

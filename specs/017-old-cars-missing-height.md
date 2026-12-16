# 017 – Old cars missing height: decide and implement

## Status

todo

## Problem / motivation

94.5 % of passenger cars have all four dimensions, but cars registered before 2005 often lack height (`FINDINGS.md` §1 and TL;DR; 97.4–100 % complete for 2005 and newer). The catalog marks such year entries `complete: false`. A web shop customer with an old car may see no height. (Former AGENTS.md backlog item 5.)

## Scope and approach

This is a decision spec; start with analysis, then implement the chosen option.

1. Measure with the current `dist/catalog.json`: how many make/model/year entries and vehicles lack height, by year bucket (<1990, 1990–1999, 2000–2004).
2. Evaluate the options and write the recommendation in the PR description:
   - **A. Leave partial** (current behavior; document that clients must handle missing `height`).
   - **B. Fill from the same model in neighbouring years** (e.g. the median height of the same make+model within ±2 years) and mark the value as estimated (e.g. `estimated: true` on the dimension) so clients can show it differently.
   - **C. Patch from an external source** (needs a license check and owner approval before any data is added; attribution rules apply).
3. Implement the recommended option only if it is A or B. For C, stop and ask the owner before adding external data.
4. For B: put the logic in `src/` with unit tests; do not change the shape of existing fields (add optional ones only); update `src/types.ts`, `README.md` Output section and `FINDINGS.md`.

## Acceptance criteria

- [ ] Analysis numbers and a recommendation are in the PR description.
- [ ] Chosen option A or B is implemented and tested, or the PR states that the owner decision for C is pending.
- [ ] `README.md` and `src/types.ts` describe how missing/estimated heights appear.
- [ ] `npm run check` passes.

## Out of scope

- Importing any external dataset without owner approval.

## How to verify

```sh
npm run check
npm run download && npm run build
npm run report   # if spec 004 is done: share of complete groups before/after
```

## Depends on

None (spec 004 helps with the numbers).

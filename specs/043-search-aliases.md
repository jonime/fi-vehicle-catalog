# 043 – Add shopper aliases supported by search misses

## Status

todo

## Problem / motivation

Search recognizes `vw` and `mercedes` as make prefixes. A shopper may use another short form for the same make. A broad alias can also push a valid model or body style out of the suggestions.

**Start when** [042](042-search-coverage.md) identifies a repeated miss for the same unambiguous make abbreviation across distinct visible choices. Check that substituting the canonical make retrieves each intended choice. If no candidate qualifies, record that finding in 042 and leave this spec queued.

On the 2026-09-30 snapshot at `e68c1fc`, `mb c200` and `mb e220 d` returned no results in model mode. With `Mercedes-Benz` in place of `mb`, C 200 and E 220 d each ranked first. Use these as candidates for the broader review in 042.

## Scope and approach

1. Select one supported abbreviation and record the affected queries, modes, targets and existing results. Check for collisions with other make and model keys. A partial query with several reasonable results, such as `vw golf`, is insufficient evidence for a new alias.
2. In `src/search.ts`, generate an extra combined search key for each eligible choice of that make. Support multiple aliases for a make when needed. Preserve the existing make, model and alias keys and reuse the existing normalization. Keep the keys local to search.
3. Use only visible choices for the selected mode. Preserve exact matches before prefixes, selector order for ties, deduplication by canonical pair and the result limit. Never infer a hidden variant's family or silently remove fuel or body-style words.
4. Retain the motivating cases in `test/fixtures/search-queries.json`. Add collision and negative cases before taking the comparison baseline. Add deterministic tests in `test/search.test.ts` with a small selector, then document supported inputs in `README.md` and `docs/package-README.md`.

## Acceptance criteria

- [ ] For each motivating query the intended pair moves from a miss to the top three. An exact alias plus choice returns the same canonical pair as the full make plus choice. Show the old and new results in the PR.
- [ ] Tests cover case and punctuation, a competing prefix, a duplicate match, separate body styles, a small limit and all three modes. Existing aliases still work. Hidden variants remain hidden.
- [ ] With identical selector and fixture digests, documented examples retain their guarantees and previously passing expected-empty cases still pass. Review every changed result list for unrelated matches or displaced choices. Drop the alias if it introduces an unresolved collision.
- [ ] The packed search entry point and the demo use the same matching logic. Selector bytes, published names, family mappings and the public result shape stay unchanged.

## Out of scope

Register aliases in `data/make-aliases.csv`, fuzzy or substring matching, reordering results by popularity, general translation, new API options and changes to the selector format.

## How to verify

Use the cached register. Run the first three commands with the final fixture before and after the matching change. Save both reports and check their digests before comparing ranks and expected-empty outcomes.

```sh
npm run build:if-stale
npm run split
npm run search:report
npm run check
npm run package:stage
npm run package:smoke
npm run package:smoke:browser
```

Run the package checks on a clean implementation commit. Confirm that selecting the new suggestion in the search demo loads years for its displayed make and choice.

## Depends on

Required 034 and 042. Recommended 041.

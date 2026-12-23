# 039 – Measure search quality with sample queries

## Status

done

## Problem / motivation

The search tests check matching rules and the package smoke test checks that published names are selectable. A shopper usually types only part of a name and sees a limited list. We need to know how often the intended choice appears near the top before changing ranking or aliases.

## Scope and approach

Create a small, reviewed fixture in `test/fixtures/search-queries.json`. Each case records a query, selection mode, expected canonical make and model or family, and a short reason for including it. Keep expected empty results separate from positive cases. Use hand-written examples and label them as such.

| Query        | Mode   | Expected choice | Reason                                       |
| ------------ | ------ | --------------- | -------------------------------------------- |
| `skoda oct`  | model  | Škoda Octavia   | Accent-free prefix                           |
| `vw golf`    | model  | Volkswagen Golf | Shopper alias and exact match                |
| `toyota chr` | model  | Toyota C-HR     | Omitted punctuation                          |
| `bmw 3 ser`  | hybrid | BMW 3 Series    | Family selection                             |
| `bmw 320d`   | family | No results      | An individual variant is hidden in this mode |

Include model-only queries, Mercedes shorthand, similar body styles and ambiguous prefixes. Check the expected names against the selected snapshot. Keep exploratory cases separate from examples guaranteed by [spec 034](034-vehicle-search.md).

Add `npm run search:report` backed by `scripts/search-report.ts`. Use the real search implementation with its default limit and `dist/data/selector.json`. Record the snapshot identifier from the matching build and the fixture revision or digest. For each positive case report the first rank of the exact expected pair, or a miss. Report first-place and top-three hits as counts and fractions of eligible positive cases, overall and by mode. List queries with a lower rank or a miss alongside the returned choices.

When the expected pair is absent from that mode's selector, report it as unavailable and exclude it from the ranking denominator. Show the unavailable count and report an empty denominator as unavailable. Report negative cases separately so they cannot inflate hit rates.

## Acceptance criteria

- [x] A deterministic unit test using a tiny selector covers ranks 1, 3 and 4, a miss, an unavailable target, an empty denominator and a failed negative case.
- [x] Each documented search example has a regression assertion. Adding a shopper alias includes a query case and a matching test.
- [x] The report runs locally without network access after splitting. Missing input produces an actionable error. Repeated runs with the same inputs produce identical results.
- [x] Document the command and initial results in [`CONTRIBUTING.md`](../CONTRIBUTING.md#measure-search-quality), including sample size, snapshot and limitations. Review misses before proposing a ranking change.

## Out of scope

Collecting shopper data, changing search behavior, using hand-written cases as traffic estimates or enforcing an arbitrary score threshold in CI.

## How to verify

```sh
npm run check
npm run build:if-stale
npm run split
npm run search:report
```

Use the cached register. Compare two runs on the same inputs and manually verify the listed results for the example queries. Compare future ranking changes on the same selector and query fixture.

## Depends on

Required 033 and 034.

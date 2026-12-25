# 042 – Expand search coverage for Finnish shoppers

## Status

done

## Problem / motivation

The [initial search report](../CONTRIBUTING.md#measure-search-quality) has 12 positive cases. Only one exercises family mode and two exercise hybrid mode. The same prefix can describe several vehicles, and some Finnish expressions differ from the displayed names. We need examples that distinguish these cases before changing search behavior.

## Scope and approach

- Extend `test/fixtures/search-queries.json` using the existing format and keep the original cases. Target at least 10 available positive cases and three expected-empty cases per selection mode on the chosen snapshot. These are coverage targets for this review. A future snapshot may remove a choice.
- Choose examples from high-volume makes in the [curation report](../CONTRIBUTING.md#curate-make-and-model-names). Include standalone models, separate body styles, grouped BMW and Mercedes-Benz choices, accented names typed without accents and short ambiguous prefixes. Check each positive target against the selector for that mode.
- Include Finnish shorthand and local terms as exploratory cases. Try the same abbreviation with different choices and compare each with the full make. Use the examples below as hypotheses. Confirm the intended choice before including it.
- Label each case `documented` or `exploratory` and give a reason. Keep a desired result that currently fails as a positive case. Reserve expected-empty cases for inputs that should return nothing. Count distinct intents for an ambiguous prefix separately and explain them.

| Query           | Mode   | Intended choice       | What it tests                          |
| --------------- | ------ | --------------------- | -------------------------------------- |
| `mb c200`       | model  | Mercedes-Benz C 200   | Short make prefix                      |
| `mb e220 d`     | model  | Mercedes-Benz E 220 d | Same prefix with a different variant   |
| `bmw 3 sarja`   | family | BMW 3 Series          | Finnish family wording                 |
| `mersu c-sarja` | hybrid | Mercedes-Benz C-Class | Nickname combined with local wording   |
| `bmw 320d`      | hybrid | No results            | A hidden variant cannot imply a family |

## Acceptance criteria

- [x] The expanded fixture meets the per-mode targets. A test in `test/search-report.test.ts` checks the checked-in cases for valid modes, categories, nonblank reasons, complete targets and duplicate cases. Allow one query to have different intended targets. Reject conflicting positive and expected-empty cases in the same mode.
- [x] Use the existing offline report. Record the snapshot, build settings, selector and fixture digests, available and unavailable counts, first-place and top-three results by mode and overall, and expected-empty outcomes in [CONTRIBUTING.md](../CONTRIBUTING.md#measure-search-quality). Keep the original baseline identifiable. Scores from different fixtures cannot establish a ranking improvement.
- [x] Review each miss and lower-ranked result. Distinguish ambiguous intent, missing make aliases, unsupported wording and absent catalog choices. For each candidate alias show results with the full make substituted. Identify candidates for [043](043-search-aliases.md) or explain why none qualify.
- [x] Search behavior, selector data and package exports stay unchanged. Document that the cases are hand-written and cannot estimate shopper traffic.

## Out of scope

Collecting shopper queries, changing aliases or ranking, inferring families from variants, changing catalog names and enforcing a score threshold in CI.

## How to verify

Use one cached archive and the default build settings. Check the original and expanded fixtures separately on the same selector.

```sh
npm run check
npm run build:if-stale
npm run split
npm run search:report
```

Run the expanded report twice and compare the output. Verify the per-mode denominators and review the returned choices for ambiguous inputs against `dist/data/selector.json`. Keep tests independent of generated files.

## Depends on

Required 039.

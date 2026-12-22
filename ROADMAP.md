# Roadmap

The next priority after [vehicle search](specs/034-vehicle-search.md) is to verify the measurements a shopper sees after choosing a result. Then make sure changes to search and the catalog client get tested in the same form that consumers install.

This is a proposed order. The [specs index](specs/README.md) tracks status and dependencies. Each spec describes a separate change with its own acceptance criteria.

## Next steps

| Order | Work                                                               | What we gain                                                                                                  |
| ----- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| 1     | [035 · Catalog integrity](specs/035-catalog-integrity.md)          | Catch impossible measurements, duplicate choices and inconsistent family totals before publishing a snapshot. |
| 2     | [036 · Pull request checks](specs/036-pr-checks.md)                | Exercise the packed client, search and demo when their source changes. Keep unrelated checks fast.            |
| 3     | [037 · Stricter TypeScript checks](specs/037-typescript-checks.md) | Check package code for missing values on every local run, then expand coverage incrementally.                 |
| 4     | [038 · Client and demo recovery](specs/038-client-recovery.md)     | Verify that concurrent requests share work and shoppers can retry a failed lookup without reloading.          |
| 5     | [039 · Search quality](specs/039-search-quality.md)                | Measure how often representative queries put the intended vehicle first or in the first three results.        |

Start with 035. The CI and client tests can proceed independently. Establish the search baseline before changing ranking or adding shopper aliases so reviewers can compare the same queries on the same catalog.

## Optional refactors

Keep the existing package and directory layout. Two focused changes would make the next round of work easier.

- [040 · Extract the demo autocomplete](specs/040-demo-autocomplete.md) before extending keyboard controls or suggestion loading. The recovery tests in 038 cover the interactions most likely to break.
- [041 · Compile the search entry point](specs/041-search-entry.md) before extending the search API. TypeScript can then generate the public declaration directly from the implementation.

## Ideas to revisit

| Signal                                                                        | Possible follow-up                                                                                                                                   |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| The query report shows repeated misses for a common spelling or abbreviation. | Add a focused shopper alias with a regression case. Consider broader matching only after reviewing false positives across body styles and families.  |
| A new snapshot changes popular labels or leaves many vehicles unmapped.       | Use the [curation report](CONTRIBUTING.md#curate-make-and-model-names) to prioritize corrections and compare published counts before and after.      |
| A script or data parser is already being revised.                             | Check its indexed access and optional properties. Extend the stricter compiler settings once the remaining callers handle missing values explicitly. |
| Release planning and publishing start changing independently.                 | Separate pure planning logic from registry and GitHub operations under `scripts/release/`. Preserve the existing CLI and workflow entry points.      |

When priorities change, update this order and link any new [spec](specs/README.md#workflow). Keep completed work in the index.

# Roadmap

The next priority is to find where Finnish shoppers struggle to select the right vehicle. Start with **042** to measure search results and **044** to review the names shoppers see. Both can proceed independently on the same Traficom snapshot.

The [specs index](specs/README.md) tracks status, dependencies and completed work through 041.

## Search and catalog quality

| Priority        | Work                                                                        | Outcome                                                                                                                  |
| --------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| High            | [042 · Expand search coverage](specs/042-search-coverage.md)                | Test Finnish shorthand, similar body styles and family names across all three selection modes. Identify repeated misses. |
| High, after 042 | [043 · Add search aliases for repeated misses](specs/043-search-aliases.md) | Help shoppers find a visible choice by a familiar make abbreviation while preserving existing matches.                   |
| Medium          | [044 · Audit model names](specs/044-model-name-audit.md)                    | Review 156 keys outside the top 30 makes on the current baseline. Prioritize corrections by published vehicle count.     |

The [initial search report](CONTRIBUTING.md#measure-search-quality) put 9 of 12 targets first and 11 in the top three. Only three targets covered family or hybrid mode. The hand-written examples identify gaps in coverage but cannot tell us how often shoppers encounter them.

Start 043 only if 042 shows repeated misses for an unambiguous abbreviation and the full make retrieves the intended choices. Compare the same queries on the same selector before and after the change. If no alias qualifies, keep the findings and leave 043 queued.

Use 044 to separate display issues from possible changes to how vehicles are grouped. Review proposed corrections in focused follow-ups. When a new snapshot changes popular labels, repeat the [curation report](CONTRIBUTING.md#curate-make-and-model-names) to reassess priorities.

## Maintenance

| Priority         | Work                                                                            | When to start                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Medium           | [045 · Extend strict TypeScript checks](specs/045-strict-tooling.md)            | When revisiting scripts or parsers, extend the package checks to catch missing inputs before they affect a build.                                |
| Low, conditional | [046 · Separate release planning from publishing](specs/046-release-modules.md) | When release decisions and publishing operations need independent changes, isolate them while keeping the CLI and publication safeguards intact. |

Neither maintenance item blocks search or curation. Follow the [spec workflow](specs/README.md#workflow) for implementation. Keep completed work in the index and update this order as the reports and priorities change.

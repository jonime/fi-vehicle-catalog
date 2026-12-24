# Roadmap

The next search priority is **043**, which follows up on two Mercedes-Benz abbreviation misses measured in **042**. The **044** review of model names can proceed independently.

The [specs index](specs/README.md) tracks status, dependencies and completed work through 042.

## Search and catalog quality

| Priority | Work                                                                        | Outcome                                                                                                              |
| -------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Complete | [042 · Expand search coverage](specs/042-search-coverage.md)                | Measured Finnish shorthand, body styles and family names across all three selection modes.                           |
| High     | [043 · Add search aliases for repeated misses](specs/043-search-aliases.md) | Test `mb` as a search alias for Mercedes-Benz while preserving existing matches.                                     |
| Medium   | [044 · Audit model names](specs/044-model-name-audit.md)                    | Review 156 keys outside the top 30 makes on the current baseline. Prioritize corrections by published vehicle count. |

The [expanded search report](CONTRIBUTING.md#expanded-coverage-spec-042) found that `mb c200` and `mb e220 d` returned no suggestions and that substituting `Mercedes-Benz` ranked each intended choice first. Compare the same queries on the same selector before and after changing search. The hand-written examples cannot estimate shopper traffic.

Use 044 to separate display issues from possible changes to how vehicles are grouped. Review proposed corrections in focused follow-ups. When a new snapshot changes popular labels, repeat the [curation report](CONTRIBUTING.md#curate-make-and-model-names) to reassess priorities.

## npm releases

The [current workflow](RELEASING.md#automated-releases) checks for a release on every push to `main`. The proposed changes below would batch updates weekly and let maintainers ship urgent fixes sooner. Start 047 independently of search and curation.

| Priority          | Work                                                                       | Outcome                                                                                                                                       |
| ----------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| High              | [047 · Schedule weekly and manual releases](specs/047-release-schedule.md) | Keep merge checks. Publish eligible changes on Mondays at 07:00 UTC or by explicit request on current `main`. Manual runs default to preview. |
| High, after 047   | [048 · Compare package contents](specs/048-package-changes.md)             | Check what consumers would receive before choosing a version. Skip demo-only changes and retain snapshot patches.                             |
| Medium, after 048 | [049 · Preview pending releases](specs/049-release-preview.md)             | Show pending changes, the proposed version and the reasons for publishing, skipping, repairing metadata or stopping for review.               |

An immediate release includes all eligible changes since the last published version. The next weekly run uses that new baseline, so an unchanged package and snapshot produce no additional release.

## Maintenance

| Priority         | Work                                                                            | When to start                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Medium           | [045 · Extend strict TypeScript checks](specs/045-strict-tooling.md)            | When revisiting scripts or parsers, extend the package checks to catch missing inputs before they affect a build.                  |
| Low, conditional | [046 · Separate release planning from publishing](specs/046-release-modules.md) | After 047 and 048, separate planning and publishing if they need independent changes. Preserve the CLI and publication safeguards. |

Neither maintenance item blocks search or curation. Follow the [spec workflow](specs/README.md#workflow) for implementation. Keep completed work in the index and update this order as the reports and priorities change.

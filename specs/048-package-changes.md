# 048 – Check publishable package changes before releasing

## Status

done

## Problem / motivation

PR [#69](https://github.com/jonime/fi-vehicle-catalog/pull/69) changed two demo pages. Its `feat:` title triggered `0.6.0`. Batching releases still allows an unrelated title to cause or inflate a version bump. Use evidence from the package consumers install alongside the intent expressed in commit messages.

## Scope and approach

1. In `scripts/release.ts`, compare the verified npm `latest` tarball with the files npm would pack from `dist-pkg/`. Reuse the registry read and manifest validation. Compare the packed files directly so existing versions work without a new manifest field or a bootstrap release.
2. Implement a deterministic comparison in `scripts/package-data.ts` or a dedicated helper. Record added, removed and changed paths by category. Include shipped JavaScript, generated loaders, declarations and consumer-facing package settings such as exports, module type, entry points, runtime dependencies and engine requirements. Preserve order where it affects resolution, including conditional exports.
3. Retain the existing versioned `dataHash` for the Traficom archive, index choices, selector and per-make data. A changed archive still qualifies for the snapshot patch rule. Treat loader changes caused solely by the generated make inventory as data changes.
4. Ignore staging flags, package version, source commit, generation timestamps, tar metadata and documentation-only differences for release eligibility. Keep attribution and license validation intact. Exclude repository demos, CI and tests from version decisions. Report unknown shipped files or missing comparison inputs for review instead of assuming equality.
5. Apply the same decision in preview and publication. Check for pending metadata repair first. Revalidate the baseline and staged contents before publishing the verified tarball. Update [RELEASING.md](../RELEASING.md#automated-releases) and the [commit guidance](../AGENTS.md#conventions) with the rules below.

| Verified change                               | Decision                                                                                                                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No package or data difference                 | Skip publication even for a mislabeled `feat:` or `fix:` commit.                                                                                               |
| Data or snapshot only                         | Patch by default. Preserve the breaking rule for deliberate public lookup renames or removals.                                                                 |
| Package code, types or runtime settings       | Use the highest applicable Conventional Commit bump from [020](020-automatic-release.md). Flag an unclassified change for review when no release type applies. |
| Both package and data changes                 | Combine the applicable decisions and take the highest bump once.                                                                                               |
| Missing, inconsistent or unsupported baseline | Block publication and explain how to investigate.                                                                                                              |

Use the paths changed by each squash commit since the published baseline to exclude unrelated titles from the bump calculation. Cover package sources, build inputs and data mappings. A skipped demo-only feature must never turn a later package fix or snapshot update into a minor release. Retain the full history for release notes.

When package files change under maintenance titles alone, list the paths and skip an automatic code bump. For example, [041](041-search-entry.md) changed how the search entry point is built. Verify that a behavior-preserving refactor can wait for the next eligible release, including a snapshot patch. Document how to correct a missed feature or fix through a follow-up PR before publication. Keep an unreadable or incomplete comparison separate from a known maintenance change.

## Acceptance criteria

- [x] A fixture reproducing #69 skips publication. Adding a real package fix to that history yields a patch. Adding only a fresh snapshot also yields a patch.
- [x] Tests detect a changed implementation, declaration-only change, export addition or removal, selector-only change and removed make file. They cover mixed batches, reverted changes, intentional breaking changes before and after 1.0 and an unclassified package change.
- [x] Repacking with a different version, timestamp or source commit gives the same comparison. A previous tarball without extra comparison metadata works. An unreadable baseline or unexplained file never produces a publishable plan.
- [x] A dry run identifies changed categories, applicable commits and the reason for the decision. A changed baseline or artifact invalidates the plan. Repair remains possible when the package contents match.

## Out of scope

Changing catalog normalization, replacing the data hash format, changing the schedule, introducing a release framework or automatically publishing a new baseline.

## How to verify

```sh
node --test test/release.test.ts test/package-data.test.ts
npm run check
npm run build:if-stale
npm run package:stage
npm run package:smoke
```

Use a clean commit and cached register for staging. Compare two local packs with the same contents, then vary one input at a time using temporary fixture copies. Exercise both planning and simulated publication against the same fake registry. Include any new helpers and tests in the release workflow's PR filters and lightweight test command.

## Depends on

Required 018, 020 and 047.

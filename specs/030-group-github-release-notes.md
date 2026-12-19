# 030 – Group GitHub release notes

## Status

done

## Problem / motivation

Generated release notes mix documentation and maintenance with package changes. A Traficom update can also trigger a release with no new commits to explain it.

## Scope and approach

Use the squash commit messages between releases to write grouped GitHub release notes. Reuse the version planner's Conventional Commit and breaking change parsing. Include the packaged Traficom snapshot date when catalog data is the only release trigger, and use the same release notes logic when repairing missing GitHub metadata.

## Acceptance criteria

- [x] Release notes group breaking changes, features, bug fixes and performance, catalog data, documentation, and maintenance in that order.
- [x] A breaking marker takes precedence over the commit type. Notes link squash PR references and the GitHub version comparison.
- [x] Data-only releases show the snapshot date from the published manifest, including releases with an empty commit range.

## Out of scope

- Changing version bump rules, editing past releases, or maintaining a separate changelog.

## How to verify

Run `npm run check`. The release tests cover mixed commit types, both breaking marker forms, and data-only release notes.

## Depends on

- [020](020-automatic-release.md)

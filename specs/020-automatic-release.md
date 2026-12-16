# 020 – Automatic npm release

## Status

todo

## Problem / motivation

Spec 018 prepares the npm package but only a manual publish. The owner does not want to cut releases by hand: every merged change and every new Traficom data snapshot should reach npm automatically with a correct semver version.

**Publishing to npm needs the owner's approval.** Prepare everything, but do not add an npm token to the repo. The first `npm publish` (version `0.1.0`) is done by the owner by hand; this spec only automates later releases. Do not enable the publish step until the owner says so (keep it behind a repository variable, see below).

## Versioning rules

- Conventional Commits, enforced on the **PR title** only. PRs are squash-merged so the PR title is the commit on `main`.
- Bump is computed from the commit subjects since the last `v*` tag:

  | Commit type | Bump |
  |---|---|
  | `feat` | minor |
  | `fix`, `perf`, `data` | patch |
  | any type with `!` (e.g. `feat!:`) or a `BREAKING CHANGE:` footer | major |
  | `docs`, `chore`, `ci`, `test`, `refactor`, `build`, `style` | no release |

  The highest bump wins.
- **Data-only release:** if no commit is releasable but the hash of the generated `dist/data` (all files, in sorted order) differs from the hash recorded in the last release, release a **patch**. If the hash is equal, do nothing.
- While the version is `0.x`, breaking changes bump minor instead of major; other rules are unchanged. Switching to `1.0.0` is a manual decision of the owner.
- Make and model slugs are public API. A change that removes or renames an existing make or model slug must be written as a breaking commit (`!`), not as `data:`/`fix:`.

## Scope and approach

- `scripts/release.ts` (native TypeScript, no new dependencies) with the decision logic in a pure, unit-tested function `decideRelease({ lastVersion, commitSubjects, dataHash, lastDataHash }) → { bump: 'major' | 'minor' | 'patch' | null, nextVersion, reason }` in `src/` or `scripts/lib/`. Cover each row of the table, the `0.x` shift, data-only patch, no-op, and slug-breaking notes in `test/`.
- Record the data hash in the package as `dist-pkg/data-manifest.json` (hash + Traficom snapshot date + counts); the script reads the hash of the last release from the latest GitHub Release asset or from the previously published package (`npm view <name> dist.tarball`), whichever 018's layout makes simpler. Document the choice.
- `.github/workflows/release.yml`:
  - triggers: `push` to `main`, weekly `schedule` (after the Monday data build), `workflow_dispatch`;
  - `concurrency` group so two releases never run at once;
  - steps: checkout with full history and tags → `npm ci` → `npm run check` → `download` → `build` → `split` → `sanity` (spec 005) → build package (spec 018) → `node scripts/release.ts` decides → if releasable: `npm version <next> --no-git-tag-version`, `npm publish --provenance --access public`, create tag `v<next>` and a GitHub Release with generated notes;
  - permissions: `contents: write`, `id-token: write` only on this job;
  - authentication: npm **Trusted Publishing** (OIDC), no `NPM_TOKEN`. The owner configures the trusted publisher on npmjs.com for this repo and `release.yml` after the first manual publish;
  - the publish and tag steps run only when repository variable `NPM_RELEASE_ENABLED` is `true`; otherwise the workflow does a dry run (`npm publish --dry-run`) and prints the decision. This is the owner's on/off switch.
- Version in `package.json` stays `0.0.0`-style in git; the workflow sets the version only in the published artifact and the git tag is the source of truth. (If 018 chose otherwise, follow 018 and do not commit from the workflow.)
- PR title check: add `.github/workflows/pr-title.yml` using a pinned `amannn/action-semantic-pull-request` (pin per spec 006) with the types from the table plus `data`.
- Update `AGENTS.md` (Conventions): PR titles and squash commits use Conventional Commits; list the types; state the slug-breaking rule. Update `RELEASING.md` (from 018) to describe the automatic flow and the on/off switch.

## Owner steps (not done by the implementer)

1. Settings → General → Pull Requests: enable squash merging, set default commit message to "Pull request title" (`squash_merge_commit_title: PR_TITLE`); optionally disable merge commits and rebase merging.
2. Publish `0.1.0` manually once (needs spec 018).
3. On npmjs.com → package → Settings → Trusted Publisher: GitHub Actions, repo `jonime/fi-vehicle-catalog`, workflow `release.yml`.
4. Repository variable `NPM_RELEASE_ENABLED=true` when ready.

## Acceptance criteria

- [ ] `decideRelease` is unit-tested for every bump rule, the `0.x` shift, data-only patch and the no-op case.
- [ ] `release.yml` runs end to end in dry-run mode (variable unset) and prints the decision.
- [ ] No npm token is used or stored; publishing uses OIDC trusted publishing and `--provenance`.
- [ ] A failing `sanity` check stops the release.
- [ ] PR title check rejects a non-conventional title.
- [ ] `AGENTS.md` and `RELEASING.md` document the commit types and the flow.
- [ ] `npm run check` passes.

## Out of scope

- Publishing, creating the npm account/package, or moving to `1.0.0`.
- Splitting code and data into two packages (decide in 018).
- semantic-release / release-please.

## How to verify

```sh
npm run check
node scripts/release.ts --dry-run
```

## Depends on

018 (package), 005 (sanity gate), 006 (pinned actions). Needs the owner's approval before any publish step is enabled.

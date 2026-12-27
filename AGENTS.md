# AGENTS.md – handoff guide for contributors and agents

Read `README.md` (package usage) and `FINDINGS.md` (data facts) first. See [`CONTRIBUTING.md`](CONTRIBUTING.md) for repository setup and curation. This file holds decisions, conventions and status. See [Specs (backlog)](#specs-backlog) for when to write a spec.

## Before starting repository work

- Before choosing a spec or changing code, fetch the remote default branch and compare its commit with the local checkout. Read the current remote `AGENTS.md` and spec index before selecting work; do not assume the checkout or its backlog is current. Preserve existing local edits.
- Base the worktree on the verified current remote default branch unless the user explicitly requests another base. If Git cannot fetch, use the GitHub connector to inspect the remote branch and files, and create the branch from that verified commit. Do not overwrite newer remote changes with stale local files.
- If the remote state cannot be verified, stop before choosing a spec or modifying code and explain the limitation to the user.
- Before opening a PR, check the remote default branch again. If it has advanced, reconcile the branch and verify the resulting diff before finishing.

## Goal

Precomputed catalog of make → model → year with dimensions for passenger cars (M1, M1G) in Finnish traffic, for a Finnish web shop where customers pick their car and the dimensions are needed. Output must be small and static (JSON). Do not publish to npm without the owner's approval.

## Decisions (do not change without asking)

- Source: Traficom `Ajoneuvorekisteri.zip` file download, not OData (see `FINDINGS.md` §4). WVTA is not used.
- Year = year of `kayttoonottopvm` (many cars are imported), not registration year.
- BMW and Mercedes-Benz retain each published variant and its own statistics. The default flow selects individual models, with optional family aggregates and family-to-variant selection. Family mappings use canonical display names and preserve identifiable body styles. Variant normalization still unifies spelling (`4 MATIC`→`4MATIC`, `B180`→`B 180`, `xDRIVE`→`xDrive`) and strips junk (Sprinter/Vito/Viano engine codes).
- Model naming policy (decided with the owner): power/battery/trim suffixes collapse into the base model (`ID.4 PRO 150 KW`→`ID.4`, `Enyaq 85X`→`Enyaq`, `XC60 T8 Twin Engine`→`XC60`); body styles stay separate models with unified spelling (`A4 Avant`, `Astra Sports Tourer`, `Leon ST`, `Civic Tourer`); Opel generation letters are dropped (`Astra-G-Caravan`→`Astra Sports Tourer`, `Corsa-E`→`Corsa`); Porsche, MINI and Lexus are grouped into families (Cayenne, Countryman, NX, …); display names use accents and official styling (`Citroën`, `Mégane`, `Mazda3`, Ford `C-MAX`).
- Dimensions are published as median + min + max + n per make/model/year. Implausible values (`src/plausible.ts`) are treated as missing.
- Excluded: non-M1/M1G classes; body types SA (motor caravan), SC (ambulance), SD (hearse) in `src/catalog.ts`; makes in `data/excluded-makes.csv`; groups with fewer than `MIN_VEHICLES` (10) vehicles.
- Node + TypeScript (native type stripping, Node ≥ 24, `erasableSyntaxOnly`: no enums or parameter properties), streaming parse with `csv-parse`. No build step for scripts.
- Large files stay in `.cache/` (git-ignored). Never commit the zip or CSV.

## Conventions

- Prettier formats hand-edited source and documentation. Run `npm run format` to fix formatting and `npm run format:check` to verify it; `npm run check` includes the check. CSV and generated files are excluded.

- Run `npm run hooks:install` to opt in to the pre-commit hook. It runs `npm run check` against the working tree, including unstaged changes. The repository's local Git config is shared by its linked worktrees. Use `SKIP_HOOKS=1 git commit` to bypass the hook for one commit.

- Mapping tables in `data/` are plain CSV with a header, comma-separated, no quoting (so no commas in values). Both key helpers strip accents and uppercase the result. `makeKey` keeps only A–Z and digits. `modelKey` collapses whitespace and keeps punctuation.
  - `make-aliases.csv`: `key,make` – raw make key → canonical display make.
  - `model-overrides.csv`: `make,key,model` – force a display name for a canonical make + model key.
  - `excluded-makes.csv`: `make,reason` – canonical make names to drop.
  - `model-rules.csv`: `make,pattern,replacement,targetMake` – ordered regex rewrites of the model key for a canonical make (JS regex, no commas: use `\x2c` and `\d\d\d?` instead of `{2,3}`). Every matching rule is applied in file order to the result of the previous one; `$1` etc. work in the replacement; the optional `targetMake` moves the vehicles to another make. The canonical make prefix is stripped before the rules run. Rules rewrite the key only: the display name still comes from the most common matching raw spelling, else `prettify`, else an override. Overrides are keyed by the rewritten key.
  - `model-families.csv`: `make,model,family` – canonical display model to optional family for that make. Match published display names exactly and keep an explicit self-mapping when a model name is also its family name.
- Add a test in `test/` for every new rule in `src/normalize.ts` and for new patterns in `data/model-rules.csv`; brand casing that title-casing cannot know goes in `DISPLAY_FIXES` (`src/normalize.ts`) or `model-overrides.csv`. Run `npm run check` before finishing.
- `npm test` validates the mapping tables in `data/`.
- Data language: Traficom field names are Finnish (`kayttoonottopvm`, `korityyppi`, …); code, comments and docs are English.
- Use `dist/unmapped.csv` (columns: make, model, vehicles, allCaps) as the curation worklist. Rows are sorted by vehicle count before the per-year minimum, one per unmapped canonical key. The appended `key,catalogVehicles` columns identify the key and its published vehicle count. Run `npm run report` for curation metrics; rebuild older worklists. `allCaps=true` means the display name was auto-prettified and may need a styling correction. The report measures coverage against the published catalog population.
- Use Conventional Commit PR titles. Mark deliberate renames or removals of public make/model names or make-file paths with `!`. Snapshot-driven changes use the data patch rule.
- Check [the npm release rules](RELEASING.md) before choosing a PR title. Use `chore:` for demo-only work, internal tooling, and behavior-preserving maintenance. Use `feat:` for new package functionality and `fix:` for package bug fixes. The release plan checks the packed difference and each squash commit's paths before applying its title. A snapshot change can trigger a patch independently. Use the PR title as the squash commit subject.
- Use Python/`edit`-style replacements, not BSD `sed -i`, on macOS.

- Run `npm run build:if-stale` to reuse a copied catalog and worklist. Both files and a matching `dist/build-info.json` are required. The fingerprint covers the local archive and source metadata, build code, mapping CSVs, lockfile, and effective `MIN_YEAR` and `MIN_VEHICLES`. Run `npm run download` first to check for a newer snapshot. Generate `dist/data/` separately with `npm run split` or `npm run site`.

## Status

- Spec 045 checks indexed access and optional properties across source and scripts. On the same Traficom snapshot, the catalog entries, worklist, selector and packaged data hash matched the baseline.

- Spec 049 shows the npm release plan in the CLI and Actions job summary, including verified inputs, pending commits, the decision and whether the invocation permits writes.

- Spec 048 compares the npm tarball with the staged package, uses applicable commit titles and the data hash to plan releases, and checks the plan again before publication.

- Spec 047 batches npm releases on Mondays at 07:00 UTC. Manual runs default to read-only preview and can publish the pending batch from current `main`.

- Spec 044 audits 156 published model keys outside the 30 largest makes. `FINDINGS.md` records four spelling corrections for follow-up and identifies grouping candidates and unresolved labels.

- Spec 043 adds `mb` as a Mercedes-Benz search prefix for the choices visible in each selection mode. The comparison report records first-place results for both motivating queries.

- Spec 042 expands the offline search report to 39 available positive cases and nine expected-empty cases across the three selection modes. Full make comparisons confirm `mb` as a candidate for spec 043.

- Spec 041 compiles the public search entry point and its declaration from TypeScript. Package staging generates the private module that imports the selector.

- Spec 040 moves autocomplete state and interactions into `demo/autocomplete.ts`. The search demo still loads the selector on first input and ignores responses for suggestions cleared by a mode change.

- Spec 039 adds an offline search quality report that uses the split selector, with a hand-written query fixture and baseline results in `CONTRIBUTING.md`.

- Spec 038 tests shared make-file requests, retries after a request fails, and same-page search recovery after a selector load fails.

- Spec 037 adds unused-code and control-flow checks to the root TypeScript configuration and checks indexed access and optional properties in the published TypeScript source. `npm run check` runs both configurations.

- Spec 036 runs the packed Node.js and browser smoke checks for pull requests that touch the public API, demo, package integration, or TypeScript configuration. Other catalog source and data changes still use the cached PR build.

- Spec 035 checks measurement bounds and sample counts, unique catalog choices, and family membership and totals in `npm run sanity`. The sanity summary counts each published model-year once.

- Spec 034 adds the optional `/search` package entry point and keyboard-accessible demo autocomplete using the compact selector in all three selection modes.

- Spec 033 adds an opt-in `data/selector.json` for make and model dropdowns. The file includes grouped choices where they differ and ships in the npm package and static site.

- Spec 032 adds optional family and hybrid selection to the package and demo. BMW and Mercedes-Benz family statistics pool measurements from published variants.

- Spec 031 packages a zero-config client for Vite and Node.js. Vite serves the catalog with the app and each make loads on demand.

- Spec 030 groups GitHub release notes by Conventional Commit type and shows the packaged Traficom snapshot date for data-only releases.

- The repository README starts with package integration. `CONTRIBUTING.md` covers repository setup and curation, and the staged npm README provides a standalone consumer guide.

- Spec 029 gives npm up to 20 minutes to make a published version available and update the latest tag before the workflow records the GitHub release.

- Spec 028 runs release and download tests and workflow lint on PRs. Full release planning runs on pushes to `main`, weekly runs, and manual dispatches.

- Spec 027 shares one Traficom cache entry per verified snapshot across catalog builds, Pages, and npm releases.

- Spec 025 adds the npm consumer guide, a React + Vite example, and a production browser smoke check against the staged tarball.

- Spec 026 lets the next catalog call retry a failed index load on the same client.

- Spec 024 runs the Conventional Commit title check on `pull_request` under GitHub's default Actions event policy.

- Spec 023 reuses the Traficom archive across npm release runs when its HTTP validators match.

- The first public release is [fi-vehicle-catalog@0.1.0](https://www.npmjs.com/package/fi-vehicle-catalog/v/0.1.0), published manually from the September 30, 2026 Traficom snapshot. See `RELEASING.md` for the verified baseline and publication gate.

- Spec 022 saves catalog baselines from main builds and shows deltas on pull requests with matching inputs.

- Spec 017 documents measured height gaps. The September 2026 snapshot has 103 published groups without height, covering 2,999 vehicles.

- Spec 012 builds the catalog on source and data pull requests when the Traficom cache is available. The job summary reports curation metrics or a cache-miss notice, and same-repository pull requests get an updated comment.

- Spec 011 shares catalog build steps between the catalog and Pages workflows.

- Spec 010 reuses compatible dependency installs when setting up worktrees.

- Spec 009 lets new worktrees reuse complete catalog builds with matching inputs.

- The Pages deployment waits for GitHub to list the artifact uploaded by the build job. Traficom requests retry transient connection failures and server errors (spec 021).

- Spec 008 adds an opt-in pre-commit hook that runs `npm run check`.

- Spec 007 adds Prettier and editor settings, with formatting enforced by `npm run check`.

- Pages deployments and catalog builds use concurrency groups; active runs are allowed to finish.

- Spec 019 audits the committed npm lockfile in CI. High and critical production findings fail the gate, and the full-tree report appears in the job summary.

- Spec 006 pins external Actions to commit SHAs and configures Dependabot updates.

- Spec 005 checks full catalog builds against fixed minimums; the 2026-09-30 register snapshot produced 64 makes, 1,526 models, 9,898 combinations, 2,613,099 catalog vehicles and 99.89% completeness.

- Spec 004 adds a curation report and per-key published vehicle counts.

- Spec 003 validates mapping CSV files during tests and loading.

- Spec 002 uses `.nvmrc` to select Node 26 locally and in CI; the minimum supported version remains Node 24.

- Spec 001 adds `npm run check` for typechecking and tests locally and in CI.
- The 20 drafts were reviewed against the current pipeline. Implementation status and prerequisites are tracked in the specs index.
- Pipeline works end to end locally (~1 min for 5.26 M rows) and in GitHub Actions.
- Spec 020 plans npm releases from Conventional Commit messages and the staged data hash. Automated publication requires owner enablement and verification of the published baseline. See `RELEASING.md`.

- Spec 018 stages a private npm package with the client, declarations, split data, and a release manifest. CI packs and tests it in an isolated consumer.

- Last build: ~2.73 M passenger cars before model/year filtering; published catalog totals are recorded above.
- Spec 016 recovers 306 Mercedes-Benz rows from exact validated register designations, adding 332 published vehicles on the fixed snapshot.

- Per-make output: `npm run split` writes `dist/data/index.json` + `makes/<slug>.json`; The npm client uses the split files through a generated loader. The static demo uses a local JSON loader. Demo in `demo/` (plain HTML/TS, bundled by esbuild via `npm run site` into `site/`), deployed by `.github/workflows/pages.yml` on relevant pushes, weekly, or manually.
- Spec 015 merges 26 register keys for confirmed powertrain and trim variants. The September 2026 snapshot gained 99 published vehicles while retaining separate body styles and BMW and Mercedes-Benz variants.

- Spec 014 reviewed 845 high-volume model labels across the 30 largest makes and corrected 32 display names. The 181 affected make/model/year entries retained their dimensions and vehicle counts.

- Spec 013 consolidates confirmed make aliases and routes unprefixed Jaguar I-PACE entries. The fixed-snapshot comparison added 108 vehicles to existing groups and retained 64 makes.

- Normalization covers the ~40 largest makes (reviewed model by model with the rules in `data/model-rules.csv`); BMW and Mercedes-Benz default to individual variant selection. Makes beyond the top ~40 still have unreviewed tail entries. Judgement calls to re-check: Opel `CC` hatchbacks merged into the base model, `Astra Station Wagon`/`Caravan` merged into `Astra Sports Tourer`, Volvo `242`/`244`→`240`, Yaris/Jazz/Mondeo `Hybrid` collapsed, Mercedes `electric drive`→`B Electric Drive`, Smart `1`/`3`→`#1`/`#3`, Kia `KM`/`BL`/`JB`→Sportage/Sorento/Rio.

## Specs (backlog)

Small, self-contained changes can go straight to a PR. Document what changed, why, and how you verified it in the PR description. This covers focused fixes, docs and test updates, and routine CI or release maintenance when the PR description captures the full scope and expected behavior. These PRs can skip the numbered spec, index entry, and `AGENTS.md` Status entry. Normal checks still apply.

Write a spec when a change needs design decisions agreed in advance, coordinated work across PRs, or a rollout or migration plan. Follow the [spec workflow](specs/README.md) for work already tracked in the backlog. Keep each spec scoped to its own worktree and PR. When completing a spec, mark it `done` and update the index and `AGENTS.md` Status section in the same PR.

## Creating pull requests in Codex Cloud

- If Git push or `gh` cannot access GitHub, check whether the GitHub connector is available and has access to this repository. A failed CLI login does not necessarily mean the connector is unavailable.
- Use the connector to create a branch from the current `main`, commit the reviewed changes to it, and open the PR. For multiple files, its Git tree and commit tools can create one commit; preserve unrelated changes on `main` and verify the resulting diff. If `main` advances, reconcile the branch before finishing.
- Attach the PR to the chat using the Codex Tasks attachment tool when available. Do not copy tokens or credentials into files or tool output.

## Useful facts

- New worktree sessions run `bash scripts/worktree-setup.sh`. Run it in the main checkout first to record a completed install. The script reuses a matching local install, copies a matching main-checkout install, or runs `npm ci`. Each worktree has its own `node_modules`. The completion stamp tracks the manifests, Node and npm versions, platform, architecture, and npm install options. A standalone `npm ci` clears the stamp.

- Review npm audit findings in the Actions job summary. Prefer updating the affected dependency. If no fix is available, record the advisory, reason and review date. Temporary policy exceptions require an explicit change to the audit gate.

- GitHub Actions are SHA-pinned; Dependabot proposes updates weekly.

- `scripts/download.ts` checks the remote ETag or Last-Modified and size before reusing a cached register snapshot.
- Exploration data (`.cache/exploration/`: `ajo.utf8.csv`, `v.db` DuckDB, `wvta.zip`) is optional and can be deleted to save ~7 GB.

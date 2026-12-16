# AGENTS.md – handoff guide for contributors and agents

Read `README.md` (usage) and `FINDINGS.md` (data facts) first. This file holds decisions, conventions and status; planned work lives in [`specs/`](specs/README.md). **Keep the Status section and the specs index (`specs/README.md`) up to date when you finish work.**

## Goal

Precomputed catalog of make → model → year with dimensions for passenger cars (M1, M1G) in Finnish traffic, for a Finnish web shop where customers pick their car and the dimensions are needed. Output must be small and static (JSON). Do not publish to npm without the owner's approval.

## Decisions (do not change without asking)

- Source: Traficom `Ajoneuvorekisteri.zip` file download, not OData (see `FINDINGS.md` §4). WVTA is not used.
- Year = year of `kayttoonottopvm` (many cars are imported), not registration year.
- BMW and Mercedes-Benz are NOT grouped into series/classes: variants differ in weight, so each `kaupallinenNimi` stays its own model (the former `familyOf` was removed).
- Dimensions are published as median + min + max + n per make/model/year. Implausible values (`src/plausible.ts`) are treated as missing.
- Excluded: non-M1/M1G classes; body types SA (motor caravan), SC (ambulance), SD (hearse) in `src/catalog.ts`; makes in `data/excluded-makes.csv`; groups with fewer than `MIN_VEHICLES` (10) vehicles.
- Node + TypeScript (native type stripping, Node ≥ 24, `erasableSyntaxOnly`: no enums or parameter properties), streaming parse with `csv-parse`. No build step for scripts.
- Large files stay in `.cache/` (git-ignored). Never commit the zip or CSV.

## Conventions

- Mapping tables in `data/` are plain CSV with a header, comma-separated, no quoting (so no commas in values). Keys are produced by `makeKey` / `modelKey` (accents stripped, upper-case, punctuation removed).
  - `make-aliases.csv`: `key,make` – raw make key → canonical display make.
  - `model-overrides.csv`: `make,key,model` – force a display name for a canonical make + model key.
  - `excluded-makes.csv`: `make,reason` – canonical make names to drop.
- Add a test in `test/` for every new rule in `src/normalize.ts`. Run `npm run typecheck && npm test` before finishing.
- Data language: Traficom field names are Finnish (`kayttoonottopvm`, `korityyppi`, …); code, comments and docs are English.
- Use `dist/unmapped.csv` (columns: make, model, vehicles, allCaps) as the curation worklist: rows are sorted by vehicle count; `allCaps=true` means the display name was auto-prettified and may be wrong (e.g. `Rav4`, `T-roc`).
- Use Python/`edit`-style replacements, not BSD `sed -i`, on macOS.

## Status

- Pipeline works end to end locally (~1 min for 5.26 M rows) and has a CI workflow (not yet run on GitHub).
- Last build: ~2.73 M passenger cars, ~8,400 combinations, 70 makes, ~1,300 models. 99.8 % of kept vehicles belong to combinations with all four dimensions.
- Per-make output: `npm run split` writes `dist/data/index.json` + `makes/<slug>.json`; `src/index.ts` is the browser-safe client (`createCatalogClient`). Demo in `demo/` (plain HTML/TS, bundled by esbuild via `npm run site` into `site/`), deployed by `.github/workflows/pages.yml` (not yet run; needs Pages source set to "GitHub Actions").
- Normalization covers the top makes reasonably; BMW/Mercedes are listed per variant (no family grouping).

## Specs (backlog)

Planned work is tracked as one markdown file per task in [`specs/`](specs/README.md) (index, suggested order, template and workflow are in `specs/README.md`). Implement a spec in its own worktree/PR; the PR sets the spec's Status to `done` and updates the index. Specs must respect the Decisions above; add a new spec instead of widening an existing one.

## Useful facts

- Register snapshot is updated roughly monthly; `scripts/download.ts` compares the remote size to the cached file.
- Exploration data (`.cache/exploration/`: `ajo.utf8.csv`, `v.db` DuckDB, `wvta.zip`) is optional and can be deleted to save ~7 GB.

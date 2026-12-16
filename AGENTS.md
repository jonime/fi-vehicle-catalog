# AGENTS.md – handoff guide for contributors and agents

Read `README.md` (usage) and `FINDINGS.md` (data facts) first. This file holds decisions, conventions, status and the backlog. **Keep the Status and Backlog sections up to date when you finish work.**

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

## Backlog (rough priority)

1. Curate `data/make-aliases.csv`: merge `Datsun-Nissan`, `Lada-Vaz`→Lada, `Ford-CNG-Technik`→Ford, `Jaguar Land Rover Limited`, `GM Daewoo`→Daewoo, etc. Check the full make list in `dist/catalog.json`.
2. Work through `dist/unmapped.csv` for the top-30 makes: add `model-overrides.csv` rows (casing of acronyms, e.g. `GTI`, `CX-5`, `ID.3`), measure how many rows remain.
3. Strip variant junk from model names (`Hiace 2.5 D-4D…`, `ID. BUZZ GTX…`, `S60 T6 Twin Engine`, `V40 (cross Country)`, `CLE 300 4MATIC`); consider more family rules (Volvo, VW, Audi, old Mercedes `190E`, `300 SL`, `R 280 CDI`, old Volvo numbers).
4. Mercedes cars with missing `kaupallinenNimi` (~10,900) are dropped; consider recovering the class from `mallimerkinta`.
5. Old cars (<2005) are often missing height: decide on patching (external source) or leaving partial.
6. Finish the npm package (client API and per-make layout exist; still needs `exports`/`files`, type declarations, data bundling) and the release process (needs owner approval, attribution to Traficom CC BY 4.0).
7. Add a basic sanity check to CI (e.g. fail if the number of makes/combinations drops sharply versus expectations).

## Useful facts

- Register snapshot is updated roughly monthly; `scripts/download.ts` compares the remote size to the cached file.
- Exploration data (`.cache/exploration/`: `ajo.utf8.csv`, `v.db` DuckDB, `wvta.zip`) is optional and can be deleted to save ~7 GB.

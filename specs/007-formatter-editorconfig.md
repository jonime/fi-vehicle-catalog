# 007 – Formatter (Prettier or Biome) and `.editorconfig`

## Status

todo

## Problem / motivation

There is no formatter or editor config; style is kept by hand. Diffs from different contributors and agents can differ in quotes, line width and whitespace.

## Scope and approach

- Add `.editorconfig` (UTF-8, LF, final newline, 2-space indent for `ts`, `json`, `yml`, `md`; do not enforce trailing-whitespace trimming in `*.md` and keep CSV files untouched).
- Choose **one** tool. Default: Prettier (widely known). Biome is acceptable if it is a single dev dependency with less config; record the choice in the spec PR. Match the existing style first (single quotes, semicolons, ~150 column width – check `src/` and set options to what the code already uses, so the formatting commit stays small).
- Add the dev dependency, a config file, and scripts `format` (write) and `format:check` (no write). Ignore `dist/`, `site/`, `.cache/`, `node_modules/`, `package-lock.json` and `data/*.csv`.
- Run the formatter once over the repo in a **separate commit** so reviewers can skip it.
- Include `format:check` in `npm run check` (spec 001) so CI enforces it.
- Document in `AGENTS.md` Conventions.

## Acceptance criteria

- [ ] `npm run format:check` passes on the whole repo; `npm run format` fixes violations.
- [ ] `npm run check` (and so CI) fails on unformatted code.
- [ ] Formatting-only changes are in their own commit.
- [ ] `data/*.csv` are not touched by the formatter.

## Out of scope

- Lint rules beyond formatting (add a separate spec if wanted).
- Pre-commit hook (spec 008).

## How to verify

```sh
npm run format:check
npm run check
git diff --stat main -- data   # empty
```

## Depends on

001.

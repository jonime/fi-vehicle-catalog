#!/usr/bin/env bash
set -euo pipefail

# Read all changed paths, including both sides of renames, from git diff -z.
mode=checks-only
while IFS= read -r -d '' path; do
  case "$path" in
    demo/* | src/search.ts | src/search-entry.ts | src/selector-loader.d.ts | \
      src/client.ts | src/types.ts | src/catalog-loader.d.ts | src/index.ts | \
      tsconfig.json | tsconfig.package.json | tsconfig.tooling.json | scripts/package*.ts | docs/package-README.md | \
      examples/react-vite/* | package.json | package-lock.json | .github/workflows/build-catalog.yml)
      mode=full
      ;;
    src/*|data/*)
      if [[ "$mode" == 'checks-only' ]]; then
        mode=cached-pr
      fi
      ;;
  esac
done
printf '%s\n' "$mode"

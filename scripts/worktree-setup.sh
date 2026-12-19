#!/usr/bin/env bash
set -euo pipefail

root=$(git rev-parse --show-toplevel)
cd "$root"

# Each worktree gets its own links while pnpm reuses packages from the shared store.
exec pnpm install --frozen-lockfile

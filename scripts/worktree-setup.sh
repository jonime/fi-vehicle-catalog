#!/usr/bin/env bash
set -euo pipefail

root=$(git rev-parse --show-toplevel)
cd "$root"

stamp=.worktree-install-stamp
npm_version=$(npm --version)
fingerprint=$(
  npm config list --json | node --input-type=module -e '
    import { createHash } from "node:crypto";
    import { readFileSync } from "node:fs";

    const config = JSON.parse(readFileSync(0, "utf8"));
    // Include options that can change the installed tree or how it is built.
    const keys = [
      "omit", "include", "production", "only", "also", "dev", "optional",
      "install-strategy", "install-links", "legacy-bundling", "global-style",
      "legacy-peer-deps", "strict-peer-deps", "prefer-dedupe", "bin-links",
      "ignore-scripts", "allow-scripts", "allow-scripts-pin", "strict-allow-scripts",
      "dangerously-allow-all-scripts", "script-shell", "node-options", "node-gyp",
      "os", "cpu", "libc", "force", "engine-strict", "workspace", "workspaces",
      "include-workspace-root", "global", "umask"
    ];
    const inputs = [
      readFileSync("package.json", "utf8"),
      readFileSync("package-lock.json", "utf8"),
      process.version, process.argv[1], process.platform, process.arch,
      process.env.NODE_ENV,
      keys.map((key) => [key, config[key]])
    ];
    console.log(createHash("sha256").update(JSON.stringify(inputs)).digest("hex"));
  ' "$npm_version"
)

matches_install() {
  local modules=$1
  [[ -d "$modules" && ! -L "$modules" && -f "$modules/$stamp" ]] &&
    [[ $(cat "$modules/$stamp") == "$fingerprint" ]]
}

mkdir -p .cache
lock=.cache/worktree-setup.lock
if ! mkdir "$lock" 2>/dev/null; then
  echo "Could not acquire the dependency setup lock at $lock." >&2
  exit 1
fi

stage=
cleanup() {
  if [[ -n "$stage" ]]; then
    rm -rf "$stage"
  fi
  rmdir "$lock"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

if matches_install node_modules; then
  echo "Reused this worktree's node_modules."
  exit 0
fi

copy_install() {
  case "$(uname -s)" in
    Darwin) cp -cR "$1" "$2" ;;
    Linux) cp -a --reflink=auto "$1" "$2" ;;
    *) return 1 ;;
  esac
}

# Git lists the main checkout first. NUL separation preserves its path verbatim.
if IFS= read -r -d '' first_entry < <(git worktree list --porcelain -z) &&
  [[ "$first_entry" == "worktree "* ]]; then
  main=${first_entry#worktree }
  source_modules="$main/node_modules"
  if [[ "$main" != "$root" ]] && matches_install "$source_modules" &&
    stage=$(mktemp -d .cache/worktree-setup.XXXXXX); then
    # Certify the copy only after it has been moved into place.
    if copy_install "$source_modules" "$stage/node_modules" &&
      matches_install "$stage/node_modules" && matches_install "$source_modules" &&
      rm "$stage/node_modules/$stamp" && rm -rf node_modules &&
      mv "$stage/node_modules" node_modules; then
      printf '%s\n' "$fingerprint" > "node_modules/$stamp"
      echo "Copied node_modules from the main checkout."
      exit 0
    fi
    rm -rf "$stage"
    stage=
  fi
fi

if [[ -L node_modules ]]; then
  rm node_modules
fi
rm -f "node_modules/$stamp"
npm ci --no-dry-run --no-package-lock-only
printf '%s\n' "$fingerprint" > "node_modules/$stamp"
echo "Installed node_modules with npm ci."

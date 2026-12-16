#!/bin/sh
set -eu
root=${COPILOT_ROOT_PATH:-}
[ -n "$root" ] || exit 0

mkdir -p .cache
for path in .cache/Ajoneuvorekisteri.zip .cache/source.json; do
  if [ -f "$root/$path" ] && [ ! -e "$path" ]; then
    cp -c "$root/$path" "$path" 2>/dev/null || cp "$root/$path" "$path"
  fi
done

# Never certify a mixture of local and copied outputs. Copy the marker last.
set -- dist/catalog.json dist/unmapped.csv dist/build-info.json
for path do
  [ -f "$root/$path" ] && [ ! -e "$path" ] || exit 0
done
mkdir -p dist
for path do
  cp "$root/$path" "$path"
done

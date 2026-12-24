#!/usr/bin/env bash
# Writes the file t3extensions.com and `npx t3extensions install` read, next to the finished build:
#   app/listing.sh v1.2.0 0.1.17 <folder with dot-moon.tgz>
# The words are in listing.json. This adds what changes with every release.
set -euo pipefail
tag=$1 t3=$2 dir=$3
here=$(cd "$(dirname "$0")" && pwd)

sha=$(sha256sum "$dir/dot-moon.tgz")   # on its own line, so a missing file stops this
jq --arg tag "$tag" --arg t3 "$t3" --arg sha "${sha%% *}" --arg day "$(date -u +%F)" '
  .repo as $repo
  | . + {
      t3Versions: [$t3],
      install: {
        type: "github-release",
        url: "\($repo)/releases/download/\($tag)/dot-moon.tgz",
        sha256: $sha
      },
      updatedAt: $day
    }
  | .screenshots |= map(.src |= "https://raw.githubusercontent.com/404-nan/t3-dot-moon/\($tag)/media/\(.)")
' "$here/listing.json" > "$dir/t3-dot-moon.json"

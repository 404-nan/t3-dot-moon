#!/usr/bin/env bash
# Writes the files `npx t3extensions install` reads, next to the finished builds:
#   app/listing.sh v1.1.1 0.1.17 <folder with dot-moon-en.tgz and dot-moon-ja.tgz>
set -euo pipefail
tag=$1 t3=$2 dir=$3
here=$(cd "$(dirname "$0")" && pwd)

for lang in en ja; do
  sha=$(sha256sum "$dir/dot-moon-$lang.tgz" | cut -d' ' -f1)
  name=dot-moon
  [ "$lang" = en ] || name=dot-moon-$lang
  jq --arg lang "$lang" --arg name "$name" --arg tag "$tag" --arg t3 "$t3" --arg sha "$sha" --arg day "$(date -u +%F)" '
    "https://github.com/404-nan/t3-dot-moon" as $repo
    | {
        "$schema": "https://t3extensions.com/schema/frontend.json",
        name: $name
      }
    + .[$lang]
    + {
        author: { name: "404-nan", handle: "@404-nan", url: "https://github.com/404-nan" },
        repo: $repo,
        t3Versions: [$t3],
        tags: ["captains", "board", "drag-and-drop", "sidebar", "theme", "japanese"],
        install: {
          type: "github-release",
          url: "\($repo)/releases/download/\($tag)/dot-moon-\($lang).tgz",
          sha256: $sha
        },
        updatedAt: $day
      }
    | .screenshots |= map(.src |= "https://raw.githubusercontent.com/404-nan/t3-dot-moon/\($tag)/media/\(.)")
  ' "$here/listing.json" > "$dir/t3-$name.json"
done

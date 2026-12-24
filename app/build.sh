#!/usr/bin/env bash
# Builds Dot Moon's front end from T3 Code's source.
#   app/build.sh 0.1.17        English, .build/dot-moon-en.tgz
#   app/build.sh 0.1.17 ja     Japanese, .build/dot-moon-ja.tgz
# OWN=my.mjs app/build.sh ...  adds your own changes (a list like the ones in edits.mjs) and
#   keeps T3 Code's name and icons. That one is for you only: T3 Code's TRADEMARK.md does not
#   let you hand it out.
# Needs git, node and Vite+ (https://viteplus.dev/guide/).
set -euo pipefail

app="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
version="${1:-}"
version="${version#v}"
language="${2:-en}"
own="${OWN:+$(realpath "$OWN")}"
say() { printf '\n%s\n' "$*"; }
die() { printf '\n%s\n' "$*" >&2; exit 1; }

[ -n "$version" ] || die "Add the version of T3 Code: app/build.sh 0.1.17"
case "$language" in en|ja) ;; *) die "The language is en or ja, not $language." ;; esac
command -v vp >/dev/null || . "$HOME/.config/vite-plus/env" || die "Install Vite+ first: https://viteplus.dev/guide/"

name="dot-moon-$language${own:+-own}"
work="${BUILD_DIR:-$app/../.build}"
mkdir -p "$work"
work="$(cd "$work" && pwd)"
src="$work/t3code-$version"
dist="$work/$name"

exec 9>"$work/lock"
flock 9                           # one build at a time
renice -n 15 -p $$ >/dev/null     # other work on this machine goes first

say "Getting T3 Code $version"
if ! git -C "$src" rev-parse --quiet --verify "v$version^{commit}" >/dev/null 2>&1; then
  rm -rf "$src"
  git -c advice.detachedHead=false clone --quiet --depth 1 --branch "v$version" \
    https://github.com/pingdotgg/t3code.git "$src" || die "T3 Code has no release tag v$version."
fi
cd "$src"
git reset --quiet --hard "v$version"
git clean -fdq

patch=""
while read -r candidate; do
  if git apply --check "$candidate" 2>/dev/null; then patch="$candidate"; break; fi
done < <(ls "$app/patches/$version.patch" 2>/dev/null; ls "$app"/patches/*.patch | sort -rV)
[ -n "$patch" ] || die "No patch fits T3 Code $version.
Look for a new one in https://github.com/SoulSniper-V2/captains/tree/main/src/patches first.
If there is none, apply the newest app/patches/*.patch in $src with git apply --3way,
fix it, and save it as app/patches/$version.patch."
say "Patch: $(basename "$patch")"
git apply "$patch"
cp -R "$app/captains" apps/web/src/components/
cp "$app"/../dist/dot-moon.{json,webp} apps/web/src/components/captains/
node "$app/edits.mjs" .
cp .env.example .env              # without it, T3 Connect looks switched off

node_version="$(node -p 'require("./package.json").engines.node')"
with_node() { vp env exec --node "$node_version" "$@"; }
check() { with_node vp run check --no-fmt --no-lint apps/web; }
say "Installing packages (Node $node_version)"
with_node vp i
say "Checking types and running the tests"
check
(cd apps/web && with_node vp test run src/components/captains)
if [ "$language" != en ] || [ -n "$own" ]; then
  say "Applying ${language}${own:+ and $(basename "$own")}"
  [ "$language" = en ] || node "$app/edits.mjs" . "$language"
  [ -z "$own" ] || node "$app/edits.mjs" . "$own"
  check
fi
say "Building"
(cd apps/web && APP_VERSION="$version" T3CODE_WEB_SOURCEMAP=0 with_node vp build --outDir "$dist" --emptyOutDir)
if [ -n "$own" ]; then
  with_node node scripts/apply-web-brand-assets.ts production "$dist"
else
  cp "$app"/brand/*.png "$app/brand/favicon.ico" "$dist/"
  cp "$app/../LICENSE" "$dist/LICENSE.txt"
  if grep -rlF "M33.4509 93V47.56" "$dist"; then die "T3's wordmark is still in the files above."; fi
fi
echo "$version" > "$dist/t3-version.txt"
tar -czf "$dist.tgz" -C "$dist" .
say "Done: $dist.tgz"

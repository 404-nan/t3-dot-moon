#!/usr/bin/env bash
# Installs Dot Moon for the T3 Code desktop app on macOS and Linux.
#   curl -fsSL https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.sh | bash
#   curl -fsSL https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.sh | bash -s -- ja
# It writes to two places: ~/dot-moon (the interface) and ~/.t3/userdata/themes (the theme).
set -euo pipefail

from="${DOT_MOON_FROM:-https://github.com/404-nan/t3-dot-moon/releases/latest/download}"
dir="$HOME/dot-moon"
themes="$HOME/.t3/userdata/themes"
say() { printf '\n%s\n' "$*"; }
die() { printf '\n%s\n' "$*" >&2; exit 1; }

system_language() {
  local first
  first="$(defaults read -g AppleLanguages 2>/dev/null | sed -n 2p || true)"
  case "${first:-${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}}" in ja*|*\"ja*) echo ja ;; *) echo en ;; esac
}

sha256() { if command -v sha256sum >/dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }

copy() {
  if command -v pbcopy >/dev/null; then printf %s "$1" | pbcopy
  elif [ -n "${WAYLAND_DISPLAY:-}" ] && command -v wl-copy >/dev/null; then printf %s "$1" | wl-copy
  elif [ -n "${DISPLAY:-}" ] && command -v xclip >/dev/null; then printf %s "$1" | xclip -selection clipboard
  else return 1; fi >/dev/null 2>&1
}

main() {
  local language="${1:-$(system_language)}" file copied=""
  case "$language" in en|ja) ;; *) die "The language is en or ja, not $language." ;; esac
  if [ -e "$dir" ] && [ ! -f "$dir/t3-version.txt" ]; then
    die "$dir is already there and isn't Dot Moon. Move it and run this again."
  fi

  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp" "$dir.new"' EXIT
  say "Getting Dot Moon"
  for file in SHA256SUMS "dot-moon-$language.tgz" dot-moon.json dot-moon.webp; do
    curl -fsSL "$from/$file" -o "$tmp/$file" || die "Couldn't download $file. Check your connection and run this again."
  done
  for file in "dot-moon-$language.tgz" dot-moon.json dot-moon.webp; do
    grep -qxF "$(cd "$tmp" && sha256 "$file")" "$tmp/SHA256SUMS" || die "$file didn't download correctly. Run this again."
  done

  # Unpack beside the old one and swap, so an open T3 Code never loads half of it.
  rm -rf "$dir.new"
  mkdir "$dir.new"
  tar -xzf "$tmp/dot-moon-$language.tgz" -C "$dir.new"
  rm -rf "$dir"
  mv "$dir.new" "$dir"
  mkdir -p "$themes"
  cp "$tmp/dot-moon.json" "$tmp/dot-moon.webp" "$themes/"

  if [ "$language" = ja ]; then
    copy "$dir" && copied="（コピー済み）"
    say "入りました。あとは T3 Code で:

  1. メニューの 表示 → カスタムフロントエンドを使用… を開く（Linux は Alt キーでメニューが出ます）
  2. この場所を貼る$copied
     $dir
  3. 信頼して使用 を押す

元に戻す時は 表示 → 同梱のフロントエンドに戻す
新しくする時は、同じ1行をもう一度"
  else
    copy "$dir" && copied=" (it's on your clipboard)"
    say "Done. Now, in T3 Code:

  1. Open View → Use Custom Frontend… (on Linux, tap Alt to see the menu)
  2. Paste this path$copied
     $dir
  3. Choose Trust and Use

View → Restore Bundled Frontend takes you back.
To update, run the same line again."
  fi
}

# Last, so a download that stops halfway runs nothing.
main "$@"

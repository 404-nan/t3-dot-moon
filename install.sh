#!/usr/bin/env bash
# Installs Dot Moon for the T3 Code desktop app on macOS and Linux.
#   curl -fsSL https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/install.sh | bash
# It writes to two places: ~/dot-moon (the interface) and ~/.t3/userdata/themes (the theme).
set -euo pipefail

from="${DOT_MOON_FROM:-https://github.com/404-nan/t3-dot-moon/releases/latest/download}"
dir="$HOME/dot-moon"
themes="$HOME/.t3/userdata/themes"
say() { printf '\n%s\n' "$*"; }
die() { printf '\n%s\n' "$*" >&2; exit 1; }

# Only for the steps printed at the end. Dot Moon follows the language set in T3 Code.
in_japanese() {
  local first
  first="$(defaults read -g AppleLanguages 2>/dev/null | sed -n 2p || true)"
  case "${first:-${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}}" in ja*|*\"ja*) ;; *) return 1 ;; esac
}

sha256() { if command -v sha256sum >/dev/null; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }

copy() {
  if command -v pbcopy >/dev/null; then printf %s "$1" | pbcopy
  elif [ -n "${WAYLAND_DISPLAY:-}" ] && command -v wl-copy >/dev/null; then printf %s "$1" | wl-copy
  elif [ -n "${DISPLAY:-}" ] && command -v xclip >/dev/null; then printf %s "$1" | xclip -selection clipboard
  else return 1; fi >/dev/null 2>&1
}

main() {
  local file copied=""
  if [ -e "$dir" ] && [ ! -f "$dir/t3-version.txt" ]; then
    die "$dir is already there and isn't Dot Moon. Move it and run this again."
  fi

  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp" "$dir.new"' EXIT
  say "Getting Dot Moon"
  for file in SHA256SUMS dot-moon.tgz dot-moon.json dot-moon.webp; do
    curl -fsSL "$from/$file" -o "$tmp/$file" || die "Couldn't download $file. Check your connection and run this again."
  done
  for file in dot-moon.tgz dot-moon.json dot-moon.webp; do
    grep -qxF "$(cd "$tmp" && sha256 "$file")" "$tmp/SHA256SUMS" || die "$file didn't download correctly. Run this again."
  done

  # Unpack beside the old one and swap, so an open T3 Code never loads half of it.
  rm -rf "$dir.new"
  mkdir "$dir.new"
  tar -xzf "$tmp/dot-moon.tgz" -C "$dir.new"
  rm -rf "$dir"
  mv "$dir.new" "$dir"
  mkdir -p "$themes"
  cp "$tmp/dot-moon.json" "$tmp/dot-moon.webp" "$themes/"

  if in_japanese; then
    copy "$dir" && copied="（コピー済み）"
    say "入りました。あとは T3 Code で:

  1. メニューの 表示 → カスタムフロントエンドを使用… を開く（Linux は Alt キーでメニューが出ます）
  2. この場所を貼る$copied
     $dir
  3. 信頼して使用 を押す（どのカスタム画面でも出る確認です）
  4. 検索のすぐ下の コックピット を開く

言葉を変える時は 設定 → 一般 → 言語
新しくする時は、同じ1行をもう一度
元に戻す時は、設定 → 外観 で T3 Code を選び、設定を開いたまま
表示 → 同梱のフロントエンドに戻す"
  else
    copy "$dir" && copied=" (it's on your clipboard)"
    say "Done. Now, in T3 Code:

  1. Open View → Use Custom Frontend… (on Linux, tap Alt to see the menu)
  2. Paste this path$copied
     $dir
  3. Choose Trust and Use (T3 Code asks this for every custom front end)
  4. Open Cockpit, right under the search

To change the language, go to Settings → General → Language.
To update, run the same line again.
To go back, pick T3 Code in Settings → Appearance. Then, with Settings
still open, choose View → Restore Bundled Frontend."
  fi
}

# Last, so a download that stops halfway runs nothing.
main

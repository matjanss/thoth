#!/bin/sh
# Puts both versions in one folder: the stable one, at the commit named in STABLE, and this one as dev/.
# Usage: scripts/build.sh <new folder>. Needs the full git history.
set -eu
mkdir -p "$1"
out="$(cd "$1" && pwd)"
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
stable="$(git rev-parse --verify "$(cat STABLE)^{commit}")"
dev="$(git rev-parse HEAD)"
git merge-base --is-ancestor "$stable" "$dev" || { echo "STABLE names a commit that is not part of this branch" >&2; exit 1; }

temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT

add() { # commit, target folder
  mkdir -p "$temp/$1" "$2"
  git archive "$1" | tar x -C "$temp/$1"
  "$temp/$1/scripts/get-libraries.sh"
  cp -R "$temp/$1/site/." "$2/"
  # Name the offline copy after the commit.
  sed "s/thoth-app-dev/thoth-app-$1/" "$temp/$1/site/sw.js" > "$2/sw.js"
}
add "$stable" "$out"
add "$dev" "$out/dev"

# Tell the two apart as an installed app and in the tab bar.
sed 's/"Thoth"/"Thoth dev"/' "$root/site/manifest.webmanifest" > "$out/dev/manifest.webmanifest"
sed 's/#0b7a6f/#b45309/g' "$root/site/icon.svg" > "$out/dev/icon.svg"
echo "Stable: $stable"
echo "Dev:    $dev"

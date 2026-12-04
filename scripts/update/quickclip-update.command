#!/usr/bin/env bash
# Updates a QuickClip folder (Node.js edition, Mac or Linux) to the latest release: downloads the zip from GitHub
# and unzips it over the old files. Your settings, agents and Paperclip itself live in your home folder, so they stay.
# Put this file in your QuickClip folder and double-click it (or run it anywhere and drag the folder in).
# CLIP_UPDATE_ZIP=<path to a zip> uses that zip instead of downloading (for tests).
{ # braces: bash reads all of this before running it, because the update overwrites this very file
repo=https://github.com/MichaelCodeToLimit/QuickClip
done_msg() { echo; [ -t 0 ] && read -n 1 -s -r -p "Press any key to close..."; echo; exit "$1"; }

dir="$(cd "$(dirname "$0")" && pwd)"
while [ ! -f "$dir/bin/quickclip.mjs" ]; do
  echo "This is not a QuickClip folder. Drag your QuickClip folder (the one with clip-setup.command) into this window and press Enter,"
  read -r -p "or press Enter alone to stop: " dir
  dir="${dir%"${dir##*[![:space:]]}"}"; dir="${dir%/}"; dir="${dir#\'}"; dir="${dir%\'}"; dir="${dir//\\ / }"
  [ -z "$dir" ] && { echo "Nothing was changed."; done_msg 0; }
done
# The Mac zip has no .bat files; keep whichever kind this folder has.
zip_name=quickclip-mac.zip; [ -f "$dir/clip-setup.bat" ] && zip_name=quickclip-node.zip

tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
fail() { echo "The update did not finish: $1"; echo "Download the zip yourself from $repo/releases/latest and unzip it over this folder."; done_msg 1; }
if [ -n "$CLIP_UPDATE_ZIP" ]; then
  cp "$CLIP_UPDATE_ZIP" "$tmp/q.zip" || fail "cannot read $CLIP_UPDATE_ZIP"; tag="the test zip"
else
  # The "latest" link redirects to the newest release's file; the redirect also names its version.
  url="$(curl -fsSI -o /dev/null -w '%{redirect_url}' "$repo/releases/latest/download/$zip_name")" || fail "cannot reach GitHub"
  tag="$(printf '%s' "$url" | sed -n 's#.*/download/\([^/]*\)/.*#\1#p')"
  [ -n "$tag" ] || fail "GitHub did not say where the latest release is"
  echo "Downloading QuickClip $tag ($zip_name)..."
  curl -fsSL -o "$tmp/q.zip" "$url" || fail "the download failed"
fi
mkdir "$tmp/new" && unzip -q "$tmp/q.zip" -d "$tmp/new" || fail "the zip could not be opened"
[ -f "$tmp/new/bin/quickclip.mjs" ] || fail "the download is not the QuickClip Node.js edition"
# shortcut: files a newer version no longer has stay in the folder; nothing loads them.
cp -R "$tmp/new/." "$dir/" || fail "could not copy the new files into $dir"
chmod +x "$dir"/*.command 2>/dev/null
echo "QuickClip in $dir is now $tag. Your settings and agents were not touched."
done_msg 0
}

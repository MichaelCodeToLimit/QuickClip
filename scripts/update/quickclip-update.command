#!/usr/bin/env bash
# Installs or updates QuickClip (Node.js edition, Mac or Linux) from the latest release on GitHub.
# - In a QuickClip folder: unzips the new release over the old files. Your settings, agents and Paperclip itself live
#   in your home folder, so they stay.
# - Anywhere else: installs a fresh copy in a new "QuickClip" folder (or updates another folder you drag in).
# Install from Terminal without downloading anything first (installs in the folder Terminal is in, normally your home):
#   /bin/bash -c "$(curl -fsSL https://github.com/MichaelCodeToLimit/QuickClip/releases/latest/download/quickclip-update.command)"
# CLIP_UPDATE_ZIP=<path to a zip> uses that zip instead of downloading (for tests); CLIP_TEST=1 skips starting setup.
{ # braces: bash reads all of this before running it, because the update overwrites this very file
repo=https://github.com/MichaelCodeToLimit/QuickClip
done_msg() { echo; [ -t 0 ] && read -n 1 -s -r -p "Press any key to close..."; echo; exit "$1"; }
is_qc() { [ -f "$1/bin/quickclip.mjs" ]; }

# Run as a file: start from its folder. Run with bash -c (the Terminal command above): start from the current folder.
# ($0 is /bin/bash under bash -c, so test BASH_SOURCE, which is empty there.)
if [ -n "${BASH_SOURCE[0]}" ] && [ -f "${BASH_SOURCE[0]}" ]; then dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; else dir="$PWD"; fi
install=
if ! is_qc "$dir"; then
  if is_qc "$dir/QuickClip"; then dir="$dir/QuickClip"
  else
    echo "There is no QuickClip here."
    echo "  1) Install QuickClip in $dir/QuickClip"
    echo "  2) Update a QuickClip folder somewhere else"
    read -r -p "Choose 1 or 2 (Enter = 1): " choice
    if [ "$choice" = 2 ]; then
      dir=
      while ! is_qc "$dir"; do
        [ -n "$dir" ] && echo "That is not a QuickClip folder."
        echo "Drag your QuickClip folder (the one with clip-setup.command) into this window and press Enter,"
        read -r -p "or press Enter alone to stop: " dir
        dir="${dir%"${dir##*[![:space:]]}"}"; dir="${dir%/}"; dir="${dir#\'}"; dir="${dir%\'}"; dir="${dir//\\ / }"
        [ -z "$dir" ] && { echo "Nothing was changed."; done_msg 0; }
      done
    else
      if [ -n "$(ls -A "$dir/QuickClip" 2>/dev/null)" ]; then
        echo "There is already a folder named QuickClip here, and it is not QuickClip. Nothing was changed."; done_msg 1
      fi
      dir="$dir/QuickClip"; install=1
    fi
  fi
fi
# The Mac zip has no .bat files. An existing folder keeps whichever kind it has; a new one gets the Mac zip on a Mac.
if [ -n "$install" ]; then
  zip_name=quickclip-node.zip; [ "$(uname -s)" = Darwin ] && zip_name=quickclip-mac.zip; verb=install
else
  zip_name=quickclip-mac.zip; [ -f "$dir/clip-setup.bat" ] && zip_name=quickclip-node.zip; verb=update
fi

tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
fail() { echo "The $verb did not finish: $1"; echo "Download the zip yourself from $repo/releases/latest and unzip it there."; done_msg 1; }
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
is_qc "$tmp/new" || fail "the download is not the QuickClip Node.js edition"
# shortcut: files a newer version no longer has stay in the folder; nothing loads them.
mkdir -p "$dir" && cp -R "$tmp/new/." "$dir/" || fail "could not copy the new files into $dir"
chmod +x "$dir"/*.command 2>/dev/null
if [ -z "$install" ]; then echo "QuickClip in $dir is now $tag. Your settings and agents were not touched."; done_msg 0; fi
echo "QuickClip $tag is installed in $dir. Next time, start it with clip-setup.command in that folder."
[ "$CLIP_TEST" = 1 ] && done_msg 0
read -r -p "Start setup now? [Y/n] " go
case "$go" in [Nn]*) done_msg 0 ;; esac
rm -rf "$tmp"; cd "$dir" && exec bash ./clip-setup.command
}

#!/usr/bin/env bash
# Assembles the GitHub Pages site into $1 (default _site). Needs a full clone (fetch-depth 0). Nothing is compiled; files are copied.
#   /            a short page with links: main, the versions, the backlog
#   /main/       the tip of main: ahead of full testing, may break (owner, 2026-12-23)
#   /guide/      how to play, from the tip of main
#   /v1.0/ ...   every release tag as it was released (none yet)
# Each copy keeps its files under b/<build>/ and its page points there (<base>), so a browser never mixes files of two builds: Pages lets it keep files for ten minutes.
set -euo pipefail
SITE="${1:-_site}"; rm -rf "$SITE"; mkdir -p "$SITE"
MAIN=$(git rev-parse --verify -q origin/main || git rev-parse HEAD)
KEEP=3   # older builds of main kept beside the new one, for a page that is still open and loads one more file

pageof() { local p; for p in play.html index.html; do if git cat-file -e "$1:$p" 2>/dev/null; then echo $p; return; fi; done; }
files() {   # <commit> <folder>: the game's files of a commit, stamped for the stale-cache guard of src/game/boot.js
  mkdir -p "$2"; git ls-tree --name-only "$1" -- LICENSE NOTICE.md src lib vendor | xargs git archive "$1" -- | tar -x -C "$2"
  sed -i "s/^const PD_BUILD='dev';/const PD_BUILD='$3';/" "$2/src/game/boot.js"
}
copy() {   # <commit> <name> <build>
  local dir="$SITE/$2" page; page=$(pageof "$1")
  files "$1" "$dir/b/$3" "$3"; echo "$3" > "$dir/build.txt"
  git show "$1:$page" | sed "s/__PD_BUILD='dev'/__PD_BUILD='$3'/" | python3 "$(dirname "$0")/pages-head.py" "$2" "$3" > "$dir/index.html"
  grep -q "__PD_BUILD='$3'" "$dir/index.html" && grep -q "^const PD_BUILD='$3';" "$dir/b/$3/src/game/boot.js" || { echo "build stamp not applied: $2" >&2; exit 1; }
}
copy "$MAIN" main "main-$(git rev-parse --short "$MAIN")"
for c in $(git rev-list --first-parent --skip=1 --max-count=$KEEP "$MAIN"); do id="main-$(git rev-parse --short "$c")"; files "$c" "$SITE/main/b/$id" "$id"; done
# the guide and the icon (MD-283) at addresses that stay (MD-124): a link inside the game points at one build
git archive "$MAIN" -- src/guide src/icon vendor/fonts | tar -x -C "$SITE" && mkdir -p "$SITE/guide" && cp -R "$SITE"/src/guide/. "$SITE/guide/" && mkdir -p "$SITE/guide/vendor" && cp -R "$SITE/vendor/fonts" "$SITE/guide/vendor/" && cp -R "$SITE/src/icon" "$SITE/icon" && rm -rf "$SITE/src" "$SITE/vendor"
sed -i "s#../../vendor/#vendor/#" "$SITE/guide/guide.css"
ROWS=""
for tag in $(git tag -l 'v[0-9]*' | sort -rV); do
  ref=$(git rev-parse "refs/tags/$tag^{commit}")
  git show "$ref:package.json" 2>/dev/null | grep -q '"mostly-doomed"\|"mostly_doomed"' || { echo "skip $tag: not a release of this game"; continue; }   # tags that came along from Pretty Dice
  copy "$ref" "$tag" "$tag-$(git rev-parse --short "$ref")"
  ROWS="$ROWS<li><a href=\"$tag/\">$tag</a> <small>$(git log -1 --format=%cs "$ref")</small></li>"
done
LIST="<p>None yet.</p>"; [ -z "$ROWS" ] || LIST="<ul>$ROWS</ul>"
say=$(git log -1 --format=%s "$MAIN" | sed 's/&/\&amp;/g; s/</\&lt;/g')
cat > "$SITE/index.html" <<HTML
<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mostly Doomed</title><link rel="icon" href="icon/icon-32.png" sizes="32x32" type="image/png"><link rel="icon" href="icon/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="icon/touch-180.png">
<style>body{font:17px/1.55 system-ui,sans-serif;background:#14161a;color:#e8e6e1;max-width:620px;margin:0 auto;padding:32px 18px}a{color:#ffd166}.go{display:block;background:#ffd166;color:#14161a;font-weight:700;text-align:center;text-decoration:none;border-radius:10px;padding:14px}small{color:#a3a9b5}h2{font-size:18px;margin-top:32px}</style></head>
<body><h1>Mostly Doomed</h1><p>A table game for phones: a party, a map, and what lives there.</p>
<p><a class="go" href="main/">Play the newest build</a></p><p><a href="guide/">How to play</a></p><p><small>Main, $(git rev-parse --short "$MAIN"), $(git log -1 --format=%cd --date=format:'%Y-%m-%d %H:%M %z' "$MAIN"). ${say}.<br>It is ahead of full testing and may break. Characters and tables made there stay on your device.</small></p>
<h2>Versions</h2>$LIST
<h2>Behind the scenes</h2><p><a href="https://github.com/ryanlavering/mostly_doomed/tree/main/backlog/tasks">Backlog</a> &middot; <a href="https://github.com/ryanlavering/mostly_doomed/commits/main">What changed</a></p></body></html>
HTML
echo "built $SITE: main $(git rev-parse --short "$MAIN"), $(du -sh "$SITE" | cut -f1)"

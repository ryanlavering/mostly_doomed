#!/usr/bin/env bash
# Assembles the GitHub Pages site into $1 (default _site): the newest release tag at the root, main (pre-release) under /main/,
# every release tag (v1.0, v4.3, ...) in its own folder, preview branches (PREVIEWS, e.g. v5.0-dev) under /<branch>/, and /versions/ listing them. Runs from a full clone (fetch-depth 0). The app is plain static files, so a tag
# is served exactly as it was released; nothing is built.
set -euo pipefail
SITE="${1:-_site}"; rm -rf "$SITE"; mkdir -p "$SITE"
MAIN=$(git rev-parse --verify -q origin/main || git rev-parse HEAD)
LATEST=$(git tag -l 'v[0-9]*' | sort -rV | head -1)
# Same origin as the live app: give each non-root copy its own localStorage namespace (settings, bags, tour flags).
# The root keeps the plain keys, so people's saved data carries over from main to the release.
shim() { python3 - "$1" "$2" <<'PY'
import sys
path, tag = sys.argv[1], sys.argv[2]
s = open(path, encoding='utf-8').read()
shim = ("<script>/* pages: per-release localStorage namespace */(function(){var P='pd@%s:',S=Storage.prototype,g=S.getItem,s=S.setItem,r=S.removeItem;"
        "function m(o,k){return o===localStorage&&typeof k==='string'&&k.indexOf('prettydice')===0?P+k:k}"
        "S.getItem=function(k){return g.call(this,m(this,k))};S.setItem=function(k,v){return s.call(this,m(this,k),v)};S.removeItem=function(k){return r.call(this,m(this,k))};})();</script>") % tag
head = '<head>'
if head in s: s = s.replace(head, head + shim, 1)
else: s = shim + s
open(path, 'w', encoding='utf-8').write(s)
PY
}
# Build id for the stale-cache guard (src/main.js PD_BUILD vs index.html __PD_BUILD; play.html and src/game/boot.js the same way): stamped into every copy that has the placeholders.
stamp() { local id="$2" f; for f in index.html play.html; do [ -f "$1/$f" ] && sed -i "s/__PD_BUILD='dev'/__PD_BUILD='$id'/" "$1/$f"; done; for f in src/main.js src/game/boot.js; do [ -f "$1/$f" ] && sed -i "s/^const PD_BUILD='dev';/const PD_BUILD='$id';/" "$1/$f"; done; return 0; }
# every page of a copy gets the same storage namespace, or play.html would open another bag (PD-475). Copies from before play.html have only index.html.
shimpages() { local f; for f in index.html play.html; do [ -f "$1/$f" ] && shim "$1/$f" "$2"; done; return 0; }
mkdir -p "$SITE/main"; git archive "$MAIN" | tar -x -C "$SITE/main"; rm -f "$SITE/main/.gitignore"; stamp "$SITE/main" "main-$(git rev-parse --short "$MAIN")"; shimpages "$SITE/main" main   # pre-release: the whole current tree
# Preview branches (owner 2026-12-15): published under /<branch>/ next to main, served from the branch tip, own localStorage namespace.
PREVIEWS="v5.0-dev v5.1-dev v5.1-e2e"; PLINKS=""; PNOTE=""
for br in $PREVIEWS; do
  if ref=$(git rev-parse --verify -q "origin/$br^{commit}") || ref=$(git rev-parse --verify -q "$br^{commit}"); then
    files=$(for p in index.html play.html src lib vendor sounds games; do git ls-tree --name-only "$ref" -- "$p" ; done)
    echo "$files" | grep -qx index.html || { echo "skip preview $br: no index.html"; continue; }
    mkdir -p "$SITE/$br"; echo "$files" | xargs git archive "$ref" -- | tar -x -C "$SITE/$br"
    stamp "$SITE/$br" "$br-$(git rev-parse --short "$ref")"; shimpages "$SITE/$br" "$br"
    PLINKS="$PLINKS &middot; <a href=\"../$br/\">Preview: $br</a>"; PNOTE="$PNOTE<br><small>Preview $br: built from the branch tip ($(git rev-parse --short "$ref"), $(git log -1 --format=%cs "$ref")), may change or break. Its settings and bags are kept separate.</small>"
  else echo "skip preview $br: no such branch"; fi
done
ROWS=""
for tag in $(git tag -l 'v[0-9]*' | sort -rV); do
  ref="refs/tags/$tag"
  files=$(for p in index.html play.html src lib vendor sounds games; do git ls-tree --name-only "$ref" -- "$p" ; done)
  echo "$files" | grep -qx index.html || { echo "skip $tag: no index.html"; continue; }
  mkdir -p "$SITE/$tag"; echo "$files" | xargs git archive "$ref" -- | tar -x -C "$SITE/$tag"
  stamp "$SITE/$tag" "$tag-$(git rev-parse --short "$ref^{commit}")"
  shimpages "$SITE/$tag" "$tag"
  if [ "$tag" = "$LATEST" ]; then   # the root is the newest release, served unprefixed
    echo "$files" | xargs git archive "$ref" -- | tar -x -C "$SITE"
    stamp "$SITE" "$tag-$(git rev-parse --short "$ref^{commit}")"
  fi
  d=$(git log -1 --format=%cs "$ref"); n=$(git log -1 --format=%s "$ref" | sed 's/&/\&amp;/g; s/</\&lt;/g')
  ROWS="$ROWS<tr><td><a href=\"../$tag/\">$tag</a></td><td>$d</td><td>$n</td></tr>"
done
mkdir -p "$SITE/versions"
cat > "$SITE/versions/index.html" <<HTML
<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pretty Dice versions</title>
<style>body{font:15px/1.5 system-ui,sans-serif;background:#14171f;color:#e8e6e1;max-width:760px;margin:32px auto;padding:0 16px}a{color:#e6b85c}td{padding:4px 14px 4px 0;vertical-align:top}h1{font-size:20px}small{color:#9aa0ab}</style></head>
<body><h1>Pretty Dice versions</h1><p><a href="../">Current release ($LATEST)</a> &middot; <a href="../main/">Main (pre-release)</a>$PLINKS<br><small>Each release is served exactly as tagged. Its settings and bags are kept separate from the current version's.</small>$PNOTE</p>
<table>$ROWS</table></body></html>
HTML
echo "root = $LATEST; built $SITE: $(ls "$SITE" | wc -l) root entries, tags: $(git tag -l 'v[0-9]*' | wc -l)"

#!/usr/bin/env bash
# Assembles the GitHub Pages site into $1 (default _site) from the checked-out commit: the game at the root, every URL relative
# (it is served under /mostly_doomed/). Nothing is built; the files are copied and stamped with the commit, for the stale-cache guard
# (index.html __PD_BUILD must equal PD_BUILD in src/game/boot.js).
set -euo pipefail
SITE="${1:-_site}"; rm -rf "$SITE"; mkdir -p "$SITE"
git archive HEAD index.html NOTICE.md LICENSE src lib/game_table/src lib/game_table/vendor vendor | tar -x -C "$SITE"
id="main-$(git rev-parse --short HEAD)"
sed -i "s/__PD_BUILD='dev'/__PD_BUILD='$id'/" "$SITE/index.html"
sed -i "s/^const PD_BUILD='dev';/const PD_BUILD='$id';/" "$SITE/src/game/boot.js"
grep -q "__PD_BUILD='$id'" "$SITE/index.html" && grep -q "^const PD_BUILD='$id';" "$SITE/src/game/boot.js" || { echo "build stamp not applied" >&2; exit 1; }
echo "built $SITE: $id, $(find "$SITE" -type f | wc -l) files"

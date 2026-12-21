#!/bin/sh
# After a fix is committed: point the playtest build at it and write the "fixed" note the player agent reads.
#   sh scripts/playtest/fixfix.sh <run-dir> <NNN> "<what changed, one or two sentences>"
set -e
run="$1"; n="$2"; msg="$3"; sha=$(git rev-parse --short HEAD)
git -C "$HOME/playtests/pd-348/build-2" checkout -q --detach "$sha"
cat > "$run/turns/$n-fixed.md" <<NOTE
fixed in build-2 at $sha: $msg
Do: run \`reload\`, tap the Start game / Table tab to resume, check the fix, take shot s$n-after, add a retest line (fixed / not fixed + shot names) to your next action file, and continue the protocol. Stop only for NEW real app friction.
NOTE
echo "$sha"

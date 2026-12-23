#!/bin/sh
# Start a scene in the background under the machine test lock, and wait until the phones are ready.
#   sh scripts/playtest/start.sh <scene> <run dir> [max minutes, default 15] [extra play.mjs options, e.g. --root DIR]
# The session is detached: a timeout on this script does not kill it (a killed wait looks like "Gave up waiting for the test lock").
# PD_READY_WAIT=<secs> is how long this script waits for "ready on" (default 1500); it then leaves the session queued.
cd "$(dirname "$0")/../.." || exit 1
S=$1; D=$2; M=${3:-15}; [ -n "$D" ] || { sed -n 2,5p "$0"; exit 2; }
shift; shift; [ $# -gt 0 ] && shift
node scripts/playtest/scene.mjs "$S" || exit 1
mkdir -p "$D"; rm -f "$D/out"
PD_LOCK_NOTE="PLAYTEST $S, up to $M min" setsid taskset -c 0-7 nice -n 15 sh scripts/with-test-lock.sh node scripts/playtest/play.mjs "$S" "$D" --max "$M" "$@" > "$D/out" 2>&1 < /dev/null &
P=$!; n=0; said=
while [ $n -lt "${PD_READY_WAIT:-1500}" ]; do
  grep -q 'ready on' "$D/out" && { grep 'ready on' "$D/out"; exit 0; }
  kill -0 $P 2>/dev/null || { echo "the session ended before it was ready:"; tail -5 "$D/out"; exit 1; }
  [ -z "$said" ] && grep -q 'Waiting (queued' "$D/out" && { echo "queued behind another run (npm run test:lock)"; said=1; }
  sleep 1; n=$((n+1))
done
echo "still queued or starting after $n s; look at $D/out"; exit 3

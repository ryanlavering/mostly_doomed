#!/usr/bin/env bash
# Stop what start-round.sh started (app server, viewer) and any browsers whose profiles live in PT_DIR. Usage: stop-round.sh <round-number>
N=${1:?round number}; PT="${PT_DIR:-${TMPDIR:-/tmp}/pt$N}"
for f in app live; do [ -f "$PT/$f.pid" ] && kill "$(cat "$PT/$f.pid")" 2>/dev/null; done
for p in $(ps -eo pid,args | grep "[u]ser-data-dir=$PT/profiles" | awk '{print $1}'); do kill "$p" 2>/dev/null; done
echo "stopped round $N"

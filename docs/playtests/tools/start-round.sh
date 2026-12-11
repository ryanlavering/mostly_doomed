#!/usr/bin/env bash
# Start a live playtest round: pinned build worktree, app server, live viewer (2x2 + sidebar), agent prompts, and a viewer window.
# Usage: start-round.sh <round-number> "<feature>" [commit=HEAD]      Run from the repo root (any worktree of the repo).
#   Env: PT_NAMES='{"dm":"DM","p1":"Thorn","p2":"Mira","p3":"Pip"}'  PT_GPU=1 (browsers on the GPU)  PT_OPEN=0 (do not open a window)
set -euo pipefail
N=${1:?round number}; FEATURE=${2:?feature under test}; COMMIT=${3:-HEAD}
REPO=$(git rev-parse --show-toplevel); SHA=$(git rev-parse --short "$COMMIT")
WT="$(dirname "$REPO")/pretty_dice-playtest$N"; PT="${PT_DIR:-${TMPDIR:-/tmp}/pt$N}"; APP_PORT=$((8140+N)); LIVE_PORT=${LIVE_PORT:-8150}
mkdir -p "$PT"/{prompts,docs,profiles,shots}; : > "$PT/events.jsonl"
[ -d "$WT" ] || { git worktree add --detach "$WT" "$COMMIT" >/dev/null; ln -s "$REPO/node_modules" "$WT/node_modules" 2>/dev/null || ln -s "$(dirname "$REPO")/pretty_dice/node_modules" "$WT/node_modules"; }
cp -r "$WT/docs/guide" "$PT/docs/guide"; cp "$WT/README.md" "$WT/CHANGELOG.md" "$PT/docs/" 2>/dev/null || true
export PATH=$HOME/.local/opt/node/bin:$PATH
( cd "$WT" && nohup node scripts/serve.mjs $APP_PORT >"$PT/app.log" 2>&1 & echo $! >"$PT/app.pid" )
( cd "$REPO" && PT_DIR="$PT" PT_NAMES="${PT_NAMES:-}" nohup node docs/playtests/tools/live.mjs $LIVE_PORT >"$PT/live.log" 2>&1 & echo $! >"$PT/live.pid" )
ENVV="PT_DIR=$PT${PT_GPU:+ PT_GPU=1}"
for f in common dm player; do sed -e "s|{{ROUND}}|$N|g" -e "s|{{FEATURE}}|$FEATURE|g" -e "s|{{SHA}}|$SHA|g" -e "s|{{URL}}|http://127.0.0.1:$APP_PORT/index.html|g" -e "s|{{DOCS}}|$PT/docs|g" -e "s|{{REPO}}|$WT|g" -e "s|{{ENV}}|$ENVV|g" "$REPO/docs/playtests/prompts/$f.md" >"$PT/prompts/$f.md"; done
echo "round $N: build $SHA, app http://127.0.0.1:$APP_PORT/index.html, viewer http://localhost:$LIVE_PORT/"
echo "PT_DIR=$PT  worktree=$WT  prompts=$PT/prompts (fill {{ROLE}} {{NAME}} {{CLASS}} {{DEVICE}} {{SIZE}} {{TASKS}} {{CALLS}} {{SCENE}} per agent)"
if [ "${PT_OPEN:-1}" != 0 ]; then   # a small Edge app window on the Windows side (WSL); falls back to the default browser
  { timeout 10 cmd.exe /c start msedge "--app=http://localhost:$LIVE_PORT/" "--window-size=1100,700" || timeout 10 cmd.exe /c start "" "http://localhost:$LIVE_PORT/"; } >/dev/null 2>&1 </dev/null || true
fi

#!/bin/sh
# Slim down one run made with play.mjs: keep the text and only the shots named in findings.md, report.md or an issue.
#   sh scripts/playtest/keep.sh <run-dir>
set -e
run="$1"; [ -f "$run/transcript.md" ] && [ -d "$run/shots" ] || { echo "not a play.mjs run: $run" >&2; exit 1; }
for f in "$run"/shots/*.jpg; do
  [ -e "$f" ] || continue; n=$(basename "$f")
  grep -qsF "$n" "$run/findings.md" "$run/report.md" "$run"/../issues/*.md || rm -- "$f"
done
rmdir "$run/shots" 2>/dev/null || true
[ -f "$run/log.jsonl" ] && gzip -f "$run/log.jsonl"
du -sh "$run"

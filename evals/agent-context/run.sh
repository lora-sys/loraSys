#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
RUNS="${RUNS:-3}"
CONDITIONS="${CONDITIONS:-A B C}"
FORCE="${FORCE:-0}"
EVAL_RUNS_DIR="${EVAL_RUNS_DIR:-${TMPDIR:-/tmp}/lorasys-agent-context-eval}"
export EVAL_RUNS_DIR

if [[ -n "${IDS:-}" ]]; then
  ids="$IDS"
else
  ids=""
  for condition in $CONDITIONS; do
    for run in $(seq 1 "$RUNS"); do ids="$ids $condition-$run"; done
  done
fi

for id in $ids; do
  run_dir="$EVAL_RUNS_DIR/$id"
  repo="$run_dir/repo"

  if [[ "$FORCE" != "1" && -f "$run_dir/score.json" ]]; then
    echo "skip $id (already scored)"
    continue
  fi

  echo "== prepare $id =="
  node "$HERE/prepare.mjs" "$id" >/dev/null
  mkdir -p "$run_dir"

  echo "== run $id =="
  (
    cd "$repo"
    claude -p "$(cat "$HERE/task.md")" \
      --append-system-prompt "$(cat AGENTS.md)" \
      --permission-mode acceptEdits \
      --allowedTools "Read,Write,Edit,Glob,Grep,Bash(rtk *),Bash(bun *),Bash(node *),Bash(ls *),Bash(cat *),Bash(grep *),Bash(find *),Bash(rg *),Bash(head *),Bash(wc *),Bash(sed *),Bash(awk *),Bash(cd *),Bash(echo *),Bash(printf *)" \
      --max-turns 20 \
      --output-format json
  ) >"$run_dir/agent.json" 2>&1 || true

  echo "== score $id =="
  node "$HERE/score.mjs" "$id" >"$run_dir/score.json" 2>&1 || true
  node -e "const s=require('$run_dir/score.json'); console.log('$id', s.score, s.validation)" 2>/dev/null || cat "$run_dir/score.json"
done

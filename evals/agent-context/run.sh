#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
export EVAL_RUNS_DIR="${EVAL_RUNS_DIR:-${TMPDIR:-/tmp}/lorasys-agent-context-eval}"
exec node "$HERE/run.mjs"

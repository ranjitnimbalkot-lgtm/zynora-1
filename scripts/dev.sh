#!/usr/bin/env bash
# One command for local development: API on :8000, Vite on :5173.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

pids=()
cleanup() { for p in "${pids[@]}"; do kill "$p" 2>/dev/null || true; done; }
trap cleanup EXIT INT TERM

"$ROOT/.venv/bin/uvicorn" app.main:app --app-dir "$ROOT/backend" --reload --host 127.0.0.1 --port 8000 &
pids+=($!)
(cd "$ROOT/frontend" && npm run dev -- --host 127.0.0.1) &
pids+=($!)

echo "Zynora API: http://127.0.0.1:8000  |  Web: http://127.0.0.1:5173"
wait

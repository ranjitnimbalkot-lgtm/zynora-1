#!/usr/bin/env bash
# Full automated test suite: backend API tests + TypeScript check + web build.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
.venv/bin/python -m pytest
(cd frontend && npx tsc --noEmit && npm run build)
echo "All Zynora checks passed."

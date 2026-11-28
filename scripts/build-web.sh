#!/usr/bin/env bash
# Build the production web/PWA bundle into frontend/dist (served by FastAPI).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/frontend"
npm run build
echo "Web build ready: $ROOT/frontend/dist"

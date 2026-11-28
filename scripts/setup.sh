#!/usr/bin/env bash
# One-command development setup for Zynora.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example — review it before production use."
fi

if [ ! -d .venv ]; then
  python3 -m venv .venv
fi
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/pip install -r backend/requirements-dev.txt

if [ ! -d frontend/node_modules ]; then
  (cd frontend && npm install)
fi

mkdir -p data/uploads backend/logs
(cd backend && ../.venv/bin/alembic upgrade head)

echo "Zynora setup complete. Next: ./scripts/dev.sh"

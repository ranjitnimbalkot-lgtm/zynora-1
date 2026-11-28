#!/usr/bin/env bash
# Consistent local backup of database + uploaded media. Works while the app is running.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
OUT="${1:-$ROOT/backend/backups}"
mkdir -p "$OUT"
STAMP="$(date +%Y%m%d_%H%M%S)"
DB_URL="${ZYNORA_DATABASE_URL:-$(grep -E '^ZYNORA_DATABASE_URL=' .env 2>/dev/null | cut -d= -f2- || true)}"
DB_PATH="${DB_URL#sqlite:///}"
if [ -z "$DB_URL" ]; then DB_PATH="$ROOT/data/zynora.db"; fi
if [ "${DB_URL#sqlite}" = "$DB_URL" ]; then
  echo "Automatic file backup is implemented for SQLite. For PostgreSQL use pg_dump:" >&2
  echo "  pg_dump \"\$ZYNORA_DATABASE_URL\" -Fc > \"$OUT/zynora_$STAMP.dump\"" >&2
  exit 1
fi
"$ROOT/.venv/bin/python" - "$DB_PATH" "$OUT/zynora_$STAMP.db" <<'PY'
import sqlite3, sys
src = sqlite3.connect(sys.argv[1])
dst = sqlite3.connect(sys.argv[2])
src.backup(dst)
dst.close(); src.close()
PY
if [ -d data/uploads ]; then
  tar -czf "$OUT/uploads_$STAMP.tar.gz" -C data uploads
fi
echo "Backup written to $OUT (zynora_$STAMP.db, uploads_$STAMP.tar.gz)"

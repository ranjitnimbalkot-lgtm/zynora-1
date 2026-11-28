# Backup and recovery

## What to back up

1. The database (`ZYNORA_DATABASE_URL`).
2. Uploaded media (`ZYNORA_STORAGE_DIR` for local storage, or the S3 bucket).
3. Configuration and secrets (`.env`) — store separately in a secret manager.

## Automatic local (SQLite) backup

```bash
./scripts/backup.sh [output_directory]
```

Uses SQLite's online `.backup` API, so it is consistent even while the app is running.
It backs up `data/zynora.db` and `data/uploads/` — the entire persistent data folder.
Creates `zynora_<timestamp>.db` and `uploads_<timestamp>.tar.gz`.

## PostgreSQL

```bash
pg_dump "$ZYNORA_DATABASE_URL" -Fc -f zynora_$(date +%Y%m%d_%H%M%S).dump
# restore into a fresh database
pg_restore --clean --if-exists -d "$ZYNORA_DATABASE_URL" zynora_<timestamp>.dump
```

Schedule this with cron/systemd timers and ship copies off-host.

## S3-compatible media

Versioning + lifecycle policies are recommended. For a manual mirror:

```bash
aws --endpoint-url "$ZYNORA_S3_ENDPOINT" s3 sync "s3://$ZYNORA_S3_BUCKET" ./media-mirror
```

## Recovery drill (SQLite)

```bash
# 1. stop the app
# 2. move the damaged database aside
mv data/zynora.db data/zynora.db.damaged
# 3. restore the backup
cp backups/zynora_<timestamp>.db data/zynora.db
# 4. restore media if needed
tar -xzf backups/uploads_<timestamp>.tar.gz -C data
# 5. verify schema and start
(cd backend && ../.venv/bin/alembic check)
./scripts/dev.sh
```

## Retention

Keep at least 7 daily and 4 weekly backups; encrypt at rest; test restoration quarterly.
Never publish backups — they contain personal data and password hashes.

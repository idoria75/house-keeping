#!/bin/sh
# Daily backup of the tarefas database. Run by tarefas-backup.timer (user unit).
# Writes ~/infra/backups/tarefas/tarefas-YYYY-MM-DD.db and keeps the last KEEP_DAYS days.
set -eu
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${OUT_DIR:-$APP_DIR/../backups/tarefas}"
KEEP_DAYS="${KEEP_DAYS:-30}"
STAMP="$(date +%F)"
TMP="/tmp/tarefas-backup-$STAMP.db"

cd "$APP_DIR"
mkdir -p "$OUT_DIR" && chmod 700 "$OUT_DIR"
docker compose exec -T app rm -f "$TMP"
docker compose exec -T app node server/backup.mjs "$TMP"
docker compose cp "app:$TMP" "$OUT_DIR/tarefas-$STAMP.db.part"
docker compose exec -T app rm -f "$TMP"
mv "$OUT_DIR/tarefas-$STAMP.db.part" "$OUT_DIR/tarefas-$STAMP.db"
# Only this script's own daily files are pruned.
find "$OUT_DIR" -maxdepth 1 -name 'tarefas-????-??-??.db' -mtime +"$KEEP_DAYS" -delete
echo "Backup written: $OUT_DIR/tarefas-$STAMP.db"

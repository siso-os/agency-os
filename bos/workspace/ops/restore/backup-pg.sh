#!/usr/bin/env bash
# origin: siso build. Take a verified PostgreSQL 16 base backup alongside continuous WAL archiving.
# Usage:
#   bash backup-pg.sh --archive <archive-dir> --host <host-or-socket> --port <port> --user <user> [--seal <seal-key-file>]
set -Eeuo pipefail

ARCHIVE=""
HOST="127.0.0.1"
PORT="5432"
USER="bos"
SEAL=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --archive) ARCHIVE="$2"; shift 2 ;;
    --host) HOST="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --user) USER="$2"; shift 2 ;;
    --seal) SEAL="$2"; shift 2 ;;
    *) echo "backup-pg: unknown arg $1" >&2; exit 2 ;;
  esac
done

[[ -n "$ARCHIVE" ]] || { echo "Usage: bash backup-pg.sh --archive <dir> [--host <h>] [--port <p>] [--user <u>] [--seal <file>]" >&2; exit 2; }

PG_BIN="${PG_BIN:-}"
if [[ -z "$PG_BIN" ]]; then
  for d in /usr/lib/postgresql/16/bin /usr/lib/postgresql/17/bin /opt/homebrew/opt/postgresql@16/bin /usr/bin; do
    if [[ -x "$d/pg_basebackup" && -x "$d/pg_verifybackup" ]]; then PG_BIN="$d"; break; fi
  done
fi
[[ -n "$PG_BIN" ]] || { echo "backup-pg: pg_basebackup/pg_verifybackup not found; set PG_BIN" >&2; exit 2; }

mkdir -p "$ARCHIVE/base" "$ARCHIVE/wal"
chmod 700 "$ARCHIVE" "$ARCHIVE/base" "$ARCHIVE/wal"

STAMP="$(date -u +%Y%m%d-%H%M%S)"
STAGE="$ARCHIVE/base/.base-$STAMP.tmp-$$"
FINAL="$ARCHIVE/base/base-$STAMP"
rm -rf "$STAGE"

START_MS=$(node -e 'console.log(Date.now())')
"$PG_BIN/pg_basebackup" \
  -h "$HOST" -p "$PORT" -U "$USER" \
  -D "$STAGE" \
  -Fp -X stream -c fast \
  --manifest-checksums=SHA256

"$PG_BIN/pg_verifybackup" "$STAGE" >/dev/null
mv "$STAGE" "$FINAL"
printf '%s\n' "base-$STAMP" > "$ARCHIVE/LATEST_BASE.tmp-$$"
mv "$ARCHIVE/LATEST_BASE.tmp-$$" "$ARCHIVE/LATEST_BASE"

# Prune WAL segments strictly older than this verified basebackup's starting WAL file.
if [[ -f "$FINAL/backup_label" && -x "$PG_BIN/pg_archivecleanup" ]]; then
  START_WAL=$(sed -nE 's/^START WAL LOCATION:.*\(file ([0-9A-Fa-f]+)\)/\1/p' "$FINAL/backup_label" || true)
  if [[ -n "$START_WAL" ]]; then
    "$PG_BIN/pg_archivecleanup" "$ARCHIVE/wal" "$START_WAL" || true
  fi
fi

if [[ -n "$SEAL" && -f "$SEAL" ]]; then
  cp "$SEAL" "$ARCHIVE/seal.key.tmp-$$"
  chmod 600 "$ARCHIVE/seal.key.tmp-$$"
  mv "$ARCHIVE/seal.key.tmp-$$" "$ARCHIVE/seal.key"
fi

END_MS=$(node -e 'console.log(Date.now())')
DUR_MS=$((END_MS - START_MS))
echo "{\"event\":\"bos.backup.pg\",\"base\":\"$FINAL\",\"wal_dir\":\"$ARCHIVE/wal\",\"duration_ms\":$DUR_MS}"

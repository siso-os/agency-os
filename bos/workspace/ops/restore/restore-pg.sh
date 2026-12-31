#!/usr/bin/env bash
# origin: siso build. One-command disaster recovery for a destroyed PostgreSQL Agency OS server.
# Rebuilds PGDATA from the verified basebackup + continuous WAL archive (PITR to latest archived WAL),
# starts PostgreSQL tuned for a 2 vCPU / 4 GB VPS, waits for promotion, and verifies counts, totals, and hash chain.
#
# Usage:
#   bash restore-pg.sh --archive <archive-dir> --pgdata <new-pgdata-dir> [--port <port>] [--socket <dir>] [--db <name>] [--user <user>] [--seal-dir <dir>] [--force]
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ARCHIVE=""
PGDATA=""
PORT="5432"
SOCKET_DIR=""
DB="bos"
USER="bos"
SEAL_DIR=""
FORCE=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --archive) ARCHIVE="$2"; shift 2 ;;
    --pgdata) PGDATA="$2"; shift 2 ;;
    --port) PORT="$2"; shift 2 ;;
    --socket) SOCKET_DIR="$2"; shift 2 ;;
    --db) DB="$2"; shift 2 ;;
    --user) USER="$2"; shift 2 ;;
    --seal-dir) SEAL_DIR="$2"; shift 2 ;;
    --force) FORCE=1; shift 1 ;;
    *) echo "restore-pg: unknown arg $1" >&2; exit 2 ;;
  esac
done

[[ -n "$ARCHIVE" && -n "$PGDATA" ]] || {
  echo "Usage: bash restore-pg.sh --archive <dir> --pgdata <dir> [--port <p>] [--socket <dir>] [--db <name>] [--user <u>] [--seal-dir <dir>] [--force]" >&2
  exit 2
}

ARCHIVE="$(cd "$ARCHIVE" && pwd)"
PG_BIN="${PG_BIN:-}"
if [[ -z "$PG_BIN" ]]; then
  for d in /usr/lib/postgresql/16/bin /usr/lib/postgresql/17/bin /opt/homebrew/opt/postgresql@16/bin /usr/bin; do
    if [[ -x "$d/pg_ctl" && -x "$d/pg_verifybackup" ]]; then PG_BIN="$d"; break; fi
  done
fi
[[ -n "$PG_BIN" ]] || { echo "restore-pg: pg_ctl/pg_verifybackup not found; set PG_BIN" >&2; exit 2; }

START_MS=$(node -e 'console.log(Date.now())')

[[ -f "$ARCHIVE/LATEST_BASE" ]] || { echo "restore-pg: missing $ARCHIVE/LATEST_BASE" >&2; exit 2; }
BASE_NAME="$(cat "$ARCHIVE/LATEST_BASE")"
BASE_DIR="$ARCHIVE/base/$BASE_NAME"
WAL_DIR="$ARCHIVE/wal"
[[ -d "$BASE_DIR" ]] || { echo "restore-pg: base backup not found: $BASE_DIR" >&2; exit 2; }

"$PG_BIN/pg_verifybackup" "$BASE_DIR" >/dev/null

if [[ -e "$PGDATA" ]]; then
  if [[ "$FORCE" -eq 1 ]]; then
    rm -rf "$PGDATA"
  else
    echo "restore-pg: $PGDATA already exists; pass --force to replace it" >&2
    exit 2
  fi
fi

mkdir -p "$(dirname "$PGDATA")"
cp -a "$BASE_DIR" "$PGDATA"
chmod 700 "$PGDATA"

if [[ -z "$SOCKET_DIR" ]]; then
  SOCKET_DIR="${PGDATA}.sock"
fi
mkdir -p "$SOCKET_DIR"
chmod 700 "$SOCKET_DIR"

# Configure PITR WAL replay and 2 vCPU / 4 GB VPS memory profile.
cat > "$PGDATA/postgresql.auto.conf" <<EOF
listen_addresses = '127.0.0.1'
port = $PORT
unix_socket_directories = '$SOCKET_DIR'
shared_buffers = '512MB'
effective_cache_size = '2GB'
work_mem = '16MB'
maintenance_work_mem = '128MB'
max_connections = 50
wal_level = replica
archive_mode = on
archive_command = 'cp %p "$WAL_DIR/%f.tmp" && mv "$WAL_DIR/%f.tmp" "$WAL_DIR/%f"'
archive_timeout = 60
restore_command = 'cp "$WAL_DIR/%f" %p'
recovery_target_action = 'promote'
EOF

touch "$PGDATA/recovery.signal"
LOGFILE="$PGDATA/postgresql.log"

"$PG_BIN/pg_ctl" -D "$PGDATA" -l "$LOGFILE" -w -t 60 start >/dev/null

# Wait until PostgreSQL finishes WAL replay and promotes to read-write.
PG_URL="postgresql://$USER@127.0.0.1:$PORT/$DB"
PROMOTED=0
for _ in $(seq 1 120); do
  if "$PG_BIN/pg_isready" -h 127.0.0.1 -p "$PORT" -U "$USER" -d "$DB" >/dev/null 2>&1; then
    IN_REC=$("$PG_BIN/psql" "$PG_URL" -t -A -c "SELECT pg_is_in_recovery();" 2>/dev/null || echo "t")
    if [[ "$IN_REC" == "f" ]]; then
      PROMOTED=1
      break
    fi
  fi
  sleep 0.25
done
[[ "$PROMOTED" -eq 1 ]] || { echo "restore-pg: Postgres did not finish recovery in time; log:" >&2; tail -n 40 "$LOGFILE" >&2; exit 1; }

SEAL_RESTORED=false
if [[ -f "$ARCHIVE/seal.key" ]]; then
  DEST_SEAL_DIR="${SEAL_DIR:-$PGDATA}"
  mkdir -p "$DEST_SEAL_DIR"
  cp "$ARCHIVE/seal.key" "$DEST_SEAL_DIR/seal.key.tmp-$$"
  chmod 600 "$DEST_SEAL_DIR/seal.key.tmp-$$"
  mv "$DEST_SEAL_DIR/seal.key.tmp-$$" "$DEST_SEAL_DIR/seal.key"
  SEAL_RESTORED=true
fi

# Verify restored database counts, monetary totals, file bytes, and full SHA-256 log chain.
CENSUS=$(PG_BIN="$PG_BIN" node "$SCRIPT_DIR/verify-pg.mjs" --pg "$PG_URL")
END_MS=$(node -e 'console.log(Date.now())')
RTO_MS=$((END_MS - START_MS))

node -e '
const census = JSON.parse(process.argv[1]);
console.log(JSON.stringify({
  event: "bos.restore.pg",
  from_base: process.argv[2],
  wal_dir: process.argv[3],
  pgdata: process.argv[4],
  pg_url: process.argv[5],
  seal_restored: process.argv[6] === "true",
  rto_ms: Number(process.argv[7]),
  census,
}, null, 2));
' "$CENSUS" "$BASE_DIR" "$WAL_DIR" "$PGDATA" "$PG_URL" "$SEAL_RESTORED" "$RTO_MS"

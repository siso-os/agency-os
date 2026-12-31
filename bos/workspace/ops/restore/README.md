# Agency OS Backup, Off-Server Disaster Recovery & SQLite-to-Postgres Migration

Operational backup, encrypted off-server replication, automated retention clear-out, disaster recovery, and SQLite-to-Postgres migration tooling for Agency OS (`T-572` and `T-573`), isolated in `packages/siso-blocks/bos/workspace/ops/restore/`.

## Tool Choice (from `siso have` + current upstream docs)

| Candidate | License | Client-side encryption before leaving host | Native SSH/SFTP & S3-compatible | Verdict |
|---|---|---|---|---|
| **restic** (0.16+) | BSD-2-Clause | **Yes** — AES-256-CTR + Poly1305-AES authenticated encryption; content-defined Rabin chunking sends only changed chunks | **Yes** — native `sftp:` (OpenSSH) and `s3:` (any S3-compatible endpoint), no fixed vendor | **Chosen for both SQLite & Postgres off-server transport + encryption** |
| **Litestream** (v0.5+) | Apache-2.0 | **No** — removed client-side Age encryption in v0.5+ because monolithic Age files clashed with page-level LTX; relies on provider SSE | Yes (SFTP + S3) | Not used: fails requirement that data + `seal.key` are encrypted client-side before leaving the host |
| **pgBackRest** | MIT | Yes (AES-256-CBC) | Yes (SFTP + S3) | Viable PG-only alternative; `restic` already gives one unified client-side authenticated encryption + SFTP/S3 driver for both SQLite and Postgres with streaming `pg_basebackup` + WAL `archive_command` |
| **WAL-G** | Apache-2.0 (optional GPL LZO) | Yes (libsodium) | S3/SSH (no native SFTP repo driver) | Not used: lacks first-class SFTP repo target and doesn't cover SQLite |

**Why no default target exists:** A client's data may by law stay on their own machines. `offsite-init.mjs`, `offsite-backup.mjs`, `offsite-prune.mjs`, and `offsite-status.mjs` refuse an empty target and never point at any SISO-owned bucket.

**The Library is not in these copies.** Its files, links and old papers lie in `data/library/`, which Data OS copies by itself:
`node library/engine/bin/data-os.mjs backup <space> <new folder>`. `offsite-init.mjs` says so when it finds a Library. One
made with `--stays` may only be copied to a disk of the same machine.

## Security & Network Reality (Read Before Deploying)

- **What the drill measured vs a real WAN line:** The timed drill below ran the far-side OpenSSH `sftp-server` on the **same machine** over a loopback pipe, not across a WAN to a second host. Its 2.11 min (SQLite) and 2.06 min (Postgres) times measure decryption, extraction, WAL replay, and full 16-table + 2 GiB verification. Over a real **100 Mbit/s** line, pulling `2.40 GiB` (SQLite) adds **~3.4 min theoretical (~3.8–4.2 min real TCP/SSH)** and `2.60 GiB` (Postgres) adds **~3.7 min theoretical (~4.1–4.5 min real)**, bringing real-line total restore time to **~6.0–6.6 minutes** (still well inside the 30-minute target).
- **If the client server is broken into:** Because the client server holds the SSH or S3 write credentials used to upload and prune copies, an attacker with root access on the client server can also delete the far copies on a normal writable target. To stop a compromised server from wiping its own history, owners should either (1) use an **append-only far side** (`restic rest-server --append-only`, or **S3 Object Lock / WORM** with an IAM key that allows `PutObject` and denies `DeleteObject`, running `offsite-prune.mjs` from a separate trusted admin host or bucket lifecycle rule), or (2) take **independent read-only snapshots on the far host** (ZFS / Btrfs / storage-box snapshots that the client server's SSH account cannot delete).

## Off-Server Encrypted Runbooks (T-572)

### 0. Install `restic` safely on a fresh server (no `curl | sh`)

`install-systemd.mjs` calls this automatically if `restic` is missing, or you can run it standalone. It uses the distro's package manager (`apt-get`, `dnf`, `yum`, `apk`, `pacman`, `brew`) or downloads the pinned official release (`v0.20.0`) and verifies its hardcoded SHA-256 checksum before unpacking:

```sh
sudo node packages/siso-blocks/bos/workspace/ops/restore/install-restic.mjs
# Or force the SHA-256-verified pinned GitHub release:
sudo node packages/siso-blocks/bos/workspace/ops/restore/install-restic.mjs --method release
```

### 1. Initialize encrypted off-server target (one-time per business)

Generates a 256-bit key on the client's server, writes it `0600` locally, initializes the encrypted repository on the far side, writes the default retention policy into `config.json` (all fields editable: every copy for `2h`, hourly for `2d`, daily for `30d`, monthly for `12m`, `max_repack_size: "256M"`), and **prints the key once** for the owner to store off-server. `seal.key` is encrypted inside the repository and never travels or rests on the far side in the clear.

```sh
# SQLite over SSH/SFTP (or use --target s3:https://endpoint/bucket/prefix --s3-env-file /etc/bos-backup/s3.env)
sudo node packages/siso-blocks/bos/workspace/ops/restore/offsite-init.mjs \
  --config /etc/bos-backup/config.json \
  --engine sqlite \
  --target sftp:backup@far-host.example:/srv/backups/business-1 \
  --data /var/lib/bos/data

# Postgres 16
sudo node packages/siso-blocks/bos/workspace/ops/restore/offsite-init.mjs \
  --config /etc/bos-backup/config.json \
  --engine postgres \
  --target sftp:backup@far-host.example:/srv/backups/business-1 \
  --pg postgresql://bos@127.0.0.1:5432/bos \
  --pgdata /var/lib/bos/pgdata \
  --seal /var/lib/bos/data/seal.key
```

### 2. Install `restic` + systemd units & timers (backups every 60s, clear-out daily, health check every 5m)

```sh
sudo node packages/siso-blocks/bos/workspace/ops/restore/install-systemd.mjs \
  --config /etc/bos-backup/config.json \
  --user bos \
  --enable
```

- **SQLite**: writes `bos-backup.service` + `bos-backup.timer` (`OnBootSec=45s`, `OnUnitActiveSec=60s`, `Persistent=true`), `bos-backup-prune.service` + `bos-backup-prune.timer` (`OnCalendar=*-*-* 03:15:00`, `Persistent=true`), and `bos-backup-check.service` + `bos-backup-check.timer`. Each backup pins an exact WAL read-mark (`wal-freeze-zero-stage`), verifies `disk_n === snap_n` via `immutable=1`, and uploads only changed encrypted chunks via `restic` (waiting up to `--retry-lock 6m` if the daily prune holds an exclusive lock).
- **Postgres 16**: writes `bos-backup-base.*` (daily streaming `pg_basebackup -Ft -X fetch -D - | restic backup --stdin`), `bos-backup-prune.*` (daily retention clear-out that never removes WAL needed by any remaining basebackup), and `bos-backup-check.*`, and prints the exact `archive_command` line (`offsite-backup.mjs --config ... --mode wal --wal-path %p --wal-name %f`) to pair with `wal_level = replica`, `archive_mode = on`, `archive_timeout = 60`.

### 2b. The same on a Mac (launchd)

```sh
sudo node packages/siso-blocks/bos/workspace/ops/restore/install-launchd.mjs \
  --config /etc/bos-backup/config.json --user <the Mac user that runs Agency OS> --dry-run   # shows it, changes nothing
sudo node packages/siso-blocks/bos/workspace/ops/restore/install-launchd.mjs \
  --config /etc/bos-backup/config.json --user <the Mac user that runs Agency OS> --enable
```

The same four jobs at the same times, as LaunchDaemons in `/Library/LaunchDaemons`: they run with nobody signed in and start again after a restart. That
user must be able to read `config.json`, the key file and the SSH key. Logs: `/Library/Logs/bos-backup/`. SQLite only. **A Mac that sleeps copies nothing**
until it wakes: `sudo pmset -a sleep 0` on one that serves a shop. What it writes is tested; it has not been started on a real Mac yet.

### 3. Retention & daily clear-out (`forget` + `prune`)

```sh
node packages/siso-blocks/bos/workspace/ops/restore/offsite-prune.mjs \
  --config /etc/bos-backup/config.json
```

- **Default keeping rules** (changeable under `"retention"` in `config.json`): every copy for 2 hours (`--keep-within 2h`), hourly for 2 days (`--keep-within-hourly 2d`), daily for 30 days (`--keep-within-daily 30d`), monthly for 12 months (`--keep-within-monthly 12m`), with `--max-repack-size 256M` bounding daily repack lock time.
- **Interrupted prune & stale locks:** If a prune is killed halfway (`SIGKILL` / power loss), restic's copy-on-write repository remains readable. Before every backup or prune, `clearStaleLocksIfOwnerGone` inspects far-side locks without taking a lock and removes a stale lock **only** when its owner PID on this host is confirmed dead (`ESRCH`) or a remote lock is >30m old; live exclusive locks are never touched, so minute copies wait cleanly via `--retry-lock 6m`.

### 4. Check far-side backup health, fullness & clear-out freshness (privilege-separated status file)

Reads the **far side** directly without blocking on prune locks (`--no-lock`). Reports copy age, far-side backup bytes + disk fullness (where the target reports it), and last clear-out age. Exits non-zero when no target is configured, the far side is unreachable, the key is wrong, a piece is damaged (`--check-data`), the latest copy is older than 5 minutes (`--max-age-sec 300`), the last clear-out is over 3 days old (`--max-prune-age-sec 259200`), or the far disk is >=95% full.

With `--write /var/lib/bos-backup/status.json` (configured automatically by `install-systemd.mjs`), the health timer writes an atomic mode-`0644` file (temp file + rename, written on failure too) containing **only** `{ ok, code, line, checkedAt }` — never any target address, path, bucket, or key, error text included. The internet-facing web app never touches `/etc/bos-backup`, the backup key, `restic`, or the far side; it calls `readOffsiteStatus(process.env.BACKUP_STATUS, { maxAgeSec: 900 })` from `read-offsite-status.mjs`.

```sh
node packages/siso-blocks/bos/workspace/ops/restore/offsite-status.mjs \
  --config /etc/bos-backup/config.json \
  --write /var/lib/bos-backup/status.json \
  --max-age-sec 300
```

### 5. One-command restore onto a brand-new empty server (far side + owner's key only)

Without the key (or with a wrong key), restore fails immediately with: `Cannot open the backup: the backup key is missing or wrong.`

```sh
# SQLite
node packages/siso-blocks/bos/workspace/ops/restore/offsite-restore.mjs \
  --engine sqlite \
  --target sftp:backup@far-host.example:/srv/backups/business-1 \
  --key-file /root/owner-backup.key \
  --to /var/lib/bos/data

# Postgres 16
node packages/siso-blocks/bos/workspace/ops/restore/offsite-restore.mjs \
  --engine postgres \
  --target sftp:backup@far-host.example:/srv/backups/business-1 \
  --key-file /root/owner-backup.key \
  --to /var/lib/bos \
  --port 5432 --db bos --user bos
```

#### From a dead server to a shop somebody is signed in to (SQLite)

You need the owner's backup key, the address of the copies and a way in to them. Nothing of the old server.

1. On the new machine: Node 22.18 or newer, the app's folder (`npm ci && npm run build`), and `restic` (step 0).
2. Run the SQLite command above with `--to <app>/data`, an empty folder. It puts back `business.db` with the files in it, and `seal.key`.
   **Without `seal.key` nobody's second code works**, and no login to another service opens. It also lays `OUTBOUND_PAUSED.json`.
3. `ADDRESS=https://<the shop's address> BACKUP_STATUS=/var/lib/bos-backup/status.json npm start`, then lead the shop's address to this machine.
4. Sign in with the same password and second code as before. Open an order, and a photo.
5. Nothing goes out yet, because the copy may be older than the last message sent. Settings, Messages shows an owner what waits. Drop what was sent
   already, then let it go on.
6. Copies start again only once you do step 2 (or 2b) on this machine too.

`bos/test/workspace-dead-server.test.ts` does 2 to 5 on made-up data, from a copy on the same disk. The far side is proven by `drill-offsite.mjs`.

### 5b. Versions put in by an installer (signed releases)

Three things the app does for a tool that installs releases side by side and can go back:

| The installer | The app |
|---|---|
| runs `sh -c 'exec node src/server/start.ts raise "$SISO_DB_PATH"'` as its migrate step, on a copy | takes the store as far as this version knows, in one transaction, and opens nothing else |
| starts the service with `MANAGED=1` | does not take an older store further by itself: it stops and names the command above |
| lays `OUTBOUND_PAUSED.json` in its install folder, or `HOLD_FILE` names another | sends no mail, text, talk or hook while the file is there; what waits goes on waiting, and an owner is told why |

### 6. One-command SQLite -> Postgres migration (T-573)

Copies all 16 tables atomically via streaming `COPY` (applying `schema.pg.sql` and the approval tables of the foundation (`schema('postgres')` in `packages/siso-blocks/bos/workspace/packages/foundation.js`)), preserves historical `approval_*` timestamps, re-enables triggers, and fails non-zero if any count, monetary total, file byte total, SHA-256 digest, or hash-chain entry differs:

```sh
node packages/siso-blocks/bos/workspace/ops/restore/migrate-sqlite-to-pg.mjs \
  --sqlite /var/lib/bos/data/business.db \
  --pg postgresql://bos@127.0.0.1:5432/bos
```

## Timed Off-Server Drill Results (Enforced 2-vCPU, 4-GiB RAM, 0-Swap Cgroup)

Reproduced on a check machine (Linux x86_64, Node v22.24.0, SQLite 3.45.1, PostgreSQL 16.16, restic over OpenSSH `sftp-server` on the same host with byte-accurate wire meter) inside `systemd-run --scope -p MemoryMax=4G -p MemorySwapMax=0 -p CPUQuota=200%` (`memory.max=4294967296`, `memory.swap.max=0`, `cpu.max=200000 100000`; Node peak RSS 87 MB SQLite / 145 MB Postgres). After seeding and steady live writes (~5 writes/sec at 60 s backup cadence), **everything on the client server was deleted** (DB, `seal.key`, config, local backup key) and restored onto an empty folder using only the far side and the owner's key. All data is made up.

| Engine (500,000 bills + 2.00 GiB files) | Business size | Initial upload | Steady-load wire bandwidth (60s cadence, ~5 writes/s) | Data lost (RPO) | Time to come back (RTO, local SFTP / est. 100 Mbit/s WAN) | Verification |
|---|---|---:|---:|---:|---:|---|
| **SQLite** (`wal-freeze-zero-stage` + restic SFTP) | 500,596 bills, 500,667 log rows, 2.00 GiB files (`2.40 GiB` DB) | 26.64 s (`2,455 MiB`) | **92.23 MB/hour** (`3.71 MB` over wire in 138 s; avg incremental backup `8.75 s`) | **10.65 s** (10 writes; <= 60 s prod vs 300 s limit) | **2.11 min** (`126.71 s`) / **~6.0 min** at 100 Mbit/s | 16/16 tables, 500,586 bills, exact monetary totals, `2,147,508,274` file bytes, 500,667-entry SHA-256 chain, `seal.key`, zero plaintext on far side |
| **Postgres 16** (streaming `pg_basebackup` + WAL `archive_command` via restic SFTP) | 500,574 bills, 500,645 log rows, 2.00 GiB files (`2.60 GiB` DB) | 47.74 s (`2,687 MiB`) | **67.06 MB/hour** (`2.40 MB` over wire in 123 s; 6 encrypted WAL segments replayed) | **6.58 s** (10 writes; <= 60 s prod vs 300 s limit) | **2.06 min** (`123.64 s`) / **~6.3 min** at 100 Mbit/s | 16/16 tables, 500,564 bills, exact monetary totals, `2,147,508,274` file bytes, 500,645-entry SHA-256 chain, `seal.key`, zero plaintext on far side |

### Retention, Prune-While-Copying & Interrupted-Prune Drill (`drill-retention.mjs`)

Reproduced there inside the same enforced `2-vCPU / 4-GiB / 0-swap` cgroup (`memory.max=4294967296`, `memory.swap.max=0`, `cpu.max=200000 100000`, Node peak RSS `198 MB`, 8/8 unit tests pass):

- **40-day made-up retention (`restic --time`):** Created **99** snapshots spanning 40 days (`Oct 31`–`Dec 10`), ran `offsite-prune.mjs`, and verified **44 kept / 55 removed** with exact timestamp match (`6` within 2h + `8` hourly within 2d + `28` daily within 30d + `1` monthly within 12m + `1` restic oldest-snapshot anchor) and full post-wipe restore of the newest snapshot.
- **2 GiB prune-while-copying (100 Mbit/s cap, `max_unused=0`):** Repo shrank from `2.370 GiB` to `2.202 GiB` (**171.5 MiB** reclaimed) while `offsite-prune.mjs` held its exclusive lock (`prune` wall `35.07 s`). A concurrent minute backup fired while the exclusive lock was held waited cleanly (`--retry-lock 6m`) and succeeded (`30.45 s` including wait; 178 live writes committed). **Longest gap between far copies while pruning: `35.63 s`** (vs `300 s` limit). Status after: `Last off-server copy arrived 14s ago (...) and opens cleanly. Far side: 2.20 GiB in backups (disk 86% full, 2.54 GiB free); last clear-out 38s ago.`
- **Interrupted prune (`SIGKILL` halfway):** Active exclusive lock was confirmed protected while prune PID was alive (`cleared=0, active=1`); after `SIGKILL`, the dead lock was detected (`owner_alive=false`) and cleared automatically on the next backup (`stale_locks_cleared=1`); repository opened cleanly, passed `restic check --read-data-subset=1/1`, and restored the post-kill backup with 100% parity.
- **Safe `restic` installer (`install-restic.mjs`):** Downloaded official `restic 0.20.0` (`linux_amd64`), verified pinned SHA-256 `0ccd9fa7...72107f7`, confirmed tampered bytes fail closed, and rendered all 6 systemd units (`bos-backup`, `bos-backup-prune`, `bos-backup-check` services & timers).

### Planted Mistakes (each verified red, exit code 1)

1. **Far side unreachable / 6 minutes stale**:
   - Unreachable: exit 1 — `Cannot reach the off-server backup target. (UNREACHABLE)`
   - 6 min stale: exit 1 — `Last off-server copy arrived 6m 6s ago (<timestamp>), over the 5m limit.`
   - No target configured: exit 1 — `Your copies are on this same server — no off-server backup target is set. Configure an SFTP (SSH) or S3-compatible target so a lost server does not lose the business.`
2. **Wrong key on restore**: exit 1 — `Cannot open the backup: the backup key is missing or wrong. (WRONG_KEY)`
3. **Damaged encrypted piece on far side** (1 byte flipped in encrypted data pack): exit 1 — `Backup integrity check failed: one or more encrypted pieces on the far side are damaged. (DAMAGED)`
4. **No clearing / overdue clear-out (>3d)**:
   - Never cleared: exit 1 — `No backup clear-out has ever run (copies span 39d 23h, over the 3d limit). Far side: 105.1 KiB in backups (disk 61% full, 7.13 GiB free).`
   - Overdue (>3d): exit 1 — `Last backup clear-out ran 4d ago (2026-12-10T18:00:00Z), over the 3d limit. Far side: 93.3 KiB in backups (disk 61% full, 7.13 GiB free).`

## Handoff for `claude-bos-ui-kit` (Wiring into `new-os.mjs`, `start.ts`, and Settings -> Data)

Kept out of this commit while `claude-bos-ui-kit` owns the rest of `packages/siso-blocks/**`. The internet-facing app **never** reads `/etc/bos-backup/config.json`, never touches a backup key, and never spawns `restic`; it reads only the sanitized status file written by the 5-minute systemd timer. Minimal lines needed there:

1. **`packages/siso-blocks/bos/bin/new-os.mjs`** (post-scaffold prompt / README): Print the two one-time setup lines pointing to `sudo node ops/restore/offsite-init.mjs --config /etc/bos-backup/config.json --engine sqlite --target <sftp:...|s3:...> --data <DATA>` and `sudo node ops/restore/install-systemd.mjs --config /etc/bos-backup/config.json --enable` (which installs `restic` safely if missing, enables the 60s backup timer, the daily clear-out timer, and the 5m health timer writing `/var/lib/bos-backup/status.json` mode `0644`; zero default target), and note `BACKUP_STATUS=/var/lib/bos-backup/status.json` for the app env.
2. **`packages/siso-blocks/bos/workspace/src/server/start.ts`** (CLI + `openServer`):
   - Read optional `BACKUP_STATUS` env var (e.g. `/var/lib/bos-backup/status.json`).
   - Pass an `offsite` reader into `serve()` that calls `readOffsiteStatus(process.env.BACKUP_STATUS, { maxAgeSec: 900 })` imported from `../../ops/restore/read-offsite-status.mjs` — nothing else (no config path, no key, no `restic`, no child process).
3. **`packages/siso-blocks/bos/workspace/src/server/watch.ts` & `packages/siso-blocks/bos/workspace/src/watch/watch.tsx`** (Settings -> Data / Backup card):
   - Call the `offsite` reader (`readOffsiteStatus`) and display `offsite.line` verbatim to the owner: green when `ok: true` (includes far-side fullness & last clear-out age); warning banner when `code === 'NO_TARGET'` (`"Your copies are on this same server..."`); red alarm when `code` is `CHECK_STOPPED` (`"The backup check itself stopped <age> ago."`), `STATUS_UNREADABLE`, `STALE`, `PRUNE_OVERDUE`, `DISK_FULL`, `UNREACHABLE`, `WRONG_KEY`, or `DAMAGED`.

## T-573 App-Tests Half: Exact Scope Needed for BOS to Run on Postgres

Copy + 16-table count/total/SHA-256 parity + Postgres restore are complete; the BOS app's own test suite cannot run on Postgres yet because `Keep` exposes synchronous `Run` callbacks with SQLite SQL across 12 files in `packages/siso-blocks/bos/workspace/src/server/` (~1,514 lines total; estimate ~350–500 lines edited + ~185 lines new):

1. `sql.ts` (141 lines): Make `Run`, `Keep.write(..., also)`, `Keep.beside(work)`, and `Lines.whole` async; replace `INSERT OR REPLACE`, `WITHOUT ROWID`, `substr()`.
2. New `pg-keep.ts` (~120 lines): `pgKeep(pool)` over `pg@8.23.1` using `schema.pg.sql` and the approval tables of the foundation (`schema('postgres')` in `packages/siso-blocks/bos/workspace/packages/foundation.js`).
3. `steps.ts` (47 lines) & `chain.ts` (100 lines): Make async + dialect-aware `information_schema` and trigger setup.
4. `book.ts` (95 lines): Switch from `runSync` to `runAsync` from `packages/siso-blocks/bos/workspace/packages/foundation.js`.
5. `once.ts` (22 lines) + new `once-pg.ts` (~65 lines): Async Postgres `OnceStore` for `doOnce` in `packages/siso-blocks/bos/workspace/packages/foundation.js`.
6. `jobs.ts` (96), `send.ts` (189), `watch.ts` (175), `vault-logins.ts` (30), `rehearse.ts` (70), `forget.ts` (275): Async `beside`, PK updates instead of `rowid`, `ALTER TABLE ... DISABLE/ENABLE TRIGGER USER`, `octet_length(bytes)`.
7. `server.ts` (2 call sites) & `start.ts` (210): Await async `beside` in `commit`, select `pgKeep(DATABASE_URL)` when set.

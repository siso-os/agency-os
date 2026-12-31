#!/usr/bin/env bash
# Back up the Docs sidecar: AFFiNE's database (pg_dump -Fc of `affine` in docs-postgres), its blob volume (uploaded
# files) and its config volume (private.key: AFFiNE's signing key). The block's own tables (schema `docs`) live in the
# host's database and travel with the host's backup (infra/backup.sh).
#   docs/scripts/backup.sh <compose project> <out dir>
# The out dir is created 0700 and holds a secret (private.key): encrypt it like the host's backups (age) before it
# leaves the box.
set -Eeuo pipefail
P=${1:?compose project, e.g. blocks-docs}; OUT=${2:?out dir}
IMG=ghcr.io/toeverything/affine@sha256:b649f5ce2384ffdf13c23bccf81d759e15973d59d0b0058af65d895a84373099
umask 077; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd)
pg=$(docker ps -q -f "label=com.docker.compose.project=$P" -f "label=com.docker.compose.service=docs-postgres")
[[ -n "$pg" ]] || { echo "backup: docs-postgres of project $P is not running" >&2; exit 2; }
docker exec "$pg" pg_dump -U affine -d affine -Fc > "$OUT/affine.dump"
for v in blobs config; do
  # streamed (no bind mount: works when docker runs in a VM that cannot see this folder)
  docker run --rm --entrypoint tar -v "${P}_docs-$v:/v:ro" "$IMG" czf - -C /v . > "$OUT/$v.tgz"
done
( cd "$OUT" && shasum -a 256 affine.dump blobs.tgz config.tgz > SHA256SUMS )
echo "{\"event\":\"docs.backup\",\"project\":\"$P\",\"dir\":\"$OUT\",\"dump_bytes\":$(wc -c < "$OUT/affine.dump" | tr -d ' ')}"

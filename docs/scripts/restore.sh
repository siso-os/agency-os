#!/usr/bin/env bash
# Restore the Docs sidecar from backup.sh's folder into compose project <project>: AFFiNE stopped, its database
# replaced (pg_restore --clean), blob and config volumes replaced, AFFiNE started again.
#   docs/scripts/restore.sh <compose project> <backup dir> --replace
# --replace is required (it replaces live data); what is there now is first backed up beside the backup dir
# (<backup dir>.pre-restore-<time>), so a restore can itself be undone.
set -Eeuo pipefail
P=${1:?compose project}; IN=${2:?backup dir}
[[ "${3:-}" == --replace ]] || { echo "restore: add --replace (replaces $P's AFFiNE data; the current data is backed up first)" >&2; exit 2; }
IMG=ghcr.io/toeverything/affine@sha256:b649f5ce2384ffdf13c23bccf81d759e15973d59d0b0058af65d895a84373099
IN=$(cd "$IN" && pwd)
( cd "$IN" && shasum -a 256 -c SHA256SUMS >/dev/null ) || { echo "restore: checksums do not match" >&2; exit 2; }
"$(dirname "$0")/backup.sh" "$P" "${IN%/}.pre-restore-$(date +%Y%m%d-%H%M%S)" >/dev/null
svc() { docker ps -aq -f "label=com.docker.compose.project=$P" -f "label=com.docker.compose.service=$1"; }
for s in docs-affine docs-bridge; do c=$(svc $s); [[ -n "$c" ]] && docker stop $c >/dev/null; done
pg=$(svc docs-postgres); [[ -n "$pg" ]] || { echo "restore: docs-postgres of $P does not exist" >&2; exit 2; }
docker start "$pg" >/dev/null
for _ in $(seq 1 60); do docker exec "$pg" pg_isready -U affine -d affine >/dev/null 2>&1 && break; sleep 1; done
docker exec -i "$pg" pg_restore -U affine -d affine --clean --if-exists --no-owner < "$IN/affine.dump"
for v in blobs config; do
  docker run --rm -i --entrypoint sh -v "${P}_docs-$v:/v" "$IMG" -c "find /v -mindepth 1 -delete && tar xzf - -C /v" < "$IN/$v.tgz"
done
for s in docs-bridge docs-affine; do c=$(svc $s); [[ -n "$c" ]] && docker start $c >/dev/null; done
echo "{\"event\":\"docs.restore\",\"project\":\"$P\",\"from\":\"$IN\"}"

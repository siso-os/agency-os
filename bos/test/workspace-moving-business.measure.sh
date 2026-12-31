#!/bin/sh
# Builds a fresh app and measures it with a big made-up business. Run it off the laptop:  box-run -- sh bos/test/workspace-moving-business.measure.sh 1000 60
set -e
cd "$(dirname "$0")/../.."
[ -x node_modules/.bin/vite ] || npm ci --no-audit --no-fund --ignore-scripts >/dev/null 2>&1
# CLEAN=1, for a machine that takes one run at a time: what a run that was cut off left there, its server and its folder.
if [ "${CLEAN:-}" = 1 ]; then
  for one in /proc/[0-9]*; do case "$(readlink "$one/cwd" 2>/dev/null)" in /tmp/moving-*/app*) echo "left over: ${one#/proc/} $(tr '\0' ' ' <"$one/cmdline")"; kill "${one#/proc/}" ;; esac; done
  rm -rf /tmp/moving-??????
fi
kit=$PWD; work=$(mktemp -d "${MEASURE_DIR:-${TMPDIR:-/tmp}}/moving-XXXXXX"); trap 'rm -rf "$work"' EXIT; trap 'exit 1' TERM INT HUP
export PATH="$kit/node_modules/.bin:$PATH" NODE_PATH="$kit/node_modules"
echo "place: $(curl -s -m 2 -H 'Metadata-Flavor: Google' http://metadata.google.internal/computeMetadata/v1/instance/machine-type || true) $(nproc) cores, load $(cut -d' ' -f1-3 /proc/loadavg), $(free -g | awk '/Mem/{print $2" GB, "$7" free"}')"
node --no-warnings bos/bin/new-os.mjs "$work/app" --name 'Made-up shop' --lang vi --currency VND --zone Asia/Ho_Chi_Minh --no-library >/dev/null
ln -s "$kit/node_modules" "$work/app/node_modules"
(cd "$work/app" && vite build >/dev/null 2>&1 && vite build --ssr >/dev/null 2>&1)
node bos/test/workspace-moving-business.bundle.mjs bos/test/workspace-moving-business.measure.ts "$work/measure.mjs"
node --no-warnings --max-old-space-size=8000 "$work/measure.mjs" drive "$work/app" "$work" "${1:-1000}" "${2:-60}"
echo "load after: $(cut -d' ' -f1-3 /proc/loadavg)"

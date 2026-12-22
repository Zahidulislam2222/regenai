#!/usr/bin/env bash
# Bounded local load check: two storefront copies, one of them stopped and started mid-run.
#   bash scripts/load-smoke.sh IMAGE OUTPUT_DIRECTORY
set -euo pipefail
export STOREFRONT_IMAGE="${1:?Expected a storefront image}"
output="${2:?Expected an output directory}"
mkdir -p "$output"
export LOAD_OUTPUT="$(cd "$output" && (pwd -W 2>/dev/null || pwd))"
chmod 777 "$output"
cd "$(dirname "${BASH_SOURCE[0]}")/../deploy/local-scale"
compose() { docker compose --profile load "$@"; }
trap 'compose down --timeout 5 >/dev/null 2>&1 || true' EXIT
rm -f "$LOAD_OUTPUT/summary.json"

compose up -d --wait balancer
# The same command must reach the storefront, or a failure outside proves nothing.
compose exec -T balancer wget -q -T 5 -O /dev/null http://storefront-a:3001/readyz
compose exec -T balancer wget -q -T 5 -O /dev/null https://example.com 2>/dev/null &&
  { echo "The test network can reach the internet" >&2; exit 1; }

(
  sleep 18; compose stop --timeout 10 storefront-a
  sleep 14; compose start storefront-a
) >"$LOAD_OUTPUT/replica.log" 2>&1 &
replica=$!
status=0
compose run --rm -T load >"$LOAD_OUTPUT/k6.log" 2>&1 || status=$?
wait "$replica"
docker stats --no-stream --format '{{.Name}} cpu {{.CPUPerc}} mem {{.MemUsage}}' \
  $(compose ps -q storefront-a storefront-b) >"$LOAD_OUTPUT/resources.txt"
[ -s "$LOAD_OUTPUT/summary.json" ] || { cat "$LOAD_OUTPUT/k6.log" >&2; echo "No load result" >&2; exit 1; }
node -e '
const m = JSON.parse(require("fs").readFileSync(process.argv[1])).metrics;
const t = m.http_req_duration.values;
console.log(`requests ${m.http_reqs.values.count}, checks passed ${m.checks.values.passes}, failed ${m.checks.values.fails}, dropped ${m.dropped_iterations?.values.count ?? 0}`);
console.log(`median ${t.med.toFixed(0)} ms, p95 ${t["p(95)"].toFixed(0)} ms, p99 ${t["p(99)"].toFixed(0)} ms, max ${t.max.toFixed(0)} ms`);
console.log(`copy a ${m.served_by_a?.values.count ?? 0}, copy b ${m.served_by_b?.values.count ?? 0}, received ${m.data_received.values.count} bytes`);
' "$LOAD_OUTPUT/summary.json"
exit "$status"

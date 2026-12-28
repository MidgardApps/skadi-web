#!/bin/sh
# Local parity for the web app, its image, and the browser tests (CI-008).
# Same paths, excludes, and tool versions as the hosted jobs. A job that cannot run here prints "skipped:".
# ci-jobs: node-quality client-contract browser secret-leak required
set -eu

ROOT="$(CDPATH='' cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

IMAGE=skadi-web:local
IMAGE_MB="$(python3 scripts/read-threshold.py docs/guardrails/docker/profile.thresholds.yml image_max_size_mb)"
MAX_BYTES=$((IMAGE_MB * 1024 * 1024))
REPORTS="$ROOT/.cache/reports"
NODE_IMAGE=node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

# Parts that share no file, port, or database run together. Each writes its own log, and
# finish_parts prints every log in order and fails when one part failed.
PARTS=""
start_part() {
	"$1" >"$REPORTS/$1.log" 2>&1 &
	PARTS="${PARTS} $1:$!"
}
finish_parts() {
	broken=""
	for part in $PARTS; do
		wait "${part##*:}" || broken="${broken} ${part%%:*}"
		echo "==> ${part%%:*}"
		cat "$REPORTS/${part%%:*}.log"
	done
	PARTS=""
	if [ -n "$broken" ]; then
		echo "failed:${broken}" >&2
		exit 1
	fi
}

# The comparisons with the base branch need the current one.
git fetch --quiet origin main

echo "==> pins, thresholds, docs, callers"
sh scripts/check-pins.sh
sh scripts/check-threshold-drift.sh
sh scripts/check-workflow-callers.sh
for file in README.md CHANGELOG.md docs/ai-agent-handoff.md docs/issues.yml; do
	test -s "$file"
done
python3 scripts/lint-doc-links.py

echo "==> secrets"
# From the root, over the history of every branch. No hosted job runs Gitleaks, so this is stricter than CI.
GIT_COMMON="$(git rev-parse --path-format=absolute --git-common-dir)"
docker run --rm -u "$(id -u):$(id -g)" -v "$ROOT:$ROOT:ro" -v "$GIT_COMMON:$GIT_COMMON:ro" -w "$ROOT" \
	ghcr.io/gitleaks/gitleaks@sha256:b109bc5f8f76a38196a3e413704fc5b9e3c32360bce4e4b603bd6f45b3721dbb \
	detect --source . --no-banner --redact

echo "==> scaffold"
sh scripts/check-scaffold-local.sh
# After the step above, which creates the virtual environment.
PATH="$ROOT/.cache/scaffold-venv/bin:$PATH" sh .github/scaffold/scripts/check-ci-jobs.sh .

echo "==> contract (client-contract: lock and release)"
python3 .github/scaffold/scripts/contract_lock.py --root . --lock web/api.lock check --release

# docs, policy, pins, scaffold, threshold drift, and suppressions of the hosted workflow, from the pinned
# commondevops. The guardrails token is not needed here.
ops_jobs() {
	sh scripts/run-ops-local.sh .github/workflows/ops.yml
}
# node-quality, and client-contract: the committed client is the generated one.
web_gates() {
	# The host network, as the browser tests use: a container network may lack a DNS server that answers.
	docker run --rm --network host -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$ROOT/web:/src" -w /src "$NODE_IMAGE" sh -ec '
		npm ci --no-audit --no-fund
		npm audit --audit-level=high
		npm run generate:api
		npm run format:check
		npm run typecheck
		npm run lint
		npm run test:coverage'
	git diff --exit-code -- web/src/api
}
# web-build, web-scan
image_gates() {
	# The id and not the tag, which a gate in another checkout may move.
	built="$(docker build -q -t "$IMAGE" web)"
	size="$(docker image inspect "$built" --format '{{.Size}}')"
	echo "$IMAGE $size bytes (limit $MAX_BYTES)"
	test "$size" -le "$MAX_BYTES"
}

echo "==> ops, web, and the image, at the same time"
mkdir -p "$REPORTS"
start_part ops_jobs
start_part web_gates
start_part image_gates
finish_parts
echo "skipped: node-quality coverage floors from the pinned profile (the test command enforces 95 itself, and check-threshold-drift compares it), strict_tsconfigs (tsc runs with strict)"
echo "skipped: web-lint, web-scan, compose-smoke headers (the hosted containerdevops jobs have no local runner)"

echo "==> browser tests, axe, and the installable app (browser, secret-leak)"
BROWSER_CHECKS=1 sh scripts/e2e.sh
echo "skipped: image-guard (Dependabot only), web-publish, release (tag push), rescan (schedule), mutation-node (schedule; npm run mutation:<group> runs one group of it here)"

echo "==> check-ci-local passed"

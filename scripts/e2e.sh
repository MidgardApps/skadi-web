#!/bin/sh
# Run the browser tests against the real API, then search what the server kept for personal data.
# Arguments go to `playwright test`, for example `--project=desktop race-day`.
# SKADI_API_IMAGE chooses another API. The default is the release in web/api.lock, pinned by digest.
# SHOTS=1 also writes a picture of every page to web/test-results/shots.
# KEEP_STACK=1 leaves the stack running and does not search: the hosted secret-leak job does both.
# BROWSER_CHECKS=1 also runs axe and the installable-app check of nodedevops, as the hosted browser job does.
# WEB_PORT and MAILPIT_PORT choose the ports. The default is a free one, and the stack and its web image are named
# after WEB_PORT, so runs in two checkouts do not meet.
# The data that the search reads is in leak-data/. A fresh checkout gets web/node_modules from the lockfile.
set -eu

cd "$(git rev-parse --show-toplevel)"
ROOT="$PWD"
PLAYWRIGHT_IMAGE=mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199
sh scripts/check-api-image.sh
free_port() {
	python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'
}
export WEB_PORT="${WEB_PORT:-$(free_port)}" MAILPIT_PORT="${MAILPIT_PORT:-$(free_port)}"
PROJECT="skadi-web-e2e-$WEB_PORT"
# Not skadi-web:local, which the gate builds: the update check below builds a changed app.
export SKADI_WEB_IMAGE="skadi-web:e2e-$WEB_PORT"
COMPOSE="docker compose -p $PROJECT -f docker-compose.yml -f docker-compose.e2e.yml"
LEAK="$ROOT/leak-data"

cleanup() {
	if [ -z "${KEEP_STACK:-}" ]; then
		$COMPOSE down -v --remove-orphans >/dev/null 2>&1 || true
		docker image rm "$SKADI_WEB_IMAGE" >/dev/null 2>&1 || true
	fi
}
trap cleanup EXIT
$COMPOSE down -v --remove-orphans >/dev/null 2>&1 || true
$COMPOSE up --wait --build --quiet-pull

docker run --rm --network host --ipc host -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$ROOT/web:/src" -w /src \
	-e CI=1 -e WEB_URL="http://localhost:$WEB_PORT" -e MAIL_URL="http://127.0.0.1:$MAILPIT_PORT" \
	-e SHOTS="${SHOTS:+test-results/shots}" "$PLAYWRIGHT_IMAGE" \
	sh -c 'if [ ! -d node_modules ]; then npm ci --no-audit --no-fund; fi; exec npx --no-install playwright test "$@"' playwright "$@"

echo "==> what the server kept"
rm -rf "$LEAK"
mkdir -p "$LEAK/sources"
# One name=value line for each marked value of the tests.
sed -n '/^export const MARKED = {/,/^} as const;/p' web/e2e/people.ts | sed -n 's/^ *\([a-z]*\): "\(.*\)",$/\1=\2/p' >"$LEAK/markers.env"
$COMPOSE exec -T postgres pg_dump -U skadi -d skadi >"$LEAK/sources/database.sql"
$COMPOSE logs --no-color >"$LEAK/sources/logs.txt"
python3 scripts/e2e-mail.py "$MAILPIT_PORT" "$LEAK/sources/mail.txt"
if [ -z "${KEEP_STACK:-}" ]; then
	echo "==> personal data on the server"
	python3 "$(sh scripts/commondevops-pin.sh)/scripts/check_secret_leak.py" --markers "$LEAK/markers.env" --sources "$LEAK/sources"
fi

# A value of the browser job in ci.yml, so that it is written once.
job_value() {
	value="$(sed -n "s/^      $1: //p" .github/workflows/ci.yml)"
	test -n "$value" || {
		echo "ci.yml has no $1" >&2
		exit 1
	}
	echo "$value"
}

# Last, because the update changes the stack.
browser_checks() {
	GATES="$(sh scripts/nodedevops-pin.sh)/scripts"
	AXE_PAGES="$(job_value axe_pages)"
	PWA_API_PATHS="$(job_value pwa_api_paths)"
	export GATES AXE_PAGES PWA_API_PATHS PLAYWRIGHT_IMAGE WORKSPACE="$ROOT" BASE_URL="http://127.0.0.1:$WEB_PORT"
	in_browser="$GATES/in-browser-image.sh"
	profile="$ROOT/.cache/pwa-profile"
	changed="$ROOT/.cache/pwa-update"
	rm -rf "$profile" "$changed"
	mkdir -p "$changed"
	docker run --rm --network host -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$GATES/browser:/src" -w /src "$PLAYWRIGHT_IMAGE" \
		npm ci --no-audit --no-fund
	echo "==> axe on $AXE_PAGES"
	(cd web && PASS_ENV=AXE_PAGES bash "$in_browser" node "$GATES/browser/axe.mjs")
	echo "==> installable app: manifest, offline start, caches, and an update"
	(cd web && PASS_ENV=PWA_API_PATHS bash "$in_browser" node "$GATES/browser/pwa.mjs" before "$profile")
	# The update changes a source file, so it builds a copy and not the working tree.
	cp docker-compose.yml docker-compose.e2e.yml "$changed/"
	tar -C "$ROOT" --exclude=web/node_modules --exclude=web/dist --exclude=web/coverage --exclude=web/test-results \
		-cf - web | tar -C "$changed" -xf -
	(
		cd "$changed/web"
		COMPOSE_PROJECT_NAME="$PROJECT" COMPOSE_FILE="$changed/docker-compose.yml:$changed/docker-compose.e2e.yml" \
			sh "$ROOT/scripts/e2e-update.sh"
	)
	(cd web && PASS_ENV=PWA_API_PATHS bash "$in_browser" node "$GATES/browser/pwa.mjs" after "$profile")
	rm -rf "$profile" "$changed"
}
if [ -n "${BROWSER_CHECKS:-}" ]; then
	browser_checks
fi
echo "==> e2e passed"

#!/bin/sh
# Print the folder of the nodedevops checkout at the commit that ci.yml pins, and fetch it first when it is missing.
# The browser checks run from the scripts of the pin, not from a second copy (CI-034).
set -eu

ROOT="$(git rev-parse --show-toplevel)"
PIN="$(sed -n 's/.*node-e2e\.yml@\([0-9a-f]\{40\}\).*/\1/p' "${ROOT}/.github/workflows/ci.yml")"
dest="${ROOT}/.cache/nodedevops"
test "${#PIN}" -eq 40 || {
	echo "ci.yml has no node-e2e.yml pin" >&2
	exit 1
}

if [ "$(git -C "${dest}" rev-parse HEAD 2>/dev/null || true)" != "${PIN}" ]; then
	rm -rf "${dest}"
	mkdir -p "${dest}"
	git -C "${dest}" init -q
	git -C "${dest}" fetch -q --depth 1 https://github.com/pirlruc/nodedevops.git "${PIN}" >&2
	git -C "${dest}" checkout -q --detach FETCH_HEAD >&2
fi
echo "${dest}"

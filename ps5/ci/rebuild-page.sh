#!/usr/bin/env bash
# Stage ps5/app from an upstream checkout that already carries the overlay.
#
#   rebuild-page.sh <upstream-dir> <upstream-tag> <version> <out-dir>
#
# Needs python3 and network access on the first run (make page downloads the
# pinned elfldr and unified-autoloader releases and verifies their digests).
# Does not need the PS5 SDK.
set -euo pipefail

UPSTREAM="${1:?usage: rebuild-page.sh <upstream-dir> <upstream-tag> <version> <out-dir>}"
TAG="${2:?}"
VERSION="${3:?}"
OUT="${4:?}"
CI_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TITLE="Solo & Nova WebKit Autoloader v${VERSION} (modified build of itsPLK ${TAG})"

echo "[rebuild] make page in ${UPSTREAM} as ${VERSION}"
( cd "${UPSTREAM}" && make page BUILD_VERSION="${VERSION}" BUILD_TITLE="${TITLE}" )

echo "[rebuild] staging into ${OUT}"
rm -rf "${OUT}"
mkdir -p "${OUT}"
cp -a "${UPSTREAM}/build/autoloader/." "${OUT}/"

python3 "${CI_DIR}/write-integrity.py" \
    --dir "${OUT}" \
    --version "${VERSION}" \
    --generated "$(date -u '+%Y-%m-%d %H:%M UTC')"

test -f "${OUT}/index.html"
test -f "${OUT}/app.js"
test -f "${OUT}/payloads/autoloader.js"
echo "[rebuild] done: $(find "${OUT}" -type f | wc -l) files in ${OUT}"

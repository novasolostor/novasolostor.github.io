#!/usr/bin/env bash
# Build the Solo & Nova installer ELF on any machine that has Docker.
#
#   bash ps5/ci/build-elf.sh
#   VERSION=1.0.0-solonova-0.9.0 WORK=/tmp/wkal bash ps5/ci/build-elf.sh
#
# Same steps and same gates as .github/workflows/build-solo-nova-webkit.yml:
# clone upstream at ps5/upstream-base.txt, apply the overlay, build with upstream's
# Docker SDK recipe, prove the artifact is ours, then put it in ps5/download and
# link it on the landing page. Needs ~15 GB free disk and 20-40 minutes, because
# the SDK image compiles LLVM for the PS5 target.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

TAG="$(tr -d '[:space:]' < ps5/upstream-base.txt)"
BASE="${TAG#v}"
VERSION="${VERSION:-1.0.0-solonova-${BASE}}"
WORK="${WORK:-$(mktemp -d)}"

command -v docker >/dev/null || { echo "docker is required"; exit 1; }

echo "[1/6] upstream ${TAG} -> ${WORK}/upstream"
rm -rf "$WORK/upstream"
git clone --quiet --branch "$TAG" --depth 1 --recurse-submodules --shallow-submodules \
    https://github.com/itsPLK/ps5-webkit-autoloader.git "$WORK/upstream"

echo "[2/6] overlay"
cp -a ps5/upstream-overlay/. "$WORK/upstream/"
python3 ps5/ci/check-overlay.py --upstream "$WORK/upstream" --stage post

echo "[3/6] build (Docker SDK image, this is the slow part)"
( cd "$WORK/upstream" && BUILD_TYPE=stable CUSTOM_VERSION="solonova-${BASE}" ./build_release.sh )

ELF="$(ls "$WORK"/upstream/webkit-autoloader-installer_v*.elf)"
HOST="$(ls "$WORK"/upstream/webkit-autoloader-host_v*.py)"
SIZE="$(stat -c %s "$ELF")"

echo "[4/6] verify the artifact is our build (${SIZE} bytes)"
test "$SIZE" -gt 1000000 || { echo "ELF is only ${SIZE} bytes"; exit 1; }
strings "$ELF" | grep -q "Solo & Nova WebKit" || { echo "app name not in the ELF"; exit 1; }
strings "$ELF" | grep -q "$VERSION" || { echo "version ${VERSION} not in the ELF"; exit 1; }
strings "$ELF" | grep -q "/app/${VERSION}/index.html" || { echo "the ELF does not embed a page for ${VERSION}"; exit 1; }
strings "$ELF" | grep -m1 "Solo & Nova WebKit"

echo "[5/6] install into ps5/download"
mkdir -p ps5/download
cp "$ELF" "ps5/download/webkit-autoloader-installer_v${VERSION}.elf"
cp "$HOST" "ps5/download/solo-nova-webkit-autoloader-host_${VERSION}.py"
find ps5/download -name 'webkit-autoloader-installer_v*.elf' ! -name "webkit-autoloader-installer_v${VERSION}.elf" -delete
find ps5/download -name 'solo-nova-webkit-autoloader-host_*.py' ! -name "solo-nova-webkit-autoloader-host_${VERSION}.py" -delete
python3 ps5/ci/link-installer.py --root ps5 --file "webkit-autoloader-installer_v${VERSION}.elf"

echo "[6/6] colour audit"
python3 ps5/ci/check-colours.py ps5

sha256sum "ps5/download/webkit-autoloader-installer_v${VERSION}.elf"
echo "done: ps5/download/webkit-autoloader-installer_v${VERSION}.elf"

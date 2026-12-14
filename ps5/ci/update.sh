#!/usr/bin/env bash
# Rebuild ps5/app from the newest upstream release, but only commit-ready work.
#
# Runs from the repository root. Every step is a gate: the first one that fails
# stops the run, leaves the working tree untouched, and records the check name in
# $RUNNER_TEMP/update/state.json so the workflow can open an issue naming it.
#
#   bash ps5/ci/update.sh
#   FORCE_TAG=v0.9.0 SKIP_HOST=1 bash ps5/ci/update.sh   # local dry run
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
OUT="${RUNNER_TEMP:-/tmp}/update"
mkdir -p "$OUT"
LOG="$OUT/update.log"
STATE="$OUT/state.json"
: > "$LOG"

TAG=""
VERSION=""

log() { printf '%s\n' "$*" | tee -a "$LOG"; }

write_state() { # write_state <status> [failed-check]
  python3 - "$STATE" "$1" "${2:-}" "$TAG" "$VERSION" <<'PY'
import json, sys
path, status, check, tag, version = sys.argv[1:6]
json.dump({"status": status, "failed_check": check, "tag": tag, "version": version},
          open(path, "w"), indent=1)
PY
}

fail() { # fail <check-name> <human message>
  log ""
  log "FAILED CHECK: $1"
  log "$2"
  write_state failed "$1"
  exit 1
}

step() { # step <check-name> <command...>
  local name="$1"; shift
  log ""
  log "=== ${name} ==="
  if ! "$@" >>"$LOG" 2>&1; then
    tail -n 40 "$LOG" | sed 's/^/    /' >&2
    fail "$name" "the log above ends with this step's output"
  fi
  tail -n 3 "$LOG" | sed 's/^/    /'
}

log "upstream watch: $(date -u '+%Y-%m-%d %H:%M UTC')"
log "repo: $ROOT"

# 1. Is there anything to do?
step "resolve upstream release" python3 ps5/ci/check-upstream.py \
    --base-file ps5/upstream-base.txt --outputs "$OUT/release.txt" ${FORCE_TAG:+--force-tag "$FORCE_TAG"}
NEWER="$(sed -n 's/^newer=//p' "$OUT/release.txt")"
TAG="$(sed -n 's/^tag=//p' "$OUT/release.txt")"
VERSION="$(sed -n 's/^version=//p' "$OUT/release.txt")"
ELF_URL="$(sed -n 's/^elf_url=//p' "$OUT/release.txt")"
BASE="$(sed -n 's/^base=//p' "$OUT/release.txt")"
log "base=${BASE:-none} newest=${TAG} newer=${NEWER}"

if [ "${NEWER}" != "true" ]; then
  log "already on the newest usable release; nothing to rebuild"
  write_state no-update
  exit 0
fi

# 2. A clean copy of upstream at that tag, with submodules.
rm -rf "$OUT/upstream"
step "clone upstream ${TAG}" git clone --quiet --branch "$TAG" --depth 1 \
    --recurse-submodules --shallow-submodules \
    https://github.com/itsPLK/ps5-webkit-autoloader.git "$OUT/upstream"
step "update submodules" git -C "$OUT/upstream" submodule update --init --recursive --depth 1
UPSTREAM_COMMIT="$(git -C "$OUT/upstream" rev-parse --short=7 HEAD)"
UPSTREAM_DATE="$(git -C "$OUT/upstream" log -1 --format=%ad --date=short)"

# 3. The overlay must still fit this upstream, before anything is copied.
step "overlay pre-flight" python3 ps5/ci/check-overlay.py --upstream "$OUT/upstream" --stage pre

# 4. Apply it and prove it landed.
cp -a ps5/upstream-overlay/. "$OUT/upstream/"
step "overlay post-flight" python3 ps5/ci/check-overlay.py --upstream "$OUT/upstream" --stage post

# 5. Upstream's own test suites, against the overlaid tree.
step "upstream tests" bash -c "cd '$OUT/upstream' && make test"

# 6. Rebuild the page exactly the way the original build was made.
step "rebuild ps5/app" bash ps5/ci/rebuild-page.sh "$OUT/upstream" "$TAG" "$VERSION" ps5/app

# 7. Rebuild the PC host from the release installer ELF, so the download matches.
if [ "${SKIP_HOST:-0}" = "1" ]; then
  log ""
  log "=== pc host: skipped (SKIP_HOST=1) ==="
else
  step "download release installer" curl -fsSL -o "$OUT/installer.elf" "$ELF_URL"
  step "rebuild pc host" bash -c "cd '$OUT/upstream' && make host HOST_PAYLOAD='$OUT/installer.elf' \
      BUILD_VERSION='$VERSION' BUILD_TITLE='Solo & Nova WebKit Autoloader v$VERSION (modified build of itsPLK $TAG)'"
  mkdir -p ps5/download
  cp "$OUT/upstream/webkit-autoloader-host.py" "ps5/download/solo-nova-webkit-autoloader-host_${VERSION}.py"
  find ps5/download -name 'solo-nova-webkit-autoloader-host_*.py' \
      ! -name "solo-nova-webkit-autoloader-host_${VERSION}.py" -delete
  log "    host: ps5/download/solo-nova-webkit-autoloader-host_${VERSION}.py"
fi

# 8. Version strings, NOTICE, base pointer.
step "sync version strings" python3 ps5/ci/sync-version.py --root ps5 \
    --version "$VERSION" --tag "$TAG" --commit "$UPSTREAM_COMMIT" --date "$UPSTREAM_DATE"
printf '%s\n' "$TAG" > ps5/upstream-base.txt

# 9. Colour rule and browser verification, the same checks as the first build.
step "colour audit" python3 ps5/ci/check-colours.py ps5 g2all/index.html
step "browser verification" node ps5/ci/verify-app.js --root . --version "$VERSION"

# 10. Nothing outside ps5/ may change: the PS4 side is not this job's business.
UNEXPECTED="$(git status --porcelain | awk '{print $2}' | grep -v '^ps5/' || true)"
if [ -n "$UNEXPECTED" ]; then
  log "unexpected files changed outside ps5/:"
  log "$UNEXPECTED"
  fail "scope check" "the rebuild touched files outside ps5/"
fi

log ""
log "OK: ps5/app rebuilt from ${TAG} as ${VERSION}"
write_state updated
exit 0

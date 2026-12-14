#!/usr/bin/env python3
"""Verify the Solo & Nova overlay still applies cleanly to an upstream checkout.

Two things are checked:

  pre  - the upstream tree still looks like the tree this overlay was written
         against: every patched file is byte-identical to the recorded base, and
         the anchors our pages and build script depend on are still present.
         A failure here means upstream moved and a human must merge the overlay.
  post - after copying the overlay in, every overlay file must be byte-identical
         to what the overlay carries, so a silent copy failure cannot pass.
"""
import argparse
import hashlib
import json
import os
import sys

# Files that must still contain these strings for the overlay to make sense.
ANCHORS = {
    "frontend/autoloader/index.html": [
        '<script type="module" src="./src/site.js">',
        'id="console"',
        "[[VERSION_PLACEHOLDER]]",
        "[[ELFLDR_FILENAME]]",
        "[[PAYLOAD_ELF_FILENAME]]",
    ],
    "frontend/installer-page/index.html": [
        'manifest="/cache.appcache"',
        "[[VERSION_PLACEHOLDER]]",
        "'/install'",
        "__complete__",
    ],
    "frontend/pointer/index.html": [
        "[[APP_DIR_PLACEHOLDER]]",
        "__complete__",
    ],
    "tools/build_modular_page.py": [
        "[[VERSION_PLACEHOLDER]]",
        "[[ELFLDR_FILENAME]]",
        "[[PAYLOAD_ELF_FILENAME]]",
        '"frontend", "autoloader", "style.css"',
        '"frontend", "autoloader", "app.js"',
    ],
    "include/installer_config.h": ["INSTALLER_APP_NAME", "INSTALLER_ICON0_PNG"],
    "include/wkali.h": ["WKAL_VERSION", "ROUTE_INSTALL"],
    # The auto-start Mora asked for lives in the staged module, not in our page.
    "third_party/ps5-webkit-remote-loader/src/site.js": ["run().catch("],
    # The payload delay hooks the queue's own fetch.
    "third_party/ps5-webkit-remote-loader/src/standalone.js": ["fetch(entry.url)"],
    # The build needs the Wobkot submodule staged.
    "third_party/ps5-webkit-remote-loader/vendor/wobkot/src/userland.js": [],
}


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def fail(problems):
    for problem in problems:
        print("FAIL: " + problem)
    print(f"{len(problems)} problem(s); the overlay needs a human merge.")
    return 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--upstream", required=True)
    parser.add_argument("--overlay", default="ps5/upstream-overlay")
    parser.add_argument("--stage", choices=["pre", "post"], required=True)
    args = parser.parse_args()

    manifest = json.load(open(os.path.join(args.overlay, "MANIFEST.json"), encoding="utf-8"))
    problems = []

    if args.stage == "pre":
        for relative, meta in sorted(manifest["files"].items()):
            if meta["origin"] != "patched":
                continue
            target = os.path.join(args.upstream, relative)
            if not os.path.isfile(target):
                problems.append(f"{relative}: gone from upstream (the overlay patches it)")
                continue
            if meta["base_sha256"] and sha256(target) != meta["base_sha256"]:
                problems.append(f"{relative}: changed upstream since {manifest['base_tag']}; merge the overlay by hand")
        for relative, needles in ANCHORS.items():
            target = os.path.join(args.upstream, relative)
            if not os.path.isfile(target):
                problems.append(f"{relative}: missing from the upstream tree")
                continue
            text = open(target, encoding="utf-8", errors="replace").read()
            for needle in needles:
                if needle not in text:
                    problems.append(f"{relative}: anchor not found: {needle!r}")
        if problems:
            return fail(problems)
        print(f"pre-flight ok: {len(manifest['files'])} overlay files, upstream still matches {manifest['base_tag']}")
        return 0

    for relative, meta in sorted(manifest["files"].items()):
        overlay_file = os.path.join(args.overlay, relative)
        target = os.path.join(args.upstream, relative)
        if not os.path.isfile(target):
            problems.append(f"{relative}: overlay file was not copied into the tree")
            continue
        if sha256(target) != meta["overlay_sha256"]:
            problems.append(f"{relative}: copied file differs from the overlay copy")
    if problems:
        return fail(problems)
    print(f"post-flight ok: all {len(manifest['files'])} overlay files applied byte for byte")
    return 0


if __name__ == "__main__":
    sys.exit(main())

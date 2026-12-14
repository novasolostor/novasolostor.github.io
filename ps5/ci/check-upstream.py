#!/usr/bin/env python3
"""Resolve the newest upstream release and decide whether ps5/app is behind.

Writes GitHub Actions outputs (tag, newer, version, prerelease, elf_url, host_url)
and prints a human summary. Pre-releases are skipped unless the current base is
itself a pre-release, so a maintainer never gets a surprise dev build.
"""
import argparse
import json
import os
import re
import sys
import urllib.request

REPO = "itsPLK/ps5-webkit-autoloader"


def api(path):
    req = urllib.request.Request(
        "https://api.github.com" + path,
        headers={"Accept": "application/vnd.github+json", "User-Agent": "solo-nova-upstream-watch"},
    )
    with urllib.request.urlopen(req, timeout=60) as response:
        return json.load(response)


def is_prerelease(tag):
    return bool(re.search(r"-(pre|dev|rc|beta|alpha)", tag, re.I))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-file", default="ps5/upstream-base.txt")
    parser.add_argument("--force-tag", default="")
    parser.add_argument("--outputs", default=os.environ.get("GITHUB_OUTPUT", ""))
    args = parser.parse_args()

    base = open(args.base_file).read().strip() if os.path.isfile(args.base_file) else ""
    releases = api(f"/repos/{REPO}/releases?per_page=100")

    allow_pre = is_prerelease(base)
    candidates = [r for r in releases if allow_pre or not r["prerelease"]]
    if not candidates:
        sys.exit("no usable upstream release found")

    if args.force_tag:
        chosen = next((r for r in releases if r["tag_name"] == args.force_tag), None)
        if chosen is None:
            sys.exit(f"requested tag {args.force_tag} is not a release")
    else:
        # The API returns newest first; keep that order rather than trusting dates.
        chosen = candidates[0]

    tag = chosen["tag_name"]
    assets = {a["name"]: a["browser_download_url"] for a in chosen["assets"]}
    elf = next((u for n, u in assets.items() if n.endswith(".elf")), "")
    host = next((u for n, u in assets.items() if n.endswith(".py")), "")

    newer = tag != base
    version = "1.0.0-solonova-" + tag.lstrip("v")
    outputs = {
        "tag": tag,
        "base": base,
        "newer": "true" if newer else "false",
        "prerelease": "true" if chosen["prerelease"] else "false",
        "version": version,
        "elf_url": elf,
        "host_url": host,
        "published_at": chosen.get("published_at", ""),
    }
    if args.outputs:
        with open(args.outputs, "a", encoding="utf-8") as handle:
            for key, value in outputs.items():
                handle.write(f"{key}={value}\n")

    print(f"upstream base: {base or '(none)'}")
    print(f"newest usable release: {tag} ({'pre-release' if chosen['prerelease'] else 'stable'}, {outputs['published_at']})")
    print(f"newer: {newer}")
    if newer:
        print(f"new version string: {version}")
        print(f"installer ELF asset: {elf or 'MISSING'}")
        if not elf:
            sys.exit("the chosen release has no installer .elf asset")
    return 0


if __name__ == "__main__":
    sys.exit(main())

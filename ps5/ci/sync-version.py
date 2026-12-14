#!/usr/bin/env python3
"""Point the PS5 section at a new upstream base.

Rewrites the version strings and the upstream tag in ps5/index.html,
ps5/README.md and ps5/NOTICE.md, and renames the PC host download to the new
version. Idempotent: running it twice changes nothing the second time.
"""
import argparse
import glob
import os
import re
import sys

# Stops at a ".py" or any non version character, so a file name is not eaten.
OLD_VERSION = re.compile(r"1\.0\.0-solonova-\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z]+)*")
OLD_TAG = re.compile(r"v\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z._-]+)?")
HOST_NAME = re.compile(r"solo-nova-webkit-autoloader-host_[0-9A-Za-z._-]+\.py")


def rewrite(path, replacements):
    if not os.path.isfile(path):
        return []
    text = open(path, encoding="utf-8").read()
    original = text
    for pattern, value in replacements:
        text = pattern.sub(value, text)
    if text != original:
        open(path, "w", encoding="utf-8").write(text)
        return [path]
    return []


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default="ps5")
    parser.add_argument("--version", required=True, help="full version, e.g. 1.0.0-solonova-0.9.1")
    parser.add_argument("--tag", required=True, help="upstream tag, e.g. v0.9.1")
    parser.add_argument("--commit", default="")
    parser.add_argument("--date", default="")
    args = parser.parse_args()

    root = args.root
    changed = []

    # Pages and docs: the fork version and the upstream tag.
    replacements = [
        # The download name first: it carries a version and an extension.
        (HOST_NAME, f"solo-nova-webkit-autoloader-host_{args.version}.py"),
        (OLD_VERSION, args.version),
        (re.compile(r"(?<![\w.-])" + re.escape("v0.9.0") + r"(?![\w.-])"), args.tag),
        # The bare base version (no leading v) appears in the NOTICE prose and in
        # the build_release.sh example.
        (re.compile(r"(?<!\d)" + re.escape("0.9.0") + r"(?!\d)"), args.tag.lstrip("v")),
    ]
    for name in ("index.html", "README.md", "NOTICE.md"):
        changed += rewrite(os.path.join(root, name), replacements)

    # The NOTICE names the exact upstream commit and date.
    notice = os.path.join(root, "NOTICE.md")
    if os.path.isfile(notice) and args.commit:
        text = open(notice, encoding="utf-8").read()
        stamp = args.commit[:7] + (", " + args.date if args.date else "")
        updated = re.sub(r"based on \*\*v[^*]+\*\* \(commit `[0-9a-f]+`(?:, [0-9-]+)?\)",
                         f"based on **{args.tag}** (commit `{stamp}`)", text)
        if updated != text:
            open(notice, "w", encoding="utf-8").write(updated)
            changed.append(notice)

    # Keep exactly one host download.
    downloads = sorted(glob.glob(os.path.join(root, "download", "solo-nova-webkit-autoloader-host_*.py")))
    keep = os.path.join(root, "download", f"solo-nova-webkit-autoloader-host_{args.version}.py")
    # Never remove the only host download: if the new one was not built in this
    # run (host build skipped or failed), the old one is still the live artifact.
    for path in (downloads if os.path.isfile(keep) else []):
        if os.path.abspath(path) != os.path.abspath(keep):
            os.remove(path)
            print(f"removed stale host download: {path}")

    print("version sync: " + args.version + " (" + args.tag + ")")
    for path in sorted(set(changed)):
        print("  updated " + path)
    if not changed:
        print("  nothing to change")
    return 0


if __name__ == "__main__":
    sys.exit(main())

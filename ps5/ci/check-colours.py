#!/usr/bin/env python3
"""Fail if the PS5 section uses a red or magenta colour value.

Reads every text file under the given paths, extracts hex / rgb() / rgba() /
hsl() / named colours and classifies by hue, so a brown or an amber is not
mistaken for a red. Exit code 1 lists the offenders.
"""
import argparse
import colorsys
import os
import re
import sys

HEX = re.compile(r"#([0-9a-fA-F]{3,8})\b")
FUNC = re.compile(r"\b(rgba?|hsla?)\s*\(([^)]*)\)", re.I)
# A named colour only counts in value position (after ':', '=' or a quote), so
# prose such as "never red" and this file's own word list are not flagged.
NAMED = re.compile(
    r"(?::|\bcolor\s*=|["'"'"'(])\s*(red|crimson|firebrick|darkred|maroon|tomato|orangered|deeppink|magenta|fuchsia|hotpink|pink|indianred|salmon|lightsalmon)\s*(?:[;"'"'"')},]|$)",
    re.I,
)
# Docs and tooling talk about colours; only scan code for named values.
NAMED_SUFFIXES = (".css", ".html", ".svg", ".js", ".json")
# Only files a browser renders carry colour. Docs and tooling are skipped: they
# talk about colours and would only produce false positives.
TEXT = (".html", ".css", ".js", ".json", ".svg")


def hex_to_rgb(value):
    if len(value) == 3:
        value = "".join(c * 2 for c in value)
    elif len(value) == 4:
        value = "".join(c * 2 for c in value[:3])
    elif len(value) == 8:
        value = value[:6]
    if len(value) != 6:
        return None
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def classify(r, g, b):
    hue, lightness, saturation = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
    hue *= 360.0
    if saturation < 0.25 or lightness < 0.10 or lightness > 0.95:
        return None
    if hue >= 300:
        return "magenta"
    if hue < 20:
        return "red"
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("paths", nargs="+")
    args = parser.parse_args()

    hits = []
    scanned = 0
    for root in args.paths:
        walk = [(os.path.dirname(root), [], [os.path.basename(root)])] if os.path.isfile(root) else os.walk(root)
        for dirpath, dirs, names in walk:
            for name in sorted(names):
                if not name.lower().endswith(TEXT):
                    continue
                path = os.path.join(dirpath, name)
                try:
                    text = open(path, encoding="utf-8", errors="replace").read()
                except OSError:
                    continue
                scanned += 1
                for match in HEX.finditer(text):
                    rgb = hex_to_rgb(match.group(1))
                    if rgb and classify(*rgb):
                        hits.append((path, text[:match.start()].count("\n") + 1, match.group(0), classify(*rgb)))
                for match in FUNC.finditer(text):
                    nums = re.findall(r"-?\d+\.?\d*", match.group(2))
                    if len(nums) >= 3:
                        r, g, b = (float(x) for x in nums[:3])
                        if 0 <= r <= 255 and classify(r, g, b):
                            hits.append((path, text[:match.start()].count("\n") + 1, match.group(0), classify(r, g, b)))
                if name.lower().endswith(NAMED_SUFFIXES):
                    for match in NAMED.finditer(text):
                        hits.append((path, text[:match.start()].count("\n") + 1, match.group(1), "named"))

    print(f"colour audit: {scanned} files scanned")
    if not hits:
        print("colour audit: zero red and zero magenta values")
        return 0
    for path, line, token, kind in hits:
        print(f"FAIL: {path}:{line}: {token} ({kind})")
    return 1


if __name__ == "__main__":
    sys.exit(main())

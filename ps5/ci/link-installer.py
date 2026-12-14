#!/usr/bin/env python3
"""Point the landing page at the built installer ELF.

Replaces the block between <!-- installer-elf-link:start --> and
<!-- installer-elf-link:end --> with a download button and the file's size, so
the page only offers the ELF once it actually exists in ps5/download/.
"""
import argparse
import os
import re
import sys

START = "<!-- installer-elf-link:start -->"
END = "<!-- installer-elf-link:end -->"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default="ps5")
    parser.add_argument("--file", required=True, help="file name inside ps5/download")
    args = parser.parse_args()

    path = os.path.join(args.root, "index.html")
    target = os.path.join(args.root, "download", args.file)
    if not os.path.isfile(target):
        sys.exit(f"installer not found: {target}")
    size = os.path.getsize(target)
    size_text = f"{size / (1024 * 1024):.1f} MB" if size > 1024 * 1024 else f"{size} bytes"

    block = f"""{START}
    <p><a class="btn btn-alt" href="download/{args.file}" download style="width:auto;padding:0 22px">Download Installer (.elf, {size_text})</a></p>
    <p class="meta">This is our own build: the homescreen app is named <b>Solo &amp; Nova WebKit</b>, carries our icon and caches our page. Send it with elfldr or Payload Manager on a jailbroken console, or use the PC installer above on a console that is not jailbroken yet. Built from upstream's own SDK recipe; see <code>ps5/NOTICE.md</code>.</p>
    {END}"""

    html = open(path, encoding="utf-8").read()
    if START not in html or END not in html:
        sys.exit("installer-elf-link markers missing from ps5/index.html")
    html = re.sub(re.escape(START) + r".*?" + re.escape(END), block, html, flags=re.S)
    open(path, "w", encoding="utf-8").write(html)
    print(f"landing page now links download/{args.file} ({size_text})")
    return 0


if __name__ == "__main__":
    sys.exit(main())

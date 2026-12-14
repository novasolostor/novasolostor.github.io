#!/usr/bin/env python3
"""Write integrity.json (path, size, sha256) for a staged autoloader page."""
import argparse
import hashlib
import json
import os
import sys


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--generated", default="")
    args = parser.parse_args()

    files = {}
    for dirpath, dirs, names in os.walk(args.dir):
        dirs.sort()
        for name in sorted(names):
            if name == "integrity.json":
                continue
            path = os.path.join(dirpath, name)
            relative = os.path.relpath(path, args.dir).replace(os.sep, "/")
            digest = hashlib.sha256()
            with open(path, "rb") as handle:
                for chunk in iter(lambda: handle.read(1 << 20), b""):
                    digest.update(chunk)
            files[relative] = {"size": os.path.getsize(path), "sha256": digest.hexdigest()}

    payload = {"version": args.version, "generated": args.generated, "files": files}
    with open(os.path.join(args.dir, "integrity.json"), "w", encoding="utf-8") as handle:
        json.dump(payload, handle, indent=1, sort_keys=True)
        handle.write("\n")
    print(f"integrity.json: {len(files)} files, version {args.version}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

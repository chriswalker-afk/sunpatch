"""PR18 screenshot checklist.

Compares this shard's captures with docs/qa/captures.txt and writes
artifacts/scene/CHECKLIST.md: every capture, grouped by family, with an empty
review column for the acceptance session. Missing expected captures fail.
New captures not yet in the manifest are listed (and must be added to it).
Usage: SCENE_VIEWPORT=844x390 python3 -I scripts/capture_checklist.py
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
size = os.environ["SCENE_VIEWPORT"]
folder = ROOT / "artifacts" / "scene"


def manifest():
    section, expected = None, set()
    for line in (ROOT / "docs" / "qa" / "captures.txt").read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("["):
            section = line[1:-1]
            continue
        if section in ("all", size):
            expected.add(line)
    return expected


def actual():
    names = {}
    for f in sorted(folder.glob("*.png")):
        stem = f.stem
        if stem == size:
            key = "default"
        elif stem.startswith(size + "-"):
            key = stem[len(size) + 1:]
        else:
            key = "@" + stem
        names[key] = f.name
    return names


def family(name):
    n = name.lstrip("@")
    for prefix in ("polish-audit", "polish", "rewards", "storefront", "campaign", "generated", "economy", "inventory",
                   "community", "coach", "advanced", "successive", "training", "customer", "paid"):
        if n.startswith(prefix):
            return prefix
    return "scene"


def main():
    expected, found = manifest(), actual()
    missing = sorted(expected - set(found))
    new = sorted(set(found) - expected)
    groups = {}
    for key, file in found.items():
        groups.setdefault(family(key), []).append(file)
    lines = [f"# Screenshot review checklist — {size}", "",
             f"{len(found)} captures ({len(expected)} expected, {len(missing)} missing, {len(new)} new). "
             "Mark each row PASS or record the finding; view original PNGs, crop to full resolution where text is under 16px.", ""]
    for name in sorted(groups):
        lines += [f"## {name} ({len(groups[name])})", "", "| Capture | Result | Finding |", "|---|---|---|"]
        lines += [f"| {f} |  |  |" for f in sorted(groups[name])]
        lines.append("")
    (folder / "CHECKLIST.md").write_text("\n".join(lines))
    print(f"CAPTURE_CHECKLIST {size}: {len(found)} captures, {len(missing)} missing, {len(new)} not in manifest", flush=True)
    for m in missing:
        print("QA_MISSING_CAPTURE", size, m, flush=True)
    for n in new:
        print("QA_NEW_CAPTURE", size, n, flush=True)
    return 1 if missing or new else 0


if __name__ == "__main__":
    sys.exit(main())

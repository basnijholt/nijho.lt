#!/usr/bin/env python3
"""Follow every Python file of the MindRoom backend through git and write `../files.js` for the animation.

Usage: `./trace_files.py PATH_TO_MINDROOM_CLONE`. Reads the main branch, `src/mindroom` only, by day in Pacific time.
A rename counts as the same file when git finds at least 50% of its content back.
"""

import json
import subprocess
import sys
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

START, END = date(2026, 2, 2), date(2026, 12, 29)
ROOT = "src/mindroom/"
OUT = Path(__file__).resolve().parent.parent / "files.js"


def git(*args: str) -> str:
    command = ["git", "-C", sys.argv[1], *args]
    return subprocess.run(command, check=True, capture_output=True, text=True).stdout


def folder(path: str) -> str:
    return path.removeprefix(ROOT).split("/")[0] if path.count("/") > ROOT.count("/") else ""


def is_source(path: str) -> bool:
    return path.startswith(ROOT) and path.endswith(".py")


live: dict[str, dict] = {}
files: list[dict] = []
day = 0
options = ["--reverse", "--first-parent", "-m", "-M50%", "-l0", "--name-status", "--format=@%cI"]
for line in git("log", *options, "origin/main", "--", ROOT).splitlines():
    if line.startswith("@"):
        merged = datetime.fromisoformat(line[1:]).astimezone(ZoneInfo("America/Los_Angeles")).date()
        if merged > END:
            break
        day = max(0, (merged - START).days)  # everything before the start is there on day 0
        continue
    if not line:
        continue
    status, *paths = line.split("\t")
    old, new = paths[0], paths[-1]
    if status[0] == "R" and is_source(new) and old in live:
        live[new] = live.pop(old)
        if folder(old) != folder(new):
            live[new]["homes"].append((day, folder(new)))
    elif status[0] == "D":
        if old in live:
            live.pop(old)["gone"] = day
        continue
    elif is_source(new) and new not in live:
        live[new] = {"homes": [(day, folder(new))], "gone": None, "weeks": 0}
        files.append(live[new])
    if new in live and day:
        live[new]["weeks"] |= 1 << (day // 7)

files = [f for f in files if f["gone"] != 0]
for f in files:  # only the last home before the start matters
    f["homes"] = [h for h in f["homes"] if h[0] == 0][-1:] + [h for h in f["homes"] if h[0] > 0]
folders = [name for name, _ in Counter(name for f in files for _, name in f["homes"]).most_common()]
rows = [
    [f["gone"] or 0, format(f["weeks"], "x"), *(x for when, name in f["homes"] for x in (when, folders.index(name)))]
    for f in files
]
OUT.write_text(
    "// Written by reproduce/trace_files.py. Each file: day it was deleted (0: still there), a hex mask of the weeks it\n"
    "// was changed in, then pairs of day and folder: where it started and where it moved.\n"
    f'export const START = "{START}", DAYS = {(END - START).days};\n'
    f"export const FOLDERS = {json.dumps(folders)};\n"
    f"export const FILES = {json.dumps(rows, separators=(',', ':'))};\n"
)
print(
    f"{sum(f['homes'][0][0] == 0 for f in files)} files on {START}, {len(live)} on {END},",
    f"{sum(f['gone'] is not None for f in files)} deleted, {sum(len(f['homes']) > 1 for f in files)} moved to another folder,",
    f"{sum(f['homes'][0][0] == 0 and f['gone'] is None for f in files)} of the first files still there",
)

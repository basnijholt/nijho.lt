#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["networkx"]
# ///
"""Follow every Python file of the MindRoom backend through git and write `../files.js` for the animation.

Usage: `./trace_files.py PATH_TO_MINDROOM_CLONE`. Reads the main branch, `src/mindroom` only, by day in Pacific time.
A rename counts as the same file when git finds at least 50% of its content back.

Imports are the ones that Tach checks in MindRoom: also those inside functions, but not those only for type checking.
A file is in a loop if it imports itself through other files. Like Tach, this skips `tools/__init__.py`, which only
lists all the tools. Otherwise it would connect nearly everything.
"""

import ast
import json
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import networkx as nx

START, END = date(2026, 2, 2), date(2026, 12, 30)
ROOT = "src/mindroom/"
LIST_OF_TOOLS = ROOT + "tools/__init__.py"
OUT = Path(__file__).resolve().parent.parent / "files.js"
BASE = 90  # numbers are written as characters, see `encode`


def git(*args: str) -> str:
    command = ["git", "-C", sys.argv[1], *args]
    return subprocess.run(command, check=True, capture_output=True, text=True).stdout


def folder(path: str) -> str:
    return path.removeprefix(ROOT).split("/")[0] if path.count("/") > ROOT.count("/") else ""


def is_source(path: str) -> bool:
    return path.startswith(ROOT) and path.endswith(".py")


def encode(*numbers: int) -> str:
    """One character per number, without the backslash, which would need escaping."""
    assert all(0 <= n < BASE for n in numbers), numbers
    return "".join(chr(35 + n + (n >= 57)) for n in numbers)


def imported_names(code: str, package: list[str]) -> set[str]:
    """Everything that the code imports from MindRoom, as `mindroom.module.name`."""
    names, todo = set(), [ast.parse(code)]
    while todo:
        node = todo.pop()
        if isinstance(node, ast.If) and "TYPE_CHECKING" in ast.unparse(node.test):
            todo += node.orelse
            continue
        if isinstance(node, ast.Import):
            names |= {alias.name for alias in node.names}
        elif isinstance(node, ast.ImportFrom):
            parents = package[: len(package) - node.level + 1] if node.level else []
            module = ".".join([*parents, *([node.module] if node.module else [])])
            names |= {f"{module}.{alias.name}" for alias in node.names}
        todo += ast.iter_child_nodes(node)
    return {name for name in names if name.startswith("mindroom")}


live: dict[str, dict] = {}
files: list[dict] = []
parsed: dict[tuple[str, str], tuple[int, set[str]]] = {}
imports: dict[tuple[int, int], list[list[int]]] = defaultdict(list)  # (from, to): [[first day, last day], ...]


def look_inside(commit: str, day: int) -> None:
    """Read how long all files are and what they import at the end of a day."""
    modules, sizes = {}, []
    for line in git("ls-tree", "-r", commit, ROOT).splitlines():
        meta, path = line.split("\t")
        if not is_source(path):
            continue
        parts = path.removeprefix("src/").removesuffix(".py").split("/")
        key = (path, meta.split()[2])
        if key not in parsed:
            code = git("cat-file", "blob", key[1])
            parsed[key] = (code.count("\n"), imported_names(code, parts[:-1]))
        modules[".".join(parts).removesuffix(".__init__")] = path
        sizes.append((path, *parsed[key]))
    graph = nx.DiGraph()
    for path, size, names in sizes:
        file = live[path]
        if file["sizes"].get(day // 7) != size and (day // 7 in file["sizes"] or not file["sizes"]):
            file["sizes"][day // 7] = size
        for name in names:
            other = modules.get(name) or modules.get(name.rpartition(".")[0])
            if other is None or other == path:
                continue
            spans = imports[file["id"], live[other]["id"]]
            if spans and spans[-1][1] == previous_day:
                spans[-1][1] = day
            elif not spans or spans[-1][1] != day:
                spans.append([day, day])
            if LIST_OF_TOOLS not in (path, other):
                graph.add_edge(file["id"], live[other]["id"])
    looped = {i for group in nx.strongly_connected_components(graph) if len(group) > 1 for i in group}
    for file in live.values():
        if (file["id"] in looped) != bool(len(file["loops"]) % 2):
            file["loops"].append(day)


day, previous_day, commit = 0, -1, ""
options = ["--reverse", "--first-parent", "-m", "-M50%", "-l0", "--name-status", "--format=@%H %cI"]
for line in [*git("log", *options, "origin/main", "--", ROOT).splitlines(), "@end"]:
    if line.startswith("@"):
        sha, _, when = line[1:].partition(" ")
        merged = datetime.fromisoformat(when).astimezone(ZoneInfo("America/Los_Angeles")).date() if when else None
        new_day = max(0, (merged - START).days) if merged else None  # everything before the start is there on day 0
        if new_day != day:
            look_inside(commit, day)
            previous_day = day
        if merged is None or merged > END:
            break
        day, commit = new_day, sha
        continue
    if not line:
        continue
    status, *paths = line.split("\t")
    old, new = paths[0], paths[-1]
    if status[0] == "R" and is_source(new) and old in live:
        file = live[new] = live.pop(old)
        file["name"] = new
        if day:  # only the last name before the start matters
            file.setdefault("renames", []).append((day, old.removeprefix(ROOT)))
        if folder(old) != folder(new):
            file["homes"].append((day, folder(new)))
    elif status[0] == "D":
        if old in live:
            live.pop(old)["gone"] = day
        continue
    elif is_source(new) and new not in live:
        live[new] = {
            "id": len(files),
            "name": new,
            "homes": [(day, folder(new))],
            "gone": None,
            "sizes": {},
            "loops": [],
        }
        files.append(live[new])
    if new in live:
        live[new]["sizes"].setdefault(day // 7, 0)  # changed this week, `look_inside` fills in the size

last_day = previous_day
files = [f for f in files if f["gone"] != 0 and f["sizes"]]
number = {f["id"]: i for i, f in enumerate(files)}
for f in files:  # only the last home before the start matters
    f["homes"] = [h for h in f["homes"] if h[0] == 0][-1:] + [h for h in f["homes"] if h[0] > 0]
folders = [name for name, _ in Counter(name for f in files for _, name in f["homes"]).most_common()]
targets = defaultdict(str)
kept = 0
for (a, b), spans in sorted(imports.items()):
    weeks = []
    for first, last in spans:
        end = BASE - 1 if last == last_day else last // 7 + 1
        if weeks and weeks[-1][1] >= first // 7:
            weeks[-1][1] = end
        else:
            weeks.append([first // 7, end])
    if a in number and b in number:
        for first, end in weeks:
            targets[a] += encode(*divmod(number[b], BASE), first, end)
            kept += 1
rows = [
    [
        f["name"].removeprefix(ROOT),
        f["gone"] or 0,
        [x for when, name in f["homes"] for x in (when, folders.index(name))],
        "".join(encode(week, *divmod(size, BASE)) for week, size in f["sizes"].items()),
        f["loops"],
        targets[f["id"]],
        *([f["renames"]] if "renames" in f else []),
    ]
    for f in files
]
OUT.write_text(
    "// Written by reproduce/trace_files.py. Each file: its last name, the day it was deleted (0: still there), days and\n"
    "// folders where it was, weeks it changed and its lines, days it got in and out of an import loop, and its imports\n"
    "// with the first and last week, plus optional [day, old path] pairs for renames in chronological order.\n"
    "// Paths are relative to src/mindroom/. Strings hold one number per character.\n"
    f'export const START = "{START}", DAYS = {(END - START).days};\n'
    f"export const FOLDERS = {json.dumps(folders)};\n"
    f"export const FILES = {json.dumps(rows, separators=(',', ':'))};\n"
)
print(
    f"{sum(f['homes'][0][0] == 0 for f in files)} files on {START}, {len(live)} on {END},",
    f"{sum(f['gone'] is not None for f in files)} deleted, {sum(len(f['homes']) > 1 for f in files)} moved to another folder,",
    f"{sum(f['homes'][0][0] == 0 and f['gone'] is None for f in files)} of the first files still there,",
    f"{kept} imports over time",
)

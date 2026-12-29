#!/usr/bin/env python3
"""Fetch my merged MindRoom pull requests and write the data for the `steps` chart.

Needs an authenticated `gh`. Writes `../steps.js`: one row per day with merges, in Pacific time,
holding the date, the number of merges, and the title of the first pull request merged that day.
"""

import json
import subprocess
import time
from datetime import datetime
from itertools import groupby
from pathlib import Path
from zoneinfo import ZoneInfo

OUT = Path(__file__).resolve().parent.parent / "steps.js"
QUERY = """query($name: String!, $after: String) { repository(owner: "mindroom-ai", name: $name) {
  pullRequests(states: MERGED, first: 100, after: $after, orderBy: {field: CREATED_AT, direction: ASC}) {
    totalCount pageInfo { hasNextPage endCursor } nodes { title mergedAt author { login } } } } }"""


def page(name: str, after: str | None) -> dict:
    command = ["gh", "api", "graphql", "-f", f"query={QUERY}", "-f", f"name={name}"]
    if after:
        command += ["-f", f"after={after}"]
    for attempt in range(8):  # GitHub sometimes answers a long run of pages with an HTML error
        result = subprocess.run(command, check=False, capture_output=True, text=True)
        try:
            return json.loads(result.stdout)["data"]["repository"]["pullRequests"]
        except (ValueError, KeyError, TypeError):
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(result.stderr)


def merged(name: str) -> list[dict]:
    nodes, after = [], None
    while True:
        data = page(name, after)
        nodes += data["nodes"]
        if not data["pageInfo"]["hasNextPage"]:
            assert len(nodes) == data["totalCount"], (name, len(nodes), data["totalCount"])
            return [n for n in nodes if (n["author"] or {}).get("login") == "basnijholt"]
        after = data["pageInfo"]["endCursor"]


def day(pr: dict) -> str:
    return datetime.fromisoformat(pr["mergedAt"]).astimezone(ZoneInfo("America/Los_Angeles")).date().isoformat()


REPOS = "mindroom", "mindroom-chat-legacy", "mindroom-chat"  # the legacy one is the chat app before its rewrite
prs = sorted((pr for name in REPOS for pr in merged(name)), key=lambda pr: pr["mergedAt"])
rows = [[date, len(group), group[0]["title"]] for date, items in groupby(prs, key=day) for group in [list(items)]]
OUT.write_text(
    "// Written by reproduce/fetch_steps.py: date, pull requests merged that day, title of the first one.\nexport default [\n"
    + "".join(f"  {json.dumps(row, ensure_ascii=False)},\n" for row in rows)
    + "];\n"
)
print(f"{len(prs)} pull requests on {len(rows)} days, {rows[0][0]} to {rows[-1][0]}")

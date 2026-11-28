#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["tiktoken"]
# ///
"""Reproduce the post's MindRoom catalog, toolkit, and agent-fixture measurements.

Reads directly from a local git checkout of mindroom-ai/mindroom via `git show <rev>:<path>`
without modifying the working tree. Tokenizes compact JSON with tiktoken `o200k_base`.

Usage:
    ./measure_catalog.py --repo /path/to/mindroom
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
from collections import Counter
from collections.abc import Iterable
from pathlib import Path
from typing import Any

import tiktoken

ENC = tiktoken.get_encoding("o200k_base")

REV_BEFORE = "df7f97a04"
REV_AFTER = "295a31a16"
REV_ANYOF = "154614019"
REV_MEGA_SPLIT = "1943198dd"
REV_PREFIX = "0dbaeb16e"
SCHEMAS_PATH = "tests/fixtures/agno_parity/tools/schemas.json"

GITHUB_STEPS = (REV_BEFORE, "33d8053ea", "c4ea7f762", REV_ANYOF)
MEGA_TOOLKITS = ("triggers", "desktop", "browser", "matrix_api", "workflow")
MEGA_REVISIONS = (REV_BEFORE, f"{REV_MEGA_SPLIT}~1", REV_MEGA_SPLIT, REV_AFTER)
PREFIX_REVISIONS = (f"{REV_PREFIX}~1", REV_PREFIX)

MICROSOFT_365_TOOLKITS = (
    "outlook_mail",
    "outlook_calendar",
    "microsoft_files",
    "microsoft_teams",
    "microsoft_sharepoint",
    "microsoft_todo",
    "microsoft_onenote",
    "microsoft_meetings",
    "microsoft_people",
)

PLOT_TOOLKITS = (
    "github",
    "gmail",
    "workflow",
    "outlook_mail",
    "outlook_calendar",
    "docker",
    "spotify",
    "microsoft_teams",
    "google_calendar",
    "e2b",
    "atlassian",
    "slack",
    "homeassistant",
)


def git_json(repo: str, rev: str, path: str) -> Any:
    raw = subprocess.check_output(["git", "-C", repo, "show", f"{rev}:{path}"], text=True)
    return json.loads(raw)


def tok_len(obj: Any) -> int:
    return len(ENC.encode(json.dumps(obj, separators=(",", ":"))))


def count_anyof(obj: Any) -> int:
    if isinstance(obj, dict):
        return (1 if "anyOf" in obj else 0) + sum(count_anyof(v) for v in obj.values())
    if isinstance(obj, list):
        return sum(count_anyof(v) for v in obj)
    return 0


def count_duplicate_names(fns: Iterable[dict[str, Any]]) -> int:
    name_counts = Counter(fn["name"] for fn in fns)
    return sum(c > 1 for c in name_counts.values())


def summarize_catalog(schemas: dict[str, Any]) -> dict[str, Any]:
    fns = [fn for entry in schemas.values() for fn in entry["functions"]]
    return {
        "toolkits": len(schemas),
        "functions": len(fns),
        "duplicate_function_names": count_duplicate_names(fns),
        "anyof_blocks": count_anyof(fns),
        "tokens_o200k_base": tok_len(schemas),
    }


def summarize_agent_fixture(fixture: dict[str, Any]) -> dict[str, Any]:
    req0 = fixture["requests"][0]
    sys_msgs = [m for m in req0.get("messages", []) if m.get("role") == "system"]
    sys_tok = sum(tok_len(m) for m in sys_msgs)
    tools = req0.get("tools", [])
    tools_tok = tok_len(tools)
    return {
        "system_tokens": sys_tok,
        "tool_functions": len(tools),
        "tool_schema_tokens": tools_tok,
        "fixed_prefix_tokens": sys_tok + tools_tok,
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Measure MindRoom tool schema and agent fixture token counts.")
    ap.add_argument(
        "--repo",
        default=os.environ.get("MINDROOM_REPO", "./mindroom"),
        help="Path to a local mindroom-ai/mindroom git checkout (or $MINDROOM_REPO)",
    )
    ap.add_argument(
        "--out",
        default="results/catalog_metrics.json",
        help="Path to write JSON metrics summary",
    )
    args = ap.parse_args()
    repo = str(Path(args.repo).expanduser())

    revisions = dict.fromkeys((*GITHUB_STEPS, *MEGA_REVISIONS, *PREFIX_REVISIONS, f"{REV_ANYOF}~1"))
    schemas = {rev: git_json(repo, rev, SCHEMAS_PATH) for rev in revisions}
    s_before, s_after = schemas[REV_BEFORE], schemas[REV_AFTER]
    # The optional fixture contains replacements only for toolkits with default-off functions.
    optional = git_json(repo, REV_AFTER, "tests/fixtures/agno_parity/tools/schemas_all_enabled.json")
    s_all_after = s_after | optional

    agent_before = summarize_agent_fixture(
        git_json(repo, REV_BEFORE, "tests/fixtures/agno_parity/prompts/agent_anthropic.json")
    )
    agent_after = summarize_agent_fixture(
        git_json(repo, REV_AFTER, "tests/fixtures/agno_parity/prompts/agent_anthropic.json")
    )

    per_toolkit: dict[str, Any] = {}
    for tk in PLOT_TOOLKITS:
        b_fns = s_before[tk]["functions"]
        a_fns = s_after[tk]["functions"]
        b_tok = tok_len(b_fns)
        a_tok = tok_len(a_fns)
        per_toolkit[tk] = {
            "before_fns": len(b_fns),
            "after_fns": len(a_fns),
            "before_tok": b_tok,
            "after_tok": a_tok,
            "delta_pct": round((a_tok - b_tok) / b_tok * 100, 1),
        }

    m365_b_tok = sum(tok_len(s_before[tk]["functions"]) for tk in MICROSOFT_365_TOOLKITS)
    m365_a_tok = sum(tok_len(s_after[tk]["functions"]) for tk in MICROSOFT_365_TOOLKITS)
    m365_b = [fn for tk in MICROSOFT_365_TOOLKITS for fn in s_before[tk]["functions"]]
    m365_a = [fn for tk in MICROSOFT_365_TOOLKITS for fn in s_after[tk]["functions"]]
    per_toolkit["microsoft_365_9_toolkits"] = {
        "before_fns": len(m365_b),
        "after_fns": len(m365_a),
        "before_tok": m365_b_tok,
        "after_tok": m365_a_tok,
        "delta_pct": round((m365_a_tok - m365_b_tok) / m365_b_tok * 100, 1),
    }

    github_animation_steps = {}
    for rev in GITHUB_STEPS:
        fns = schemas[rev]["github"]["functions"]
        github_animation_steps[rev] = {
            "functions": len(fns),
            "functions_tokens_o200k_base": tok_len(fns),
            "per_function_tokens_o200k_base": {fn["name"]: tok_len(fn) for fn in fns},
        }

    mega_tool_splits = {}
    for tk in MEGA_TOOLKITS:
        mega_tool_splits[tk] = {}
        for rev in MEGA_REVISIONS:
            toolkit = schemas[rev][tk]
            mega_tool_splits[tk][rev] = {
                "functions": len(toolkit["functions"]),
                "functions_tokens_o200k_base": tok_len(toolkit["functions"]),
                "toolkit_tokens_o200k_base": tok_len(toolkit),
            }

    payload = {
        "commits": {
            "before": REV_BEFORE,
            "after": REV_AFTER,
            "anyof_pr_4432": REV_ANYOF,
        },
        "catalog_default": {
            "before": summarize_catalog(s_before),
            "after": summarize_catalog(s_after),
        },
        "catalog_all_enabled_after": summarize_catalog(s_all_after),
        "anyof_isolated_pr_4432": {
            "before": summarize_catalog(schemas[f"{REV_ANYOF}~1"]),
            "after": summarize_catalog(schemas[REV_ANYOF]),
        },
        "agent_anthropic_fixture": {
            "before": agent_before,
            "after": agent_after,
        },
        "per_toolkit": per_toolkit,
        "github_animation_steps": github_animation_steps,
        "mega_tool_splits": mega_tool_splits,
        "prefix_pr_4464": {
            rev: {
                "duplicate_function_names": count_duplicate_names(
                    fn for entry in schemas[rev].values() for fn in entry["functions"]
                ),
            }
            for rev in PREFIX_REVISIONS
        },
    }

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2) + "\n")
    print(f"Wrote {out_path}")
    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()

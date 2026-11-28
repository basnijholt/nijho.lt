#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Verify every summary number in the post and charts from the saved CSV/JSON results.

Runs anywhere using only the Python standard library (no git checkout or API keys needed).
"""

from __future__ import annotations

import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

RESULTS = Path(__file__).resolve().parent / "results"


def main() -> None:
    cat = json.loads((RESULTS / "catalog_metrics.json").read_text())
    b, a = cat["catalog_default"]["before"], cat["catalog_default"]["after"]
    print("=== MindRoom Catalog (default schemas.json) ===")
    print(f"Toolkits:   {b['toolkits']} -> {a['toolkits']}")
    print(f"Functions:  {b['functions']} -> {a['functions']} ({(a['functions']-b['functions'])/b['functions']*100:.1f}%)")
    print(f"Duplicates: {b['duplicate_function_names']} -> {a['duplicate_function_names']}")
    print(f"anyOf:      {b['anyof_blocks']} -> {a['anyof_blocks']} ({(a['anyof_blocks']-b['anyof_blocks'])/b['anyof_blocks']*100:.1f}%)")
    print(f"Tokens:     {b['tokens_o200k_base']:,} -> {a['tokens_o200k_base']:,} ({(a['tokens_o200k_base']-b['tokens_o200k_base'])/b['tokens_o200k_base']*100:.1f}%)")

    ab, aa = cat["anyof_isolated_pr_4432"]["before"], cat["anyof_isolated_pr_4432"]["after"]
    print("\n=== Isolated PR #4432 anyOf Unwrapping (fixed function count) ===")
    print(f"Functions:  {ab['functions']} -> {aa['functions']}")
    print(f"anyOf:      {ab['anyof_blocks']} -> {aa['anyof_blocks']} ({(aa['anyof_blocks']-ab['anyof_blocks'])/ab['anyof_blocks']*100:.1f}%)")
    print(f"Tokens:     {ab['tokens_o200k_base']:,} -> {aa['tokens_o200k_base']:,} ({(aa['tokens_o200k_base']-ab['tokens_o200k_base'])/ab['tokens_o200k_base']*100:.1f}%)")

    fb, fa = cat["agent_anthropic_fixture"]["before"], cat["agent_anthropic_fixture"]["after"]
    print("\n=== Representative Claude Agent Fixture (agent_anthropic.json) ===")
    print(f"System:     {fb['system_tokens']:,} -> {fa['system_tokens']:,} ({(fa['system_tokens']-fb['system_tokens'])/fb['system_tokens']*100:.1f}%)")
    print(f"Tools:      {fb['tool_functions']} fns ({fb['tool_schema_tokens']:,} tok) -> {fa['tool_functions']} fns ({fa['tool_schema_tokens']:,} tok) ({(fa['tool_schema_tokens']-fb['tool_schema_tokens'])/fb['tool_schema_tokens']*100:.1f}%)")
    print(f"Prefix:     {fb['fixed_prefix_tokens']:,} -> {fa['fixed_prefix_tokens']:,} ({(fa['fixed_prefix_tokens']-fb['fixed_prefix_tokens'])/fb['fixed_prefix_tokens']*100:.1f}%)")

    print("\n=== Controlled 400-Trial GitHub Schema-Shape Benchmark ===")
    with (RESULTS / "github_shapes_trials.csv").open() as f:
        rows = list(csv.DictReader(f))
    by_arm: dict[str, list[dict[str, str]]] = defaultdict(list)
    by_model_arm: dict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
    for r in rows:
        by_arm[r["arm"]].append(r)
        by_model_arm[(r["model"], r["arm"])].append(r)

    arms = ["39_fns", "5_fns", "2_fns", "1_fn"]
    for arm in arms:
        arows = by_arm[arm]
        passed = sum(r["pass"] == "True" for r in arows)
        reasons = Counter(r["reason"] for r in arows if r["pass"] != "True")
        ptoks = [int(r["prompt_tokens"]) for r in arows if r["prompt_tokens"]]
        avg_tok = round(sum(ptoks) / len(ptoks)) if ptoks else 0
        print(f"  {arm:8s}: {passed:3d}/{len(arows)} ({passed/len(arows)*100:.0f}%)  avg_prompt_tok={avg_tok:,}  fails={dict(reasons)}")

    models = sorted({r["model"] for r in rows})
    print("\n  Per-model pass counts (out of 20) for 39 / 5 / 2 / 1:")
    for m in models:
        counts = [sum(r["pass"] == "True" for r in by_model_arm[(m, arm)]) for arm in arms]
        print(f"    {m:28s}: {' / '.join(str(c) for c in counts)}")

    spend = json.loads((RESULTS / "spend_breakdown_shares.json").read_text())
    print("\n=== 7-Day MindRoom OpenRouter-Priced Spend Shares ===")
    print(f"Window: {spend['window']} | Priced requests: {spend['priced_requests']:,} (of {spend['total_requests']:,} total)")
    print(f"Median input tokens: {spend['median_input_tokens']:,} (p90: {spend['p90_input_tokens']:,})")
    for row in spend["groups"]:
        print(
            f"  {row['model']:16s}: reqs={row['requests']:>7,}  "
            f"cache_read={row['cache_read_pct']:4.1f}%  cache_write={row['cache_write_pct']:4.1f}%  "
            f"uncached={row['uncached_input_pct']:4.1f}%  output={row['output_pct']:4.1f}%"
        )


if __name__ == "__main__":
    main()

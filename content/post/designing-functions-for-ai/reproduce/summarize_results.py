#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""Check the post and chart figures backed by the saved CSV/JSON results.

Uses only the standard library. Does not rerun the live evaluations or reprice requests.
"""

from __future__ import annotations

import csv
import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

RESULTS = Path(__file__).resolve().parent / "results"


def pct_change(before: int, after: int) -> float:
    return (after - before) / before * 100


def check_toolkits(cat: dict[str, Any]) -> None:
    # ../plots.js TOOLKIT_ROWS, followed by the nine-toolkit aggregate cited in the post.
    expected_rows = {
        "github": (39, 5, 6670, 1658),
        "gmail": (26, 5, 4180, 1266),
        "workflow": (6, 2, 3454, 2033),
        "outlook_mail": (10, 4, 3243, 1540),
        "outlook_calendar": (8, 2, 3203, 1183),
        "docker": (24, 3, 3129, 819),
        "spotify": (18, 4, 3123, 820),
        "microsoft_teams": (11, 2, 2808, 923),
        "google_calendar": (14, 2, 2564, 788),
        "e2b": (19, 4, 2397, 726),
        "atlassian": (13, 4, 2384, 1490),
        "slack": (9, 3, 2224, 1163),
        "homeassistant": (11, 2, 1449, 488),
        "microsoft_365_9_toolkits": (64, 18, 17408, 7168),
    }
    assert list(cat["per_toolkit"]) == list(expected_rows), "Per-toolkit chart rows or order differ"
    for toolkit, expected in expected_rows.items():
        row = cat["per_toolkit"][toolkit]
        actual = (row["before_fns"], row["after_fns"], row["before_tok"], row["after_tok"])
        assert actual == expected, f"{toolkit}: expected {expected}, got {actual}"
        assert row["delta_pct"] == round(pct_change(*expected[2:]), 1), toolkit

    steps = cat["github_animation_steps"]
    expected_steps = {
        "df7f97a04": (39, 6670),
        "33d8053ea": (5, 2431),
        "c4ea7f762": (5, 2049),
        "154614019": (5, 1658),
    }
    assert list(steps) == list(expected_steps), "GitHub animation revisions or order differ"
    for rev, expected in expected_steps.items():
        step = steps[rev]
        assert (step["functions"], step["functions_tokens_o200k_base"]) == expected, rev
    # Individual function-object token counts, not shares of the functions-array total.
    assert steps["df7f97a04"]["per_function_tokens_o200k_base"] == {
        "list_issues": 204, "get_issue": 129, "list_issue_comments": 129,
        "get_pull_requests": 254, "get_pull_request": 141, "get_pull_request_changes": 146,
        "get_pull_request_comments": 167, "get_pull_request_with_details": 150,
        "get_pull_request_count": 219, "search_issues_and_prs": 332,
        "list_repositories": 87, "search_repositories": 251, "get_repository": 116,
        "get_repository_with_stats": 118, "get_repository_languages": 118, "get_repository_stars": 120,
        "list_branches": 114, "get_file_content": 172, "get_directory_content": 177,
        "get_branch_content": 142, "search_code": 214,
        "create_repository": 200, "delete_repository": 124, "create_branch": 167, "set_default_branch": 144,
        "create_file": 203, "update_file": 227, "delete_file": 205,
        "create_issue": 155, "edit_issue": 170, "comment_on_issue": 152, "close_issue": 126,
        "reopen_issue": 129, "assign_issue": 161, "label_issue": 158,
        "create_pull_request": 264, "create_pull_request_comment": 243,
        "edit_pull_request_comment": 163, "create_review_request": 216,
    }, "Baseline GitHub function widths differ"
    names = ("github_read_repo", "github_read_issues_prs", "github_write_issues", "github_write_pr", "github_write_repo")
    for rev, widths in (
        ("33d8053ea", (523, 633, 353, 460, 465)),
        ("c4ea7f762", (427, 532, 291, 411, 391)),
        ("154614019", (364, 442, 244, 310, 301)),
    ):
        assert steps[rev]["per_function_tokens_o200k_base"] == dict(zip(names, widths)), rev

    # Each tuple is (functions, functions-array tokens, full-toolkit-object tokens).
    revisions = ("df7f97a04", "1943198dd~1", "1943198dd", "295a31a16")
    mega = cat["mega_tool_splits"]
    expected_splits = {
        "triggers": ((1, 1459, 1471), (1, 1365, 1377), (2, 1469, 1481), (2, 1367, 1379)),
        "desktop": ((1, 1795, 1807), (2, 1473, 1485), (3, 1664, 1676), (3, 1675, 1687)),
        "browser": ((1, 1360, 1372), (1, 1010, 1022), (2, 1345, 1357), (2, 1181, 1193)),
        "matrix_api": ((1, 735, 747), (1, 476, 488), (2, 668, 680), (2, 678, 690)),
        "workflow": ((6, 3454, 3466), (1, 1989, 2001), (2, 2106, 2118), (2, 2033, 2045)),
    }
    fields = ("functions", "functions_tokens_o200k_base", "toolkit_tokens_o200k_base")
    assert mega.keys() == expected_splits.keys(), "Mega-tool split toolkit list differs"
    # The cited reductions use the functions array across the full period, not the split merge itself.
    for (toolkit, expected), delta in zip(expected_splits.items(), (-6.3, -6.7, -13.2, -7.8, -41.1), strict=True):
        assert list(mega[toolkit]) == list(revisions), toolkit
        actual = tuple(tuple(mega[toolkit][rev][field] for field in fields) for rev in revisions)
        assert actual == expected, f"{toolkit} split: expected {expected}, got {actual}"
        assert round(pct_change(actual[0][1], actual[-1][1]), 1) == delta, toolkit

    assert cat["prefix_pr_4464"] == {
        "0dbaeb16e~1": {"duplicate_function_names": 12},
        "0dbaeb16e": {"duplicate_function_names": 0},
    }, "PR #4464 duplicate name counts differ"


def summarize_catalog(cat: dict[str, Any]) -> None:
    b, a = cat["catalog_default"]["before"], cat["catalog_default"]["after"]
    assert (b["toolkits"], a["toolkits"]) == (160, 155), "Default toolkit counts differ"
    assert (b["functions"], a["functions"]) == (729, 298), "Default function counts differ"
    assert (b["duplicate_function_names"], a["duplicate_function_names"]) == (47, 0), "Default duplicate counts differ"
    assert (b["anyof_blocks"], a["anyof_blocks"]) == (1088, 275), "Default anyOf counts differ"
    assert (b["tokens_o200k_base"], a["tokens_o200k_base"]) == (138470, 69233), "Default schema sizes differ"
    assert round(pct_change(b["tokens_o200k_base"], a["tokens_o200k_base"]), 1) == -50.0
    print("=== MindRoom Catalog (default schemas.json) ===")
    print(f"Toolkits:   {b['toolkits']} -> {a['toolkits']}")
    print(f"Functions:  {b['functions']} -> {a['functions']} ({pct_change(b['functions'], a['functions']):.1f}%)")
    print(f"Duplicates: {b['duplicate_function_names']} -> {a['duplicate_function_names']}")
    print(f"anyOf:      {b['anyof_blocks']} -> {a['anyof_blocks']} ({pct_change(b['anyof_blocks'], a['anyof_blocks']):.1f}%)")
    print(f"Tokens:     {b['tokens_o200k_base']:,} -> {a['tokens_o200k_base']:,} ({pct_change(b['tokens_o200k_base'], a['tokens_o200k_base']):.1f}%)")

    enabled = cat["catalog_all_enabled_after"]
    assert (enabled["toolkits"], enabled["functions"], enabled["duplicate_function_names"]) == (155, 317, 0), (
        "Expected 155 toolkits, 317 functions, and no duplicate names with optional functions enabled"
    )
    print(f"All enabled: {enabled['toolkits']} toolkits, {enabled['functions']} functions, {enabled['duplicate_function_names']} duplicates")

    ab, aa = cat["anyof_isolated_pr_4432"]["before"], cat["anyof_isolated_pr_4432"]["after"]
    assert ab["functions"] == aa["functions"] == 315, "PR #4432 function counts differ"
    assert (ab["anyof_blocks"], aa["anyof_blocks"]) == (1037, 298), "PR #4432 anyOf counts differ"
    assert (ab["tokens_o200k_base"], aa["tokens_o200k_base"]) == (77143, 70439), "PR #4432 schema sizes differ"
    assert round(pct_change(ab["anyof_blocks"], aa["anyof_blocks"]), 1) == -71.3
    assert round(pct_change(ab["tokens_o200k_base"], aa["tokens_o200k_base"]), 1) == -8.7
    print("\n=== Isolated PR #4432 anyOf Unwrapping (fixed function count) ===")
    print(f"Functions:  {ab['functions']} -> {aa['functions']}")
    print(f"anyOf:      {ab['anyof_blocks']} -> {aa['anyof_blocks']} ({pct_change(ab['anyof_blocks'], aa['anyof_blocks']):.1f}%)")
    print(f"Tokens:     {ab['tokens_o200k_base']:,} -> {aa['tokens_o200k_base']:,} ({pct_change(ab['tokens_o200k_base'], aa['tokens_o200k_base']):.1f}%)")

    fb, fa = cat["agent_anthropic_fixture"]["before"], cat["agent_anthropic_fixture"]["after"]
    assert (fb["tool_functions"], fa["tool_functions"]) == (23, 9), "Agent fixture function counts differ"
    for field, before, after, pct in (
        ("system_tokens", 2968, 1215, -59.1),
        ("tool_schema_tokens", 3909, 1740, -55.5),
        ("fixed_prefix_tokens", 6877, 2955, -57.0),
    ):
        assert (fb[field], fa[field]) == (before, after), field
        assert round(pct_change(fb[field], fa[field]), 1) == pct, field
    print("\n=== Representative Claude Agent Fixture (agent_anthropic.json) ===")
    print(f"System:     {fb['system_tokens']:,} -> {fa['system_tokens']:,} ({pct_change(fb['system_tokens'], fa['system_tokens']):.1f}%)")
    print(f"Tools:      {fb['tool_functions']} fns ({fb['tool_schema_tokens']:,} tok) -> {fa['tool_functions']} fns ({fa['tool_schema_tokens']:,} tok) ({pct_change(fb['tool_schema_tokens'], fa['tool_schema_tokens']):.1f}%)")
    print(f"Prefix:     {fb['fixed_prefix_tokens']:,} -> {fa['fixed_prefix_tokens']:,} ({pct_change(fb['fixed_prefix_tokens'], fa['fixed_prefix_tokens']):.1f}%)")

    check_toolkits(cat)
    print("\n=== Isolated PR #4464 Prefix Normalization ===")
    prefix = cat["prefix_pr_4464"]
    print(f"Duplicates: {prefix['0dbaeb16e~1']['duplicate_function_names']} -> {prefix['0dbaeb16e']['duplicate_function_names']}")


def summarize_benchmark() -> None:
    print("\n=== Controlled 400-Trial GitHub Schema-Shape Benchmark ===")
    with (RESULTS / "github_shapes_trials.csv").open(newline="") as f:
        rows = list(csv.DictReader(f))
    benchmark = json.loads((RESULTS / "github_shapes_results.json").read_text())
    assert benchmark["tasks"] == 20, "Expected 20 benchmark tasks"
    assert benchmark["schema_tokens"] == {"39_fns": 4480, "5_fns": 1488, "2_fns": 1338, "1_fn": 1258}

    by_arm: dict[str, list[dict[str, str]]] = defaultdict(list)
    by_model_arm: dict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
    for r in rows:
        by_arm[r["arm"]].append(r)
        by_model_arm[(r["model"], r["arm"])].append(r)

    # Passes, mean prompt tokens, wrong operations, leaked arguments, missing arguments.
    expected_arms = {
        "39_fns": (93, 5710, 4, 0, 3),
        "5_fns": (93, 1971, 4, 0, 3),
        "2_fns": (83, 1751, 8, 1, 8),
        "1_fn": (79, 1649, 5, 7, 9),
    }
    for arm, (exp_pass, exp_mean, wrong, leaked, missing) in expected_arms.items():
        arows = by_arm[arm]
        assert len(arows) == 100, f"{arm}: expected 100 trials, got {len(arows)}"
        passed = sum(r["pass"] == "True" for r in arows)
        reasons = Counter(r["reason"] for r in arows if r["pass"] != "True")
        ptoks = [int(r["prompt_tokens"]) for r in arows if r["prompt_tokens"]]
        assert len(ptoks) == len(arows), f"{arm}: missing prompt token counts"
        avg_tok = round(sum(ptoks) / len(ptoks))
        assert (passed, avg_tok) == (exp_pass, exp_mean), f"{arm}: got {passed} passes, {avg_tok} mean prompt tokens"
        assert reasons == Counter(wrong_op=wrong, leaked_or_unknown_arg=leaked, missing_arg=missing), f"{arm}: {reasons}"
        print(f"  {arm:8s}: {passed:3d}/{len(arows)} ({passed/len(arows)*100:.0f}%)  avg_prompt_tok={avg_tok:,}  fails={dict(reasons)}")
    assert len(rows) == len(benchmark["results"]) == 400, "Expected exactly 400 benchmark trials"

    # MODEL_POINTS in ../plots.js, using full model IDs and 39 / 5 / 2 / 1 arm order.
    expected_models = {
        "google/gemma-4-26b-a4b-it": ((19, 18, 15, 14), (5578, 1922, 1719, 1626)),
        "google/gemma-4-31b-it": ((18, 20, 20, 18), (5572, 1921, 1718, 1624)),
        "inkling-2:mini": ((16, 17, 13, 13), (7921, 2618, 2236, 2080)),
        "openai/gpt-5-mini": ((20, 20, 19, 20), (3290, 1337, 1283, 1235)),
        "qwen/qwen3.5-9b": ((20, 18, 16, 14), (6188, 2058, 1798, 1682)),
    }
    assert {r["model"] for r in rows} == expected_models.keys(), "Benchmark models differ"
    print("\n  Per-model pass counts (out of 20) for 39 / 5 / 2 / 1:")
    for model, (passes, means) in expected_models.items():
        counts = []
        for arm, exp_pass, exp_mean in zip(expected_arms, passes, means):
            trials = by_model_arm[model, arm]
            assert len(trials) == len({r["task_id"] for r in trials}) == 20, f"{model}, {arm}: expected 20 distinct trials"
            passed = sum(r["pass"] == "True" for r in trials)
            avg_tok = round(sum(int(r["prompt_tokens"]) for r in trials) / len(trials))
            assert (passed, avg_tok) == (exp_pass, exp_mean), f"{model}, {arm}: got {passed} passes, {avg_tok} mean prompt tokens"
            counts.append(passed)
        print(f"    {model:28s}: {' / '.join(str(c) for c in counts)}")


def summarize_spend() -> None:
    spend = json.loads((RESULTS / "spend_breakdown_shares.json").read_text())
    assert spend["window"] == "2026-11-20 to 2026-11-27"
    assert (spend["priced_requests"], spend["total_requests"]) == (345924, 370145), "Spend request totals differ"
    assert (spend["median_input_tokens"], spend["p90_input_tokens"]) == (97313, 268837), "Spend input token sizes differ"
    assert spend["token_shares_pct"] == {"cache_read": 91.8, "uncached_input": 5.9, "cache_write": 1.8, "output": 0.6}

    # Share of spend by billing bucket, requests, cache-read token share (../plots.js).
    expected = {
        "All models": (29.7, 21.6, 30.0, 18.7, 345924, 91.8),
        "GPT-6.2 Sol": (40.1, 41.2, 0.1, 18.6, 19026, 95.6),
        "Claude Opus 5.5": (38.7, 35.7, 2.7, 22.9, 85883, 95.6),
        "GPT-6.2 Astra": (33.4, 54.0, 0.2, 12.5, 61155, 93.6),
        "Claude Fable 5.2": (28.3, 24.6, 7.4, 39.6, 14897, 97.0),
        "Gemini 4 Neon": (24.8, 0.0, 58.1, 17.1, 161925, 89.0),
    }
    assert [row["model"] for row in spend["groups"]] == list(expected), "Spend chart groups or order differ"
    print("\n=== 7-Day MindRoom OpenRouter-Priced Spend Shares ===")
    print(f"Window: {spend['window']} | Priced requests: {spend['priced_requests']:,} (of {spend['total_requests']:,} total)")
    print(f"Median input tokens: {spend['median_input_tokens']:,} (p90: {spend['p90_input_tokens']:,})")
    for row in spend["groups"]:
        actual = (
            row["cache_read_pct"], row["cache_write_pct"], row["uncached_input_pct"], row["output_pct"],
            row["requests"], row["cache_read_token_share_pct"],
        )
        assert actual == expected[row["model"]], f"{row['model']}: spend chart row differs: {actual}"
        if row["model"] == "All models":
            assert (round(sum(actual[:3])), round(actual[3])) == (81, 19), "Input vs output spend shares differ"
        print(
            f"  {row['model']:16s}: reqs={row['requests']:>7,}  "
            f"cache_read={row['cache_read_pct']:4.1f}%  cache_write={row['cache_write_pct']:4.1f}%  "
            f"uncached={row['uncached_input_pct']:4.1f}%  output={row['output_pct']:4.1f}%"
        )


def main() -> None:
    summarize_catalog(json.loads((RESULTS / "catalog_metrics.json").read_text()))
    summarize_benchmark()
    summarize_spend()
    print("\nAll assertions passed.")


if __name__ == "__main__":
    main()

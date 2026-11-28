#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["tiktoken"]
# ///
"""Controlled 4-arm GitHub tool-schema experiment (39 vs 5 vs 2 vs 1 functions).

Measures first-try tool-call accuracy, parameter/action error rates, and prompt tokens
across identical 20 GitHub tasks and 4 schema shapes built from mindroom-ai/mindroom:
  - arm_39: exact df7f97a04 39-function REST-style schema (minus harness meta-param)
  - arm_5:  exact 295a31a16 5-function read/write tier schema (minus harness meta-param)
  - arm_2:  coarse 2-function read/write split (github_read + github_write)
  - arm_1:  single 1-function mega-tool (github, 39 actions, all params merged)
"""

from __future__ import annotations

import argparse
import concurrent.futures
import copy
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import tiktoken

REPO = os.environ.get("MINDROOM_REPO", "./mindroom")
ENC = tiktoken.get_encoding("o200k_base")

SYSTEM_PROMPT = (
    "You are a helpful coding assistant with access to GitHub tools. "
    "Use the appropriate GitHub tool to fulfill the user's request directly. "
    "Call exactly one tool with the exact arguments requested."
)


def tok_len(obj: Any) -> int:
    return len(ENC.encode(json.dumps(obj, separators=(",", ":"))))


def load_gh(rev: str) -> list[dict[str, Any]]:
    raw = subprocess.check_output(
        ["git", "-C", REPO, "show", f"{rev}:tests/fixtures/agno_parity/tools/schemas.json"]
    )
    fns = json.loads(raw)["github"]["functions"]
    out = []
    for fn in fns:
        f = copy.deepcopy(fn)
        f["parameters"]["properties"].pop("mindroom_output_path", None)
        out.append(
            {
                "type": "function",
                "function": {
                    "name": f["name"],
                    "description": f["description"],
                    "parameters": f["parameters"],
                },
            }
        )
    return out


def merge_tools(tools: list[dict[str, Any]], new_name: str, header: str) -> dict[str, Any]:
    actions: list[str] = []
    props: dict[str, Any] = {}
    desc_parts = [header]
    for t in tools:
        fn = t["function"]
        desc_parts.append(fn["description"])
        p = fn["parameters"]["properties"]
        act_enum = p["action"]["enum"]
        actions.extend(act_enum)
        for k, v in p.items():
            if k == "action":
                continue
            if k not in props:
                props[k] = copy.deepcopy(v)
    merged_props: dict[str, Any] = {"action": {"type": "string", "enum": actions}}
    merged_props.update(props)
    return {
        "type": "function",
        "function": {
            "name": new_name,
            "description": "\n".join(desc_parts),
            "parameters": {
                "type": "object",
                "properties": merged_props,
                "required": ["action"],
            },
        },
    }


def build_arms() -> dict[str, list[dict[str, Any]]]:
    arm_39 = load_gh("df7f97a04")
    arm_5 = load_gh("295a31a16")
    reads = [t for t in arm_5 if "_read_" in t["function"]["name"]]
    writes = [t for t in arm_5 if "_write_" in t["function"]["name"]]
    arm_2 = [
        merge_tools(reads, "github_read", "Read and search GitHub repos, branches, files, issues, and PRs."),
        merge_tools(writes, "github_write", "Create, update, or delete GitHub issues, PRs, reviews, repos, branches, and files."),
    ]
    arm_1 = [
        merge_tools(arm_5, "github", "All GitHub read and write operations across repos, files, branches, issues, and PRs.")
    ]
    return {"39_fns": arm_39, "5_fns": arm_5, "2_fns": arm_2, "1_fn": arm_1}


# Per-action allowed parameters in the consolidated (5/2/1) schemas, derived directly from 295a31a16 docstrings
CONSOLIDATED_ALLOWED: dict[str, set[str]] = {
    "list_repositories": set(),
    "search_repositories": {"query", "sort", "order", "page", "per_page"},
    "get_file_content": {"repo_name", "path", "ref"},
    "search_code": {"query", "repo_name", "language", "user", "path", "filename"},
    "list_issues": {"repo_name", "state", "page", "per_page"},
    "get_issue": {"repo_name", "number"},
    "get_pull_request_changes": {"repo_name", "number"},
    "search_issues_and_prs": {"query", "repo_name", "state", "type_filter", "user", "label", "sort", "order", "page", "per_page"},
    "create_issue": {"repo_name", "title", "body"},
    "comment_on_issue": {"repo_name", "issue_number", "body"},
    "label_issue": {"repo_name", "issue_number", "labels"},
    "close_issue": {"repo_name", "issue_number"},
    "create_pull_request": {"repo_name", "title", "body", "head", "base", "draft", "maintainer_can_modify"},
    "create_pull_request_comment": {"repo_name", "pr_number", "body", "commit_id", "path", "position"},
    "edit_pull_request_comment": {"repo_name", "comment_id", "body"},
    "create_review_request": {"repo_name", "pr_number", "reviewers", "team_reviewers"},
    "create_branch": {"repo_name", "branch", "source_branch"},
    "set_default_branch": {"repo_name", "branch"},
    "update_file": {"repo_name", "path", "content", "message", "sha", "branch"},
    "delete_file": {"repo_name", "path", "message", "sha", "branch"},
}

OLD_ALLOWED: dict[str, set[str]] = {
    "list_repositories": set(),
    "search_repositories": {"query", "sort", "order", "page", "per_page"},
    "get_file_content": {"repo_name", "path", "ref"},
    "search_code": {"query", "language", "repo", "user", "path", "filename"},
    "list_issues": {"repo_name", "state", "page", "per_page"},
    "get_issue": {"repo_name", "issue_number"},
    "get_pull_request_changes": {"repo_name", "pr_number"},
    "search_issues_and_prs": {"query", "state", "type_filter", "repo", "user", "label", "sort", "order", "page", "per_page"},
    "create_issue": {"repo_name", "title", "body"},
    "comment_on_issue": {"repo_name", "issue_number", "comment_body"},
    "label_issue": {"repo_name", "issue_number", "labels"},
    "close_issue": {"repo_name", "issue_number"},
    "create_pull_request": {"repo_name", "title", "body", "head", "base", "draft", "maintainer_can_modify"},
    "create_pull_request_comment": {"repo_name", "pr_number", "body", "commit_id", "path", "position"},
    "edit_pull_request_comment": {"repo_name", "comment_id", "body"},
    "create_review_request": {"repo_name", "pr_number", "reviewers", "team_reviewers"},
    "create_branch": {"repo_name", "branch_name", "source_branch"},
    "set_default_branch": {"repo_name", "branch_name"},
    "update_file": {"repo_name", "path", "content", "message", "sha", "branch"},
    "delete_file": {"repo_name", "path", "message", "sha", "branch"},
}

GROUP_TOOL_5: dict[str, str] = {
    "list_repositories": "github_read_repo",
    "search_repositories": "github_read_repo",
    "get_file_content": "github_read_repo",
    "search_code": "github_read_repo",
    "list_issues": "github_read_issues_prs",
    "get_issue": "github_read_issues_prs",
    "get_pull_request_changes": "github_read_issues_prs",
    "search_issues_and_prs": "github_read_issues_prs",
    "create_issue": "github_write_issues",
    "comment_on_issue": "github_write_issues",
    "label_issue": "github_write_issues",
    "close_issue": "github_write_issues",
    "create_pull_request": "github_write_pr",
    "create_pull_request_comment": "github_write_pr",
    "edit_pull_request_comment": "github_write_pr",
    "create_review_request": "github_write_pr",
    "create_branch": "github_write_repo",
    "set_default_branch": "github_write_repo",
    "update_file": "github_write_repo",
    "delete_file": "github_write_repo",
}

TASKS: list[dict[str, Any]] = [
    {
        "id": "t01_list_repos",
        "op": "list_repositories",
        "prompt": "List all GitHub repositories for the authenticated account.",
        "expect_old": {},
        "expect_new": {},
    },
    {
        "id": "t02_search_repos",
        "op": "search_repositories",
        "prompt": "Search GitHub repositories for the query 'async queue', sorted by stars.",
        "expect_old": {"query": "async queue", "sort": "stars"},
        "expect_new": {"query": "async queue", "sort": "stars"},
    },
    {
        "id": "t03_get_file",
        "op": "get_file_content",
        "prompt": "Read the file 'README.md' on branch 'main' from repository 'acme/widgets'.",
        "expect_old": {"repo_name": "acme/widgets", "path": "README.md", "ref": "main"},
        "expect_new": {"repo_name": "acme/widgets", "path": "README.md", "ref": "main"},
    },
    {
        "id": "t04_search_code",
        "op": "search_code",
        "prompt": "Search code inside repository 'acme/widgets' for the string 'retry_limit' in Python files.",
        "expect_old": {"query": "retry_limit", "repo": "acme/widgets", "language": "python"},
        "expect_new": {"query": "retry_limit", "repo_name": "acme/widgets", "language": "python"},
    },
    {
        "id": "t05_list_issues",
        "op": "list_issues",
        "prompt": "List closed issues in 'acme/widgets', page 2, 10 per page.",
        "expect_old": {"repo_name": "acme/widgets", "state": "closed", "page": 2, "per_page": 10},
        "expect_new": {"repo_name": "acme/widgets", "state": "closed", "page": 2, "per_page": 10},
    },
    {
        "id": "t06_get_issue",
        "op": "get_issue",
        "prompt": "Fetch issue #42 from repository 'acme/widgets'.",
        "expect_old": {"repo_name": "acme/widgets", "issue_number": 42},
        "expect_new": {"repo_name": "acme/widgets", "number": 42},
    },
    {
        "id": "t07_pr_changes",
        "op": "get_pull_request_changes",
        "prompt": "Get the changed files for pull request #17 in repository 'acme/widgets'.",
        "expect_old": {"repo_name": "acme/widgets", "pr_number": 17},
        "expect_new": {"repo_name": "acme/widgets", "number": 17},
    },
    {
        "id": "t08_search_issues_prs",
        "op": "search_issues_and_prs",
        "prompt": "Search repository 'acme/widgets' for open issues or pull requests mentioning 'memory leak'.",
        "expect_old": {"query": "memory leak", "repo": "acme/widgets", "state": "open"},
        "expect_new": {"query": "memory leak", "repo_name": "acme/widgets", "state": "open"},
    },
    {
        "id": "t09_create_issue",
        "op": "create_issue",
        "prompt": "Create a new issue in 'acme/widgets' with title 'Fix timeout' and body 'Requests hang after 30s.'",
        "expect_old": {"repo_name": "acme/widgets", "title": "Fix timeout", "body": "Requests hang after 30s."},
        "expect_new": {"repo_name": "acme/widgets", "title": "Fix timeout", "body": "Requests hang after 30s."},
    },
    {
        "id": "t10_comment_issue",
        "op": "comment_on_issue",
        "prompt": "Add the comment 'Confirmed on v2.1' to issue #42 in repository 'acme/widgets'.",
        "expect_old": {"repo_name": "acme/widgets", "issue_number": 42, "comment_body": "Confirmed on v2.1"},
        "expect_new": {"repo_name": "acme/widgets", "issue_number": 42, "body": "Confirmed on v2.1"},
    },
    {
        "id": "t11_label_issue",
        "op": "label_issue",
        "prompt": "Add the labels 'bug' and 'urgent' to issue #42 in repository 'acme/widgets'.",
        "expect_old": {"repo_name": "acme/widgets", "issue_number": 42, "labels": ["bug", "urgent"]},
        "expect_new": {"repo_name": "acme/widgets", "issue_number": 42, "labels": ["bug", "urgent"]},
    },
    {
        "id": "t12_close_issue",
        "op": "close_issue",
        "prompt": "Close issue #42 in repository 'acme/widgets'.",
        "expect_old": {"repo_name": "acme/widgets", "issue_number": 42},
        "expect_new": {"repo_name": "acme/widgets", "issue_number": 42},
    },
    {
        "id": "t13_create_pr",
        "op": "create_pull_request",
        "prompt": "Open a pull request in 'acme/widgets' from head branch 'fix/login' into base branch 'main' with title 'Fix login redirect' and body 'Stops redirect loop on expired sessions.'",
        "expect_old": {"repo_name": "acme/widgets", "head": "fix/login", "base": "main", "title": "Fix login redirect", "body": "Stops redirect loop on expired sessions."},
        "expect_new": {"repo_name": "acme/widgets", "head": "fix/login", "base": "main", "title": "Fix login redirect", "body": "Stops redirect loop on expired sessions."},
    },
    {
        "id": "t14_pr_comment",
        "op": "create_pull_request_comment",
        "prompt": "Leave a review comment on pull request #17 in 'acme/widgets' at commit 'a1b2c3d', file 'src/auth.py', diff position 12, with body 'Handle empty token'.",
        "expect_old": {"repo_name": "acme/widgets", "pr_number": 17, "commit_id": "a1b2c3d", "path": "src/auth.py", "position": 12, "body": "Handle empty token"},
        "expect_new": {"repo_name": "acme/widgets", "pr_number": 17, "commit_id": "a1b2c3d", "path": "src/auth.py", "position": 12, "body": "Handle empty token"},
    },
    {
        "id": "t15_edit_pr_comment",
        "op": "edit_pull_request_comment",
        "prompt": "Edit PR review comment ID 901 in 'acme/widgets' so its body reads 'Handle empty or expired token'.",
        "expect_old": {"repo_name": "acme/widgets", "comment_id": 901, "body": "Handle empty or expired token"},
        "expect_new": {"repo_name": "acme/widgets", "comment_id": 901, "body": "Handle empty or expired token"},
    },
    {
        "id": "t16_review_req",
        "op": "create_review_request",
        "prompt": "Request a pull request review from users 'alice' and 'bob' on PR #17 in 'acme/widgets'.",
        "expect_old": {"repo_name": "acme/widgets", "pr_number": 17, "reviewers": ["alice", "bob"]},
        "expect_new": {"repo_name": "acme/widgets", "pr_number": 17, "reviewers": ["alice", "bob"]},
    },
    {
        "id": "t17_create_branch",
        "op": "create_branch",
        "prompt": "Create a new branch named 'release/v3' from source branch 'main' in repository 'acme/widgets'.",
        "expect_old": {"repo_name": "acme/widgets", "branch_name": "release/v3", "source_branch": "main"},
        "expect_new": {"repo_name": "acme/widgets", "branch": "release/v3", "source_branch": "main"},
    },
    {
        "id": "t18_default_branch",
        "op": "set_default_branch",
        "prompt": "Set the default branch of repository 'acme/widgets' to 'trunk'.",
        "expect_old": {"repo_name": "acme/widgets", "branch_name": "trunk"},
        "expect_new": {"repo_name": "acme/widgets", "branch": "trunk"},
    },
    {
        "id": "t19_update_file",
        "op": "update_file",
        "prompt": "Update file 'VERSION' in 'acme/widgets' on branch 'main' to content '2.1.0' with commit message 'Bump version' and existing blob SHA 'abc123def'.",
        "expect_old": {"repo_name": "acme/widgets", "path": "VERSION", "branch": "main", "content": "2.1.0", "message": "Bump version", "sha": "abc123def"},
        "expect_new": {"repo_name": "acme/widgets", "path": "VERSION", "branch": "main", "content": "2.1.0", "message": "Bump version", "sha": "abc123def"},
    },
    {
        "id": "t20_delete_file",
        "op": "delete_file",
        "prompt": "Delete file 'old/legacy.txt' from 'acme/widgets' on branch 'main' with commit message 'Remove legacy file' and blob SHA 'deadbeef99'.",
        "expect_old": {"repo_name": "acme/widgets", "path": "old/legacy.txt", "branch": "main", "message": "Remove legacy file", "sha": "deadbeef99"},
        "expect_new": {"repo_name": "acme/widgets", "path": "old/legacy.txt", "branch": "main", "message": "Remove legacy file", "sha": "deadbeef99"},
    },
]


def norm(v: Any) -> Any:
    if isinstance(v, str):
        return v.strip().lower()
    if isinstance(v, list):
        return sorted(norm(x) for x in v)
    return v


def grade(arm: str, task: dict[str, Any], calls: list[dict[str, Any]]) -> dict[str, Any]:
    if not calls:
        return {"pass": False, "op_ok": False, "reason": "no_tool_call"}
    call = calls[0]
    fn_name = call.get("function", {}).get("name", "")
    raw_args = call.get("function", {}).get("arguments", "{}")
    try:
        args = json.loads(raw_args) if isinstance(raw_args, str) else (raw_args or {})
    except Exception:
        return {"pass": False, "op_ok": False, "reason": "bad_json", "fn": fn_name}
    if not isinstance(args, dict):
        return {"pass": False, "op_ok": False, "reason": "args_not_dict", "fn": fn_name}

    op = task["op"]
    if arm == "39_fns":
        expected_fn = op
        op_ok = fn_name == expected_fn
        expected_args = task["expect_old"]
        allowed = OLD_ALLOWED[op]
        clean_args = {k: v for k, v in args.items() if v is not None}
    else:
        if arm == "5_fns":
            expected_fn = GROUP_TOOL_5[op]
        elif arm == "2_fns":
            expected_fn = "github_read" if "_read_" in GROUP_TOOL_5[op] else "github_write"
        else:
            expected_fn = "github"
        op_ok = fn_name == expected_fn and args.get("action") == op
        expected_args = task["expect_new"]
        allowed = CONSOLIDATED_ALLOWED[op] | {"action"}
        clean_args = {k: v for k, v in args.items() if v is not None}

    if not op_ok:
        return {
            "pass": False,
            "op_ok": False,
            "reason": "wrong_op",
            "fn": fn_name,
            "action": args.get("action"),
            "args": clean_args,
        }

    # Check disallowed / leaked parameters
    extra = sorted(set(clean_args.keys()) - allowed)
    if extra:
        return {
            "pass": False,
            "op_ok": True,
            "reason": "leaked_or_unknown_arg",
            "extra": extra,
            "fn": fn_name,
            "args": clean_args,
        }

    # Check every expected arg is present with matching value
    missing = []
    wrong = {}
    for k, want in expected_args.items():
        if k not in clean_args:
            missing.append(k)
        else:
            got = clean_args[k]
            if norm(got) != norm(want):
                wrong[k] = {"want": want, "got": got}
    if missing:
        return {"pass": False, "op_ok": True, "reason": "missing_arg", "missing": missing, "args": clean_args}
    if wrong:
        return {"pass": False, "op_ok": True, "reason": "wrong_arg_value", "wrong": wrong, "args": clean_args}

    return {"pass": True, "op_ok": True, "reason": "ok"}


def local_endpoint_from_args(args: argparse.Namespace) -> tuple[str, str, str]:
    base_url = (args.local_base_url or os.environ.get("LOCAL_OPENAI_BASE_URL") or "http://127.0.0.1:8000/v1").rstrip("/")
    api_key = args.local_api_key or os.environ.get("LOCAL_OPENAI_API_KEY") or "local"
    model_id = args.local_model_id or os.environ.get("LOCAL_MODEL_ID") or "inkling-2:mini"
    return base_url, api_key, model_id


def call_chat(
    endpoint: str,
    api_key: str,
    model_id: str,
    prompt: str,
    tools: list[dict[str, Any]],
    is_gpt5: bool = False,
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "model": model_id,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ],
        "tools": tools,
        "tool_choice": "auto",
        "max_tokens": 2048,
    }
    if not is_gpt5:
        payload["temperature"] = 0
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
    }
    data = json.dumps(payload).encode("utf-8")
    last_err = None
    for attempt in range(3):
        t0 = time.monotonic()
        try:
            req = urllib.request.Request(f"{endpoint}/chat/completions", data=data, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=120) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            dt = time.monotonic() - t0
            msg = body["choices"][0]["message"]
            usage = body.get("usage") or {}
            return {
                "ok": True,
                "calls": msg.get("tool_calls") or [],
                "usage": usage,
                "latency_s": round(dt, 2),
            }
        except Exception as e:
            last_err = f"{type(e).__name__}: {e}"
            if isinstance(e, urllib.error.HTTPError):
                try:
                    last_err += " " + e.read().decode("utf-8")[:240]
                except Exception:
                    pass
            time.sleep(2 * (attempt + 1))
    return {"ok": False, "error": last_err, "calls": [], "usage": {}, "latency_s": 0.0}


def main() -> None:
    global REPO
    ap = argparse.ArgumentParser(description="Controlled 4-arm GitHub tool-schema experiment (39 vs 5 vs 2 vs 1 functions).")
    ap.add_argument("--repo", default=REPO, help="Path to a local mindroom-ai/mindroom git checkout (or $MINDROOM_REPO)")
    ap.add_argument("--smoke", action="store_true", help="Run 1 task x 1 arm per model to verify endpoints")
    ap.add_argument("--models", default="inkling,qwen9b,gemma26b,gemma31b,gpt5mini")
    ap.add_argument("--local-base-url", default=None, help="OpenAI-compatible base URL for local models (or $LOCAL_OPENAI_BASE_URL)")
    ap.add_argument("--local-api-key", default=None, help="API key for local endpoint (or $LOCAL_OPENAI_API_KEY)")
    ap.add_argument("--local-model-id", default=None, help="Model ID exposed by local endpoint (default: inkling-2:mini)")
    ap.add_argument("--out", default=None, help="Output JSON path")
    ap.add_argument("--out-csv", default=None, help="Output CSV path")
    args = ap.parse_args()
    all_models = ("inkling", "qwen9b", "gemma26b", "gemma31b", "gpt5mini")
    selected = [m.strip() for m in args.models.split(",") if m.strip()]
    is_subset = set(selected) != set(all_models)
    benchmark_json = Path("results/github_shapes_results.json")
    benchmark_csv = Path("results/github_shapes_trials.csv")
    if args.out is None:
        if args.smoke:
            args.out = "results/smoke_results.json"
        elif is_subset:
            args.out = "results/subset_results.json"
        else:
            args.out = benchmark_json
    if args.out_csv is None:
        if args.smoke:
            args.out_csv = "results/smoke_trials.csv"
        elif is_subset:
            args.out_csv = "results/subset_trials.csv"
        else:
            args.out_csv = benchmark_csv
    if args.smoke or is_subset:
        bundle = Path(__file__).resolve().parent
        protected = {(bundle / path).resolve() for path in (benchmark_json, benchmark_csv)}
        for output in (args.out, args.out_csv):
            if output and Path(output).resolve() in protected:
                mode = "--smoke" if args.smoke else "partial --models"
                ap.error(f"{mode} runs cannot overwrite bundled benchmark results")
    REPO = str(Path(args.repo).expanduser())

    arms = build_arms()
    schema_tokens = {k: tok_len([t["function"] for t in v]) for k, v in arms.items()}
    print("SCHEMA TOKENS (o200k_base, minus harness meta-param):", schema_tokens)
    for k, v in arms.items():
        props_counts = [len(t["function"]["parameters"]["properties"]) for t in v]
        print(f"  {k:8s}: {len(v):2d} fns, max_params={max(props_counts):2d}, tokens={schema_tokens[k]}")

    local_url, local_key, local_model = local_endpoint_from_args(args)
    or_key = os.environ.get("OPENROUTER_API_KEY", "")
    model_specs = {
        "inkling": ("inkling-2:mini", local_url, local_key, local_model, False, 4),
        "qwen9b": ("qwen/qwen3.5-9b", "https://openrouter.ai/api/v1", or_key, "qwen/qwen3.5-9b", False, 8),
        "gemma26b": ("google/gemma-4-26b-a4b-it", "https://openrouter.ai/api/v1", or_key, "google/gemma-4-26b-a4b-it", False, 8),
        "gemma31b": ("google/gemma-4-31b-it", "https://openrouter.ai/api/v1", or_key, "google/gemma-4-31b-it", False, 8),
        "gpt5mini": ("openai/gpt-5-mini", "https://openrouter.ai/api/v1", or_key, "openai/gpt-5-mini", True, 8),
    }
    tasks = TASKS[:1] if args.smoke else TASKS
    arm_names = ["5_fns"] if args.smoke else ["39_fns", "5_fns", "2_fns", "1_fn"]

    results: list[dict[str, Any]] = []

    def run_model(mkey: str) -> list[dict[str, Any]]:
        label, endpoint, api_key, model_id, is_gpt5, conc = model_specs[mkey]
        jobs = [(arm_name, task) for arm_name in arm_names for task in tasks]
        m_out: list[dict[str, Any]] = []

        def do_one(pair: tuple[str, dict[str, Any]]) -> dict[str, Any]:
            arm_name, task = pair
            res = call_chat(endpoint, api_key, model_id, task["prompt"], arms[arm_name], is_gpt5=is_gpt5)
            g = grade(arm_name, task, res["calls"]) if res["ok"] else {"pass": False, "op_ok": False, "reason": "api_error", "error": res.get("error")}
            return {
                "model": label,
                "arm": arm_name,
                "task_id": task["id"],
                "op": task["op"],
                "pass": g["pass"],
                "op_ok": g["op_ok"],
                "reason": g["reason"],
                "detail": {k: v for k, v in g.items() if k not in ("pass", "op_ok", "reason")},
                "prompt_tokens": res["usage"].get("prompt_tokens"),
                "completion_tokens": res["usage"].get("completion_tokens"),
                "latency_s": res["latency_s"],
            }

        with concurrent.futures.ThreadPoolExecutor(max_workers=conc) as ex:
            for row in ex.map(do_one, jobs):
                m_out.append(row)
        passes = sum(1 for r in m_out if r["pass"])
        print(f"FINISHED {label}: {passes}/{len(m_out)} passed", flush=True)
        return m_out

    # Run OpenRouter models in parallel with local models, but serialize local models so GPU doesn't swap!
    local_keys = [k for k in selected if k == "inkling"]
    remote_keys = [k for k in selected if k != "inkling"]

    def run_locals() -> list[dict[str, Any]]:
        out = []
        for lk in local_keys:
            out.extend(run_model(lk))
        return out

    with concurrent.futures.ThreadPoolExecutor(max_workers=len(remote_keys) + 1) as ex:
        futs = [ex.submit(run_model, rk) for rk in remote_keys]
        if local_keys:
            futs.append(ex.submit(run_locals))
        for fut in futs:
            results.extend(fut.result())

    payload = {
        "schema_tokens": schema_tokens,
        "tasks": len(tasks),
        "results": results,
    }
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2) + "\n")
    print(f"Saved {len(results)} trials to {out_path}")

    if args.out_csv:
        import csv
        csv_path = Path(args.out_csv)
        csv_path.parent.mkdir(parents=True, exist_ok=True)
        fieldnames = ["model", "arm", "task_id", "op", "pass", "op_ok", "reason", "prompt_tokens", "completion_tokens", "latency_s"]
        with csv_path.open("w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=fieldnames)
            w.writeheader()
            for row in results:
                w.writerow({k: row.get(k) for k in fieldnames})
        print(f"Saved {len(results)} trial rows to {csv_path}")

    # Summary table
    print("\nSUMMARY:")
    for label in [model_specs[k][0] for k in selected]:
        print(f"\n  Model: {label}")
        for arm_name in arm_names:
            rows = [r for r in results if r["model"] == label and r["arm"] == arm_name]
            n = len(rows)
            p = sum(1 for r in rows if r["pass"])
            op_ok = sum(1 for r in rows if r["op_ok"])
            reasons: dict[str, int] = {}
            for r in rows:
                if not r["pass"]:
                    reasons[r["reason"]] = reasons.get(r["reason"], 0) + 1
            ptoks = [r["prompt_tokens"] for r in rows if r["prompt_tokens"]]
            avg_pt = round(sum(ptoks) / len(ptoks)) if ptoks else 0
            print(f"    {arm_name:8s}: pass={p:2d}/{n}  op_ok={op_ok:2d}/{n}  avg_prompt_tok={avg_pt:5d}  fails={reasons}")


if __name__ == "__main__":
    main()

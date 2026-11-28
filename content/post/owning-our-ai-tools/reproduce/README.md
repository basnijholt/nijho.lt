# Reproducing "Designing functions for AI isn't the same as designing them for humans"

Scripts and raw per-trial data behind every chart and benchmark in the post.
All three scripts use PEP 723 `uv` shebangs (`#!/usr/bin/env -S uv run --script`) with inline dependencies, so you can run them directly (`./script.py`) without installing MindRoom or setting up a virtualenv.
None of these scripts import `mindroom`: they read MindRoom's committed golden schema JSON files straight out of git history (`git show <rev>:...`) and call OpenAI-compatible `/chat/completions` endpoints directly so schema shapes are compared without runtime confounds.

## What is included

- `measure_catalog.py`: reads `mindroom-ai/mindroom` directly via `git show` at the exact before/after commits and reproduces every catalog, per-toolkit, `anyOf`, and `agent_anthropic.json` token count in `results/catalog_metrics.json`.
- `eval_github_shapes.py`: runs the controlled 400-trial GitHub schema-shape experiment (20 tasks x 4 schema shapes covering the same 39 operations x 5 models, temperature 0 where supported) and writes per-trial JSON and CSV outputs.
- `summarize_results.py`: verifies every summary figure cited in the post and `plots.js` straight from `results/`.
- `results/catalog_metrics.json`: measured MindRoom catalog, per-toolkit, isolated PR `#4432` `anyOf`, and `agent_anthropic.json` fixture counts (`o200k_base` tokens, compact JSON).
- `results/github_shapes_results.json` and `results/github_shapes_trials.csv`: all 400 trial rows from the GitHub schema-shape benchmark (model, arm, task, pass/fail, failure reason, prompt/completion tokens, latency).
- `results/spend_breakdown_shares.json`: aggregate 7-day spend and token percentage shares across 345,924 OpenRouter-priced MindRoom requests (Nov 20 to 27, 2026) valued at published OpenRouter `/api/v1/models` list prices. Personal SQLite session logs and raw dollar totals are intentionally omitted.

## MindRoom commits

| Measurement | Commit |
|---|---|
| Baseline catalog & `agent_anthropic.json` (Nov 24, 2026 PST) | `df7f97a04` |
| Pre-Wave-1 Agno import count (Nov 25, 2026 PST) | `a0471bd2d` |
| Isolated `anyOf` unwrapping (PR `#4432`) | `154614019~1` vs `154614019` |
| Redesigned catalog & `agent_anthropic.json` (Nov 27, 2026 PST) | `295a31a16` |

## Commands

### 1. Print all summary numbers from the saved data (no checkout or API keys needed)

```bash
./summarize_results.py
```

### 2. Recompute catalog, toolkit, `anyOf`, and agent-fixture token counts from git

```bash
git clone https://github.com/mindroom-ai/mindroom.git
./measure_catalog.py --repo ./mindroom --out results/catalog_metrics.json
```

### 3. Rerun the 400-trial GitHub schema-shape benchmark

Set `OPENROUTER_API_KEY` for the four OpenRouter models (`qwen/qwen3.5-9b`, `google/gemma-4-26b-a4b-it`, `google/gemma-4-31b-it`, `openai/gpt-5-mini`), and pass `--local-base-url` (plus `--local-model-id` if needed) for a local OpenAI-compatible server serving `inkling-2:mini`:

```bash
export OPENROUTER_API_KEY="..."
./eval_github_shapes.py \
  --repo ./mindroom \
  --local-base-url http://127.0.0.1:8000/v1 \
  --local-model-id inkling-2:mini \
  --out results/github_shapes_results.json \
  --out-csv results/github_shapes_trials.csv
```

To run only the four OpenRouter models without a local server:

```bash
./eval_github_shapes.py \
  --repo ./mindroom \
  --models qwen9b,gemma26b,gemma31b,gpt5mini
```

### 4. Local multi-turn eval harness

The 12-task full-surface MindRoom agent eval lives directly in MindRoom at [`evals/tool_calling/`](https://github.com/mindroom-ai/mindroom/tree/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/evals/tool_calling).

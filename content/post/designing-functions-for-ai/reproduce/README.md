# Reproducing "Designing functions for AI isn't the same as designing them for humans"

Scripts and data for the MindRoom catalog measurements, the 400-trial GitHub schema-shape benchmark, and the 7-day OpenRouter-priced spend breakdown.
All three scripts use PEP 723 `uv` shebangs (`#!/usr/bin/env -S uv run --script`) with inline dependencies, so you can run them directly (`./script.py`) without installing MindRoom or setting up a virtualenv.
The catalog and benchmark scripts read MindRoom's committed schema fixtures via `git show <rev>:...`.
The benchmark calls OpenAI-compatible `/chat/completions` endpoints directly to compare schema shapes without running MindRoom.

## What is included

- `measure_catalog.py`: reads `mindroom-ai/mindroom` directly via `git show` at the exact before/after commits and reproduces the schema and agent-fixture measurements in `results/catalog_metrics.json`.
- `eval_github_shapes.py`: runs the controlled 400-trial GitHub schema-shape experiment (20 tasks x 4 schema shapes covering the same 39 operations x 5 models, temperature 0 where supported) and writes per-trial JSON and CSV outputs.
- `summarize_results.py`: checks and summarizes the bundled catalog measurements, GitHub trials, and spend shares.
- `make_social_card.py` and `social-card.svg`: source generator and vector source for `../featured.png` (2400x1260 OpenGraph / social preview card, rasterized via `rsvg-convert`).
- `results/catalog_metrics.json`: measured MindRoom catalog, per-toolkit, isolated PR `#4432` `anyOf`, and `agent_anthropic.json` fixture counts (`o200k_base` tokens, compact JSON).
- `results/github_shapes_results.json` and `results/github_shapes_trials.csv`: all 400 trial rows from the GitHub schema-shape benchmark (model, arm, task, pass/fail, failure reason, prompt/completion tokens, latency).
- `results/spend_breakdown_shares.json`: aggregate 7-day spend and token percentage shares across 345,924 OpenRouter-priced MindRoom requests (Nov 20 to 27, 2026) valued at published OpenRouter `/api/v1/models` list prices.
  The underlying session logs are not included.

The Wave 2 and 4 search/web and `anyOf` A/B trial data are not included.

## MindRoom commits

| Measurement | Commit |
|---|---|
| Baseline catalog & `agent_anthropic.json` (Nov 24, 2026 PST) | `df7f97a04` |
| Pre-Wave-1 Agno import count (Nov 25, 2026 PST) | `a0471bd2d` |
| Intermediate GitHub schema snapshots used in the animation | `33d8053ea`, `c4ea7f762` |
| Isolated `anyOf` unwrapping (PR `#4432`) | `154614019~1` vs `154614019` |
| Toolkit read/write splits (PR `#4458`) | `1943198dd~1` vs `1943198dd` |
| Function name prefix normalization (PR `#4464`) | `0dbaeb16e~1` vs `0dbaeb16e` |
| Redesigned catalog & `agent_anthropic.json` (Nov 27, 2026 PST) | `295a31a16` |

## Commands

### 1. Check and summarize the bundled data (no checkout or API keys needed)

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
  --models qwen9b,gemma26b,gemma31b,gpt5mini \
  --out /tmp/github_4model.json \
  --out-csv /tmp/github_4model.csv
```

For an endpoint check, `--smoke` runs one task on one schema shape per model.
It writes `results/smoke_results.json` and `results/smoke_trials.csv` by default and refuses to overwrite the bundled benchmark files.

### 4. Local multi-turn eval harness

The 12-task full-surface MindRoom agent eval lives directly in MindRoom at [`evals/tool_calling/`](https://github.com/mindroom-ai/mindroom/tree/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/evals/tool_calling).

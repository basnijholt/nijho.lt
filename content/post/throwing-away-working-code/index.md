---
title: "Throwing away working code 🗑️"
subtitle: "When coding agents cut the sunk cost of a rewrite to one evening, I can keep throwing away working designs until the architecture fits."
summary: "Why I closed a working 6,211-line AI pull request after two years of waiting for variable-length arrays in pipefunc, and how a redesign shipped in v0.94.0 at 1,292 net production lines, within 0.84x to 1.08x of rectangular speed across six measured workloads."
date: 2026-12-06
draft: true
featured: false
authors:
  - admin
tags:
  - python
  - software-design
  - agentic-coding
  - open-source
  - ai
categories:
  - Software Development
  - Open Source
  - level:intermediate
---

Deleting working code is hard.
Once something passes its tests, every week I spent on it argues against throwing it away.
So mediocre designs either linger in `main` or sit unmerged in a branch forever.

I've lived that with [pipefunc]({{< ref "/post/advent-of-open-source/20-pipefunc" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/pipefunc/pipefunc), [docs](https://pipefunc.readthedocs.io/en/latest/concepts/ragged-arrays/)), my library for building function pipelines in Python.
The [issue](https://github.com/pipefunc/pipefunc/issues/443) asking for variable-length outputs has been open since November 2024.
I wanted the feature too, but I never liked a design enough to merge it.
This weekend, I closed a working 6,211-line pull request that a coding agent wrote for me.
Then I shipped the feature in `pipefunc` `v0.94.0` with 1,292 net production lines instead.

{{% callout note %}}
**TL;DR:** Coding agents made a working implementation cheap enough that I could throw it away without flinching.
After two years without a design I liked, I closed a working AI pull request and had agents rebuild it around one better idea.
The result shipped in pipefunc v0.94.0 with a 74% smaller core engine, at 0.84x to 1.08x the runtime of rectangular pipelines across the measured workloads.
{{% /callout %}}

{{< toc >}}

## Why uneven rows break a pipeline

The library turns plain Python functions into a pipeline and works out how data flows between them.
Each function can carry a {{< tooltip text="A short string like x[i] -> y[i] that says which input elements map to which output elements, so the library can loop and parallelize for you." >}}mapspec{{< /tooltip >}} that says how to loop over its inputs.
The new release adds `j*`, an axis whose length can differ per row, which makes the output ragged.
Here's the document-chunking case from an [April 2025 issue](https://github.com/pipefunc/pipefunc/issues/718):

```python
import numpy as np
from pipefunc import Pipeline, pipefunc

@pipefunc(output_name="chunks", mapspec="doc[i] -> chunks[i, j*]")
def split_doc(doc: str) -> list[str]:
    return doc.split()

@pipefunc(output_name="scores", mapspec="chunks[i, j*] -> scores[i, j*]")
def score_chunk(chunks: str) -> int:
    return len(chunks)

@pipefunc(output_name="total", mapspec="scores[i, :] -> total[i]")
def sum_scores(scores: np.ndarray) -> int:
    return int(scores.sum())

pipeline = Pipeline([split_doc, score_chunk, sum_scores])
results = pipeline.map({"doc": ["hello world", "", "ragged arrays rock"]})
# results["chunks"].output.values  -> array(['hello', 'world', 'ragged', 'arrays', 'rock'])
# results["chunks"].output.offsets -> array([0, 2, 2, 5])
# results["total"].output          -> array([10, 0, 16])
```

Each document splits into a different number of chunks: two, none, and three.
Until now, every mapped output lived in a rectangular array, with one cell per index combination.
A `chunks[i, j]` array needs one fixed length for `j`, and real documents don't have one.
You either pad every row to the longest one or build a separate storage path for uneven data, and I tried both.

## Two years without a design I liked

In March 2025, I sketched a separate storage class just for irregular outputs.[^672]
It was small, about 80 lines, but it meant a second kind of storage next to the regular one, so it stayed a draft.

A month later, I tried the other route and padded ragged rows with a {{< tooltip text="A NumPy array with a mask that marks which entries are missing, used here to hide the padding cells." >}}<code>MaskedArray</code>{{< /tooltip >}}.
Storage grew with the longest row instead of the real data.
The padding leaked into the dict, file, and Zarr storage backends, the runner, and the `xarray` conversion.
From April to October 2025, I pushed 104 commits to that branch.[^720]
Sunk cost kept me polishing it for months.
Taste kept me from merging it.

## Throwing away the first working AI PR too

On Friday evening, December 4, I handed the problem to a coding agent, and it came back with ragged arrays that actually worked.
It stored rows in {{< tooltip text="Compressed Sparse Row: all rows packed into one flat values array, plus an offsets array that marks where each row starts and ends." >}}CSR{{< /tooltip >}} format, and all 1,771 tests passed, including 238 new ragged tests, and the benchmarks were green.[^1010]

The catch was the size: 6,211 net production lines across 24 files.
That's more than a quarter of the whole 24,027-line library.
To walk the flat CSR data, the agent had bolted on a 1,763-line parallel runner.
It also wrote its own 267-line I/O module and 1,199 lines of `xarray`, Pydantic, Slurm, and Adaptive integrations.

Two years ago, I would have tried to salvage it.
But the agent had written it, and my sunk cost was one evening.
So I closed it.

The next evening, I picked a different idea and had an agent build a disposable spike to test it.
I gave it two hard budgets: at most 600 lines in the runner, and no regression in {{< tooltip text="A service that runs benchmarks in CI on every pull request and flags performance regressions." >}}CodSpeed{{< /tooltip >}}.
The spike came in at 221 runner lines with CodSpeed untouched.
I closed it 16 minutes after opening it, keeping two tiny generic bugfixes it uncovered (96 net lines).[^spike] [^prereq]
Then I had agents build the real pull request from scratch, and it merged 46 hours after the first AI attempt opened.[^final]
Because agents wrote every version, starting over cost me a weekend instead of months.

{{< plot name="locComparison" caption="Net production lines by subsystem in the first working AI PR (6,211) vs the merged version (1,292), a 79% drop. Cutting v1 integrations saved 1,189 lines, and the core engine shrank from 5,012 to 1,282 lines." >}}

Of the 4,919 lines I dropped, 1,189 came from cutting speculative v1 scope, where 1,199 lines of integrations became 10 lines of explicit error guards.
The rest came from replacing the parallel runner, the custom I/O module, and the mapspec and run-info plumbing.
That took the core engine from 5,012 to 1,282 net production lines, 74% smaller.

## Flattening the map, not just the data

Both versions store ragged data the same way.
CSR keeps uneven rows in one flat `values` array plus an `offsets` array.
In the example above, `offsets` is `[0, 2, 2, 5]`.
Row `i` is just `values[offsets[i]:offsets[i + 1]]`.
The repeated `2` is the empty document: its row starts and ends at the same spot, so it needs no padding cell.

The difference is what happens next.
The first agent flattened the data and then built a whole new runner to walk it.
The shipped version also flattens the map.
[`MapSpec.lowered`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_mapspec.py#L277) rewrites each `j*` mapspec onto an ordinary 1-D coordinate over the flat values.
The existing runner then sees plain 1-D maps it already knows how to run.

{{< plot name="csrLowering" caption="Three uneven rows pack into one flat values array plus offsets [0, 2, 2, 5]. MapSpec.lowered turns chunks[i, j*] into a regular 1-D map over the five flat values, so the existing runner, storage backends, and schedulers run it unchanged." >}}

The runner change is 21 net lines in `_run.py` across three hooks ([`wrap_inputs`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run.py#L732), [`prepare_producer`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run.py#L1367), and [`finish_ragged`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run.py#L2011)).
Those hooks call a 256-line [adapter](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run_ragged.py#L37).
I didn't touch any of the five storage backends or either eager scheduler.
Across six measured workloads, ragged pipelines take 0.84x to 1.08x the time of equivalent rectangular ones.
CodSpeed flagged no regressions, and small-map startup on regular pipelines moved by just 1.7 µs per call.
The patch also has 100% line and branch coverage.[^bench]

After all tests and code reviews passed, I ran a separate public-API critique with two other models, and it made me hide two internal constructors and make some arguments keyword-only.
Its best catch was in `update_mapspec_axes`, where renaming an axis could silently turn a ragged axis into a regular one.
Now it validates every mapspec before changing anything, and all of this landed before I tagged `v0.94.0`.[^api]

## What I left out of v1

The first version leaves out ragged outputs with `xarray`, Slurm, and Adaptive, plus `RaggedArray` JSON payloads in Pydantic models.
Pydantic itself works fine with nested-list root inputs.
Instead of half-working, the unsupported combinations fail loudly with a `NotImplementedError` or `ValueError`.
I'd rather add them when someone needs them than carry 1,199 speculative lines from day one.

This feature took over two years because every attempt felt too expensive to delete and too ugly to merge.
This weekend, throwing away working code cost me one evening, and it got me a design I actually want to maintain.
If you have uneven data, run `pip install pipefunc==0.94.0` and check the [release](https://github.com/pipefunc/pipefunc/releases/tag/v0.94.0) and the [ragged arrays docs](https://pipefunc.readthedocs.io/en/latest/concepts/ragged-arrays/).

[^672]: Draft PR [#672](https://github.com/pipefunc/pipefunc/pull/672), opened 2025-03-05: 2 commits, 4 files, +81 net production lines.
    It added a 72-line `_irregular.py` storage class and widened index types in `_run.py` and the Slurm executor.

[^720]: PR [#720](https://github.com/pipefunc/pipefunc/pull/720), from 2025-04-10 to its last commit on 2025-10-02: 104 commits, 13 production files, +580 net production lines, plus 2,334 test lines and 448 docs lines.
    It padded with `np.ma.MaskedArray` and `np.ma.masked` across `_storage_array/_base.py`, `_dict.py`, `_file.py`, `_zarr.py`, `_run.py`, `_pipefunc.py`, and `xarray.py`.

[^1010]: Draft PR [#1010](https://github.com/pipefunc/pipefunc/pull/1010), opened 2026-12-04 21:42 PST: 17 commits, 24 production files, +6,605/-394 production lines, plus 6,164 test lines and 367 docs lines.
    It also changed `_storage_array/_zarr.py`, `_run_eager.py`, `_pipefunc.py`, and the Slurm executor, and added +870 net lines to `xarray.py`.

[^spike]: Spike PR [#1011](https://github.com/pipefunc/pipefunc/pull/1011), opened 2026-12-05 18:00 PST and closed at 18:16 PST.
    It hit 221 net runner lines (`_run.py` plus `_run_ragged.py`) and 795 net production lines overall, with CodSpeed 6/6 untouched and all 10 CI jobs from Python 3.11 to 3.14t green.

[^prereq]: PR [#1012](https://github.com/pipefunc/pipefunc/pull/1012) added lazy Zarr initialization (+64 net production lines, `e5b191d`), and PR [#1013](https://github.com/pipefunc/pipefunc/pull/1013) fixed four small map-runner bugs (+32, `875617b`).
    Both merged on 2026-12-06.

[^final]: PR [#1014](https://github.com/pipefunc/pipefunc/pull/1014), opened 2026-12-06 01:28 PST and merged at 20:06 PST as [`5eff75fb69244372471c8fc1a3216db6c7c0e6e1`](https://github.com/pipefunc/pipefunc/commit/5eff75fb69244372471c8fc1a3216db6c7c0e6e1).
    It has 25 commits, 18 production files (+1,375/-83), 3,154 test lines, and 154 docs lines, with 20/20 CI jobs green and 1,722 tests passed.
    The array types live in [`_ragged.py`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_ragged.py#L28).
    Including the two prerequisite fixes, the whole feature is 1,388 net production lines.

[^bench]: Measured on an M2 MacBook with Python 3.14 at about 10k elements (1,000 parents with about 10 items each), ragged vs rectangular: `prod -> cons -> red` 119.1 vs 135.8 ms (0.88x), `prod -> join` 125.2 vs 119.4 ms (1.05x), a second consumer on flat CSR 91.3 vs 84.8 ms (1.08x), broadcast 98.0 vs 106.3 ms (0.92x), `file_array` with 200 parents 398.6 vs 476.9 ms (0.84x), and `ThreadPoolExecutor(8)` 121.2 vs 122.6 ms (0.99x).
    On regular pipelines, small-map startup rose 1.33% (+1.7 µs per call) and building a 300-function `Pipeline` rose 0.15% (paired medians).
    Codecov reported 100.00% line and branch coverage on the patch: 878/878 executed lines, 0 missing branches, and no `# pragma: no cover`.

[^api]: The reviewers were Claude Opus 5.5 and GPT-6.2 Astra, after the code had already passed all tests and code reviews.
    Based on their review, I made `_from_rows` and `_layout` private, made `lengths=` and `parent_ndim=` keyword-only, and added `RaggedArray.iter_rows()` for flat C-order iteration at any `parent_ndim`.
    Plain `iter(arr)` on multi-parent arrays now raises `NotImplementedError`, matching `len()` and `__getitem__`.
    `update_mapspec_axes` now preserves whether each axis is ragged or regular, and it's atomic on error.
    The fixes landed in commits `470acea` and `1fc5179` of PR #1014.

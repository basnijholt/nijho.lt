---
title: "Solving my unsolved problems"
subtitle: "Frontier models are clearing my backlog of unsolved problems, from a 2014 physics question to a Rust backend for Adaptive and ragged arrays in pipefunc"
summary: "For years, I carried a few problems I couldn't solve. Now AI is clearing them: a 2014 tethered-bead physics problem in two minutes, a Rust triangulation backend for Adaptive almost in one shot, and ragged arrays in pipefunc, where five frontier models in one MindRoom thread found the architecture I had missed for two years. The shipped design lowers ragged maps onto the existing 1-D runner without touching any storage backend or scheduler."
date: 2026-12-07
draft: true
featured: false
authors:
  - admin
tags:
  - ai
  - agents
  - mindroom
  - python
  - software-design
  - open-source
categories:
  - Software Development
  - AI
  - level:intermediate
---

For years, I carried a few problems I couldn't solve.
They were hard for me, and time was short.
Lately, they've started to fall.

Maybe that's no surprise.
In November, Anthropic mathematician Levent Alpöge announced a formally verified proof of the Riemann hypothesis.
The [Clay Mathematics Institute](https://www.claymath.org/news/millennium-prize-problems-update/) called the announcement historic,
while noting the path to rigorous human understanding will be arduous ([Nature](https://www.nature.com/articles/d41586-026-03812-7)).
Days ago, OpenAI posted a [preprint](https://github.com/openai/math) claiming an internal model disproved the smooth 4D Poincaré conjecture,
though topologists are still checking the work ([Nature](https://www.nature.com/articles/d41586-026-03994-0)).
When AI labs announce results on problems of that caliber,
it's less surprising that mine are yielding too,
even though they're tiny next to a Millennium Problem.

The oldest dates from November 2014, my internship in [William Shih's lab](https://wyss.harvard.edu/team/core-faculty/william-shih/) at Harvard's Wyss Institute.
I tried to analytically model how a tethered bead pulled upward moves and rotates.
I [asked about it](https://physics.stackexchange.com/questions/144635/langevin-equations-in-translational-and-rotational-direction) on Physics Stack Exchange, and the [follow-up](https://physics.stackexchange.com/questions/145065/torque-angular-velocity-keeping-track-of-the-rotation-of-a-sphere) still has zero answers.
With a physics bachelor's, I never cracked it.
A few months ago, I handed it to an AI agent, and it solved the full thing in two minutes.

The second was in [Adaptive]({{< ref "/post/advent-of-open-source/16-adaptive" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/python-adaptive/adaptive)), my library for adaptively sampling functions.
Since December 2018, I'd wanted a fast native backend for the N-dimensional triangulation in `LearnerND` ([issue #59](https://github.com/python-adaptive/adaptive/issues/59)).
A C-extension draft from December 2019 [stalled](https://github.com/python-adaptive/adaptive/pull/243).
In April 2026, AI let me convert the triangulation algorithms almost in one shot
into [`adaptive-triangulation`](https://github.com/python-adaptive/adaptive-triangulation), a clean PyO3 Rust crate.
It shipped as an optional backend in Adaptive `v1.5`,
30 to 300x faster standalone and 3.3x faster end-to-end in `LearnerND`.[^adaptive]
But porting a known algorithm to Rust was mostly an implementation problem.

The third was an architecture problem, and it didn't fall to a two-minute prompt or a one-shot rewrite.
Since November 2024, I've known exactly what ragged, or variable-length, arrays should look like
in [pipefunc]({{< ref "/post/advent-of-open-source/20-pipefunc" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/pipefunc/pipefunc), [docs](https://pipefunc.readthedocs.io/en/latest/concepts/ragged-arrays/)), my library for building function pipelines in Python.
But I never found an architecture I wanted to maintain.
This past weekend, it shipped in pipefunc `v0.94.0`, closing the [original issue](https://github.com/pipefunc/pipefunc/issues/443).
It took five frontier models from Anthropic, OpenAI, and Google,
coordinated by one orchestrator in [MindRoom]({{< ref "/post/mindroom" >}}) while I steered.

{{% callout note %}}
**TL;DR:** AI is finally clearing problems I left unsolved for years,
from a 2014 physics question to my own open-source libraries.
For ragged arrays in pipefunc, the hard part was architecture,
and it took five frontier models collaborating in one MindRoom thread.
The result {{< tooltip text="Rewrites them into a simpler form that the existing code already knows how to run." >}}lowers{{< /tooltip >}} ragged maps onto the existing 1-D runner without touching any storage backend or scheduler.
{{% /callout %}}

{{< toc >}}

## The UX I wanted, and why it stayed stuck

Each pipefunc function can carry a {{< tooltip text="A short string like x[i] -> y[i] that says which input elements map to which output elements, so the library can loop and parallelize for you." >}}mapspec{{< /tooltip >}} that says how to loop over its inputs.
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

<div class="rg-explorer" role="region" aria-label="Interactive ragged array explorer">
  <noscript><p>Enable JavaScript to interact with the ragged array explorer (comparing CSR <code>values</code> and <code>offsets</code> against padded <code>MaskedArray</code> storage).</p></noscript>
</div>

The `j*` marks an axis whose length can differ per row.
Click a row, chunk, or offset above, search across chunks, or edit the documents.
Flip to `Padded (MaskedArray)` to see the slots my old approach wasted.
Every mapped output in pipefunc lives in a rectangular array,
and the storage backends and schedulers all assume that shape.

In March 2025, I sketched a separate storage class for irregular outputs.[^672]
It added a second storage hierarchy, so it stayed a draft.
In April, a second PR padded rows up to a hardcoded maximum length with a {{< tooltip text="A NumPy array with a mask that marks which entries are missing, used here to hide the padding cells." >}}<code>MaskedArray</code>{{< /tooltip >}}.
The user with the chunking problem [pointed out](https://github.com/pipefunc/pipefunc/issues/718#issuecomment-2796900229) that they didn't know the maximum chunk count in advance.
Hours later, I fed my notes and the whole codebase to {{< tooltip text="An earlier Google model, released in 2025." >}}Gemini 2.5{{< /tooltip >}}.
[Its diagnosis](https://github.com/pipefunc/pipefunc/issues/718#issuecomment-2797538166) was that a real fix would require `pipefunc.map` itself to become aware of irregularity.
I kept at that PR on and off until October 2025, across 104 commits and an extension PR.[^720]
The padding leaked into three storage backends, the runner, and the `xarray` conversion.
Neither my limited time nor the models I used back then got me to a clean design.

## Making five frontier models collaborate

On Friday, December 4, I handed the problem to one MindRoom thread, using my [multi-model workflow]({{< ref "/post/orchestrating-orchestrators" >}}).
The orchestrator ran on {{< tooltip text="Google's frontier reasoning model." >}}Gemini 4 Neon{{< /tooltip >}}.
Over the weekend it made 116 sub-agent runs across five models,
each a short, role-scoped task with fresh context rather than one giant conversation.[^runs]

{{< plot name="modelWorkflow" caption="One orchestrator, four stages (design debate, first pass, cold audit and rebuild, reviews), and three gates where I stepped in." >}}

First, {{< tooltip text="Anthropic's frontier reasoning model." >}}Claude Fable 5.2{{< /tooltip >}} and {{< tooltip text="OpenAI's frontier reasoning model." >}}GPT-6.2 Astra{{< /tooltip >}} read `main` and my old branch in parallel.
Fable ran at {{< tooltip text="An extra-high reasoning-effort setting, where the model thinks longer before answering." >}}<code>xhigh</code>{{< /tooltip >}}, and Astra at its default high effort.
Both converged on {{< tooltip text="Compressed Sparse Row: all rows packed into one flat values array, plus an offsets array that marks where each row starts and ends." >}}CSR{{< /tooltip >}}: a flat `values` array plus `offsets`, so storage stays rectangular.
They split on the UX.
Fable backed `j*` mapspecs, and Astra preferred explicit `explode` and `regroup` helpers.
Agreement across two labs validated the storage.
Their split pinpointed the one call only the maintainer should make.
I knew which UX I wanted, so I picked `j*`.

Neon at `xhigh` then built the full feature as a draft PR.
{{< tooltip text="OpenAI's fast coding and review model." >}}GPT-6.2 Sol{{< /tooltip >}}, {{< tooltip text="Anthropic's flagship coding and review model." >}}Claude Opus 5.5{{< /tooltip >}}, and Astra reviewed it.[^1010]
It was over 13,000 lines, and all 1,771 tests passed.
But it also built a 1,763-line second runner and 1,199 lines of speculative integrations.
I didn't want to maintain that, so I sent the models back to the drawing board.

The orchestrator then brought Fable in cold, again at `xhigh`, to audit it.
Cold mattered: with no sunk context from writing that code, Fable had nothing to defend.
It found four sources of bloat, including the duplicate runner.[^audit]
Instead of just arguing, it wrote and ran a 405-line working prototype.
That was the hinge of the weekend.
A debate can go in circles, but running code settles it.

## Flattening the map, not just the data

The first pass flattened the data, then built a new runner to walk it.
Fable's prototype flattened the map too.
[`MapSpec.lowered`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_mapspec.py#L277) rewrites ragged mapspecs into regular ones the existing runner already knows.
The producer `doc[i] -> chunks[i, j*]` lowers to `doc[i] -> chunks[i]` and packs its outputs into CSR.
The consumer `chunks[i, j*] -> scores[i, j*]` lowers to `chunks[j] -> scores[j]`.
That's a plain 1-D map, so the existing runner handles the parallel work.

{{< plot name="mapLowering" caption="After MapSpec.lowered, the producer runs once per document, the consumer maps over flat chunks, and the reducer slices by offsets. No second runner, no storage or scheduler changes." >}}

Neon first tested it in a throwaway spike with two hard budgets:
at most 600 runner lines and no regression in {{< tooltip text="A service that runs benchmarks in CI on every pull request and flags performance regressions." >}}CodSpeed{{< /tooltip >}}.
It came in at 221 runner lines with CodSpeed untouched, and I closed it after 16 minutes.[^spike]
Sol at `xhigh` peeled off two small bugfixes as standalone PRs.[^prereq]
I also cut speculative v1 scope (`xarray`, Slurm, Adaptive, and `RaggedArray` JSON in Pydantic),
which now fails loudly instead of half-working.
Then Neon built the real PR from Fable's plan.[^final]

{{< plot name="locComparison" caption="Net production lines: first pass (#1010, 6,211) vs merged rebuild (#1014, 1,292). The core engine shrank from 5,012 to 1,282." >}}

The runner change is 21 net lines in `_run.py` across three hooks ([`wrap_inputs`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run.py#L732), [`prepare_producer`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run.py#L1367), and [`finish_ragged`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run.py#L2011)).
Those hooks call a 256-line [adapter](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run_ragged.py#L37).
Zero lines changed across all five storage backends and both eager schedulers.
Across six workloads, ragged pipelines take 0.84x to 1.08x the time of rectangular ones.
Small-map startup on regular pipelines rose by 1.7 µs per call.
The patch has 100% line and branch coverage.[^bench]

## Correctness review vs. UX review

Sol reviewed the diff first, then Opus and Astra checked correctness.
A fresh, blind Astra pass caught two subtle bugs.
Neon fixed both by deleting 45 lines of bookkeeping and adding 8 lines at the root causes.[^bugs]

Once everything passed, I asked whether anyone had challenged the public API.
Code reviewers check whether code matches its design, not whether a user will enjoy calling it.
So Opus and Astra ran a separate UX pass.
Astra reversed its earlier `explode` and `regroup` stance and endorsed `j*`.
Neon then hid two internal helpers, made two arguments keyword-only, and added `iter_rows()`.
The UX review's best catch: renaming an axis with `update_mapspec_axes`
could silently strip the `*`, turning a ragged axis regular.[^api]

## What changed

My earlier attempts weren't short on code.
Every past design tried to teach the engine about ragged shapes.
That goes for #672, #720, Gemini 2.5's diagnosis, and the first pass from #1010.
The shipped design teaches it far less by lowering ragged maps onto regular ones.
Today's frontier models found that once each had a distinct role.
Independent reads, a cold audit with running code, hard budgets,
and a separate UX pass each checked a different angle.
I didn't need a model to invent `j*`.
I brought two years of UX clarity and stepped in at three gates:
picking `j*`, rejecting the first pass, and asking for a UX review.

The bead problem waited twelve years, Adaptive's Rust backend over seven, and ragged arrays two.
My backlog of unsolved problems isn't stuck anymore.

Try `pip install pipefunc==0.94.0`, and see the [release](https://github.com/pipefunc/pipefunc/releases/tag/v0.94.0) and the [ragged arrays docs](https://pipefunc.readthedocs.io/en/latest/concepts/ragged-arrays/).

[^adaptive]: [`adaptive-triangulation`](https://github.com/python-adaptive/adaptive-triangulation) is about 4,165 lines of Rust across five files.
    It landed in Adaptive through PR [#493](https://github.com/python-adaptive/adaptive/pull/493) and PR [#499](https://github.com/python-adaptive/adaptive/pull/499).

[^672]: Draft PR [#672](https://github.com/pipefunc/pipefunc/pull/672), opened 2025-03-05: 2 commits, 4 files, +81 net production lines.
    It added a 72-line `_irregular.py` storage class and widened index types in `_run.py` and the Slurm executor.

[^720]: PR [#720](https://github.com/pipefunc/pipefunc/pull/720), from 2025-04-10 to its last commit on 2025-10-02: 104 commits, 13 production files, +580 net production lines, plus 2,334 test lines and 448 docs lines.
    It padded with `np.ma.MaskedArray` and `np.ma.masked`.
    PR [#881](https://github.com/pipefunc/pipefunc/pull/881) (31 commits, +1,299/-155) merged into its branch on 2025-09-24.

[^runs]: Completed sub-agent runs: 33 Gemini 4 Neon at `xhigh`, 28 Claude Opus 5.5, 26 GPT-6.2 Astra, 19 GPT-6.2 Sol at `xhigh`, 7 more Sol, and 3 Claude Fable 5.2 at `xhigh`.

[^1010]: Draft PR [#1010](https://github.com/pipefunc/pipefunc/pull/1010), opened 2026-12-04 21:42 PST: +13,136/-394 lines across 29 files, reviewed by GPT-6.2 Sol at `xhigh`, Claude Opus 5.5, and GPT-6.2 Astra.
    That's 6,211 net production lines across 24 files, 6,164 test lines, and 367 docs lines, including a 267-line custom I/O module.

[^audit]: A staging directory with a custom cache, a parallel runner duplicating `_run.py`, an exotic corner-case matrix, and speculative `xarray`, Pydantic, Slurm, and Adaptive integrations.

[^spike]: Spike PR [#1011](https://github.com/pipefunc/pipefunc/pull/1011), opened 2026-12-05 18:00 PST and closed at 18:16 PST.
    It hit 221 runner lines and 795 net production lines overall, with CodSpeed 6/6 untouched and all 10 CI jobs from Python 3.11 to 3.14t green.

[^prereq]: PR [#1012](https://github.com/pipefunc/pipefunc/pull/1012) added lazy Zarr initialization (+64 net production lines, `e5b191d`).
    PR [#1013](https://github.com/pipefunc/pipefunc/pull/1013) fixed four small map-runner bugs (+32, `875617b`).
    Opus and Astra approved both, and both merged on 2026-12-06.

[^final]: PR [#1014](https://github.com/pipefunc/pipefunc/pull/1014), opened 2026-12-06 01:28 PST and merged at 20:06 PST as [`5eff75fb69244372471c8fc1a3216db6c7c0e6e1`](https://github.com/pipefunc/pipefunc/commit/5eff75fb69244372471c8fc1a3216db6c7c0e6e1).
    It has 25 commits, 18 production files (+1,375/-83), 3,154 test lines, and 154 docs lines, with 20/20 CI jobs green and 1,722 tests passed.
    The array types live in [`_ragged.py`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_ragged.py#L28).
    Including the two prerequisite fixes, the feature is 1,388 net production lines.

[^bench]: Measured on an M2 with Python 3.14 at about 10k elements (1,000 parents with about 10 items each), ragged vs rectangular: `prod -> cons -> red` 119.1 vs 135.8 ms (0.88x), `prod -> join` 125.2 vs 119.4 ms (1.05x), a second consumer on flat CSR 91.3 vs 84.8 ms (1.08x), broadcast 98.0 vs 106.3 ms (0.92x), `file_array` with 200 parents 398.6 vs 476.9 ms (0.84x), and `ThreadPoolExecutor(8)` 121.2 vs 122.6 ms (0.99x).
    On regular pipelines, small-map startup rose 1.33% (+1.7 µs per call) and a 300-function `Pipeline` rose 0.15%.
    Codecov reported 100.00% patch line and branch coverage: 878/878 executed lines, 0 missing branches, and no `# pragma: no cover`.

[^bugs]: If a parallel sibling task failed before the layout `.npz` file was written, loading a completed producer from disk failed.
    pipefunc now rebuilds the producer from its saved per-row files, which deleted 45 lines of sync-only bookkeeping.
    The second bug was a NumPy-in-dict `RaggedArray.__eq__` issue.
    The fixes are in commits `9e1a6d4` and `fcf82f2`.

[^api]: Neon made `_from_rows` and `_layout` private, made `lengths=` and `parent_ndim=` keyword-only, and added `RaggedArray.iter_rows()`.
    Plain `iter(arr)` on multi-parent arrays now raises `NotImplementedError`, matching `len()` and `__getitem__`.
    `update_mapspec_axes` now preserves whether each axis is ragged or regular, and it's atomic on error.
    The fixes landed in commits `470acea` and `1fc5179`.

<script type="module" src="ragged-explorer.js"></script>

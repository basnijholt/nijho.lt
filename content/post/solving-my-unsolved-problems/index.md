---
title: "Solving my unsolved problems"
subtitle: "How one orchestrator and minimal models from three labs cleared my backlog of unsolved problems, and why I turned that pattern into a durable MindRoom workflow"
summary: "For years, I carried a few problems I couldn't solve. A 2014 physics problem fell in two minutes and a Rust backend for Adaptive almost in one shot. Ragged arrays in pipefunc were an architecture problem, and it took one MindRoom orchestrator dispatching minimal, fresh-context models from Anthropic, OpenAI, and Google. After that pattern worked repeatedly by hand, I saved it as a durable Python workflow. pipefunc v0.94.0 is the proof."
date: 2026-12-07
draft: false
featured: false
image:
  caption: "Solving my unsolved problems: clearing a multi-year backlog with one orchestrator, minimal models from Anthropic, OpenAI, and Google, and a durable MindRoom workflow in Python"
  focal_point: ""
  preview_only: true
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
I tried to analytically model how a {{< tooltip text="A microscopic bead anchored to a surface by a single molecule, such as a strand of DNA, and pulled upward with optical or magnetic tweezers to measure tiny forces in single-molecule biophysics." >}}tethered bead{{< /tooltip >}} pulled upward moves and rotates.
My [question on Physics Stack Exchange](https://physics.stackexchange.com/questions/145065/torque-angular-velocity-keeping-track-of-the-rotation-of-a-sphere) still has zero answers twelve years later.
At the time I was just a physics bachelor's student, and I never cracked it.
A few months ago, I handed it to an AI agent, and it solved the full thing in two minutes.

The second was in [Adaptive]({{< ref "/post/advent-of-open-source/16-adaptive" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/python-adaptive/adaptive)), my library for adaptively sampling functions.
Since December 2018, I'd wanted a fast native backend for the N-dimensional triangulation in {{< tooltip text="Adaptive's learner for functions of many variables, built on a triangulation of the sampled points." >}}<code>LearnerND</code>{{< /tooltip >}} ([issue #59](https://github.com/python-adaptive/adaptive/issues/59)).
A [December 2019 C-extension PR](https://github.com/python-adaptive/adaptive/pull/243) only targeted a few small functions, not the whole algorithm.
In April 2026, AI let me convert the triangulation algorithms almost in one shot
into [`adaptive-triangulation`](https://github.com/python-adaptive/adaptive-triangulation), a clean {{< tooltip text="A library for writing Python extensions in Rust." >}}PyO3{{< /tooltip >}} Rust crate.
It shipped as an optional backend in Adaptive `v1.5`,
30 to 300x faster standalone and 3.3x faster end-to-end in `LearnerND`.[^adaptive]
But porting a known algorithm to Rust was mostly an implementation problem.

{{< figure src="learnernd-sphere.gif" width="400" caption="Adaptive's `LearnerND` sampling a 3D spherical shell with 5,000 points, cut away to show the cross-section. It packs points densely along the shell while leaving the flat exterior sparse." alt="Animated 3D cutaway point cloud from Adaptive's LearnerND showing 5,000 adaptively sampled points. Points pack densely in yellow and green along a thin spherical shell while the surrounding flat 3D volume stays sparsely sampled in dark purple." >}}

The third was an architecture problem, and it didn't fall to a two-minute prompt or a one-shot rewrite.
Since November 2024, I've known exactly what ragged, or variable-length, arrays should look like
in [pipefunc]({{< ref "/post/advent-of-open-source/20-pipefunc" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/pipefunc/pipefunc), [docs](https://pipefunc.readthedocs.io/en/latest/concepts/ragged-arrays/)), my library for building function pipelines in Python.
But I never found an architecture I wanted to maintain.
This past weekend, it shipped in pipefunc `v0.94.0`, closing the [original issue](https://github.com/pipefunc/pipefunc/issues/443).
It took five frontier models from Anthropic, OpenAI, and Google,
coordinated by one orchestrator in [MindRoom]({{< ref "/post/mindroom" >}}) while I steered.

{{% callout note %}}
**TL;DR:** AI is finally clearing problems I left unsolved for years.
The hardest, ragged arrays in pipefunc, needed architecture, not just code.
It fell to one context-rich orchestrator dispatching minimal sub-agents from three labs.
Once that pattern had worked by hand,
I saved it as a durable Python workflow in MindRoom, the same way I make skills.
pipefunc `v0.94.0` is the proof.
{{% /callout %}}

{{< toc >}}

## The problem in 30 seconds

{{% callout note %}}
Feel free to skip this section if you don't care about the Python details.
It's just quick context for the case study below, not essential to the story.
Jump straight to [One orchestrator, many minimal models](#one-orchestrator-many-minimal-models).
{{% /callout %}}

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

The `j*` marks an axis whose length varies per row: two chunks, none, and three.
Every mapped output in pipefunc lives in a rectangular array,
and every storage backend and scheduler assumes that shape.

In March 2025, I sketched a separate storage class for irregular outputs, which stayed a draft.[^672]
In April, a second PR padded rows to a hardcoded maximum with a {{< tooltip text="A NumPy array with a mask that marks which entries are missing, used here to hide the padding cells." >}}<code>MaskedArray</code>{{< /tooltip >}}.[^720]
The user with the chunking problem [pointed out](https://github.com/pipefunc/pipefunc/issues/718#issuecomment-2796900229) that they didn't know the maximum in advance.
Hours later, I fed my notes and the whole codebase to {{< tooltip text="An earlier Google model, released in 2025." >}}Gemini 2.5{{< /tooltip >}}.
[Its diagnosis](https://github.com/pipefunc/pipefunc/issues/718#issuecomment-2797538166) was that `pipefunc.map` itself would have to become aware of irregularity.
I kept at that PR on and off until October 2025, across 104 commits.
Neither my limited time nor the 2025 models found a clean architecture.

## One orchestrator, many minimal models

This is the sequel to [I used to orchestrate agents. Now I orchestrate orchestrators]({{< ref "/post/orchestrating-orchestrators" >}}).
Every MindRoom thread has one parent orchestrator, here running on {{< tooltip text="Google's frontier reasoning model." >}}Gemini 4 Neon{{< /tooltip >}}.
It holds the context: my {{< tooltip text="A file of standing instructions that an agent reads at the start of every session." >}}<code>AGENTS.md</code>{{< /tooltip >}}, {{< tooltip text="Written procedures an agent loads when a task needs them." >}}skills{{< /tooltip >}}, memories, the git workflow, and the conversation with me.

It doesn't cram a whole feature into one giant conversation.
It dispatches bounded jobs to fresh, minimal sub-agents, picking the model per role.
From Anthropic, {{< tooltip text="Anthropic's frontier reasoning model." >}}Claude Fable 5.2{{< /tooltip >}} and {{< tooltip text="Anthropic's flagship coding and review model." >}}Claude Opus 5.5{{< /tooltip >}}.
From OpenAI, {{< tooltip text="OpenAI's frontier reasoning model." >}}GPT-6.2 Astra{{< /tooltip >}} and {{< tooltip text="OpenAI's fast coding and review model." >}}GPT-6.2 Sol{{< /tooltip >}}.
From Google, Gemini 4 Neon again.

Three things make this work on hard architecture problems:

1. **Fresh context removes sunk cost.** A model auditing code it never wrote has nothing to defend.
2. **Different labs have different blind spots.** Their disagreements are informative.
3. **Minimal mode keeps the overhead low.** In my [native harness tests]({{< ref "/post/native-harness-tools" >}}), a minimal agent with one shell tool used 58 to 76% fewer tokens, with pass rates within a few runs of the standard agent.

When needed, agents can also message each other directly or hand work to another thread, while I stay in one.

{{< plot name="orchestratorHub" caption="One context-rich orchestrator per thread dispatches bounded jobs to minimal, fresh-context sub-agents from Anthropic, OpenAI, and Google, and only comes to me at decision points." >}}

## From ad-hoc orchestration to durable workflows

Once an orchestration pattern works reliably by hand, MindRoom lets me turn it into a [durable workflow](https://docs.mindroom.chat/tools/workflows/):
a plain Python script that wires sub-agent calls, shell steps, and human check-ins together in code.

Turning a pattern into a workflow follows the same philosophy as making a skill.
As I wrote in [How to start with AI]({{< ref "/post/how-to-start-with-ai" >}}):
"You only know what to put in it after you've repeated it."
I never design a workflow up front in the abstract.
I do the thing by hand with my agent several times, guided only by `AGENTS.md` and my skills,
until the pattern settles and I know what actually works.
Only then do I save it as Python code.

Why Python instead of more instructions in `AGENTS.md`?
If you use Claude Code or Codex, you've probably felt this.
Instructions in `AGENTS.md` or `CLAUDE.md` are still just suggestions to the model.
Over a long session and a few {{< tooltip text="When a conversation gets too long, older turns are summarized to free up room in the model's context window." >}}context compactions{{< /tooltip >}}, they drift.
The agent skips a review stage, forgets to run a check, or blurs two roles.
In a short Python script, the structure is real code.
What runs in parallel, what waits for a structured answer,
when to stop and ask me, and how much it may spend are enforced instead of hoped for.

If you know Claude Code's [dynamic workflows](https://code.claude.com/docs/en/workflows), the idea is similar.
There, a sandboxed JavaScript script orchestrates Claude subagents.
MindRoom's durable workflows are far more general, because they're full Python.
That allows any agent graph: any {{< tooltip text="Directed acyclic graph: a network of steps that flows forward without loops, where branches can split apart and merge back together." >}}DAG{{< /tooltip >}}, diamond-shaped fan-out and fan-in, or review loops.
Agents can message each other directly, and small workflows call each other like functions.
My design workflow, for example, simply calls an implement-and-review workflow at the end.
One graph can mix any models you have configured, across cloud providers and local models on your own hardware.
And it all runs inside MindRoom's harness, with tool approvals, pauses to ask me for input, and hard spend limits.

It's also fully durable.
Every model call and shell step is saved as it finishes.
If a model times out, something crashes, or the server restarts halfway through an hour-long run,
resuming skips the finished steps and picks up right where it stopped.
Nothing gets redone, and I don't burn the same tokens twice.
In Claude Code, by contrast, exiting your session stops a run until you relaunch it.

{{< plot name="workflowDag" caption="My saved design workflow: parallel design reads, a synthesis that asks me only if a decision remains, implementation, and staged cross-lab review. Finished steps are reused on resume." >}}

Here's a simplified sketch of it:

```python
"""Design, implement, and review a feature with models from three labs."""
from mindroom.workflow import agent, ask_user, foreach, phase, run

DESIGN = {"type": "object", "required": ["verdict", "minimal_design", "risks"]}
CONSENSUS = {"type": "object", "required": ["spec", "decision_question"]}

def main(args):
    phase("Design consult")
    advisors = foreach(
        ["astra@xhigh", "gemini4_neon@xhigh", "opus"],
        lambda model: agent(args["brief"], model=model, minimal=True, schema=DESIGN),
    )

    phase("Synthesize")
    consensus = agent(
        f"Synthesize consensus from:\n{advisors}",
        model="gemini4_neon@high",
        minimal=True,
        schema=CONSENSUS,
    )
    if consensus["decision_question"]:
        consensus["spec"] += "\n" + ask_user(consensus["decision_question"])

    phase("Implement and review")
    return run("implement_and_review", args={"spec": consensus["spec"]})
```

### Why GPT-6.2 Sol always reviews first

Inside that implement-and-review stage, GPT-6.2 Sol always reviews the diff before Opus or Astra ever see it.
The reason is simple: cost.
In my own logs, a fresh review of a full diff by GPT-6.2 Sol at its default `high` effort
has a median cost of $0.39.
The same review costs $1.13 with Claude Opus 5.5 and $1.76 with GPT-6.2 Astra.
With Astra at {{< tooltip text="An extra-high reasoning-effort setting, where the model thinks longer before answering." >}}<code>xhigh</code>{{< /tooltip >}}, it's $4.34, 11x more.

{{< plot name="reviewCostByModel" caption="Median API cost of a fresh full-diff code review across 8,010 MindRoom sub-agent runs (Nov 16 to Dec 7, 2026). Default reasoning effort is high unless noted." >}}

So Sol reviews first, and I only escalate to Opus and Astra once Sol fully approves.
There's no point paying $2 to $4 for a heavyweight model to catch an obvious bug or a missing test
that a $0.39 model would have caught just as well.
When Sol goes first, it requests changes 68% of the time (219 of 320 threads).
By the time Opus and Astra see the diff, they're much more likely to approve on the first pass.
Opus's first-pass approval rate rises from 71% to 85%, and Astra's from 30% to 37%.[^review-cost]

Putting Sol in front does make any single review cycle longer, since Opus and Astra wait for Sol to approve first.
In practice, I barely feel that latency.
As I explained in [my previous post]({{< ref "/post/orchestrating-orchestrators" >}}), I run many threads in parallel,
and they don't surface back to me until they're done or need more input.
The whole staged loop stays hands-off.

## Inside the pipefunc thread

On Friday, December 4, I handed ragged arrays to one MindRoom thread.
Over the weekend, the orchestrator made 116 sub-agent runs across five models, and I stepped in at three gates.[^runs]

**Gate 1, the design debate.**
Fable 5.2 and Astra read `main` and my old draft branch in parallel.
Both converged on {{< tooltip text="Compressed Sparse Row: all rows packed into one flat values array, plus an offsets array that marks where each row starts and ends." >}}CSR{{< /tooltip >}}, a flat `values` array plus `offsets`, so storage stays rectangular.
They split on the UX: Fable backed marking variable-length axes directly in the pipeline spec (`j*`),
while Astra preferred explicit `explode` and `regroup` helpers.
Agreement across two labs validated the storage, and their split pinpointed the one call only the maintainer should make.
I knew which UX I wanted, so I picked `j*`.

**Gate 2, rejecting working bloat.**
Neon built the full feature as a draft PR, reviewed by Sol, Opus, and Astra.[^1010]
It was over 13,000 lines, and all 1,771 tests passed.
It also added a second runner and speculative integrations I didn't want to maintain, so I rejected it.
The orchestrator brought Fable in cold, with zero sunk cost.
It pinpointed the bloat[^audit] and prototyped a cleaner idea: flatten the map, not just the data.
A quick throwaway spike proved the idea held up.[^spike]
I cut the speculative v1 scope, and Neon rebuilt the PR at 1,292 net production lines,
with zero changes to the storage backends or eager schedulers.[^final]

**Gate 3, correctness review vs. UX review.**
Sol reviewed the diff first, then Opus and Astra checked correctness.
A fresh, blind Astra pass caught two edge-case bugs whose fix simplified the code instead of adding to it.[^bugs]
Then I asked whether anyone had challenged the public API.
Code reviewers check whether code matches its design, not whether a user will enjoy calling it.
So Opus and Astra ran a separate UX pass, where Astra reversed its earlier stance to endorse `j*`,
and together they caught an API inconsistency and tightened the public surface.[^api]

{{< plot name="modelWorkflow" caption="One orchestrator, four stages (design debate, first pass, cold audit and rebuild, reviews), and three gates where I stepped in." >}}

<details>
<summary>Under the hood: how MapSpec.lowered shrank the engine by 74%</summary>

The first pass flattened the data, then built a second runner to walk it.
Fable's prototype flattened the map too.
[`MapSpec.lowered`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_mapspec.py#L277) rewrites ragged mapspecs into regular ones the existing runner already knows.
The producer `doc[i] -> chunks[i, j*]` lowers to `doc[i] -> chunks[i]` and packs its outputs into CSR.
The consumer `chunks[i, j*] -> scores[i, j*]` lowers to `chunks[j] -> scores[j]`, a plain 1-D map.

{{< plot name="mapLowering" caption="After MapSpec.lowered, the producer runs once per document, the consumer maps over flat chunks, and the reducer slices by offsets. No second runner, no storage or scheduler changes." >}}

The runner change is 21 net lines in `_run.py` across three hooks
([`wrap_inputs`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run.py#L732), [`prepare_producer`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run.py#L1367), and [`finish_ragged`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run.py#L2011)),
plus a 256-line [adapter](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_run_ragged.py#L37).
Across six workloads, ragged pipelines take 0.84x to 1.08x the time of rectangular ones.
Small-map startup on regular pipelines rose by 1.7 µs per call, and the patch has 100% line and branch coverage.[^bench]
Net production code went from 6,211 to 1,292 lines, and the core engine from 5,012 to 1,282.

{{< plot name="locComparison" caption="Net production lines: first pass (#1010, 6,211) vs merged rebuild (#1014, 1,292). The core engine shrank from 5,012 to 1,282." >}}

</details>

## What changed

Every past ragged design tried to teach the engine about ragged shapes.
The shipped one lowers ragged maps onto regular ones the engine already runs.
The way I work changed too.
One context-rich orchestrator with minimal, fresh-context models from three labs cracked what I couldn't alone,
and only after that loop proved itself by hand did it graduate into a durable Python workflow.
The tethered bead waited twelve years, Adaptive's Rust backend over seven, and ragged arrays two.
My backlog of unsolved problems isn't stuck anymore.

Try `pip install pipefunc==0.94.0`, and see the [release](https://github.com/pipefunc/pipefunc/releases/tag/v0.94.0), the [ragged arrays docs](https://pipefunc.readthedocs.io/en/latest/concepts/ragged-arrays/), and the [MindRoom workflows docs](https://docs.mindroom.chat/tools/workflows/).

[^adaptive]: [`adaptive-triangulation`](https://github.com/python-adaptive/adaptive-triangulation) is about 4,165 lines of Rust across five files.
    It landed in Adaptive through PR [#493](https://github.com/python-adaptive/adaptive/pull/493) and PR [#499](https://github.com/python-adaptive/adaptive/pull/499).

[^672]: Draft PR [#672](https://github.com/pipefunc/pipefunc/pull/672), opened 2025-03-05: 2 commits, 4 files, +81 net production lines.
    It added a 72-line `_irregular.py` storage class and widened index types in `_run.py` and the Slurm executor.

[^720]: PR [#720](https://github.com/pipefunc/pipefunc/pull/720), from 2025-04-10 to its last commit on 2025-10-02: 104 commits, 13 production files, +580 net production lines, plus 2,334 test lines and 448 docs lines.
    It padded with `np.ma.MaskedArray` and `np.ma.masked`.
    PR [#881](https://github.com/pipefunc/pipefunc/pull/881) (31 commits, +1,299/-155) merged into its branch on 2025-09-24.

[^review-cost]: From my MindRoom delegation logs: 8,010 completed fresh full-diff code reviews from 2026-11-16 to 2026-12-07, priced at API token rates with prompt caching.
    All runs used `high` effort unless noted.
    Median per review, with mean, interquartile range, and number of runs:
    GPT-6.2 Sol $0.39 ($0.44, $0.21 to $0.60, 1,323), Sol at `xhigh` $0.94 ($0.97, $0.72 to $1.20, 95),
    Claude Opus 5.5 $1.13 ($1.41, $0.64 to $1.88, 2,438), Gemini 4 Neon $1.29 ($1.49, $0.84 to $1.94, 120),
    GPT-6.2 Astra $1.76 ($1.98, $1.06 to $2.63, 3,549), Claude Fable 5.2 $3.68 ($4.11, $2.31 to $4.66, 58),
    and Astra at `xhigh` $4.34 ($4.55, $3.36 to $5.51, 427).
    First-pass approvals without vs with a prior Sol review: Opus 425 of 602 (71%) vs 196 of 231 (85%), and Astra 168 of 564 (30%) vs 94 of 257 (37%).

[^runs]: Completed sub-agent runs: 33 Gemini 4 Neon at `xhigh`, 28 Claude Opus 5.5, 26 GPT-6.2 Astra, 19 GPT-6.2 Sol at `xhigh`, 7 more Sol, and 3 Claude Fable 5.2 at `xhigh`.

[^1010]: Draft PR [#1010](https://github.com/pipefunc/pipefunc/pull/1010), opened 2026-12-04 21:42 PST: +13,136/-394 lines across 29 files, reviewed by GPT-6.2 Sol at `xhigh`, Claude Opus 5.5, and GPT-6.2 Astra.
    That's 6,211 net production lines across 24 files, 6,164 test lines, and 367 docs lines, including a 267-line custom I/O module.

[^audit]: A staging directory with a custom cache, a parallel runner duplicating `_run.py`, an exotic corner-case matrix, and speculative `xarray`, Pydantic, Slurm, and Adaptive integrations.

[^spike]: Spike PR [#1011](https://github.com/pipefunc/pipefunc/pull/1011), opened 2026-12-05 18:00 PST and closed at 18:16 PST.
    It hit 221 runner lines and 795 net production lines overall, with CodSpeed 6/6 untouched and all 10 CI jobs from Python 3.11 to 3.14t green.

[^final]: PR [#1014](https://github.com/pipefunc/pipefunc/pull/1014), opened 2026-12-06 01:28 PST and merged at 20:06 PST as [`5eff75fb69244372471c8fc1a3216db6c7c0e6e1`](https://github.com/pipefunc/pipefunc/commit/5eff75fb69244372471c8fc1a3216db6c7c0e6e1).
    It has 25 commits, 18 production files (+1,375/-83), 3,154 test lines, and 154 docs lines, with 20/20 CI jobs green and 1,722 tests passed.
    The array types live in [`_ragged.py`](https://github.com/pipefunc/pipefunc/blob/5eff75fb69244372471c8fc1a3216db6c7c0e6e1/pipefunc/map/_ragged.py#L28).
    Sol also peeled off two small prerequisite PRs ([#1012](https://github.com/pipefunc/pipefunc/pull/1012), +64 net lines, and [#1013](https://github.com/pipefunc/pipefunc/pull/1013), +32 net lines).
    Including those, the feature is 1,388 net production lines.

[^bugs]: If a parallel sibling task failed before the layout `.npz` file was written, loading a completed producer from disk failed.
    pipefunc now rebuilds the producer from its saved per-row files, which deleted 45 lines of sync-only bookkeeping.
    The second bug was a NumPy-in-dict `RaggedArray.__eq__` issue.
    The fixes are in commits `9e1a6d4` and `fcf82f2`.

[^api]: Neon made `_from_rows` and `_layout` private, made `lengths=` and `parent_ndim=` keyword-only, and added `RaggedArray.iter_rows()`.
    Plain `iter(arr)` on multi-parent arrays now raises `NotImplementedError`, matching `len()` and `__getitem__`.
    `update_mapspec_axes` now preserves whether each axis is ragged or regular, and it's atomic on error.
    The fixes landed in commits `470acea` and `1fc5179`.

[^bench]: Measured on an M2 with Python 3.14 at about 10k elements (1,000 parents with about 10 items each), ragged vs rectangular: `prod -> cons -> red` 119.1 vs 135.8 ms (0.88x), `prod -> join` 125.2 vs 119.4 ms (1.05x), a second consumer on flat CSR 91.3 vs 84.8 ms (1.08x), broadcast 98.0 vs 106.3 ms (0.92x), `file_array` with 200 parents 398.6 vs 476.9 ms (0.84x), and `ThreadPoolExecutor(8)` 121.2 vs 122.6 ms (0.99x).
    On regular pipelines, small-map startup rose 1.33% (+1.7 µs per call) and a 300-function `Pipeline` rose 0.15%.
    Codecov reported 100.00% patch line and branch coverage: 878/878 executed lines, 0 missing branches, and no `# pragma: no cover`.

---
title: "Making automatic skill learning actually useful 🧹"
subtitle: "Three design choices I copied from Hermes Agent, and what they did to my agent's skill library"
summary: "I copied Hermes Agent's automatic skill learner into MindRoom nearly unmodified, and my agent's library filled up with noise. After auditing 100 learned rules, I think skills should come from user guidance instead of tasks a model already one-shots, so I changed when and how the learner writes."
date: 2026-12-07
draft: false
featured: false
image:
  caption: "Making automatic skill learning actually useful: before and after replacing Hermes Agent's step-counter learner with an evidence gate and 64 KB skill budget"
  focal_point: ""
  preview_only: true
authors:
  - admin
tags:
  - ai
  - agents
  - mindroom
  - skills
  - evals
categories:
  - AI
  - Software Development
  - level:intermediate
---

My development agent was reviewing its own skills roughly once for every message I sent.
Nearly nine times out of ten, it found something to edit.
One of the things it learned was "run tests before pushing." 😭

In [MindRoom](https://github.com/mindroom-ai/mindroom), my open-source multi-agent framework ([introduced here]({{< ref "/post/mindroom" >}})), agents keep reusable know-how in [skills](https://docs.mindroom.chat/skills/).
A skill is a small folder anchored by a {{< tooltip text="The main instruction file of a skill. Optional reference notes and scripts sit next to it in the same folder." >}}SKILL.md{{< /tooltip >}} file, loaded on demand instead of stuffed into every prompt.
People kept citing automatic skill learning as one of their favorite features in [Hermes Agent](https://github.com/NousResearch/hermes-agent).
So I copied the mechanism into MindRoom nearly unmodified.
After running it live for a couple of months and glancing at the diffs my agent wrote, I started to suspect most of those skills weren't valuable at all.

I've written that [you don't need skills to start with AI]({{< ref "/post/how-to-start-with-ai" >}}), and I still think so.
If a frontier model can one-shot what you asked for, that's not a skill worth writing down.
Saving how it solved a routine task just adds noise to future prompts.
Skills should come primarily from user guidance: your explicit preferences, plus the local traps where the model needed correction or ran into real friction.

## What the learner wrote

I audited 100 rules sampled across my agent's learned skills, and 60 of them weren't worth keeping.
The keepers were things a model can't infer, like "new internal imports in MindRoom need a `tach.toml` update or CI fails."
That's a local trap, and I want my agent to remember it.
"Run tests before pushing" is the opposite, generic advice every model already knows.
The rest was {{< tooltip text="Details from one past incident, like a bug that is fixed now, a merged PR number, or a workaround that no longer applies." >}}stale lore{{< /tooltip >}}, like a workaround for a PR that hadn't merged yet.
Or it was a copy of the {{< tooltip text="Files the agent loads on every turn anyway, like AGENTS.md and MEMORY.md." >}}standing context{{< /tooltip >}} my agent already loads from `AGENTS.md` and `MEMORY.md`.

{{< plot name="ruleAudit" caption="Share of the 100 rules I audited, by bucket. Only the two local-knowledge buckets were worth keeping." >}}

I got that 60% waste rate because the reviewer prompt calls doing nothing a missed opportunity, so the model almost always found something to edit.

## Three choices I copied from Hermes

This wasn't a porting mistake.
All three mechanisms below live in Hermes Agent's `main` branch as of December 7.

| What Hermes Agent does | What it did in my library |
| --- | --- |
| [Counts tool-calling steps to schedule a review](https://github.com/NousResearch/hermes-agent/blob/48d9f382247fee0f2fc653782025bdf01ef21d19/agent/review_signals.py#L33-L40) | My interval was 10, and one message averaged about 12 steps, so the learner ran roughly once per message. |
| [Tells the reviewer to "Be ACTIVE" and calls doing nothing "a missed learning opportunity, not a neutral outcome"](https://github.com/NousResearch/hermes-agent/blob/48d9f382247fee0f2fc653782025bdf01ef21d19/agent/background_review.py#L532-L535) | Nearly 9 in 10 completed reviews edited a skill. |
| [Allows 100,000 characters per `SKILL.md` and 1 MB per supporting file](https://github.com/NousResearch/hermes-agent/blob/48d9f382247fee0f2fc653782025bdf01ef21d19/tools/skill_manager_tool.py#L108-L109) | 32 learned skills grew to 6.1 MB. |

Each choice is defensible on its own.
Together they make a learner that runs constantly, is told to always write, and has room to write a lot.
The mechanisms are shared, but the measurements are mine, from one heavily used MindRoom development agent.

## Do smaller skills still work?

If most of the library is noise, the obvious move is to shrink it.
So I tested five models on local-trap, stale-lore, and generic tasks, in three arms.[^method]
One arm had no skills, and one had five of my bloated live skills as-is, about 5 MB total.
The third had a prototype compact version that squeezed each `SKILL.md` to roughly a tenth the size and dropped the reference files.

On local traps, compact skills nearly matched the bloated ones on both blind judges.
They did it at 4.5x fewer input tokens, with zero trap errors.
On generic tasks, bloated skills added cost without helping.

{{< plot name="abTrapEval" caption="Six local-trap tasks across five models. Top: blind-judge scores out of 3. Bottom: total input tokens and trap errors per arm." >}}

Exact-command matches fell from 18 of 30 to 5 of 30 because the prototype only saw reference filenames, not their contents.
That's why the production compactor reads every reference file before trimming.
I haven't rerun the A/B with it yet, only checked it on live runs.

## Give the reviewer a reason to run

Even with smaller files, my reviewer would still run on a step counter and get pushed to write something every time.
So I replaced the counter with a rule-based evidence gate (no model call).
It fires only on user corrections, tool failures with recovery, or errors while using a loaded skill.
In replay, that cut reviews roughly 12x, from 163 to 13.5 a day.

Picking which sessions are worth learning from is fuzzier than it looks.
Two frontier judges flagged 1 and 9 of the same 40 sessions.

{{< plot name="learnerBeforeAfter" caption="Top: replay trigger rate on 160 conversations (old step counter vs new evidence gate). Bottom: prompt behavior on a separate 20-session labeled panel (dots show individual sessions)." >}}

With the old "Be ACTIVE" prompt, my reviewer caught only 2 of 8 candidate lessons and made false edits in 3 of 12 sessions it should have skipped.
The new default prompt cuts false edits to 0 of 12, at the cost of saving just 1 of 8.[^details]
I'd rather miss a lesson than keep writing junk into my agent's prompt.

## What I changed

I shipped the redesign across [#4848](https://github.com/mindroom-ai/mindroom/pull/4848), [#4855](https://github.com/mindroom-ai/mindroom/pull/4855), and [#4887](https://github.com/mindroom-ai/mindroom/pull/4887).
An [evidence gate](https://github.com/mindroom-ai/mindroom/blob/f94358cbdbbd953ed77a5fbdbc3c65adb6b34509/src/mindroom/skill_learning/transcript.py#L163-L194) replaces the step counter.
[Hard caps](https://github.com/mindroom-ai/mindroom/blob/f94358cbdbbd953ed77a5fbdbc3c65adb6b34509/src/mindroom/skill_learning/library.py#L78-L81) limit each skill to 12,000 characters of `SKILL.md` and 64 KB in total.
The reviewer sees my standing context, so it stops copying it into skills.
An [automatic compactor](https://github.com/mindroom-ai/mindroom/blob/f94358cbdbbd953ed77a5fbdbc3c65adb6b34509/src/mindroom/skill_learning/compact.py#L488) reads references and trims legacy skills as they get touched.

In my audit, the rules worth keeping came from what I told the agent and where it stumbled.
Now the learner waits for that kind of signal and stays inside a fixed size cap.

[^method]: Trigger numbers come from a couple of days of live logs plus a replay of 160 completed conversations. The A/B ran each task once per model and arm, with two blind judges that weren't contestants, so per-task slices are small.
[^details]: Optional two-stage triage catches 2 of 8 with 0 of 12 false edits. Supporting files now have their own size and count caps too.

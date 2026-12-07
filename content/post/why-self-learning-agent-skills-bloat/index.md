---
title: "Why self-learning agent skills bloat, and how I trimmed mine 🧹"
subtitle: "What 100 audited rules and a few A/B tests taught me about automatic skill learning"
summary: "I modeled my MindRoom skill learner on Hermes Agent, and my agent's library filled up with generic advice, old incidents, and copies of its own memory. Here's what I measured, why I think skills should come from the user, and how I changed the learner."
date: 2026-12-07
draft: true
featured: false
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

My development agent was rewriting its own skills roughly once for every message I sent it.
Most of what it wrote wasn't worth keeping.

In [MindRoom](https://github.com/mindroom-ai/mindroom), my open-source multi-agent framework ([introduced here]({{< ref "/post/mindroom" >}})), agents keep reusable know-how in [skills](https://docs.mindroom.chat/skills/).
A skill is a small folder anchored by a {{< tooltip text="The main instruction file of a skill. Optional reference notes and scripts sit next to it in the same folder." >}}SKILL.md{{< /tooltip >}} file, loaded on demand instead of stuffed into every system prompt.
People kept citing automatic skill learning as one of their favorite features in [Hermes Agent](https://github.com/NousResearch/hermes-agent).
So I copied the mechanism into MindRoom nearly unmodified: a background reviewer reads recent conversations and saves reusable procedures as skills.
After running it live for a couple of months and glancing at the diffs my agent wrote, I started to suspect most of those skills weren't valuable at all.
When I finally measured it, I hit the failure modes built into the design.
Hermes still makes the same three choices that caused them.

Fixing it sharpened my view on skills.
I've written that [you don't need skills to start with AI]({{< ref "/post/how-to-start-with-ai" >}}), and I still think so.
If a frontier model can one-shot what you asked for, that's not a skill worth writing down.
Saving how it solved a routine task just adds noise to future prompts.
Skills should come primarily from your guidance: your explicit preferences, plus the local traps where the model needed correction or ran into real friction.
My first learner wrote down nearly everything else.

## How the library spiraled

I inherited three choices from Hermes, and each showed up in my logs.

The first is a [tool-iteration trigger](https://github.com/NousResearch/hermes-agent/blob/48d9f382247fee0f2fc653782025bdf01ef21d19/agent/review_signals.py#L33-L40) that schedules reviews by counting tool-calling steps.
Mine was `review_interval: 10`, and one message from me averaged 12.3 of those steps.
So the learner fired roughly once per message I sent, 105 to 140 times a day in 33 hours of live logs.[^logs]

The second is a [review prompt](https://github.com/NousResearch/hermes-agent/blob/48d9f382247fee0f2fc653782025bdf01ef21d19/agent/background_review.py#L532-L535) that tells the reviewer to "Be ACTIVE."
It warns that "A pass that does nothing is a missed learning opportunity, not a neutral outcome."
With that stance, 87.6% of finished runs (127 of 145) edited a skill.

The third is roomy [size limits](https://github.com/NousResearch/hermes-agent/blob/48d9f382247fee0f2fc653782025bdf01ef21d19/tools/skill_manager_tool.py#L108-L109): 100,000 characters for `SKILL.md` and 1 MB per supporting file.
My library grew to 32 learned skills taking 6.1 MB, against an 8.4 MB quota.
Four `SKILL.md` files sat right at my old 100 KB cap.
84% of the bytes lived in 186 reference files of up to 243 KB each.

Cleanup broke too, because `last_activity_at()` counted the learner's own patches as use.
So 20 of 32 skills looked active from patches alone, and the 8 that were never used never got archived.

## What the learner actually wrote

With that view in mind, I audited 100 rules sampled across 8 learned skills.
40 of them were worth keeping, because a model can't infer them:

- **16** were my explicit preferences and workflows.
- **24** were local environment or repo traps you can't guess from code.

A keeper looks like "new internal imports in MindRoom need a `tach.toml` update or CI fails."
The other 60 weren't:

- **28** were generic engineering advice that models already know, like "run tests before pushing."
- **19** were {{< tooltip text="Details from one past incident, like a bug that is fixed now, a merged PR number, or a workaround that no longer applies." >}}stale lore{{< /tooltip >}}, like a workaround for a PR that hadn't merged yet.
- **13** duplicated my {{< tooltip text="Files the agent loads on every turn anyway, like AGENTS.md and MEMORY.md." >}}standing context{{< /tooltip >}} in `AGENTS.md` or `MEMORY.md`.

{{< plot name="ruleAudit" caption="Share of the 100 rules I audited, by bucket. The two local-knowledge buckets were worth keeping, and the other three weren't." >}}

Most of the waste is the model saving how it solved routine tasks.
That's one library on one agent, so I wouldn't treat 60% as a law.
But tell a reviewer that doing nothing is a missed opportunity, and it finds a lesson in every session.

## Do smaller skills still work?

To find out, I took 5 of the biggest learned skills (419 KB of `SKILL.md` plus 4.87 MB of references) and used them as-is in a bloated arm.
For the compact arm, a prototype distiller squeezed the `SKILL.md` files to 38.7 KB (a 91% cut) and dropped the references.
A third arm had no skills.

Five models ran 16 tasks per arm once each: 240 planned runs, with small numbers per slice.[^ab]
Claude Opus 5.5 and GPT-6.2 Astra judged answers blind from 0 to 3.
Deterministic checks scored exact commands.
A trap error (a wrong or stale convention) counted if a check or either judge caught it.

On the six local-trap tasks with no skills, the Opus and Astra judges scored 0.32 and 0.40 out of 3, with trap errors in 6 of 25 runs.
Bloated skills scored 2.63 and 2.17, with trap errors in 3 of 30.
Compact skills scored 2.33 and 2.10, about 92% of bloated, with no trap errors and 4.5x fewer input tokens.
But exact-command matches fell from 18 of 30 to 5 of 30, because my prototype distiller only saw reference filenames, never their contents.

{{< plot name="abTrapEval" caption="Six local-trap tasks across five models. Top: blind-judge scores out of 3 per arm and judge. Bottom: total input tokens and trap errors per arm." >}}

That's why the production compactor reads every reference file before trimming.
I haven't rerun the A/B with it yet, only live runs.

On generic tasks, bloated skills didn't help and cost 20% more.
On stale-lore and duplicate-context tasks, they burned 3.8x to 11x more tokens and triggered stale-PR errors.[^stale]

## When is a session worth learning from?

In replay over a longer, busier 206-hour window, the old trigger fired 163 times a day.[^logs]

On a 40-session review set, the Opus judge flagged 1 session as worth saving, and the Astra judge flagged 9.
They agreed on 31 skips and 1 save, and split on the other 8.

So the new zero-LLM gate fires where skills should come from: user corrections, tool failures with recovery, or errors while using a loaded skill.
That cut replay reviews to 13.5 a day.
It still caught 2 of 2 explicit preferences and 8 of 9 sessions either judge flagged.
Showing the reviewer the standing-context headings also cut redundant flags from 6 of 6 to 0 of 6.

Then I swept prompts and models on a 20-session panel: 8 sessions flagged by a judge, and 12 agreed skips.
The old prompt edited 3 of the 12 skips, caught 2 of the 8 positives, and added 3.7 KB per run.
The calibrated single-stage prompt, now MindRoom's default, made 0 of 12 false edits and caught 1 of 8, or 2 of 8 with optional two-stage triage.[^default]
Fewer reviews and cheaper runs cut projected daily spend 48x to 182x.

It misses most candidate lessons.
I'd rather miss a lesson than keep writing junk into my agent's prompt.

## What I changed

I shipped the redesign in [#4848](https://github.com/mindroom-ai/mindroom/pull/4848), [#4855](https://github.com/mindroom-ai/mindroom/pull/4855), and [#4887](https://github.com/mindroom-ai/mindroom/pull/4887).

- **Trigger on evidence.** The [zero-LLM gate](https://github.com/mindroom-ai/mindroom/blob/f94358cbdbbd953ed77a5fbdbc3c65adb6b34509/src/mindroom/skill_learning/transcript.py#L163-L194) replaces the step counter.
- **Hard size caps.** [Each skill gets](https://github.com/mindroom-ai/mindroom/blob/f94358cbdbbd953ed77a5fbdbc3c65adb6b34509/src/mindroom/skill_learning/library.py#L78-L81) 12,000 characters of `SKILL.md` and 64 KB in total.[^caps]
- **Dedup and real usage.** The learner sees the standing-context index, and [`last_activity_at()`](https://github.com/mindroom-ai/mindroom/blob/f94358cbdbbd953ed77a5fbdbc3c65adb6b34509/src/mindroom/tool_system/skill_usage.py#L42) no longer counts patches as use.
- **Automatic compaction.** A [compactor](https://github.com/mindroom-ai/mindroom/blob/f94358cbdbbd953ed77a5fbdbc3c65adb6b34509/src/mindroom/skill_learning/compact.py#L488) reads an over-budget skill, references included, and writes a backup first. If it errors or still misses the cap, it keeps the backup and leaves the skill unchanged. Each skill has a [24-hour cooldown](https://github.com/mindroom-ai/mindroom/blob/f94358cbdbbd953ed77a5fbdbc3c65adb6b34509/src/mindroom/skill_learning/auto_compact.py#L50), and the CLI runs the same compactor.

Testing on my own skills caught one more bug.
The compactor ran skill text through the same secret-redaction helper used for logs.
Its [64 KB clamp](https://github.com/mindroom-ai/mindroom/blob/f94358cbdbbd953ed77a5fbdbc3c65adb6b34509/src/mindroom/redaction.py#L895) silently truncated oversized skills before the compactor could read them.
PR #4887 fixed that and gave the compactor prompt headroom to hit the cap on the first try.

## Where things stand

Auto-compaction doesn't rewrite the whole library on deploy.
It trims over-budget skills one by one as they get touched.

In a live background run, a CI-triage skill went from 20,694 to 10,542 `SKILL.md` characters (22,509 to 12,341 bytes) in 158 seconds.
A CLI dry run took a 125 KB skill with 6 files down to 8,707 `SKILL.md` characters and 41,780 bytes.
Both hit the cap on the first attempt, and the compacted diff kept the real recipes.

New edits can't push a skill past the cap, and oversized legacy skills get compacted down to it.
The rules worth keeping came from what I told the agent and where it stumbled.
A self-learning agent needs a reason to write and a budget to write into.

[^logs]: Live numbers come from 33 hours of logs (Dec 4 to 6, 2026). Replay numbers come from 160 completed conversations over 206 hours.
[^ab]: The 419 KB was four skills near the 100 KB cap plus one of about 19 KB, so the bloated arm carried about 5.3 MB. Neither judge was one of the five contestant models. Five no-skills runs on Gemini 4 Hydrogen hit transient provider errors and were excluded, leaving 235 runs and 470 blind judge evaluations. That includes 25 no-skills runs on the local traps, with 0 of 25 exact commands. One duplicate-context task had a rubric bug shared across arms, so I left it out of that slice.
[^stale]: The worst case was a single stale-PR task, where bloated skills used nearly 900k input tokens and 2 of 5 models made the stale-PR error. Compact skills avoided it in all 5.
[^caps]: Supporting files are capped at 16,000 characters each, with at most 6 per skill.
[^default]: A hyper-strict Gemini 3.8 Flash triage caught 0 of 8. The default reviewer sees a 12,000-character redacted session digest plus the standing-context index. The two-stage setup puts DeepSeek V4.1 Flash triage in front of a Gemini 4 Neon editor, and it shrank skills on net.

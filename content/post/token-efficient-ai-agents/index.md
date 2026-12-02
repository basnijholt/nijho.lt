---
title: "Making AI agents token-efficient: four layers most tools ignore 🧱"
subtitle: >-
  How MindRoom manages context end-to-end: keeping bloat out of the window, freezing warm prefixes with append-only diffs, pruning on the cache clock, and compacting without going cold.
summary: >-
  An audit of my own agent traffic showed 66% of cold prompt-cache writes came from self-inflicted prefix edits and only 14% from cache expiry.
  Here is the four-layer context architecture I built in MindRoom in response.
date: 2026-12-02
draft: true
featured: false
authors:
  - admin
tags:
  - ai
  - agents
  - mindroom
  - prompt-caching
  - software-design
  - open-source
categories:
  - Software Development
  - AI
  - level:intermediate
---

The most expensive part of editing a prompt is often the text I didn't change.

Two of my requests to Claude went out 15 seconds apart on a route with a one-hour {{< tooltip text="Prompt caching reuses the provider's computed KV state for an identical byte-for-byte prefix across requests. Changing one character near the front invalidates everything after it." >}}prompt cache{{< /tooltip >}}.
Same model, same tools, 195 messages growing to 198.
One reply rule near the top of `AGENTS.md` had changed.
The second request read 12,934 tokens from cache and wrote 210,982 tokens cold.

In a single coding terminal, an occasional cache miss is annoying.
In a personal multi-agent harness like [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom), [docs](https://docs.mindroom.chat/)), where I routinely run twenty concurrent threads that all share `AGENTS.md`, `MEMORY.md`, and a skill catalog, one edit makes every open thread pay on its next turn.

Last week I wrote about cutting MindRoom's static tool-schema overhead in half in [Designing functions for AI isn't the same as designing them for humans]({{< ref "/post/designing-functions-for-ai" >}}).
Tool schemas are only Layer 0.
Once a thread is actually running, token efficiency becomes a dynamic systems problem across four runtime layers: what enters context, what changes in the prefix, when old payloads get pruned, and how history gets compacted.

This post is the reference for how MindRoom handles all four layers, and why a lot of naive context optimizations quietly backfire.

{{< figure src="context-layers.svg" alt="MindRoom's four runtime layers of context management on top of Layer 0 tool schemas" caption="MindRoom's four runtime layers of context management on top of compact tool schemas." >}}

{{< toc >}}

{{% callout note %}}
**TL;DR:** A prompt cache is shared state with a clock, which means the *longer* prompt is often cheaper than rewriting a shorter prefix at the front.
In an audit of my own agent traffic, 66% of cold cache writes were self-inflicted prefix breaks while true cache expiry was only 14%.
MindRoom treats context management as one connected system: keep raw bloat out with auto-spilling and Code Mode, freeze warm prefixes with append-only diffs, prune old tool outputs and screenshots on the cache clock rather than on every step, and compact warm instead of cold.
{{% /callout %}}

## What actually broke my prompt cache

Before changing any code, I pulled the numbers from my own usage ledger and wire logs.
Across 34,166 Opus requests in a 2.7-day window, {{< tooltip text="Measured across all priced agent session DBs over Nov 15 to Nov 17, 2026 on Opus 5.5 with 1h extended prompt caching configured." >}}59% of Opus spend went to cache writes{{< /tooltip >}}.
The median request ingested 105,000 input tokens to emit just 363 output tokens, with p90 input at 249,000 tokens and p99 at 358,000.
On a loop like that, one cold write costs roughly twenty warm steps.

My first guess was that the one-hour cache TTL wasn't holding up.
A quick check of request pairs ruled that out: mid-run requests separated by 15 to 60 minutes stayed warm 122 out of 123 times, and all 28,651 paired requests hit the exact same upstream provider.
The misses weren't happening inside turns; they were happening at turn boundaries.

To see why, I hashed the wire payloads of 204 cold requests (input over 20,000 tokens, cache read below 50%) from a 2.57-hour peak sample across 114 sessions, comparing each one to its best-matching earlier request in the same session within an hour.[^sample-scope]

{{< figure src="cold-write-causes.svg" alt="Horizontal bar chart of cold cache-write causes across 204 cold requests: 50% AGENTS.md and skill catalog, 10% MEMORY.md and volatile context, 6% fork tool schema mismatch, 14% idle or first start, 11% unexplained, 9% other" caption="Share of cold cache-write cost by first mismatching block in a 2.57-hour peak wire sample (204 cold requests). Self-inflicted prefix changes accounted for 66%, versus 14% for idle expiry or first starts." >}}

Three self-inflicted causes accounted for **66% of cold cache-write cost**, while true idle gaps or first starts were only **14%**:

1. **System part 0 wasn't actually stable (50%).**
   That block holds my agent role, `AGENTS.md`, and the skill catalog.
   Every time a skill-learning pass or tool added a single reference filename to a skill's `<references>` list, the catalog changed for every open thread of that agent.
   Eight distinct catalog versions appeared in 2.57 hours, each one forcing warm 100k to 250k token threads to rewrite their entire history.
2. **`MEMORY.md` reloads and volatile turn context (10%).**
   Editing a line in `MEMORY.md` mutated the second system block, which sat *before* all 100+ conversation messages.
   Worse, per-conversation `MEMORY.md` snapshots originally lived only in process RAM: a single backend restart rewrote roughly 1.2 million cached tokens across seven warm threads within 90 seconds.
   Volatile per-turn items like `silent_schedule_delivery` or `thread_worktree` appearing and disappearing in that same block broke prefixes in the exact same way.
3. **Background forks drifting on tool schemas (6%).**
   Post-turn skill reviews tried to fork the conversation's cache, but omitted a single tool parameter (`background_after`) from the tool definitions.
   Same 24 tool names in the same order, slightly different JSON schemas, and 16 out of 16 forks went cold.

Another 11% had an exact local prefix match yet still missed upstream (sibling writes still in flight, marker placement, or upstream normalization).
Even accounting for that noise, the diagnosis was clear: tuning TTLs wouldn't fix a harness that kept mutating its own prefix.

## Freeze the prompt, append the diff

Prefix caching hashes from byte zero.
That leads to a counter-intuitive rule for agent harnesses: **sometimes the longer prompt is the cheaper one.**

When `AGENTS.md` or `MEMORY.md` changes while a conversation's cache is warm, naive harnesses rebuild the system prompt in place.
You save a few dozen bytes at the front and pay to re-cache 200,000 tokens behind it.

MindRoom does the opposite with **system-prompt holds** and **frozen `MEMORY.md` snapshots**.
While a thread's cache is still warm, MindRoom keeps sending the original leading system prompt byte-for-byte unchanged.
Instead of rewriting the front, it appends a compact unified diff (`MindRoom system prompt update`) after the newest user message.
Once the cache actually goes cold, or if a single diff grows past 8,000 characters, MindRoom drops the hold and starts cleanly from the fresh system prompt.

{{< figure src="hold-vs-rewrite.svg" alt="Comparison between naive edit in place (12,934 cached read vs 210,982 cold write tokens) and MindRoom prompt hold with append-only diff (99.6% to 99.99% cache read and 48/48 rule obedience)" caption="Rewriting a warm prefix in place vs. holding the leading system prompt and appending a small unified diff." >}}

Does the model actually obey updates tucked into a tail diff, or does the frozen prefix win?
I tested this live on a throwaway deployment with Opus across 16 consecutive `AGENTS.md` state changes (including three reverts back to earlier states) over three threads, plus dedicated `MEMORY.md` edit and deletion tests:

- **16 consecutive `AGENTS.md` updates:** **48/48 turns obeyed** the latest rule (including 9/9 reverts) while keeping the exact same system hash and a `0.996+` cache-read ratio (`0.9999` on single-update turns).
- **`MEMORY.md` edits and deletions:** **5/5** returned the updated door code and **5/5** recognized a deleted line was removed, all at `0.9999` cache read and zero extra file reads.
- **Additive rules hitting the cap:** **32/32 turns obeyed** across 16 turns with deletions at turns 4, 8, 12, and 16, triggering one clean reset when the diff passed 8,000 characters on turn 13.

There are two honest tradeoffs here.
First, if you delete a line from `MEMORY.md`, the diff literally quotes `- old line` until the hold resets, so a prompt hold is a cache optimization, not a redaction boundary.
Second, if an agent makes many multi-line edits in a single warm session, every update restates the diff from the held base until the 8,000-character cap resets it.
Even at turn 12 of that stress test, writing ~3,200 diff tokens was still nearly an order of magnitude cheaper than rewriting a ~28,000-token prefix (let alone a 200,000-token coding thread).

Four quieter prefix guards sit alongside prompt holds:

- **Stable vs. volatile context separation:** Every hook enrichment declares `cache_policy="stable"` or `"volatile"`.
  Live values like GPS location and recent room activity land in `<mindroom_transient_context>` on the latest turn, which is never cache-marked and never mutates earlier history.
- **Cache-safe portable tool discovery:** On Anthropic routes, deferred tools use native `defer_loading`.
  On every other provider, MindRoom runs a portable BM25 `tool_search` plus a `call_tool` wrapper that keeps the wire `tools` array byte-static, replaying past deferred calls through `call_tool` so discovering a tool mid-turn never busts the prompt cache.
- **Four-marker cache ladder + routing keys:** MindRoom places Anthropic's four `cache_control` breakpoints deliberately (last non-deferred tool, stable system prompt, and two trailing message rungs, skipping rebuilt blocks and transient text) so consecutive tool-loop steps always share a warm boundary, and sends hashed per-agent `prompt_cache_key` values on OpenAI and OpenRouter routes.
- **Identical schemas on background forks:** Post-turn skill-learning forks now preserve the exact wire tool definitions so the review hits the finished turn's warm cache, stubbing out non-skill calls instead of stripping parameters.

## Compaction is a cache decision

Almost every agent harness eventually hits the context limit and has to compact history.
How it compacts turns out to be a cache decision as much as a summarization problem.

There are four ways to compact a conversation, and they have very different cost and quality profiles:

1. **Detached compaction (cold).**
   Take the conversation transcript, wrap it in a standalone summarization prompt, and send it as a brand-new request.
   Harnesses like Pi do this deliberately (`cacheRetention: "none"`).
   When the conversation's prompt cache is *already cold*, detached compaction is completely reasonable and lets you route the summary to a cheaper model.
   When the cache is *warm*, detached compaction throws away the entire cached prefix and pays full uncached input rates to re-read every turn, while also losing provider-replayable reasoning traces that the client never sees in plain text.
2. **Warm-cache fork compaction.**
   Instead of starting a fresh call, MindRoom forks the exact warm wire prefix (same model, identical tools, identical system prompt, identical messages) and appends a `SYSTEM DIRECTIVE: CONTEXT COMPACTION` follow-up inside transient context.
   Because the prefix matches byte-for-byte, the compaction call hits the warm prompt cache and inherits the provider's replayable reasoning state.
   The subtle catch is prompt drafting: because the model is still wearing its agent persona with all tools attached, a sloppy prompt makes it copy `AGENTS.md` into the handoff summary or try to call a tool.
   MindRoom's fork directive explicitly suspends persona, rules, and tool use, and fails closed to detached XML compaction if the cache is cold, oversized, or attempts a tool call.
   In live A/B tests across four routes, warm-fork compaction hit **90% to 99.99% cache reads** and cut compaction input cost by **64% to 80%**.
   In blind, position-swapped quality evaluations across 10 real multi-tool sessions, warm-fork summaries edged out detached XML summaries **63 to 57** with **0/30** stray tool-call attempts.
3. **Mid-turn compaction (automatic and agent-triggered).**
   Long debugging loops can exhaust the context window halfway through a single turn.
   MindRoom checks every provider request inside a tool loop against `replay_window - reserve_tokens` and also exposes a `compact_context` tool so an agent can compact proactively right after finishing a big phase or before a long wait.
   Mid-turn compaction rewrites the active loop to `[system, current prompt, summary]`, keeping the system and tool-schema prefix cached.
4. **Native provider compaction.**
   Anthropic (`compact_20260112` / `compact-2026-09-04`) and OpenAI Responses (`context_management`) offer server-side compaction that reuses the warm cache and internal reasoning state directly.
   MindRoom stores native compaction checkpoints non-destructively on assistant messages instead of deleting canonical history, so switching models mid-thread still falls back cleanly, and Claude checkpoints can even seed later portable text compaction.[^provider-quirks]

### Compacting before the cache expires (and when it doesn't pay)

Once a harness tracks prompt-cache warmth as a first-class state (`PromptCacheState`, using conservative `[warm_ttl, cold_ttl]` bounds per route), one more optimization falls straight out: **warm-cache idle auto-compaction**.

If an active, unresolved thread crosses its compaction threshold and goes quiet, waiting until the user replies two hours later forces a cold re-read of the entire uncompacted conversation.
Instead, MindRoom schedules an idle sweep right before conservative cache expiry (about 3 minutes 24 seconds on a 5-minute Claude cache, or 50 minutes on a 1-hour cache), compacting via a native checkpoint where supported or a warm-cache fork otherwise, and skipping resolved or already-cold threads with zero provider calls.

Two real caveats came out of building this:

- **The unused-summary bet:** If you never come back to the thread, you paid for a warm compaction nobody ever read.
  Skipping resolved threads and requiring the thread to already be large enough to justify compacting narrows that downside, though it doesn't eliminate it.
- **It only pays on fixed-TTL caches:** On RAM-only implicit caches like Gemini 4 through Google AI Studio, server memory pressure can evict large 200k to 386k token prefixes around 120 seconds (in my live logs, cache hits stayed at 95% to 100% through 115 seconds, then dropped to 50% at 120 seconds and 20% between 180 and 240 seconds).
  Running an idle timer calibrated to 5 minutes on an elastic cache just triggers a cold write for nothing.
  MindRoom therefore auto-schedules idle compaction strictly on routes with explicit fixed TTLs (Anthropic 5m/1h, OpenAI/Codex `24h` retention, or Ollama with a positive `keep_alive`) and skips elastic caches before even opening SQLite.

## Prune on the cache clock, not on every step

Cache warmth also changes how you should prune old payloads during a long run.

Here is a real failure mode from my own logs: a 74-call desktop-control turn kept old screenshots in context until **63 screenshots (~10 MB of base64)** were being re-sent on every single step.
The turn burned 13.16 million input tokens and slowed from ~7 seconds per step to 18 seconds.

The obvious fix is a sliding window that drops the oldest screenshot on every new step.
That fix is a cache trap: mutating an earlier message on step *N* invalidates the prompt cache for everything after it on step *N*, and then again on step *N+1*, and again on step *N+2*.

MindRoom solves this by putting every pruning mechanism on the cache clock:

- **Hysteresis batch-pruning for in-turn tool images:** Instead of evicting one image per step, MindRoom lets screenshots accumulate to a high watermark and then prunes older seen images down to a low watermark in a single batch.
  Between batches, consecutive steps keep hitting the warm cache.
- **Lossless sticky tool-output pruning + on-demand `read_tool_output`:** Shortening yesterday's 15 KiB grep output while today's cache is warm costs *more* than leaving it alone.
  MindRoom only prunes bulky tool outputs (2 KiB or larger) **on cold turns** (when the prefix is already cold) or as Tier-1 relief right before triggering a full compaction.
  Pruned tool call IDs are recorded stickily and versioned so subsequent replays stay byte-identical.
  Crucially, nothing is deleted from storage: each placeholder embeds the exact `read_tool_output(tool_call_id=..., message_id=...)` lookup handle (with line paging and search, capped at 14 KiB per read) so the model can pull back any omitted output if it actually needs it later.
- **One-shot voice audio:** Inline voice attachments stay in the prompt only until the model has answered them, after which they become a byte-stable note naming the attachment.
  That stops multi-step tool loops from re-sending audio and keeps implicit caches like Gemini's from missing on every tool step.
- **Proactive file-attachment caps:** After a 2.1 MB JSON attachment (~694,000 tokens) once got auto-inlined into an 800,000-token request, MindRoom capped auto-inlined text files at 50 KiB and all auto-inlined files combined at half of remaining context headroom.
- **Cold-cache model downgrades:** An optional judgment hook only considers switching a simple thread to a cheaper model once the current model's cache is *already cold*, when switching wastes zero cached prefix.

## Keep tokens out of context in the first place

The cheapest token is still the one the model never reads.
Even with a spotless prompt cache, letting a model `cat` a 400 KiB log file or pull five raw JSON pages into chat permanently bloats every remaining turn of the thread.

Five mechanisms in MindRoom stop bloat before it enters the message list:

- **Unified output auto-spilling + `mindroom_output_path`:** Models constantly forget to pipe noisy commands through `head` or `tail`.
  In MindRoom, any tool or shell output over **50 KiB** (51,200 bytes) or **2,000 shell lines** spills atomically to disk under `mindroom_tool_outputs/`, returning only an **8 KiB preview**, the file path, and a hint to inspect ranges with `read_file` or `grep`.
  For calls where the agent already expects large output, tools accept a `mindroom_output_path` parameter that writes raw bytes or JSON directly to disk and returns a tiny receipt.
- **Code Mode (turn-scoped Monty Python REPL) and `defer: code_mode`:** When a task needs to call an API in a loop, paginate, or filter a huge response, pulling every intermediate result through the LLM wastes both tokens and turns.
  MindRoom offers `code_mode`, a shell-free sandboxed Python REPL (backed by Monty) whose variables, functions, and imports persist across calls within a turn, alongside `mindroom-agent python` in shell mode.
  The agent runs `tool()`, `batch()`, or `foreach()`, filters gigabytes of intermediate JSON in Python, and prints only the 10-line summary into LLM context.
  On top of that, per-tool `defer: code_mode` lets me authorize heavy toolkits so they remain discoverable (`search_tools()`, `describe_tool()`) and callable inside Python while occupying **zero tokens** on the provider's wire tool list.
- **Minimal subagents:** As I covered in [Native harness tools]({{< ref "/post/native-harness-tools" >}}), bounded worker tasks don't need a full agent persona and twenty tool schemas.
  MindRoom's minimal mode spawns a child with a ~200-token bootstrap prompt and a single Bash tool, while still reaching every authorized toolkit, skill, and context file on demand through `mindroom-agent`.
  One real audit surprise here: 57% of my memory-recall judge calls (64% of its tokens) were being spent on minimal subagents that never even injected recalled memory into their prompts, so minimal mode now skips eager memory recall outright.
- **Diffing noisy UI surfaces:** Desktop accessibility trees and browser DOM snapshots are notoriously verbose.
  MindRoom condenses and diffs both desktop AX trees and browser snapshots across repeated reads so the model only sees what changed, and supports declarative action batching plus `observation="none"` when an intermediate step needs no fresh snapshot at all.
- **Zero-LLM scheduled checks (`watch_script`):** Polling an API or PR status with an LLM every five minutes burns tokens even when nothing happened.
  MindRoom's `watch_script` triggers run durable Python checks with persistent JSON state on a schedule and spend **zero LLM tokens** until a condition actually fires.

## The whole map, and what I check now

Putting all four layers side by side shows why context management isn't one feature you bolt on at the end:

| Layer | MindRoom mechanism | Why naive harnesses miss it | Status |
|---|---|---|---|
| **0. Tool schemas** | `action=` consolidation, read/write splits, small-model evals | Mirror REST endpoints 1:1 into MCP | Measured (50% smaller schemas; [previous post]({{< ref "/post/designing-functions-for-ai" >}})) |
| **1. Keep junk out** | 50 KiB auto-spill, `mindroom_output_path`, Monty `code_mode` + `defer: code_mode`, minimal subagents, AX/browser diffs, `watch_script` | Dump full stdout, raw API responses, and full DOM trees straight into chat | Shipped (minimal recall cut 57% of judge calls; Code Mode 38/40 parity vs. Pi) |
| **2. Freeze warm prefix** | Unified-diff prompt holds, frozen `MEMORY.md` snapshots, `stable` vs. `volatile` context, 4-marker ladder, static `call_tool` search | Rebuild system prompt and inlined files in place on every edit | Measured (48/48 obeyed at `0.996+` cache read; audit showed 66% self-inflicted misses) |
| **3. Prune on the clock** | Cold-only sticky tool pruning + `read_tool_output`, hysteresis image batching, one-shot voice audio, 50 KiB file caps | Drop one item per step, busting the cache on every turn | Shipped (fixed 63-screenshot / 13.16M-token desktop bloat and 800k-token JSON inline) |
| **4. Compact warm** | Warm-cache fork compaction, mid-turn auto + `compact_context`, native checkpoints, fixed-TTL idle compaction | Compact via cold standalone prompts or schedule timers on elastic caches | Fork measured (64% to 80% lower input cost, 63 vs. 57 blind quality); native + idle newly shipped |

Notice that last column.
Several pieces of this stack (prompt holds, warm-fork compaction, the prefix-miss audit, minimal-mode recall waste) have hard before-and-after measurements behind them; newer pieces (sticky cold-turn pruning and fixed-TTL native idle compaction) landed this week and still need multi-week production curves before I claim exact long-run percentages for them.

If you build or run an agent harness and want one practical takeaway to try tomorrow, start with the diagnostic that started all of this for me: log the wire bodies of two large requests that went cold seconds apart in the same session, and diff the **first mismatching byte** across tools, system prompt, and messages before you touch a single TTL setting.

That single habit turned prompt caching in MindRoom from a checkbox into an architectural invariant, and it is why almost every new feature I add now starts with the same question: does this belong in context, and what does it do to the cache clock?

[^sample-scope]: Two separate windows appear in this audit and shouldn't be mixed: the 59% cache-write share comes from 34,166 priced Opus requests over 2.7 days (Nov 15 to 17, 2026), while the 66% self-inflicted vs. 14% idle breakdown comes from a 2.57-hour peak wire-log slice (204 cold requests across 114 sessions on Nov 17, 2026, a day with frequent `AGENTS.md` and skill edits). Exact shares vary from day to day; the point is that application-level prefix churn dominated TTL expiry by a wide margin.
[^provider-quirks]: Provider support for native compaction has sharp edges worth knowing if you wire it up yourself: OpenRouter supports native compaction on its Anthropic Messages (`/api/v1/messages`) and OpenAI Responses endpoints, not on Chat Completions (where Claude still performs and bills compaction without returning the checkpoint block to the client), and Google's Gemini API currently offers no plain-call native compaction endpoint.

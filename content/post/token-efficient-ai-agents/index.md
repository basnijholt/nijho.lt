---
title: "Making AI agents token-efficient: four layers most tools ignore 🧱"
subtitle: >-
  How MindRoom manages context from the front of the prompt to the back: freezing warm system prompts with append-only diffs, pruning on the cache clock, compacting while warm, and keeping bulk output out of the conversation.
summary: >-
  An audit of my own agent traffic showed 66% of cold prompt-cache write cost came from self-inflicted prefix edits and only 14% from cache expiry.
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

The most expensive part of editing an AI agent's instructions is often the text I didn't change.

Two of my requests to Claude went out 15 seconds apart on a route with a one-hour {{< tooltip text="A server-side memory of earlier requests that share the same starting text. Re-reading cached text costs a tiny fraction of processing it fresh." >}}prompt cache{{< /tooltip >}}.
Same model, same tools, 195 messages growing to 198.
One reply rule near the top of `AGENTS.md` had changed.
The second request read 12,934 {{< tooltip text="The small word fragments that language models read, write, and bill by. In English prose, 1,000 tokens is roughly 750 words." >}}tokens{{< /tooltip >}} from cache and wrote 210,982 tokens cold.

In a standalone coding terminal, an occasional cache miss is a minor annoyance.
In a personal multi-agent {{< tooltip text="The host program wrapping a model API: it assembles the prompt, sends tool definitions, runs tool calls, and feeds results back." >}}harness{{< /tooltip >}} like [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom), [docs](https://docs.mindroom.chat/)), where I routinely run dozens of concurrent threads sharing `AGENTS.md`, `MEMORY.md`, and a skill catalog, one edit makes every active thread pay on its next turn.

Last week I wrote about cutting MindRoom's static tool-schema overhead in half in [Designing functions for AI isn't the same as designing them for humans]({{< ref "/post/designing-functions-for-ai" >}}).
Tool schemas are only Layer 0.
Once a conversation is running, token efficiency becomes a dynamic systems problem across four runtime layers: freezing the prefix, pruning on a clock, compacting while warm, and keeping raw bulk out of the prompt in the first place.

<div class="mr-context-layers" role="group" aria-label="Four layers of context management">
<noscript>
  <p><strong>Start of prompt: changes here cost the most</strong></p>
  <ol start="0">
    <li><a href="/post/designing-functions-for-ai/">Compact tool schemas</a>: Fewer, smaller tool definitions (previous post). 50% smaller.</li>
    <li><a href="#layer-1-freeze-the-system-prompt">Freeze the system prompt</a>: While the cache is warm, send edits as a diff. 99% cached.</li>
    <li><a href="#layer-2-prune-on-the-cache-clock">Prune on the cache clock</a>: Trim old tool output in batches, or once cold. 10 to 2 batches.</li>
    <li><a href="#layer-3-compact-while-the-cache-is-still-warm">Compact while warm</a>: Summarize history before the cache expires. 64% to 80% less input.</li>
    <li><a href="#layer-4-keep-bulk-out-of-the-prompt">Keep bulk out of the prompt</a>: Big outputs go to files, loops run in code. 31% smaller MCP.</li>
  </ol>
  <p><strong>End of prompt: changes here cost the least</strong></p>
  <p>The closer a change sits to byte zero, the more cached history it invalidates.</p>
</noscript>
</div>

{{< toc >}}

{{% callout note %}}
**TL;DR:** Because prompt caches match from the first byte, appending a small diff at the end of a conversation is often far cheaper than rewriting a shorter instruction near the front.
In an audit of my own agent traffic, 66% of cold cache-write cost came from prefix edits MindRoom made itself, against 14% from cache expiry.
MindRoom now treats context management as four connected layers from the front of the prompt to the back: freeze warm system prompts with append-only diffs, prune old tool output in batches or once cold, compact while the cache is still warm, and keep bulky outputs out of chat through file spilling and Code Mode.
{{% /callout %}}

## How a prompt cache works

Every time an AI agent takes a {{< tooltip text="One user message plus all the tool calls and model requests the agent runs to produce its reply." >}}turn{{< /tooltip >}}, the harness sends the whole conversation again as one long byte stream: tool definitions first, then the {{< tooltip text="The standing instructions prepended before the conversation, including the agent's role, rules, and any preloaded memory files." >}}system prompt{{< /tooltip >}}, then every earlier message and tool result, and finally the new user message.

Processing all of that text from scratch on every tool call would be slow and expensive, so model providers cache the leading {{< tooltip text="The exact leading sequence of bytes shared between an earlier request and a new one, starting from tool definitions and the system prompt." >}}prefix{{< /tooltip >}} for a {{< tooltip text="Time to live: how long a provider keeps a cached prefix in memory before evicting it, such as 5 minutes or 1 hour." >}}TTL{{< /tooltip >}} of five minutes to an hour or more.
When the next request starts with the same bytes and arrives before that timer runs out, the cache is {{< tooltip text="The provider still holds the earlier prefix in memory, so matching tokens are billed at the cheap cache-read rate." >}}warm{{< /tooltip >}} and only the newly added tail is written.
When the timer expires, or when a single character changes near the front, the cache goes {{< tooltip text="The provider cannot reuse the earlier prefix, so everything after the first changed byte is processed and billed fresh." >}}cold{{< /tooltip >}} from the mismatch onward.

On Claude Opus with one-hour extended caching, writing a token into cache costs {{< tooltip text="At MindRoom's configured Opus 5.5 list prices, one-hour cache writes cost 2x base input while cache reads cost 0.05x base input, a 40:1 per-token ratio." >}}40 times more than reading it from cache{{< /tooltip >}}.
That asymmetry shapes every layer in this post.

<div class="mr-prefix-cache" role="group" aria-label="A prompt cache matches from the front">
<noscript>
  <p><strong>A prompt cache matches from the front</strong></p>
  <ol>
    <li><strong>Warm next turn, nothing edited:</strong> About 99% read from cache. Only the new message is written. Tools, system prompt, and history all hit the warm cache.</li>
    <li><strong>AGENTS.md edited in place:</strong> 5.8% read (12,934 tokens), 94.2% written cold (210,982 tokens). One reply rule changed near the top of AGENTS.md. Tools stayed cached, but all 195 messages behind it were written cold.</li>
    <li><strong>Prompt held, edit appended as a diff:</strong> 98.6% to 99.0% read from cache, with about 1% for the tail and diff. The leading system prompt stays byte-identical while warm; a compact diff rides after the new user message. 48/48 turns obeyed.</li>
  </ol>
  <p>Step 2 shows the real 15-second trace (12,934 read, 210,982 written), and Step 3 shows the live Opus hold test across 15 edits.</p>
</noscript>
</div>

## What broke my prompt cache

Before changing any code, I pulled the numbers from my own usage ledger and wire logs.
In a heavy multi-day stretch on Claude Opus, {{< tooltip text="34,166 priced Opus 5.5 requests across 2.7 days (Nov 15 to 17, 2026) with one-hour extended caching enabled. Median input was 105,000 tokens (p90 249,000, p99 358,000) vs. 363 output tokens." >}}59% of spend went to cache writes{{< /tooltip >}}, with a median request reading roughly 105,000 input tokens just to write a few hundred output tokens.

My first guess was that the one-hour TTL wasn't holding up.
Server logs ruled that out: mid-run pauses stayed warm almost every time on the same upstream provider, while requests at **turn boundaries**, where MindRoom rebuilt the prompt, went cold a third to two thirds of the time.

{{< plot name="turnBoundary" caption="Share of large Claude requests that went cold, by the pause since the previous request and by whether a new turn had started (28,651 consecutive request pairs over 20,000 input tokens). Inside a turn the one-hour cache held. At turn boundaries, where MindRoom rebuilds the prompt, a third to two thirds went cold. Hover for counts." >}}

To see what changed at those turn boundaries, I hashed the wire payloads of a peak sample of cold requests and compared each one against the best-matching earlier request in the same session.[^audit-cuts]

{{< plot name="coldWriteCauses" caption="Where the cost of cold cache writes came from in a 2.57-hour sample of 204 cold requests (Nov 17, 2026), by the first part of the request that differed from the best-matching earlier one. Three causes MindRoom created itself add up to 66%, against 14% for a cache that had expired or never existed. Shares are rounded and sum to 99%. Hover for request counts." >}}

Three causes MindRoom created itself added up to **66% of cold cache-write cost**, while true cache expiry or first starts accounted for only **14%**.
Half of the cold-write bill came from edits to the leading system block (`AGENTS.md` and the skill catalog): every time a background skill review added a reference filename to a skill, the catalog changed for every open thread.
Another chunk came from `MEMORY.md` reloads and volatile per-turn context sitting before the conversation history, including a single backend restart that rewrote roughly 1.2 million cached tokens across warm threads because snapshots lived only in RAM.
The rest came from post-turn skill-learning {{< tooltip text="A side request that replays the conversation's existing prefix to perform a secondary task, like summarization or skill extraction, without altering the main thread." >}}forks{{< /tooltip >}} omitting one tool parameter (`background_after`) from their tool definitions, sending every fork cold despite identical tool names.

A smaller slice (11%) matched locally byte-for-byte yet still missed upstream, possibly from sibling writes still in flight, marker placement, or upstream normalization.
Even setting that aside, the diagnosis was unambiguous: tuning TTLs wouldn't fix a harness that kept mutating its own prefix.

## Layer 1: Freeze the system prompt

Because prefix caching hashes from byte zero, **the longer prompt is often the cheaper one**.
The obvious approach, which is what MindRoom itself did before this audit, is to rebuild the system prompt whenever `AGENTS.md` or `MEMORY.md` changes.
That saves a few bytes at the front and forces the provider to re-cache an entire conversation behind it.

MindRoom now uses [system-prompt holds](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/providers/pipeline/prompt_hold.py) and [frozen `MEMORY.md` snapshots](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/memory/_entrypoint_snapshots.py).
While a thread's cache is warm, MindRoom keeps sending the original leading system prompt unchanged and appends a compact unified diff {{< tooltip text="Anthropic only accepts a mid-conversation system message directly after a user message (before the next assistant reply). Placing it before the new user message triggers HTTP 400 on the direct API, and OpenRouter silently downgrades it to plain user text." >}}after the newest user message{{< /tooltip >}}.
Once the cache goes cold, or if a diff grows past 8,000 characters, MindRoom drops the hold and starts fresh from the updated prompt.

In live Opus tests across consecutive edits, reverts, and `MEMORY.md` updates, every turn obeyed the latest rule while keeping cache reads near **99%** on one-line edits; on a growing multi-line rule list, cache reads slid gently until the 8,000-character cap triggered one clean rewrite and jumped straight back up.[^hold-test]

{{< plot name="holdVsRewrite" caption="Share of each request read from cache while I edited the system prompt before every turn (live test, Claude Opus, one-hour cache). With one-line edits it stayed at 99% for 15 edits in a row. With a rule list that grew every turn it slid to 88%, until the diff passed 8,000 characters and the hold started over with one full rewrite. The dashed line is the in-place edit from the intro. Hover for token counts." >}}

There are two real tradeoffs.
Deleting a line from `MEMORY.md` quotes the removed line inside the diff until the hold resets, so prompt holds are a cache optimization rather than a redaction boundary.
And a long burst of multi-line edits pays a gradually growing per-turn write toll until the cap resets it, though still far less than rewriting a full coding thread.

Three companion guards keep the rest of the prefix stable.
Live enrichments such as GPS location and room activity are tagged volatile and rendered in a transient block on the latest turn so they are never cache-marked and never mutate earlier history.[^volatile-policy]
Deferred tools use native loading on Anthropic and a [portable BM25 `tool_search` plus `call_tool` wrapper](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/llm/tool_search.py) everywhere else, keeping the wire tool list byte-static so discovering a tool mid-turn never breaks the cache.
Finally, MindRoom places Anthropic's cache breakpoints through a [cache ladder](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/providers/cache_ladder.py) (tools, stable system prompt, and two trailing message rungs), sends per-agent cache routing keys on OpenAI and OpenRouter routes, and keeps identical tool schemas on background skill-learning forks.

## Layer 2: Prune on the cache clock

Once a thread is warm, mutating an earlier message inside the conversation history breaks the prefix just as surely as editing `AGENTS.md`.
A real desktop-control turn from my logs shows why naive pruning backfires: {{< tooltip text="74 sequential model calls carrying 63 screenshots (about 10 MB of base64), totaling 13.16 million input tokens." >}}63 screenshots stayed in context{{< /tooltip >}}, slowing each step from about 7 seconds to 18 seconds.

The obvious fix is a sliding window that drops the oldest screenshot on every step once it fills.
Each eviction breaks the cache at the removed image, so every subsequent step busts the prefix.

MindRoom puts pruning on the same [prompt-cache warmth clock](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/llm/prompt_cache.py) that governs prompt holds.
For in-turn screenshots, [batch image pruning](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/message_content.py) uses hysteresis: screenshots accumulate up to 10, then adding an 11th triggers a batch that keeps the newest 2, so most consecutive steps stay warm between batches.

{{< plot name="screenshotHysteresis" caption="Deterministic 30-step policy comparison inspired by the real 63-screenshot desktop slowdown. With one screenshot per step and byte limits inactive, MindRoom's 10-to-2 count rule prunes at steps 11, 20, and 29. Markers show prefix cache busts from image eviction. Hover for step details." >}}

For bulky text results, [sticky tool-output pruning](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/tool_pruning.py) waits until a turn is already cold, or until the context window is about to force compaction, then replaces old outputs stickily so subsequent replays stay byte-identical.
Nothing is deleted from storage: each placeholder embeds a handle for [`read_tool_output`](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/custom_tools/read_tool_output.py) so the model can fetch back any omitted line range on demand.[^pruning-caps]

Three smaller boundary rules follow the same logic.
Inline voice audio stays in the prompt only until the model has answered it, after which it becomes a byte-stable attachment note so implicit caches stay warm across later tool steps.
After a {{< tooltip text="A 2.1 MB JSON file (~694,000 tokens) triggered an 800,000-token request before the cap landed." >}}2.1 MB JSON attachment{{< /tooltip >}} once auto-inlined straight into a prompt, MindRoom capped auto-inlined text attachments at 50 KiB and all auto-inlined files at half of remaining context headroom.
And MindRoom's optional model-downgrade judge only considers switching a simple thread to a cheaper model once the current model's cache is already cold, when switching wastes zero cached prefix.

## Layer 3: Compact while the cache is still warm

Long conversations eventually hit the context limit and need {{< tooltip text="Replacing older messages in a conversation with a concise summary or provider checkpoint so the thread can continue within the model's context window." >}}compaction{{< /tooltip >}}.
How a harness compacts turns out to be a cache decision as much as a summarization problem, and it breaks into two separate choices: *which method* summarizes the history, and *when* it runs.

### Three compaction methods and their tradeoffs

| Method | Cache reuse | Thinking traces | Portability | Main tradeoff |
|---|---|---|---|---|
| Detached (cold) | None (fresh request) | Lost | Any model, readable text | Cheapest once cold and allows a cheaper summarizer, but wastes warm caches |
| Warm-cache fork | High (replays warm prefix) | Included | Any cached route, readable text | Needs strict persona/tool suspension; pricier than detached once cold |
| Native provider API | High (server-side) | Included (full internal) | Provider-locked, opaque checkpoint | Best quality and zero prompt-leak risk, but uneven route support |

The standard pattern is detached compaction: take the transcript, wrap it in a standalone summarization prompt, and send a fresh request.
Coding harnesses like Pi do this deliberately (`cacheRetention: "none"`, with the comment *"Avoid cache writes for one-off summaries"*).
When a thread's cache is already cold, detached compaction wins on cost and lets you summarize with a cheaper model.
When the cache is warm, detached compaction throws away the cached prefix, pays full uncached input rates to re-read every turn, and loses the model's {{< tooltip text="Hidden or encrypted chain-of-thought blocks that reasoning models produce before answering. Clients normally cannot feed raw internal reasoning into a standalone summary prompt." >}}thinking traces{{< /tooltip >}}, because providers hide or encrypt reasoning blocks from plain-text client transcripts.

When the cache is warm, [warm-cache fork compaction](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/summary_fork.py) replays the same model, tool definitions, system prompt, and messages byte-for-byte, appending a transient handoff directive at the end.
Because it stays inside the same warm conversation, it reuses both the cached prefix and provider-replayable thinking traces, while producing a plain-text summary that works on any model.
The prompt-drafting subtlety is that the model is still wearing its agent persona with all tools attached, so the directive must suspend persona, rules, and tool use or the model copies `AGENTS.md` into the handoff or tries to call a tool.
If the cache is cold, oversized, or attempts a tool call, MindRoom falls back cleanly to detached XML compaction.
In live A/B tests across four routes, warm-fork compaction cut compaction input cost by **64% to 80%** while matching detached summaries in blind quality judgments with zero stray tool calls.[^fork-eval]

My preferred option wherever a route supports it is **native server-side compaction** (Anthropic Messages and OpenAI Responses).
Native compaction reuses the warm cache, operates directly over internal thinking traces that the client never sees, and carries zero risk of persona leakage or stray tool calls.
Its downside is lock-in and patchy routing: checkpoints are opaque and provider-specific, OpenRouter's Chat Completions endpoint bills Claude compaction without returning the checkpoint block, and Gemini offers no plain-call native compaction endpoint.[^provider-quirks]
MindRoom therefore stores native checkpoints non-destructively on assistant messages rather than deleting canonical history, so switching models mid-thread falls back cleanly to portable text history, and Claude checkpoints can even seed later text compaction.

### When to compact: between turns, mid-turn, and before expiry

Those three methods can fire at three different points in a thread's lifecycle.
Between turns, MindRoom checks the context budget before the next reply and picks native compaction, a warm fork, or detached XML based on route support and whether the cache is warm.
Inside a long debugging loop, [mid-turn compaction](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/mid_turn_compaction.py) checks every request against the replay budget and also exposes a `compact_context` tool so an agent can compact proactively right after finishing a large phase, rewriting the active loop to `[system, current prompt, summary]` so the system and tool prefix stay cached.

Finally, because MindRoom already tracks conservative cache expiry bounds per route, [idle auto-compaction](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/idle_compaction.py) handles quiet threads before their cache lapses.
If an unresolved thread has crossed its compaction threshold and goes quiet, waiting until I reply hours later forces a cold re-read of the entire uncompacted conversation.
Instead, MindRoom schedules an idle sweep right before conservative cache expiry, compacting via a native checkpoint where supported or a warm fork otherwise, and skipping resolved or already-cold threads with zero provider calls.[^idle-prior-art]

Building idle compaction exposed two real limits.
First, if I never return to the thread, I paid for a warm summary nobody read; skipping resolved threads and requiring a sizable history narrows that waste without eliminating it.
Second, idle timers only pay on **fixed-TTL caches**.
On RAM-only implicit caches such as Gemini 4 through Google AI Studio, server memory pressure evicts large prefixes unpredictably, with live cache hits dropping sharply around two minutes.
Scheduling an idle sweep on an elastic cache just triggers a cold write for nothing, so MindRoom gates automatic idle compaction strictly to routes with explicit fixed TTLs (Anthropic, OpenAI extended retention, or Ollama with a positive keep-alive) and skips elastic routes before even opening SQLite.

## Layer 4: Keep bulk out of the prompt

Even a spotless prompt cache cannot save you if a model runs `cat` on a huge log file and permanently inflates every remaining turn of the thread.
The cheapest token is still the one the model never reads.

MindRoom stops raw bloat at the source through [unified output auto-spilling](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/tool_system/output_files.py): any tool or shell result over 50 KiB (or 2,000 shell lines) spills atomically to disk, returning an 8 KiB preview, the saved path, and a hint to inspect ranges with `read_file` or `grep`.
When an agent already expects bulky output, it can pass `mindroom_output_path` up front to write directly to disk and keep the entire payload out of context.

For tasks that loop over APIs, paginate, or filter large responses, [Code Mode](https://docs.mindroom.chat/tools/code-mode/) ([`code_mode`](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/custom_tools/code_mode.py)) runs a shell-free, turn-scoped persistent Python REPL (backed by Monty, alongside `mindroom-agent python` in shell mode).
The agent batches tool calls in Python, filters the raw responses in memory, and prints only a short summary into context.
Per-tool `defer: code_mode` keeps authorized heavy toolkits off the provider's wire tool list completely, and display-only schema compaction inside `describe_tool()` cut an external MCP catalog's tool descriptors by **31%** without touching runtime validation.
In a 5-model live MCP benchmark against Pi 1.7.0, MindRoom had a similar pass rate and total token count while running noticeably faster, and used **10% fewer tokens** outside one large-log task where MindRoom's generous 50 KiB stdout threshold let models print raw logs inline (a useful reminder that the inline spill cap itself matters).[^code-mode-bench]

{{< plot name="codeModeTasks" caption="Total tokens per task across five model runs per arm in the 40-run live MCP benchmark. Percentages compare MindRoom Code Mode with Pi 1.7.0. The large-log task is the outlier: the 50 KiB stdout cap let raw logs reach the prompt, and MindRoom used 102.6k more tokens. Hover for token totals and pass counts." >}}

Three more source-level filters round out Layer 4.
As I covered in [Native harness tools]({{< ref "/post/native-harness-tools" >}}), bounded worker tasks run in minimal subagents with a tiny bootstrap prompt and one Bash tool, skipping eager memory recall after an audit showed **57%** of memory-recall judge calls were being spent on minimal children that never injected recalled memory into their prompts.
Both desktop accessibility trees and browser snapshots are condensed and diffed across repeated reads so the model sees only what changed, alongside declarative action batching and screenshot-free steps.
And scheduled `watch_script` triggers poll external APIs or pull requests in durable Python scripts, spending zero LLM tokens until a condition fires.

## The whole map, and what to check first

Putting all four runtime layers next to Layer 0 shows the full discipline, and separates what is measured today from what landed too recently for long-run production curves:

| Layer | Core rule | MindRoom mechanisms | Status |
|---|---|---|---|
| 0. Tool schemas | Design for models, not REST endpoints | `action=` consolidation, read/write splits, small-model evals | Measured ([previous post]({{< ref "/post/designing-functions-for-ai" >}})) |
| 1. Freeze prefix | Never edit a warm prompt in place | Prompt holds + `MEMORY.md` diffs, volatile context split, static `call_tool` search, cache ladder | Measured (audit + live hold tests above) |
| 2. Prune on clock | Batch or wait until cold, keep lossless | 10-to-2 screenshot hysteresis, cold-only sticky tool pruning + `read_tool_output`, one-shot audio, file caps | Shipped (fixed real desktop & attachment spikes; long-run share unmeasured) |
| 3. Compact warm | Keep cache + thinking traces when warm | Warm-cache fork, mid-turn + `compact_context`, native checkpoints, fixed-TTL idle compaction | Fork measured; native + idle newly shipped |
| 4. Keep bulk out | Don't load raw payloads into chat | 50 KiB auto-spill + `mindroom_output_path`, Monty `code_mode` + `defer: code_mode`, minimal subagents, AX/browser diffs, `watch_script` | Measured (MCP descriptors, 5-model Code Mode benchmark, minimal recall audit) |

As a rough directional check, Opus cache writes sat at 59% of spend in the pre-hold window here, versus 35.7% in the later window from my [previous post]({{< ref "/post/designing-functions-for-ai" >}}).
Those are different workload weeks with schema cuts and prompt holds landing in between, and I have not yet rerun the per-cause wire-log audit, so treat that drop as encouraging rather than a controlled before-and-after.

If you build or operate an AI agent harness and want one concrete habit to adopt tomorrow, start with the check that uncovered all of this for me: log the wire bodies of two large requests that went cold seconds apart in the same session, and diff the first mismatching byte across tools, system prompt, and messages before touching a single TTL setting.
Once you treat prompt-cache warmth as first-class state rather than an API flag, every new feature starts with the same two questions: does this belong in context at all, and what does it do to the cache clock?

[^audit-cuts]: Four distinct log cuts appear in this section and shouldn't be mixed.
  The 59% cache-write share covers 34,166 priced Opus requests over 2.7 days (Nov 15 to 17, 2026).
  The mid-run check (122 of 123 pauses of 15 to 60 minutes warm) and the 28,651 consecutive-pair turn-boundary chart come from seven days of server usage logs on Opus.
  The 204-request cold-write breakdown comes from a 2.57-hour peak wire-log slice across 114 sessions on Nov 17, 2026 (covering Opus and Fable, on a day with frequent `AGENTS.md` and skill edits: 8 distinct skill-catalog versions, 7 threads rewriting ~1.2M tokens within two and a half minutes of a restart, and 16 of 16 skill-review forks going cold).
  Exact shares vary from day to day, but application-level prefix churn dominated TTL expiry by a wide margin.
[^hold-test]: Live Opus prompt-hold verification on a throwaway deployment: 48/48 turns obeyed across 15 one-line `AGENTS.md` edits (16 rule states including 9/9 reverts) at 98.6% to 99.0% cache read; 5/5 obeyed on `MEMORY.md` edits and 5/5 on deletions with zero extra file reads; 32/32 obeyed on a growing rule list with deletions every fourth turn, sliding from 97% to 88% cache read (peaking at ~3,200 written tokens on turn 12) before crossing the 8,000-character cap on turn 13 (one 17% rewrite, then back above 96%).
[^volatile-policy]: In code, hook enrichments declare `cache_policy="stable"` or `cache_policy="volatile"`; volatile entries render inside `<mindroom_transient_context>` on the newest turn only, and Anthropic's cache ladder explicitly skips transient blocks.
[^pruning-caps]: Sticky tool-output pruning targets text results of 2 KiB or larger; on-demand `read_tool_output` calls are capped at 14,000 bytes per paged read.
[^fork-eval]: Warm-cache fork compaction A/B numbers: 90% to 99.99% cache hits and 64% to 80% lower compaction input cost across four routes; 120 blind, position-swapped pairwise quality judgments over 10 real multi-tool sessions scored 63 to 57 pooled (29 to 19 on the 4 prompt-tuning sessions, 34 to 38 on the 6 held-out sessions) with 0 of 30 stray tool-call attempts.
  When the cache is already cold, a fork is 30% to 70% more expensive than detached summarization because it carries the full system prompt and tool schemas, which is why MindRoom fails closed to detached XML when cold.
[^provider-quirks]: Native compaction (Anthropic `compact_20260112` / `compact-2026-09-04` and OpenAI Responses `context_management`) has sharp routing edges.
  OpenRouter supports native compaction on its Anthropic Messages (`/api/v1/messages`) and OpenAI Responses endpoints, not on Chat Completions, where Claude still performs and bills compaction without returning the checkpoint block to the client.
  Google's Gemini API currently offers no plain-call native compaction endpoint.
[^idle-prior-art]: Idle compaction fires right before conservative cache expiry (about 3 minutes 24 seconds on a 5-minute route, or 50 minutes on a 1-hour route).
  It is not unique to MindRoom; coding harnesses such as Claude Code also implement gated idle-compaction paths.
  MindRoom pairs it with fixed-TTL route detection (`PromptCachePolicy.fixed_ttl`) so elastic caches are skipped automatically.
[^code-mode-bench]: Controlled 5-model, 40-run live MCP benchmark (8 ops tasks over a 22-tool MCP catalog): display-only `describe_tool()` compaction shrank catalog descriptors by 31.0% (2,838 to 1,957 `o200k_base` tokens) and cut MindRoom's paired total tokens by 9.5% (13.7% excluding `large_log_needle`) and median loop time by 29.5% (13.14s to 9.26s).
  Against Pi 1.7.0 on the same 40 runs: 37/40 vs. 38/40 pass rate, 1,360k vs. 1,358k total tokens, 15.7% faster median loop (9.26s vs. 10.98s), and 10.1% fewer tokens (894k vs. 995k) outside `large_log_needle`, where MindRoom's 50 KiB stdout threshold let models print ~50 KB of raw logs inline (+102.6k tokens on that task).
  In the separate memory-recall audit, skipping eager recall in minimal mode eliminated 57% of judge calls (64% of its tokens).

<script type="module" src="context-diagrams.js"></script>

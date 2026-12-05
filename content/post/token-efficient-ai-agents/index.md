---
title: "Making AI agents token-efficient: four layers most tools ignore 🧱"
subtitle: >-
  A prompt cache matches from the first byte, so where an edit lands matters more than how long the prompt is.
summary: >-
  A visual guide to the four runtime layers that decide what an AI agent pays for each model request: a frozen system prompt, pruning on the cache clock, compaction while the cache is warm, and keeping bulk output out of the prompt.
  It starts from one incident where a single changed rule in AGENTS.md made Claude write 210,982 tokens cold, and shows how MindRoom avoids that.
date: 2026-12-02
draft: true
math: true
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

These days I run [15 to 40 coding sessions in parallel]({{< ref "/post/orchestrating-orchestrators" >}}), all inside [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom), [docs](https://docs.mindroom.chat/)), the {{< tooltip text="The host program wrapping a model API. It assembles the prompt, sends tool definitions, runs tool calls, and feeds the results back." >}}harness{{< /tooltip >}} I build.
At that scale, small habits in how an agent resends its context turn into a large share of the bill.
The clearest example in my logs is two Claude requests that went out 15 seconds apart.
The second one wrote 210,982 tokens cold, because I had changed one reply rule in `AGENTS.md`.
In a later test, I kept the old rule in place and appended the edit at the end of the conversation instead.
Cache hits stayed near 99%, and the model still followed the new rule on every turn.
That result runs through this whole post.
**A longer prompt with a small edit at the end is often far cheaper than a shorter prompt with an edit near the start.**

In [Designing functions for AI isn't the same as designing them for humans]({{< ref "/post/designing-functions-for-ai" >}}), I cut my tool schemas in half, and those schemas stay fixed for an entire conversation.
This post covers the four runtime layers that keep moving while the conversation runs.

<div class="mr-context-layers" role="group" aria-label="Four layers of context management">
<noscript>
  <p><strong>Four layers of context management</strong></p>
  <p>Four runtime decisions on top of compact tool schemas:</p>
  <ol start="0">
    <li><a href="/post/designing-functions-for-ai/">Compact tool schemas</a>: Fewer, smaller tool definitions (previous post).
      50% smaller.</li>
    <li><a href="#layer-1-freeze-the-system-prompt">Freeze the system prompt</a>: Hold the prefix while warm, send edits as a tail diff.
      99% warm hits.</li>
    <li><a href="#layer-2-prune-on-the-cache-clock">Prune on the cache clock</a>: Drop media in batches, replace old text once cold.
      3 busts vs. 20.</li>
    <li><a href="#layer-3-compact-while-the-cache-is-still-warm">Compact while warm</a>: Fork the warm prefix and keep tool outputs recallable.
      64% to 80% cheaper.</li>
    <li><a href="#layer-4-keep-bulk-out-of-the-prompt">Keep bulk out of the prompt</a>: Spill big outputs to disk, filter loops in code.
      50 KiB cap.</li>
  </ol>
  <p>Layers 1 through 3 follow one rule: respect the prefix and the cache clock.</p>
</noscript>
</div>

{{< toc >}}

## How a prompt cache works

Agent costs make more sense once you separate two units that are easy to blur together.
A {{< tooltip text="One user message plus all the tool calls and model requests the agent runs to produce its reply." >}}turn{{< /tooltip >}} is one message from me plus everything the agent does to answer it.
A model request is a single call to the provider's API.
One turn often triggers dozens of model requests, because the agent calls a tool, reads the result, and then asks the model what to do next.
Every one of those requests sends the whole conversation again.
The tool definitions come first, then the {{< tooltip text="The standing instructions sent before the conversation. They hold the agent's role, rules, and any preloaded memory files." >}}system prompt{{< /tooltip >}}, then every earlier message and tool result, and finally the newest message.

Processing all of that from scratch on every request would be slow and expensive.
Providers therefore keep the start of each request, the {{< tooltip text="The exact leading sequence of bytes shared by an earlier request and a new one. It starts with the tool definitions and the system prompt." >}}prefix{{< /tooltip >}}, in a cache.
The match starts at byte zero and stops at the first byte that differs.
Each cached prefix also has a cache timer, or {{< tooltip text="Time to live: how long a provider keeps a cached prefix before evicting it, such as 5 minutes or 1 hour." >}}TTL{{< /tooltip >}}, that ranges from five minutes to an hour or more.
If the next request starts with the same bytes and arrives before the timer runs out, the cache is {{< tooltip text="The provider still holds the earlier prefix, so matching tokens are billed at the cheap cache-read rate." >}}warm{{< /tooltip >}}, and the provider reads the matching part at a steep discount.
If one character changes near the start, everything after that character is {{< tooltip text="The provider cannot reuse the earlier prefix, so everything after the first changed byte is processed, billed at the cache-write rate, and cached again." >}}written cold{{< /tooltip >}}, as if the provider had never seen it.

The gap between those two prices is large.
On Claude Opus with one-hour caching, writing a token to the cache costs {{< tooltip text="At MindRoom's configured Opus 5.5 list prices, a one-hour cache write costs 2x the base input price and a cache read costs 0.05x. That is a 40 to 1 ratio per token." >}}40 times more than reading it{{< /tooltip >}}.

<div class="mr-prefix-cache" role="group" aria-label="How a prompt cache matches bytes and counts down">
<noscript>
  <p><strong>How a prompt cache matches bytes and counts down</strong></p>
  <p>A hit needs two things: identical leading bytes from byte 0, and time left on the cache clock.</p>
  <ol>
    <li><strong>Warm hit:</strong> The next request arrives with the same leading bytes and 59:45 left on the clock.
      About 99% is read from cache, only the new tail writes, and the clock resets to 60:00.</li>
    <li><strong>Edit near start:</strong> The clock is still warm at 59:45, but an edited reply rule in <code>AGENTS.md</code> stops the scan early.
      Tools stay cached (5.8%, 12,934 tokens), while the rest writes cold (94.2%, 210,982 tokens at 40x).</li>
    <li><strong>Clock runs out:</strong> The prefix bytes are identical, but after 65 minutes idle the clock reads 00:00 and the cache is gone.
      Nothing is read from cache, the whole request writes cold at 40x, and a fresh clock starts.</li>
    <li><strong>Edit at tail:</strong> The leading system prompt stays byte-for-byte frozen while warm, and a short diff goes after the new message.
      Cache reads stay at 98.6% to 99.0%, the clock resets, and 48 of 48 turns obeyed.</li>
  </ol>
  <p>Schematic byte stream with a 1-hour cache clock.
    Step 2 shows one 15-second production trace (12,934 read, 210,982 written).
    Step 4 shows the live Opus hold test across 15 edits.</p>
</noscript>
</div>

Step 2 in that diagram is a real trace from my logs.
Two of my requests to Claude went out 15 seconds apart on a one-hour cache.
They used the same model and the same tools, and the conversation grew from 195 messages to 198.
The only other change was one reply rule near the top of `AGENTS.md`.
The second request read 12,934 {{< tooltip text="The small word fragments that language models read, write, and bill by. In English prose, 1,000 tokens is roughly 750 words." >}}tokens{{< /tooltip >}} from cache and wrote 210,982 tokens cold.
One edited line made me pay for the whole conversation again.

### The break-even math

That price gap turns every edit to a warm prompt into a small investment decision.
Say I want to delete $D$ tokens, and $S$ cached tokens sit behind them.
Call the cache-read price $r$ and the cache-write price $w$.
Every warm request after the deletion is $D$ tokens shorter, which saves $D \cdot r$.
The first request after the deletion, though, has to write all $S$ tokens behind it at $w$ instead of reading them at $r$, which costs an extra $S \cdot (w - r)$ once.
The deletion only pays for itself after $N = \frac{w - r}{r} \cdot \frac{S}{D}$ warm requests.

At a 40 to 1 write-to-read ratio, the first factor is 39.
Deleting 1,000 tokens ahead of 100,000 cached tokens therefore takes 3,900 warm requests to pay back.
Even deleting 10% of a cached prompt from the start takes 351 requests, and deleting half of it still takes 39.
Few warm stretches last that long, so trimming a warm prompt usually loses money.[^break-even]
The rest of this post follows from that equation: put changes at the end, make them in large batches, or wait until the cache has gone cold anyway.

<div class="mr-break-even" role="group" aria-label="Interactive break-even calculator for prompt cache edits">
<noscript>
  <p><strong>When does a deletion pay off?</strong>
    Deleting D tokens from a warm prompt with S cached tokens behind them breaks even after N = (w - r) / r × S / D warm requests, where w / r is the write-to-read price ratio.</p>
  <p>At a 40:1 ratio, a 1-line edit near the start (D = 1,000, S = 100,000) takes 3,900 warm requests.
    Dropping 1 of 10 images (D = 10,000, S = 90,000) takes 351, dropping half (D = 50,000, S = 50,000) takes 39, and a batch prune of 8 of 10 (D = 80,000, S = 20,000) takes 9.75.
    Typical remaining warm stretches in agent threads run 5 to 30 requests.</p>
</noscript>
</div>

### Where caches break in practice

When I first went looking for wasted tokens, I assumed the cache timer was expiring too early.
My server logs said otherwise.
Across 28,651 consecutive pairs of large Opus requests, same-turn requests stayed warm 98% of the time under five minutes and 94% at 5 to 60 minutes, while new-turn requests went cold 32% and 67% of the time.[^audit-cuts]
A new turn is exactly when a harness rebuilds the prompt.
To see what changed at those boundaries, I hashed the request bodies of a sample of cold requests and compared each one with the closest earlier request in the same session.

{{< plot name="coldWriteCauses" caption="Where the cost of cold cache writes came from in a 2.57-hour sample of 204 cold requests (Nov 17, 2026), by the first part of the request that differed from the best-matching earlier one. Edits to the leading system block alone were 50%. All three causes MindRoom created itself add up to 66%, against 14% for caches that had expired or didn't exist yet. Shares are rounded and sum to 99%. Hover for request counts." >}}

Two thirds of the cold-write cost came from MindRoom's own edits, and only 14% came from caches that had expired or never existed.
Another 11% missed even though the bytes matched, and I still don't know why.[^unexplained]
The self-inflicted part falls into three general classes that any harness can hit:

1. **Editing shared instructions ahead of history.** An agent edits `AGENTS.md`, or a background review adds a filename to a skill, and the system prompt of every open thread changes.
   Each of those threads then writes its whole history cold on its next turn.
2. **Reloading preloaded memory or volatile context ahead of history.** A memory file reloaded into the system prompt after every change moves the first changed byte to the very start.
   So does a timestamp rendered above the conversation.
3. **Sending side requests with slightly different tools.** Summarizers and background forks replay the conversation, and because tool definitions come first, one missing parameter makes the entire side request miss.

None of these is a timer problem, and a longer TTL would not have fixed any of them.

## Layer 1: Freeze the system prompt

While a thread's cache is warm, I treat everything ahead of the conversation tail as append-only.
The tools, the system prompt, and the earlier history stay exactly as they were sent, and anything new goes at the end.

### Hold instructions and memory, append edits as a diff

MindRoom used to rebuild the system prompt whenever `AGENTS.md` or `MEMORY.md` changed.
That kept the prompt short and current, and it also made every open thread write its history cold.
Now a [prompt hold](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/providers/pipeline/prompt_hold.py) keeps sending the original system prompt, unchanged, for as long as the thread's cache is warm.
Preloaded memory works the same way: each thread keeps its own [`MEMORY.md` snapshot](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/memory/_entrypoint_snapshots.py), persisted so that a backend restart doesn't reset it.
Any edit to either file goes in as a short unified diff {{< tooltip text="Anthropic only accepts a mid-conversation system message directly after a user message, before the next assistant reply. Placing it before the new user message returns HTTP 400 on the direct API, and OpenRouter silently turns it into plain user text." >}}after the newest user message{{< /tooltip >}}.
Once the cache goes cold, or the diff grows past 8,000 characters, the hold resets and the next request sends the updated prompt in full.

This is roughly what the model sees at the end of the request after I change one reply rule:

````text
MindRoom system prompt update.
Your system prompt changed since this conversation began.
This message replaces every earlier system prompt update in this conversation.
Where it and the system prompt differ, this message is in force.
Change the system prompt as this diff shows:
```diff
 ## Replies
-Keep answers under three bullets.
+Include a one-line summary at the end of long answers.
```
````

I wasn't sure a model would obey a rule that only shows up as a diff near the end of a long request, so I tested it live on Opus.
Across 15 one-line edits to `AGENTS.md`, including reverts, all 48 turns followed the latest rule while cache reads stayed between 98.6% and 99.0%.[^hold-test]
A rule list that grew on every turn was harder on the cache, with reads sliding to 88% as the diff got longer.
On Turn 13 the diff passed 8,000 characters, the hold reset with one full rewrite at 17% cached, and reads went back above 96% right after.

{{< plot name="holdVsRewrite" caption="Share of each request read from cache while I edited the system prompt before every turn (live test, Claude Opus, one-hour cache). With one-line edits it stayed near 99% for 15 edits in a row. With a rule list that grew every turn it slid to 88%, until the diff passed 8,000 characters on Turn 13 and the hold started over with one full rewrite. Hover for token counts." >}}

Deletions come with one caveat.
When I delete a line, the model stops following it (5 of 5 times in my tests), but the deleted text stays quoted in the diff until the hold resets.
Prompt holds save cache, and they are not a way to redact a secret from the prompt.

### Keep tool lists byte-identical

Tool definitions sit at the very start of every request, so one changed definition writes the entire conversation cold.
Tools that load on demand therefore never change the list itself.
On Anthropic they sit behind native tool loading.
Everywhere else they sit behind a fixed pair of meta-tools, [`tool_search` and `call_tool`](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/llm/tool_search.py), that find and run a tool without adding it to the list.
Side requests such as background skill reviews also send exactly the same tool definitions as their parent thread, down to the last parameter.[^prefix-guards]

### Quarantine volatile context to the tail

Some context changes on every turn by nature: the current time, my GPS location, or the live state of a device.
MindRoom renders that kind of context in a transient block on the newest turn only, after the cached history and never ahead of it.[^volatile-policy]
It can change as often as it likes without moving the first changed byte into the conversation.

## Layer 2: Prune on the cache clock

The break-even math says that trimming a small piece from the middle of a warm history is the worst case: $D$ is tiny and $S$ is everything behind it.
That leaves two sensible options.
I can drop a large batch at once, so one rewrite buys a long stretch of shorter requests.
Or I can wait until the cache is cold, when the rewrite costs nothing extra because everything gets written cold anyway.

### Hot path: drop screenshots in batches

Never pruning gets expensive quickly in desktop control.
In one turn from my logs, {{< tooltip text="74 model calls in a row carrying 63 screenshots (about 10 MB of base64), for 13.16 million input tokens in total." >}}63 screenshots stayed in context{{< /tooltip >}} across 74 model calls, and each step slowed from about 7 seconds to 18.

The obvious fix is a sliding window that keeps the last 10 screenshots and drops the oldest one on every step after that.
Dropping the oldest screenshot changes the middle of the request, though, so once the window is full, every single step goes cold from that screenshot on.
At 40 to 1 pricing, dropping 1 of 10 cached screenshots needs over 350 warm requests just to recoup the rewrite, and a desktop turn never gets anywhere near that.

MindRoom uses a [batch rule](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/message_content.py) instead.
Screenshots pile up to 10, and when the 11th arrives, a batch is dropped and only the newest 2 stay.
The cache breaks once, and the next eight steps stay warm.
In a 30-step simulation, the sliding window broke the cache 20 times and the batch rule broke it 3 times.

To be honest about the result: on tokens alone, the batch rule mostly breaks even over its own cycle.
Its real win is latency, because each step drops from 18 seconds back toward 7 without paying for 17 extra cache rewrites.

{{< plot name="screenshotHysteresis" caption="A 30-step simulation based on the 63-screenshot desktop slowdown, with one screenshot per step and byte limits off. The 10-to-2 rule prunes at steps 11, 20, and 29. Markers show where evicting a screenshot broke the cache. Hover for step details." >}}

### Cold path: swap large text results once the cache is cold

Large text results from tools, 2 KiB or more, get the opposite treatment.
MindRoom [leaves them untouched](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/tool_pruning.py) while the cache is warm.
Once the cache has gone cold, or right before the context window forces a compaction, each old output is swapped for a short placeholder.
The placeholder never changes afterwards, so every later request sends the same bytes and the new prefix stays warm.

Nothing is deleted along the way.
Each placeholder carries a handle for [`read_tool_output`](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/custom_tools/read_tool_output.py), a tool that fetches the stored output back, so the model can reread any part it still needs.[^pruning-caps]
In the replayed history, a pruned result looks like this:

```text
[Earlier tool output omitted from replay (31,420 bytes).
Call read_tool_output(tool_call_id="call_8a91f", message_id="msg_412") if needed.]
```

## Layer 3: Compact while the cache is still warm

At first glance this layer seems to contradict the previous one, which said to leave warm history alone.
The difference is what happens to the history afterwards.
Pruning early rewrites history the agent still needs, while {{< tooltip text="Replacing older messages in a conversation with a short summary or provider checkpoint, so the thread can continue within the model's context window." >}}compaction{{< /tooltip >}} replaces it entirely.
Compacting while the cache is warm lets the provider read that history cheaply one last time before the summary takes its place.

### How to compact cheaply

Many harnesses compact with a detached request.
They take the transcript, wrap it in a summarization prompt, and send it as a fresh request.
Pi does this on purpose, with `cacheRetention: "none"` and the comment *"Avoid cache writes for one-off summaries"*.
That choice makes sense once the cache is cold, because it's cheap and works with a cheaper summary model.
When the cache is warm, it throws away a cached conversation and pays full price to read it again.
It also loses the model's {{< tooltip text="Hidden or encrypted chain-of-thought blocks that reasoning models produce before answering. Clients normally cannot feed raw internal reasoning into a standalone summary prompt." >}}thinking traces{{< /tooltip >}}, because providers hide or encrypt them from the client.

When the cache is warm, MindRoom [forks the conversation](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/summary_fork.py) instead.
The fork sends the same model, tools, system prompt, and messages as the thread, plus a short handoff instruction at the end.
It reuses the cached prefix and any thinking traces the provider can replay, and the result is still a plain-text summary that works on any model.
The catch is that the model is still the agent, with every tool attached, so the handoff instruction has to stop it from carrying on with the work.
If it tries a tool call anyway, or the cache is already cold, MindRoom falls back to a detached summary.
In live A/B tests on four model and provider setups, the fork cut compaction input cost by 64% to 80%, and 120 blind comparisons rated its summaries a tie with detached ones.[^fork-eval]

Where a provider offers it, I prefer native compaction on the provider's servers, through the Anthropic Messages or OpenAI Responses APIs.
It reuses the warm cache, works on reasoning I never see, and has no handoff prompt for the agent to misread.
Support is uneven, and some routes compact and bill without returning the result.[^provider-quirks]
The checkpoints are also opaque and tied to one provider, so MindRoom stores them alongside the assistant messages and keeps the full, portable history next to them.
When I switch models mid-thread, MindRoom falls back to that plain-text history.

| Method | Cache reuse | Thinking traces | Portability | Main tradeoff |
|---|---|---|---|---|
| Detached | None | Lost | Any model, readable text | Cheapest once cold, wastes a warm cache |
| Warm-cache fork | High | Included where replayable | Any model, readable text | Must stop the agent from working or calling tools |
| Native provider API | High | Included | One provider, opaque checkpoint | No handoff-prompt risk, uneven support |

### How to compact without losing exact detail

A cheap summary still has to keep the details that matter.
In seven days of my logs, 347 compactions had follow-up turns, and 122 of them (35.2%) were followed by the agent repeating an exact tool call it had already made.
Summaries naturally drop raw rows, file paths, and error text, so the agent went back and fetched them again.

[mindroom#4720](https://github.com/mindroom-ai/mindroom/pull/4720) attacks that from three sides.
[`read_tool_output`](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/tool_output_lookup.py) can now search and fetch verbatim tool outputs that sit behind a compaction summary.
The summarizer is told to cite the exact tool-call handle for every result that later work depends on.
And the agent can call `compact_context`, a tool that compacts on demand, with a focus that says what the summary should keep, which works well at the boundary between subtasks.

In an A/B evaluation across four models, with no hint anywhere in the prompt to use recall, exact recall after automatic compaction rose from 4/8 to 8/8 target rows (0/4 to 4/4 runs getting both target rows right).[^recall-eval]
Redundant re-fetches dropped 80% (from 10 to 2), and input tokens on the third turn fell 31.6% (from 106k to 72.5k).

<div class="mr-compaction-flow" role="group" aria-label="How compaction hits the cache and keeps exact detail">
<noscript>
  <p><strong>How compaction hits the cache, and keeps exact detail</strong></p>
  <ol>
    <li><strong>Detached summary:</strong> 0% cache reuse, 100% cold input.
      The transcript is copied into a fresh summary request.
      Cheap once a cache is already cold, but wasteful while warm, and hidden thinking traces are lost.</li>
    <li><strong>Warm-cache fork:</strong> 90% to 99.99% read from cache, 64% to 80% cheaper input.
      Forking the live prefix reuses the warm cache and replayable thinking traces.
      If the model tries a tool call, MindRoom falls back to a detached summary.</li>
    <li><strong>Summary plus exact recall:</strong> 8/8 target rows recalled (vs. 4/8), 80% fewer redundant re-fetches.
      Summaries cite exact tool-call handles, and read_tool_output pulls verbatim archived lines instead of re-running commands.</li>
  </ol>
  <p>Warm-fork savings come from 4 model and provider setups.
    Exact recall comes from an unprompted 4-model A/B evaluation (4 trials and 8 target rows per arm) after mindroom#4720.</p>
</noscript>
</div>

### When to compact, and where prefix strategies stop working

Most compaction happens because a context window fills up.
[Mid-turn compaction](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/mid_turn_compaction.py) checks every request against the context budget, and `compact_context` lets an agent compact right after a big phase of work.

Idle threads are the more interesting case.
With 15 to 40 threads open, most of them are waiting for me at any given moment.
If a long thread goes quiet, its cache expires before I reply, and my reply hours later writes the whole conversation cold.
[Idle compaction](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/idle_compaction.py) compacts a long, unresolved thread right before its cache timer runs out, around 50 minutes into a one-hour cache.[^idle-prior-art]
That trades a warm compaction now for a cold write later.
If I never come back to the thread, though, I paid for a summary nobody reads.
Skipping resolved threads and short histories reduces that waste without removing it.

Idle compaction also depends on how the provider's cache clock behaves.
I measured it over 14 days, across 76,525 consecutive request pairs above 20,000 tokens.[^cache-clock-audit]
Claude Opus on a one-hour fixed TTL stayed 95% to 100% warm for gaps up to 15 minutes and 78% to 90% warm out to an hour.
Past 60 minutes, it dropped to 0%.
Gemini 4 Neon uses an elastic implicit cache that decays steadily with no fixed timer.
Direct through Google AI Studio, it stayed above 90% warm for gaps up to 3 minutes.
Through OpenRouter, it fell from 92% at 60 to 90 seconds to 64% at 2 to 2.5 minutes and 49% at 3 to 5 minutes.

{{< plot name="cacheRetentionByGap" caption="Share of large requests that still hit a warm cache, by the gap since the previous request in the same thread (14 days, 76,525 consecutive request pairs above 20,000 tokens). Claude Opus on a one-hour fixed TTL stays 95% to 100% warm up to 15 minutes and 78% to 90% out to an hour, then drops to 0%. Gemini 4 Neon's elastic cache has no fixed timer and decays steadily, faster through OpenRouter than direct through Google AI Studio. The dashed line marks where idle compaction fires on a one-hour cache (about 50 minutes). Hover for pair counts." >}}

An elastic cache gives idle compaction no reliable moment to fire, and a compaction there would often just pay for a cold write.
MindRoom therefore only runs idle compaction on caches with a fixed TTL: Anthropic, OpenAI extended retention, and Ollama with a positive keep-alive.
This is also where prefix strategies reach their limit.
When my pauses regularly outlast an elastic cache, the history gets written cold no matter how stable its prefix is, so the size of the prompt matters more than its stability.

## Layer 4: Keep bulk out of the prompt

A warm cache discounts repeated reads of a huge log, but it doesn't make that log free.
I still pay for the first write, for every discounted read after it, and for the context window the log takes up for the rest of the thread.
The cheapest bulk is the bulk that never enters the prompt.

### Cap and spill at the door

MindRoom [spills any tool or shell result over 50 KiB](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/tool_system/output_files.py) (or over 2,000 shell lines) to a file, and the model gets an 8 KiB preview with the path.
An agent that expects a big output can also name the output file up front, which keeps the whole result out of context from the start.
Text attachments that would be inlined automatically are capped at 50 KiB too, after a {{< tooltip text="The file was about 694,000 tokens. Auto-inlined files are now also capped at half of the remaining context." >}}2.1 MB JSON file{{< /tooltip >}} once turned into an 800,000-token request.

### Filter loops in code

Some work means looping over an API, paging through results, or filtering big responses, and doing that through ordinary tool calls drags every page through the conversation.
[Code Mode](https://docs.mindroom.chat/tools/code-mode/) ([`code_mode`](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/custom_tools/code_mode.py)) gives the agent a Python sandbox that lasts for one turn.
The agent writes Python that calls tools, loops over the pages, filters the responses in memory, and prints only the answer:

```python
# One Code Mode call: the raw pages never enter the conversation.
pages = [tool("incidents.list", page=p) for p in range(1, 6)]
failed = [r["id"] for p in pages for r in p["items"] if r["status"] == "error"]

# Only this line goes back to the model.
print(f"{len(failed)} failed:", failed[:10])
```

Heavy toolkits can live only inside that sandbox, which keeps them out of the main tool list the provider sees.
The tool descriptions the sandbox shows on request are also 31% shorter, without any change to how arguments are validated.

<div class="mr-bulk-filter" role="group" aria-label="Direct tool loop versus spill and Code Mode">
<noscript>
  <p><strong>Keep bulk out before it enters history</strong></p>
  <ol>
    <li><strong>Direct tool loop:</strong> Raw output joins the history and compounds on every turn.
      It is paid for on the first write, read again on every later step, and eats context headroom.</li>
    <li><strong>Spill plus Code Mode:</strong> Results over 50 KiB spill to disk, and Code Mode filters API pages in sandbox memory.
      Only a short summary and a file path enter the history.</li>
  </ol>
</noscript>
</div>

I benchmarked Code Mode against Pi 1.7.0 in 40 live MCP runs across five models, and overall it was a tie on tokens: 1,360k for MindRoom against 1,358k for Pi.
MindRoom passed 37 of 40 runs to Pi's 38, with a faster median loop (9.26s against 10.98s).
Across seven of the eight tasks, MindRoom used 10.1% fewer tokens (894k against 995k).
On the one log-search task, my 50 KiB stdout cap let models print raw logs inline for 102.6k extra tokens, which wiped out the win.[^code-mode-bench]
The size of the cap matters as much as having one.

## Other small leaks MindRoom plugs

Once the four main layers follow the prefix and the cache clock, several smaller optimizations fall out of the same rules.

| Trick | Layer | Rule it follows | Notes and impact |
|---|---|---|---|
| Voice audio stripping | Layer 2 | Keep audio in context only until it's answered | Raw audio bytes drop out once the message is transcribed and answered. |
| Cache-aware model routing | Layer 2 | Never switch models while the cache is warm | An optional routing classifier moves simple threads to a cheaper model only once the cache is already cold, because another model can't reuse the warm prefix. |
| Skipping recall in minimal subagents | Layer 4 | Don't pay for context the prompt won't use | Bounded Bash-only subagents ([Native harness tools]({{< ref "/post/native-harness-tools" >}})) skip the memory-recall classifier, which removed 57% of recall calls and 64% of their tokens. |
| Desktop and browser state diffs | Layer 4 | Send only what changed | Accessibility trees and page snapshots send what changed since the last look instead of full dumps. |
| Plain-Python polling (`watch_script`) | Layer 4 | Skip the LLM until something changes | Triggers check APIs or pull requests in plain Python for zero tokens and wake an agent only on a real event. |

## What I measured and what I haven't

| Part | What I measured | What I haven't yet |
|---|---|---|
| Prompt holds | 66% of cold-write cost was self-inflicted before the change. In a live test, 48/48 turns obeyed at 98.6% to 99.0% cached. | A per-cause production audit after the change |
| Pruning | 3 cache breaks instead of 20 in a 30-step simulation based on a real 63-screenshot turn | The long-run effect on latency and tokens in production |
| Warm compaction and recall | Fork 64% to 80% cheaper on compaction input, a quality tie in 120 blind comparisons. Exact recall 4/8 to 8/8 target rows, re-fetches down 80%. | A recall evaluation larger than 4 models per arm, and native compaction at scale |
| Cache clocks and idle compaction | Warm rates by gap across 76,525 request pairs over 14 days | How often idle summaries go unread |
| Bulk and Code Mode | A token tie with Pi over 40 runs, 10.1% fewer tokens on seven of eight tasks, 31% shorter descriptions | Whether a smaller stdout cap fixes the log-search task |

If you build an agent harness, here is the check that found all of this for me.
Grab two large requests in the same session that went cold seconds apart.
Diff them from byte zero and find the first byte that differs, checking the tools first, then the system prompt, then the messages.
Do that before you touch any TTL setting.
For my 210,982-token write, the first changed byte was one reply rule in `AGENTS.md`.

[^break-even]: The formula ignores the new tokens each request adds, since those are written either way, and it assumes the cache stays warm for all $N$ requests.
  Meta's research on Context Language Models explores editable context files on self-hosted KV caches, where an edit in the middle doesn't have to discard everything after it.
  Commercial prefix-caching APIs only match from the start, so this equation is the one I actually pay.
[^audit-cuts]: Several log cuts appear in this section, and they shouldn't be mixed.
  The turn-boundary numbers come from seven days of server usage logs on Opus, counting pairs of consecutive requests over 20,000 input tokens.
  In the same logs, 122 of 123 mid-turn pauses of 15 to 60 minutes stayed warm.
  Over a separate busy stretch of 34,166 priced Opus requests (Nov 15 to 17, 2026), cache writes were 59% of spend.
  The median request in that stretch read about 105,000 input tokens to write a few hundred output tokens.
  The 204-request breakdown comes from a 2.57-hour peak slice of request logs across 114 sessions on Nov 17, 2026, covering two Claude models.
  That day had frequent `AGENTS.md` and skill edits, and the skill catalog went through 8 versions.
  Memory snapshots lived only in RAM at the time, so one backend restart made 7 warm threads rewrite about 1.2M tokens within two and a half minutes.
  All 16 skill-review forks in the slice went cold, because their tool definitions left out one parameter.
  Exact shares vary from day to day, but my own prompt edits outweighed cache expiry by a wide margin.
[^unexplained]: My best guesses are sibling requests whose cache writes were still in flight, where the cache markers sat, or normalization on the provider's side.
  I haven't confirmed any of them.
[^hold-test]: I ran the prompt-hold test live on Opus, on a throwaway deployment.
  Across 15 one-line `AGENTS.md` edits (16 rule states, including 9 of 9 reverts), 48 of 48 turns followed the latest rule at 98.6% to 99.0% cache reads.
  On `MEMORY.md`, the model followed 5 of 5 edits and 5 of 5 deletions without extra file reads.
  On a growing rule list with a deletion every fourth turn, 32 of 32 turns obeyed.
  Cache reads slid from 97% to 88%, with a peak of about 3,200 written tokens on Turn 12.
  On Turn 13 the diff crossed the 8,000-character cap.
  That turn was one rewrite at 17% cached, and reads went back above 96% after it.
[^volatile-policy]: In code, each piece of hook-provided context declares itself stable or volatile.
  Volatile entries render inside a transient context block on the newest turn only, and the Anthropic cache breakpoints skip those blocks.
[^prefix-guards]: Everywhere except Anthropic, deferred tools go through a portable BM25 search.
  I place Anthropic's cache breakpoints with a [cache ladder](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/providers/cache_ladder.py): tools, the stable system prompt, and two trailing message steps.
  On OpenAI and OpenRouter, I send a cache key per agent.
[^pruning-caps]: Pruning targets text results of 2 KiB or larger.
  Each `read_tool_output` call returns at most 14,000 bytes per page.
[^fork-eval]: Across four model and provider setups, warm-fork compaction hit the cache 90% to 99.99% of the time and cut compaction input cost by 64% to 80%.
  I ran 120 blind, position-swapped pairwise judgments over 10 multi-tool sessions from my logs.
  Pooled, the fork won 63 to 57.
  On the 4 sessions I used to tune the prompt, the fork won 29 to 19.
  On the 6 held-out sessions, the detached summary won 38 to 34.
  I call quality a tie, not a win.
  None of the 30 fork runs attempted a stray tool call.
  When the cache is already cold, a fork costs 30% to 70% more than a detached summary, because it carries the full system prompt and tool schemas.
  That's why MindRoom falls back to a detached summary when the cache is cold.
[^recall-eval]: The evaluation ran four models per arm (8 runs total), with two exact benchmark rows checked per run (8 target rows per arm).
  On `main`, 0 of 4 runs got both rows right (4 of 8 target rows recalled).
  With `mindroom#4720`, 4 of 4 runs got both rows right (8 of 8 target rows recalled).
  Nothing in the prompt hinted that the agent should use recall, so every lookup was unprompted.
  With a sample this small, I read the direction of the result as solid and the exact percentages as rough.
[^provider-quirks]: Native compaction here means Anthropic `compact_20260112` / `compact-2026-09-04` and OpenAI Responses `context_management`.
  OpenRouter supports it on its Anthropic Messages endpoint (`/api/v1/messages`) and its OpenAI Responses endpoint.
  On OpenRouter's Chat Completions endpoint, Claude still runs and bills compaction, but the checkpoint block never comes back to the client.
  Google's Gemini API currently has no native compaction endpoint for plain calls.
  Claude checkpoints can also seed a later text compaction.
[^idle-prior-art]: Idle compaction fires right before a conservative estimate of cache expiry.
  That is about 3 minutes 24 seconds on a 5-minute cache, or 50 minutes on a 1-hour cache.
  The idea isn't unique to MindRoom, and Claude Code also has gated idle-compaction paths.
  MindRoom detects whether a cache has a fixed TTL and skips idle compaction automatically when it doesn't.
[^cache-clock-audit]: The 14-day measurement (Nov 20 to Dec 4, 2026) covers 76,525 consecutive request pairs above 20,000 input tokens, grouped by the gap between the two requests.
  Pairs where the second request shrank because of a compaction are excluded.
  Claude Opus ran through OpenRouter.
  Gemini 4 Neon appears twice, once direct through Google AI Studio and once through OpenRouter, because the two routes behaved differently.
[^code-mode-bench]: The benchmark ran 8 ops tasks over a 22-tool MCP catalog, with 5 models and 40 live runs per side.
  The display-only description compaction shrank the catalog descriptors by 31.0% (2,838 to 1,957 `o200k_base` tokens).
  Compared with MindRoom without it, that cut paired total tokens by 9.5% (13.7% excluding the log-search task) and median loop time by 29.5% (13.14s to 9.26s).
  Against Pi 1.7.0 on the same 40 runs: 37/40 vs. 38/40 passes, 1,360k vs. 1,358k total tokens, and a 15.7% faster median loop (9.26s vs. 10.98s).
  Outside the log-search task, MindRoom used 10.1% fewer tokens (894k vs. 995k).
  On that task, the 50 KiB stdout cap let models print about 50 KB of raw logs inline, for 102.6k extra tokens.

<script type="module" src="context-diagrams.js"></script>

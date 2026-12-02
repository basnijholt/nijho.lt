---
title: "Making AI agents token-efficient: four layers most tools ignore 🧱"
subtitle: >-
  Prompt caches match from the first byte, and my agents kept editing it.
summary: >-
  When I started running dozens of agent threads at once, my bill climbed fast.
  The cache wasn't expiring too early.
  My own harness was breaking it: two thirds of my cold cache-write cost came from edits it made itself, versus 14% from caches that had expired or didn't exist yet.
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

These days I run [15 to 40 coding sessions in parallel]({{< ref "/post/orchestrating-orchestrators" >}}).
As soon as I started running that many agents at once, things got expensive fast.

My agents live in [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom), [docs](https://docs.mindroom.chat/)), the {{< tooltip text="The host program wrapping a model API. It assembles the prompt, sends tool definitions, runs tool calls, and feeds the results back." >}}harness{{< /tooltip >}} I build.
So I went through my logs to find out where the tokens went.
I expected the prompt cache to be expiring too early.
It wasn't.
MindRoom was breaking it, because my agents kept changing their own system prompt.
One agent saved a memory.
A background review added a filename to a skill.
Another agent edited `AGENTS.md`.
Every open thread then paid to re-read its whole conversation on its next turn.

In the sample I checked, two thirds of my cold cache-write cost came from MindRoom's own edits.
Caches that had expired, or didn't exist yet, caused 14%.

In [Designing functions for AI isn't the same as designing them for humans]({{< ref "/post/designing-functions-for-ai" >}}), I cut my tool schemas in half.
Those schemas never change mid-conversation.
This post is about everything that does.

<div class="mr-context-layers" role="group" aria-label="Four layers of context management">
<noscript>
  <p><strong>Start of prompt: changes here cost the most</strong></p>
  <ol start="0">
    <li><a href="/post/designing-functions-for-ai/">Compact tool schemas</a>: Fewer, smaller tool definitions (previous post). 50% smaller.</li>
    <li><a href="#layer-1-freeze-the-system-prompt">Freeze the system prompt</a>: While the cache is warm, send edits as a diff. 99% on 1-line edits.</li>
    <li><a href="#layer-2-prune-on-the-cache-clock">Prune on the cache clock</a>: Trim old tool output in batches, or once cold. At 11, keep 2.</li>
    <li><a href="#layer-3-compact-while-the-cache-is-still-warm">Compact while warm</a>: Summarize history before the cache expires. 64% to 80% cheaper.</li>
    <li><a href="#layer-4-keep-bulk-out-of-the-prompt">Keep bulk out of the prompt</a>: Big outputs go to files, loops run in code. 31% smaller schemas.</li>
  </ol>
  <p><strong>End of prompt: changes here cost the least</strong></p>
  <p>The closer a change sits to the start, the more cached history it breaks.</p>
</noscript>
</div>

{{< toc >}}

{{% callout note %}}
**TL;DR:** A prompt cache matches from the first byte.
So a small diff at the end of a conversation is often far cheaper than a shorter prompt with an edit near the front.
I stopped editing warm prompts in place, and I prune, compact, and spill big outputs with the cache timer in mind.
{{% /callout %}}

## How a prompt cache works

Every time an agent takes a {{< tooltip text="One user message plus all the tool calls and model requests the agent runs to produce its reply." >}}turn{{< /tooltip >}}, the harness sends the whole conversation again.
Tool definitions come first.
Then the {{< tooltip text="The standing instructions sent before the conversation. They hold the agent's role, rules, and any preloaded memory files." >}}system prompt{{< /tooltip >}}, then every earlier message and tool result, and the new message last.

Reading all of that from scratch on every tool call would be slow and expensive.
So providers keep the start of the request, the {{< tooltip text="The exact leading sequence of bytes shared by an earlier request and a new one. It starts with the tool definitions and the system prompt." >}}prefix{{< /tooltip >}}, in a cache.
They hold it for a {{< tooltip text="Time to live: how long a provider keeps a cached prefix before evicting it, such as 5 minutes or 1 hour." >}}TTL{{< /tooltip >}} of five minutes to an hour or more.
If the next request starts with the same bytes and arrives in time, the cache is {{< tooltip text="The provider still holds the earlier prefix, so matching tokens are billed at the cheap cache-read rate." >}}warm{{< /tooltip >}}.
The provider reads the old part cheaply and only processes the new part at the end.
If one character changes near the start, the cache goes {{< tooltip text="The provider cannot reuse the earlier prefix, so everything after the first changed byte is processed and billed fresh." >}}cold{{< /tooltip >}} from that point on.
Everything after the change gets written to the cache again, as if it were new.

On Claude Opus with one-hour caching, writing a token to the cache costs {{< tooltip text="At MindRoom's configured Opus 5.5 list prices, a one-hour cache write costs 2x the base input price and a cache read costs 0.05x. That is a 40 to 1 ratio per token." >}}40 times more than reading it{{< /tooltip >}}.

Here is what that looks like in my logs.
Two of my requests to Claude went out 15 seconds apart with a one-hour cache.
Same model, same tools, and the conversation grew from 195 messages to 198.
The only other change was one reply rule near the top of `AGENTS.md`.
The second request read 12,934 {{< tooltip text="The small word fragments that language models read, write, and bill by. In English prose, 1,000 tokens is roughly 750 words." >}}tokens{{< /tooltip >}} from cache and wrote 210,982 tokens cold.
One edited line made me pay for the whole conversation again.

<div class="mr-prefix-cache" role="group" aria-label="A prompt cache matches from the front">
<noscript>
  <p><strong>A prompt cache matches from the front</strong></p>
  <ol>
    <li><strong>Warm next turn, nothing edited:</strong> About 99% read from cache. Only the new message is written. Tools, system prompt, and history all hit the warm cache.</li>
    <li><strong>AGENTS.md edited in place:</strong> 5.8% read (12,934 tokens), 94.2% written cold (210,982 tokens). One reply rule changed near the top of AGENTS.md. Tools stayed cached, but all 195 messages behind it were written cold.</li>
    <li><strong>Prompt held, edit appended as a diff:</strong> 98.6% to 99.0% read from cache, with about 1% for the tail and diff. The leading system prompt stays unchanged while warm. A short diff goes after the new user message. 48/48 turns obeyed.</li>
  </ol>
  <p>Step 2 shows the 15-second trace from my logs (12,934 read, 210,982 written), and Step 3 shows the live Opus hold test across 15 edits.</p>
</noscript>
</div>

## What broke my prompt cache

Before I changed any code, I pulled the numbers from my usage ledger and request logs.
In a busy stretch on Claude Opus, {{< tooltip text="34,166 priced Opus 5.5 requests across 2.7 days (Nov 15 to 17, 2026) with one-hour caching enabled. Median input was 105,000 tokens (p90 249,000, p99 358,000) vs. 363 output tokens." >}}59% of my spend went to cache writes{{< /tooltip >}}.
The median request read about 105,000 input tokens to write a few hundred output tokens.

My first guess was that the one-hour TTL wasn't holding up.
My server logs ruled that out.
Pauses in the middle of a turn almost always stayed warm.
Requests at the start of a new turn went cold a third to two thirds of the time.
A new turn is exactly when MindRoom rebuilt the prompt.

{{< plot name="turnBoundary" caption="Share of large Claude requests that went cold, by the pause since the previous request and by whether a new turn had started (28,651 pairs of consecutive requests over 20,000 input tokens). With pauses under five minutes, about 2% of same-turn requests went cold, compared with 32% when a new turn started. With pauses of 5 to 60 minutes it was 6% versus 67%. Hover for counts." >}}

So I looked at what changed at those turn boundaries.
I hashed the request bodies of a sample of cold requests.
Then I compared each one with the closest earlier request in the same session.[^audit-cuts]

{{< plot name="coldWriteCauses" caption="Where the cost of cold cache writes came from in a 2.57-hour sample of 204 cold requests (Nov 17, 2026), by the first part of the request that differed from the best-matching earlier one. Edits to the leading system block alone were 50%. All three causes MindRoom created itself add up to 66%, against 14% for caches that had expired or didn't exist yet. Shares are rounded and sum to 99%. Hover for request counts." >}}

The biggest cause was my skill catalog.
After a conversation, a background review can update one of my skills, for example by adding a reference filename.
That one filename changed the skill catalog in the system prompt of every open thread.
In the 2.57-hour sample, the catalog had eight different versions.
Together with my `AGENTS.md` edits, that was half of the cold-write cost.

The second cause was `MEMORY.md`.
Every time it changed, MindRoom reloaded it into the system prompt, in front of the whole conversation.
Some per-turn context also sat in front of the history.
Worse, the memory snapshots lived only in RAM.
So when I restarted the backend once, seven warm threads rewrote about 1.2 million tokens within two and a half minutes.

The third cause was the skill reviews themselves.
They run as {{< tooltip text="A side request that replays the existing conversation to do a secondary task, like summarization or skill extraction, without changing the main thread." >}}forks{{< /tooltip >}} of the conversation.
Those forks left one parameter, `background_after`, out of their tool definitions.
Tool definitions come first in the request.
So all 16 forks in the sample went cold.

Another 11% missed even though the bytes matched in my logs.
I still don't know why.[^unexplained]

None of this was a TTL problem.
A longer cache wouldn't have helped while my harness kept editing its own prompt.

## Layer 1: Freeze the system prompt

Before this audit, MindRoom rebuilt the system prompt whenever `AGENTS.md` or `MEMORY.md` changed.
That kept the prompt short and current.
It also made the provider re-cache the entire conversation behind it.

So I tried leaving the old instructions in place.
While a thread's cache is warm, I now [hold the original system prompt](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/providers/pipeline/prompt_hold.py) and send it unchanged.
The edit goes in as a short unified diff {{< tooltip text="Anthropic only accepts a mid-conversation system message directly after a user message, before the next assistant reply. Placing it before the new user message returns HTTP 400 on the direct API, and OpenRouter silently turns it into plain user text." >}}after the newest user message{{< /tooltip >}}.
I do the same for `MEMORY.md` with a [frozen snapshot](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/memory/_entrypoint_snapshots.py) per thread.
Once the cache goes cold, or the diff grows past 8,000 characters, the hold resets and the next request uses the updated prompt.
So the longer prompt is often the cheaper one.

I wasn't sure the model would follow a rule that only shows up as a diff near the end.
So I tested it live on Opus.
Across 15 one-line edits to `AGENTS.md`, including reverts, all 48 turns followed the latest rule.
Cache reads stayed near 99%.[^hold-test]
With a rule list that grew every turn, cache reads slid to 88% until the diff passed 8,000 characters.
Then one full rewrite reset the hold, and reads jumped back up.

{{< plot name="holdVsRewrite" caption="Share of each request read from cache while I edited the system prompt before every turn (live test, Claude Opus, one-hour cache). With one-line edits it stayed at 99% for 15 edits in a row. With a rule list that grew every turn it slid to 88%, until the diff passed 8,000 characters and the hold started over with one full rewrite. Dashed line: one production request edited in place, 5.8% cached. Hover for token counts." >}}

The hold doesn't make the model forget anything.
If I delete a line from `MEMORY.md`, the diff quotes that line until the hold resets.
So this saves cache, but it isn't a way to remove something from the prompt.
And a burst of big edits makes the diff grow, and each turn costs a bit more, until the 8,000-character reset.
That is still far cheaper than rewriting a long coding thread.

I also gave the skill-review forks the same tool definitions as their parent thread, `background_after` included.

Live context like my GPS location now goes in a separate block at the end of the newest turn, so it never changes earlier history.[^volatile-policy]
Tools that load on demand no longer change the tool list either, because they sit behind native tool loading on Anthropic and a [`tool_search` plus `call_tool` pair](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/llm/tool_search.py) everywhere else.[^prefix-guards]

## Layer 2: Prune on the cache clock

Editing an earlier message in the history breaks the cache just like editing `AGENTS.md`.
But never pruning is expensive too.
In one desktop-control turn from my logs, {{< tooltip text="74 model calls in a row carrying 63 screenshots (about 10 MB of base64), for 13.16 million input tokens in total." >}}63 screenshots stayed in context{{< /tooltip >}}.
Each step slowed from about 7 seconds to 18 seconds.

A sliding window looks like the fix.
Keep the last 10 screenshots, and drop the oldest one on every step after that.
But dropping the oldest screenshot changes the middle of the request every time.
So once the window is full, every step goes cold from that screenshot on.

I put pruning on the same [cache clock](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/llm/prompt_cache.py) as the prompt holds.
I let screenshots pile up to 10.
When the 11th arrives, I [drop a batch](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/message_content.py) and keep the newest 2.
The cache breaks once, and the next eight steps stay warm.
In a 30-step simulation, dropping the oldest screenshot broke the cache 20 times.
Dropping a batch broke it 3 times.

{{< plot name="screenshotHysteresis" caption="A 30-step simulation based on the 63-screenshot desktop slowdown, with one screenshot per step and byte limits off. The 10-to-2 rule prunes at steps 11, 20, and 29. Markers show where evicting a screenshot broke the cache. Hover for step details." >}}

Large text results wait longer.
I [leave them alone](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/tool_pruning.py) until the turn's cache is already cold, or the context window is about to force compaction.
Then I swap old outputs for short placeholders.
Those placeholders stay in place from then on, so later requests send the same bytes.
Nothing gets deleted.
Each placeholder has a handle for [`read_tool_output`](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/custom_tools/read_tool_output.py), so the model can fetch back any line range it needs.[^pruning-caps]

A {{< tooltip text="The file was about 694,000 tokens. Auto-inlined files are now also capped at half of the remaining context." >}}2.1 MB JSON file{{< /tooltip >}} once went straight into a prompt as an 800,000-token request, so I now cap auto-inlined text attachments at 50 KiB.
Voice messages stay in the prompt as audio only until the model has answered them.
And my optional judge only moves a simple thread to a cheaper model once its cache is already cold.

## Layer 3: Compact while the cache is still warm

Long conversations eventually hit the context limit and need {{< tooltip text="Replacing older messages in a conversation with a short summary or provider checkpoint, so the thread can continue within the model's context window." >}}compaction{{< /tooltip >}}.
Many harnesses compact in a separate request.
They take the transcript, wrap it in a summarization prompt, and send it fresh.
Pi does this on purpose, with `cacheRetention: "none"` and the comment *"Avoid cache writes for one-off summaries"*.

That makes sense when the cache is already cold.
It's cheap, and you can summarize with a cheaper model.
When the cache is warm, it throws away a cached conversation and pays full price to read it again.
It also loses the model's {{< tooltip text="Hidden or encrypted chain-of-thought blocks that reasoning models produce before answering. Clients normally cannot feed raw internal reasoning into a standalone summary prompt." >}}thinking traces{{< /tooltip >}}, because providers hide or encrypt them from the client.

So when the cache is warm, I [fork the conversation](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/summary_fork.py) instead.
The fork sends the same model, tools, system prompt, and messages, plus a short handoff instruction at the end.
It reuses the cached prefix and any thinking traces the provider can replay.
The result is still a plain-text summary that works on any model.

The catch is that the model is still the agent, with every tool attached.
Without strict instructions, it copies `AGENTS.md` into the summary or tries to call a tool.
If the model attempts a tool call anyway, I fall back to a detached summary.
I do the same when the cache is cold or the request is too big.
In live A/B tests on four model and provider setups, the fork cut compaction input cost by 64% to 80%.
In blind comparisons, its summaries were about as good as the detached ones.[^fork-eval]

Where a provider offers it, I prefer native compaction on the server (Anthropic Messages and OpenAI Responses).
It reuses the warm cache and works on the internal reasoning I never see.
There's also no handoff prompt for the agent to misread.
The catch is support.
OpenRouter's Chat Completions endpoint is the worst case: Claude still compacts and bills me for it, but I never get the checkpoint back.[^provider-quirks]
Checkpoints are also opaque and tied to one provider.
So I store them next to the assistant messages and keep the full history.
When I switch models mid-thread, MindRoom falls back to the plain-text history.

| Method | Cache reuse | Thinking traces | Portability | Main tradeoff |
|---|---|---|---|---|
| Detached | None | Lost | Any model, readable text | Cheapest once cold, wastes a warm cache |
| Warm-cache fork | High | Included where replayable | Any model, readable text | Must stop agent from working/calling tools |
| Native provider API | High | Included | One provider, opaque checkpoint | No handoff-prompt risk, uneven support |

Compaction can also happen in the middle of a long turn.
[Mid-turn compaction](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/mid_turn_compaction.py) checks every request against the context budget, and the `compact_context` tool lets an agent compact right after a big phase of work.

Then there are idle threads.
With 15 to 40 threads open, most of them are waiting for me.
If a long thread goes quiet, its cache expires before I reply.
Hours later, my reply pays for a cold read of the whole conversation.
So [idle compaction](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/history/idle_compaction.py) compacts a long, unresolved thread right before its cache expires.[^idle-prior-art]
I pay for a warm compaction now instead of a cold re-read later.

If I never come back to that thread, I paid for a summary nobody reads.
Skipping resolved threads and short histories cuts that waste, but it doesn't remove it.
Idle compaction also only works when the cache has a fixed expiry.
On Gemini 4 through Google AI Studio, my cache hits dropped sharply after about two minutes, with no fixed timer.
An idle compaction there would just pay for a cold write.
So I only run it on caches with a fixed TTL: Anthropic, OpenAI extended retention, and Ollama with a positive keep-alive.

## Layer 4: Keep bulk out of the prompt

A warm cache doesn't help when a model runs `cat` on a huge log file.
The whole log lands in the conversation, and every later turn in that thread carries it.

So I now [spill any tool or shell result over 50 KiB](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/tool_system/output_files.py) (or 2,000 shell lines) to a file, and the model gets an 8 KiB preview with the path.
If an agent expects a big output, it can pass `mindroom_output_path` and keep the whole thing out of context.

Some work loops over APIs, pages through results, or filters big responses.
For that I added [Code Mode](https://docs.mindroom.chat/tools/code-mode/) ([`code_mode`](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/custom_tools/code_mode.py)), a Python sandbox without a shell that lasts for one turn.
The agent writes Python that calls the tools, filters the raw responses in memory, and prints only a short summary.
With `defer: code_mode`, a heavy toolkit stays out of the provider's tool list and is only reachable from that sandbox.
I also shortened the MCP tool descriptions that `describe_tool()` shows by 31%, without changing how arguments are validated.

Then I benchmarked it against Pi 1.7.0 on eight MCP tasks with five models.
Across all eight tasks, it was a tie on tokens: 1,360k for MindRoom versus 1,358k for Pi.
MindRoom passed 37 of 40 runs, and Pi passed 38.
My median loop was faster, at 9.26s versus 10.98s.[^code-mode-bench]

The lesson was in the per-task split.
On `Large log needle` alone, my 50 KiB stdout cap let models print raw logs inline.
That cost 102,600 extra tokens.
`Paginated incidents` also ran 33% higher.
So the size of the spill cap matters as much as having one.

{{< plot name="codeModeTasks" caption="Total tokens per task across five model runs per side in the 40-run live MCP benchmark. Percentages compare MindRoom Code Mode with Pi 1.7.0. Overall the totals tie. Large log needle cost 102.6k more tokens because my 50 KiB stdout cap let raw logs into the prompt, and Paginated incidents ran 33% higher. Hover for token totals and pass counts." >}}

Some of the bulk was my own doing.
As I wrote in [Native harness tools]({{< ref "/post/native-harness-tools" >}}), I run bounded jobs in minimal subagents with a tiny prompt and one Bash tool.
Those subagents still ran memory recall before every task.
Then I found that 57% of my memory-recall judge calls went to minimal subagents that never put the recalled memories in their prompt.
So I turned recall off for them.

For desktop and browser control, the model now sees only what changed since its last look.
And `watch_script` triggers poll APIs or pull requests from plain Python, so they use no LLM tokens until something happens.

## What I measured and what I haven't

| Part | What I measured | What I haven't yet |
|---|---|---|
| Prompt holds | 66% of cold-write cost self-inflicted, 48/48 turns obeyed at about 99% cached | A per-cause audit after the change |
| Pruning | 3 cache breaks instead of 20, in simulation | The long-run effect in production |
| Compaction | Warm fork 64% to 80% cheaper | Native and idle compaction, both newly shipped |
| Bulk | 31% smaller MCP descriptions, a token tie with Pi, 57% fewer recall calls | Whether a smaller stdout cap fixes the log task |

There is one rough sign that it worked.
Opus cache writes were 59% of my spend in the window before prompt holds, and 35.7% in the later window from my [previous post]({{< ref "/post/designing-functions-for-ai" >}}).
Those are different weeks, my work changed in between, and I haven't rerun the per-cause audit yet.
So I read it as encouraging, not as proof.

If you build an agent harness, here is the check that found all of this for me.
Find two large requests in the same session that went cold seconds apart.
Diff them and find the first byte that differs: tools first, then instructions, then messages.
Do that before you touch any TTL setting.
For my 210,982-token write, the first difference was one reply rule in `AGENTS.md`.

[^audit-cuts]: Four different log cuts appear in this section, and they shouldn't be mixed.
  The 59% cache-write share covers 34,166 priced Opus requests over 2.7 days (Nov 15 to 17, 2026).
  The mid-turn check (122 of 123 pauses of 15 to 60 minutes stayed warm) and the 28,651-pair turn-boundary chart come from seven days of server usage logs on Opus.
  The 204-request breakdown comes from a 2.57-hour peak slice of request logs across 114 sessions on Nov 17, 2026.
  It covers Opus and Fable.
  That day had frequent `AGENTS.md` and skill edits: 8 skill-catalog versions, 7 threads rewriting about 1.2M tokens within two and a half minutes of a restart, and 16 of 16 skill-review forks going cold.
  Exact shares vary from day to day, but my own prompt edits outweighed cache expiry by a wide margin.
[^unexplained]: My best guesses are sibling requests whose cache writes were still in flight, where the cache markers sat, or normalization on the provider's side.
  I haven't confirmed any of them.
[^hold-test]: I ran the prompt-hold test live on Opus, on a throwaway deployment.
  Across 15 one-line `AGENTS.md` edits (16 rule states, including 9 of 9 reverts), 48 of 48 turns followed the latest rule at 98.6% to 99.0% cache reads.
  On `MEMORY.md`, the model followed 5 of 5 edits and 5 of 5 deletions without extra file reads.
  On a growing rule list with a deletion every fourth turn, 32 of 32 turns obeyed.
  Cache reads slid from 97% to 88%, with a peak of about 3,200 written tokens on turn 12.
  On turn 13 the diff crossed the 8,000-character cap.
  That turn was one rewrite at 17% cached, and reads went back above 96% after it.
[^volatile-policy]: In code, hook enrichments declare `cache_policy="stable"` or `cache_policy="volatile"`.
  Volatile entries render inside `<mindroom_transient_context>` on the newest turn only.
  The Anthropic cache ladder skips these transient blocks.
[^prefix-guards]: On Anthropic, deferred tools use native tool loading.
  Everywhere else they go through a portable BM25 search.
  I place Anthropic's cache breakpoints with a [cache ladder](https://github.com/mindroom-ai/mindroom/blob/main/src/mindroom/providers/cache_ladder.py): tools, the stable system prompt, and two trailing message steps.
  On OpenAI and OpenRouter, I send a cache key per agent.
[^pruning-caps]: Pruning targets text results of 2 KiB or larger.
  Each `read_tool_output` call returns at most 14,000 bytes per page.
[^fork-eval]: Across four model and provider setups, warm-fork compaction hit the cache 90% to 99.99% of the time and cut compaction input cost by 64% to 80%.
  I ran 120 blind, position-swapped pairwise judgments over 10 multi-tool sessions from my logs.
  Pooled, the fork won 63 to 57.
  On the 4 sessions I used to tune the prompt, the fork won 29 to 19.
  On the 6 held-out sessions, the detached summary won 38 to 34.
  So I call quality a tie, not a win.
  None of the 30 fork runs attempted a stray tool call.
  When the cache is already cold, a fork costs 30% to 70% more than a detached summary, because it carries the full system prompt and tool schemas.
  That's why I fall back to detached XML when the cache is cold.
[^provider-quirks]: Native compaction here means Anthropic `compact_20260112` / `compact-2026-09-04` and OpenAI Responses `context_management`.
  OpenRouter supports it on its Anthropic Messages endpoint (`/api/v1/messages`) and its OpenAI Responses endpoint.
  On Chat Completions, Claude still runs and bills compaction, but the checkpoint block never comes back to the client.
  Google's Gemini API currently has no native compaction endpoint for plain calls.
  Claude checkpoints can also seed a later text compaction.
[^idle-prior-art]: Idle compaction fires right before a conservative estimate of cache expiry.
  That is about 3 minutes 24 seconds on a 5-minute cache, or 50 minutes on a 1-hour cache.
  The idea isn't unique to MindRoom.
  Claude Code also has gated idle-compaction paths.
  MindRoom detects fixed-TTL caches (`PromptCachePolicy.fixed_ttl`) and skips the rest automatically.
[^code-mode-bench]: The benchmark ran 8 ops tasks over a 22-tool MCP catalog, with 5 models and 40 live runs per side.
  The display-only `describe_tool()` compaction shrank the catalog descriptors by 31.0% (2,838 to 1,957 `o200k_base` tokens).
  Compared with MindRoom without it, that cut paired total tokens by 9.5% (13.7% excluding `large_log_needle`) and median loop time by 29.5% (13.14s to 9.26s).
  Against Pi 1.7.0 on the same 40 runs: 37/40 vs. 38/40 passes, 1,360k vs. 1,358k total tokens, and a 15.7% faster median loop (9.26s vs. 10.98s).
  Outside `large_log_needle`, MindRoom used 10.1% fewer tokens (894k vs. 995k).
  On that task, the 50 KiB stdout cap let models print about 50 KB of raw logs inline, for 102.6k extra tokens.
  In the separate memory-recall audit, skipping eager recall in minimal mode removed 57% of judge calls and 64% of their tokens.

<script type="module" src="context-diagrams.js"></script>

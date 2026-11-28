---
title: "Designing functions for AI isn't the same as designing them for humans 🔧"
subtitle: >-
  Wrapping a REST API into an MCP server one endpoint at a time wastes tokens on every turn.
  Redesigning 155 toolkits in MindRoom cut 729 functions down to 298, halved the schema size, and matched or improved tool-calling performance across the tested tasks.
summary: >-
  After deleting Agno and redesigning all 155 built-in toolkits in MindRoom, I cut 729 default functions down to 298 and halved the total schema size.
  I learned why it pays to separate reads from writes and test schemas on small local models.
date: 2026-11-28
draft: false
featured: false
image:
  caption: "Designing functions for AI: 39 REST-style GitHub functions (6,670 tokens) vs 5 read/write action= tools (1,658 tokens)"
  focal_point: ""
  preview_only: true
authors:
  - admin
tags:
  - ai
  - agents
  - mindroom
  - software-design
  - dependencies
  - open-source
categories:
  - Software Development
  - AI
  - level:intermediate
---

A lot of people connect AI agents to their services by converting an existing {{< tooltip text="Representational State Transfer: the standard web API style where each URL and HTTP verb like GET, POST, or DELETE maps to one operation." >}}REST API{{< /tooltip >}} straight into an {{< tooltip text="Model Context Protocol: an open standard for connecting AI models to external tools and data sources." >}}MCP{{< /tooltip >}} server, one tool per endpoint.
That's probably the least token-efficient way to give an AI tools.
Designing functions for an AI isn't the same as designing them for a human programmer.

I learned how much difference that makes this week while redesigning all [155 built-in toolkits](https://docs.mindroom.chat/tools/) in [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom), [docs](https://docs.mindroom.chat/)), after deleting the AI framework underneath it.
Across the whole catalog, I cut {{< tooltip text="Measured across all built-in toolkits in tests/fixtures/agno_parity/tools/schemas.json in default configuration, from Nov 24 to Nov 27, 2026." >}}729 default functions down to 298{{< /tooltip >}} and shrank total tool schemas by 50%.
The redesigned tools support more options, and the fixed per-turn prefix of MindRoom's representative agent fixture dropped by 57%.

{{< toc >}}

{{% callout note %}}
**TL;DR:** I halved MindRoom's tool schema size by designing for models instead of mirroring endpoints.
Group related verbs under an `action=` parameter to shrink schemas, then split reads and writes into separate functions so read-only access and human approvals stay simple.
To verify your tool schemas are clear, test them with the dumbest local model you'd reasonably use, because frontier models pass almost anything and hide schema problems.
{{% /callout %}}

## How AI harnesses and tool schemas work

For a lot of people, {{< tooltip text="The host program wrapping a model API: it builds the prompt, sends tool schemas, executes whatever tool calls the model asks for, and feeds the results back." >}}AI harnesses{{< /tooltip >}} feel like magic.
Really, all the magic is in the models.

Every request an agent sends to an AI API is mostly freeform natural language text, plus a block of structured data.
That structured data is a list of {{< tooltip text="JSON descriptions of each tool's name, purpose, argument names, and argument types so the model knows what it can call." >}}tool schemas{{< /tooltip >}} describing every tool the model is allowed to call, from basics like reading a file (`read_file(path)`) or running a shell command (`bash(command)`) to integrations like GitHub or email.
When the model wants to use one, it replies with the tool name and arguments (for example `bash` with `ls data/`), and the harness runs the code on your own machine and sends the result back.
Any AI harness is just that loop: hand the model a prompt and tool schemas, run the tools it asks for, and repeat.

<figure class="harness-diagram" style="max-width: 460px; margin: 2rem auto;">
<svg viewBox="0 0 380 470" role="img" aria-label="One request holds the system prompt, the tool definitions, and the conversation so far. The model answers with a tool call, the harness runs it, adds the result to the conversation, and sends the whole request again." style="width: 100%; height: auto; font-family: system-ui, sans-serif;">
<defs><marker id="harness-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z" fill="currentColor"/></marker></defs>
<rect x="10" y="10" width="250" height="210" rx="10" fill="none" stroke="currentColor" stroke-opacity="0.45"/>
<text x="22" y="32" font-size="14" font-weight="700" fill="currentColor">One request to the model</text>
<rect x="22" y="44" width="226" height="48" rx="6" fill="#97bbf5" fill-opacity="0.45"/>
<text x="34" y="64" font-size="13" font-weight="600" fill="currentColor">System prompt</text>
<text x="34" y="81" font-size="11" fill="currentColor" fill-opacity="0.8">who the agent is, how it should work</text>
<rect x="22" y="100" width="226" height="48" rx="6" fill="#97bbf5" fill-opacity="0.45"/>
<text x="34" y="120" font-size="13" font-weight="600" fill="currentColor">Tool definitions</text>
<text x="34" y="137" font-size="11" fill="currentColor" fill-opacity="0.8">name, description, and arguments</text>
<rect x="22" y="156" width="226" height="52" rx="6" fill="#4269d0" fill-opacity="0.35"/>
<text x="34" y="177" font-size="13" font-weight="600" fill="currentColor">Conversation so far</text>
<text x="34" y="194" font-size="11" fill="currentColor" fill-opacity="0.8">the task, every tool call, every result</text>
<path d="M268 46 h6 v100 h-6" fill="none" stroke="currentColor" stroke-opacity="0.6"/>
<text x="281" y="88" font-size="11" fill="currentColor">the same on</text>
<text x="281" y="102" font-size="11" fill="currentColor">every request</text>
<path d="M268 158 h6 v48 h-6" fill="none" stroke="currentColor" stroke-opacity="0.6"/>
<text x="281" y="170" font-size="11" fill="currentColor">grows with</text>
<text x="281" y="184" font-size="11" fill="currentColor">every step</text>
<line x1="135" y1="220" x2="135" y2="246" stroke="currentColor" marker-end="url(#harness-arrow)"/>
<rect x="85" y="250" width="100" height="40" rx="20" fill="currentColor" fill-opacity="0.1" stroke="currentColor" stroke-opacity="0.45"/>
<text x="135" y="275" font-size="13" font-weight="700" text-anchor="middle" fill="currentColor">Model</text>
<line x1="186" y1="270" x2="214" y2="270" stroke="currentColor" stroke-opacity="0.6" marker-end="url(#harness-arrow)"/>
<text x="220" y="274" font-size="11" fill="currentColor" fill-opacity="0.8">or a final answer</text>
<line x1="135" y1="290" x2="135" y2="318" stroke="currentColor" marker-end="url(#harness-arrow)"/>
<rect x="35" y="322" width="200" height="46" rx="6" fill="none" stroke="currentColor" stroke-opacity="0.45"/>
<text x="47" y="341" font-size="13" font-weight="600" fill="currentColor">A tool call</text>
<text x="47" y="358" font-size="11" fill="currentColor" fill-opacity="0.8" font-family="ui-monospace, monospace">Bash: ls data/</text>
<line x1="135" y1="368" x2="135" y2="394" stroke="currentColor" marker-end="url(#harness-arrow)"/>
<rect x="35" y="398" width="200" height="46" rx="6" fill="none" stroke="currentColor" stroke-opacity="0.45"/>
<text x="47" y="417" font-size="13" font-weight="600" fill="currentColor">The harness runs it</text>
<text x="47" y="434" font-size="11" fill="currentColor" fill-opacity="0.8">and adds the result</text>
<path d="M235 421 H355 V199 H264" fill="none" stroke="currentColor" stroke-dasharray="4 3" marker-end="url(#harness-arrow)"/>
<text x="347" y="300" font-size="11" fill="currentColor" text-anchor="middle" transform="rotate(-90 347 300)">sent again, all of it</text>
</svg>
<figcaption>What an AI harness sends on every step. The light parts are the same every time, and only the conversation grows.</figcaption>
</figure>

Because those schemas travel along with the conversation on every turn, their shape has a direct cost.
If you define tools the way you'd write normal Python functions or wrap a REST API into MCP, you end up very verbose.
For email alone, you might expose separate functions like `read_email`, `write_email`, `save_draft`, `star_email`, and `archive_email`.
Every one of those functions repeats shared arguments like `to`, `message_id`, or `subject`, burning {{< tooltip text="Chunks of text a model reads and writes, about three quarters of a word each. Providers count them on every turn." >}}tokens{{< /tooltip >}} on every turn.
Instead, you can describe the same capability as one `email(action, to, message_id, subject, ...)` tool where `action` is `read`, `write`, `draft`, `star`, or `archive`, and pay for the shared arguments once.

### Why a shell tool alone isn't enough

A common reaction here is that once you give an agent a shell tool, you have all the harness you really need.
For pure coding tasks, that's often true, and in [my tests on native harness tools]({{< ref "/post/native-harness-tools" >}}) a single-shell minimal agent used far fewer tokens than a full toolset.
It stops being enough as soon as you care about permissions and authentication.

Once you hand an agent a shell, it's very hard to say "you can read my email, but you need my approval before sending an email."
You can try to enforce that with narrow {{< tooltip text="Fine-grained permission flags attached to an API token or OAuth grant (for example gmail.readonly vs gmail.send) that restrict which endpoints a credential can call." >}}API scopes{{< /tooltip >}}, which gets messy fast across dozens of services.
Authentication is also painful from a shell: you can share a raw API token with your AI, though that's not as nice (or as safe) as signing in once with {{< tooltip text="Single Sign-On: logging in once through a provider like Google or Microsoft so the harness manages OAuth tokens behind the scenes instead of pasting raw API keys into an agent's shell." >}}SSO{{< /tooltip >}} and letting the harness hold the credentials while gating individual tools.
That's why dedicated tool schemas still matter, and why their design matters.

## Why deleting Agno unlocked the redesign

When I started building MindRoom {{< tooltip text="MindRoom's initial commit (a062d21fd) landed on July 29, 2025, sixteen months before this post." >}}nearly a year and a half ago{{< /tooltip >}}, I picked [Agno](https://github.com/agno-agi/agno) mostly for its built-in library of {{< tooltip text="At commit a0471bd2d (Nov 25, 2026), 87 built-in toolkit modules under src/mindroom/tools/ still imported Agno, out of 160 built-in toolkits total." >}}87 integrations{{< /tooltip >}} like GitHub, Gmail, Slack, and Docker.
By late October I'd already replaced Agno's runtime after adding 126 workarounds (which I wrote about in [Roll your own, fork the rest]({{< ref "/post/roll-your-own-fork-the-rest" >}})), and this week I deleted the rest of it in about {{< tooltip text="21 hours 12 minutes from Wave 1 (#4378) to Wave 9 (#4419), deleting 233 Agno imports across 106 source files and all remaining AGNO_COMPAT markers." >}}21 hours{{< /tooltip >}} using my [parallel orchestrator setup]({{< ref "/post/orchestrating-orchestrators" >}}).[^waves]

With today's models, writing thin API wrappers yourself is straightforward because popular APIs show up all over the training data.
Owning all {{< tooltip text="160 built-in toolkits before the pass; five overlapping ones (confluence, jira, dynamic_workflow, python, web_browser_tools) were merged or retired, leaving 155." >}}155 toolkits{{< /tooltip >}} also meant I was no longer stuck with Agno's one-function-per-endpoint layout.
In those same native-harness tests, frontier models didn't care much whether tool names matched what they were trained on, while fixed per-request tokens mattered a lot.
Once MindRoom owned the files, I could redesign the whole catalog around that lesson.

## Shrink tool counts, then split reads from writes

Before the rewrite, MindRoom's toolkits looked just like auto-converted REST APIs, with services like GitHub, Gmail, and Docker exposing twenty to forty separate functions each.
Grouping related verbs under an `action=` parameter cut default functions across all 155 toolkits from 729 down to 298 and {{< tooltip text="138,470 to 69,233 o200k_base tokens (-50.0%) in compact JSON across all built-in toolkits in schemas.json." >}}halved total schema size{{< /tooltip >}}, keeping operations like all 39 GitHub actions intact.[^catalog-numbers]
Often the consolidated tools ended up with cleaner parameters and more consistent validation than the wrappers they replaced.

{{< plot name="catalogReduction" caption="Schema token reduction across major MindRoom toolkits from Nov 24 to Nov 27 (o200k_base tokens, compact JSON). Labels show function counts before and after plus percentage drops. Hover for exact values." >}}

At first I considered collapsing every toolkit into a single mega-tool, which turned out to be a bad idea.

Permissions and [human approvals](https://docs.mindroom.chat/tool-approval/) live at the function boundary.
If you want a read-only agent, you don't want to rely on faith and a prompt asking it not to write.
You want to enforce it in code by never giving it the write function in the first place.
When reads and writes share one `action=` tool, a read-only agent still sees every write argument in its schema.
Your approval layer also has to parse arguments on every call just to tell a lookup from a delete.

{{< figure src="tool-boundaries.svg" caption="One function per endpoint bloats schemas, while one mega-tool mixes reads and writes. Splitting into read and write action pairs keeps schemas small and separates read and write permissions." alt="Three-column comparison showing one function per endpoint with schema bloat on the left, one mega-tool with mixed reads and writes in the middle, and read and write action pairs separated by a red dashed safety boundary on the right." >}}

So I went the other direction on four built-in mega-tools ([`triggers`](https://docs.mindroom.chat/external-triggers/), [`desktop`](https://docs.mindroom.chat/tools/desktop/), [`browser`](https://docs.mindroom.chat/tools/web-scraping-and-browser/), and [`matrix_api`](https://docs.mindroom.chat/tools/matrix-and-attachments/)) and split them into separate read and write functions, while bringing [`workflow`](https://docs.mindroom.chat/tools/workflows/) down to the same read/write pair.[^mega-split]
Splitting them did add some schema overhead per split, because shared arguments now appear on both functions, yet after the rest of the cleanup every one of those five toolkits still finished smaller than it started.

For large APIs, one read/write pair isn't enough.
MindRoom's [GitHub toolkit](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/custom_tools/github.py#L403-L410) covers 39 actions across dozens of parameters, so collapsing it into two functions would still leave a huge write tool mixing issue comments with repository deletes.
I split it into five functions instead: two reads (repos and files vs issues and pull requests) and three write tiers (issues, pull requests, and repo mutations), keeping each schema small and separating safe writes from destructive ones.[^github-split]

## Two other sources of schema bloat

Fewer functions was only part of the savings.
Looking across all 155 toolkits at once turned up two other sources of extra tokens that hit almost any Python agent harness.

First, when you annotate a parameter as `limit: int | None = None` in Python, standard JSON-schema generators emit `{"anyOf": [{"type": "integer"}, {"type": "null"}]}` instead of `"type": "integer"`.
That extra `null` branch is almost always redundant: the parameter is already absent from {{< tooltip text="A standard JSON vocabulary for describing what shape and types a JSON object must have, used by model providers to define tool arguments." >}}JSON Schema{{< /tooltip >}}'s `required` list, so omitting the key passes `None` in Python anyway.
I changed [the schema generator](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/tool_system/tool_schema.py#L162-L184) to emit plain JSON types for optional parameters defaulting to `None`, while still accepting an explicit `null` at runtime if a model sends one.[^anyof]
In that single commit, `anyOf` blocks across the catalog dropped by {{< tooltip text="With function count held fixed at 315 across schemas.json in PR #4432: 1,037 to 298 anyOf blocks (-71.3%), saving 6,704 tokens (-8.7%)." >}}71%{{< /tooltip >}}, and a five-model A/B check on optional-heavy tool calls scored 40/40 both before and after.
Parameters where `null` carries real meaning stay untouched, like a SQL `limit: int | None = 10` where passing `null` means "return all rows".

Second, MindRoom adds two optional helper arguments to tools: [`background_after`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/tool_jobs/background_after.py#L14-L24) to push slow work into a [background job](https://docs.mindroom.chat/architecture/background-tool-jobs/), and [`mindroom_output_path`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/tool_system/output_files.py#L35-L44) to write large outputs to disk.
Repeating their full descriptions on every function burned nearly a hundred tokens per tool.
Explaining both once in the system prompt and letting fast local tools opt out cut that overhead by {{< tooltip text="background_after shrank from 47 to 28 tokens and mindroom_output_path from 49 to 24 tokens per function, plus opt-outs for fast built-ins (~72 to 73% total drop)." >}}almost three quarters{{< /tooltip >}}.[^meta-params]

Here's how all three changes shrink all 39 functions of the GitHub toolkit step by step, drawn to token scale (click any step to pause and inspect it).

<div class="mr-schema-shrinker"></div>

Earlier that same week, before the toolkit rewrite started, I also tightened MindRoom's default {{< tooltip text="The hidden instructions prepended before the conversation that tell the model its role, rules, and available environment." >}}system prompt{{< /tooltip >}} to drop stale instructions and hide sections an agent doesn't use.[^prompt-trim]
Combined with the tool rewrite, the fixed per-turn prefix of MindRoom's representative Claude agent fixture (identical config and conversation history) {{< tooltip text="System messages fell from 2,968 to 1,215 tokens (-59.1%) and tool schemas from 3,909 to 1,740 tokens (-55.5%) in agent_anthropic.json (6,877 down to 2,955 tokens, -57.0%)." >}}dropped by more than half{{< /tooltip >}}, and its tool list shrank from 23 functions down to 9.
Even the calculator in that fixture went from eight functions (`add`, `subtract`, `multiply`, `divide`, `exponentiate`, `factorial`, `is_prime`, `square_root`) to one ([`calculate`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/custom_tools/calculator.py#L80-L100)).

{{< plot name="agentRequest" caption="Fixed prefix sent on every step of MindRoom's representative Claude agent fixture (identical config and history, Nov 24 vs Nov 27). System prompt fell 59% and tool schemas fell 56%. Hover for exact counts." >}}

## Test with the dumbest model you'd use

{{< tooltip text="The largest, most capable hosted models from major labs, as opposed to smaller models you can run on a laptop or home GPU." >}}Frontier models{{< /tooltip >}} like Claude Opus 5.5 and GPT-6.2 Astra get almost any tool call right, no matter how clunky or bloated the schema is.
If all your tests score 10/10 or 20/20, you have no signal.

To evaluate tool schemas properly, you have to pick the dumbest model you can still reasonably do useful work with, and see where it starts failing.
For me, that means self-hosted models that run on typical consumer hardware.
Lately I've been experimenting a lot with [Inkling 2 Mini](https://huggingface.co/thinkingmachines/Inkling-2-Mini), which has been great, and before that [Qwen 3.8 27B](https://huggingface.co/Qwen/Qwen3.8-27B) was my go-to local model.

To see where consolidation stops helping and starts hurting, I ran a controlled 400-trial benchmark on MindRoom's GitHub toolkit: the same 20 GitHub tasks across four consumer-scale open-weight models (local `inkling-2:mini` plus `qwen3.5-9b`, `gemma-4-26b`, and `gemma-4-31b` via OpenRouter) and `gpt-5-mini` as a stronger hosted reference, tested against four schema shapes covering the exact same 39 operations.[^github-eval]

{{< plot name="githubShapes" caption="Controlled 400-trial GitHub tool-calling benchmark across five models (20 tasks per arm, temperature 0 where supported). Top: exact first-try pass rate (thick green line is the five-model average, thin lines are individual models). Bottom: average prompt tokens per call on the same four shapes. Five functions match 39 at a third of the tokens, while 2 or 1 function drops accuracy by 10 to 14 points." >}}

The five read/write functions tied the 39-function REST schema on {{< tooltip text="Scored on the model's very first tool call: right function name, right action, all expected arguments matched after case and null normalization, and no off-action or unknown arguments." >}}exact first-try accuracy{{< /tooltip >}} (93/100 each) while using a third of the prompt tokens and staying within two tasks either way on every model.
Pushing further down to two functions or one mega-tool barely saved another couple hundred tokens, and dropped average accuracy to 83% and 79%.

Wrong-operation calls doubled from four in each of the 39-function and five-function arms to eight in the two-function arm.
The failure logs also showed two structural schema bugs.
First, the parameter list grows to the union of every action (42 parameters in the single-tool arm), so smaller models start passing wrong-action arguments like `branch` instead of `ref` or `issue_number` instead of `number`.
Second, JSON Schema's `required` list shrinks to the intersection of every action: the moment `create_repository` shares a tool with `edit_pull_request_comment`, you can't mark `repo_name` as required anymore, and models start dropping it.
Meanwhile, `gpt-5-mini`, the strongest model in the set, stayed at 95 to 100% across all four shapes, so if I'd only tested on it, I'd have missed the 14-point average drop.

In a separate 128-trial live A/B, I tested the search and web consolidation, which grouped operations under an `action` parameter in eleven toolkits.
Four smaller models went from 58/64 to 64/64 passes while using 23% fewer prompt tokens.[^wave24-eval]

### Evals, catalog traps, and CI checks

Alongside those benchmarks, I added a small 12-task evaluation harness ([`evals/tool_calling/`](https://github.com/mindroom-ai/mindroom/tree/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/evals/tool_calling)) that boots a real MindRoom agent with inline tools plus {{< tooltip text="Tools omitted from the main schema list. The model sees a one-line catalog entry and loads full definitions on demand via tool_search and call_tool." >}}deferred tools{{< /tooltip >}} ([docs](https://docs.mindroom.chat/tools/dynamic-tools/)) and runs full multi-turn loops on smaller models.[^eval]
Running that harness alongside a catalog-wide audit turned up three more mistakes.

**Negative warnings confuse tool search.**
The [`chat_ui`](https://docs.mindroom.chat/tools/chat-ui/) catalog entry said "never controls the user's browser" to stop models from confusing it with the browser tool.
Because [`tool_search`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/custom_tools/dynamic_tools.py#L208-L250) matches keywords, searching for `"browser"` kept ranking `chat_ui` right next to `browser`.
[Deleting that negative clause](https://github.com/mindroom-ai/mindroom/pull/4467) fixed retrieval.

**Never default an action to a write.**
[`matrix_message`](https://docs.mindroom.chat/tools/matrix-message/) defaulted `action` to `"send"`.
Whenever a model forgot to pass `action`, it defaulted to posting a message.
[Making `action` required](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/custom_tools/matrix_message.py#L132-L135) prevented accidental sends.[^explicit-action]

**Silent name collisions across toolkits.**
At the start of the week, 47 function names collided across the catalog, including `search_web`, `run_sql_query`, `send_email`, and `crawl`.
Enabling two integrations {{< tooltip text="When two enabled toolkits register functions with the same name, the later one quietly overwrites the earlier one so the model can only call one of them." >}}silently shadowed{{< /tooltip >}} one of them.
Consolidating the catalog and prefixing integration functions as `<toolkit>_<verb>` took collisions from 47 to zero.[^collisions]

All of those rules now live in [automated CI tests](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/tests/tool_system/test_toolkits.py#L126-L216) and a short [Tool Design Rules](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/AGENTS.md#tool-design-rules) section in `AGENTS.md`.[^ci-invariants]
A pull request can't merge if it adds a duplicate function name, an unprefixed integration function, or a mutating default action.

## Prompt caching doesn't make input tokens free

A common pushback against optimizing tool schemas is that {{< tooltip text="Model providers cache the unchanged prefix of your request (system prompt, tool schemas, earlier turns) between turns and bill cache reads at roughly 10% of normal input token prices." >}}prompt caching{{< /tooltip >}} discounts input tokens by 90% or more, so fixed schema tokens barely affect your bill.
I checked my own MindRoom usage over the past seven days across {{< tooltip text="345,924 OpenRouter-priced requests out of 370,145 total requests over 7 days, valued at published OpenRouter list prices." >}}345,924 requests{{< /tooltip >}} to see if that's true.[^spend-data]

{{< plot name="spendBreakdown" caption="Share of estimated spend by billing bucket across 345,924 MindRoom requests over seven days (published OpenRouter list prices, Nov 20 to 27, 2026). Even with heavy prompt caching (91.8% of all tokens are cache reads), input and cache tokens account for 81% of total spend while output is 19%. Hover for request counts and cache-read share." >}}

Across all models combined, 91.8% of all tokens were cache reads, and yet input and cache tokens still accounted for 81% of total spend while output was only 19%.
Those "cheap" cache reads alone added up to 25% to 40% of the bill across models, and 74% to 87% once you include cache writes for GPT-6.2 Sol, GPT-6.2 Astra, and Claude Opus 5.5.
And that's in a harness that goes to great lengths to keep the prompt cache warm: MindRoom [holds the system prompt prefix fixed](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/providers/pipeline/prompt_hold.py) even when the prompt or memory changes (injecting only a diff later in the thread), and [reuses the warm cached prefix during compaction](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/history/summary_fork.py), which many open-source harnesses don't do.

That doesn't mean smaller schemas will cut your whole bill in half.
In long coding threads (my median request size over that week was nearly 100k tokens), conversation history and tool outputs make up most of that cached prefix, so trimming a few thousand schema tokens is a small percentage of that thread's total cost, even though you still pay the cache-read fee for those schemas on every single turn.
As a share of the bill, smaller schemas make the biggest difference on shorter loops, fresh subagents, cold cache writes, and local models where every extra thousand tokens slows down {{< tooltip text="The forward pass where a model processes all input tokens (prompt, schemas, and history) before generating the first output token. On local GPUs, prefill latency grows directly with input length." >}}prefill{{< /tooltip >}} directly.

## What owning 155 toolkits costs

When Slack, Gmail, or Spotify changes an endpoint, nobody upstream is going to patch it for me.
Most of Agno's {{< tooltip text="87 Agno-backed toolkit modules were rewritten natively in Waves 2 through 8." >}}87 toolkits{{< /tooltip >}} were thin REST wrappers around [httpx](https://github.com/encode/httpx), and MindRoom still uses official vendor SDKs where the protocol is complex, so I think the trade is worth it.
It's still more code to maintain.

Merging and renaming 729 functions down to 298 can also break existing configs without warning.
If someone has an approval rule on an old write function like `slack_post`, upgrading could let the renamed `slack_send` run unapproved.
So MindRoom carries a {{< tooltip text="Refusing to start with an explicit error when configuration is ambiguous or outdated, rather than silently continuing with weaker permissions." >}}fail-closed{{< /tooltip >}} [rename table](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/config/retired_tool_renames.py#L1070) that rejects retired tool names in approval configs at startup and prints the replacement name.[^collisions]
That migration layer is extra code I wouldn't need if I'd never changed the names.

More broadly, I worry a lot less about breaking config compatibility than I used to, because I don't expect a human to do the upgrade by hand anyway.
An agent runs the upgrade, and because MindRoom ships with [`mindroom config validate`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/cli/config.py#L912-L919) and [`mindroom doctor`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/cli/doctor.py#L72) ([CLI docs](https://docs.mindroom.chat/cli/)), the error messages point straight at the fix and the user probably never even notices.

And I measured tokens across all 155 toolkits, not live accuracy across all 155.
I tested accuracy on GitHub (400 trials), the search and web consolidation (128 trials), and the `anyOf` change (80 trials), not every integration in the catalog.

## Takeaways

Wrapping a human API straight into tools is quick at first, but you pay for it in tokens on every turn.
Designing tools for models instead of humans halved MindRoom's schema size and separated read and write permissions.
In the cases I tested, the redesign kept them just as reliable for small models at a fraction of the tokens.

The catalog measurement scripts and results, the GitHub benchmark script, tasks, and all 400 trials, and the aggregate 7-day spend breakdown are [on GitHub next to this post's source](https://github.com/basnijholt/nijho.lt/tree/main/content/post/designing-functions-for-ai/reproduce).

[^waves]: At commit `a0471bd2d` (2026-11-25 14:27 PST), `src/` still had 233 Agno imports across 106 files (87 toolkit modules) and 47 `AGNO_COMPAT:` markers across 30 files (down from 126 reported on Oct 19).
    All dropped to 0 across nine waves in `mindroom-ai/mindroom`: Wave 1 [#4378](https://github.com/mindroom-ai/mindroom/pull/4378) (merged 2026-11-25 22:30 PST), Wave 2 [#4389](https://github.com/mindroom-ai/mindroom/pull/4389), Wave 3 [#4390](https://github.com/mindroom-ai/mindroom/pull/4390) and [#4408](https://github.com/mindroom-ai/mindroom/pull/4408), Wave 4 [#4388](https://github.com/mindroom-ai/mindroom/pull/4388), Wave 5 [#4394](https://github.com/mindroom-ai/mindroom/pull/4394), Wave 6 [#4401](https://github.com/mindroom-ai/mindroom/pull/4401), Wave 7 [#4392](https://github.com/mindroom-ai/mindroom/pull/4392), Wave 8 [#4403](https://github.com/mindroom-ai/mindroom/pull/4403), and Wave 9 [#4419](https://github.com/mindroom-ai/mindroom/pull/4419) (merged 2026-11-26 19:42 PST).

[^catalog-numbers]: Measured from [`tests/fixtures/agno_parity/tools/schemas.json`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/tests/fixtures/agno_parity/tools/schemas.json) as compact JSON tokenized with `tiktoken` `o200k_base` at commits `df7f97a04` (2026-11-24 13:16 PST) vs `295a31a16` (2026-11-27 17:34 PST): `github` 6,670 to 1,658 tokens (-75.1%), `gmail` 4,180 to 1,266 (-69.7%), `docker` 3,129 to 819 (-73.8%), and the nine [Microsoft 365 toolkits](https://docs.mindroom.chat/tools/microsoft-365/) (`outlook_mail`, `outlook_calendar`, `microsoft_files`, `microsoft_teams`, `microsoft_sharepoint`, `microsoft_todo`, `microsoft_onenote`, `microsoft_meetings`, `microsoft_people`, PR [#4435](https://github.com/mindroom-ai/mindroom/pull/4435)) from 17,408 to 7,168 tokens (-58.8%).
    With optional default-off functions enabled ([`schemas_all_enabled.json`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/tests/fixtures/agno_parity/tools/schemas_all_enabled.json)), the 155 toolkits total 317 functions with 0 duplicate names.

[^mega-split]: The split PR [#4458](https://github.com/mindroom-ai/mindroom/pull/4458) increased the compact JSON token count of each toolkit's `functions` array from `1943198dd~1` to `1943198dd`.
    Over the full Nov 24 to 27 comparison (`df7f97a04` to `295a31a16`), which also includes cleanup PR [#4471](https://github.com/mindroom-ai/mindroom/pull/4471), all five finished smaller: `triggers` 1 to 2 functions (-6.3% tokens), `desktop` 1 to 3 (`desktop_read`, `desktop_control`, `run_desktop_shell`, -6.7%), `browser` 1 to 2 (-13.2%), `matrix_api` 1 to 2 (-7.8%), and `workflow` 6 to 2 (-41.1%, consolidated to 1 in PR [#4436](https://github.com/mindroom-ai/mindroom/pull/4436) then split to read/write in #4458).

[^github-split]: On `main`, the 39 GitHub actions span 43 unique parameters (20 across reads, 29 across writes).
    The five functions in `src/mindroom/custom_tools/github.py` are [`github_read_repo`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/custom_tools/github.py#L711) (11 actions, 13 parameters), [`github_read_issues_prs`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/custom_tools/github.py#L1104) (10 actions, 16 parameters), [`github_write_issues`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/custom_tools/github.py#L1252) (7 actions, 8 parameters), [`github_write_pr`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/custom_tools/github.py#L1386) (4 actions, 16 parameters), and [`github_write_repo`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/custom_tools/github.py#L1544) (7 actions, 14 parameters, including `delete_repository` and `delete_file`).
    I chose five from parameter overlap and approval risk tiers rather than sweeping 4 vs 5 vs 6, then benchmarked 39 vs 5 vs 2 vs 1 functions below.

[^anyof]: PR [#4432](https://github.com/mindroom-ai/mindroom/pull/4432) (`154614019`), measured directly against parent `154614019~1` on `schemas.json` (315 functions in both): `anyOf` dropped from 1,037 to 298 (-71.3%) and tokens from 77,143 to 70,439 (-8.7%).
    Plain JSON types are emitted only for derived two-member nullable unions defaulting to `None` ([`tool_schema.py`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/tool_system/tool_schema.py#L162-L184)), and OpenAI Responses serialization sets `strict: false` automatically when optional fields are present ([`responses_wire.py`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/providers/openai/responses_wire.py#L356-L374)) so omitted arguments aren't rejected.
    A live 5-model A/B eval on 8 optional-heavy tool cases (80 trials across `gemma-4-26b-a4b-it`, `gemma-4-31b-it`, `qwen3.5-9b`, `gpt-5-mini`, and local `inkling-2:mini`) scored 40/40 in both arms (100% accuracy parity) while cutting prompt tokens by 5% to 19%.

[^meta-params]: PR [#4424](https://github.com/mindroom-ai/mindroom/pull/4424) (`0ca55779b`).
    Hiding `mindroom_output_path` from a fast tool's schema still keeps automatic >50 KiB output-to-file protection active at runtime.

[^prompt-trim]: PR [#4332](https://github.com/mindroom-ai/mindroom/pull/4332) (`00fd8ff3a`, merged 2026-11-24 13:41 PST) and PR [#4345](https://github.com/mindroom-ai/mindroom/pull/4345).
    Fixture measured on [`tests/fixtures/agno_parity/prompts/agent_anthropic.json`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/tests/fixtures/agno_parity/prompts/agent_anthropic.json) (`requests[0]`) at `df7f97a04` vs `295a31a16` (`o200k_base`).

[^eval]: PR [#4440](https://github.com/mindroom-ai/mindroom/pull/4440) (`d6c321073`) added [`evals/tool_calling/`](https://github.com/mindroom-ai/mindroom/tree/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/evals/tool_calling).

[^explicit-action]: PR [#4477](https://github.com/mindroom-ai/mindroom/pull/4477) (`dad71b234`, merged 2026-11-27 17:18 PST) removed the `action="send"` default on `matrix_message` and enforced required `action=` enums across the catalog in CI ([`test_catalog_action_enums_are_required`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/tests/tool_system/test_toolkits.py#L208-L216), with one read-only exception for `matrix_room`).

[^collisions]: Consolidation reduced duplicate function names from 47 to 12.
    PR [#4464](https://github.com/mindroom-ai/mindroom/pull/4464) (`0dbaeb16e`) took collisions from 12 to zero by normalizing 74 functions across 42 integration toolkits and added fail-closed approval rename mappings in [`src/mindroom/config/retired_tool_renames.py`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/src/mindroom/config/retired_tool_renames.py).

[^github-eval]: Controlled single-turn benchmark (20 unambiguous GitHub tasks spanning all five groups, 4 arms, 5 models, 400 trials total, temperature 0 where supported, harness meta-parameter stripped from all arms so pure API shape is compared).
    I mechanically merged the five-function arm into the two- and one-function arms by concatenating the descriptions and setting `required: ["action"]`.
    Schema sizes (`o200k_base`): 39 functions 4,480 tokens (max 10 params/fn), 5 functions 1,488 tokens (max 15), 2 functions 1,338 tokens (max 28), 1 function 1,258 tokens (max 42).
    Exact first-try pass rates (out of 20) for 39 / 5 / 2 / 1 functions: `inkling-2:mini` 16 / 17 / 13 / 13, `qwen/qwen3.5-9b` 20 / 18 / 16 / 14, `google/gemma-4-26b-a4b-it` 19 / 18 / 15 / 14, `google/gemma-4-31b-it` 18 / 20 / 20 / 18, `openai/gpt-5-mini` 20 / 20 / 19 / 20.
    Totals across 100 trials per arm: 93 / 93 / 83 / 79 passed.
    Wrong-operation errors: 4 / 4 / 8 / 5.
    Wrong or leaked parameter errors: 0 / 0 / 1 / 7.
    Missing-argument errors: 3 / 3 / 8 / 9.

[^wave24-eval]: PR [#4439](https://github.com/mindroom-ai/mindroom/pull/4439) (`c4ea7f762`) consolidated 11 search, research, math, and web-scraping toolkits (including `calculator` 8 to 1, `serper` 4 to 2, `exa` 5 to 2, `brightdata` 4 to 1, `oxylabs` 4 to 1, `spider` 3 to 1).
    Live A/B eval across 16 cases and four models (64 trials per arm, 128 trials total): `gemma-4-26b-a4b-it` 14/16 to 16/16 (-19.1% prompt tokens), `gemma-4-31b-it` 14/16 to 16/16 (-30.6%), `qwen3.5-9b` 16/16 to 16/16 (-23.0%), `gpt-5-mini` 14/16 to 16/16 (-19.8%).
    Overall passes went from 58/64 to 64/64, with 23.4% fewer prompt tokens.

[^spend-data]: Measured across 345,924 OpenRouter-priced MindRoom requests over seven days (Nov 20 to 27, 2026) using published OpenRouter list prices for prompt, completion, `input_cache_read`, and `input_cache_write` tokens.
    Token totals: 91.8% cache read, 5.9% uncached input, 1.8% cache write, and 0.6% output.
    The median request input size was 97,313 tokens (p90: 268,837).
    In order of cache read, cache write, uncached input, and output, spend shares across all models were 29.7% / 21.6% / 30.0% / 18.7%.
    For `GPT-6.2 Sol`, the shares were 40.1% / 41.2% / 0.1% / 18.6%.
    For `Claude Opus 5.5`, the shares were 38.7% / 35.7% / 2.7% / 22.9%.
    For `GPT-6.2 Astra`, the shares were 33.4% / 54.0% / 0.2% / 12.5%.
    For `Claude Fable 5.2`, the shares were 28.3% / 24.6% / 7.4% / 39.6%.
    For `Gemini 4 Neon`, the shares were 24.8% / 0.0% / 58.1% / 17.1%.

[^ci-invariants]: [`tests/tool_system/test_toolkits.py`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/tests/tool_system/test_toolkits.py#L126-L216) and [`AGENTS.md`](https://github.com/mindroom-ai/mindroom/blob/295a31a164c3e1e36b9e168daa5dd13be4a1f63b/AGENTS.md#tool-design-rules) Tool Design Rules (PRs [#4464](https://github.com/mindroom-ai/mindroom/pull/4464), [#4473](https://github.com/mindroom-ai/mindroom/pull/4473), and [#4477](https://github.com/mindroom-ai/mindroom/pull/4477)).

<script src="tools-demo.js" defer></script>

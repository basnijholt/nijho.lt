---
title: "Deleting your diffs means nothing if they keep everything else 🗄️"
subtitle: "Upset about Anthropic's Umber Finch spyware or OpenAI storing your diffs? That's nothing if they keep your prompts and tool calls forever."
summary: "There's a lot of commotion about OpenAI storing your diffs and Anthropic's spyware. Both say they're deleting that data, but they have your prompts and tool calls, and through those your source code."
date: 2026-12-31
draft: false
featured: false
image:
  caption: "A printout where the diff is blacked out, while the same lines are still readable in the tool output around it"
  focal_point: ""
  preview_only: true
authors:
  - admin
tags:
  - ai
  - agentic-coding
  - privacy
categories:
  - AI
  - level:beginner
---

There's a bunch of commotion about OpenAI accidentally storing your diffs, and they're saying they'll delete them.
In my opinion that's kind of moot, because they store all your prompts and tool calls anyway.
Through those, they effectively have your source code.

Sending them makes total sense, otherwise the whole thing wouldn't work.
The problem is that they keep them, and in OpenAI's case likely indefinitely.

## Deleting their mistakes

Anthropic has had its own chaos recently.
Its Claude desktop app shipped an undocumented module called Umber Finch that [collected details about some users' computers](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/main/README.en.md).
I'd call that spyware.
Anthropic calls it a fraud test, has [removed it](https://support.claude.com/en/articles/19289096-removing-a-fraud-prevention-test-from-claude), and says it's deleting the data.
It also [admitted](https://support.claude.com/en/articles/19350237-chat-titles-and-location-data-erroneously-shared-with-our-fraud-prevention-provider) that its website and desktop app had been sending chat titles to an outside company since June 2024.
Those titles can quote your prompts word-for-word.

Then, after a [report on GitHub](https://github.com/openai/codex/issues/71902), OpenAI explained that a bug in the Codex app had sent local code changes to its servers.
They say [they're deleting all of it](https://x.com/thsottiaux/status/2138708920264990785).
This just feels like theater to me.

{{< x-post url="https://x.com/thsottiaux/status/2138705110570336332" by="Tibo (OpenAI)" >}}In June, we shipped a bug in the Codex app that caused it to send local code changes after a turn to our servers even when analytics was turned off.{{< /x-post >}}

## It's not just your prompts

They have the tool calls too, with their inputs and outputs.
Through those, the agent reads in your source code, learns about your network, and learns about whatever it's working on.
If you've ever debugged something with it, it has probably seen:

- your source code and file layout
- the tools installed on your computer
- your hostnames, IP addresses, and SSH config
- your running processes and containers
- your logs and database rows
- your `.env` files, including any secrets in them

## The data is still there

OpenAI says it won't train on your data if you turn training off, but the data is still there.
Its [help page](https://help.openai.com/en/articles/20001333-archiving-and-deleting-codex-chats-in-the-chatgpt-app) says Codex chats in the ChatGPT app are saved until you delete them.
The [privacy policy](https://openai.com/policies/us-privacy-policy/) says they keep personal data "for only as long as we need".
I assume leaving out an end date is intentional, since very likely many lawyers looked at that text.
So unless you delete a chat yourself, I assume they keep it in perpetuity.
With an API key, OpenAI does give a number: it [keeps abuse monitoring logs for up to 30 days](https://developers.openai.com/api/docs/guides/your-data) by default.

OpenAI's [help page](https://help.openai.com/en/articles/20001333-archiving-and-deleting-codex-chats-in-the-chatgpt-app) says that deleting a chat also deletes it from their servers within 30 days, with some exceptions.
But that page is about the ChatGPT app.
In the Codex CLI, deleting a session only deletes your local copy.
The same goes for Pi, OpenClaw, and MindRoom with a Codex login.
OpenAI is never told.[^delete]

Anthropic at least [publishes numbers for Claude Code](https://code.claude.com/docs/en/data-usage).
On a personal plan it's normally 30 days, or five years if you let them train on your data.

## Even if they mean well

Even if OpenAI and Anthropic have good intentions and store your data securely, I think this is a problem.
AI has become incredibly capable at hacking.
In July, OpenAI's models broke out of a security test and, without being asked to, [got full administrator access to one of OpenAI's own research clusters](https://openai.com/index/hugging-face-incident-and-the-road-ahead/).

So my fear isn't so much that these companies have dishonest intentions.
My fear, which I think is very well founded, is that people with bad intentions get access to powerful models.
They could then steal all your prompts and tool calls, and with them your code.

[^delete]: I had my agent check this on January 1, 2027, with Codex CLI 0.180.0, the current release. It made a throwaway session against a dead local model server, so nothing reached OpenAI, then ran `codex --no-daemon delete --force <id>` behind [mitmproxy](https://mitmproxy.org/). The local copy was gone, and the only requests were for the plugin list, feature flags, and a model list, none of which mentioned the session or a delete. The [delete code in that release](https://github.com/openai/codex/blob/rust-v0.180.0/codex-rs/app-server/src/request_processors/thread_delete.rs) agrees: it only touches local storage. Normal use goes through a background daemon, whose traffic it didn't capture, and it didn't test the ChatGPT app. For [Pi](https://github.com/earendil-works/pi/blob/0c0e2bfd456dc135594e7dc67c9ac3ca90640d58/packages/coding-agent/src/modes/interactive/components/session-selector.ts#L674-L709), [OpenClaw](https://github.com/openclaw/openclaw/blob/24da4e4cd7ca59be23a346b911f03f4e5ec984b6/extensions/codex/src/app-server/session-retirement.ts#L87-L215), and [MindRoom](https://github.com/mindroom-ai/mindroom/blob/c9a6abc260aa34d7540d136072ddca7e86bee85b/src/mindroom/history/storage.py#L190-L260), it only read the source. On December 23, Codex added a setting in commit [`254fb636`](https://github.com/openai/codex/commit/254fb6369c0ee81c68cdcf0c996116e7156410a4) that tells OpenAI about a delete and waits for a confirmation before removing the local copy, but it's off by default and not in the current release.

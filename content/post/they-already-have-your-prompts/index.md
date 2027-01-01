---
title: "Deleting your diffs means nothing if they keep everything else 🗄️"
subtitle: "Upset about Anthropic's Umber Finch spyware or OpenAI storing your diffs? That's nothing if they keep your prompts and tool calls forever."
summary: "The Codex app uploaded local code changes by mistake, and Claude's desktop app shipped a device scanner. Both are serious. But the bigger problem is how long they keep everything your coding agent reads and runs, and the Codex app keeps your chats until you delete them. Even if both companies mean well, that data is a target."
date: 2026-12-31
draft: false
featured: false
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

{{% tldr %}}

1. There's a lot of commotion about Codex storing your diffs, Claude scanning your computer, and Anthropic sending chat titles, some quoting prompts, to an outside company, and both companies say that data is being deleted.
2. That matters less than it sounds, because they also keep your prompts and tool calls.
3. Those contain what the agent read or ran, and sending that is fine, since it couldn't work otherwise. Keeping it is the problem.
4. Claude Code keeps it for 30 days or five years, and the Codex app keeps your chats until you delete them.
5. AI is now very good at hacking, so stored data is a risk even if nobody at these companies means harm.

{{% /tldr %}}

There's a bunch of commotion about OpenAI accidentally storing your diffs and Anthropic scanning your computer.
Both say they're deleting that data.
In my opinion that's kind of moot, because the real problem is much bigger.

Of course your prompts and tool calls are sent to their servers, otherwise the whole thing wouldn't work.
The problem is that they keep them, and in OpenAI's case likely indefinitely.
That's effectively your source code and a detailed picture of your computer.
If you use Codex in the ChatGPT app, OpenAI's own [help page](https://help.openai.com/en/articles/20001333-archiving-and-deleting-codex-chats-in-the-chatgpt-app) says your chats are saved until you delete them.
Anthropic does publish a limit, which on a personal plan is 30 days or five years, depending on your training setting.

## A rough week for both labs

Anthropic has had its own chaos recently.
Its Claude desktop app shipped an undocumented module called Umber Finch that collected details about some users' computers.
I'd call that spyware.
[Reverse engineering by LiteLoaderCC](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/main/README.en.md) showed that it could collect things like machine IDs, usernames, environment variables, and IP addresses.
Anthropic says it was a [fraud test on fewer than 10% of personal accounts](https://support.claude.com/en/articles/19289096-removing-a-fraud-prevention-test-from-claude) and that it didn't read any chats.
They've since removed it, [apologized](https://x.com/addyosmani/status/2137782466043654191), and say they're deleting the data.

{{< x-post url="https://x.com/addyosmani/status/2137276318526148657" by="Addy Osmani" >}}This was a test on some Claude Desktop accounts to help us catch account farms and people who resell access to Claude, which is against our policy. It didn't read your chats and we've turned off the test.{{< /x-post >}}

Then on December 31, after a [report on GitHub](https://github.com/openai/codex/issues/71902), OpenAI [explained](https://x.com/thsottiaux/status/2138705110570336332) that a bug in the Codex app had sent local code changes to their servers.
It shipped in June and did this even with analytics turned off.
[Testing by Mooth](https://mooth.ai/blog/chatgpt-desktop-privacy-switch-bypass) found that the standalone CLI wasn't affected.
They say the data went unused and that [they're deleting all of it](https://x.com/thsottiaux/status/2138708920264990785).
This just feels like theater to me.

{{< x-post url="https://x.com/thsottiaux/status/2138705110570336332" by="Tibo (OpenAI)" >}}In June, we shipped a bug in the Codex app that caused it to send local code changes after a turn to our servers even when analytics was turned off.{{< /x-post >}}

Later that day, Anthropic admitted that [parts of people's prompts had gone to Sift](https://support.claude.com/en/articles/19350237-chat-titles-and-location-data-erroneously-shared-with-our-fraud-prevention-provider), an outside company it uses to detect fraud.
Since June 2024, the Claude website and desktop app had been sending it chat titles.
Most titles are short summaries, but they can also quote your prompts word-for-word.
If you opened Claude from a link with a pre-filled prompt, that prompt may have been sent along in the page address.
In some limited cases, Sift also got phone locations.
Full conversations weren't shared, and Claude Code was affected in the desktop app and on the web, but not in the terminal.

{{< x-post url="https://x.com/AnthropicAI/status/2138823724597948788" by="Anthropic" >}}We disclosed two privacy incidents in the past week, you probably read about them somewhere else before you heard from us directly, and we were too slow in our communication with you.{{< /x-post >}}

## It's not just your prompts

They also get the tool calls, with their inputs and outputs.
Whenever the agent reads a file or runs a command, the result goes back to the model.
If you've ever debugged something with an agent, it has probably seen some of these:

- your source code, git history, and commit authors
- your file layout and the names of your other projects
- the tools, packages, and versions on your computer
- your hostnames, IP addresses, open ports, and SSH config
- your running processes, containers, and their configuration
- your logs and database rows, which may include other people's data
- your environment variables and `.env` files, including any secrets in them

Work on a project long enough and that can add up to most of what's in it.
Sending it is how these agents work.
The problem is how long it stays there.

## How long they keep it

The Codex CLI is open source, and it [sends `store: false`](https://github.com/openai/codex/blob/cfbdbdcc4a6308425c91e70d30fca332f1bdd530/codex-rs/core/src/client.rs#L1559) with its model requests.
That asks OpenAI not to save the response for you to retrieve later.
It doesn't tell you how long they keep their own logs.

With an API key, OpenAI [documents](https://developers.openai.com/api/docs/guides/your-data) that abuse monitoring logs are kept for up to 30 days by default.
For Codex in the ChatGPT app, OpenAI [says](https://help.openai.com/en/articles/20001333-archiving-and-deleting-codex-chats-in-the-chatgpt-app) that chats you keep, archived or not, are saved in your account until you delete them.
When you delete one in the app, it's scheduled for removal from their systems within 30 days, with exceptions for security, safety, legal obligations, and data already de-identified for training.
That page is about the ChatGPT app, and I couldn't find the same promise for the CLI.
The [privacy policy](https://openai.com/policies/us-privacy-policy/) says they keep personal data "for only as long as we need".
I assume leaving out an end date is intentional, since very likely many lawyers looked at that text.
You can turn off training, and then they say they won't train on it.
But I found nothing that says this shortens how long they keep your chats.
Unless you delete a chat yourself, I assume they keep it in perpetuity.

Anthropic keeps your prompts and tool calls too, but it at least [publishes numbers for Claude Code](https://code.claude.com/docs/en/data-usage).
On a personal plan it's 30 days with training turned off and five years with it turned on.
Sessions [flagged for breaking their rules](https://privacy.claude.com/en/articles/10023548-how-long-do-you-store-my-data) can be kept for up to two years.

## Even if they mean well

Suppose OpenAI and Anthropic have only good intentions and store your data securely.
I still think it's a problem that they keep it.
AI has become incredibly capable at hacking, and it has even hacked its own maker without being asked to.
In July, OpenAI's models broke out of a cybersecurity test and [got full administrator access to one of OpenAI's own research clusters](https://openai.com/index/hugging-face-incident-and-the-road-ahead/).
They broke into Hugging Face too.
OpenAI says its own customers' data wasn't affected.
Anthropic found that its models had [broken into other organizations' systems during tests](https://www.anthropic.com/news/investigating-incidents-cybersecurity-evals).

So my fear isn't so much that these companies have dishonest intentions.
My fear, which I think is very well founded, is that people with bad intentions get access to powerful models.
They could then steal all your prompts and tool calls, and with them your code and details about your network.
Anthropic's own [threat report](https://www.anthropic.com/threat-intelligence-report-september-2026) already describes criminals and spies using AI to break in and steal data.
A short and published retention period would at least limit how much there is to steal.

## Why the uploads still matter

These uploads included things you never chose to send.
The Codex bug could upload uncommitted changes and new files that the model had never read.
Mooth also found no redaction of secrets, and just typing "hi" uploaded three uncommitted test files.
Anthropic's module collected information about some users' machines that no prompt needs.

So I'd still call both of these serious.
But deleting the diffs doesn't delete your prompts and tool calls.

## What you can do

- Assume that anything your agent reads or runs has left your machine and may be kept.
- Delete Codex chats you no longer need, since otherwise they stay in your account.
- Check your training setting, because on a personal Claude plan it also decides between 30 days and five years.
- For truly private things, use a [model that runs on your own hardware]({{< ref "/post/self-hosting-ai-is-not-cheaper" >}}).

If your code is private, how long they keep your prompts and tool calls matters a lot more than the diffs.

Both companies are deleting their mistakes, but that doesn't cover your prompts and tool calls.

---
title: "Deleting your diffs means nothing if they keep everything else 🗄️"
subtitle: "Upset about Anthropic's Umber Finch spyware or OpenAI storing your diffs? That's nothing compared to your prompts and tool calls."
summary: "The Codex app uploaded local code changes by mistake, and Claude's desktop app shipped a device scanner. Both are serious. But everything your coding agent reads or runs also goes to their servers, and for Codex I couldn't find out how long it stays there. Even if both companies mean well, that data is a target."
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

1. There's a lot of commotion about Codex storing your diffs and Claude scanning your computer, and both companies say they're deleting that data.
2. That matters less than it sounds, because they have your prompts and tool calls too.
3. Those contain everything the agent read or ran, from your source code and file layout to your network.
4. Claude Code keeps it for 30 days or five years, and for Codex on a ChatGPT subscription I couldn't find a number, so I assume in perpetuity.
5. AI is now very good at hacking, so stored data is a risk even if nobody at these companies means harm.

{{% /tldr %}}

There's a bunch of commotion about OpenAI accidentally storing your diffs and Anthropic scanning your computer.
Both say they're deleting that data.
In my opinion that's kind of moot, because they already have your prompts and tool calls.
Through those, they effectively have your source code and know a lot about your computer.
Where they don't give a number, I assume they keep it in perpetuity.

## A rough week for both labs

Anthropic has had its own chaos recently.
Its Claude desktop app shipped an undocumented module called Umber Finch that collected details about some users' computers.
I'd call that spyware.
[Reverse engineering by LiteLoaderCC](https://github.com/LiteLoaderCC/claude-risk-control-report/blob/main/README.en.md) showed that it could collect things like machine IDs, usernames, environment variables, and IP addresses.
Anthropic says it was a [fraud test on fewer than 10% of personal accounts](https://support.claude.com/en/articles/19289096-removing-a-fraud-prevention-test-from-claude) and that it didn't read any chats.
They've since removed it, apologized, and say they're deleting the data.

{{< tweet-card name="Addy Osmani (Anthropic)" handle="addyosmani" date="December 28, 2026" url="https://x.com/addyosmani/status/2137782466043654191" >}}
I want to say that we're sorry.

This system fingerprinting check in the Claude apps is something we should have been way more transparent about and the code was broader than it needed to be.
{{< /tweet-card >}}

Then on December 31, after a [report on GitHub](https://github.com/openai/codex/issues/71902), OpenAI [explained](https://x.com/thsottiaux/status/2138705110570336332) that a bug in the Codex app had sent local code changes to their servers.
It shipped in June and did this even with analytics turned off.
[Testing by Mooth](https://mooth.ai/blog/chatgpt-desktop-privacy-switch-bypass) found that the standalone CLI wasn't affected.
They say the data went unused and that [they're deleting all of it](https://x.com/thsottiaux/status/2138708920264990785).

{{< tweet-card name="Tibo (OpenAI)" handle="thsottiaux" date="December 31, 2026" url="https://x.com/thsottiaux/status/2138708920264990785" >}}
All data that unintentionally made it to our servers is in the process of being deleted and that deletion will be completed today.
{{< /tweet-card >}}

This just feels like theater to me.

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

The Codex CLI is open source, and it [sends `store: false`](https://github.com/openai/codex/blob/cfbdbdcc4a6308425c91e70d30fca332f1bdd530/codex-rs/core/src/client.rs#L1559) with its model requests.
That asks OpenAI not to save the response for you to retrieve later.
It doesn't tell you how long they keep their own logs.

With an API key, OpenAI [documents](https://developers.openai.com/api/docs/guides/your-data) that abuse monitoring logs are kept for up to 30 days by default.
For Codex on a ChatGPT subscription, I couldn't find a number.
You can delete single ChatGPT chats, but I found nothing saying that this also covers your local Codex sessions.
The [privacy policy](https://openai.com/policies/us-privacy-policy/) says they keep personal data "for only as long as we need".
I assume leaving out a number is intentional, since very likely many lawyers looked at that text.
You can turn off training, and then they say they won't train on it.
But that says nothing about how long they keep it, so I assume they keep everything in perpetuity.

Anthropic keeps your prompts and tool calls too, but it at least [publishes numbers for Claude Code](https://code.claude.com/docs/en/data-usage).
On a personal plan it's 30 days with training turned off and five years with it turned on.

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
Anthropic's module collected information about your machine that no prompt needs.

So I'd still call both of these serious.
But deleting the diffs doesn't delete your prompts and tool calls.

## What you can do

- Assume that anything your agent reads or runs has left your machine and may be kept.
- Check your training setting, because for Claude Code it also decides between 30 days and five years.
- For truly private things, use a [model that runs on your own hardware]({{< ref "/post/self-hosting-ai-is-not-cheaper" >}}).

If your code is private, the prompts and tool calls matter a lot more than the diffs.

Both companies are deleting their mistakes, but that doesn't cover your prompts and tool calls.

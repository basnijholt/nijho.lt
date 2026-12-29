---
title: "Dark magic with Matrix 🪄"
subtitle: "How I get a chat protocol to do much more than chat"
summary: "Matrix gives MindRoom encryption and federation for free, but it wasn't made for AI agents. Here's how it controls computers, carries HTTP requests, and streams live text anyway."
date: 2026-12-28
draft: false
featured: false
image:
  caption: "Dark magic with Matrix: one chat message puts an agent to work on two laptops"
  focal_point: ""
  preview_only: true
authors:
  - admin
tags:
  - ai
  - agents
  - matrix
  - mindroom
  - open-source
categories:
  - AI
  - Software Development
  - level:intermediate
---

Matrix is a chat protocol.
I've been doing things with it that feel like they should be illegal.
I can fully [remotely control a desktop](https://docs.mindroom.chat/tools/desktop/) over Matrix.
I can [call my AI agents](https://docs.mindroom.chat/voice-calls/), turn on my camera or share my screen, and they {{< tooltip text="Matrix only sets up the call. The audio and video go over WebRTC, just like in Element Call." >}}see it live{{< /tooltip >}}.
I even do HTTP over Matrix.
Its creators meant it to carry [any kind of data](https://spec.matrix.org/latest/), not just chat, and they designed it so well that all of this works.

Here I ask one agent from my phone to book a trip, and it works on two of my computers at once.

{{< video autoplay="true" loop="true" controls="yes" src="computer-use.mp4" >}}

*Every feature in this post is real, and these are recordings of the real MindRoom Chat and Element apps.
For the demos, I scripted the conversations, mocked up everything around the apps, and sped up the long waits.*

[MindRoom]({{< ref "/post/mindroom" >}}) is my open-source system for AI agents that live in Matrix ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom), [docs](https://docs.mindroom.chat/)).

{{% tldr %}}
Matrix gives me encryption, federation, and bridges to other chat apps for free.
When the protocol gets in the way, I work around it, and this post shows how.
{{% /tldr %}}

{{< toc >}}

## What Matrix is

[Matrix](https://matrix.org/) is an open standard for chat.
It's federated the same way email is.
Anyone can run a server, called a homeserver, and people on different servers can still talk to each other.
You pick the app you like, and [Element](https://element.io/) is the one most people use.
Chats can be {{< tooltip text="Only the people in the conversation can read the messages. The servers in between pass along scrambled text." >}}end-to-end encrypted{{< /tooltip >}}.

It also has a few different ways to move data around, and the tricks below use all of them.

- [Timeline events](https://spec.matrix.org/latest/client-server-api/#types-of-room-events) are the messages you see, and they stay in the room's history.
- State events hold the room's current settings, such as its name.
- Ephemeral events are short-lived updates that don't get saved in the history.
- [To-device messages](https://spec.matrix.org/latest/client-server-api/#send-to-device-messaging) go straight from one device to another, outside any room.

## The parts of MindRoom

The homeserver is the Matrix server that passes messages around.
[MindRoom Chat](https://docs.mindroom.chat/mindroom-chat/) is our own app, though Element works too.
It runs on [iOS](https://docs.mindroom.chat/ios/), Android, Apple Watch, [macOS](https://docs.mindroom.chat/installation/macos-app/), Linux, and in the browser.
The backend is a Python program that runs the [agents](https://docs.mindroom.chat/configuration/agents/), and they log in like any other user.
The agents stick around and [remember things](https://docs.mindroom.chat/memory/) between conversations.
By default, each [thread](https://docs.mindroom.chat/configuration/threads/) is its own {{< tooltip text="What the model can see while answering, mainly the conversation so far." >}}context window{{< /tooltip >}}, so a new thread is a natural place to start fresh.

{{< figure src="parts.svg" caption="Everything connects to the homeserver. MindRoom Chat can also talk to the backend directly, when it can reach it." alt="Diagram with the Matrix homeserver in the middle. MindRoom Chat or any other Matrix app, the MindRoom backend that runs the agents, and MindRoom Desktop on your computers all connect to it. A dashed arrow shows that MindRoom Chat can also talk to the backend directly over HTTP." >}}

Your homeserver can be public or private.
The backend doesn't need to be reachable from the internet at all.
If you do expose it, put authentication in front of it.

## Two rules

I try to stick to two rules when I build on top of this.
First, MindRoom works with any Matrix client and server, and our own apps only add extras.
Second, as much as possible lives in Matrix, especially the conversation.
Keeping both takes some tricks.

## Controlling a computer

If you've used a computer use plugin in ChatGPT, it's like that, but on steroids.
One agent can control several of my computers at the same time, like in the recording at the top.
That's how agents get a screen on the little Mac cluster from my [home compute post]({{< ref "/post/home-compute" >}}).

In the browser, agents work with the page's own buttons and fields through [an extension](https://docs.mindroom.chat/tools/desktop/#use-the-signed-in-browser-profile).
In Mac apps, they use the accessibility information that screen readers also rely on.
Clicking on a spot in a screenshot is only the fallback.

To-device messages usually carry things like encryption keys.
MindRoom also uses them to send each click and command to my computer.
Commands and replies are encrypted, and screenshots travel as encrypted files.
The computer only connects out to the homeserver, so it needs no open port.
By default, an agent gets only the [apps and folders I picked](https://docs.mindroom.chat/tools/desktop/#3-choose-local-access), and [shell commands need my approval](https://docs.mindroom.chat/tools/desktop/#shell-commands).
I can also give it [full access](https://docs.mindroom.chat/tools/desktop/#full-control).
On a Mac, most of it happens in the background, and agents can use several browser tabs at once.

## Calling an agent

I can be chatting with an agent about something, [start a call from that thread](https://docs.mindroom.chat/voice-calls/#calling-an-agent-about-a-thread), and keep going out loud.
The agent starts with the recent messages, and the [transcript](https://docs.mindroom.chat/voice-calls/#call-transcripts) normally lands back in the thread afterwards.

In a private call, I can [turn on my camera or share my screen](https://docs.mindroom.chat/voice-calls/#sharing-a-screen-or-camera-with-the-agent) and ask about what it sees.
Matrix only [sets up the call](https://github.com/matrix-org/matrix-spec-proposals/pull/4143), while audio and video go over {{< tooltip text="A standard for sending live audio and video, used by most browser video calls." >}}WebRTC{{< /tooltip >}} through {{< tooltip text="An open-source media server that relays the audio and video between the people in a call." >}}LiveKit{{< /tooltip >}}, just like in [Element Call](https://github.com/element-hq/element-call).
Live viewing uses OpenAI's [GPT-Live](https://openai.com/index/introducing-gpt-live/) model, so the video goes to OpenAI after I approve it.
Screen sharing works in our Mac, iPhone, and iPad apps, and the camera also works in the browser.

Here I ask about my chess game in a thread, then call the agent and point my camera at the board.

{{< video autoplay="true" loop="true" controls="yes" src="call-with-camera.mp4" >}}

## Why we do HTTP over Matrix

I can be out for a walk, talk to my phone, and watch my words turn into text in MindRoom Chat.
The computer doing that work sits at home, where my phone can't even reach it directly.

Not everything belongs in Matrix, and [dictation](https://docs.mindroom.chat/voice/#streaming-composer-dictation) is a good example.
At home, the app sends my voice straight to the backend over HTTP, the plain request and response protocol your browser uses.
Sending it through the homeserver would only add round trips and make it feel slower.

That breaks down when I leave the house without a {{< tooltip text="Virtual private network. It lets a device away from home behave as if it were on the home network." >}}VPN{{< /tooltip >}}, because the app can't reach the backend anymore.
My homeserver is still reachable though.
I run [mindroom.chat](https://mindroom.chat) as a public, federated homeserver that anyone can sign up for.
So the app falls back to HTTP over Matrix.
It [wraps each request](https://github.com/mindroom-ai/mindroom/blob/cac1fb7e41fb074cbe88ee9e3e9d0db83adf443b/src/mindroom/matrix/http_protocol.py) in an encrypted to-device message, and the response comes back the same way.
Large requests and responses go as encrypted files, up to 8 MiB.
It's a bit slower that way, but dictation and much else keep working.
Anything that needs a {{< tooltip text="A connection that stays open, so both sides can send data at any moment." >}}WebSocket{{< /tooltip >}} still needs a direct connection.
That includes the live views of an agent's terminal and [browser](https://docs.mindroom.chat/tools/worker-computer/) in the chat (yes, you can watch it work and even take over 🤯).
The terminal view is a private plugin for now.

On this walk I leave my Wi-Fi in the middle of dictating, and the words keep coming.

{{< video autoplay="true" loop="true" controls="yes" src="dictation-on-a-walk.mp4" >}}

The same kind of message also works as a private {{< tooltip text="Remote procedure call." >}}RPC{{< /tooltip >}}.
That lets the app ask an agent a question and get an answer back, without posting anything in the room.
For example, it asks which models and commands the agent has.
You can use [any model](https://docs.mindroom.chat/configuration/models/) you've set up, cloud or local, and switch in the middle of a conversation.
Typing a slash in MindRoom Chat lists [commands](https://docs.mindroom.chat/chat-commands/), much like in Claude Code or Codex, and you can add your own with [plugins](https://docs.mindroom.chat/plugins/).

## Streaming text without saving every step

Matrix uses ephemeral events for things like [who's online](https://spec.matrix.org/latest/client-server-api/#presence), [who's typing](https://spec.matrix.org/latest/client-server-api/#typing-notifications), and [what you've read](https://spec.matrix.org/latest/client-server-api/#receipts).
Nobody needs those saved in a database forever.
A half-written reply is the same kind of thing.

Matrix has no built-in streaming.
I first [faked it]({{< ref "/post/mindroom" >}}) by [editing the same message](https://spec.matrix.org/latest/client-server-api/#event-replacements) over and over, and every edit is saved forever.
Compatibility with the rest of the Matrix ecosystem matters a lot to me.
So that still works on any homeserver, including {{< tooltip text="The most widely used Matrix server, which many people run themselves." >}}Synapse{{< /tooltip >}}.
[Our fork](https://github.com/mindroom-ai/mindroom-tuwunel) of [Tuwunel](https://github.com/matrix-construct/tuwunel), a Matrix server written in Rust, unlocks the fast version.
In [MindRoom Chat](https://github.com/mindroom-ai/mindroom-chat), replies then [stream](https://docs.mindroom.chat/streaming/#live-updates) about ten times a second as ephemeral events.
The message itself only gets edited every five seconds and once at the end.
Element and other apps see those edits and end up with the same final message.

This is the same reply in MindRoom Chat and in Element.

{{< video autoplay="true" loop="true" controls="yes" src="chat-and-element.mp4" >}}

{{< tooltip text="Helper agents that an agent starts to handle part of a job." >}}Sub-agents{{< /tooltip >}} and [long commands](https://docs.mindroom.chat/tools/execution-and-coding/#shell) can [run in the background](https://docs.mindroom.chat/tools/agent-orchestration/#background-jobs).
MindRoom Chat lists them in a drop-open bar just above the message box, where I can stop them.
When I open a sub-agent there, its text and tool calls stream in live the same way.

## Apps and approvals in the chat

An agent can send a [small web app](https://docs.mindroom.chat/canvases/) right into the conversation.
It might be a chart, a form, or a picker, and it runs in a {{< tooltip text="A sealed-off box in the app. The page can't reach your files, your account, or other websites." >}}sandbox{{< /tooltip >}}.
When I submit it, I see exactly what will be sent first.
Other apps show a short note that asks you to open it in MindRoom Chat.

Here I ask for a picker and choose the colors of the living room lights.

{{< video autoplay="true" loop="true" controls="yes" src="light-picker.mp4" >}}

Before a sensitive tool runs, the agent posts an [approval card](https://docs.mindroom.chat/tool-approval/).
In MindRoom Chat, it's a proper card where I approve or deny.
In other Matrix apps, it's a plain message that I approve with ✅ or deny by replying.

Here the command that publishes a blog post waits until I approve it.

{{< video autoplay="true" loop="true" controls="yes" src="approval-card.mp4" >}}

## What lives in Matrix

I want the whole conversation to live in Matrix.
I also want MindRoom Chat to show the important things with nothing but the homeserver.
So [schedules](https://docs.mindroom.chat/scheduling/) go into room state, and so do [thread tags](https://docs.mindroom.chat/tools/matrix-and-attachments/#thread_tags) like resolved.
{{< tooltip text="Each thread an agent answers gets a short AI-written title, so it's easier to find the ones you care about. Threads can have tags too." >}}Thread titles{{< /tooltip >}} are ordinary messages in the thread.
Because schedules live in the room, they survive restarts, and MindRoom only acts on ones it wrote.

In this one the power goes out overnight, and the agent still wakes me at 4.

{{< video autoplay="true" loop="true" controls="yes" src="power-cut.mp4" >}}

If my MindRoom install gets deleted, the conversation is still on the homeserver, and my own devices can still read it.
It isn't a full backup.
Memory, files, and encryption keys live with MindRoom.

Tool output is where I draw the line.
I burn through billions of {{< tooltip text="The pieces of text a model reads and writes, each about three quarters of a word." >}}tokens{{< /tooltip >}} a day, and on a busy day my agents' tool calls add up to more than a gigabyte.[^usage]
I don't want all of that on the homeserver.
So Matrix gets a [preview of up to 2,000 characters](https://docs.mindroom.chat/configuration/agents/#defaults) per result, and MindRoom keeps the longer version.
Very large outputs go to temporary files that get cleaned up later.

## Other chat apps come for free

Popular personal agents like [OpenClaw](https://openclaw.ai/) and [Hermes Agent](https://hermes-agent.nousresearch.com/) support many chat apps.
They need their own integration for each one.
MindRoom only has to speak Matrix.
{{< tooltip text="Programs that connect a homeserver to another chat network and pass messages both ways." >}}Matrix bridges{{< /tooltip >}} already connect WhatsApp, [Telegram](https://docs.mindroom.chat/deployment/bridges/telegram/), Signal, Slack, Discord, SMS, and even iMessage if you have a Mac.
They're a [well-used ecosystem](https://matrix.org/ecosystem/bridges/) that I don't have to maintain.
So my agents can join chats on those apps too.
I get to build one app with nice custom features, and bridges cover the rest.
[Adding a bridge](https://docs.mindroom.chat/deployment/bridges/) usually means running your own homeserver.
The bridge also sees those messages in plain text, so run one you trust.

Here I ask an agent for an invitation from a group in Telegram.

{{< video autoplay="true" loop="true" controls="yes" src="telegram.mp4" >}}

## Fighting the protocol

Sometimes Matrix fights back.
An event can be [at most 64 KiB](https://spec.matrix.org/latest/client-server-api/#size-limits), and AI answers don't always fit.
An edit carries the text twice, so a streamed reply gets less than half of that.
When a reply gets too big, MindRoom [attaches the full content as a file](https://docs.mindroom.chat/streaming/#large-messages) and posts a preview.
MindRoom Chat shows the whole thing inline, so it reads like any other message.

This fight is well worth it.
I get federation, bridges, and several well-supported [servers](https://matrix.org/ecosystem/servers/) and [apps](https://matrix.org/ecosystem/clients/).
What matters most for trust is the layer I didn't have to invent, because I inherit its security and years of protocol design for free.
I write a lot of code with AI, but in an [encrypted room](https://docs.mindroom.chat/matrix/#end-to-end-encryption), my prompts and the agent's answers travel within a well-audited and well-respected security boundary.[^audit]
I'd rather bend Matrix a bit than build all of that myself.

[^usage]: I measured my own use from December 13 to 26, 2026. I averaged 5.8 billion tokens a day, with a peak of 14.8 billion. About 94% of them were cached input, so the models were mostly rereading what they had already seen. The saved tool calls averaged 0.6 GB a day, with a peak of 1.7 GB.
[^audit]: For example, the [2022 public audit of vodozemac](https://matrix.org/blog/2022/05/16/independent-public-audit-of-vodozemac-a-native-rust-reference-implementation-of-matrix-end-to-end-encryption/), the Rust encryption library MindRoom uses.

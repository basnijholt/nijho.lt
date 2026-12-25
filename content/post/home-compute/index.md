---
title: "I have 10 computers at home and I'm still short on compute"
subtitle: "What it takes to let one AI agent use a house full of computers"
summary: "Running AI agents is cheap, but running the code they write isn't. Here's how I turned closed MacBooks into servers, and how an agent finds a computer with room and sends its work there."
date: 2026-12-25
draft: false
featured: false
image:
  caption: "Four of my five MacBooks in my office."
  preview_only: true
authors:
  - admin
tags:
  - ai
  - agents
  - agentic-coding
  - git
  - homelab
  - kubernetes
  - macos
  - mindroom
  - nixos
categories:
  - Software Development
  - Homelab
  - level:intermediate
---

{{% tldr %}}
I have ten computers running at home all the time, and eight of them are available for my AI agents.
Running the agents themselves is cheap, since they're mostly streaming HTTP requests, while running all the tests and builds they trigger quickly saturates one machine.
So instead of spreading agents across machines, I give them access to other computers across the house.
A closed MacBook doesn't want to be a server, so my Nix config keeps it awake and can lock it when someone opens the lid.
A private network connects the machines, and a Git repository at `~/repos` gives them the same project layout.
Before an agent starts something heavy, it checks which computer has room and tests its exact commit there.
When it needs a screen, MindRoom Desktop lets one agent use several computers from the same conversation.
When home hardware is full, jobs can spill over to temporary machines in the cloud.
{{% /tldr %}}

At some point my office started to feel extremely hot, so I grabbed a thermometer.

It was 32 °C.

These are four of the five MacBooks in my office.

{{< figure src="featured.jpg" alt="Four closed MacBooks standing upright next to each other in a rack on a white cabinet, with cables running behind them." caption="The fifth one is connected to my monitor." >}}

All five are continuously running and hot to the touch.
Still, most of the heat probably comes from [my AI computer]({{< ref "/post/self-hosting-ai-is-not-cheaper" >}}), which is in the same room.
I also use a {{< tooltip text="A separate Linux system that shares the hardware of the computer it runs on. It gets its own share of the CPU and memory." >}}container{{< /tooltip >}} on [my NAS]({{< ref "/post/truenas-to-nixos" >}}), the computer that stores my files.
In total I have ten computers running at home all the time, and eight of them are available for my AI agents.

Even when the language models run in the cloud, I still have to build and test the code they write somewhere.

You might think a single computer can only run so many agents at once.
Running an agent isn't actually heavy.
One machine can handle hundreds, or maybe even thousands, of them at the same time because they're mostly {{< tooltip text="The language model runs on someone else's servers. The agent sends it a question and then mostly waits while the answer comes in, piece by piece." >}}streaming HTTP requests{{< /tooltip >}}.
The main problem is that those agents are trying to execute code.
So I don't need to run the agents on different machines.
I just need to give the agents access to different machines.
They log in over {{< tooltip text="Secure Shell. It lets a person or a program log in to another computer over the network and run commands there." >}}SSH{{< /tooltip >}} to run commands, and they use MindRoom Desktop when they need a screen.

```mermaid
flowchart LR
    A["One agent"] -->|SSH| B["MacBooks"]
    A -->|SSH| C["Container on my NAS"]
    A -->|SSH| D["Machines in the cloud"]
    A -->|MindRoom Desktop| E["Apps and browsers"]
```

{{< toc >}}

## Why I need this much compute

Last month I wrote about [how I work on up to forty things at once]({{< ref "/post/orchestrating-orchestrators" >}}) with AI coding agents.
All those agents write tests, and all those tests have to run somewhere.

Take [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom)), the AI chat app I build.
On October 8 its Python backend had {{< tooltip text="29,938 passed and 13 skipped on Python 3.13 on October 8, 2026." >}}about 30,000 test cases{{< /tooltip >}}.
On December 19 it had {{< tooltip text="82,293 passed, 42 skipped and one expected failure across six Python 3.13 jobs." >}}82,336{{< /tooltip >}}.[^cases]

{{< plot name="backendCases" caption="Test cases reported by five full runs of the MindRoom Python backend tests on the main branch." >}}

I could clean up or delete a lot of those tests.
I keep them because they lock down how the software is supposed to behave.
You can write all the specs you want and still never implement exactly what's in them.
Three refactors later, whether I do the refactoring or an AI does, the code has drifted from the spec.
So the real spec is the code, and the tests are what enforce it.

All those tests hit {{< tooltip text="Continuous integration. GitHub runs these checks automatically on pull requests and pushes." >}}CI{{< /tooltip >}} first, where jobs sometimes waited [over an hour](https://github.com/mindroom-ai/mindroom/actions/runs/46540273414) just to start.
Now {{< tooltip text="A proposed change to a repository on GitHub. It gets reviewed and tested, and merging it puts the change into the main code." >}}pull requests{{< /tooltip >}} only run [the affected tests](https://github.com/mindroom-ai/mindroom/pull/4968), on [cheap spare machines](https://github.com/mindroom-ai/mindroom/pull/5013) that I rent from {{< tooltip text="Amazon's cloud. It rents out capacity that nobody is using for much less, but it can take a machine back at any moment." >}}AWS{{< /tooltip >}}.

That cleared the queue on GitHub, and it still left a big local compute problem.
With fifteen to forty coding sessions running at once, each agent works autonomously for hours.
They run builds, unit tests, {{< tooltip text="Programs that check the code without running it. A typecheck finds values that are used in the wrong way, and a linter finds likely mistakes and messy code." >}}typechecks, linters{{< /tooltip >}} and browser checks in loops while iterating on code and opening pull requests on their own.
The machine running MindRoom handles the agents themselves easily, while all those test runs quickly max it out.

## Pulling old laptops out of the closet

So I started pulling my wife's old MacBooks and my own old MacBook out of the closet.
Every time I add another machine, I still want more CPU cores and more RAM.

{{< figure src="more.gif" alt="Adam Driver as Kylo Ren shouting MORE! MORE!" width="498" >}}

I even installed [NixOS]({{< ref "/post/nix-and-ai" >}}) on an old Intel MacBook Air.
It might be a little bit of an addiction.
I just want to put {{< tooltip text="Nix installs software and sets up computers from text files. NixOS is a complete Linux system built that way, so a few files describe the whole machine." >}}Nix{{< /tooltip >}} on everything.

## A MacBook doesn't want to be a server

The other four MacBooks run macOS, and macOS really wants them to be laptops.

Close the lid and a MacBook goes to sleep, even when its settings say it never should.
If it does stay awake, no screen is lit, and a screenshot that an agent takes over SSH comes out black.
A laptop that's always plugged in can sit at 100% charge all day.
And when macOS installs an update, it restarts and stays unreachable until I log in again.

All of that is handled in [nix-darwin](https://github.com/nix-darwin/nix-darwin), which configures macOS the way NixOS configures Linux.
This is a trimmed version of [the file](https://github.com/basnijholt/dotfiles/blob/main/configs/nix-darwin/always-on.nix) for MacBooks that stay closed:

```nix
# Never sleep, and keep the display awake too
power.sleep.computer = "never";
power.sleep.display = "never";

# Without this, closing the lid still puts it to sleep
system.activationScripts.postActivation.text = ''
  pmset -a disablesleep 1
'';

# Don't keep the battery at 100%
local.chargeLimit = 80;

# I install macOS updates by hand
system.defaults.SoftwareUpdate.AutomaticallyInstallMacOSUpdates = false;
```

The charge limit took more work, because macOS only offers it in System Settings and has no command for it.
[My version](https://github.com/basnijholt/dotfiles/blob/main/configs/nix-darwin/charge-limit.nix) calls the same private code that System Settings uses, and skips Macs that don't support it.

{{< tooltip text="Tests that open the app in a real browser and click through it like a person would." >}}Browser tests{{< /tooltip >}} on macOS have another quirk: they need an unlocked desktop and an awake display.
Look back at the photo and you'll notice all four MacBooks have their lids closed.
On some of them I add a {{< tooltip text="A screen that only exists in software." >}}virtual display{{< /tooltip >}} so browser jobs can run anyway.

That leaves an unlocked MacBook that never sleeps, and anyone who opens the lid would be looking at my desktop.
So the ones I leave unlocked run a [tamper lock](https://github.com/basnijholt/dotfiles/blob/main/configs/nix-darwin/tamper-lock.py), a Python script that checks the hardware every second.
When someone opens the lid, unplugs the charger or connects a screen, keyboard or mouse, it locks the Mac.

## Giving every machine the same setup

The four Macs, my AI computer and the container on my NAS are all on my own private network.
It runs on [Tailscale](https://tailscale.com/), which lets computers reach each other from anywhere over encrypted connections.
Normally a server at the company behind Tailscale keeps track of which computers belong to your network.
I run an open-source version of that server on my NAS instead, called [Headscale](https://headscale.net/).
I explained how that works in [my homelab post]({{< ref "/post/homelab-explained" >}}).
What matters here is that each computer has one name that works from anywhere.
An agent types `ssh macbook-a` whether that MacBook is at home or I took it with me.

Their settings come from my public [dotfiles](https://github.com/basnijholt/dotfiles), a Git repository with the configuration of all my machines.
Say I want my agents to have `rg`, a fast tool for searching through code.
I add a single line, `ripgrep`, to [`packages.nix`](https://github.com/basnijholt/dotfiles/blob/main/configs/nixos/common/packages.nix) and push that commit.
A few minutes later `rg` is installed on my NixOS machines.
That's done by [Comin](https://github.com/nlewo/comin), a small program that runs on each machine, watches that repository and applies new commits.
[My Macs run Comin now too](https://github.com/basnijholt/dotfiles/blob/main/configs/nix-darwin/comin.nix), so they pick up new commits the same way.
Comin only applies commits {{< tooltip text="A digital signature that only my private key can make. Each machine checks it before it applies a commit." >}}signed with my key{{< /tooltip >}}, so nothing happens when an agent pushes one without it.

The tools for a test come from the project itself.
[MindRoom Chat](https://github.com/mindroom-ai/mindroom-chat) has a {{< tooltip text="A file in the project that lists the exact tools it needs. Nix downloads them once, without installing them for the whole computer." >}}Nix shell{{< /tooltip >}} in its repository, so every computer gets the right version of Node.js from the commit it's testing.

Nix doesn't give every machine the same project directories, though.
To get that, I made `~/repos` itself a Git repository.
It holds `repos.txt`, a plain text file with one Git URL per line, and a `sync.sh` script that clones everything in that file.
Git ignores the clones themselves, so these aren't submodules.
There are also a few helper scripts and a minimal {{< tooltip text="A file of standing instructions that an agent reads at the start of every session." >}}<code>AGENTS.md</code>{{< /tooltip >}} describing the machines on my network and my way of working so the agents understand their limits.
When I set up another computer, I just tell an agent to set up `~/repos`.

## Letting an agent pick a machine

Each agent works in its own [Git worktree]({{< ref "/post/git-worktree" >}}), a separate copy of the project's files, on the computer it runs on.
The rule in `~/repos/AGENTS.md` is to keep that computer under about 50% CPU and RAM, and to send heavy jobs somewhere else.

I don't pick which computer gets each job.
My agents run a script called `machines.sh` that asks my AI computer, the Macs and the NAS container how busy they are.
This is what one of them got back on the afternoon of December 13:[^table]

| Computer | CPU threads | Load | Free memory |
| --- | ---: | ---: | ---: |
| My AI computer | 24 | 25.66 | 5 of 62 GB |
| MacBook A | 18 | 19.04 | 61% |
| MacBook B | 12 | 34.94 | 38% |
| MacBook C | 18 | 14.42 | 48% |
| NAS container | 16 | 13.38 | 9 of 12 GB |

On paper, the first three were {{< tooltip text="Load is roughly the number of processes that are running or waiting for their turn. A load above the number of CPU threads usually means the machine is full." >}}full{{< /tooltip >}}, and that agent went with the container on my NAS.

Load is a bad way to judge a Mac, though.
A Mac can have a higher load than it has cores while more than half of its CPU is idle.
So now the script takes two one-second samples of each Mac's CPU.
Agents only start a job there if at least a quarter was idle in both.
A MacBook on battery gets no work at all, and agents check that again right before each job because I might have just unplugged it.

Two agents can still read the same table at the same moment and pick the same machine.
That's why the script that runs my chat app's tests only allows one job per 5 GB of RAM.
The rest wait or go somewhere else.

To test a change on another computer, the agent pushes its branch and sends over the exact full {{< tooltip text="The full hexadecimal string that identifies one specific Git commit. Unlike a branch name, it never moves to a newer commit." >}}commit ID{{< /tooltip >}}.
The other computer fetches that commit, creates a temporary worktree, runs the test and removes the worktree on exit.

```mermaid
flowchart TD
    A["A: worktree for fix"] -->|push| R["Git remote"]
    R -->|fetch| B["B: clone of app"]
    B --> T["B: temporary worktree"]
    A -.->|commit ID| T
    T --> X["Run test and clean up"]
```

Passing a commit ID instead of a branch name means another commit pushed to the branch won't change what gets tested.
It also catches a common mistake: if an agent creates a file locally and forgets to add it to Git, that file is missing on the remote machine too.

On my fastest MacBook, all of MindRoom Chat's unit tests run in {{< tooltip text="32 seconds for about a thousand test files, measured in early November 2026. An older MacBook took 61 seconds and the container on my NAS took 108 seconds." >}}about half a minute{{< /tooltip >}} that way.

You don't need Nix, Headscale or ten computers for this part.
With two computers that can reach each other over SSH, it's one script on the second one:

```sh
#!/bin/sh
# ~/repos/test-commit.sh <project> <full commit ID>
set -eu
cd ~/repos
git -C "$1" fetch -q origin
mkdir -p worktrees
job=$(mktemp -d "$PWD/worktrees/test.XXXXXXXX")
git -C "$1" worktree add -q --detach "$job" "$2"
trap 'git -C "$1" worktree remove --force "$job"' EXIT
(cd "$job" && sh test.sh)
```

The rest is a few lines in `~/repos/AGENTS.md`:

```text
Leave ~/repos/app on main. Work in a separate worktree.
Keep the current machine under ~50% CPU and RAM.
Offload big test runs to computer-b, after confirming it's plugged in and has headroom.
Push your branch, then run this from your worktree:

ssh computer-b "sh ~/repos/test-commit.sh app $(git rev-parse HEAD)"

Report which commit you tested and whether it passed.
```

Your project needs a `test.sh` that works from a fresh checkout, including installing dependencies.
Only use this with code you trust.

## When an agent needs a screen

SSH only gets an agent a {{< tooltip text="The text prompt where you type commands. It can't show windows or buttons." >}}shell{{< /tooltip >}}.
Most of the time that's enough, because [agents are much better with text than with buttons]({{< ref "/post/nix-and-ai" >}}).
But a web page that needs my login, or a Mac app without a command line, needs a screen, a mouse and a keyboard.

For those I built [MindRoom Desktop](https://docs.mindroom.chat/tools/desktop/) into MindRoom.
I pair a computer once, and after that an agent can look at its apps, click, type and run commands there.
On a Mac most of it happens in the background, without moving my mouse or bringing a window to the front.

All of this runs over [Matrix](https://matrix.org/), the open chat protocol that MindRoom is built on.
The computer connects to the chat server like any other chat client, so it doesn't need an open port.
Every click, command and screenshot is {{< tooltip text="Only the agent and that computer can read it. The chat server in between can't." >}}end-to-end encrypted{{< /tooltip >}} between that computer and the agent.
So an agent can fully control a machine over an encrypted chat protocol, which is kind of mind-boggling to me.

It's like remote desktop use in {{< tooltip text="OpenAI's coding agent, which can also use the apps on a computer." >}}Codex{{< /tooltip >}}, but on steroids.
There, [each conversation uses one computer at a time](https://learn.chatgpt.com/docs/dots/computers-and-apps).
In MindRoom, one agent can use several computers from the same conversation, because every click says which computer it's for.

For example, from my phone I could ask an agent to test a video call in my chat app.
It could open the app in a browser on two MacBooks, log in as a different test user on each, and let one call the other.
If the call doesn't connect, it can look at both screens, fix the code on a third computer and try again.

## What still breaks

Ironically, I started this post at 32 °C, and by the time I was finishing it, my house was only 9 °C.
We had a power outage that lasted four days, so we left to find some warmth somewhere else.
The power came back while we were away.
My whole network came back too, except for these MacBooks.

What happens after a reboot is the part I can't automate.
My Macs use {{< tooltip text="The disk encryption that's built into macOS." >}}FileVault{{< /tooltip >}}, so after a restart they wait for someone to type a password.
Until then Tailscale isn't running either, so my agents can't reach them.
Since macOS 26 the disk can be unlocked over SSH from my home network.
Someone still has to log in before the rest starts, though.

Every new MacBook also needs two things that I can't put in Nix.
I have to switch on Screen Sharing in System Settings and approve the virtual display app the first time it opens.

## Spilling over to the cloud

Even with five MacBooks, my AI computer and a NixOS container on my NAS, every machine at home can still end up saturated or on battery.

First I wrote a script called `burst` for those moments.
It starts a temporary NixOS {{< tooltip text="A virtual machine, which is a computer that only exists in software. This one runs on a server in a data center." >}}VM{{< /tooltip >}} at [Hetzner](https://www.hetzner.com/cloud/), a German cloud provider, runs a command there and deletes the VM when it finishes.
That VM joins the same Tailscale network, where my machines can reach it and it can't reach them.

The final level is {{< tooltip text="An open-source system for running and scheduling containers across a cluster of machines." >}}Kubernetes{{< /tooltip >}}, which I just finished setting up and am already using.
I added scratch workers to MindRoom, which are temporary containers that run one job in the cloud ([#5245](https://github.com/mindroom-ai/mindroom/pull/5245), [#5259](https://github.com/mindroom-ai/mindroom/pull/5259), [#5276](https://github.com/mindroom-ai/mindroom/pull/5276)).
An agent calls `run_worker_command` and picks how much CPU and memory the container gets and which software it starts with.
Only the input files the job needs are copied over, and the outputs are copied back.
The agent itself stays at home, and the container never sees the rest of my files or my credentials.

Between eight home computers for my agents, temporary VMs and Kubernetes scratch workers in the cloud, I finally have somewhere to send the overflow.
Next time I find an old laptop in the closet, I'll probably still put Nix on it and tell an agent to set up `~/repos`.
At least until the office hits 32 °C again.

[^cases]: I summed passed, skipped and expected failures across the Python 3.13 jobs in five successful runs on `main`: [Oct 8](https://github.com/mindroom-ai/mindroom/actions/runs/37859870701), [Nov 20](https://github.com/mindroom-ai/mindroom/actions/runs/44839728856), [Nov 30](https://github.com/mindroom-ai/mindroom/actions/runs/46531682835), [Dec 9](https://github.com/mindroom-ai/mindroom/actions/runs/48433143621) and [Dec 19](https://github.com/mindroom-ai/mindroom/actions/runs/50538413679), 2026. Different inputs to a parametrized test count separately. I didn't add the separate Python 3.14 job.

[^table]: The output of `machines.sh` at 15:53 PST on December 13, 2026, with the one-minute load averages. I changed the names. All three MacBooks were plugged in, and my two MacBook Airs aren't in it.

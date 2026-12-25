---
title: "I have 10 computers at home and I'm still short on compute"
subtitle: "What it takes to let one AI agent use a house full of computers"
summary: "Running AI agents is cheap, but running the code they write isn't. Here's how I turned closed MacBooks into servers, and how an agent finds a computer with room and sends its work there."
date: 2026-12-19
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
My own Headscale server puts the machines on one network, and a Git repository at `~/repos` gives them the same project layout.
Before an agent starts something heavy, it checks which computer has room and sends it a commit ID over SSH.
When it needs a screen, MindRoom Desktop lets one agent use several computers from the same conversation.
When home hardware is full, jobs can spill over to Hetzner VMs or Kubernetes scratch workers.
{{% /tldr %}}

At some point my office started to feel extremely hot, so I grabbed a thermometer.

It was 32 °C.

These are four of the five MacBooks in my office.

{{< figure src="featured.jpg" alt="Four closed MacBooks standing upright next to each other in a rack on a white cabinet, with cables running behind them." caption="The fifth one is connected to my monitor." >}}

All five are continuously running and hot to the touch.
I also use [my AI computer]({{< ref "/post/self-hosting-ai-is-not-cheaper" >}}) and a NixOS container on [my NAS]({{< ref "/post/truenas-to-nixos" >}}).
In total I have ten computers running at home all the time, and eight of them are available for my AI agents.

Even when the language models run in the cloud, I still have to build and test the code they write somewhere.

You might think a single computer can only run so many agents at once.
Running an agent isn't actually heavy.
One machine can handle hundreds, or maybe even thousands, of them at the same time because they're mostly streaming HTTP requests.
The main problem is that those agents are trying to execute code.
So I don't need to run the agents on different machines.
I just need to give the agents access to different machines.

```mermaid
flowchart LR
    A["One agent"] -->|SSH| B["MacBooks"]
    A -->|SSH| C["Container on my NAS"]
    A -->|SSH| D["VMs in the cloud"]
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
Now pull requests only run [the affected tests](https://github.com/mindroom-ai/mindroom/pull/4968), on [cheap spare machines](https://github.com/mindroom-ai/mindroom/pull/5013) that I rent from AWS.

That cleared the queue on GitHub, and it still left a big local compute problem.
With fifteen to forty coding sessions running at once, each agent works autonomously for hours.
They run builds, unit tests, typechecks, linters and browser checks in loops while iterating on code and opening pull requests on their own.
The machine running MindRoom handles the agents themselves easily, while all those test runs quickly max it out.

## Pulling old laptops out of the closet

So I started pulling my wife's old MacBooks and my own old MacBook out of the closet.
Every time I add another machine, I still want more CPU cores and more RAM.

{{< figure src="more.gif" alt="Adam Driver as Kylo Ren shouting MORE! MORE!" width="498" >}}

I even installed [NixOS]({{< ref "/post/nix-and-ai" >}}) on an old Intel MacBook Air.
It might be a little bit of an addiction.
I just want to put Nix on everything.

## A MacBook doesn't want to be a server

The other four MacBooks run macOS, and macOS really wants them to be laptops.

Close the lid and a MacBook goes to sleep, even when its settings say it never should.
If it does stay awake, no screen is lit, and a screenshot that an agent takes over {{< tooltip text="SSH lets a user or agent log in to another computer and run commands there." >}}SSH{{< /tooltip >}} comes out black.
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

Browser tests on macOS have another quirk: they need an unlocked desktop and an awake display.
Look back at the photo and you'll notice all four MacBooks have their lids closed.
On some of them I add a {{< tooltip text="A screen that only exists in software." >}}virtual display{{< /tooltip >}} so browser jobs can run anyway.

That leaves an unlocked MacBook that never sleeps, and anyone who opens the lid would be looking at my desktop.
So the ones I leave unlocked run a [tamper lock](https://github.com/basnijholt/dotfiles/blob/main/configs/nix-darwin/tamper-lock.py), a Python script that checks the hardware every second.
When someone opens the lid, unplugs the charger or connects a screen, keyboard or mouse, it locks the Mac.

Then there's the disk.
By default macOS treats `Room.tsx` and `room.tsx` as the same file.
My chat app had three pairs of files that only differed like that, which broke its build on a Mac.
On the Macs, those jobs now run from a case-sensitive disk image.

## Giving every machine the same setup

The four Macs, my AI computer and the container on my NAS are all on my own [Tailscale](https://tailscale.com/) network, with a [Headscale](https://headscale.net/) server on the NAS.
I explained how that works in [my homelab post]({{< ref "/post/homelab-explained" >}}).
What matters here is that each computer has one name that works from anywhere.
An agent types `ssh macbook-a` whether that MacBook is at home or I took it with me.

Their settings come from my public [dotfiles](https://github.com/basnijholt/dotfiles).
If I want my agents to have `rg` on my Linux machines, I add a single line, `ripgrep`, to [`packages.nix`](https://github.com/basnijholt/dotfiles/blob/main/configs/nixos/common/packages.nix).
I push that commit, [Comin](https://github.com/nlewo/comin) picks it up, and a few minutes later `rg` is installed on every NixOS machine I have.
Comin only applies commits signed with my key, so nothing happens when an agent pushes one without it.

The tools for a test come from the project itself.
[MindRoom Chat](https://github.com/mindroom-ai/mindroom-chat) has a Nix shell in its repository, so every computer gets the right version of Node from the commit it's testing.

Nix doesn't give every machine the same project directories, though.
To get that, I made `~/repos` itself a Git repository.
It holds a list of repositories, a `sync.sh` script and a few helper scripts.
It also has a minimal `AGENTS.md` describing the machines on my network and my way of working so the agents understand their limits.
When I set up another computer, I just tell an agent to set up `~/repos`.

## Letting an agent pick a machine

Each agent works in its own [Git worktree]({{< ref "/post/git-worktree" >}}) on the computer it runs on.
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

SSH only gets an agent a shell.
Most of the time that's enough, because [agents are much better with text than with buttons]({{< ref "/post/nix-and-ai" >}}).
But a web page that needs my login, or a Mac app without a command line, needs a screen, a mouse and a keyboard.

For those I built [MindRoom Desktop](https://docs.mindroom.chat/tools/desktop/) into MindRoom.
I pair a computer once, and after that an agent can look at its apps, click, type and run commands there.
The computer doesn't open a port for any of this.
It connects out to the chat server, and everything it exchanges with the agent is end-to-end encrypted.
On a Mac most of it happens in the background, without moving my mouse or bringing a window to the front.

It's like remote desktop use in Codex, but on steroids.
There, [each thread uses one computer at a time](https://learn.chatgpt.com/docs/dots/computers-and-apps).
In MindRoom, one agent can use several computers from the same conversation, because every click says which computer it's for.
While I was working on this post, the agent helping me opened the preview on two computers.
One was my MacBook, through MindRoom Desktop, and the other was the Linux machine it runs on.
It checked that both showed the same charts.

Only someone at the computer itself can give an agent that kind of access, and a chat message can't.
The AI model does get to see the screenshots, so pair a computer with that in mind.

## What still breaks

The part I can't automate is what happens after a reboot.
My Macs use {{< tooltip text="The disk encryption that's built into macOS." >}}FileVault{{< /tooltip >}}, so after a restart they wait for someone to type a password.
Until then Tailscale isn't running either, and my agents have one computer less.
Since macOS 26 the disk can be unlocked over SSH from my home network.
Someone still has to log in before the rest starts, though.

Every new MacBook also needs two things that I can't put in Nix.
I have to switch on Screen Sharing in System Settings and approve the virtual display app the first time it opens.

## Spilling over to the cloud

Even with five MacBooks, my AI computer and a NixOS container on my NAS, every machine at home can still end up saturated or on battery.

First I wrote a script called `burst` for those moments.
It boots an ephemeral NixOS VM on [Hetzner Cloud](https://www.hetzner.com/cloud/) from a snapshot, runs a command and deletes the VM when it finishes.
That VM joins the same Tailscale network, where my machines can reach it and it can't reach them.

The final level is {{< tooltip text="An open-source system for running and scheduling containers across a cluster of machines." >}}Kubernetes{{< /tooltip >}}, which I just finished setting up and am already using.
I added off-cluster Kubernetes scratch workers to MindRoom ([#5245](https://github.com/mindroom-ai/mindroom/pull/5245), [#5259](https://github.com/mindroom-ai/mindroom/pull/5259), [#5276](https://github.com/mindroom-ai/mindroom/pull/5276)).
When my agents need isolated cloud compute, they call `run_worker_command` to start a pod with a chosen compute profile and pinned software environment.
It stages only the specific input files the job needs and copies the outputs back.
The agent itself stays local, my workspace isn't mounted remotely and my local credentials never touch the worker.

Between eight home computers for my agents, ephemeral Hetzner VMs and Kubernetes scratch workers in the cloud, I finally have somewhere to send the overflow.
Next time I find an old laptop in the closet, I'll probably still put Nix on it and tell an agent to set up `~/repos`.
At least until the office hits 32 °C again.

[^cases]: I summed passed, skipped and expected failures across the Python 3.13 jobs in five successful runs on `main`: [Oct 8](https://github.com/mindroom-ai/mindroom/actions/runs/37859870701), [Nov 20](https://github.com/mindroom-ai/mindroom/actions/runs/44839728856), [Nov 30](https://github.com/mindroom-ai/mindroom/actions/runs/46531682835), [Dec 9](https://github.com/mindroom-ai/mindroom/actions/runs/48433143621) and [Dec 19](https://github.com/mindroom-ai/mindroom/actions/runs/50538413679), 2026. Different inputs to a parametrized test count separately. I didn't add the separate Python 3.14 job.

[^table]: The output of `machines.sh` at 15:53 PST on December 13, 2026, with the one-minute load averages. I changed the names. All three MacBooks were plugged in, and my two MacBook Airs aren't in it.

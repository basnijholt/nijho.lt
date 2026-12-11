---
title: "Nix + AI: A heavenly match 😇"
subtitle: "Why NixOS lets me sleep at night while AI agents run my machines"
summary: "What Nix and NixOS are, why declarative systems matter once AI agents run commands on your machines, and how agents took away the learning curve that kept me away from Nix for years. My dotfiles now define 17 NixOS hosts, and I've barely written a line of that config myself."
date: 2026-12-09
draft: false
featured: false
image:
  caption: "Nix + AI: the same nginx setup as imperative commands on a normal distro and as a two-line diff on NixOS"
  focal_point: ""
  preview_only: true
authors:
  - admin
tags:
  - nixos
  - nix
  - agentic-coding
  - homelab
categories:
  - Homelab
  - level:beginner
---

{{% callout note %}}
**TL;DR:** On a normal Linux system, an AI agent that runs a hundred commands leaves behind a machine nobody can reproduce.
On NixOS, the whole system is a text file in Git, so everything an agent does is a diff I can review, commit, or revert.
Nix used to be too hard for me to write.
Now agents write it, and my dotfiles define 17 NixOS hosts with barely a line written by me.
And because every update can be undone, I install all of them, which makes it the safest system I've ever had.
{{% /callout %}}

{{< toc >}}

I love reproducibility.
I'm a scientist at heart, and [every paper I published](https://scholar.google.com/citations?user=nIO4EK4AAAAJ) comes with the code to reproduce it.
Most of my blog posts do too.

Part of it is that I hate doing things more than once.
I'm the guy from [that xkcd](https://xkcd.com/1205/) who spends an hour automating a 15-minute task, even when I think I'll only ever do it once.
That's kind of pointless, I know, but it makes me understand things better.
And luckily, I often end up doing something adjacent later, and the code saves me then.
I've also spent a lot of time on reproducible code environments, and I even built [UniDep]({{< ref "/post/advent-of-open-source/13-unidep" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/basnijholt/unidep)) for that.
Nix is reproducibility for a whole computer, so once I discovered it, I fell in love.
At least with the idea, because the language took me a lot longer.

Last week I noticed some latency when I was on a voice call with my AI agent in [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom)).
Part of that latency is on the model provider's side, and I can't do anything about it.
But part of it was mine.
Every call went through my [Matrix](https://matrix.org/) server in Germany, and I live near Seattle.

So I asked my agent to add a second {{< tooltip text="A LiveKit SFU, a selective forwarding unit. It relays the audio of a call between the participants without mixing or re-encoding it." >}}media server{{< /tooltip >}} close to me, plus a router that sends each call to the nearest one.
It suggested [Hetzner](https://www.hetzner.com/), which I already use, but Hetzner had gotten a lot more expensive since RAM prices went through the roof.
I went with [Vultr](https://www.vultr.com/) instead, which has VMs for $5 a month.
I just pasted the API key into a {{< tooltip text="A masked field in MindRoom that stores the key in Agent Keys. MindRoom adds the key to the agent's outgoing API requests, so the agent can use it but never sees it." >}}secrets prompt{{< /tooltip >}}, and about fifteen minutes later it told me everything was done.

I didn't even need to log in, but out of curiosity, I SSHed into it.
I should have expected it, and I've had this exact experience before, but it still blew my mind.
It was just my machine.
Same [dotfiles](https://github.com/basnijholt/dotfiles), same tools, same shell prompt, same everything as on every other machine I have.
The [entry for the new host](https://github.com/basnijholt/dotfiles/pull/241) in my flake is seven lines.[^diff]

I've written about NixOS a lot this year.
I moved my [homelab from Proxmox]({{< ref "/post/proxmox-to-nixos" >}}), my [NAS from TrueNAS]({{< ref "/post/truenas-to-nixos" >}}), and my [last btrfs machine to ZFS]({{< ref "/post/btrfs-to-zfs" >}}).
I explained [the whole homelab]({{< ref "/post/homelab-explained" >}}), and I gave my AI server a [gaming mode]({{< ref "/post/gaming-on-nixos" >}}) that turns it into a gaming PC for a game night and back into an AI server when I quit.
Almost all of those posts are also about AI agents.
I actually started writing this post in {{< tooltip text="I actually found the transcription where I started it, and I say the words in this introduction nearly verbatim, which is kind of funny a year later." >}}October 2025{{< /tooltip >}}, but because I kept writing other things related to Nix, I never got to finishing it.
After talking with some folks, it sounded like a post focused on Nix itself would be interesting.
This one is about Nix itself and how it fits with AI agents.
It's for people who have heard of Nix but don't really understand it or have never used it.

## What Nix is

"Nix" is confusingly the name of three related things.

1. **A package manager.** It runs on Linux and macOS, next to whatever you already use.
2. **A language.** It's a small {{< tooltip text="Everything is an expression that evaluates to a value, nothing is mutated in place, and a whole system config is one big computed value." >}}functional language{{< /tooltip >}} that describes how to build packages and configure systems.
3. **[NixOS](https://nixos.org/).** It's a Linux distribution where the entire operating system is built by that package manager from a config written in that language.

The package manager builds every package from a recipe and puts the result in `/nix/store` under a path that contains a {{< tooltip text="The source code, the build script, the compiler, and every dependency, all the way down." >}}hash of all its inputs{{< /tooltip >}}, like `/nix/store/<hash>-python3-3.13.1`.
Change a version, a build flag, or a dependency, and you get a different hash and a different path.
So two versions of the same library can live side by side without ever overwriting each other.
And "it works on my machine" actually means it works on yours too, because your machine builds exactly the same thing.

{{< plot name="nixStore" caption="Pick a different Python version or turn on optimizations, and a new path shows up next to the old one. The hashes are made up for illustration." >}}

The packages come from [nixpkgs](https://github.com/NixOS/nixpkgs), one huge Git repository with the recipes and NixOS modules.
According to [Repology](https://repology.org/repositories/statistics/newest), nixpkgs unstable has about 121,000 projects, more than any other repository, and about 73,000 of them are at their newest version, also more than any other.[^repology]
When I need some obscure tool, it's almost always already there.

{{< plot name="repoSizes" caption="Projects per package repository, from [Repology](https://repology.org/repositories/statistics/total) on 2026-12-09, with the dark part at its newest version. One rolling or latest release per repository. The AUR is user-submitted and unofficial. Hover for exact numbers." >}}

You don't even have to install a package to use it.
`nix shell nixpkgs#ffmpeg` drops you into a shell where `ffmpeg` exists.
Close that shell, and your system is exactly as it was before.

## Imperative versus declarative

On most systems, you set up a machine *imperatively*.
You run commands, one after another, and each one changes the state of the machine.

```bash
sudo apt install nginx
sudo ufw allow 80
sudo systemctl enable --now nginx
```

After a year of this, the machine is the sum of every command anyone ever ran on it, and nobody knows exactly what that sum is.
You can't diff or review it, and rebuilding it on a new machine takes archaeology.

On NixOS, you set up a machine *declaratively*.
You describe the end state in a config file, and NixOS figures out how to get there.

```nix
services.nginx.enable = true;
networking.firewall.allowedTCPPorts = [ 80 ];
```

Then `nixos-rebuild switch` builds the whole system from that config and switches to it.
Packages, services, users, the firewall, and almost everything in `/etc` come from the config.
Remove those two lines and rebuild, and nginx is gone, including its open port.

Each rebuild creates a new {{< tooltip text="A numbered snapshot of the whole system. Every rebuild adds one, and old ones stay until I garbage-collect them." >}}*generation*{{< /tooltip >}}, and the old ones stay around.
If a change breaks something, I pick the previous generation and I'm back on the exact system I had before.
This even works if a rebuild leaves the machine unusable, which almost never happens.
Say I build a config that blocks USB, and my keyboard stops working.
I just reboot, and the boot menu lists my previous generations, so I pick one from before the change.

{{< plot name="generations" caption="Click Rebuild to add a generation and Roll back to boot the previous one. Rolling back doesn't delete anything, and every generation stays until I garbage-collect it." >}}

With [flakes](https://wiki.nixos.org/wiki/Flakes), a {{< tooltip text="flake.lock records the exact Git revision and content hash of every input, such as nixpkgs." >}}lock file{{< /tooltip >}} pins the exact version of nixpkgs, so the same config gives the same system today, next year, or on a brand new $5 VM in Seattle.

## When AI agents run commands

I run my agents in {{< tooltip text="The agent runs every command without asking me for approval first." >}}YOLO mode{{< /tooltip >}}, all day, on my own machines.
On an imperative system, that's scary.
An agent can run a hundred commands to fix a problem, succeed, and leave behind a system that nobody can reproduce, not even the agent.
Maybe it edited a file in `/etc`, installed two packages it ended up not needing, and changed a setting it forgot to mention.
That's why I didn't dare touch my old TrueNAS box with an agent at all.

On NixOS, the diff is the state.

- **I can review it.** An agent's change to my infrastructure is a Git diff, just like a change to code.
- **I can undo it.** If it's wrong, I `git revert` it. If a host breaks, I roll back to the previous generation in seconds.
- **The agent can check its own work.** `nixos-rebuild build` evaluates and builds the new system without activating it, so many mistakes show up as errors before they touch the running machine.
- **It's all text.** Agents are much better with text than with buttons. An agent can't reliably click through a web UI to open a firewall port, but it can write `networking.firewall.allowedTCPPorts = [ 9000 ];` right next to the service that needs it.
- **The agent can read the source.** When it doesn't know a module option, it reads the module in [nixpkgs](https://github.com/NixOS/nixpkgs), because all of it is in one repository.
- **It can use any tool without installing it.** If an agent needs `ffmpeg`, `jq`, or some obscure converter for one command, it runs it with `nix shell`, and the system doesn't change.

This is also why the Vultr box was my machine the moment it booted.
Instead of an agent setting it up command by command, it got built from the same config as my other hosts, plus a few lines that say what's different about it.

## Nix is hard to write, and agents don't care

None of this is new.
What kept me away from Nix for years was the language.
I initially despised it.
I couldn't figure out how it worked, and most of the pain was deciphering the terribly bad error messages Nix gives.
I also already had my own way of managing my dotfiles with [Dotbot and dotbins]({{< ref "/post/dotfiles" >}}).
For a long time I only used [nix-darwin](https://github.com/nix-darwin/nix-darwin) on my Mac, to list Homebrew packages and app settings.

That learning curve is mostly gone now.
I describe what I want, and the agent writes the Nix.
I never even see those error messages anymore, because the agent reads them and fixes the config.
When I [moved my homelab to NixOS]({{< ref "/post/proxmox-to-nixos" >}}), a friend who has used NixOS for years complimented me on how nicely the config was structured.
The funny thing is that I did all of it with agentic AI over many sessions.
Since June 2025, my dotfiles have 1,018 commits that touch the NixOS config.[^commits]

Agents write the Nix I couldn't write myself, and NixOS turns whatever they do into a diff I can review or revert.

## What this looks like day to day

When I want new software, I tell my agent to add it.
When I want to update something, I tell it to update it.
And if something breaks, I tell it what I see.
On game night, two Xbox controllers wouldn't stop vibrating, so I described it into my phone, and [two minutes later]({{< ref "/post/gaming-on-nixos" >}}) it was fixed.

I do all of this with full confidence, because nothing can break in a way I can't undo.
If an update goes wrong, I go back to the previous generation and try again later.
I also don't have to remember how anything is set up, which is good, because my memory is not very good.
It's all in the config, so my agent just reads it.
That's why NixOS lets me sleep at night.

A couple of weeks ago, I bought my wife a new MacBook because the battery on her old one had become really poor.
It was the laziest setup and migration I've ever done.
I sat on the couch, booted the new Mac for the first time, and enabled Remote Login under Settings → General → Sharing.
Then I copied my public key from GitHub into `~/.ssh/authorized_keys`, and that was all I did on the Mac.

On my phone, I opened the MindRoom app and spoke a five to ten second voice message to my agent: set up the new MacBook based on her old one, using nix-darwin, and add it to my dotfiles.
It added her Mac as a new host in my flake, installed the 170 or so Homebrew packages and apps from her old Mac, joined it to my {{< tooltip text="Headscale, a self-hosted Tailscale server that connects all our devices." >}}home network{{< /tooltip >}}, and copied over her files and Messages history, checking that the message counts matched.
A couple of hours later, she opened her MacBook.
She still had to log in to iCloud, but everything else was done.

## The safest system I've ever had

I always follow the {{< tooltip text="The nixos-unstable channel only moves forward after NixOS's build servers have built the packages and passed a set of automated tests, including booting test VMs." >}}unstable channel{{< /tooltip >}} of nixpkgs, which is more stable than the name suggests.
That means I actually get new releases within days, including kernel updates.
That's a type of update I wouldn't feel comfortable "just doing" on Ubuntu or Debian.
On NixOS, if a new kernel doesn't boot, I pick the previous generation in the boot menu (that has never happened to me).

That matters more than ever, because [AI has gotten really good at finding kernel bugs]({{< ref "/post/kernels-containers-vms" >}}).
In one run, [OpenAI's pipeline](https://openai.com/index/a-thousand-fewer-paths-to-root/) produced working exploits for 948 Linux kernel bugs that let a normal user become root.
Those fixes only help if you install them, and on NixOS updating is trivial.

AI can also review the entire state of a machine by reading a couple of config files.
There's no hidden state to miss, so it's really effective at hardening a system too.
I think I've never had a safer system.

## Where it falls short

Nix doesn't stop an agent from running imperative commands.
There are far fewer of them than on a normal distro, mostly small things like turning a service off or restarting it.
But NixOS only helps if the fix ends up in the config.
An agent that edits a file under `/etc` by hand creates the same {{< tooltip text="The real state of a machine slowly diverging from what its config says." >}}drift{{< /tooltip >}} as on any other distro.

Nix also doesn't protect data.
NixOS makes the system disposable, but my files are only safe because of [ZFS snapshots and verified backups]({{< ref "/post/btrfs-to-zfs" >}}).
Those are in the config too, though: how often snapshots are taken, how long they're kept, and how they get to my NAS.
My machines take a snapshot every 10 minutes, and my NAS pulls them, so an agent can't delete those copies.
That's why I feel safe in YOLO mode: the agent can't fuck up my system, and as long as it can't touch the snapshots on my NAS, I effectively can't lose anything.

## Conclusion

Nix now runs pretty much every machine I have.
That's my desktop, my NAS, my homelab servers, a lot of VMs and containers, cloud servers at Hetzner, Google Cloud, and Vultr, a Raspberry Pi, a thin client at my brother's place in France, my MacBook, and my wife's MacBook.
Agents run commands on all of them, all day, in YOLO mode, and I still sleep at night.
I've already convinced multiple friends to jump on the Nix train.
Maybe you're next.
(Don't let me near your machine, because I'll likely install Nix on it 😂)

[^diff]: The full pull request was bigger, about 400 added lines, because it also added the call router and locked the new server down. The part that made the machine mine is the seven-line `mkHost` entry, which pulls in the same shared modules and [home-manager](https://github.com/nix-community/home-manager) config as every other host.

[^repology]: Repology, "newest" statistics, checked 2026-12-08. By percentage, smaller repositories like Homebrew are more up to date, but no repository has more packages at their newest version.

[^commits]: Counted on `basnijholt/dotfiles` main (`e89ade4`, 2026-12-08) with `git log --no-merges --oneline -- configs/nixos | wc -l`. The first commit, "add nixos config", is from 2025-06-22. The 17 hosts are the directories under `configs/nixos/hosts/`, including VMs, containers, and cloud servers.

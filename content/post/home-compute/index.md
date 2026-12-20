---
title: "I have 10 computers at home and I'm still short on compute"
subtitle: "How I use NixOS, ~/repos and every spare computer at home to keep up with AI agents"
summary: "AI coding agents write far more code and tests than I ever did, and running all of it saturates one machine fast. Here's how I put eight computers at home to work for my agents with NixOS, a ~/repos meta-repo, Git worktrees and Kubernetes scratch workers."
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
Nix gives every computer the same tools, and making `~/repos` itself a Git repository gives every computer the same project layout.
Agents work in Git worktrees and check CPU, RAM and power across the house before offloading heavy jobs.
When home hardware is full, they can also spill over to Hetzner VMs or Kubernetes scratch workers.
You can [try the `~/repos` pattern on one computer](#try-the-pattern-yourself) with just Git and a shell.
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

{{< toc >}}

## Why the tests keep growing

Last month I wrote about [how I work on up to forty things at once]({{< ref "/post/orchestrating-orchestrators" >}}) with AI coding agents.
I included a plot of how many lines of code I'd changed over the previous two years.
At the time I only had data for the first twenty days of November.
Here's the updated plot.

{{< plot name="linesPerMonth" caption="Lines added and deleted in my merged pull requests and direct commits across all my projects. The lighter bar covers December through part of the 19th." >}}

In November alone I touched {{< tooltip text="4,798,637 lines added and 1,300,860 deleted in November 2026." >}}about six million lines{{< /tooltip >}}.
I counted them with [trueloc](https://github.com/basnijholt/trueloc), a little tool I wrote that looks at every commit in a pull request.[^lines]
If an agent writes a hundred lines, deletes them and writes a hundred different ones, that's three hundred lines in the plot.

Compared to last year, it seems like I'm on some kind of exponential.
In the first eighteen days of December I merged more pull requests than in the first eighteen days of November.
I touched {{< tooltip text="1,674 vs. 1,432 merged pull requests. The line counts, including direct commits, were 2,425,442 vs. 3,845,124." >}}37% fewer lines{{< /tooltip >}}, though.

Either way, all the tests written over those months still have to run.

On October 8 I published [How to start with AI]({{< ref "/post/how-to-start-with-ai" >}}), with a section called "Tests are cheap now, so ask for them".
For a while now, I haven't dictated what kind of tests I want or even read them anymore.
The agents choose the tests and write them, and I just accept that the test suite keeps getting bigger.
What gives me confidence in them is having the agents write the tests before writing any code.
That way the tests check real behavior instead of just turning green against whatever buggy implementation the agent already wrote.

Take [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom)), the AI chat app I build.
The day I published that post, its Python backend had {{< tooltip text="29,938 passed and 13 skipped on Python 3.13 on October 8, 2026." >}}about 30,000 test cases{{< /tooltip >}}.
On December 19 it had {{< tooltip text="82,293 passed, 42 skipped and one expected failure across six Python 3.13 jobs." >}}82,336{{< /tooltip >}}.[^cases]

{{< plot name="backendCases" caption="Test cases reported by five full runs of the MindRoom Python backend tests on the main branch." >}}

I could clean up or delete a lot of those tests.
I keep them because they lock down how the software is supposed to behave.

A written spec won't do that job.
You can write all the specs you want and still never implement exactly what's in them.
Three refactors later, whether I do the refactoring or an AI does, the code has drifted from the spec.

So the real spec is the code, and the tests are what enforce it.
Together, they're the closest thing I have to a record of what I expect the code to do.
Sometimes a test checks behavior that's actually wrong.
Even then, it stops an agent from silently changing something wrong into something else that's wrong in a different way.

## Faster CI wasn't enough

All those tests hit {{< tooltip text="Continuous integration. GitHub runs these checks automatically on pull requests and pushes." >}}CI{{< /tooltip >}} first.
Working on many pull requests at once ran straight into GitHub's limit of [20 free concurrent runners](https://docs.github.com/en/actions/reference/limits).
Twenty free runners is generous, yet with enough pull requests open at the same time, jobs sometimes waited {{< tooltip text="In one late-November run, a Python test shard sat queued for 69 minutes before starting and then finished in under 14 minutes." >}}over an hour{{< /tooltip >}} just to start.

To get past that queue, I tried [AWS Spot](https://github.com/mindroom-ai/mindroom/pull/4621), which was too unreliable at first.
AWS On-Demand fixed that but got expensive, and [Blacksmith](https://github.com/mindroom-ai/mindroom/pull/4899) still felt expensive too.
Once I started [selecting only the affected tests](https://github.com/mindroom-ai/mindroom/pull/4968) on pull requests (keeping the full suite on `main`) and added reliability fixes, I went [back to AWS Spot](https://github.com/mindroom-ai/mindroom/pull/5013) at a very reasonable cost.
In the two samples I compared, the median wait for the Python tests on GitHub dropped from {{< tooltip text="16 minutes and 59 seconds in late November, compared with 4 minutes and 35 seconds in mid-December. Both include time spent waiting in the queue." >}}about 17 minutes to less than five{{< /tooltip >}}.[^times]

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

The other four MacBooks run macOS configured with [nix-darwin](https://github.com/nix-darwin/nix-darwin).
With NixOS, installing a tool across my Linux machines takes one commit.

If I want my agents to have `rg` available everywhere, I don't SSH into each machine and install it by hand.
I add a single line, `ripgrep`, to [`packages.nix`](https://github.com/basnijholt/dotfiles/blob/main/configs/nixos/common/packages.nix) in my dotfiles, which every NixOS host imports.
I run [Comin](https://github.com/nlewo/comin), which watches my Git repository and applies changes automatically.
I push that commit and a few minutes later `rg` is installed on every NixOS machine I have.
The next old laptop I add to that configuration gets the same tools for free.

## A repository of repositories

Nix gives every machine the same tools, so an agent can count on `git`, `rg` or `jq` being there.
It doesn't give every machine the same project directories.
On my Macs alone I used to have repositories split between `~/Code` and `~/Work`.

When agents offload work across eight computers, they need every project to live in the same path everywhere.
To get that consistency for files, I made `~/repos` itself a Git repository.

It holds a list of repositories, a `sync.sh` script and a few helper scripts.
It also has a minimal `AGENTS.md` describing the machines on my network and my way of working so the agents understand their limits.
When I set up another computer, I just tell an agent to set up `~/repos`.

```mermaid
flowchart TD
    R["repos.txt + sync.sh"] --> A["Computer A"]
    R --> B["Computer B"]
    A --> C["~/repos/app"]
    B --> D["~/repos/app"]
```

My `.gitignore` inside `~/repos` ignores all the repositories I clone into it, along with a `worktrees/` directory.
Only the repository list, notes and scripts are tracked by `~/repos`.
Each `~/repos/<project>` directory is an independent Git clone that stays clean on `main`.

When I start a new project on the MacBook connected to my monitor, I add one line to `repos.txt` and push.
My own `sync.sh` has an `--all` flag that pulls that list and runs `sync.sh` across the other machines in parallel.
It clones missing projects and {{< tooltip text="Moves the branch forward to the newer commit without creating a merge commit or rewriting local history." >}}fast-forwards{{< /tooltip >}} clean checkouts on `main`.
Feature branches, dirty checkouts and worktrees are left alone.

When I pull another MacBook out of the closet, telling an agent to set up `~/repos` brings the whole layout over.

## Letting agents pick a machine

Leaving `~/repos/<project>` clean on `main` only works if agents never edit code there directly.
Each session gets its own [Git worktree]({{< ref "/post/git-worktree" >}}) under `~/repos/worktrees/`.
Multiple agents can work on the same repository side by side without stepping on each other:

```text
~/repos/app                     clean checkout on main
~/repos/worktrees/fix-auth      agent 1
~/repos/worktrees/refactor-ui   agent 2
```

When an agent needs to run a big test suite, build or browser check, I don't want it bogging down the machine I'm sitting at.
The rule in `~/repos/AGENTS.md` is to keep the current host under about 50% CPU and RAM.
Heavy jobs get offloaded to another eligible machine over {{< tooltip text="SSH lets a user or agent log in to another computer and run commands there." >}}SSH{{< /tooltip >}}.

I don't pick which computer gets each job.
My agents run a script called `machines.sh` that prints a table of CPU cores, load, free memory and power state for every host.
Before starting a job on a laptop, they check that it's plugged in, since I might unplug it at any time.

Two agents can read that same table at the same moment and pick the same machine.
So it's worth rechecking load and power on the target computer right before starting a heavy job.

Browser tests on macOS have another quirk: they need an unlocked desktop and an awake display.
Look back at the photo and you'll notice all four MacBooks have their lids closed.
On some of them I add a virtual display so browser jobs can run anyway.

To test a change on another computer without touching its `main` checkout, the agent pushes its branch and passes the exact full {{< tooltip text="The full hexadecimal string that identifies one specific Git commit. Unlike a branch name, it never moves to a newer commit." >}}commit ID{{< /tooltip >}}.
The target computer fetches that commit, creates a temporary detached worktree, runs the test and removes the worktree on exit.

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

For a simplified two-machine setup, the instructions in `~/repos/AGENTS.md` only need a few lines:

```text
Leave ~/repos/app on main. Work in a separate worktree.
Keep the current machine under ~50% CPU and RAM.
Offload big test runs to computer-b, after confirming it's plugged in and has headroom.
Push your branch, then run this from your worktree:

ssh computer-b "sh ~/repos/test-commit.sh app $(git rev-parse HEAD)"

Report which commit you tested and whether it passed.
```

## Try the pattern yourself

You don't need Nix, ten computers or even a second machine to test the `~/repos` pattern.
The shell script below runs the whole Git layout locally in a temporary directory with just Git 2.28 or newer.
Two directories, `a` and `b`, stand in for two computers, and a third bare directory is the Git remote.

Expand it, copy it into `repos-demo.sh` and run `sh repos-demo.sh`.

<details>
<summary>Local demo script (repos-demo.sh)</summary>

```sh
#!/bin/sh
# Run with sh from a regular shell. Requires Git 2.28+ and mktemp.
# Two pretend machines, one local remote. All the files stay under this directory.
set -eu
root=$(mktemp -d "${TMPDIR:-/tmp}/repos-demo.XXXXXXXX")
cd "$root"
root=$(pwd -P)
printf 'Demo: %s\n' "$root"
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
export GIT_AUTHOR_NAME=Demo GIT_AUTHOR_EMAIL=demo@example.invalid
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL

git init -q -b main seed
printf '41\n' > seed/value
printf '%s\n' 'test "$(cat value)" = 42' > seed/test.sh
git -C seed add value test.sh
git -C seed commit -qm 'A tiny project with a failing test'
git clone -q --bare seed app.git

git init -q -b main template
printf 'app %s/app.git\n' "$root" > template/repos.txt
printf '/app/\n/worktrees/\n' > template/.gitignore
cat > template/sync.sh <<'SYNC'
#!/bin/sh
set -eu
cd "$(dirname "$0")"
while read -r name url; do
    case "$name" in ''|.*|*[!a-zA-Z0-9_-]*) exit 2 ;; esac
    if [ ! -e "$name" ]; then
        git clone -q -- "$url" "$name" </dev/null
        continue
    fi
    [ -d "$name/.git" ] || exit 2
    [ "$(git -C "$name" remote get-url origin)" = "$url" ] || exit 2
    [ "$(git -C "$name" branch --show-current)" = main ] || continue
    changes=$(git -C "$name" status --porcelain)
    [ -z "$changes" ] || continue
    git -C "$name" pull -q --no-rebase --ff-only origin main </dev/null
done < repos.txt
SYNC
cat > template/test-commit.sh <<'RUN'
#!/bin/sh
set -eu
cd "$(dirname "$0")"
name=$1
sha=$2
case "$name" in ''|.*|*[!a-zA-Z0-9_-]*) exit 2 ;; esac
case "$sha" in ''|*[!0-9a-f]*) exit 2 ;; esac
[ -d "$name/.git" ] || exit 2
git -C "$name" fetch -q origin
commit=$(git -C "$name" rev-parse --verify "$sha^{commit}")
[ "$sha" = "$commit" ] || exit 2
mkdir -p worktrees
job=$(mktemp -d "$PWD/worktrees/test.XXXXXXXX")
git -C "$name" worktree add -q --detach "$job" "$sha"
trap 'git -C "$name" worktree remove --force "$job"' EXIT
printf 'Testing %s\n' "$sha"
(cd "$job" && sh test.sh)
RUN
git -C template add .
git -C template commit -qm 'List of repositories and two helper scripts'
for machine in a b; do
    git clone -q template "$machine/repos"
    sh "$machine/repos/sync.sh"
done

# A edits a separate worktree and pushes the fix to the local bare repo.
mkdir -p a/repos/worktrees
git -C a/repos/app worktree add -q -b fix "$root/a/repos/worktrees/fix"
printf '42\n' > a/repos/worktrees/fix/value
git -C a/repos/worktrees/fix commit -qam 'Make the test pass'
git -C a/repos/worktrees/fix push -q origin fix
sha=$(git -C a/repos/worktrees/fix rev-parse HEAD)

# B fetches the commit by way of the pushed branch. Its main stays put.
sh b/repos/test-commit.sh app "$sha"
printf 'Test passed. Machine B still has %s on main.\n' "$(cat b/repos/app/value)"
```

</details>

The demo sets up a tiny project where a file contains `41` and `test.sh` expects `42`.
It fixes the file in a worktree on `a`, pushes the branch and runs `test-commit.sh` against that exact commit ID on `b`.
The last line it prints is:

```text
Test passed. Machine B still has 41 on main.
```

Here are the two simplified helper scripts from the demo so you can adapt them to your own `~/repos` repository.

<details>
<summary>How both computers get the same repositories (sync.sh)</summary>

In this simplified version, `repos.txt` has one project per line with a directory name followed by its Git URL or local path:

```text
app /path/to/app.git
```

It assumes the default branch is `main` and clones missing repositories.
Clean checkouts on `main` get fast-forwarded, while feature branches and uncommitted changes stay untouched.

```sh
#!/bin/sh
set -eu
cd "$(dirname "$0")"
while read -r name url; do
    case "$name" in ''|.*|*[!a-zA-Z0-9_-]*) exit 2 ;; esac
    if [ ! -e "$name" ]; then
        git clone -q -- "$url" "$name" </dev/null
        continue
    fi
    [ -d "$name/.git" ] || exit 2
    [ "$(git -C "$name" remote get-url origin)" = "$url" ] || exit 2
    [ "$(git -C "$name" branch --show-current)" = main ] || continue
    changes=$(git -C "$name" status --porcelain)
    [ -z "$changes" ] || continue
    git -C "$name" pull -q --no-rebase --ff-only origin main </dev/null
done < repos.txt
```

</details>

<details>
<summary>How computer B tests computer A's exact commit (test-commit.sh)</summary>

This script checks that it received a full commit ID, fetches from `origin` and creates a temporary detached worktree under `worktrees/`.
It runs `test.sh` there and removes the worktree even if the tests fail.

```sh
#!/bin/sh
set -eu
cd "$(dirname "$0")"
name=$1
sha=$2
case "$name" in ''|.*|*[!a-zA-Z0-9_-]*) exit 2 ;; esac
case "$sha" in ''|*[!0-9a-f]*) exit 2 ;; esac
[ -d "$name/.git" ] || exit 2
git -C "$name" fetch -q origin
commit=$(git -C "$name" rev-parse --verify "$sha^{commit}")
[ "$sha" = "$commit" ] || exit 2
mkdir -p worktrees
job=$(mktemp -d "$PWD/worktrees/test.XXXXXXXX")
git -C "$name" worktree add -q --detach "$job" "$sha"
trap 'git -C "$name" worktree remove --force "$job"' EXIT
printf 'Testing %s\n' "$sha"
(cd "$job" && sh test.sh)
```

</details>

To use this across two real computers, copy `repos.txt`, `.gitignore`, `sync.sh` and `test-commit.sh` from `a/repos` into a new Git repository.
Replace the local path in `repos.txt` with a Git URL both machines can reach.
Clone that repository to `~/repos` on both computers and run `sh ~/repos/sync.sh`.

Your project needs a `test.sh` (or test command) that works from a fresh checkout, including installing dependencies.
Only use this with code you trust.
A Git worktree keeps files separate, rather than sandboxing execution on the target machine.

## Spilling over to the cloud

Even with five MacBooks, my AI computer and a NixOS container on my NAS, every machine at home can still end up saturated or on battery.

First I wrote a script called `burst` for those moments.
It boots an ephemeral NixOS VM on [Hetzner Cloud](https://www.hetzner.com/cloud/) from a snapshot, runs a command and deletes the VM when it finishes.

The final level is {{< tooltip text="An open-source system for running and scheduling containers across a cluster of machines." >}}Kubernetes{{< /tooltip >}}, which I just finished setting up and am already using.
I added off-cluster Kubernetes scratch workers to MindRoom ([#5245](https://github.com/mindroom-ai/mindroom/pull/5245), [#5259](https://github.com/mindroom-ai/mindroom/pull/5259), [#5276](https://github.com/mindroom-ai/mindroom/pull/5276)).
My agents keep their normal local shell for everyday work.
When they need isolated cloud compute, they call `run_worker_command` to start a Kubernetes pod with a chosen compute profile and pinned software environment.
It stages only the specific input files the job needs and copies the outputs back.
The agent itself stays local, my workspace isn't mounted remotely and my local credentials never touch the worker.

Between eight home computers for my agents, ephemeral Hetzner VMs and Kubernetes scratch workers in the cloud, I finally have somewhere to send the overflow.
Next time I find an old laptop in the closet, I'll probably still put Nix on it and tell an agent to set up `~/repos`.
At least until the office hits 32 °C again.

[^lines]: I used `uvx trueloc count basnijholt --since 2024-11-01 --until 2026-11-20 --json` for the first 24 complete months, then reran it with `--since 2026-11-01 --until 2026-12-19` for the last two bars. This counts additions and deletions in repositories my GitHub account can see, including generated files and repeated changes. Stacked pull requests can count the same commits more than once. The last bar includes part of December 19, 2026. The comparison in the text uses only the first 18 complete days of each month.

[^cases]: I summed passed, skipped and expected failures across the Python 3.13 jobs in five successful runs on `main`: [Oct 8](https://github.com/mindroom-ai/mindroom/actions/runs/37859870701), [Nov 20](https://github.com/mindroom-ai/mindroom/actions/runs/44839728856), [Nov 30](https://github.com/mindroom-ai/mindroom/actions/runs/46531682835), [Dec 9](https://github.com/mindroom-ai/mindroom/actions/runs/48433143621) and [Dec 19](https://github.com/mindroom-ai/mindroom/actions/runs/50538413679), 2026. Different inputs to a parametrized test count separately. I didn't add the separate Python 3.14 job.

[^times]: GitHub Actions `pytest` workflow, from creation to last update, including queueing and setup. I took the latest 100 successful pull request runs per period, then dropped reruns. That left 100 runs from November 29 and 30 and 88 from December 17 to 19, 2026 (UTC). The medians were 16 min 59 s and 4 min 34.5 s, and the longest late-November run ([46540273414](https://github.com/mindroom-ai/mindroom/actions/runs/46540273414)) had a shard queued for 69 minutes before a 14-minute run. The machines, the tests selected and the changes under test all varied, so I can't attribute the speedup to any one of them.

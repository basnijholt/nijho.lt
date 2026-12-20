---
title: "I have 10 computers at home and I'm still short on compute"
subtitle: "How I get my AI coding agents to run tests on a spare laptop"
summary: "How I use Nix and a Git repository called repos to put my old laptops to work. Try running tests on a second computer without changing the files you're working on there."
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
  - nixos
categories:
  - Software Development
  - Homelab
  - level:intermediate
---

{{% tldr %}}
I have ten computers at home and regularly use about eight of them at the same time.
Nix gives me the same tools everywhere.
I made `~/repos` itself a Git repository so my agents can find the same projects in the same place.
To run the tests on another computer, an agent just sends over the project name and a Git commit ID.
You can [try it on a single computer](#try-it-on-one-computer) with just Git and a shell.
{{% /tldr %}}

At some point my office started to feel extremely hot, so I grabbed a thermometer.

It was 32 °C.

These are four of the five MacBooks in my office.

{{< figure src="featured.jpg" alt="Four closed MacBooks standing upright next to each other in a rack on a white cabinet, with cables running behind them." caption="The fifth one is connected to my monitor." >}}

All five are continuously running and hot to the touch.

Even when I run the language models in the cloud, I still have to run the code they write somewhere.

Suppose I ask one of [my AI agents]({{< ref "/post/orchestrating-orchestrators" >}}) to fix a bug.
Meanwhile, another agent is refactoring the same piece of code.
Both are going to build the software and run the tests, probably several times.
I'd much rather have them do that on two of those MacBooks than on the one I'm using.

Running a test on another computer is easy enough with {{< tooltip text="SSH lets me log in to another computer and run a command there." >}}SSH{{< /tooltip >}}:

```sh
ssh computer-b 'cd ~/repos/app && sh test.sh'
```

I could run that command on all four MacBooks, get four green check marks and still have no idea whether I fixed the bug.

I'd have tested `main` four times.

{{< toc >}}

## A repository of repositories

Even the `cd` in that command used to be a bit of a problem.
On my Macs alone I had repositories in both `~/Code` and `~/Work`.

I can install Git on all my [NixOS machines]({{< ref "/post/nix-and-ai" >}}) with a single commit.
I still have to tell each one what to `git clone` and where to put it.

Now I have a Git repository called `repos` in my home directory.
It contains a list of repositories and a script called `sync.sh`.
When I set up a new computer, I clone that one repository and run the script.

```mermaid
flowchart TD
    R["repos.txt + sync.sh"] --> A["Computer A"]
    R --> B["Computer B"]
    A --> C["~/repos/app"]
    B --> D["~/repos/app"]
```

My `.gitignore` in this repository ignores all my other repositories.

I only sync the list of projects and the scripts.
Saving a file on my laptop won't change it halfway through a test run on another computer.
`~/repos/app` on each computer is an independent clone that I leave on `main`.

Each agent gets its own [Git worktree]({{< ref "/post/git-worktree" >}}), a separate directory where it can make changes.
In my example I'd have three copies of `app` on computer A:

```text
~/repos/app                  main
~/repos/worktrees/fix        the bug fix
~/repos/worktrees/refactor   the refactor
```

I can now tell computer B exactly which version to test without switching branches on either computer.

## Try it on one computer

I made a [little shell script](./repos-demo.sh) that sets up just the bug fix in a temporary directory.
Two directories, `a` and `b`, stand in for the computers and a third one acts as the Git server.
Everything stays on your computer.

Save the script as `repos-demo.sh` and run it with Git 2.28 or newer installed:

```sh
sh repos-demo.sh
```

The entire bug in my example is that a file contains `41` and the test expects `42`.
The script fixes the bug on A and runs the test on B.
Here's the last line it prints:

```text
Test passed. Machine B still has 41 on main.
```

Go to the directory printed on the first line and try running the test yourself:

```sh
cat b/repos/app/value
(cd b/repos/app && sh test.sh) || echo 'Failed on main'
```

You get `41` and a failing test.

Now tell B which commit to test:

```sh
sha=$(git -C a/repos/worktrees/fix rev-parse HEAD)
sh b/repos/test-commit.sh app "$sha" && echo 'Passed on the fix'
```

The demo already pushed the `fix` branch to the local Git server.
`git rev-parse HEAD` gives me the {{< tooltip text="A string of hexadecimal characters that identifies one particular commit in Git." >}}commit ID{{< /tooltip >}} of the fix.
B fetches the code and creates a temporary worktree at that commit.
It runs the test there and removes the worktree when it's done.

```mermaid
flowchart TD
    A["A: worktree for fix"] -->|push| R["Git remote"]
    R -->|fetch| B["B: clone of app"]
    B --> T["B: temporary worktree"]
    A -.->|commit ID| T
    T --> X["Run test and clean up"]
```

I can keep working on A and even push another commit to `fix` while the first one is waiting to be tested.
If I had told B to test the latest commit on `fix`, it might never have tested the first one.

## Using a second computer

For a single project, clone it into `~/repos/app` on both computers.
Copy `test-commit.sh` from the demo into `~/repos` on B.
You can skip `sync.sh` entirely.

If you have a bunch of projects like I do, copy these four files from `a/repos` into a new Git repository:

```text
repos.txt         List of projects
.gitignore        Ignore /app/ and /worktrees/
sync.sh           Clone or update the projects
test-commit.sh    Test one commit
```

Replace the local path after `app` in `repos.txt` with a Git URL both computers can access.
For each additional project, add a line to `repos.txt` and ignore its directory in `.gitignore`.
Push the `repos` repository, clone it as `~/repos` on both computers and run `sh ~/repos/sync.sh` on each.

Here are the two simplified scripts I made for this post.

<details>
<summary>How both computers get the same repositories (sync.sh)</summary>

In this example `repos.txt` has one project per line, with a directory name followed by the URL or local path to clone.

```text
app /path/to/app.git
```

This version assumes the default branch is `main`.
It clones missing projects and only {{< tooltip text="Move the branch forward to the newer commit without creating a merge commit or rewriting local history." >}}fast-forwards{{< /tooltip >}} clean checkouts on `main`.
It leaves feature branches and uncommitted changes alone.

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
<summary>How B tests A's exact commit (test-commit.sh)</summary>

The second script checks that it got a full commit ID and uses a temporary directory under `worktrees/`.
It removes the worktree even when `test.sh` fails.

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

Either way, pick a project you trust.
A worktree keeps the files separate, but the tests still run as your user on B.
The example assumes the project has a `main` branch and a `test.sh` that works in a fresh checkout.
That's where I'd put any project-specific setup, like installing Python dependencies.

On A, give the agent a new branch and a directory to work in.
Pick a different name for each task:

```sh
git -C ~/repos/app fetch origin
git -C ~/repos/app worktree add --no-track -b fix \
    ~/repos/worktrees/fix origin/main
cd ~/repos/worktrees/fix
```

Once the agent has committed its changes, it can run the tests on B like this:

```sh
sha=$(git rev-parse HEAD)
git push origin fix &&
    ssh computer-b "sh ~/repos/test-commit.sh app $sha"
```

Here `computer-b` is your SSH alias for the other computer.
The agent gets the test output and exit code back over SSH.
If the agent creates a file on A and forgets to add it to Git, the tests might still pass on A.
On B that file is missing, just as it would be for anyone else who checked out the branch.

## Adding another laptop

I've been pulling my wife's old MacBooks and my own old MacBook out of the closet.
Every time I add another machine I still want more CPU cores and more RAM.

{{< figure src="more.gif" alt="Adam Driver as Kylo Ren shouting MORE! MORE!" width="498" >}}

I even installed NixOS on an old Intel MacBook Air.
It might be a little bit of an addiction.
I just want to put Nix on everything.

You don't need Nix for any of the above.
But suppose an agent tries to search through the code on the new laptop and gets `rg: command not found`.

I could ask it to install `ripgrep` on that laptop.
I'd much rather have it add `ripgrep` to the list of packages all my NixOS machines share.
Here's a very short version of my `packages.nix`:

```nix
{ pkgs, ... }:
{
  environment.systemPackages = with pkgs; [ git jq ripgrep ];
}
```

Put it next to `configuration.nix` and add `./packages.nix` to the `imports` list there.

I use [Comin](https://github.com/nlewo/comin) to watch my Git repository and apply the new configuration automatically.
I push a single commit and a few minutes later `rg` is available on all my NixOS machines.
The next laptop I add to that configuration gets `rg` too.

The other four MacBooks run macOS with [nix-darwin](https://github.com/nix-darwin/nix-darwin).
I also use [my AI computer]({{< ref "/post/self-hosting-ai-is-not-cheaper" >}}) and a NixOS container on [my NAS]({{< ref "/post/truenas-to-nixos" >}}).

## Letting the agent pick a computer

I don't want to pick a computer every time I ask an agent to fix a bug.
So my agents can run a script called `machines.sh` before starting a big job.
It prints a table with the number of CPU cores, the load and the available memory on each computer.

It also tells me whether the MacBooks are plugged in.
The very first pull request in my `repos` repository added a rule to check this before every job, "since Bas may unplug it any time".

With one spare laptop you can skip the table and put the SSH command directly in your instructions for the agent.
I keep mine in `~/repos/AGENTS.md`.
For the example in this post I'd start with something like this:

```text
Leave ~/repos/app on main. Work in a separate worktree.
Run big test suites on computer-b. First check that it's
plugged in and has enough free CPU and RAM. If not, ask me.
Once you've pushed your branch, run this from your worktree:

ssh computer-b "sh ~/repos/test-commit.sh app $(git rev-parse HEAD)"

Tell me which commit you tested and whether it passed.
```

With several agents there's a catch.
Two of them can look at the same table and pick the same computer.
So it's worth checking again on that computer just before starting the job.

For browser tests on a Mac I also check that the desktop is unlocked and a display is awake.
If you scroll back up to the photo, all four MacBooks have their lids closed.
On some of them I've set up a virtual display with [BetterDisplay](https://github.com/waydabber/BetterDisplay).

When I start a new project on the MacBook connected to my monitor, I don't have to go and clone it on the other four.
I add it to `repos.txt` and push the change.
With the example above you'd run `git pull --ff-only` in `~/repos` and then `sh sync.sh` on each computer.
I've added an `--all` flag to my own `sync.sh` to do that for me.

And when I get another MacBook out of the closet, I only have to remember how to clone one repository.

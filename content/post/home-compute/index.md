---
title: "I have 10 computers at home and I'm still short on compute"
subtitle: "How I find enough CPU and RAM to run the code my AI agents write"
summary: "I used to distribute quantum transport simulations over a computing cluster. Now I'm doing much the same thing at home with the code my AI agents write."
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
  - mindroom
  - homelab
  - nixos
categories:
  - Software Development
  - Homelab
  - level:intermediate
---

{{% tldr %}}
I have ten computers at home and regularly use about eight of them at the same time.
My AI coding agents keep them busy building software and running tests.
I've ended up with a little computing cluster in my office.
{{% /tldr %}}

At some point my office started to feel extremely hot, so I grabbed a thermometer.

It was 32 °C.

These are four of the five MacBooks in my office.

{{< figure src="featured.jpg" alt="Four closed MacBooks standing upright next to each other in a rack on a white cabinet, with cables running behind them." caption="The fifth one is connected to my monitor." >}}

All five are continuously running and hot to the touch.

You might think I'm [running language models on them]({{< ref "/post/local-ai-journey" >}}).

I'm running the code the models write.

Even if I run the model in the cloud, I still need enough CPU and RAM at home to build the software and run the tests.

{{< toc >}}

## More code, more tests

Last month I wrote about [how I work on up to forty things at once]({{< ref "/post/orchestrating-orchestrators" >}}) with AI coding agents.
I included a plot of the number of lines of code I'd changed in the previous two years.
At the time I only had data for the first twenty days of November.
Here's the updated plot.

{{< plot name="linesPerMonth" caption="Lines added and deleted in my merged pull requests and direct commits across all my projects. The lighter bar is December through part of the 19th." >}}

In November alone I touched about six million lines.
I counted them with [trueloc](https://github.com/basnijholt/trueloc), a little tool I wrote that looks at every commit in a pull request, even if I squash all of them into one when I merge it.[^lines]
If an agent writes a hundred lines, deletes them and writes a hundred different ones, that's three hundred lines in this plot.

I actually expected the plot to keep going up exponentially.
In the first eighteen days of December I merged more pull requests than in the first eighteen days of November (1,674 vs. 1,432), but touched 37% fewer lines.

Of course, I still have to run the tests I added in November.

Take [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom)), the AI chat app I build.
On October 8, when I published [How to start with AI]({{< ref "/post/how-to-start-with-ai" >}}), the Python backend had about 30,000 test cases.
A little over two months later it has {{< tooltip text="82,293 passed, 42 skipped and one expected failure across six Python 3.13 jobs on December 19, 2026." >}}82,336{{< /tooltip >}}.[^cases]

{{< plot name="backendCases" caption="Test cases reported by five full runs of the MindRoom backend test suite. The first one is from the day I published my advice about writing more tests." >}}

In that October post I wrote:

> Have it write a lot of tests.
> More tests is better, even when some have limited value.

I rarely even look at the tests anymore.
I went as far as [making the pull request viewer in MindRoom hide them by default]({{< ref "/post/orchestrating-orchestrators" >}}).

Suppose I can think of twenty different ways to break a feature.
If I have to write all those tests myself, I might pick the three I think are most likely to break.
If I'm going to paste the list into a chat anyway, I might as well ask for all twenty.

That's seventeen extra tests I might end up running thousands of times each.

And that's just one agent.
While it's trying to fix a bug, another agent might be refactoring the same code in a different [Git worktree]({{< ref "/post/git-worktree" >}}).
Both of them will want to run the same tests, each on its own version of the code.
By the time I open either pull request, they may have done this several times already.

## My MacBook cluster

I have ten computers at home.
I regularly use about eight of them at the same time, including [my AI computer]({{< ref "/post/self-hosting-ai-is-not-cheaper" >}}).
I also run jobs in a NixOS container on [my NAS]({{< ref "/post/truenas-to-nixos" >}}).

I've been pulling my wife's old MacBooks and my own old MacBook out of the closet.
Every time I add another machine to the cluster, I still want more CPU cores and more RAM.

{{< figure src="more.gif" alt="Adam Driver as Kylo Ren shouting MORE! MORE!" width="498" >}}

I even installed NixOS on an old Intel MacBook Air.
I'm not entirely sure whether I did that because I needed the extra compute or because I just want to put Nix on everything.

It might be a little bit of an addiction.

It does make it trivial to install a new tool on all my [NixOS machines]({{< ref "/post/nix-and-ai" >}}).
I add it to the configuration they share and push a single commit.
A few minutes later it's installed on all of them, thanks to [Comin](https://github.com/nlewo/comin).
I use [nix-darwin](https://github.com/nix-darwin/nix-darwin) on the four MacBooks running macOS.

## A repository of repositories

Nix doesn't tell an agent where I put my code.
On my Macs alone I had repositories in both `~/Code` and `~/Work`.

Now `~/repos` is itself a Git repository.
It contains a list of repositories and a script called `sync.sh`.
I clone `~/repos` on each computer and run the script there.

```mermaid
flowchart TD
    R["repos.txt + sync.sh"] --> A["Computer A"]
    R --> B["Computer B"]
    A --> C["~/repos/app"]
    B --> D["~/repos/app"]
```

The two `app` directories are independent clones of the same repository.
I leave both on `main`.
My agents work in separate Git worktrees under `~/repos/worktrees`.
They can check which computer has enough memory available and run the tests there.

Suppose the agent is working on a branch called `fix` on computer A.
It commits the fix and pushes the branch.
In the meantime another agent could push a second commit to the same branch.
That's why I tell computer B which commit to test, rather than which branch.

```mermaid
flowchart TD
    A["A: worktree for fix"] -->|push| R["Git remote"]
    R -->|fetch| B["B: clone of app"]
    B --> T["B: test worktree"]
    A -.->|commit ID| T
    T --> X["Test and clean up"]
```

I've put together a [small example](./repos-demo.sh) you can try without a second computer or a GitHub account.
These are simplified scripts I wrote for this post.
Save it as `repos-demo.sh` and run `sh repos-demo.sh` with Git 2.28 or newer.
It prints the path to a new temporary directory containing two pretend computers, `a` and `b`, and a local Git remote.
All the commits and pushes in the demo stay on your computer.

The entire bug is that a file contains `41` and the test expects `42`.
When the test passes on B, open `b/repos/app/value`.
It still says `41`.

<details>
<summary>How both computers get the same repositories (sync.sh)</summary>

The example uses one project per line in `repos.txt`, with a directory name followed by the URL or local path to clone.
The demo fills in the real path for you.

```text
app /path/to/app.git
```

This version assumes the default branch is `main`.
It clones missing projects and only fast-forwards clean checkouts on `main`.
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

The second script fetches the pushed branch and creates a temporary worktree at the full commit ID.
It runs the project's `test.sh` there and removes the worktree even if the test fails.
Only use it with code you trust.
A worktree keeps files separate, but the tests still run as your user.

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

To try it again, run these commands from the directory printed by the demo:

```sh
sha=$(git -C a/repos/worktrees/fix rev-parse HEAD)
sh b/repos/test-commit.sh app "$sha"
```

On two real computers, put the two scripts and `repos.txt` in `~/repos` on each machine.
Use a shared Git URL in `repos.txt` and run `sh ~/repos/sync.sh` on both.
From the `fix` worktree on A, push your changes and send the commit ID to B over SSH:

```sh
git push origin fix
sha=$(git rev-parse HEAD)
ssh computer-b "sh ~/repos/test-commit.sh app $sha"
```

Replace `computer-b` with your own SSH alias.

</details>

## Testing with the lid closed

If you look at the photo again, you'll notice that all four MacBooks have their lids closed.
On some of them I've set up a virtual display with [BetterDisplay](https://github.com/waydabber/BetterDisplay).
That way an agent can open the app it's working on, click around in it and see what happens.

My test runner only starts browser tests on a Mac if the desktop is unlocked and a display is awake.
I even have a test that simulates the display going to sleep while a job is waiting in the queue.
It checks that the runner refuses to start the job when it gets to the front of the queue.

That test runs on Linux.

## My old cluster had 800 cores

During my PhD I ran quantum transport simulations on an 800-core cluster.
I'd vary a few parameters and plot the results.
Most of the parameter space was incredibly boring.
Occasionally something interesting happened, and that was exactly where I wanted more points.

If I went from a grid of 100 by 100 points to 200 by 200, I needed four times as many calculations.
Most of them would tell me that the boring bits were still boring.

In 2016 I started writing Python scripts to decide where to calculate the next point based on the results I already had.
With the support of my PhD advisor Anton Akhmerov, Joseph Weston and I turned those scripts into [Adaptive]({{< ref "/post/advent-of-open-source/16-adaptive" >}}).
Two years later I worked on [Adaptive Scheduler]({{< ref "/post/advent-of-open-source/17-adaptive-scheduler" >}}) to distribute those calculations over tens of thousands of CPU cores.

Ten years after those first scripts, I'm writing software to distribute work over a cluster again.
This one has a scheduling constraint we didn't have to worry about during my PhD.

The first pull request in my `repos` repository added a rule to check whether a MacBook is plugged in before every job, "since Bas may unplug it any time".

## Which tests can I skip?

With the simulations I could save a lot of time by leaving out most of the points on the grid.
I wanted to do the same thing with my tests.

I could probably delete quite a few tests.
The trouble is deciding which ones.

Take the test for the sleeping MacBook.
Suppose an agent refactors my test runner and moves the display check to the beginning of the function.
I'd probably look at the code, see that it checks whether the display is awake and approve it.
It would no longer catch the case where the display goes to sleep while the job waits.

I can write all the specifications I want, but I'll never implement exactly what's in them.
Neither will AI.
And even if we did, three refactors later we've probably deviated from the spec.

The closest thing I have to a specification is the code and the tests.
Sometimes what a test expects is actually wrong.
But at least I won't unintentionally change something that's wrong into something that's wrong in a different way.

Of course, an agent can also just change the test to make it pass.
There's a pretty big difference between adding a new test and changing what an existing test expects.

I'd rather keep the tests and figure out which ones to run for each change.

Here's how I do that for the 82,336 test cases in MindRoom.
When I run the full suite on `main`, I [record which parts of the code each test file exercises](https://github.com/mindroom-ai/mindroom/pull/4968).
On a pull request I can then look up which tests might be affected by the files I changed.
I also check which Python modules import each other, and if I can't figure it out reliably, I run everything.

At first, a change to [one Python file](https://github.com/mindroom-ai/mindroom/pull/4987) selected all 1,528 test files.
Some shared test fixtures imported so much of MindRoom that practically everything appeared to depend on everything else.
After moving some fixtures out of the way and fixing the dependency analysis, the same change selected 290 test files.

At the end of November I sometimes waited [over an hour](https://github.com/mindroom-ai/mindroom/actions/runs/46540273414) for the Python tests on GitHub.
Some pull requests now take [less than two minutes](https://github.com/mindroom-ai/mindroom/actions/runs/50134176765).
Those are two particularly convenient examples to pick, so I looked up the median as well.[^times]

It went from 16 minutes and 59 seconds to 4 minutes and 35 seconds.

I also changed the machines the tests run on several times.
I tried [Blacksmith](https://github.com/mindroom-ai/mindroom/pull/4899), which was fast but got very expensive for me.
I now run the heavy jobs on [Amazon EC2 Spot instances](https://github.com/mindroom-ai/mindroom/pull/5013) and retry them on regular instances if Amazon takes the machine back.
So I can't tell you how much of the speedup came from running fewer tests.

## When all my computers are busy

The nice thing about GitHub Actions is that I can rent more computers to run my tests.
I've started doing the same thing for the tests my agents run before they even open a pull request.

I have a script called `burst` that lets an agent run a command on [Hetzner Cloud](https://www.hetzner.com/cloud/).
If I don't already have a suitable machine running there, it creates one from a NixOS snapshot, runs the command and deletes the machine again.

I just [added support for Kubernetes workers to MindRoom](https://github.com/mindroom-ai/mindroom/pull/5259).
For now an agent has to explicitly ask to run a command on one of those workers.
I'm working on having jobs spill over to a Kubernetes cluster in the cloud automatically when my computers at home are busy.

I should probably add my office thermometer to the list of things to check before starting a job at home.

[^cases]: I summed passed, skipped and expected failures across the Python 3.13 jobs in five successful runs on `main`: [Oct 8](https://github.com/mindroom-ai/mindroom/actions/runs/37859870701), [Nov 20](https://github.com/mindroom-ai/mindroom/actions/runs/44839728856), [Nov 30](https://github.com/mindroom-ai/mindroom/actions/runs/46531682835), [Dec 9](https://github.com/mindroom-ai/mindroom/actions/runs/48433143621) and [Dec 19](https://github.com/mindroom-ai/mindroom/actions/runs/50538413679), 2026. Different inputs to a parametrized test count separately. I didn't add the separate Python 3.14 job.

[^lines]: I used `uvx trueloc count basnijholt --since 2024-11-01 --until 2026-11-20 --json` for the first 24 complete months, then reran it with `--since 2026-11-01 --until 2026-12-19` for the last two bars. This counts additions and deletions in repositories my GitHub account can see, including generated files and repeated changes. Stacked pull requests can count the same commits more than once. November had 6,099,497 lines touched, December 2,479,693 so far. Comparing only the first 18 complete days gives 3,845,124 vs. 2,425,442.

[^times]: GitHub Actions `pytest` workflow, from creation to last update, including queueing and setup. I took the latest 100 successful pull request runs per period, then dropped reruns. That left 100 runs from November 29 and 30 and 88 from December 17 to 19, 2026 (UTC). Two November runs exceeded an hour. The machines, the tests selected and the changes under test all varied.

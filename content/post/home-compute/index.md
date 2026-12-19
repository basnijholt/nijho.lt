---
title: "I have 10 computers at home and I'm still short on compute"
subtitle: "How I find enough CPU and RAM to run the code my AI agents write"
summary: "I regularly use about eight computers at once. Here's how my coding agents share my MacBooks, what I use an old Intel MacBook Air for and when I rent yet another computer."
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
The more code my AI agents write, the more time they spend building it and running tests.
I have ten computers at home and regularly use about eight of them at the same time.
I've taught my agents to check which ones have enough CPU and RAM available and run their tests there.
When they're busy, I rent more computers on Hetzner.
{{% /tldr %}}

I have ten computers at home.
While writing this post I checked whether I could squeeze another test run out of a very old Intel MacBook Air.[^air]

```text
load 0.16 (1m, 2 cores)
mem available 0.8 GiB
power AC
slot free
not eligible; start no work here
```

It's plugged in, it's barely doing anything and its one job slot is free.
Unfortunately, I've told my AI coding agents to leave it alone unless it has at least 2 GiB of memory available.

I installed NixOS on this thing specifically so I could run a few more tests.

{{< figure src="more.gif" alt="Adam Driver as Kylo Ren shouting MORE! MORE!" width="498" >}}

I've written quite a bit about [how much GPU memory I need to run AI models at home]({{< ref "/post/self-hosting-ai-is-not-cheaper" >}}).
What I keep running out of these days is CPU and RAM to run the code the models write for me.

{{< toc >}}

## How much code?

Suppose I ask an agent to fix a bug.
It writes a test to reproduce the bug, runs the test, changes the code and runs the test again.
Once that passes, I also want to know whether it broke anything else.

By the time I see a pull request, the agent may have built the app and run the tests half a dozen times.
And as I [wrote last month]({{< ref "/post/orchestrating-orchestrators" >}}), I sometimes have up to forty of these coding sessions going at once.

In that post I included a plot of how much code I changed in the previous two years.
At the time I only had data for the first twenty days of November.
Here's the updated plot.

{{< plot name="linesPerMonth" caption="Lines added and deleted in my merged pull requests and direct commits across all my projects. The lighter bar is December through part of the 19th." >}}

In November alone I touched about six million lines.
I counted them with [trueloc](https://github.com/basnijholt/trueloc), a little tool I wrote that looks at every commit in a pull request, even if I squash all of them into one when I merge it.[^lines]
If an agent writes a hundred lines, deletes them and writes a hundred different ones, that's three hundred lines in this plot.

I actually expected the plot to keep going up exponentially.
Comparing the first eighteen days of both months, I merged more pull requests in December than in November (1,674 vs. 1,432), but touched 37% fewer lines.

Of course, I can write less code in December and still have to run all the tests I added in November.

Take [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom)), the AI chat app I build.
On October 8, when I published [How to start with AI]({{< ref "/post/how-to-start-with-ai" >}}), the Python backend had about 30,000 test cases.
A little over two months later it has {{< tooltip text="82,293 passed, 42 skipped and one expected failure across six Python 3.13 jobs on December 19, 2026." >}}82,336{{< /tooltip >}}.[^cases]

{{< plot name="backendCases" caption="Test cases reported by five full runs of the MindRoom backend test suite. The first one is from the day I published my advice about writing more tests." >}}

I might ask an agent to write a test once and end up running it thousands of times.
And every other agent working on the same project gets to run it too.

## My MacBook cluster

I have five MacBooks in my office.
All five run continuously and are hot to the touch.

{{< figure src="featured.jpg" alt="Four closed MacBooks standing upright next to each other in a rack on a white cabinet, with cables running behind them." caption="Four of my five MacBooks. The fifth one is connected to my monitor." >}}

Apart from the Intel Air, all my MacBooks run macOS and I configure them with [nix-darwin](https://github.com/nix-darwin/nix-darwin).
I also use [my AI computer]({{< ref "/post/local-ai-journey" >}}) and a NixOS container on [my NAS]({{< ref "/post/truenas-to-nixos" >}}).

Getting the same software installed everywhere is trivial with [NixOS]({{< ref "/post/nix-and-ai" >}}).
I add a package to the configuration my NixOS machines share and push a single commit.
A few minutes later it's installed on my entire NixOS fleet.
Each machine runs [Comin](https://github.com/nlewo/comin), which checks my Git repository for changes and applies them automatically.

But Nix doesn't tell an agent where I put my files.
On my Macs alone I had repositories in both `~/Code` and `~/Work`.
Now `~/repos` is itself a Git repository.
It contains a list of repositories and a script called `sync.sh` that clones the missing ones.
It also updates the ones that are on their default branch and have no local changes.
On my main machine I have about a hundred repositories if you include the nested ones.

I ask the agents to leave those checkouts alone.
When they want to change something, they create a [Git worktree]({{< ref "/post/git-worktree" >}}) in `~/repos/worktrees`.
In 2024 I wrote that I liked worktrees because I could have `main` open in one editor window and a feature branch in another.
Now an agent can edit the code on one computer and run the tests on another.
The second computer checks out the exact commit I want to test in a worktree of its own.

## Which computer gets the job?

Before starting a job, an agent can run `~/repos/machines.sh` to see how busy the machines are, how much memory is available and whether the MacBooks are plugged in.
That's the script whose `--health` output I showed for the MacBook Air.

The first pull request in my `repos` repository added a rule to check the power supply before every job, "since Bas may unplug it any time".

There's also a fairly obvious problem with giving all the agents the same table of idle computers.
They can all decide to use the same one.

So the machine itself gets the final say.
My Mac runner defaults to one job slot per 5 GiB of RAM, and I limit the number of browser workers separately.
On a MacBook with 16 GiB of RAM, that's three jobs but only one browser worker.
If two agents both see that the MacBook is free and try to start a browser test, only one gets the slot.

On some of the MacBooks I've set up a virtual display with [BetterDisplay](https://github.com/waydabber/BetterDisplay).
That way I can close the lid and my agents still have a screen.
With the desktop tool in MindRoom I can give an agent control of the Mac, so it can actually click around in the app it's working on and see what happens.

On macOS, I only let the browser tests start if the desktop is unlocked and there's an awake display.
A virtual one counts.

Suppose the display is awake when I submit a job, but the job has to wait because another agent is already running browser tests.
While it's waiting, the display goes to sleep.

It would be perfectly reasonable for an agent refactoring my test runner to move the display check to the beginning of the function.
I'd probably look at the code, see that it checks whether the display is awake and approve it.

I have a test that puts a job in the queue, simulates the display going to sleep and checks that the runner refuses the job before it even checks out the code.

The test for whether my MacBook is asleep runs on Linux.

## The code is the spec

I could probably delete quite a few of those 82,336 test cases.
I rarely even look at the tests anymore.
I went as far as [making the pull request viewer in MindRoom hide them by default]({{< ref "/post/orchestrating-orchestrators" >}}).

The one for the sleeping MacBook I'd like to keep.
In my October post, the very next heading after "Tests are cheap now, so ask for them" was "The code is the spec".

You can write all the specifications you want, but you'll never implement exactly what's in them.
I don't, and neither does AI.
And even if you did, three refactors later you've probably unintentionally deviated from the spec.

The closest thing I have to a specification is the code and the tests.
The code tells me what it does, and the tests are where I've written down what I expect it to do.

Sometimes what the test expects is actually wrong.
But at least I won't unintentionally change something that's wrong into something that's wrong in a different way.

Of course, the agent can also just change the test to make it pass.
There's a pretty big difference between adding a new test and changing what an existing test expects.

## Running fewer tests

After my agents have spent all this time running tests at home, I push the code to GitHub and do it all over again.

At the end of November I had pull requests where I waited [more than an hour](https://github.com/mindroom-ai/mindroom/actions/runs/46540273414) for the Python tests to finish on GitHub.
The funny thing about that particular run is that the longest of the three parallel test jobs took less than fourteen minutes.
By the time the last one started, the first one had already finished.

I started running my own GitHub Actions {{< tooltip text="The machine that picks up a job from GitHub, checks out the code and runs the commands in the workflow." >}}runners{{< /tooltip >}} on Amazon EC2.
I first tried [Spot instances](https://github.com/mindroom-ai/mindroom/pull/4621), where you get a discount in exchange for letting Amazon take the machine back whenever it needs it.
That happened a little too often for my liking, so I switched to regular On-Demand instances.

I also tried [Blacksmith](https://github.com/mindroom-ai/mindroom/pull/4899), which was fast but got very expensive for me.
I now [use Spot again](https://github.com/mindroom-ai/mindroom/pull/5013) for the heavy test jobs and automatically retry interrupted jobs on On-Demand instances.

I also spent quite a bit of time figuring out which tests I could get away with skipping.
When I run the full suite on `main`, I [record which parts of the code each test file exercises](https://github.com/mindroom-ai/mindroom/pull/4968).
On a pull request I can then look up which tests might be affected by the files I changed.
I also check which Python modules import each other, and if I can't figure it out reliably, I run everything.

At first, a change to [one Python file](https://github.com/mindroom-ai/mindroom/pull/4987) selected all 1,528 test files.
Some shared test fixtures imported so much of MindRoom that practically everything appeared to depend on everything else.
After moving some fixtures out of the way and fixing the dependency analysis, the same change selected 290 test files.

Some pull requests now take [about two minutes](https://github.com/mindroom-ai/mindroom/actions/runs/50134176765).
To see how representative those two runs were, I looked up the actual numbers.[^times]

| Python test workflow | Median elapsed time |
| :--- | ---: |
| Pull requests at the end of November | 16 min 59 s |
| Pull requests now | 4 min 35 s |
| Of those, the ones that needed only one test job for Python 3.13 | 2 min 40 s |
| Pushes to `main` now | 6 min 46 s |

So I picked a particularly bad run and a particularly good one.
I'm still pretty happy with the speedup, especially considering how many tests I've added in the meantime.

## When all my computers are busy

Of course, by the time GitHub gets to run anything, my agent has already had to find a computer to run the tests on at home.
And sometimes even the old MacBook Air turns it down.

For Linux jobs I already use a script called `burst` to rent machines on [Hetzner Cloud](https://www.hetzner.com/cloud/).
Here's a rather silly example:

```sh
burst run --profile default -- nproc
```

The script checks whether I already have a suitable machine running on Hetzner.
If I do, it runs the command there and leaves the machine running.
Otherwise it creates one from a NixOS snapshot, runs the command and deletes the machine, even if the command failed.

So if I start with no machines on Hetzner, I've just rented a computer with 16 virtual CPUs and 32 GB of RAM to find out how many CPUs it has.

I just [added support for Kubernetes workers to MindRoom](https://github.com/mindroom-ai/mindroom/pull/5259).
At the moment an agent has to explicitly ask to run a command on one of those workers.
I'm working on making that automatic, so when my computers at home are busy, the extra work can spill over to a Kubernetes cluster in the cloud.

There's one more thing I should probably add to `machines.sh` before I let it decide when to rent a computer.

At some point my office started to feel extremely hot, so I grabbed a thermometer.

It was 32 °C in my office.

[^cases]: I summed passed, skipped and expected failures across the Python 3.13 jobs in five successful runs on `main`: [Oct 8](https://github.com/mindroom-ai/mindroom/actions/runs/37859870701), [Nov 20](https://github.com/mindroom-ai/mindroom/actions/runs/44839728856), [Nov 30](https://github.com/mindroom-ai/mindroom/actions/runs/46531682835), [Dec 9](https://github.com/mindroom-ai/mindroom/actions/runs/48433143621) and [Dec 19](https://github.com/mindroom-ai/mindroom/actions/runs/50538413679), 2026. Different inputs to a parametrized test count separately. I didn't add the separate Python 3.14 job.

[^lines]: I used `uvx trueloc count basnijholt --since 2024-11-01 --until 2026-11-20 --json` for the first 24 complete months, then reran it with `--since 2026-11-01 --until 2026-12-19` for the last two bars. This counts additions and deletions in repositories my GitHub account can see, including generated files and repeated changes. Stacked pull requests can count the same commits more than once. November had 6,099,497 lines touched, December 2,479,693 so far. Comparing only the first 18 complete days gives 3,845,124 vs. 2,425,442.

[^times]: GitHub Actions `pytest` workflow, from creation to last update, including queueing and setup. I took the latest 100 successful runs per group as of December 19, 2026, then dropped reruns: 100 pull request runs from November 29 and 30 (cutoff November 30 UTC), 88 from December 17 to 19 (40 with one Python 3.13 shard), and 99 pushes to `main` from December 15 to 19. Two November runs exceeded an hour. The machines, the tests selected and the changes under test all varied.

[^air]: December 19, 2026. I removed the hostname and replaced the column separators with line breaks.

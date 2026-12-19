---
title: "I said tests were cheap. Now I have a MacBook cluster. 🌡️"
subtitle: "How my AI coding agents keep running out of CPU and RAM"
summary: "I told people to ask their AI coding agents to write lots of tests. I still think that's good advice. Here's how I ended up distributing the work across the computers in my house and what I do when they're all busy."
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
I have five MacBooks here.
They're continuously running, all hot to the touch.
My AI coding agents use them to run tests, build software and try out the changes they make.
I even installed NixOS on an old Intel MacBook Air so I could squeeze a little more out of it.
{{% /tldr %}}

In October I wrote a blog post about [how to start with AI]({{< ref "/post/how-to-start-with-ai" >}}).
One of the sections was called "Tests are cheap now, so ask for them".

I probably should have added "to write".

Here's what I recommended:

> Have it write a lot of tests.
> More tests is better, even when some have limited value.

Apparently I took my own advice quite seriously.
That day, the Python backend of [MindRoom]({{< ref "/post/mindroom" >}}) ([GitHub <i class="fab fa-github"></i>](https://github.com/mindroom-ai/mindroom)), the AI chat app I build, had about 30,000 test cases.
A little over two months later it has {{< tooltip text="82,293 passed, 42 skipped and one expected failure across six Python 3.13 jobs on December 19, 2026." >}}82,336{{< /tooltip >}}.[^cases]

If you want to know what my conversations with my coding agents look like, [this GIF of Adam Driver](https://tenor.com/view/more-kylo-ren-adam-driver-screaming-star-wars-gif-17734637) sums it up pretty well.

{{< toc >}}

## More

Last month I wrote about [how I run up to forty coding sessions at once]({{< ref "/post/orchestrating-orchestrators" >}}).
I included a plot of the number of lines of code I changed in the previous two years.
At the time I only had data for the first twenty days of November.
Here's the updated plot.

{{< plot name="linesPerMonth" caption="Lines added and deleted in my merged pull requests and direct commits across all my projects. The lighter bar is December through part of the 19th." >}}

In November alone I touched about six million lines.
I counted them with [trueloc](https://github.com/basnijholt/trueloc), a little tool I wrote that looks at every commit in a pull request, even if I squash all of them into one when I merge it.[^lines]
If an agent writes a hundred lines, deletes them and writes a hundred different ones, that's three hundred lines in this plot.

I actually expected the plot to keep going up exponentially.
Comparing the first eighteen days of both months, I merged more pull requests in December than in November (1,674 vs. 1,432), but touched 37% fewer lines.

Here's a number that did keep going up.

{{< plot name="backendCases" caption="Test cases reported by five full runs of the MindRoom backend test suite. The first one is from the day I published my advice about writing more tests." >}}

If an agent writes a test today, I might end up running it thousands of times.
And so will all the other agents working on completely unrelated things in the same repository.

## Why don't I delete some tests?

I could probably delete quite a few of them.
I rarely even look at the tests anymore.
I went as far as [making the pull request viewer in MindRoom hide them by default]({{< ref "/post/orchestrating-orchestrators" >}}).
So when an agent adds another couple of hundred lines of tests, I usually just accept that.

The very next heading in that October post is "The code is the spec".

You can write all the specifications you want, but you'll never implement exactly what's in them.
I don't, and neither does AI.
And even if you did, three refactors later you've probably unintentionally deviated from the spec.

The closest thing I have to a specification is the code and the tests.
The code tells me what it does, and the tests are where I've written down what I expect it to do.

Sometimes what the test expects is actually wrong.
But at least I won't unintentionally change something that's wrong into something that's wrong in a different way.

Of course, the agent can also just change the test to make it pass.
There's a pretty big difference between adding a new test and changing what an existing test expects.

## An hour waiting for GitHub

At the end of November I had pull requests where I waited [more than an hour](https://github.com/mindroom-ai/mindroom/actions/runs/46540273414) for the Python tests to finish on GitHub.
The funny thing about that particular run is that the longest of the three parallel test jobs took less than fourteen minutes.
By the time the last one started, the first one had already finished.

I started running my own GitHub Actions {{< tooltip text="The machine that picks up a job from GitHub, checks out the code and runs the commands in the workflow." >}}runners{{< /tooltip >}} on Amazon EC2.
I first tried [Spot instances](https://github.com/mindroom-ai/mindroom/pull/4621), where you get a discount in exchange for letting Amazon take the machine back whenever it needs it.
That happened a little too often for my liking, so I switched to regular On-Demand instances.

I also tried [Blacksmith](https://github.com/mindroom-ai/mindroom/pull/4899), which was fast but got very expensive for me.
I now [use Spot again](https://github.com/mindroom-ai/mindroom/pull/5013) for the heavy test jobs and automatically retry interrupted jobs on On-Demand instances.

I spent a lot of time figuring out which tests I could get away with not running.

When I run the full suite on `main`, I [record which parts of the code each test file exercises](https://github.com/mindroom-ai/mindroom/pull/4968).
On a pull request I can then look up which tests might be affected by the files I changed.
I also check which Python modules import each other, and if I can't figure it out reliably, I run everything.

Getting this right was quite annoying.
For example, I had some shared test fixtures that imported enough of MindRoom that practically every test appeared to depend on everything.
In [one comparison](https://github.com/mindroom-ai/mindroom/pull/4987), a change to a single Python file selected all 1,528 test files.
After moving some fixtures out of the way and fixing the dependency analysis, the same change selected 290.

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

## My MacBook cluster

By the time I open a pull request, the agent has usually already run the tests locally, often many times while it's trying to get something to work.
Multiply that by the number of agents working in parallel and I keep running out of CPU and RAM.

This is what one corner of my office looks like now.

{{< figure src="featured.jpg" alt="Four closed MacBooks standing upright next to each other in a rack on a white cabinet, with cables running behind them." caption="Four of my five MacBooks. The fifth one is connected to my monitor." >}}

And that's just the MacBooks.
I also use [my AI computer]({{< ref "/post/local-ai-journey" >}}) and a NixOS container on [my NAS]({{< ref "/post/truenas-to-nixos" >}}).
One of the MacBooks is a very old Intel MacBook Air on which I installed NixOS.
The other four run macOS and I configure them with [nix-darwin](https://github.com/nix-darwin/nix-darwin).

On some of them I've set up a virtual display with [BetterDisplay](https://github.com/waydabber/BetterDisplay).
That way I can close the lid and my agents still have a screen.
With the desktop tool in MindRoom I can give an agent control of the Mac, so it can actually click around in the app it's working on and see what happens.

Here's an example of the kind of thing I want a test for.
On macOS, I only let the browser tests start if the desktop is unlocked and there's an awake display.
A virtual one counts.

Suppose the display is awake when I submit a job, but the job has to wait because another agent is already running browser tests.
While it's waiting, the display goes to sleep.

It would be perfectly reasonable for an agent refactoring my test runner to move the display check to the beginning of the function.
I'd probably look at the code, see that it checks whether the display is awake and approve it.

I have a test that puts a job in the queue, simulates the display going to sleep and checks that the runner refuses the job before it even checks out the code.

The test for whether my MacBook is asleep runs on Linux.

## Where do I run this?

One of the things I love about [using Nix with AI]({{< ref "/post/nix-and-ai" >}}) is that I can give an agent the same tools on all my machines.
But Nix doesn't tell an agent where I put my files.

On my Macs alone I had repositories in both `~/Code` and `~/Work`.
Now `~/repos` is itself a Git repository.
It contains a list of repositories and a script called `sync.sh` that clones the missing ones and updates the ones that are on their default branch and have no local changes.
On my main machine I have about a hundred repositories if you include the nested ones.

I ask the agents to leave those checkouts alone.
When they want to change something, they create a [Git worktree]({{< ref "/post/git-worktree" >}}) in `~/repos/worktrees`.
In 2024 I wrote that I liked worktrees because I could have `main` open in one editor window and a feature branch in another.
Now an agent can edit the code on one computer and run the tests on another.

Before starting a job, an agent can run `~/repos/machines.sh` to see how busy the machines are, how much memory is available and whether the MacBooks are plugged in.
Here's what the more detailed `--health` check reported for the Intel Air while I was writing this post:[^air]

```text
load 0.16 (1m, 2 cores)
mem available 0.8 GiB
power AC
slot free
not eligible; start no work here
```

It's hardly doing anything, but it has less than the 2 GiB of available memory I require to start even a small job on it.

There's also a fairly obvious problem with giving all the agents the same table of idle computers.
They can all decide to use the same one.

So the machine itself gets the final say.
My Mac runner defaults to one job slot per 5 GiB of RAM, and I limit the number of browser workers separately.
On a MacBook with 16 GiB of RAM, that's three jobs but only one browser worker.
If two agents both see that the MacBook is free and try to start a browser test, only one gets the slot.

The first pull request in my `repos` repository added a rule to check the power supply before every job, "since Bas may unplug it any time".

It turns out there's one more thing I should probably add to `machines.sh`.

At some point my office started to feel extremely hot, so I grabbed a thermometer.

It was 32 °C in my office.

[^cases]: I summed passed, skipped and expected failures across the Python 3.13 jobs in five successful runs on `main`: [Oct 8](https://github.com/mindroom-ai/mindroom/actions/runs/37859870701), [Nov 20](https://github.com/mindroom-ai/mindroom/actions/runs/44839728856), [Nov 30](https://github.com/mindroom-ai/mindroom/actions/runs/46531682835), [Dec 9](https://github.com/mindroom-ai/mindroom/actions/runs/48433143621) and [Dec 19](https://github.com/mindroom-ai/mindroom/actions/runs/50538413679), 2026. Different inputs to a parametrized test count separately. I didn't add the separate Python 3.14 job.

[^lines]: I used `uvx trueloc count basnijholt --since 2024-11-01 --until 2026-11-20 --json` for the first 24 complete months, then reran it with `--since 2026-11-01 --until 2026-12-19` for the last two bars. This counts additions and deletions in repositories my GitHub account can see, including generated files and repeated changes. Stacked pull requests can count the same commits more than once. November had 6,099,497 lines touched, December 2,479,693 so far. Comparing only the first 18 complete days gives 3,845,124 vs. 2,425,442.

[^times]: GitHub Actions `pytest` workflow, from creation to last update, including queueing and setup. I took the latest 100 successful runs per group as of December 19, 2026, then dropped reruns: 100 pull request runs from November 29 and 30 (cutoff November 30 UTC), 88 from December 17 to 19 (40 with one Python 3.13 shard), and 99 pushes to `main` from December 15 to 19. Two November runs exceeded an hour. The machines, the tests selected and the changes under test all varied.

[^air]: December 19, 2026. I removed the hostname and replaced the column separators with line breaks.

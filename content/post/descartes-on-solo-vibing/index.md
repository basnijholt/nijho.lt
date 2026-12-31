---
title: "Descartes on Solo Vibing a Massive Project"
subtitle: "MindRoom: a vision, no roadmap, and when it's ready for a team"
summary: "I keep wondering how it's possible that I like using something I built mostly alone more than products made by hundreds of engineers. My honest answer is that I never had a roadmap. I just keep improving it, one step at a time. Somehow, René Descartes gets involved."
projects: []
date: "2026-12-29T00:00:00Z"
draft: false
featured: false
image:
  caption: "The title page of Descartes' Discourse on the Method from 1637"
  preview_only: true

authors:
  - admin

tags:
  - mindroom
  - ai
  - agentic-coding
  - software-design

categories:
  - AI
  - Software Development
  - level:intermediate
---

{{% tldr %}}
I have a high-level vision for MindRoom: decentralized AI and human collaboration.
I never had a roadmap.
I just keep improving it, and every time I finish something, I naturally feel what the next step is.
I think that's exactly why it's good.
{{% /tldr %}}

I built [MindRoom]({{< ref "/post/mindroom" >}}), a chat app where people and AI agents work together, mostly by myself.
Evenings, weekends, on planes, in the two hours after the twins go to bed, literally every free minute for 18 months (and full-time at work too for about a year).
Before AI, I think something this size would've needed a large team and probably years of work.
And when I compare it to competing products, built by companies with hundreds of engineers, I like using mine more.
Other people do too (I wrote about that in [MindRoom at IonQ](https://www.nijho.lt/post/mindroom-at-ionq/)).

I honestly don't get how that's possible.
It almost feels like I'm fooling people somehow.
This post is my attempt to figure it out.

{{< toc >}}

## There is no roadmap

People often ask me what's next and what's on the roadmap, and then I have to admit that I don't have one.
I do have a super high-level vision of what MindRoom is: decentralized AI and human collaboration.
Everything follows from that, but I never had a plan for how to get there.
I'm just continuously improving it.
I use MindRoom almost every hour I'm on my computer or my phone, so I intuitively know what's next.
It's whatever I'm struggling with at that moment.

A company with a hundred engineers can't do this.
To coordinate a hundred people, you have to decide upfront where you're going.
You write the roadmap, you split it into quarters, and you hand out the pieces.
That makes sense, because it's the usual way to point that many people in the same direction.
But it means the product is designed before anyone has used it.

I do it the other way around.
I use the thing, something bugs me, I fix it, and the fix shows me the next thing.
After thousands of those steps, I've ended up somewhere I couldn't have planned.

{{< plot name="steps" caption="My merged pull requests in MindRoom and its chat app, added up from February 2 through December 29, 2026. I merged something on 314 of those 331 days. Hover over or tap a day to see its first step. The code only moved to GitHub in January, so anything I merged before that isn't counted." >}}

## I'm the user

MindRoom is how I talk to my agents, how I run my coding sessions, and how I keep track of my life.
So when I notice something that could be better, I usually start working on a fix right away.
Often I just take a screenshot or a screen recording of what annoys me, dictate into the composer, and have a couple of frontier models brainstorm solutions and come back to me with ideas.
A fix usually takes about fifteen minutes of my actual time, not counting the waiting, sometimes even less.

A big product can't do that, and it shouldn't.
Every feature has to work for a million people, survive support, not break an enterprise customer, and fit the plan.
That filter is what lets them serve everyone at once.
But it also filters out the small, precise fixes that make something feel good to use.

By now I'm about 10,000 fixes and changes in, and it's taken me thousands of hours.
That's how you get something that fits one person's hand really well.
A large part of it is just the sheer obsession and focus I've put into this.

## The ticket is the build

In traditional software engineering roles, you find a problem, you file a ticket, someone picks it up, and a few weeks later you get something that's almost what you meant.

I don't file tickets.
I need something, I build it.

What changed is that building it now takes me about as long as filing the ticket used to.
A good ticket means specifying everything: what's wrong, what it should do, the edge cases, how you'll know it works.
That was always the hard part.
The typing afterwards is now close to free, because an agent does it.

So if I specify everything, I've already done the work.
**The ticket is the build.**

## One person, one mental model

In a large team, everybody has their own ideas, and that's a good thing.
But in a traditional software team, those ideas have to be discussed and approved before anyone builds them.
That takes time, and it often ends in a compromise.
Sometimes the product gets better because of that, but not always.

Up to a point, there's a big advantage to working alone: every decision comes from the same mental model.
You don't end up with features that feel like they belong to three different apps, and that consistency is a big part of what makes something pleasant to use.
In MindRoom, agents live in chat rooms and threads just like people, and each thread is an agent's context window.
Talking to one agent, pulling in a few more, or bringing another person into the same conversation all work the same way, and I never had to convince anyone to stick with that model.

## Descartes said this in 1637

I studied philosophy for a couple of months at Leiden University.
Not long, but long enough to run into Descartes, and one idea of his stuck with me.

In Part Two of the [*Discourse on the Method*](https://www.gutenberg.org/ebooks/59) (1637), before the famous "I think, therefore I am", he talks about buildings and cities.
Buildings designed and finished by a single architect, he says, are usually more beautiful and better ordered than ones that many people patched together over the years.
Same for cities: old towns that grew out of villages are a mess of crooked streets, while a town laid out by one engineer on an open plain comes out coherent.
His conclusion is that there's often less perfection in works made of many pieces by many hands than in work done by one person alone.

{{< figure src="discours-1637.jpg" width="380" alt="Title page of the first edition of Descartes' Discours de la méthode, with an engraving of a man digging, printed in Leiden by Ian Maire in 1637." caption="The first edition from 1637. It was printed in Leiden, of all places. Scan: [Gallica / BnF](https://gallica.bnf.fr/ark:/12148/btv1b86069594/f5)." >}}

It's funny to make the same argument about chat software almost 400 years later.
But I find it reassuring.

I think his comparison still holds, with one difference.
His engineer draws up the whole town before anything gets built.
In my experience as a professional software engineer, that almost never works.
I've never seen software get designed on paper first and then end up the way it was designed.
The design always missed something, and you only find out what once you start building.

So I build iteratively.
I design the next piece, agents make the implementation appear, and using it shows me what the design missed.
That's how I'm slowly working towards one unified architecture.
I don't come up with every idea myself, but I do decide what fits.

<figure class="arch" data-label="Animation of the MindRoom backend from February 2 through December 30, 2026.
It grows from 146 to 1,925 files.
File sizes and imports are grouped by week, but the red dots track import loops day by day.
Loose files pile up until October, when more than a hundred of them move into folders.
The number of files that import each other in a loop grows to 183 in late November, and then drops to 6 within two days.
The animation shows 8 files in loops on December 28 and none on December 29 or 30.
On December 30, another 35 loose files move into folders, leaving 187 outside folders.">
<figcaption>Every dot is a file in the MindRoom backend: bigger means more lines of code, and it glows when I change it and slowly fades when I don't.
The circles are folders, and the lines are imports.
File sizes are weekly estimates, and the lines show any imports seen that week.
Red files import each other in a loop, which makes them hard to change separately.
In October, I finally moved more than a hundred of the loose files into folders, and in November I got rid of almost all of the loops.
On December 29, I <a href="https://github.com/mindroom-ai/mindroom/commit/ace0a649363b32e3232ecb104a1c3f65baf7f2bb">got rid of the last eight red dots</a>.
The next day I moved another 35 loose files into folders, <a href="https://github.com/mindroom-ai/mindroom/commit/9b882b44b09fe07ae252ad735500e153501ec87f">first 13</a> and <a href="https://github.com/mindroom-ai/mindroom/commit/2db16ade5286ed44bcd8f66ba492a71f1cafffd7">then 22</a>.</figcaption>
</figure>

## Keeping millions of lines in shape

One person making every decision only works if the codebase doesn't fall apart.
MindRoom is a whole ecosystem by now.
The GitHub organization alone has 44 public repositories.
The main codebase is about 2 million lines of Python, and the chat app is about 1.5 million lines of TypeScript.
About two thirds of that is tests.

If you just keep vibing, the code keeps growing, and so does the technical debt.
So I try to balance new features with refactoring, and I often go back to streamline things.
Most of my pull requests don't add any features.
They fix, simplify, or clean up what's already there.

I'm also pretty merciless about backward compatibility.
I have one simple rule: I don't want anybody's database to break.
But I don't mind changes that you have to sort out in your own config, because I assume AI agents mostly do that for you anyway.

It also helps to keep the code itself simple.
I try to use as little abstraction as I can.
Pure functions.
Simple objects that only hold data, like `dataclass`es.
Very little inheritance.
When I want to change some behavior, I usually change one function, and that's all that changes.

I know the enterprise patterns are valuable.
Layers, interfaces, dependency injection, class hierarchies: in big applications with many authors, they solve real problems.
They let a team change one part without understanding the whole thing, and they let people who never meet rely on each other's code.

I used to skip most of them, because I had nobody to coordinate with.
But over time I've changed my mind, because some of these patterns make it easier for the AI to not shoot itself in the foot.
I still keep the abstraction to a minimum, though.

## My taste changed because of AI

I've preferred this style for a long time, mostly because deep class hierarchies are unpleasant to read.
That was just taste.

Then it turned out agents work really well in code like this.
A pure function is a complete unit: the inputs are right there, the output is right there, and an agent can change it and check it without loading the rest of the program.
A method that's overridden three levels deep is the opposite: to know what it does, you need to know which subclass you're in, and that's somewhere else.

I've also come around to some patterns I used to dislike.
I still avoid inheritance.
But I'm a lot more accepting of defining protocols, of some boilerplate, and of objects with methods instead of plain data passed to functions.
Those make things explicit that used to live only in my head, and an agent can't read my head.

So yes, in the end taste matters.
But my taste also evolved to be better at working with AI.

## What agents actually changed

I didn't out-engineer a hundred people.
I just have a lot of leverage.
Part of it is money: I have a large LLM budget.
Not everybody can afford that, but tokens get cheaper every month.
The other part is MindRoom itself, which lets me work on {{< tooltip text="40 on a good day" >}}dozens of things{{< /tooltip >}} [at the same time]({{< ref "/post/orchestrating-orchestrators" >}}).
I run [mostly autonomous]({{< ref "/post/agentic-coding" >}}) agents all day.
I try to keep them working at all times, the night shift included.
I hardly ever go to bed without at least twenty agents running.
That's how the chart above gets so steep.

Agents build whatever you point them at, fast.
So what matters is knowing what the next step should be.

When you're the actual user, knowing the next step is the easy part.
You just feel it.

## Ready for a team

I started writing this post three months ago, trying to understand how building MindRoom mostly by myself could work at all.
Coming back to it now, both MindRoom and my thinking have changed.

With AI, one person can do exponentially more than before, but there are still limits.
In the beginning, when you're laying the groundwork and figuring out what the thing even is, one person can move much faster.
Once there's a solid base and this many moving parts, a team is much better, and I think MindRoom has reached that point.

The catch is the same one from "the ticket is the build": if I have to tell someone else exactly what to build, I might as well build it myself with AI.
I already have an AI team for that: Astra, Opus, and Neon.
A team of people really beats one person when they share a vision, bring their own ideas, and can build them without waiting for approval.
That's when the whole gets bigger than the sum of its parts.

A big reason I started building MindRoom in the first place was to collaborate with AI effectively, together with other people.
Any user, any AI, any team, any company, working in the same rooms.
So even though I built most of it alone, I do believe there's a lot of value in teamwork.
Getting people and their agents to work as one team is the problem we're working on at [All Purpose](https://allpurpose.com/), and it's the biggest reason I joined.
John Dickerson, our CTO, [calls 2027 the year AI becomes a team sport](https://jpdickerson.com/blog/predictions-for-2027/).

And of course MindRoom isn't completely a solo effort.
Hundreds of people have used it, their feedback shaped a lot of it, and more than a dozen others have contributed code.
My friend Klaus, for example, [made it possible](https://github.com/mindroom-ai/mindroom/pull/4323) to [fall back to another model](https://docs.mindroom.chat/configuration/models/#fallback-models) when one hits its usage limit, and I use that all the time now.
If you want to [join in](https://github.com/mindroom-ai/mindroom), you're very welcome, especially with ideas I wouldn't have come up with myself.

I still wonder how MindRoom got this far.
My best guess is pretty boring.
It's a ton of hard work and an insane amount of AI leverage.
I didn't have a roadmap.
I just kept doing the next thing for 18 months.

<script type="module" src="architecture.js"></script>

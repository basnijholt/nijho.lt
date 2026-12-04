import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";

const LAYERS = [
  ["Compact tool schemas", "Fewer, smaller tool definitions (previous post)", "50% smaller", "/post/designing-functions-for-ai/", "foundation"],
  ["Freeze the system prompt", "Hold the front while warm, send edits as a tail diff", "99% warm hits", "#layer-1-freeze-the-system-prompt", "high"],
  ["Prune on the cache clock", "Drop media in batches, replace old text once cold", "3 busts vs. 20", "#layer-2-prune-on-the-cache-clock", "mid-high"],
  ["Compact while warm", "Fork the warm prefix and keep tool outputs recallable", "64% to 80% cheaper", "#layer-3-compact-while-the-cache-is-still-warm", "mid-low"],
  ["Keep bulk out of the prompt", "Spill big outputs to disk, filter loops in code", "50 KiB cap", "#layer-4-keep-bulk-out-of-the-prompt", "low"],
];

const PREFIX_STEPS = [
  {
    button: "1. Warm next turn",
    title: "Warm next turn, nothing edited",
    caption: "Only the new message is written. Tools, system prompt, and history all hit the warm cache.",
    read: "~99% read from cache", written: "~1% new", hit: 99,
  },
  {
    button: "2. Edit AGENTS.md in place",
    title: "AGENTS.md edited in place",
    caption: "One reply rule changed near the top of AGENTS.md. Tools stayed cached, but all 195 messages behind it were written cold.",
    read: "5.8% read (12,934 tokens)", written: "94.2% written cold (210,982 tokens at 40x read price)",
    hit: 100 * 12934 / (12934 + 210982), cold: true,
  },
  {
    button: "3. Prompt hold + diff",
    title: "Prompt held, edit appended as a diff",
    caption: "The leading system prompt stays unchanged while warm. A compact diff rides after the new user message, and 48 of 48 turns obeyed.",
    read: "98.6% to 99.0% read from cache", written: "~1% tail + diff",
    hit: (98.6 + 99.0) / 2, diff: true,
  },
];

const ICONS = {
  up: "M8 13V3m-4 4 4-4 4 4",
  down: "M8 3v10m-4-4 4 4 4-4",
  arrow: "M3 8h10m-4-4 4 4-4 4",
  pause: "M5.5 3.5v9m5-9v9",
  play: "M5 3.5 12 8l-7 4.5z",
  replay: "M3 7a5 5 0 1 1 1 4m-1-8v4h4",
};

function icon(name) {
  return `<svg class="mrd-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path fill="none" d="${ICONS[name]}"/></svg>`;
}

const css = `
  .mrd-card, .mrd-card * { box-sizing: border-box; }
  .mrd-card {
    --mrd-read: var(--code-str);
    --mrd-cold: light-dark(#ad413a, #ed8b85);
    --mrd-new: light-dark(#2c5fa3, #8db5ee);
    --mrd-neutral: light-dark(#64748b, #94a3b8);
    --mrd-border: color-mix(in srgb, var(--muted) 78%, var(--line));
    container-type: inline-size;
    margin-block: var(--space-lg);
    padding: clamp(12px, 3.3vw, 24px);
    border: 1px solid var(--line);
    border-radius: var(--r);
    background: var(--surface);
    color: var(--text-2);
    font: var(--fs-sm)/1.45 var(--body);
  }
  .mrd-card p { margin: 0; }
  .mrd-title {
    display: block;
    color: var(--text);
    font: 700 clamp(19px, 4.6vw, 26px)/1.15 var(--display);
    letter-spacing: -.025em;
  }
  .mrd-subtitle, .mrd-card .mrd-note { color: var(--muted); font-size: var(--fs-xs); }
  .mrd-card .mrd-subtitle { margin-block-start: var(--space-3xs); }
  .mrd-card .mrd-note {
    margin-block-start: var(--space-sm);
    padding-block-start: var(--space-sm);
    border-block-start: 1px solid var(--line);
  }
  .mrd-card .mrd-icon { display: block; flex: none; width: 1em; height: 1em; fill: none; }
  .mrd-card :is(a, button):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

  .mrd-layers {
    --mrd-node: 28px;
    --mrd-gutter: var(--space-sm);
    position: relative;
    display: grid;
    gap: var(--space-xs);
    margin-block-start: var(--space-md);
  }
  .mrd-layer-row {
    position: relative;
    display: grid;
    grid-template-columns: var(--mrd-node) minmax(0, 1fr);
    gap: var(--mrd-gutter);
    align-items: center;
    --mrd-tone: var(--mrd-read);
  }
  .mrd-layer-row[data-tone="foundation"] { --mrd-tone: var(--mrd-neutral); }
  .mrd-layer-row:is([data-tone="mid-high"], [data-tone="low"]) { --mrd-tone: var(--mrd-new); }
  .mrd-layer-row::before {
    content: "";
    position: absolute;
    inset-block: calc(-1 * var(--space-xs)) 0;
    inset-inline-start: calc((var(--mrd-node) - 2px) / 2);
    width: 2px;
    background: var(--line);
    pointer-events: none;
  }
  .mrd-layer-row:first-child::before { inset-block-start: 50%; }
  .mrd-layer-row:last-child::before { inset-block-end: 50%; }
  .mrd-node { position: relative; width: var(--mrd-node); height: var(--mrd-node); }
  .mrd-node circle { fill: var(--bg); stroke: var(--mrd-tone); stroke-width: 1.5px; }
  [data-tone="foundation"] .mrd-node circle { stroke-dasharray: 3 2; }
  .mrd-node text { fill: var(--mrd-tone); font: 600 13px var(--mono); }
  .mrd-card a.mrd-layer {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto 1em;
    align-items: center;
    gap: var(--space-xs);
    min-width: 0;
    padding: var(--space-xs) var(--space-sm);
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    background: var(--bg);
    color: var(--text);
    text-decoration: none;
    transition: border-color .15s, background-color .15s;
  }
  [data-tone="foundation"] a.mrd-layer { border: 1px dashed var(--mrd-neutral); }
  .mrd-card a.mrd-layer:is(:hover, :focus-visible) { border-color: var(--mrd-tone); background: var(--surface-2); }
  .mrd-layer-name { display: block; font: 700 var(--fs-md)/1.2 var(--display); }
  .mrd-layer-rule { display: block; margin-top: 2px; color: var(--text-2); font-size: var(--fs-xs); }
  .mrd-proof {
    justify-self: start;
    padding: 2px var(--space-xs);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text-2);
    font: 500 var(--fs-2xs)/1.5 var(--mono);
  }
  .mrd-layer .mrd-icon { justify-self: end; color: var(--muted); transition: transform .15s; }
  .mrd-layer:is(:hover, :focus-visible) .mrd-icon { color: var(--mrd-tone); transform: translateX(2px); }
  @container (width < 470px) {
    .mrd-layers { --mrd-gutter: var(--space-xs); }
    .mrd-card a.mrd-layer { grid-template-columns: minmax(0, 1fr) 1em; }
    .mrd-layer .mrd-icon { grid-area: 1 / 2; }
    .mrd-proof { grid-row: 2; }
  }

  .mrd-toolbar, .mrd-steps, .mrd-controls, .mrd-legend, .mrd-counts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3xs) var(--space-xs);
  }
  .mrd-toolbar { justify-content: space-between; margin-block: var(--space-md) var(--space-sm); }
  .mrd-controls { margin-inline-start: auto; }
  .mrd-toolbar button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-3xs);
    min-height: 32px;
    padding: var(--space-3xs) var(--space-xs);
    border: 1px solid var(--mrd-border);
    border-radius: var(--r-sm);
    background: var(--bg);
    color: var(--text-2);
    font: 500 var(--fs-2xs)/1.2 var(--body);
    cursor: pointer;
    transition: border-color .15s, background-color .15s;
  }
  .mrd-steps button { border-radius: 999px; }
  .mrd-toolbar button:hover { border-color: var(--accent); color: var(--text); }
  .mrd-steps button[aria-current="step"] { border-color: var(--accent); background: var(--accent-soft); color: var(--text); }
  .mrd-controls [data-action="toggle"] { min-width: 66px; }
  .mrd-legend { gap: var(--space-3xs) var(--space-sm); margin-block-end: var(--space-xs); font-size: var(--fs-2xs); }
  .mrd-key { display: inline-flex; align-items: center; gap: var(--space-3xs); }
  .mrd-key::before { content: ""; flex: none; width: 9px; height: 9px; border-radius: 2px; background: currentColor; }
  .mrd-read { color: var(--mrd-read); }
  .mrd-cold { color: var(--mrd-cold); }
  .mrd-new { color: var(--mrd-new); }
  .mrd-disk { color: var(--muted); }
  .mrd-key.mrd-disk::before { background: none; border: 1px dashed currentColor; }
  .mrd-chart {
    padding: var(--space-sm);
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    background: var(--bg);
  }
  .mrd-stream-labels {
    display: grid;
    align-items: end;
    margin-block-end: var(--space-xs);
    color: var(--text-2);
    text-align: center;
    font-size: var(--fs-2xs);
    line-height: 1.15;
    font-weight: 600;
  }
  .mrd-stream-labels span { min-width: 0; }
  .mrd-stream { position: relative; padding-top: 27px; }
  .mrd-stream svg { display: block; width: 100%; height: 26px; overflow: hidden; border-radius: 4px; }
  .mrd-stream rect, .mrd-meter rect, .mrd-bar rect { fill: currentColor; }
  .mrd-marker {
    position: absolute;
    inset-block: 0 9px;
    inset-inline-start: var(--mrd-position);
    width: 0;
    border-inline-start: 1px solid currentColor;
    color: var(--mrd-read);
  }
  .mrd-marker::after {
    content: "";
    position: absolute;
    inset: auto auto 0 -4px;
    width: 7px;
    height: 7px;
    border: 1px solid var(--bg);
    border-radius: 50%;
    background: currentColor;
  }
  .mrd-marker[data-cold="true"] { color: var(--mrd-cold); }
  .mrd-marker span {
    position: absolute;
    inset-inline-start: -1px;
    transform: translateX(-50%);
    white-space: nowrap;
    padding: 1px var(--space-2xs);
    border: 1px solid currentColor;
    border-radius: var(--r-sm);
    background: var(--bg);
    font: 500 var(--fs-2xs)/1.4 var(--mono);
  }
  .mrd-stream-ends {
    display: flex;
    justify-content: space-between;
    margin-block-start: var(--space-3xs);
    color: var(--muted);
    font: var(--fs-2xs)/1.4 var(--mono);
  }
  .mrd-tail { display: flex; width: var(--mrd-tail-width); text-align: center; }
  .mrd-tail span { flex: 1; }
  .mrd-meter line { stroke: var(--bg); vector-effect: non-scaling-stroke; }
  .mrd-meter { display: block; width: 100%; height: 7px; margin-block: var(--space-sm) var(--space-xs); border-radius: 999px; overflow: hidden; }
  .mrd-results { display: grid; grid-template-columns: minmax(0, 1fr); }
  .mrd-result { grid-area: 1 / 1; visibility: hidden; }
  .mrd-result.is-current { visibility: visible; }
  .mrd-counts { margin-block-end: var(--space-xs); font: 500 var(--fs-2xs)/1.5 var(--mono); }
  .mrd-result-title { color: var(--text); font: 700 var(--fs-md)/1.25 var(--display); }
  .mrd-card .mrd-result p { margin-block-start: var(--space-3xs); }

  .mrd-chart[data-scenes] .mrd-result {
    display: grid;
    grid-area: 1 / 1 / span 5;
    grid-template-rows: subgrid;
    align-items: start;
  }
  .mrd-prompt { display: flex; flex-direction: column; align-self: stretch; }
  .mrd-prompt .mrd-bar { margin-block-start: auto; }
  .mrd-panel-label { display: block; font: 600 var(--fs-2xs)/1.3 var(--body); color: var(--muted); }
  .mrd-bar { display: block; width: 100%; }
  .mrd-segment-labels { margin-block: var(--space-3xs) var(--space-xs); }
  .mrd-extras { padding-block-start: var(--space-xs); }
  .mrd-pills { display: flex; flex-wrap: wrap; gap: var(--space-3xs); margin-block-start: var(--space-3xs); }
  .mrd-pill {
    padding: 2px var(--space-2xs);
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    background: var(--surface);
    font-size: var(--fs-2xs);
  }
  .mrd-storage {
    padding: var(--space-2xs) var(--space-xs);
    border: 1px dashed var(--mrd-neutral);
    border-radius: var(--r-sm);
    background: var(--surface);
    font-size: var(--fs-xs);
  }
  .mrd-recall {
    display: grid;
    grid-template-columns: var(--mrd-return) minmax(0, 1fr);
    position: relative;
    align-items: center;
    padding-block: 3px;
  }
  .mrd-recall .mrd-icon { position: absolute; inset-inline-start: var(--mrd-return); transform: translateX(-50%); }
  .mrd-recall code {
    grid-column: 2;
    justify-self: start;
    margin-inline-start: var(--space-sm);
    padding: 1px var(--space-3xs);
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    background: var(--surface);
    color: inherit;
    font: var(--fs-2xs)/1.3 var(--mono);
    overflow-wrap: anywhere;
  }

  .mrd-compare {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-xs) var(--space-sm);
    margin-block-start: var(--space-md);
  }
  .mrd-compare-card { display: grid; grid-row: span 4; grid-template-rows: subgrid; }
  .mrd-compare-header { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-3xs) var(--space-xs); }
  .mrd-compare-header .mrd-pill { font-weight: 600; }
  .mrd-raw-box { border-style: solid; }
  .mrd-compare-arrow {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: var(--space-3xs);
    margin-block-start: var(--space-3xs);
    font-weight: 600;
    font-size: var(--fs-2xs);
  }
  .mrd-turns { display: grid; gap: var(--space-2xs); }
  .mrd-turn {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    align-items: center;
    gap: var(--space-xs);
    color: var(--muted);
    font: var(--fs-2xs)/1.4 var(--mono);
  }
  .mrd-card .mrd-compare-caption { font-size: var(--fs-xs); }
  @container (width < 560px) {
    .mrd-compare { grid-template-columns: minmax(0, 1fr); gap: var(--space-sm); }
    .mrd-compare-card { grid-row: auto; grid-template-rows: auto; gap: var(--space-xs); }
  }
  @media (prefers-reduced-motion: reduce) {
    .mrd-card *, .mrd-card *::before, .mrd-card *::after { transition: none; }
  }
`;

function cardHeader(title, subtitle) {
  return `<strong class="mrd-title">${title}</strong><p class="mrd-subtitle">${subtitle}</p>`;
}

function mountLayers(root) {
  root.html(`
    ${cardHeader("Four layers of context management", "Four runtime decisions on top of compact tool schemas")}
    <div class="mrd-layers"></div>
    <p class="mrd-note">Click any layer to jump straight to it. Layers 1 through 3 follow one rule: respect the prefix and the cache clock.</p>
  `);
  const rows = root.select(".mrd-layers").selectAll("div").data(LAYERS).join("div")
    .attr("class", "mrd-layer-row").attr("data-tone", (d) => d[4]);
  const nodes = rows.append("svg").attr("class", "mrd-node").attr("viewBox", "0 0 28 28").attr("aria-hidden", "true");
  nodes.append("circle").attr("cx", 14).attr("cy", 14).attr("r", 12.5);
  nodes.append("text").attr("x", 14).attr("y", 14).attr("text-anchor", "middle")
    .attr("dominant-baseline", "central").text((_, i) => i);
  const links = rows.append("a").attr("class", "mrd-layer").attr("href", (d) => d[3])
    .html(`<span><span class="mrd-layer-name"></span><span class="mrd-layer-rule"></span></span><span class="mrd-proof"></span>${icon("arrow")}`);
  links.insert("span", ":first-child").attr("class", "sr-only").text((_, i) => `Layer ${i}: `);
  links.select(".mrd-layer-name").text((d) => d[0]);
  links.select(".mrd-layer-rule").text((d) => d[1]);
  links.select(".mrd-proof").text((d) => d[2]);
}

// Stream widths are schematic; the separate meter uses the actual cache share.
const BOUNDARIES = [0, 140, 430, 770, 1000];
const [, system, history, tail, end] = BOUNDARIES;
const EDIT = system + 40;
const DIFF = (tail + end) / 2;
const GAP = 6;
function keyHtml(items, classes = "") {
  return `<div class="mrd-legend ${classes}">${items.map(([tone, label]) => `<span class="mrd-key mrd-${tone}">${label}</span>`).join("")}</div>`;
}

function drawPrefix(chart) {
  chart.html(`
    <div class="mrd-stream-labels" aria-hidden="true"></div>
    <div class="mrd-stream" aria-hidden="true"><div class="mrd-marker"><span></span></div></div>
    <div class="mrd-stream-ends" aria-hidden="true"><span>First byte</span><span class="mrd-tail"><span>New</span><span class="mrd-diff-label" hidden>Diff</span></span></div>
    <svg class="mrd-meter" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"></svg>
  `);
  const marker = chart.select(".mrd-marker");
  chart.select(".mrd-tail").style("--mrd-tail-width", `${100 * (end - tail) / end}%`);
  const diffLabel = chart.select(".mrd-diff-label");
  const bounds = d3.pairs(BOUNDARIES);
  chart.select(".mrd-stream-labels").style("grid-template-columns", bounds.map(([a, b]) => `minmax(0, ${b - a}fr)`).join(" "))
    .selectAll("span").data(["Tools", "System prompt", "Conversation", "Tail"]).join("span").text((d) => d);
  const stream = chart.select(".mrd-stream").append("svg").attr("viewBox", `0 0 ${end} 20`).attr("preserveAspectRatio", "none");
  function strips(data, tone) {
    return stream.append("g").selectAll("rect").data(data).join("rect")
      .attr("class", tone).attr("x", ([a]) => a).attr("width", ([a, b]) => b - a).attr("height", 20);
  }
  strips(bounds.slice(0, 3).map(([a, b]) => [a, b - GAP]), "mrd-read");
  const freshTail = strips([[tail, end]], "mrd-new");
  const diff = strips([[DIFF + GAP, end]], "mrd-new");
  const cold = strips([[EDIT, history - GAP], [history, tail - GAP], [tail, end]], "mrd-cold");
  const meter = chart.select(".mrd-meter");
  const meterFill = (tone) => meter.append("rect").attr("class", tone).attr("height", 4).attr("width", 100);
  meterFill("mrd-new");
  const coldShare = meterFill("mrd-cold");
  const hitShare = meterFill("mrd-read");
  const seam = meter.append("line").attr("y2", 4);

  return (step, change) => {
    marker.attr("data-cold", Boolean(step.cold)).select("span").text(step.cold ? "1-line edit" : "Prefix match");
    change(marker).style("--mrd-position", `${100 * (step.cold ? EDIT : tail) / end}%`);
    diffLabel.property("hidden", !step.diff);
    change(cold).attr("opacity", step.cold ? 1 : 0);
    change(freshTail).attr("width", (step.diff ? DIFF : end) - tail);
    change(diff).attr("opacity", step.diff ? 1 : 0);
    change(coldShare).attr("opacity", step.cold ? 1 : 0);
    change(hitShare).attr("width", step.hit);
    change(seam).attr("x1", step.hit).attr("x2", step.hit);
  };
}

function mountPlayback(root, { title, subtitle, legend, note, steps, interval, draw, scene }) {
  root.html(`
    ${cardHeader(title, subtitle)}
    <div class="mrd-toolbar">
      <div class="mrd-steps" role="group" aria-label="Cache scenarios"></div>
      <div class="mrd-controls" role="group" aria-label="Playback">
        <button type="button" data-action="toggle"></button>
        <button type="button" data-action="replay">${icon("replay")}Replay</button>
      </div>
    </div>
    ${keyHtml(legend)}
    <div class="mrd-chart"></div>
    <p class="mrd-note">${note}</p>
    <div class="sr-only" role="status"></div>
  `);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const toggle = root.select('[data-action="toggle"]');
  const status = root.select('[role="status"]');
  const stepButtons = root.select(".mrd-steps").selectAll("button").data(steps).join("button")
    .attr("type", "button").attr("data-step", (_, i) => i).text((d) => d.button);
  const chart = root.select(".mrd-chart").attr("data-scenes", scene ? "" : null);
  const update = draw?.(chart);
  const panels = chart.append("div").attr("class", "mrd-results").selectAll(".mrd-result")
    .data(steps).join("div").attr("class", "mrd-result");
  if (scene) panels.each(function (step) { scene(d3.select(this), step); });
  const counts = panels.append("div").attr("class", "mrd-counts");
  counts.append("span").attr("class", "mrd-read").text((d) => d.read);
  counts.append("span").attr("class", (d) => d.cold ? "mrd-cold" : "mrd-new").text((d) => d.written);
  const detail = panels.append("div");
  detail.append("strong").attr("class", "mrd-result-title").text((d) => d.title ?? d.button);
  detail.append("p").text((d) => d.caption);

  let index = 0;
  let playing = !motion.matches;
  let inView = false;
  let timer;

  function render(next, animate = true, announce = false) {
    index = next;
    const step = steps[index];
    const change = (selection) => {
      selection.interrupt();
      return animate && !motion.matches ? selection.transition().duration(450).ease(d3.easeCubicOut) : selection;
    };
    stepButtons.attr("aria-current", (_, i) => i === index ? "step" : null);
    panels.classed("is-current", (_, i) => i === index).attr("aria-hidden", (_, i) => i !== index);
    update?.(step, change);
    if (scene && animate && !motion.matches) {
      const bars = panels.filter((_, i) => i === index).selectAll(".mrd-bar, .mrd-meter");
      bars.interrupt().attr("opacity", 0.25);
      change(bars).attr("opacity", 1);
    } else if (scene) {
      panels.selectAll(".mrd-bar, .mrd-meter").interrupt().attr("opacity", 1);
    }
    if (announce) status.text(`${step.title ?? step.button}. ${step.read}. ${step.written}. ${step.caption}`);
  }

  function schedule() {
    clearTimeout(timer);
    if (!playing || !inView || document.hidden) return;
    timer = setTimeout(() => {
      render((index + 1) % steps.length);
      schedule();
    }, interval);
  }

  function setPlaying(value) {
    playing = value;
    toggle.html(playing ? `${icon("pause")}Pause` : `${icon("play")}Play`);
    schedule();
  }

  root.select(".mrd-toolbar").on("click", (event) => {
    const button = event.target.closest("button");
    if (button?.dataset.action === "toggle") {
      setPlaying(!playing);
    } else if (button?.dataset.action === "replay") {
      render(0, true, true);
      setPlaying(!motion.matches);
    } else if (button?.dataset.step !== undefined) {
      setPlaying(false);
      render(Number(button.dataset.step), true, true);
    }
  });
  motion.addEventListener("change", () => {
    if (motion.matches) {
      setPlaying(false);
      render(index, false);
    }
  });
  document.addEventListener("visibilitychange", schedule);
  new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= 0.1;
    schedule();
  }, { threshold: 0.1 }).observe(root.node());
  render(0, false);
  setPlaying(playing);
}

function mountPrefix(root) {
  mountPlayback(root, {
    title: "A prompt cache matches from the front",
    subtitle: "Everything after the first changed byte is paid for again",
    legend: [["read", "Read from cache"], ["cold", "Written again (cold)"], ["new", "New this turn"]],
    note: "Schematic byte stream. Step 2 shows one 15-second production trace (12,934 read, 210,982 written). Step 3 shows a separate live Opus hold test across 15 edits.",
    steps: PREFIX_STEPS,
    interval: 3800,
    draw: drawPrefix,
  });
}

const COMPACTION_STEPS = [
  {
    button: "1. Detached summary",
    prompt: [["cold", 39, "Summary prompt"], ["cold", 61, "Copied transcript"]],
    extras: [["disk", "Thinking traces: dropped"], ["cold", "Exact tool outputs: lost after fold"]],
    meter: [["cold", 100]],
    read: "0% cache reuse", written: "100% cold input", cold: true,
    caption: "The transcript is copied into a fresh summary request. Cheap once a cache is already cold, but wasteful while warm, and hidden thinking traces are lost.",
  },
  {
    button: "2. Warm-cache fork",
    prompt: [["read", 15, "Tools"], ["read", 24, "System"], ["read", 56, "Conversation"], ["new", 5, "Handoff"]],
    extras: [["read", "Thinking traces: replayed where supported"], ["new", "Same prefix, byte for byte"]],
    meter: [["read", 95], ["new", 5]],
    read: "90% to 99.99% read from cache", written: "64% to 80% cheaper input",
    caption: "Forking the live prefix reuses the warm cache and replayable thinking traces. If the model tries a tool call, MindRoom falls back to detached mode.",
  },
  {
    button: "3. Summary + exact recall",
    prompt: [["read", 17, "Tools + System"], ["new", 16, "Summary + tool_call_id tags"], ["new", 15, "Next turn + recalled lines"]],
    archived: true,
    meter: [["read", 17], ["new", 31]],
    read: "8/8 target rows recalled (vs. 4/8)", written: "-80% redundant re-fetches",
    caption: "Summaries cite exact tool_call_id handles. On follow-up questions, the agent pulls verbatim archived lines instead of guessing or re-running commands.",
  },
];

function drawBar(root, segments, height, className = "mrd-bar", gap = 0.7) {
  const ends = d3.cumsum(segments, ([, width]) => width);
  const bar = root.append("svg").attr("class", className).attr("viewBox", `0 0 100 ${height}`)
    .attr("height", height).attr("preserveAspectRatio", "none").attr("aria-hidden", "true");
  bar.selectAll("rect").data(segments).join("rect").attr("class", ([tone]) => `mrd-${tone}`)
    .attr("x", (_, i) => ends[i - 1] ?? 0).attr("width", ([, width], i) => width - (i < segments.length - 1 ? gap : 0))
    .attr("height", height);
}

function drawCompaction(panel, step) {
  const model = panel.append("div").attr("class", "mrd-prompt").html(`
    <strong class="mrd-panel-label">Model sees</strong>
    ${keyHtml(step.prompt.map(([tone, , label]) => [tone, label]), "mrd-segment-labels")}
  `);
  drawBar(model, step.prompt, 26);
  if (step.archived) {
    // Point back into the middle of the last prompt segment, wherever the bar ends on resize.
    const returnAt = d3.sum(step.prompt, ([, width]) => width) - step.prompt.at(-1)[1] / 2;
    panel.append("div").html(`
      <div class="mrd-recall mrd-new" style="--mrd-return: ${returnAt}%">${icon("up")}<code>read_tool_output(id)</code></div>
      <div class="mrd-storage"><strong class="mrd-panel-label">Archived on disk</strong>Archived inline tool outputs</div>
    `);
  } else {
    panel.append("div").attr("class", "mrd-extras").html(`
      <strong class="mrd-panel-label">Harness storage / extras</strong>
      <div class="mrd-pills">${step.extras.map(([tone, label]) => `<span class="mrd-pill mrd-${tone}">${label}</span>`).join("")}</div>
    `);
  }
  drawBar(panel, step.meter, 7, "mrd-meter", 0.35);
}

function mountCompaction(root) {
  mountPlayback(root, {
    title: "How compaction hits the cache, and keeps exact detail",
    subtitle: "Detached summaries pay cold, warm forks reuse the prefix, and saved IDs keep exact lines recallable",
    legend: [["read", "Read from cache"], ["cold", "Written cold"], ["new", "Handoff / recalled line"], ["disk", "Stored on disk"]],
    note: "Warm-fork savings come from 4 model/provider setups. Exact recall comes from an unprompted 4-model A/B eval (4 trials and 8 target rows per arm) after PR #4720.",
    steps: COMPACTION_STEPS,
    interval: 4200,
    scene: drawCompaction,
  });
}

const BULK_PATHS = [
  {
    title: "Direct tool loop", badge: "Compounds every turn", tone: "cold",
    storage: "Raw output joins history", data: "80 KB log or API dump per turn", action: "Carry forward",
    key: [["read", "Prefix"], ["cold", "Raw 80 KB log / API dump"], ["new", "Next step"]],
    caption: "Paid on the first write, re-read on every later step, and eats context headroom.",
  },
  {
    title: "Spill + Code Mode", badge: "Bulk stays off-context", tone: "read",
    storage: "Disk spill (>50 KiB) / Python sandbox", data: "5 API pages or 80 KB log", action: "Filter or preview",
    key: [["read", "Prefix"], ["new", "10-line summary + path"]],
    caption: "Raw data stays on disk or in sandbox memory. Only the summary enters history.",
  },
];

function mountBulk(root) {
  root.html(`
    ${cardHeader("Keep bulk out before it enters history", "Raw tool output compounds on every later turn, while spilling and Code Mode keep only the answer")}
    <div class="mrd-compare"></div>
    <p class="mrd-note">Caching discounts repeated reads of bulky history, but never removes the first write, ongoing read fees, or lost context window.</p>
  `);
  const cards = root.select(".mrd-compare").selectAll("div").data(BULK_PATHS).join("div")
    .attr("class", "mrd-chart mrd-compare-card").html((d, i) => `
      <div class="mrd-compare-header">
        <strong class="mrd-result-title">${d.title}</strong><span class="mrd-pill mrd-${d.tone}">${d.badge}</span>
      </div>
      <div>
        <div class="mrd-storage ${i === 0 ? "mrd-raw-box" : ""}"><strong class="mrd-panel-label">${d.storage}</strong>${d.data}</div>
        <div class="mrd-compare-arrow mrd-${i === 0 ? "cold" : "new"}">${icon("down")}${d.action}</div>
      </div>
      <div><div class="mrd-turns"></div>${keyHtml(d.key, "mrd-segment-labels")}</div>
      <p class="mrd-compare-caption">${d.caption}</p>
    `);
  cards.each(function (_, i) {
    const direct = i === 0;
    d3.select(this).select(".mrd-turns").selectAll(".mrd-turn").data([1, 2, 3]).join("div")
      .attr("class", "mrd-turn").append("span").text((turn) => `Turn ${turn}`).append("span").attr("class", "sr-only")
      .text((turn) => direct ? `: prefix, ${turn} raw output ${turn === 1 ? "block" : "blocks"}, next step.` : ": prefix and 10-line summary with path.");
    d3.select(this).selectAll(".mrd-turn").each(function (turn) {
      const segments = direct ? [["read", 18], ...Array.from({ length: turn }, () => ["cold", 23]), ["new", 7]] : [["read", 18], ["new", 4]];
      drawBar(d3.select(this), segments, 14);
    });
  });
}

const widgets = {
  ".mr-context-layers": mountLayers,
  ".mr-prefix-cache": mountPrefix,
  ".mr-compaction-flow": mountCompaction,
  ".mr-bulk-filter": mountBulk,
};
if (document.querySelector(Object.keys(widgets).join(", "))) {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  for (const [selector, mount] of Object.entries(widgets)) {
    d3.selectAll(selector).classed("mrd-card", true).each(function () { mount(d3.select(this)); });
  }
}

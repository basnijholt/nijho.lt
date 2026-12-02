import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";

const LAYERS = [
  ["Compact tool schemas", "Fewer, smaller tool definitions (previous post)", "50% smaller", "/post/designing-functions-for-ai/", "foundation"],
  ["Freeze the system prompt", "While the cache is warm, send edits as a diff", "99% on 1-line edits", "#layer-1-freeze-the-system-prompt", "high"],
  ["Prune on the cache clock", "Trim old tool output in batches, or once cold", "At 11, keep 2", "#layer-2-prune-on-the-cache-clock", "mid-high"],
  ["Compact while warm", "Summarize history before the cache expires", "64% to 80% cheaper", "#layer-3-compact-while-the-cache-is-still-warm", "mid-low"],
  ["Keep bulk out of the prompt", "Big outputs go to files, loops run in code", "31% smaller schemas", "#layer-4-keep-bulk-out-of-the-prompt", "low"],
];

const STEPS = [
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
    read: "5.8% read (12,934 tokens)", written: "94.2% written cold (210,982 tokens)",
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
    --mrd-foundation: light-dark(#566477, #a5b2c2);
    --mrd-high: light-dark(#a83e2d, #f39476);
    --mrd-mid-high: light-dark(#885319, #d9aa73);
    --mrd-mid-low: light-dark(#626527, #b3ba80);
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
    display: grid;
    grid-template-columns: var(--mrd-node) minmax(0, 1fr);
    gap: var(--mrd-gutter);
    align-items: center;
    --mrd-tone: var(--mrd-read);
  }
  .mrd-layer-row[data-tone="foundation"] { --mrd-tone: var(--mrd-foundation); }
  .mrd-layer-row[data-tone="high"] { --mrd-tone: var(--mrd-high); }
  .mrd-layer-row[data-tone="mid-high"] { --mrd-tone: var(--mrd-mid-high); }
  .mrd-layer-row[data-tone="mid-low"] { --mrd-tone: var(--mrd-mid-low); }
  .mrd-edge {
    grid-column: 2;
    font: 600 var(--fs-xs)/1.4 var(--mono);
    color: var(--mrd-read);
  }
  .mrd-layer-row:first-child .mrd-edge { color: var(--mrd-high); }
  .mrd-rail { position: absolute; inset: 0 auto 0 0; width: var(--mrd-node); height: 100%; pointer-events: none; }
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
  [data-tone="foundation"] a.mrd-layer { border: 1px dashed var(--mrd-foundation); }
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
  .mrd-key::before { content: ""; width: 9px; height: 9px; border-radius: 2px; background: currentColor; }
  .mrd-read { color: var(--mrd-read); }
  .mrd-cold { color: var(--mrd-cold); }
  .mrd-new { color: var(--mrd-new); }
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
  .mrd-stream rect, .mrd-meter rect { fill: currentColor; }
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
  .mrd-result p { margin-block-start: var(--space-3xs); }
  @media (prefers-reduced-motion: reduce) {
    .mrd-card *, .mrd-card *::before, .mrd-card *::after { transition: none; }
  }
`;

function mountLayers(root, index) {
  const railId = `mrd-cost-${index}`;
  root.html(`
    <strong class="mrd-title">Four layers of context management</strong>
    <p class="mrd-subtitle">How each layer protects the cache, from highest to lowest rewrite cost</p>
    <div class="mrd-layers"><div class="mrd-layer-row"><span class="mrd-edge">Start of prompt: changes here cost the most</span></div></div>
    <p class="mrd-note">The closer a change sits to byte zero, the more cached history it invalidates.</p>
  `);
  const list = root.select(".mrd-layers");
  const rail = list.append("svg").attr("class", "mrd-rail").attr("aria-hidden", "true");
  const gradient = rail.append("defs").append("linearGradient")
    .attr("id", railId).attr("x2", "0%").attr("y2", "100%");
  gradient.selectAll("stop").data(["high", "mid-high", "mid-low", "read"]).join("stop")
    .attr("offset", (_, i, stops) => i / (stops.length - 1))
    .attr("stop-color", (tone) => `var(--mrd-${tone})`);
  rail.append("rect").attr("x", 13).attr("width", 2).attr("height", "100%").attr("rx", 1)
    .attr("fill", `url(#${railId})`);

  const rows = list.selectAll(".mrd-layer-entry").data(LAYERS).join("div")
    .attr("class", "mrd-layer-row mrd-layer-entry").attr("data-tone", (d) => d[4]);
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
  list.append("div").attr("class", "mrd-layer-row").append("span").attr("class", "mrd-edge")
    .text("End of prompt: changes here cost the least");
}

// Stream widths are schematic; the separate meter uses the actual cache share.
const BOUNDARIES = [0, 140, 430, 770, 1000];
const [, system, history, tail, end] = BOUNDARIES;
const EDIT = system + 40;
const DIFF = (tail + end) / 2;
const GAP = 6;
const ADVANCE_MS = 3800;

function mountPrefix(root) {
  root.html(`
    <strong class="mrd-title">A prompt cache matches from the front</strong>
    <p class="mrd-subtitle">Everything after the first changed byte is paid for again</p>
    <div class="mrd-toolbar">
      <div class="mrd-steps" role="group" aria-label="Cache scenarios"></div>
      <div class="mrd-controls" role="group" aria-label="Playback">
        <button type="button" data-action="toggle"></button>
        <button type="button" data-action="replay">${icon("replay")}Replay</button>
      </div>
    </div>
    <div class="mrd-legend">
      <span class="mrd-key mrd-read">Read from cache</span>
      <span class="mrd-key mrd-cold">Written again (cold)</span>
      <span class="mrd-key mrd-new">New this turn</span>
    </div>
    <div class="mrd-chart">
      <div class="mrd-stream-labels" aria-hidden="true"></div>
      <div class="mrd-stream" aria-hidden="true"><div class="mrd-marker"><span></span></div></div>
      <div class="mrd-stream-ends" aria-hidden="true"><span>First byte</span><span class="mrd-tail"><span>New</span><span class="mrd-diff-label" hidden>Diff</span></span></div>
      <svg class="mrd-meter" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"></svg>
      <div class="mrd-results"></div>
    </div>
    <p class="mrd-note">Schematic byte stream. Step 2 shows the 15-second trace (12,934 read, 210,982 written). Step 3 shows the live Opus hold test across 15 edits.</p>
    <div class="sr-only" role="status"></div>
  `);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const toggle = root.select('[data-action="toggle"]');
  const marker = root.select(".mrd-marker");
  root.select(".mrd-tail").style("--mrd-tail-width", `${100 * (end - tail) / end}%`);
  const diffLabel = root.select(".mrd-diff-label");
  const status = root.select('[role="status"]');
  const stepButtons = root.select(".mrd-steps").selectAll("button").data(STEPS).join("button")
    .attr("type", "button").attr("data-step", (_, i) => i).text((d) => d.button);
  const panels = root.select(".mrd-results").selectAll("div").data(STEPS).join("div").attr("class", "mrd-result")
    .html('<div class="mrd-counts"><span class="mrd-read"></span><span></span></div><strong class="mrd-result-title"></strong><p></p>');
  panels.select(".mrd-read").text((d) => d.read);
  panels.select(".mrd-counts span:last-child").attr("class", (d) => d.cold ? "mrd-cold" : "mrd-new").text((d) => d.written);
  panels.select(".mrd-result-title").text((d) => d.title);
  panels.select("p").text((d) => d.caption);

  const bounds = d3.pairs(BOUNDARIES);
  root.select(".mrd-stream-labels").style("grid-template-columns", bounds.map(([a, b]) => `minmax(0, ${b - a}fr)`).join(" "))
    .selectAll("span").data(["Tools", "System prompt", "Conversation", "Tail"]).join("span").text((d) => d);
  const stream = root.select(".mrd-stream").append("svg").attr("viewBox", `0 0 ${end} 20`).attr("preserveAspectRatio", "none");
  function strips(data, tone) {
    return stream.append("g").selectAll("rect").data(data).join("rect")
      .attr("class", tone).attr("x", ([a]) => a).attr("width", ([a, b]) => b - a).attr("height", 20);
  }
  strips(bounds.slice(0, 3).map(([a, b]) => [a, b - GAP]), "mrd-read");
  const freshTail = strips([[tail, end]], "mrd-new");
  const diff = strips([[DIFF + GAP, end]], "mrd-new");
  const cold = strips([[EDIT, history - GAP], [history, tail - GAP], [tail, end]], "mrd-cold");
  const meter = root.select(".mrd-meter");
  const meterFill = (tone) => meter.append("rect").attr("class", tone).attr("height", 4).attr("width", 100);
  meterFill("mrd-new");
  const coldShare = meterFill("mrd-cold");
  const hitShare = meterFill("mrd-read");
  const seam = meter.append("line").attr("y2", 4);

  let index = 0;
  let playing = !motion.matches;
  let inView = false;
  let timer;

  function render(next, animate = true) {
    index = next;
    const step = STEPS[index];
    const change = (selection) => {
      selection.interrupt();
      return animate && !motion.matches ? selection.transition().duration(450).ease(d3.easeCubicOut) : selection;
    };
    stepButtons.attr("aria-current", (_, i) => i === index ? "step" : null);
    panels.classed("is-current", (_, i) => i === index);
    marker.attr("data-cold", Boolean(step.cold)).select("span").text(step.cold ? "1-line edit" : "Prefix match");
    change(marker).style("--mrd-position", `${100 * (step.cold ? EDIT : tail) / end}%`);
    diffLabel.property("hidden", !step.diff);
    change(cold).attr("opacity", step.cold ? 1 : 0);
    change(freshTail).attr("width", (step.diff ? DIFF : end) - tail);
    change(diff).attr("opacity", step.diff ? 1 : 0);
    change(coldShare).attr("opacity", step.cold ? 1 : 0);
    change(hitShare).attr("width", step.hit);
    change(seam).attr("x1", step.hit).attr("x2", step.hit);
  }

  function schedule() {
    clearTimeout(timer);
    if (!playing || !inView || document.hidden) return;
    timer = setTimeout(() => {
      render((index + 1) % STEPS.length);
      schedule();
    }, ADVANCE_MS);
  }

  function setPlaying(value) {
    playing = value;
    toggle.html(playing ? `${icon("pause")}Pause` : `${icon("play")}Play`);
    schedule();
  }

  root.on("click", (event) => {
    const button = event.target.closest("button");
    if (button?.dataset.action === "toggle") {
      setPlaying(!playing);
    } else if (button?.dataset.action === "replay") {
      render(0);
      setPlaying(true);
    } else {
      setPlaying(false);
      if (button?.dataset.step !== undefined) {
        render(Number(button.dataset.step));
        const { title, read, written, caption } = STEPS[index];
        status.text(`${title}. ${read}. ${written}. ${caption}`);
      }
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

if (document.querySelector(".mr-context-layers, .mr-prefix-cache")) {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  d3.selectAll(".mr-context-layers").classed("mrd-card", true).each(function (_, index) {
    mountLayers(d3.select(this), index);
  });
  d3.selectAll(".mr-prefix-cache").classed("mrd-card", true).each(function () {
    mountPrefix(d3.select(this));
  });
}

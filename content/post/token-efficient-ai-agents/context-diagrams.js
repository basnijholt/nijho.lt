import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";

const LAYERS = [
  ["Compact tool schemas", "Fewer, smaller tool definitions (previous post)", "50% smaller", "/post/designing-functions-for-ai/", "foundation"],
  ["Freeze the system prompt", "Hold the front while warm, send edits as a tail diff", "99% warm hits", "#layer-1-freeze-the-system-prompt", "high"],
  ["Prune on the cache clock", "Drop media in batches, replace old text once cold", "3 busts vs. 20", "#layer-2-prune-on-the-cache-clock", "mid-high"],
  ["Compact while warm", "Fork the warm prefix and keep tool outputs recallable", "64% to 80% cheaper", "#layer-3-compact-while-the-cache-is-still-warm", "mid-low"],
  ["Keep bulk out of the prompt", "Spill big outputs to disk, filter loops in code", "50 KiB cap", "#layer-4-keep-bulk-out-of-the-prompt", "low"],
];

// Stream widths are schematic; the counts report token shares.
const BOUNDARIES = [0, 140, 430, 770, 1000];
const [, , , tail, end] = BOUNDARIES;
const EDIT = 180;
const DIFF = 895;
const bytePercent = (byte) => `${100 * byte / end}%`;

const PREFIX_STEPS = [
  {
    button: "1. Warm hit",
    caption: "The next request arrives 15 seconds later with an identical prefix. Only the new tail writes, and the clock resets.",
    read: "~99% read from cache", written: "~1% new tail",
    clockStatus: "Resets to 60:00",
    markerText: "Matched to tail", stop: tail,
  },
  {
    button: "2. Edit near front",
    caption: "An AGENTS.md edit stops the scan while the clock is warm. Only the bytes before the edit are read from cache.",
    read: "5.8% read (12,934 tokens)", written: "94.2% written cold (210,982 tokens)", cold: true,
    clockStatus: "Still warm, byte broke",
    markerText: "1st changed byte", stop: EDIT,
  },
  {
    button: "3. Clock runs out",
    caption: "After 65 minutes idle, the cache evicts the prefix even though its bytes still match. The entire request writes cold and starts a fresh clock.",
    read: "0% read from cache", written: "100% written cold (40x)", cold: true, expired: true,
    clockStatus: "65m idle, expired",
    markerText: "Expired at byte 0", stop: 0,
  },
  {
    button: "4. Edit at tail",
    caption: "The system prompt stays identical, and the edit goes after the new message. The clock resets, and all 48 turns follow the edit.",
    read: "98.6% to 99.0% read from cache", written: "~1% tail + diff", diff: true,
    clockStatus: "Resets to 60:00",
    markerText: "Matched to tail", stop: tail,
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
  .mrd-prefix {
    --mrd-stop-color: var(--mrd-read);
    display: grid;
    grid-template-areas: "stream clock";
    grid-template-columns: minmax(0, 1fr) 136px;
    gap: 24px;
  }
  .mrd-prefix[data-cold] { --mrd-stop-color: var(--mrd-cold); }
  .mrd-prefix-stream { grid-area: stream; }
  .mrd-prefix svg { display: block; fill: none; }
  .mrd-prefix-eyebrow { color: var(--muted); font: 500 11px/14px var(--body); }
  .mrd-prefix-previous { margin-block-end: 4px; }
  .mrd-prefix-evicted { margin-inline-start: 6px; color: var(--mrd-cold); }
  .mrd-prefix-bars { position: relative; }
  .mrd-prefix-cached, .mrd-prefix-request { width: 100%; }
  .mrd-prefix-expiry {
    stroke: var(--bg);
    stroke-width: 4px;
    stroke-linejoin: round;
    paint-order: stroke;
    font: 500 10px var(--body);
  }
  .mrd-prefix-next {
    position: relative;
    z-index: 1;
    width: max-content;
    margin-inline-start: auto;
    background: var(--bg);
    font-size: 10px;
  }
  .mrd-prefix-request { clip-path: inset(0 calc(100% - var(--mrd-sweep)) 0 0); }
  .mrd-prefix-label { font: 600 clamp(10px, 3.8cqi, 13px) var(--body); }
  .mrd-prefix-scan, .mrd-prefix-caption::before {
    position: absolute;
    inset-inline-start: clamp(0px, calc(var(--mrd-position) - .5px), calc(100% - 1px));
    width: 1px;
    background: var(--mrd-stop-color);
    pointer-events: none;
  }
  .mrd-prefix-scan {
    inset-block: 0;
    inset-inline-start: clamp(0px, calc(min(var(--mrd-sweep), var(--mrd-position)) - .5px), calc(100% - 1px));
  }
  .mrd-prefix-mismatch {
    position: absolute;
    inset: 16px auto auto var(--mrd-position);
    transform: translateX(-50%);
    padding-inline: 2px;
    background: var(--bg);
    color: var(--mrd-cold);
    font: 700 10px/14px var(--mono);
  }
  .mrd-prefix-caption {
    position: relative;
    height: 20px;
    color: var(--mrd-stop-color);
    font: 500 11px/15px var(--mono);
  }
  .mrd-prefix-caption::before { content: ""; top: 0; height: 3px; opacity: .65; }
  .mrd-prefix-caption span {
    position: absolute;
    top: 5px;
    inset-inline-start: var(--mrd-position);
    /* Keep the caption inside the bar at either edge. */
    transform: translateX(calc(-1 * var(--mrd-position)));
    white-space: nowrap;
  }
  .mrd-prefix-clock {
    grid-area: clock;
    display: grid;
    grid-template-areas: "label" "dial" "status";
    align-content: center;
    justify-items: center;
    gap: 4px 8px;
    text-align: center;
  }
  .mrd-prefix-clock-label { grid-area: label; }
  .mrd-prefix-dial { grid-area: dial; width: 82px; }
  .mrd-prefix-track { stroke: var(--line); transition: stroke .65s; }
  .mrd-prefix-arc { stroke: var(--mrd-read); transition: stroke-dashoffset .65s ease-in-out, opacity .65s; }
  .mrd-prefix-time { font: 600 18px var(--mono); font-variant-numeric: tabular-nums; }
  .mrd-prefix[data-expired] .mrd-prefix-track { stroke: color-mix(in srgb, var(--mrd-cold) 35%, var(--line)); }
  .mrd-prefix[data-expired] .mrd-prefix-arc { opacity: 0; }
  .mrd-prefix-status {
    grid-area: status;
    color: var(--mrd-stop-color);
    font: 500 var(--fs-2xs)/1.25 var(--body);
  }
  .mrd-prefix + .mrd-results { margin-block-start: var(--space-sm); padding-block-start: var(--space-sm); border-block-start: 1px solid var(--line); }
  @container (width < 520px) {
    .mrd-prefix { grid-template-areas: "clock" "stream"; grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .mrd-prefix-clock {
      grid-template-areas: "dial label" "dial status";
      grid-template-columns: 54px minmax(0, 1fr);
      align-items: center;
      justify-items: start;
      text-align: start;
    }
    .mrd-prefix-dial { width: 54px; }
    .mrd-prefix-clock-label { align-self: end; }
    .mrd-prefix-status { align-self: start; }
    .mrd-prefix-next { margin-inline: auto; }
  }
  .mrd-meter rect, .mrd-bar rect { fill: currentColor; }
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

  .mr-break-even .mrd-steps button[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--text);
  }
  .mrd-be-controls {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-items: start;
    gap: var(--space-xs);
    margin-block-end: var(--space-sm);
  }
  .mrd-be-control {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 8ch;
    gap: var(--space-3xs) var(--space-xs);
    align-items: center;
    padding: var(--space-xs);
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    background: var(--bg);
  }
  .mrd-be-control > :is(label, .mrd-steps) { grid-column: 1 / -1; }
  .mrd-be-control > label { font-size: var(--fs-2xs); font-weight: 600; }
  .mrd-be-control input { width: 100%; min-width: 0; margin: 0; accent-color: var(--accent); }
  .mrd-be-control input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .mrd-be-control input[type="number"] {
    padding: var(--space-3xs);
    border: 1px solid var(--mrd-border);
    border-radius: var(--r-sm);
    background: var(--surface);
    font: var(--fs-2xs)/1.4 var(--mono);
  }
  .mrd-be-control .mrd-toolbar { margin: 0; gap: var(--space-3xs); }
  .mrd-be-control .mrd-toolbar button { min-height: 25px; padding: 2px var(--space-2xs); }
  @container (width < 560px) {
    .mrd-be-controls { grid-template-columns: minmax(0, 1fr); }
  }
  .mrd-be-split, .mrd-be-suffix { display: flex; gap: 2px; }
  .mrd-be-split { font: 600 var(--fs-2xs)/1.2 var(--body); }
  .mrd-be-suffix { flex: 1; min-width: 0; }
  .mrd-be-split span {
    display: grid;
    align-content: center;
    justify-items: center;
    min-height: 44px;
    padding: 3px;
    border: 1px solid currentColor;
    border-radius: 4px;
    background: color-mix(in srgb, currentColor 13%, var(--bg));
    text-align: center;
  }
  .mrd-be-split .mrd-read { width: max(50px, 14%); }
  .mrd-be-split small { font-size: 10px; font-weight: 500; }
  .mrd-be-split .mrd-new { flex: 0 0 clamp(24px, var(--mrd-deleted), calc(100% - 26px)); border-style: dashed; }
  .mrd-be-split .mrd-cold { flex: 1; }
  .mrd-be-counts, .mrd-be-cost { color: var(--muted); font-size: var(--fs-2xs); }
  .mrd-be-counts { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px var(--space-xs); }
  .mrd-card .mrd-be-counts { margin-block-start: var(--space-3xs); }
  .mrd-be-verdict {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3xs) var(--space-xs);
    margin-block: var(--space-xs);
    padding-block: var(--space-xs);
    border-block: 1px solid var(--line);
  }
  .mrd-be-formula { color: var(--text); font: 600 var(--fs-2xs)/1.5 var(--mono); }
  .mrd-be-verdict .mrd-pill {
    border-color: color-mix(in srgb, currentColor 48%, var(--bg));
    background: color-mix(in srgb, currentColor 12%, var(--bg));
    font-weight: 600;
  }
  .mrd-be-verdict .mrd-be-cost { flex-basis: 100%; }
  .mrd-be-key .mrd-key::before { width: 14px; height: 2px; border-radius: 0; }
  .mrd-be-key .mrd-key[data-active="true"] { font-weight: 700; }
  .mrd-be-key .mrd-key[data-active="true"]::before { height: 3px; }
  .mrd-be-key .mrd-be-custom::before { height: 0; border-top: 2px dashed currentColor; background: none; }
  .mrd-be-custom { color: var(--accent); }
  .mrd-be-key .mrd-neutral { color: var(--mrd-neutral); }
  .mrd-be-plot { display: block; width: 100%; fill: none; font: var(--fs-2xs) var(--body); }
  .mrd-be-plot .mrd-be-halo { stroke: var(--bg); stroke-width: 4px; paint-order: stroke; stroke-linejoin: round; font-weight: 700; }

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

function keyHtml(items, classes = "") {
  return `<div class="mrd-legend ${classes}">${items.map(([tone, label]) => `<span class="mrd-key mrd-${tone}">${label}</span>`).join("")}</div>`;
}

function drawPrefix(chart, index) {
  const clip = `mrd-prefix-round-${index}`;
  chart.html(`
    <div class="mrd-prefix">
      <div class="mrd-prefix-clock">
        <span class="mrd-prefix-eyebrow mrd-prefix-clock-label">1h cache clock</span>
        <svg class="mrd-prefix-dial" viewBox="0 0 92 92" fill="none" role="img">
          <circle class="mrd-prefix-track" cx="46" cy="46" r="38" fill="none" stroke-width="5.5"/>
          <circle class="mrd-prefix-arc" cx="46" cy="46" r="38" fill="none" stroke-width="5.5"
            pathLength="100" stroke-dasharray="100 100" stroke-linecap="round" transform="rotate(-90 46 46)"/>
          <text class="mrd-prefix-time" x="46" y="46" text-anchor="middle" dominant-baseline="central" fill="var(--text)"></text>
        </svg>
        <span class="mrd-prefix-status"></span>
      </div>
      <div class="mrd-prefix-stream" aria-hidden="true">
        <div class="mrd-prefix-eyebrow mrd-prefix-previous">Previous request<span class="mrd-prefix-alive"> (cached)</span><span class="mrd-prefix-evicted" hidden>evicted</span></div>
        <div class="mrd-prefix-bars">
          <svg class="mrd-prefix-cached" height="16" fill="none">
            <g></g>
            <text class="mrd-prefix-expiry" x="${bytePercent(tail / 2)}" y="8" text-anchor="middle" dominant-baseline="central" fill="var(--muted)" visibility="hidden">evicted from cache</text>
          </svg>
          <div class="mrd-prefix-eyebrow mrd-prefix-next">Next request</div>
          <svg class="mrd-prefix-request" height="36" fill="none">
            <defs><clipPath id="${clip}"><rect width="100%" height="36" rx="6" fill="white"/></clipPath></defs>
            <g clip-path="url(#${clip})"><g></g><g></g></g>
          </svg>
          <div class="mrd-prefix-scan"></div>
          <span class="mrd-prefix-mismatch" hidden>!=</span>
        </div>
        <div class="mrd-prefix-caption"><span></span></div>
      </div>
    </div>
  `);
  const layout = chart.select(".mrd-prefix");
  const bounds = d3.pairs(BOUNDARIES);
  const labels = ["Tools", "System", "Conversation", "New"];
  const cached = layout.select(".mrd-prefix-cached g").selectAll("rect").data(bounds.slice(0, -1)).join("rect")
    .style("x", ([a]) => `calc(${bytePercent(a)} + .5px)`)
    .style("width", ([a, b]) => `calc(${bytePercent(b - a)} - 2px)`)
    .attr("height", 15).attr("y", 0.5).attr("fill-opacity", 0.25);
  const request = layout.select(".mrd-prefix-request > g");
  const fills = request.select("g:first-child");
  const text = request.select("g:last-child");

  return (step, change) => {
    const { stop, cold, expired } = step;
    const time = expired ? "00:00" : "59:45";
    layout.attr("data-cold", cold ? "" : null).attr("data-expired", expired ? "" : null)
      .style("--mrd-position", bytePercent(stop));
    layout.select(".mrd-prefix-dial").attr("aria-label", `${time} remaining`);
    layout.select(".mrd-prefix-arc").style("stroke-dashoffset", expired ? 100 : 4);
    layout.select(".mrd-prefix-time").attr("fill", expired ? "var(--mrd-cold)" : "var(--text)").text(time);
    layout.select(".mrd-prefix-status").text(step.clockStatus);
    layout.select(".mrd-prefix-alive").property("hidden", !!expired);
    layout.select(".mrd-prefix-evicted").property("hidden", !expired);
    layout.select(".mrd-prefix-expiry").attr("visibility", expired ? null : "hidden");
    layout.select(".mrd-prefix-mismatch").property("hidden", stop !== EDIT);
    layout.select(".mrd-prefix-caption span").text(step.markerText);
    cached.attr("fill", expired ? "none" : "var(--mrd-read)")
      .attr("stroke", expired ? "var(--muted)" : "var(--mrd-read)")
      .attr("stroke-opacity", expired ? 0.55 : null)
      .attr("stroke-dasharray", expired ? "4 3" : null);

    const segments = bounds.flatMap(([a, b], i) => {
      if (a < stop && stop < b) return [[a, stop, "read"], [stop, b, "cold", labels[i]]];
      if (a === tail && step.diff) return [[a, DIFF, "new", "New"], [DIFF, b, "new", "Diff"]];
      return [[a, b, b <= stop ? "read" : cold ? "cold" : "new", labels[i]]];
    });
    fills.selectAll("rect").data(segments).join("rect")
      .attr("x", ([a]) => bytePercent(a))
      .style("width", ([a, b]) => b === end ? bytePercent(b - a) : `calc(${bytePercent(b - a)} - 1px)`)
      .attr("height", 36).attr("fill", ([, , tone]) => `var(--mrd-${tone})`);
    text.selectAll("text").data(segments.filter(([, , , label]) => label)).join("text")
      .attr("class", "mrd-prefix-label").attr("fill", "light-dark(#fff, #141413)")
      .attr("x", ([a, b]) => bytePercent((a + b) / 2)).attr("y", 18)
      .attr("text-anchor", "middle").attr("dominant-baseline", "central").text(([, , , label]) => label);
    change(layout.interrupt().style("--mrd-sweep", "0%")).style("--mrd-sweep", "100%");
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
  if (scene) detail.append("strong").attr("class", "mrd-result-title").text((d) => d.title ?? d.button);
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

function mountPrefix(root, index) {
  mountPlayback(root, {
    title: "How a prompt cache matches bytes and counts down",
    subtitle: "A hit needs identical leading bytes from byte 0 and time left on the clock",
    legend: [["read", "Read (1x)"], ["cold", "Cold write (40x)"], ["new", "New tail"]],
    note: "Schematic byte stream with a 1h cache clock. Step 2: one 15s trace (12,934 read, 210,982 cold). Step 4: live Opus hold test (15 edits).",
    steps: PREFIX_STEPS,
    interval: 4400,
    draw: (chart) => drawPrefix(chart, index),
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

const BREAK_EVEN_PRESETS = [
  { label: "1-line edit near front", values: [1000, 100000, 40] },
  { label: "Drop 1 of 10 images", values: [10000, 90000, 40] },
  { label: "Drop half the suffix", values: [50000, 50000, 40] },
  { label: "Batch prune 8 of 10", values: [80000, 20000, 40] },
];
const BREAK_EVEN_RATIOS = [
  { ratio: 40, tone: "cold", label: "40:1 (1h cache)" },
  { ratio: 20, tone: "new", label: "20:1 (95% discount)" },
  { ratio: 10, tone: "neutral", label: "10:1 (90% discount)" },
];
const BREAK_EVEN_FIELDS = [
  { label: "Deleted tokens (D)", slider: [200, 100000], bounds: [100, 500000], step: 100 },
  { label: "Cached suffix behind edit (S)", slider: [1000, 200000], bounds: [100, 1000000], step: 1000 },
  { label: "Write-to-read ratio (w / r)", slider: [2, 50], bounds: [2, 100], step: 1 },
];
const whole = new Intl.NumberFormat("en-US").format;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rewritePenalty = (ratio, suffix) => (ratio - 1) * suffix;

function formatBreakEven(n) {
  if (n >= 100) return whole(n);
  if (n < 0.005) return "<0.01";
  const digits = n >= 10 ? 1 : 2;
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function drawBreakEvenPlot(svg) {
  const xDomain = [0.5, 90];
  const yDomain = [1, 10000];
  const x = d3.scaleLog(xDomain, [0, 1]).clamp(true);
  const y = d3.scaleLog(yDomain, [1, 0]).clamp(true);
  const band = svg.append("rect").attr("fill", "var(--mrd-read)").attr("fill-opacity", 0.13);
  const grid = svg.append("g");
  const xAxis = svg.append("g");
  const yAxis = svg.append("g");
  const curves = svg.append("g");
  const crosshair = svg.append("g").attr("stroke", "var(--muted)").attr("stroke-dasharray", "3 3");
  const horizontal = crosshair.append("line").attr("fill", "none");
  const vertical = crosshair.append("line").attr("fill", "none");
  const dot = svg.append("circle").attr("r", 4.5).attr("stroke-width", 2);
  const haloText = (fill) => svg.append("text").attr("class", "mrd-be-halo").attr("fill", fill);
  const bandLabel = haloText("var(--mrd-read)");
  const callout = haloText("var(--text)");
  const xLabel = svg.append("text").attr("text-anchor", "middle").attr("fill", "var(--text-2)");
  const yLabel = svg.append("text").attr("text-anchor", "middle").attr("fill", "var(--text-2)")
    .text("Warm requests needed to break even");
  const shareAt = (n, ratio) => 100 * (ratio - 1) / (n + ratio - 1);
  let width, narrow, left, right, top, bottom;

  function textLines(label, lines, atX, firstY) {
    return label.selectAll("tspan").data(lines).join("tspan").attr("x", atX)
      .attr("y", (_, i) => firstY + i * 14).text((d) => d);
  }

  function layout(nextWidth) {
    if (nextWidth === width) return;
    width = nextWidth;
    narrow = width < 480;
    const height = narrow ? 316 : 340;
    [left, right, top, bottom] = [54, width - 12, 18, height - (narrow ? 59 : 45)];
    svg.attr("viewBox", `0 0 ${width} ${height}`).attr("height", height);
    x.range([left, right]);
    y.range([bottom, top]);
    band.attr("x", left).attr("width", right - left).attr("y", y(30)).attr("height", y(5) - y(30));
    grid.selectAll("line").data([1, 10, 100, 1000, 10000]).join("line")
      .attr("fill", "none").attr("stroke", "var(--line)")
      .attr("x1", left).attr("x2", right).attr("y1", y).attr("y2", y);
    xAxis.attr("transform", `translate(0,${bottom})`).call(d3.axisBottom(x)
      .tickValues(narrow ? [1, 2, 5, 10, 20, 50, 80] : [0.5, 1, 2, 5, 10, 20, 50, 80])
      .tickFormat((d) => `${d}%`).tickSizeOuter(0));
    yAxis.attr("transform", `translate(${left},0)`).call(d3.axisLeft(y)
      .tickValues([1, 10, 100, 1000, 10000]).tickFormat(whole).tickSizeOuter(0));
    svg.selectAll(".domain, .tick line").attr("fill", "none").attr("stroke", "var(--muted)");
    svg.selectAll(".tick text").attr("fill", "var(--muted)").attr("font-family", "var(--body)").attr("font-size", 10);
    // The last two ticks are particularly close on the log scale at phone widths.
    xAxis.selectAll(".tick text").attr("dx", (d) => narrow ? ({ 50: -3, 80: 3 }[d] ?? 0) : null);
    const xTitle = "Share of cached suffix deleted,";
    const xMath = "D / (D + S) (%)";
    textLines(xLabel, narrow ? [xTitle, xMath] : [`${xTitle} ${xMath}`], (left + right) / 2, bottom + 38);
    yLabel.attr("transform", `translate(12,${(top + bottom) / 2}) rotate(-90)`);
    bandLabel.attr("font-size", narrow ? 11 : null);
  }

  function curve(ratio) {
    const min = Math.max(xDomain[0], shareAt(yDomain[1], ratio));
    const max = Math.min(xDomain[1], shareAt(yDomain[0], ratio));
    return d3.line().x(x).y((share) => y(rewritePenalty(ratio, 100 - share) / share))(
      d3.range(97).map((i) => min * (max / min) ** (i / 96))
    );
  }

  return (share, requests, ratio) => {
    const nextWidth = svg.node().clientWidth;
    if (nextWidth <= 66) return;
    layout(nextWidth);
    const active = BREAK_EVEN_RATIOS.find((d) => d.ratio === ratio);
    const color = (d) => d.tone ? `var(--mrd-${d.tone})` : "var(--accent)";
    const series = [
      ...BREAK_EVEN_RATIOS.filter((d) => d !== active),
      active ?? { ratio },
    ];
    curves.selectAll("path").data(series, (d) => d.ratio).join("path")
      .attr("data-ratio", (d) => d.ratio).attr("fill", "none").attr("stroke", color)
      .attr("stroke-width", (d) => d.ratio === ratio ? 2.6 : 1.65)
      .attr("stroke-opacity", (d) => d.ratio === ratio ? 1 : active ? 0.79 : 0.56)
      .attr("stroke-dasharray", (d) => d.tone ? null : "5 3").attr("d", (d) => curve(d.ratio));

    const bandMiddle = (y(5) + y(30)) / 2;
    const bandX = left + 6;
    const bandStart = narrow ? "Typical warm" : "Typical remaining warm";
    const bandEnd = "requests (5 to 30)";
    textLines(bandLabel, [`${bandStart} ${bandEnd}`], bandX, bandMiddle + 4);
    const bandBox = bandLabel.node().getBBox();
    // The lowest ratio is the leftmost curve. Check it at the top of the text box.
    if (bandBox.x + bandBox.width + 5 > x(shareAt(y.invert(bandBox.y - 2), Math.min(ratio, 10)))) {
      // Lower lines have more room before the curves enter the band.
      textLines(bandLabel, [bandStart, ` ${bandEnd}`], bandX, narrow ? y(5) - 19 : bandMiddle - 3);
    }

    const px = x(share);
    const py = y(requests);
    horizontal.attr("x1", left).attr("x2", px).attr("y1", py).attr("y2", py);
    vertical.attr("x1", px).attr("x2", px).attr("y1", py).attr("y2", bottom);
    dot.attr("cx", px).attr("cy", py).attr("fill", color(active ?? {})).attr("stroke", "var(--bg)");
    const offChart = share < xDomain[0] || share > xDomain[1] || requests < yDomain[0] || requests > yDomain[1];
    callout.text(`${formatBreakEven(requests)} requests${offChart ? " (off chart)" : ""}`)
      .attr("x", 0).attr("y", 0).attr("text-anchor", "start").attr("textLength", null);
    const label = callout.node().getBBox();
    const pad = 4;
    const gap = 7;
    const labelWidth = Math.min(label.width, Math.max(1, right - left - 2 * pad));
    callout.attr("textLength", labelWidth < label.width ? labelWidth : null).attr("lengthAdjust", "spacingAndGlyphs");
    const startsRight = px + gap + labelWidth <= right - pad;
    const endsLeft = !startsRight && px - gap - labelWidth >= left + pad;
    const labelLeft = startsRight ? px + gap : endsLeft ? px - gap - labelWidth
      : clamp(px - labelWidth / 2, left + pad, right - pad - labelWidth);
    const bandText = bandLabel.node().getBBox();
    const bandTop = bandText.y - pad - label.height;
    const bandBottom = bandText.y + bandText.height + pad;
    const candidates = [py - gap - label.height, py + gap, bandTop, bandBottom];
    // The callout can use the top margin as long as its halo stays inside the SVG.
    const labelTop = candidates.find((t) => t >= pad && t + label.height <= bottom - pad && (
      labelLeft > bandText.x + bandText.width + pad || labelLeft + labelWidth < bandText.x - pad ||
      t >= bandBottom || t <= bandTop
    )) ?? clamp(candidates[0], pad, bottom - pad - label.height);
    callout.attr("text-anchor", endsLeft ? "end" : "start")
      .attr("x", labelLeft + (endsLeft ? labelWidth : 0)).attr("y", labelTop - label.y);
  };
}

function mountBreakEven(root, index) {
  const fieldHtml = ({ label, slider, bounds, step }, i) => {
    const id = `mrd-be-${index}-${i}`;
    const log = i < 2;
    return `<div class="mrd-be-control">
      <label for="${id}-slider">${label}</label>
      <input id="${id}-slider" type="range" min="${log ? 0 : slider[0]}" max="${log ? 1000 : slider[1]}" step="1">
      <label for="${id}-number" class="sr-only">${label}, exact value</label>
      <input id="${id}-number" type="number" min="${bounds[0]}" max="${bounds[1]}" step="${step}">
      ${log ? "" : '<div class="mrd-toolbar mrd-steps" role="group" aria-label="Quick price ratios"></div>'}
    </div>`;
  };
  root.html(`
    ${cardHeader("Try the break-even equation yourself", "Adjust deleted tokens, cached suffix behind the edit, and the write-to-read price ratio")}
    <div class="mrd-toolbar"><div class="mrd-be-presets mrd-steps" role="group" aria-label="Break-even scenarios"></div></div>
    <div class="mrd-be-controls">${BREAK_EVEN_FIELDS.map(fieldHtml).join("")}</div>
    <div class="mrd-chart">
      <div class="mrd-be-split" role="img" aria-label="The prefix before the edit stays cached. After the edit, deleted tokens are dropped and the remaining suffix is rewritten cold.">
        <span class="mrd-read">Before edit<small>stays cached</small></span>
        <div class="mrd-be-suffix"><span class="mrd-new">D</span><span class="mrd-cold">S</span></div>
      </div>
      <p class="mrd-be-counts"><span class="mrd-new"></span><span class="mrd-cold"></span></p>
      <div class="mrd-be-verdict" role="status" aria-atomic="true">
        <strong class="mrd-be-formula"></strong><span class="mrd-pill"></span><p class="mrd-be-cost"></p>
      </div>
      <div class="mrd-legend mrd-be-key"></div>
      <svg class="mrd-be-plot" fill="none" role="img" aria-label="Log-log break-even chart. Deleting a larger share of the cached suffix lowers the number of warm requests needed. The green band marks 5 to 30 requests."></svg>
    </div>
    <p class="mrd-note">Formula: N = (w / r - 1) * (S / D), where w / r is the write-to-read price ratio. Typical remaining warm stretches in agent threads run 5 to 30 requests.</p>
  `);
  let values = [...BREAK_EVEN_PRESETS[0].values];
  const presets = root.select(".mrd-be-presets").selectAll("button").data(BREAK_EVEN_PRESETS).join("button")
    .attr("type", "button").text((d) => d.label).on("click", (_, d) => { values = [...d.values]; render(); });
  const quick = root.select(".mrd-be-control .mrd-steps").selectAll("button").data([10, 20, 40]).join("button")
    .attr("type", "button").text((d) => `${d}:1`).on("click", (_, d) => { values[2] = d; render(); });
  const legend = root.select(".mrd-be-key").selectAll("span").data([...BREAK_EVEN_RATIOS, {}]).join("span")
    .attr("class", (d) => `mrd-key mrd-${d.tone ?? "be-custom"}`);
  const fields = root.selectAll(".mrd-be-control").data(BREAK_EVEN_FIELDS).nodes().map((node, i) => {
    const { slider, bounds } = BREAK_EVEN_FIELDS[i];
    const range = d3.select(node).select('input[type="range"]');
    const number = d3.select(node).select('input[type="number"]');
    const scale = i < 2 ? d3.scaleLog(slider, [0, 1000]).clamp(true) : null;
    range.on("input", function () {
      values[i] = Math.round(scale ? scale.invert(this.valueAsNumber) : this.valueAsNumber);
      render();
    });
    number.on("input change blur", function (event) {
      if (Number.isFinite(this.valueAsNumber)) values[i] = clamp(Math.round(this.valueAsNumber), ...bounds);
      render(event.type === "input" ? this : null);
    });
    return (value, editing) => {
      const sliderValue = clamp(value, ...slider);
      range.property("value", scale ? Math.round(scale(sliderValue)) : sliderValue)
        .attr("aria-valuetext", scale ? `${whole(sliderValue)} tokens` : `${sliderValue} to 1`);
      if (number.node() !== editing) number.property("value", value);
    };
  });
  const svg = root.select(".mrd-be-plot");
  const draw = drawBreakEvenPlot(svg);
  const shareDeleted = () => 100 * values[0] / (values[0] + values[1]);
  const requestsNeeded = () => rewritePenalty(values[2], values[1]) / values[0];
  const renderPlot = () => draw(shareDeleted(), requestsNeeded(), values[2]);

  function render(editing) {
    const [deleted, suffix, ratio] = values;
    const share = shareDeleted();
    const n = requestsNeeded();
    fields.forEach((field, i) => field(values[i], editing));
    presets.attr("aria-pressed", (d) => d.values.every((v, i) => v === values[i]));
    quick.attr("aria-pressed", (d) => d === ratio);
    const custom = !BREAK_EVEN_RATIOS.some((d) => d.ratio === ratio);
    legend.attr("data-active", (d) => d.ratio === ratio || (!d.ratio && custom))
      .property("hidden", (d) => !d.ratio && !custom)
      .text((d) => d.label ?? `${ratio}:1 (active)`);
    root.select(".mrd-be-suffix").style("--mrd-deleted", `${share}%`);
    root.select(".mrd-be-counts .mrd-new").text(`Deleted: ${whole(deleted)} tokens (${share.toFixed(2)}% of suffix)`);
    root.select(".mrd-be-counts .mrd-cold").text(`Rewritten cold: ${whole(suffix)} tokens`);
    const ceiling = n < 100 && !Number.isInteger(n) ? ` (${whole(Math.ceil(n))} whole ${Math.ceil(n) === 1 ? "request" : "requests"})` : "";
    root.select(".mrd-be-formula").text(`N = (${ratio} - 1) × (${whole(suffix)} / ${whole(deleted)}) = ${formatBreakEven(n)} warm ${n === 1 ? "request" : "requests"}${ceiling}`);
    const [tone, verdict] = n > 30 ? ["cold", "Loses money in a typical stretch"]
      : n > 5 ? ["new", "Borderline, depends on stretch length"] : ["read", "Pays back fast"];
    root.select(".mrd-be-verdict .mrd-pill").attr("class", `mrd-pill mrd-${tone}`).text(verdict);
    root.select(".mrd-be-cost").text(`One-time rewrite penalty: +${whole(rewritePenalty(ratio, suffix))} read-eq tokens. Saving per later warm request: ${whole(deleted)}.`);
    renderPlot();
  }

  render();
  new ResizeObserver(renderPlot).observe(svg.node());
  document.fonts.ready.then(renderPlot);
}

const widgets = {
  ".mr-context-layers": mountLayers,
  ".mr-prefix-cache": mountPrefix,
  ".mr-break-even": mountBreakEven,
  ".mr-compaction-flow": mountCompaction,
  ".mr-bulk-filter": mountBulk,
};
if (document.querySelector(Object.keys(widgets).join(", "))) {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  for (const [selector, mount] of Object.entries(widgets)) {
    d3.selectAll(selector).classed("mrd-card", true).each(function (_, i) { mount(d3.select(this), i); });
  }
}

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";

const LAYERS = [
  ["Compact tool schemas", "Fewer, smaller tool definitions (previous post)", "50% smaller", "/post/designing-functions-for-ai/", "foundation"],
  ["Freeze the system prompt", "Hold the prefix while warm, send edits as a tail diff", "99% warm hits", "#layer-1-freeze-the-system-prompt", "high"],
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
    caption: "The next request arrives 15 seconds later with identical leading bytes. Matching sweeps from byte 0 to the tail, only the new message writes, and the clock resets.",
    read: "~99% read (198k)", written: "~1% new (2k)", cost: "$0.06 input", hit: 99,
    clockStatus: "Resets to 60:00",
    markerText: "Matched to tail", stop: tail,
  },
  {
    button: "2. Edit near start",
    caption: "59 minutes are left on the clock, yet one bullet added to MEMORY.md or an edited rule in AGENTS.md stops the scan early. Tools stay cached while the entire history writes cold.",
    read: "6% read (12k)", written: "94% written cold (188k)", cost: "$1.51 input (~27x)", hit: 6, cold: true,
    clockStatus: "Still warm, byte broke",
    markerText: "1st changed byte", stop: EDIT,
  },
  {
    button: "3. Clock runs out",
    caption: "Not a single byte changed, yet 65 minutes passed and the provider evicted the KV cache. Matching stops at byte 0, the whole prompt writes cold, and a fresh clock starts.",
    read: "0% read", written: "100% written cold (200k)", cost: "$1.60 input", hit: 0, cold: true, expired: true,
    clockStatus: "65m idle, expired",
    markerText: "Expired at byte 0", stop: 0,
  },
  {
    button: "4. Edit at tail",
    caption: "The leading system prompt stays byte-for-byte frozen while warm. The edit rides after the new user message as a short diff, the clock resets, and the model still follows the new rule.",
    read: "~99% read (198k)", written: "~1% tail + diff (2.5k)", cost: "$0.06 input", hit: 98.8, diff: true,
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
  .mr-prefix-cache .mrd-counts { column-gap: var(--space-2xs); }
  .mrd-cost { margin-inline-start: auto; font-weight: 700; font-variant-numeric: tabular-nums; }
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
  .mrd-tex { white-space: nowrap; }
  /* Plain-text math, shown until MathJax is ready. */
  .mrd-tex > i { font-family: "STIX Two Math", "Cambria Math", "Times New Roman", serif; }
  .mrd-be-strip {
    display: flex;
    gap: 1px;
    height: 36px;
    margin-block: 4px var(--space-xs);
    border-radius: 6px;
    overflow: hidden;
  }
  .mrd-be-strip > span {
    display: grid;
    place-items: center;
    flex: 1 1 0;
    min-width: 10px;
    container-type: inline-size;
    overflow: hidden;
    background: currentColor;
  }
  .mrd-be-strip.is-animated > span { transition: flex-grow .45s cubic-bezier(.33, 1, .68, 1); }
  .mrd-be-strip b { color: light-dark(#fff, #141413); font: 600 13px var(--body); }
  .mrd-be-strip .mrd-read { min-width: 58px; }
  .mrd-be-strip .mrd-new {
    border: 1.5px dashed currentColor;
    border-radius: 3px;
    background: color-mix(in srgb, currentColor 12%, var(--bg));
  }
  .mrd-be-strip .mrd-new b { color: inherit; }
  @container (width < 24px) {
    .mrd-be-strip b { display: none; }
  }
  .mrd-be-key { gap: 2px var(--space-md); margin-block-end: var(--space-sm); }
  .mrd-be-key .mrd-new::before {
    border: 1px dashed currentColor;
    background: color-mix(in srgb, currentColor 12%, var(--bg));
  }
  .mrd-be-plot { display: block; width: 100%; fill: none; font: 500 11px var(--body); }
  .mrd-be-halo { stroke: var(--bg); stroke-width: 4px; stroke-linejoin: round; paint-order: stroke; font-weight: 600; }
  .mrd-be-result {
    margin-block-start: var(--space-sm);
    padding-block-start: var(--space-sm);
    border-block-start: 1px solid var(--line);
    text-align: center;
  }
  .mrd-be-equation {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: baseline;
    gap: var(--space-2xs) .35em;
    min-height: 2.9em;
    color: var(--text);
    font-size: var(--fs-md);
  }
  .mrd-card .mrd-be-verdict { margin-block-start: var(--space-3xs); font-size: var(--fs-xs); }
  .mrd-be-verdict strong { font-weight: 600; }
  .mrd-be-verdict strong:not([class]) { color: var(--text); }
  .mrd-card .mrd-be-usd {
    margin-block-start: var(--space-3xs);
    color: var(--muted);
    font-size: var(--fs-2xs);
    font-variant-numeric: tabular-nums;
  }
  .mrd-be-controls {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-sm) var(--space-lg);
    margin-block-start: var(--space-md);
  }
  .mrd-be-field {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    align-content: start;
    gap: 2px var(--space-xs);
  }
  .mrd-be-field label { grid-area: 1 / 1 / 2 / -1; font-size: var(--fs-2xs); }
  .mrd-be-field label .mrd-tex { margin-inline-end: 3px; color: var(--mrd-tone); font-size: var(--fs-xs); }
  .mrd-be-field input { min-width: 0; margin: 0; }
  .mrd-be-field input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .mrd-be-field input[type="range"] { width: 100%; accent-color: var(--mrd-tone); }
  .mrd-be-field input[type="number"] {
    width: 8.5ch;
    padding: 1px 2px;
    border: 0;
    border-block-end: 1px solid var(--mrd-border);
    border-radius: 0;
    background: none;
    color: var(--text);
    font: var(--fs-2xs)/1.5 var(--mono);
    text-align: end;
    appearance: textfield;
  }
  .mrd-be-field input[type="number"]::-webkit-inner-spin-button { appearance: none; }
  .mrd-be-quick { grid-column: 1 / -1; display: flex; gap: var(--space-sm); }
  .mrd-be-quick button {
    padding: 2px 0;
    border: 0;
    background: none;
    color: var(--muted);
    font: var(--fs-2xs)/1.4 var(--mono);
    text-decoration: underline;
    text-decoration-color: var(--mrd-border);
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .mrd-be-quick button:hover { color: var(--text); }
  .mrd-be-quick button[aria-pressed="true"] { color: var(--accent); text-decoration-color: currentColor; }
  @container (width < 560px) {
    .mrd-be-controls { grid-template-columns: minmax(0, 1fr); }
    .mrd-be-quick { grid-area: 1 / 1 / 2 / -1; justify-self: end; }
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
    layout.attr("data-cold", cold ? "" : null).attr("data-expired", expired ? "" : null).attr("data-hit", step.hit)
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
  counts.filter((d) => d.cost).append("strong")
    .attr("class", (d) => `mrd-cost mrd-${d.cold ? "cold" : "read"}`).text((d) => d.cost);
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
    if (announce) status.text([step.title ?? step.button, step.read, step.written, step.cost, step.caption].filter(Boolean).join(". "));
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
  root.classed("mathjax_ignore", true);
  mountPlayback(root, {
    title: "How a prompt cache matches bytes and counts down",
    subtitle: "A hit needs identical leading bytes from byte 0 and time left on the clock",
    legend: [["read", "Read (1x)"], ["cold", "Cold write (40x)"], ["new", "New tail"]],
    note: "Example on a 200k-token Claude Opus prompt with 1h caching ($0.20/M read, $8.00/M write).",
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
  { label: "1-line edit near start", values: [1000, 100000, 40] },
  { label: "Drop 1 of 10 images", values: [10000, 90000, 40] },
  { label: "Drop half", values: [50000, 50000, 40] },
  { label: "Batch prune 8 of 10", values: [80000, 20000, 40] },
];
const BREAK_EVEN_FIELDS = [
  { tex: "D", label: "Deleted tokens", tone: "new", slider: [100, 100000], bounds: [1, 1000000], step: 1 },
  { tex: "S", label: "Cached tokens behind the edit", tone: "cold", slider: [100, 200000], bounds: [1, 1000000], step: 1 },
  { tex: "w/r", label: "Write-to-read price", tone: "neutral", slider: [1, 50], bounds: [1, 100], step: "any" },
];
const QUICK_RATIOS = [10, 20, 40];
const OPUS_READ_USD = 0.20 / 1e6;
const WARM_STRETCH = [5, 30];
const CHART_REQUESTS = 2 * WARM_STRETCH[1];
// Schematic prefix ahead of the edit. The break-even point does not depend on it.
const STRIP_PREFIX = 10000;
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
// Token sliders step through two significant digits per decade, starting at 100.
const tokenStep = (i) => (10 + i % 90) * 10 ** (Math.floor(i / 90) + 1);
const tokenIndex = (tokens) => {
  const exponent = String(Math.round(tokens)).length - 1;
  return 90 * (exponent - 2) + Math.round(tokens / 10 ** (exponent - 1)) - 10;
};

// The page loads MathJax 3 with async, so it can be ready before this module runs, after it, or never.
let mathjax;
let mathOptions;
const mathjaxReady = new Promise((resolve) => {
  const started = () => window.MathJax?.startup?.promise?.then(() => resolve(mathjax = window.MathJax), () => {});
  if (!started()) document.querySelector('script[src*="mathjax"]')?.addEventListener("load", started);
});
const mathShown = new WeakMap();

// Typeset into a detached node and swap it in, so raw TeX never shows. Without MathJax the plain text stays.
function setMath(node, tex, plain = `<i>${tex}</i>`) {
  const key = `${mathjax ? "tex" : "plain"}:${tex}`;
  if (mathShown.get(node) === key) return;
  mathShown.set(node, key);
  if (mathjax) {
    try {
      mathOptions ??= { ...mathjax.getMetricsFor(node.closest(".mrd-card")), display: false };
      const math = mathjax.tex2chtml(tex, mathOptions);
      // The surrounding text already names every symbol, so skip one tab stop per formula.
      math.removeAttribute("tabindex");
      node.replaceChildren(math);
      // CHTML only ships CSS for glyphs it has seen, so add the rules for any new ones.
      mathjax.chtmlStylesheet();
      return;
    } catch {
      mathShown.set(node, `plain:${tex}`);
    }
  }
  node.innerHTML = plain;
}

const texToken = (kind, text, attributes = "") => `\\mmlToken{${kind}}[${attributes}]{${text}}`;
const BREAK_EVEN_FORMULA = [
  `\\displaystyle N = \\frac{w - r}{r} \\cdot \\frac{${texToken("mi", "S", 'class="mrd-cold"')}}{${texToken("mi", "D", 'class="mrd-new"')}}`,
  '<i>N</i> = (<i>w</i> &minus; <i>r</i>) / <i>r</i> &times; <i class="mrd-cold">S</i> / <i class="mrd-new">D</i>',
];
const RELATIONS = { "=": "=", "\\approx": "&asymp;", "<": "&lt;" };

function formatUsd(v) {
  if (v >= 1000) return "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (v >= 0.01) return "$" + v.toFixed(v < 0.1 && Math.round(v * 1000) % 10 !== 0 ? 3 : 2);
  // Four places for small amounts, with room for a single read token if that would round to zero.
  const precision = v > 0 && v < 0.00005 ? 7 : 4;
  return "$" + v.toFixed(precision).replace(/0+$/, "").replace(/\.$/, "");
}

function breakEvenResult(n) {
  if (n > 0 && n < 0.005) return ["<", "0.01", "under 0.01"];
  const rounded = n >= 100 ? Math.round(n) : Math.round(n * 100) / 100;
  const text = rounded.toLocaleString("en-US");
  return [Math.abs(rounded - n) < 1e-9 ? "=" : "\\approx", text, text];
}

// Share of the rewrite cost that the savings cover by the end of a typical warm stretch.
function paidShare(n) {
  const paid = 100 * WARM_STRETCH[1] / n;
  if (paid < 0.1) return "under 0.1%";
  // Break-even just past the stretch must not read as fully paid.
  return `${paid < 10 ? Math.round(paid * 10) / 10 : Math.min(99, Math.round(paid))}%`;
}

function breakEvenVerdict(n) {
  const [warmStart, warmEnd] = WARM_STRETCH;
  const requests = Math.max(1, Math.ceil(n));
  if (n > warmEnd) {
    return ["cold", "Loses money.", `Even ${warmEnd} more warm requests pay back only ${paidShare(n)} of the rewrite.`];
  }
  if (n > warmStart) {
    return ["", "Borderline.", `It pays off only if the cache stays warm for ${requests} more requests.`];
  }
  return ["read", "Pays back fast.", `The deletion is ahead after ${requests} warm ${requests === 1 ? "request" : "requests"}.`];
}

function drawBreakEvenChart(svg, index) {
  const clipId = `mrd-be-plot-${index}`;
  const [warmStart, warmEnd] = WARM_STRETCH;
  const x = d3.scaleLinear().domain([0, CHART_REQUESTS]);
  const clip = svg.append("defs").append("clipPath").attr("id", clipId).append("rect").attr("fill", "white");
  const plot = svg.append("g").attr("clip-path", `url(#${clipId})`);
  const region = (tone, opacity) => plot.append("path").attr("fill", `var(--mrd-${tone})`).attr("fill-opacity", opacity);
  const unpaid = region("cold", 0.1);
  const paid = region("new", 0.12);
  const ahead = region("read", 0.16);
  const axis = svg.append("g");
  const savings = plot.append("line").attr("fill", "none").attr("stroke", "var(--mrd-new)").attr("stroke-width", 2.5);
  const cost = svg.append("path").attr("fill", "none").attr("stroke", "var(--mrd-cold)").attr("stroke-width", 2.5)
    .attr("stroke-linejoin", "round");
  const drop = svg.append("line").attr("fill", "none").attr("stroke", "var(--muted)").attr("stroke-dasharray", "3 3");
  const dot = svg.append("circle").attr("r", 4.5).attr("fill", "var(--bg)").attr("stroke", "var(--text)").attr("stroke-width", 2);
  const mark = svg.append("circle").attr("r", 3.5).attr("fill", "var(--mrd-new)");
  const label = (tone, text) => svg.append("text").attr("fill", `var(--mrd-${tone})`).attr("font-weight", 600).text(text);
  const unpaidLabel = label("cold", "Still unpaid");
  const paidLabel = label("new", "");
  const aheadLabel = label("read", "Net savings").attr("text-anchor", "end");
  const callout = svg.append("text").attr("class", "mrd-be-halo").attr("fill", "var(--text)");
  const textWidth = (text) => text.node().getComputedTextLength();
  let width, left, right, top, bottom, costY, unpaidWidth, aheadWidth, shown, target;

  function layout() {
    width = svg.node().clientWidth;
    const height = width < 420 ? 186 : 200;
    [left, right, top, bottom] = [8, width - 8, 6, height - 40];
    costY = top + 0.3 * (bottom - top);
    svg.attr("viewBox", `0 0 ${width} ${height}`).attr("height", height);
    x.range([left, right]);
    // Keep the full stroke of a savings line that runs along the floor.
    clip.attr("x", left - 2).attr("y", top).attr("width", right - left + 2).attr("height", bottom - top + 2);
    cost.attr("d", `M${left},${bottom}V${costY}H${right}`);

    axis.selectAll("*").remove();
    axis.append("line").attr("fill", "none").attr("stroke", "var(--mrd-border)")
      .attr("x1", left).attr("x2", right).attr("y1", bottom).attr("y2", bottom);
    const ticks = axis.selectAll("g").data([0, warmStart, warmEnd, CHART_REQUESTS]).join("g")
      .attr("transform", (d) => `translate(${x(d)},${bottom})`);
    ticks.filter((d) => d === 0 || d === CHART_REQUESTS).append("line").attr("fill", "none")
      .attr("stroke", "var(--mrd-border)").attr("y2", 5);
    ticks.append("text").attr("fill", "var(--muted)").attr("y", 19).attr("text-anchor", "middle").text((d) => d);
    // The typical warm stretch is a bracket under the axis, so the regions above keep their own colors.
    axis.append("path").attr("fill", "none").attr("stroke", "var(--mrd-read)").attr("stroke-opacity", 0.5)
      .attr("stroke-dasharray", "2 3").attr("d", `M${x(warmStart)},${bottom}V${top}M${x(warmEnd)},${bottom}V${top}`);
    axis.append("line").attr("fill", "none").attr("stroke", "var(--mrd-read)").attr("stroke-width", 3)
      .attr("stroke-linecap", "round").attr("x1", x(warmStart)).attr("x2", x(warmEnd)).attr("y1", bottom + 4).attr("y2", bottom + 4);
    const bandLabel = axis.append("text").attr("fill", "var(--mrd-read)").attr("font-weight", 600)
      .attr("x", x((warmStart + warmEnd) / 2)).attr("y", bottom + 19).attr("text-anchor", "middle");
    const room = x(warmEnd) - x(warmStart) - 28;
    for (const text of ["Typical warm stretch", "Typical stretch", "Typical"]) {
      if (textWidth(bandLabel.text(text)) <= room) break;
    }
    axis.append("text").attr("fill", "var(--muted)").attr("x", (left + right) / 2).attr("y", bottom + 36)
      .attr("text-anchor", "middle").text("Warm requests after the edit");
    [unpaidWidth, aheadWidth] = [unpaidLabel, aheadLabel].map(textWidth);
  }

  function draw(n) {
    shown = n;
    const crosses = n <= CHART_REQUESTS;
    // The rewrite cost sits at costY, and the savings line climbs toward it by this many pixels per request.
    const rate = (bottom - costY) / Math.max(n, 0.01);
    const lineX = (y) => x((bottom - y) / rate);
    const crossX = x(Math.min(n, CHART_REQUESTS));
    const endY = bottom - CHART_REQUESTS * rate;
    const markY = bottom - warmEnd * rate;
    // Set both changing texts before measuring either, so a frame lays out once.
    const share = paidShare(n);
    callout.text(`Break-even at ${target.label}${crosses ? "" : " →"}`);
    paidLabel.text(crosses ? "Paid back" : `${share[0].toUpperCase()}${share.slice(1)} paid back`);
    const calloutWidth = textWidth(callout);
    const paidWidth = textWidth(paidLabel);

    savings.attr("x1", left).attr("y1", bottom).attr("x2", right).attr("y2", endY);
    unpaid.attr("d", `M${left},${bottom}V${costY}H${crossX}${crosses ? "" : `V${endY}`}Z`);
    paid.attr("d", `M${left},${bottom}L${crossX},${crosses ? costY : endY}H${right}V${bottom}Z`);
    ahead.attr("d", crosses ? `M${crossX},${costY}L${right},${endY}V${costY}Z` : null);
    dot.attr("cx", crossX).attr("cy", costY).attr("visibility", crosses ? null : "hidden");
    drop.attr("x1", crossX).attr("x2", crossX).attr("y1", costY + 6).attr("y2", bottom)
      .attr("visibility", crosses ? null : "hidden");
    mark.attr("cx", x(warmEnd)).attr("cy", markY).attr("visibility", crosses ? "hidden" : null);

    const baseline = costY - 9;
    let start = right - calloutWidth;
    if (crosses && crossX - 9 - calloutWidth >= left) {
      start = crossX - 9 - calloutWidth;
    } else if (crosses) {
      // No room on the unpaid side, so sit right of where the savings line leaves the callout's row.
      start = Math.min(lineX(baseline - 12) + 9, start);
    }
    callout.attr("x", start).attr("y", baseline);

    // A region label shows only while the savings line leaves it room.
    const pad = 7;
    const place = (text, atX, atY, fits) => text.attr("x", atX).attr("y", atY).attr("visibility", fits ? null : "hidden");
    const unpaidStart = x(warmStart) + pad;
    place(unpaidLabel, unpaidStart, costY + 16, lineX(costY + 26) >= unpaidStart + unpaidWidth + pad);
    if (crosses) {
      // Stay left of the drop line when break-even lands near the right edge.
      const paidStart = (crossX > right - paidWidth - 2 * pad ? crossX : right) - pad - paidWidth;
      place(paidLabel, paidStart, bottom - 8, paidStart >= left + pad && lineX(bottom - 23) <= paidStart - pad);
    } else {
      // Break-even is off the chart, so mark how far the savings get by the end of a typical stretch.
      const markStart = x(warmEnd) + pad;
      const under = markY + 18;
      const over = bottom - x.invert(markStart + paidWidth) * rate - 7;
      place(paidLabel, markStart, under <= bottom - 6 ? under : over, true);
    }
    // Net savings takes the top corner once the wedge reaches it, and the callout's row before that.
    const aheadStart = right - pad - aheadWidth;
    const aheadY = [top + 13, baseline].find((y) => lineX(y - 10 - pad) <= aheadStart - pad
      && (y < baseline || start + calloutWidth + 2 * pad <= aheadStart));
    place(aheadLabel, right - pad, aheadY ?? top, crosses && aheadY !== undefined);
  }

  return {
    update(n, label, animate) {
      const from = shown;
      target = { n, label };
      svg.interrupt();
      if (!width) return;
      if (!animate || from === undefined) return draw(n);
      const step = d3.interpolateNumber(Math.log(Math.max(from, 0.01)), Math.log(Math.max(n, 0.01)));
      svg.transition().duration(450).ease(d3.easeCubicOut).tween("n", () => (t) => draw(t === 1 ? n : Math.exp(step(t))));
    },
    resize(force) {
      const next = svg.node().clientWidth;
      if (next < 120 || (next === width && !force)) return;
      svg.interrupt();
      layout();
      draw(target.n);
    },
  };
}

function mountBreakEven(root, index) {
  const fieldHtml = ({ tex, label, tone, bounds, step }, i) => {
    const id = `mrd-be-${index}-${i}`;
    return `<div class="mrd-be-field" style="--mrd-tone: var(--mrd-${tone})">
      <label for="${id}"><span class="mrd-tex" data-tex="${tex}"></span> ${label}</label>
      <input id="${id}" type="range" step="1">
      <input type="number" min="${bounds[0]}" max="${bounds[1]}" step="${step}" aria-label="${label}, exact value">
      ${i === 2 ? '<div class="mrd-be-quick" role="group" aria-label="Common price ratios"></div>' : ""}
    </div>`;
  };
  root.html(`
    ${cardHeader("When does a deletion pay off?", "One cold rewrite now, against a small saving on every later warm request")}
    <div class="mrd-toolbar"><div class="mrd-steps" role="group" aria-label="Break-even scenarios"></div></div>
    <div class="mrd-chart">
      <div class="mrd-prefix-eyebrow">First request after the edit</div>
      <div class="mrd-be-strip" aria-hidden="true">
        <span class="mrd-read"><b>Prefix</b></span>
        <span class="mrd-new"><b class="mrd-tex" data-tex="D"></b></span>
        <span class="mrd-cold"><b class="mrd-tex" data-tex="S"></b></span>
      </div>
      <div class="mrd-legend mrd-be-key">
        <span class="mrd-key mrd-read"><span>Prefix stays cached</span></span>
        <span class="mrd-key mrd-new"><span><span class="mrd-tex" data-tex="D"></span> deleted: saves <span class="mrd-tex" data-live="saving"></span> per request</span></span>
        <span class="mrd-key mrd-cold"><span><span class="mrd-tex" data-tex="S"></span> rewritten cold: costs <span class="mrd-tex" data-live="cost"></span> once</span></span>
      </div>
      <svg class="mrd-be-plot" fill="none" role="img"></svg>
      <div class="mrd-be-result">
        <div class="mrd-be-equation">
          <span class="mrd-tex" data-live="formula"></span><span class="mrd-tex" data-live="numbers"></span><span class="mrd-tex" data-live="answer"></span>
        </div>
        <p class="mrd-be-verdict"><strong></strong> <span></span></p>
        <p class="mrd-be-usd mathjax_ignore" hidden></p>
      </div>
    </div>
    <div class="mrd-be-controls">${BREAK_EVEN_FIELDS.map(fieldHtml).join("")}</div>
    <p class="mrd-note">Costs are in units of <span class="mrd-tex" data-tex="r"></span>, the price of reading one cached token. Typical remaining warm stretches in agent threads run ${WARM_STRETCH[0]} to ${WARM_STRETCH[1]} requests.</p>
    <div class="sr-only" role="status"></div>
  `);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const live = (name) => root.select(`[data-live="${name}"]`).node();
  const strip = root.select(".mrd-be-strip");
  const segments = strip.selectAll("span");
  const svg = root.select(".mrd-be-plot");
  const usd = root.select(".mrd-be-usd").node();
  const chart = drawBreakEvenChart(svg, index);
  let values = [...BREAK_EVEN_PRESETS[0].values];

  const presets = root.select(".mrd-steps").selectAll("button").data(BREAK_EVEN_PRESETS).join("button")
    .attr("type", "button").text((d) => d.label)
    .on("click", (_, d) => { values = [...d.values]; render({ animate: true }); });
  const quick = root.select(".mrd-be-quick").selectAll("button").data(QUICK_RATIOS).join("button")
    .attr("type", "button").text((d) => `${d}:1`)
    .on("click", (_, d) => { values[2] = d; render({ animate: true }); });
  const fields = root.selectAll(".mrd-be-field").nodes().map((node, i) => {
    const { slider, bounds } = BREAK_EVEN_FIELDS[i];
    const tokens = i < 2;
    const [range, number] = node.querySelectorAll("input");
    [range.min, range.max] = tokens ? slider.map(tokenIndex) : slider;
    range.addEventListener("input", () => {
      values[i] = tokens ? tokenStep(range.valueAsNumber) : range.valueAsNumber;
      render();
    });
    for (const type of ["input", "change", "blur"]) {
      number.addEventListener(type, () => {
        const value = number.valueAsNumber;
        if (Number.isFinite(value)) values[i] = clamp(tokens ? Math.round(value) : Math.round(value * 100) / 100, ...bounds);
        render({ editing: type === "input" ? number : null });
      });
    }
    return (value, editing) => {
      range.value = tokens ? tokenIndex(value) : value;
      range.setAttribute("aria-valuetext", tokens ? `${whole(value)} tokens` : `${value} to 1`);
      if (number !== editing) number.value = value;
    };
  });

  function render({ editing, animate = false } = {}) {
    const [deleted, suffix, ratio] = values;
    const rewrite = (ratio - 1) * suffix;
    const n = rewrite / deleted;
    const [relation, result, spoken] = breakEvenResult(n);
    const [tone, verdict, detail] = breakEvenVerdict(n);
    animate &&= !motion.matches;
    fields.forEach((field, i) => field(values[i], editing));
    presets.attr("aria-pressed", (d) => d.values.every((v, i) => v === values[i]));
    quick.attr("aria-pressed", (d) => d === ratio);

    strip.classed("is-animated", animate);
    segments.data([STRIP_PREFIX, deleted, suffix]).style("flex-grow", (d) => d);
    setMath(live("saving"), `${texToken("mn", whole(deleted))}\\,r`, `${whole(deleted)} <i>r</i>`);
    const cost = whole(rewrite);
    setMath(live("cost"), `${texToken("mn", cost)}\\,r`, `${cost} <i>r</i>`);
    setMath(live("formula"), ...BREAK_EVEN_FORMULA);
    setMath(
      live("numbers"),
      `\\displaystyle = (${ratio} - 1) \\cdot \\frac{${texToken("mn", whole(suffix), 'class="mrd-cold"')}}{${texToken("mn", whole(deleted), 'class="mrd-new"')}}`,
      `= (${ratio} &minus; 1) &times; <span class="mrd-cold">${whole(suffix)}</span> / <span class="mrd-new">${whole(deleted)}</span>`,
    );
    setMath(live("answer"), `${relation} ${texToken("mn", result, 'mathvariant="bold"')}`, `${RELATIONS[relation]} <b>${result}</b>`);
    root.select(".mrd-be-verdict strong").attr("class", tone ? `mrd-${tone}` : null).text(verdict);
    root.select(".mrd-be-verdict span").text(detail);
    usd.hidden = ratio !== 40;
    if (!usd.hidden) {
      const onceUsd = formatUsd(rewrite * OPUS_READ_USD);
      const saveUsd = formatUsd(deleted * OPUS_READ_USD);
      usd.textContent = `At Claude Opus 1h prices ($0.20/M read, $8.00/M write): costs ${onceUsd} once to save ${saveUsd} per request.`;
    }

    const summary = `Break-even after ${spoken} warm ${n === 1 ? "request" : "requests"}. ${verdict} ${detail}`;
    chart.update(n, spoken, animate);
    svg.attr("aria-label", `Savings from the deletion against the one-time rewrite cost over the next ${CHART_REQUESTS} warm requests. ${summary}`);
    root.select('[role="status"]').text(summary);
  }

  function typeset() {
    root.selectAll("[data-tex]").each(function () { setMath(this, this.dataset.tex); });
    render();
  }

  typeset();
  mathjaxReady.then(typeset);
  new ResizeObserver(() => chart.resize()).observe(svg.node());
  document.fonts.ready.then(() => chart.resize(true));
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

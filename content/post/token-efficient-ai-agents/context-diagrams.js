import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";

const LAYERS = [
  ["Compact tool schemas", "Fewer, smaller tool definitions (previous post)", "50% smaller", "/post/designing-functions-for-ai/", "foundation"],
  ["Freeze the system prompt", "Hold the front while warm, send edits as a tail diff", "99% warm hits", "#layer-1-freeze-the-system-prompt", "high"],
  ["Prune on the cache clock", "Drop media in batches, replace old text once cold", "3 busts vs. 20", "#layer-2-prune-on-the-cache-clock", "mid-high"],
  ["Compact while warm", "Fork the warm prefix and keep tool outputs recallable", "64% to 80% cheaper", "#layer-3-compact-while-the-cache-is-still-warm", "mid-low"],
  ["Keep bulk out of the prompt", "Spill big outputs to disk, filter loops in code", "50 KiB cap", "#layer-4-keep-bulk-out-of-the-prompt", "low"],
];

// Stream widths are schematic. The separate meter uses the actual cache share.
const BOUNDARIES = [0, 140, 430, 770, 1000];
const [, system, , tail, end] = BOUNDARIES;
const EDIT = system + 40;
const DIFF = (tail + end) / 2;
const GAP = 6;
const bytePercent = (byte) => 100 * byte / end;

const PREFIX_STEPS = [
  {
    button: "1. Warm hit",
    title: "Warm hit, bytes match before the clock runs out",
    caption: "The next request arrives 15 seconds later with identical leading bytes. Matching sweeps from byte 0 to the tail, only the new message writes, and the clock resets.",
    read: "~99% read from cache", written: "~1% new tail", hit: 99, mode: "warm",
    clockTime: "59:45", clockStatus: "Warm, resets to 60:00", clockFrac: 0.96, clockState: "warm",
    markerText: "Matched to tail", markerPos: bytePercent(tail),
  },
  {
    button: "2. Edit near front",
    title: "One line changed near the front while the clock is still warm",
    caption: "59 minutes are left on the clock, but one edited reply rule in AGENTS.md stops the scan early. Tools stay cached while all 195 messages behind it write cold.",
    read: "5.8% read (12,934 tokens)", written: "94.2% written cold (210,982 tokens at 40x)",
    hit: 100 * 12934 / (12934 + 210982), cold: true, mode: "edit",
    clockTime: "59:45", clockStatus: "Clock warm, byte broke", clockFrac: 0.96, clockState: "warn",
    markerText: "1st changed byte", markerPos: bytePercent(EDIT),
  },
  {
    button: "3. Clock runs out",
    title: "Identical bytes, but the cache clock ran out",
    caption: "Not a single byte changed, yet 65 minutes passed and the provider evicted the prefix. Matching stops at byte 0, the whole request writes cold, and a fresh clock starts.",
    read: "0% read from cache", written: "100% written cold (40x)", hit: 0, cold: true, mode: "expired",
    clockTime: "00:00", clockStatus: "65m idle, expired", clockFrac: 0, clockState: "expired",
    markerText: "Expired at byte 0", markerPos: 0,
  },
  {
    button: "4. Edit at tail",
    title: "Hold the front, append the edit at the tail",
    caption: "The leading system prompt stays byte-for-byte frozen while warm. The edit rides after the new user message as a short diff, the clock resets, and 48 of 48 turns obeyed.",
    read: "98.6% to 99.0% read from cache", written: "~1% tail + diff",
    hit: (98.6 + 99.0) / 2, diff: true, mode: "diff",
    clockTime: "59:45", clockStatus: "Warm, resets to 60:00", clockFrac: 0.96, clockState: "warm",
    markerText: "Matched to tail", markerPos: bytePercent(tail),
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
    display: grid;
    grid-template-areas: "stream clock";
    grid-template-columns: minmax(0, 1fr) 148px;
    gap: var(--space-sm);
  }
  .mrd-prefix-stream { grid-area: stream; --mrd-stop: var(--mrd-read); }
  .mrd-prefix:is([data-mode="edit"], [data-mode="expired"]) .mrd-prefix-stream { --mrd-stop: var(--mrd-cold); }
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
  .mrd-prefix-stream svg { display: block; width: 100%; }
  .mrd-cached { height: 18px; }
  .mrd-card .mrd-cached rect {
    fill: var(--mrd-read);
    fill-opacity: .34;
    stroke: var(--mrd-read);
    vector-effect: non-scaling-stroke;
    transition: fill .3s, stroke .3s;
  }
  .mrd-card [data-mode="expired"] .mrd-cached rect {
    fill: transparent;
    stroke: var(--mrd-neutral);
    stroke-dasharray: 4 3;
  }
  .mrd-evicted { margin-inline-start: var(--space-xs); }
  .mrd-byte-compare { position: relative; height: 18px; }
  .mrd-match-bridge {
    position: absolute;
    inset: 2px auto 2px 0;
    width: var(--mrd-scan);
    border-block: 1px dashed var(--mrd-read);
    background: repeating-linear-gradient(90deg, transparent 0 5px,
      color-mix(in srgb, var(--mrd-read) 36%, transparent) 5px 6px);
    overflow: hidden;
  }
  .mrd-match-bridge::after {
    content: "";
    position: absolute;
    inset: 0 0 0 auto;
    width: 2px;
    background: var(--mrd-read);
  }
  [data-mode="expired"] .mrd-match-bridge { visibility: hidden; }
  .mrd-expiry { display: block; text-align: center; color: var(--muted); font-size: var(--fs-2xs); }
  .mrd-mismatch {
    position: absolute;
    inset-inline-start: var(--mrd-position);
    transform: translateX(-50%);
    padding-inline: var(--space-3xs);
    border-radius: var(--r-sm);
    background: var(--bg);
    color: var(--mrd-cold);
    font: 700 var(--fs-xs)/18px var(--mono);
  }
  .mrd-stream { position: relative; padding-top: 25px; }
  .mrd-stream svg { height: 24px; overflow: hidden; border-radius: 4px; }
  .mrd-stream rect, .mrd-meter rect, .mrd-bar rect { fill: currentColor; }
  .mrd-unmatched { color: var(--line); }
  [data-mode="edit"] .mrd-unmatched, [data-mode="expired"] .mrd-unmatched { color: var(--mrd-cold); }
  .mrd-stream .mrd-matched {
    position: absolute;
    inset: auto 0 0;
    clip-path: inset(0 calc(100% - var(--mrd-scan)) 0 0);
  }
  .mrd-stream::after {
    content: "";
    position: absolute;
    inset-block: 22px 0;
    inset-inline-start: var(--mrd-scan);
    border-inline-start: 1px solid var(--bg);
    border-inline-end: 2px solid var(--mrd-stop);
  }
  .mrd-marker {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: var(--mrd-position);
    /* Anchor at the same fraction of the pill, so neither edge can leave the stream. */
    transform: translateX(calc(-1 * var(--mrd-position)));
    width: max-content;
    max-width: 100%;
    padding: 1px var(--space-2xs);
    border: 1px solid currentColor;
    border-radius: var(--r-sm);
    background: var(--bg);
    color: var(--mrd-stop);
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
  .mrd-meter { display: block; width: 100%; height: 7px; margin-block: var(--space-sm) var(--space-xs); border-radius: 999px; overflow: hidden; }

  .mrd-clock {
    --mrd-clock-tone: var(--mrd-read);
    grid-area: clock;
    display: grid;
    grid-template-areas: "label" "dial" "details";
    align-content: center;
    justify-items: center;
    gap: var(--space-3xs) var(--space-xs);
    padding-inline-start: var(--space-sm);
    border-inline-start: 1px solid var(--line);
    text-align: center;
  }
  .mrd-clock:is([data-state="warn"], [data-state="expired"]) { --mrd-clock-tone: var(--mrd-cold); }
  .mrd-clock-label { grid-area: label; display: flex; align-items: center; gap: var(--space-3xs); }
  .mrd-clock-label .mrd-pill { white-space: nowrap; }
  .mrd-card .mrd-clock-dial { grid-area: dial; width: 86px; fill: none; }
  .mrd-clock-ticks { stroke: var(--mrd-neutral); }
  .mrd-clock-track { stroke: var(--line); transition: stroke .65s; }
  [data-state="expired"] .mrd-clock-track { stroke: color-mix(in srgb, var(--mrd-cold) 35%, var(--line)); }
  .mrd-clock-arc { stroke: var(--mrd-read); transition: stroke-dashoffset .65s ease-in-out; }
  .mrd-clock-hand {
    stroke: var(--text-2);
    transform-origin: 48px 48px;
    transition: transform .65s ease-in-out;
  }
  .mrd-clock-pin { fill: var(--text-2); }
  .mrd-clock-details { grid-area: details; }
  .mrd-clock-time { display: block; color: var(--text); font: 700 var(--fs-md)/1.2 var(--mono); }
  .mrd-clock-status {
    display: inline-block;
    margin-block-start: var(--space-3xs);
    padding: 2px var(--space-3xs);
    border-radius: var(--r-sm);
    background: color-mix(in srgb, var(--mrd-clock-tone) 9%, var(--bg));
    color: var(--mrd-clock-tone);
    font: 500 var(--fs-2xs)/1.25 var(--body);
  }
  @container (width < 520px) {
    .mrd-prefix { grid-template-areas: "clock" "stream"; grid-template-columns: minmax(0, 1fr); }
    .mrd-clock {
      grid-template-areas: "dial label" "dial details";
      grid-template-columns: 54px minmax(0, 1fr);
      align-items: center;
      justify-items: start;
      padding: 0 0 var(--space-xs);
      border-inline-start: 0;
      border-block-end: 1px solid var(--line);
      text-align: start;
    }
    .mrd-card .mrd-clock-dial { width: 54px; }
  }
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

function drawCacheClock(clock) {
  const ticks = Array.from({ length: 12 }, (_, i) =>
    `<line x1="48" x2="48" y1="17" y2="${i % 3 === 0 ? 23 : 21}" fill="none" transform="rotate(${30 * i} 48 48)"/>`
  ).join("");
  clock.html(`
    <div class="mrd-clock-label"><strong class="mrd-panel-label">Cache clock</strong><span class="mrd-pill">1h TTL</span></div>
    <svg class="mrd-clock-dial" viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <circle class="mrd-clock-track" cx="48" cy="48" r="38" fill="none" stroke-width="7"/>
      <circle class="mrd-clock-arc" cx="48" cy="48" r="38" fill="none" stroke-width="7"
        pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 48 48)"/>
      <g class="mrd-clock-ticks" stroke-width="1.4" stroke-linecap="round">${ticks}</g>
      <line class="mrd-clock-hand" x1="48" y1="53" x2="48" y2="25" fill="none" stroke-width="2.3" stroke-linecap="round"/>
      <circle class="mrd-clock-pin" cx="48" cy="48" r="3"/>
    </svg>
    <div class="mrd-clock-details"><span class="mrd-clock-time"></span><span class="mrd-clock-status"></span></div>
  `);
  const arc = clock.select(".mrd-clock-arc");
  const hand = clock.select(".mrd-clock-hand");
  const time = clock.select(".mrd-clock-time");
  const status = clock.select(".mrd-clock-status");
  return (step) => {
    const elapsed = 1 - step.clockFrac;
    clock.attr("data-state", step.clockState);
    arc.style("stroke-dashoffset", 100 * elapsed);
    hand.style("transform", `rotate(${360 * elapsed}deg)`);
    time.text(step.clockTime);
    status.text(step.clockStatus);
  };
}

function drawPrefix(chart) {
  chart.html(`
    <div class="mrd-prefix">
      <div class="mrd-clock"></div>
      <div class="mrd-prefix-stream" aria-hidden="true">
        <div class="mrd-stream-labels"></div>
        <div class="mrd-panel-label">Cached prefix (previous request)<span class="mrd-evicted mrd-cold" hidden>evicted</span></div>
        <svg class="mrd-cached" viewBox="0 0 ${end} 18" preserveAspectRatio="none" fill="none"></svg>
        <div class="mrd-byte-compare">
          <div class="mrd-match-bridge"></div>
          <span class="mrd-mismatch" hidden>!=</span>
          <span class="mrd-expiry" hidden>Same bytes, nothing left in cache</span>
        </div>
        <div class="mrd-panel-label">Next request</div>
        <div class="mrd-stream">
          <span class="mrd-marker"></span>
          <svg class="mrd-request" viewBox="0 0 ${end} 24" preserveAspectRatio="none" fill="none"></svg>
          <svg class="mrd-matched" viewBox="0 0 ${end} 24" preserveAspectRatio="none" fill="none"></svg>
        </div>
        <div class="mrd-stream-ends"><span>byte 0</span><span class="mrd-tail"><span>New</span><span class="mrd-diff-label" hidden>Diff</span></span></div>
        <svg class="mrd-meter" viewBox="0 0 100 7" preserveAspectRatio="none" fill="none"></svg>
      </div>
    </div>
  `);
  const layout = chart.select(".mrd-prefix");
  const scan = layout.select(".mrd-prefix-stream");
  const updateClock = drawCacheClock(layout.select(".mrd-clock"));
  scan.select(".mrd-tail").style("--mrd-tail-width", `${bytePercent(end - tail)}%`);
  const bounds = d3.pairs(BOUNDARIES);
  scan.select(".mrd-stream-labels").style("grid-template-columns", bounds.map(([a, b]) => `minmax(0, ${b - a}fr)`).join(" "))
    .selectAll("span").data(["Tools", "System prompt", "Conversation", "Tail"]).join("span").text((d) => d);
  const strips = bounds.map(([a, b]) => [a, b === end ? b : b - GAP]);
  const cached = strips.slice(0, -1);
  function drawStrips(svg, data, tone, height, y = 0) {
    return svg.append("g").selectAll("rect").data(data).join("rect")
      .attr("class", tone).attr("x", ([a]) => a).attr("y", y).attr("width", ([a, b]) => b - a).attr("height", height);
  }
  drawStrips(scan.select(".mrd-cached"), cached, null, 16, 1);
  drawStrips(scan.select(".mrd-matched"), cached, "mrd-read", 24);
  const request = scan.select(".mrd-request");
  drawStrips(request, strips, "mrd-unmatched", 24);
  const freshTail = drawStrips(request, [[tail, end]], "mrd-new", 24);
  const diff = drawStrips(request, [[DIFF, end]], "mrd-new", 24).attr("opacity", 0.7);
  const meter = scan.select(".mrd-meter");
  const writtenShare = meter.append("rect").attr("height", 7).attr("width", 100);
  const hitShare = meter.append("rect").attr("class", "mrd-read").attr("height", 7);

  return (step, change) => {
    const position = `${step.markerPos}%`;
    const expired = step.mode === "expired";
    layout.attr("data-mode", step.mode).style("--mrd-position", position);
    scan.select(".mrd-marker").text(step.markerText);
    scan.select(".mrd-mismatch").property("hidden", step.mode !== "edit");
    scan.selectAll(".mrd-evicted, .mrd-expiry").property("hidden", !expired);
    scan.select(".mrd-diff-label").property("hidden", !step.diff);
    // Clip the green blocks and grow the bridge from one cursor so both rows scan in sync.
    change(scan.interrupt().style("--mrd-scan", "0%")).style("--mrd-scan", position);
    freshTail.attr("visibility", step.cold ? "hidden" : null).attr("width", (step.diff ? DIFF - GAP : end) - tail);
    diff.attr("visibility", step.diff ? null : "hidden");
    writtenShare.attr("class", step.cold ? "mrd-cold" : "mrd-new");
    change(hitShare).attr("width", step.hit);
    updateClock(step);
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
    title: "How a prompt cache matches bytes and counts down",
    subtitle: "A hit needs two things: identical leading bytes from byte 0, and time left on the cache clock",
    legend: [["read", "Read from cache (1x)"], ["cold", "Written cold (40x)"], ["new", "New tail"]],
    note: "Schematic byte stream with a 1-hour cache clock. Step 2 shows one 15-second production trace (12,934 read, 210,982 written). Step 4 shows the live Opus hold test across 15 edits.",
    steps: PREFIX_STEPS,
    interval: 4400,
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

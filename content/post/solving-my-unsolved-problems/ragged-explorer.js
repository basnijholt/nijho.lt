import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const PRESETS = [
  ["hello world", "", "ragged arrays rock"],
  ["pipefunc maps python functions", "", "ragged arrays store variable length rows without padding",
    "fast", "offsets slice flat values back into docs", "zero waste"],
];
const MAX_DOCS = 8;
const ROUTE_HEIGHT = 50;
const MEMORY_HEIGHT = 24;
const linkVertical = d3.linkVertical();
const STYLE_ID = "rg-explorer-styles";
const TONE = ["teal", "purple", "orange", "blue", "rose", "olive", "bronze", "slate"];
const tone = (i) => `var(--rg-${TONE[i]})`;
const mounted = new WeakSet();
let nextMount = 0;

const CSS = `
  .rg-explorer {
    color-scheme: light;
    --rg-surface: var(--mr-surface, var(--surface, light-dark(#f8fafc, #111827)));
    --rg-bg: var(--mr-bg, var(--bg, light-dark(#ffffff, #0b1120)));
    --rg-line: var(--mr-border, var(--line, light-dark(#cbd5e1, #334155)));
    --rg-text: var(--mr-text, var(--text, light-dark(#0f172a, #e2e8f0)));
    --rg-muted: var(--mr-text-muted, var(--muted, light-dark(#475569, #94a3b8)));
    --rg-accent: var(--mr-accent, var(--accent, light-dark(#2563eb, #60a5fa)));
    --rg-teal: light-dark(#0b5d56, #5eead4);
    --rg-orange: light-dark(#9a3412, #fdba74);
    --rg-purple: light-dark(#583676, #d8b6f1);
    --rg-blue: light-dark(#174e85, #99c9ff);
    --rg-rose: light-dark(#862653, #f4abc7);
    --rg-olive: light-dark(#495619, #d6e195);
    --rg-bronze: light-dark(#6c4814, #e6c58f);
    --rg-slate: light-dark(#315163, #acd2dc);
    --rg-body: var(--body, var(--mr-font, system-ui, -apple-system, sans-serif));
    --rg-mono: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    container-type: inline-size;
    min-width: 0;
    padding: clamp(8px, 2.5%, 18px);
    border: 1px solid var(--rg-line);
    border-radius: var(--r, 14px);
    background: var(--rg-surface);
    color: var(--rg-text);
    font: 13px/1.4 var(--rg-body);
    overflow-wrap: anywhere;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) .rg-explorer { color-scheme: dark; }
  }
  :root[data-theme="dark"] .rg-explorer { color-scheme: dark; }
  .rg-explorer *, .rg-explorer { box-sizing: border-box; }
  .rg-explorer [hidden] { display: none !important; }
  .rg-explorer :is(button, input) {
    min-width: 0;
    max-width: 100%;
    min-height: 30px;
    margin: 0;
    border: 1px solid var(--rg-line);
    border-radius: var(--r-sm, 8px);
    background: var(--rg-bg);
    color: var(--rg-text);
    font: inherit;
  }
  .rg-explorer input { width: 100%; padding: 6px 8px; }
  .rg-explorer input::placeholder { color: var(--rg-muted); opacity: 1; }
  .rg-explorer input::-webkit-search-cancel-button { appearance: none; }
  .rg-explorer button { padding: 4px 8px; text-align: left; cursor: pointer; }
  .rg-explorer button:disabled { color: var(--rg-muted); cursor: default; }
  .rg-explorer button:not(:disabled):hover { border-color: var(--rg-muted); }
  .rg-explorer :is(button, input):focus-visible {
    z-index: 3;
    outline: 2px solid var(--rg-accent);
    outline-offset: 2px;
  }
  .rgx-toolbar, .rgx-controls, .rgx-search, .rgx-tools, .rgx-title, .rgx-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
  }
  .rgx-toolbar { justify-content: space-between; gap: 8px 12px; }
  .rgx-search { flex: 1 1 19rem; }
  .rgx-search-box { position: relative; flex: 1 1 13rem; min-width: 0; }
  .rg-explorer .rgx-search-box input { min-height: 35px; padding-right: 34px; }
  .rg-explorer .rgx-clear {
    position: absolute;
    inset: 3px 3px 3px auto;
    min-height: 0;
    min-width: 28px;
    padding: 0;
    text-align: center;
    font-size: 17px;
    line-height: 1;
  }
  .rgx-badge {
    padding: 3px 7px;
    border: 1px solid var(--rg-line);
    border-radius: 999px;
    background: var(--rg-bg);
    color: var(--rg-muted);
    font-size: 11px;
    font-weight: 600;
  }
  .rgx-controls { gap: 6px; }
  .rgx-segments { display: flex; flex-wrap: wrap; gap: 2px; }
  .rgx-segments button { flex: 1 1 auto; font-size: 12px; }
  .rg-explorer .rgx-controls button:is([aria-pressed="true"], [aria-expanded="true"]) {
    background: var(--rg-text);
    border-color: var(--rg-text);
    color: var(--rg-bg);
  }
  .rgx-editor {
    display: grid;
    gap: 8px;
    margin-top: 10px;
    padding: 8px;
    border: 1px solid var(--rg-line);
    border-radius: var(--r-sm, 8px);
  }
  .rgx-edit-rows { display: grid; gap: 6px; }
  .rgx-edit-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px; }
  .rgx-edit-row label { color: var(--rg-tone); font-weight: 700; }
  .rgx-edit-row button { min-width: 30px; text-align: center; }
  .rgx-stage {
    margin-top: 10px;
    padding: 9px 4px 0;
    border-top: 1px solid var(--rg-line);
  }
  .rgx-title { justify-content: space-between; margin-bottom: 7px; }
  .rgx-title strong { font-weight: 700; }
  .rgx-step, .rgx-meta, .rgx-code { font: 11px/1.4 var(--rg-mono); }
  .rgx-step { margin-right: 5px; color: var(--rg-muted); }
  .rgx-meta { display: block; color: var(--rg-muted); }
  .rgx-physical { margin-top: 12px; padding-top: 9px; border-top: 1px solid var(--rg-line); }
  .rgx-rows { display: grid; gap: 5px; }
  .rgx-row { display: grid; grid-template-columns: minmax(0, 6.6rem) minmax(0, 1fr); gap: 6px; }
  .rgx-chunks { display: flex; flex-wrap: wrap; align-items: stretch; gap: 4px; }
  .rg-explorer .rgx-data {
    --rgx-fill: color-mix(in srgb, var(--rg-tone) 7%, var(--rg-bg));
    background: var(--rgx-fill);
    color: var(--rg-tone);
  }
  .rg-explorer .rgx-row-head { justify-self: stretch; align-self: start; font-weight: 700; }
  .rgx-word { display: block; font: 600 12px/1.35 var(--rg-mono); }
  .rg-explorer .rgx-empty { border-style: dashed; font: 11px/1.35 var(--rg-mono); }
  .rg-explorer .rgx-dim { background: var(--rg-bg); color: var(--rg-muted); }
  .rg-explorer .rgx-match { box-shadow: inset 0 0 0 2px var(--rg-accent); }
  .rg-explorer .rgx-hovered, .rgx-masked.rgx-hovered {
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--rg-tone, var(--rg-text)) 57%, var(--rg-bg));
  }
  .rg-explorer .rgx-selected, .rgx-masked.rgx-selected { box-shadow: inset 0 0 0 2px var(--rg-tone, var(--rg-text)); }
  .rg-explorer .rgx-match.rgx-selected {
    box-shadow: inset 0 0 0 2px var(--rg-accent), inset 0 0 0 4px var(--rg-bg);
  }
  .rgx-bridge { position: relative; height: ${ROUTE_HEIGHT}px; }
  .rgx-bridge.has-memory { height: ${ROUTE_HEIGHT + MEMORY_HEIGHT}px; }
  .rg-x-links { display: block; width: 100%; height: 100%; overflow: hidden; pointer-events: none; }
  .rgx-bridge-ink path, .rgx-memory-tick { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .rgx-link-badge rect { fill: var(--rg-surface); stroke: var(--rg-tone); }
  .rgx-link-badge text { fill: var(--rg-tone); font: 600 11px/1 var(--rg-mono); }
  .rgx-memory-region { fill: color-mix(in srgb, var(--rg-tone) 24%, var(--rg-bg)); stroke: var(--rg-tone); }
  .rgx-memory-buttons { position: absolute; inset: auto 1px 0; height: ${MEMORY_HEIGHT}px; }
  .rg-explorer .rgx-memory-button {
    position: absolute;
    top: 0;
    height: 100%;
    min-height: 0;
    padding: 0;
    border: 0;
    border-radius: 3px;
    background: transparent;
  }
  .rgx-memory-button.rgx-hovered, .rgx-memory-button.rgx-selected { box-shadow: inset 0 0 0 2px var(--rg-tone); }
  .rgx-storage { display: grid; gap: 8px; }
  .rgx-key { color: var(--rg-muted); font: 600 12px/1.4 var(--rg-mono); }
  .rgx-map-labels, .rgx-totals { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
  .rgx-map-labels { justify-content: space-between; margin-bottom: 4px; }
  .rgx-offsets { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 2.65rem); gap: 4px; }
  .rg-explorer .rgx-offset { padding: 3px 1px; text-align: center; font: 600 12px/1.35 var(--rg-mono); }
  .rgx-values {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 5.3rem), 1fr));
    border: 1px solid var(--rg-line);
    border-radius: var(--r-sm, 8px);
  }
  .rgx-slot { position: relative; display: flex; min-width: 0; }
  .rg-explorer .rgx-value { flex: 1; padding-inline: 6px; border-width: 0 1px 1px 0; border-radius: 0; }
  .rgx-boundary {
    position: absolute;
    z-index: 2;
    inset: 0 auto 0 0;
    width: 3px;
    transform: translateX(-50%);
    background: var(--rg-tone);
    pointer-events: none;
  }
  .rgx-boundary.is-end { left: 100%; }
  .rgx-boundary.is-empty { width: 5px; border: 1px dashed var(--rg-bg); border-radius: 8px; }
  .rgx-boundary.is-active { box-shadow: 0 0 0 1px var(--rg-bg), 0 0 0 2px var(--rg-tone); }
  .rgx-no-values { padding: 7px; color: var(--rg-muted); background: var(--rg-bg); }
  .rgx-matrix-scroll { overflow: auto; padding: 4px; margin: -4px; }
  .rgx-matrix {
    display: grid;
    grid-template-columns: repeat(var(--rgx-cols), minmax(38px, 1fr));
    gap: 2px;
    min-width: min-content;
  }
  .rg-explorer .rgx-matrix button { padding: 3px; text-align: center; }
  .rgx-matrix .rgx-word { font-size: 11px; }
  .rgx-masked {
    display: grid;
    place-items: center;
    min-width: 0;
    min-height: 28px;
    padding: 2px;
    border: 1px solid var(--rg-line);
    border-radius: var(--r-sm, 8px);
    background: repeating-linear-gradient(135deg, var(--rg-bg) 0 4px, var(--rg-line) 4px 5px);
    color: var(--rg-text);
    font: 500 10px/1.2 var(--rg-body);
  }
  .rgx-masked span { background: var(--rg-bg); border-radius: 2px; }
  .rgx-footprint { display: grid; gap: 4px; }
  .rgx-foot { justify-content: space-between; gap: 1px 8px; }
  .rgx-foot-meter { display: block; width: 100%; height: 7px; }
  .rgx-totals button { min-width: 30px; padding: 3px 6px; text-align: center; font: 600 12px/1.35 var(--rg-mono); }
  .rgx-inspector {
    display: grid;
    gap: 4px;
    margin-top: 10px;
    padding: 8px 10px;
    border: 1px solid var(--rg-line);
    border-left: 3px solid var(--rg-accent);
    border-radius: var(--r-sm, 8px);
    background: var(--rg-bg);
  }
  .rgx-inspector strong { font-size: 12px; }
  .rgx-inspector [role="status"] { white-space: pre-line; }
  @container (width < 500px) {
    .rgx-row { grid-template-columns: minmax(0, 4.2rem) minmax(0, 1fr); }
    .rgx-title { justify-content: flex-start; }
    .rgx-chunks button { padding-inline: 5px; }
  }
`;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function button(className, text, label) {
  const node = element("button", className, text);
  node.type = "button";
  if (label) node.setAttribute("aria-label", label);
  return node;
}

function layout(docs) {
  const cells = [];
  const rows = docs.map((doc, i) => {
    const start = cells.length;
    const chunks = (doc.match(/\S+/gu) ?? []).map((word, j) => {
      const cell = { type: "cell", i, j, k: cells.length, word, score: Array.from(word).length };
      cells.push(cell);
      return cell;
    });
    const end = cells.length;
    return { type: "row", i, start, end, chunks, sum: d3.sum(chunks, (cell) => cell.score) };
  });
  const max = d3.max(rows, (row) => row.chunks.length);
  const slots = rows.length * max;
  const masked = slots - cells.length;
  return {
    rows, cells, max, slots, masked, offsets: [0, ...rows.map(({ end }) => end)],
    waste: slots ? Math.round(100 * masked / slots) : 0,
  };
}

const keyOf = (item) => !item ? "" : item.type === "cell" ? `cell:${item.k}` :
  item.type === "row" ? `row:${item.i}` : `offset:${item.index}`;
const matchCount = (n) => `${n} ${n === 1 ? "match" : "matches"}`;
const slice = ({ start, end }) => `[${start}:${end}]`;
const literal = (items) => `[${items.map((item) => JSON.stringify(item)).join(", ")}]`;

function findMatches(query, { rows, cells }) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  if (/^(?:empty|len\s*=\s*0)$/.test(q)) return rows.filter(({ start, end }) => start === end);
  const row = /^(?:doc|row)\s+(\d+)$/.exec(q);
  if (row) {
    const item = rows[+row[1]];
    return !item ? [] : item.chunks.length ? item.chunks : [item];
  }
  const coords = /^(\d+)\s*,\s*(\d+)$/.exec(q.startsWith("[") && q.endsWith("]") ? q.slice(1, -1).trim() : q);
  if (coords) return cells.filter(({ i, j }) => i === +coords[1] && j === +coords[2]);
  const flat = /^(?:k\s*=\s*|flat\s+|#\s*)(\d+)$/.exec(q);
  if (flat) return cells.filter(({ k }) => k === +flat[1]);
  const len = /^(?:len\s*)?(>=|<=|>|<|=)\s*(\d+)$/.exec(q);
  if (len) {
    const n = +len[2];
    const tests = { ">=": (s) => s >= n, "<=": (s) => s <= n, ">": (s) => s > n, "<": (s) => s < n, "=": (s) => s === n };
    return cells.filter(({ score }) => tests[len[1]](score));
  }
  return cells.filter(({ word }) => word.toLowerCase().includes(q));
}

function inspectSelection(item, { rows, cells, offsets }, padded) {
  if (item.type === "cell") {
    const { i, j, k, word, score } = item;
    return `chunks[${i}, ${j}] = ${JSON.stringify(word)} -> flat k = offsets[${i}] + ${j} = ${k} -> values[${k}], score_chunk = ${score} (feeds total[${i}] = ${rows[i].sum})${padded ? `. Padded cell: [${i}, ${j}].` : ""}`;
  }
  if (item.type === "row") {
    const { i, start, end, chunks, sum } = rows[item.i];
    const parts = `doc ${i}: offsets[${i}:${i + 2}] = [${start}, ${end}] -> values${slice(rows[i])} = ${literal(chunks.map(({ word }) => word))}`;
    const scores = chunks.length ? ` -> scores = ${literal(chunks.map(({ score }) => score))}` : " (zero slots stored, no mask needed)";
    return `${parts}${scores} -> total[${i}] = ${sum}${padded ? `. Padded row: ${i}.` : ""}`;
  }
  const { index } = item;
  const k = offsets[index];
  const before = rows[index - 1];
  const after = rows[index];
  const prefix = before ? `boundary after doc ${before.i}${before.start === before.end ? ` (empty ${slice(before)})` : ""}` : "first boundary";
  const suffix = after ? `, starts doc ${after.i} (${slice(after)}) at ${k < cells.length ? `values[${k}]` : "the end of values"}` : ", end of values";
  return `offsets[${index}] = ${k} -> ${prefix}${suffix}`;
}

function offsetIndices(item) {
  if (!item) return [];
  if (item.type === "offset") return [item.index];
  return item.type === "row" ? [item.i, item.i + 1] : [item.i];
}

function bridgeGraphic(host, id) {
  const clipId = `${id}-bridge-clip`;
  const svg = d3.select(host).append("svg").attr("class", "rg-x-links").attr("aria-hidden", "true");
  const clip = svg.append("defs").append("clipPath").attr("id", clipId)
    .append("path").attr("clip-rule", "evenodd");
  const ink = svg.append("g").attr("class", "rgx-bridge-ink").attr("clip-path", `url(#${clipId})`);
  const track = svg.append("g").attr("class", "rgx-memory-track");
  const slots = svg.append("g");
  const ticks = svg.append("g");
  const badge = svg.append("g").attr("class", "rgx-link-badge");
  badge.append("rect").attr("height", 20).attr("rx", 10).attr("y", 24);
  badge.append("text").attr("y", 34).attr("text-anchor", "middle").attr("dominant-baseline", "central");
  return { host, svg, clip, ink, track, slots, ticks, badge };
}

function drawBridge(bridge, { rows, offsets, cells }, selected, hovered, matches, duration) {
  const { host, svg, clip, ink, track, slots, ticks, badge, buttons, values, controls, boundaries } = bridge;
  const { left, width } = host.getBoundingClientRect();
  if (!width) return;
  const rects = values.map((node) => node.getBoundingClientRect());
  const n = cells.length;
  const wrapped = n > 1 && rects[0].top !== rects.at(-1).top;
  host.classList.toggle("has-memory", wrapped);
  buttons.hidden = !wrapped;
  const height = ROUTE_HEIGHT + (wrapped ? MEMORY_HEIGHT : 0);
  svg.attr("viewBox", `0 0 ${width} ${height}`);

  // Every target is on the bridge's bottom edge, never inside a grid row.
  const boundary = wrapped ? (k) => 1 + k / n * (width - 2) :
    (k) => n ? (k === n ? rects.at(-1).right : rects[k].left) - left : 1;
  const top = ROUTE_HEIGHT;
  const primary = offsetIndices(selected);
  const preview = offsetIndices(hovered?.type === "cell" ? rows[hovered.i] : hovered);
  const empty = [selected, hovered].find((item) => item?.type === "row" && item.start === item.end);
  const label = empty ? `doc ${empty.i} ${slice(empty)}` : "";
  const labelWidth = Math.min(width, label.length * 7 + 14);
  const labelX = empty ? Math.max(labelWidth / 2, Math.min(boundary(empty.start), width - labelWidth / 2)) : 0;
  const labelLeft = labelX - labelWidth / 2;
  const box = (x, y, w, h) => `M${x},${y}h${w}v${h}h${-w}Z`;
  // Cut a hole in the routing layer for the badge instead of painting a label over a line.
  clip.attr("d", box(0, 0, width, top) + (empty ? box(labelLeft, 23, labelWidth, 22) : ""));
  badge.attr("display", empty ? null : "none").style("--rg-tone", empty ? tone(empty.i) : null);
  badge.select("rect").attr("x", labelLeft).attr("width", labelWidth);
  badge.select("text").attr("x", labelX).text(label);

  const paths = offsets.map((k, p) => {
    const { left: x, width: w } = controls[p].getBoundingClientRect();
    const active = primary.includes(p);
    const hint = preview.includes(p);
    const color = tone((active ? selected.i : hint ? hovered.i : null) ?? boundaries.get(k));
    return { id: `offset:${p}`, d: linkVertical({ source: [x + w / 2 - left, 0], target: [boundary(k), top] }),
      color, weight: active ? 2.8 : hint ? 2 : 1.25, opacity: active ? 1 : hint ? 0.76 : 0.4 };
  });
  const brackets = new Map();
  const hoverRow = hovered?.i == null ? null : rows[hovered.i];
  for (const [row, active] of [[hoverRow, false], [selected?.type === "row" ? selected : null, true]]) {
    if (!row || row.start === row.end) continue;
    const y = top - 2;
    const d = `M${boundary(row.start)},${y}v-6H${boundary(row.end)}v6`;
    brackets.set(row.i, { id: `row:${row.i}:bracket`, d, color: tone(row.i), weight: active ? 2.5 : 1.6, opacity: active ? 1 : 0.68 });
  }
  paths.push(...brackets.values());
  ink.selectAll("path").data(paths, (d) => d.id).join(
    (enter) => enter.append("path").attr("opacity", 0),
  ).interrupt().attr("d", (d) => d.d).attr("data-link", (d) => d.id).attr("stroke", (d) => d.color)
    .attr("data-emphasis", (d) => d.opacity === 1 ? "selected" : d.opacity > 0.4 ? "hovered" : null)
    .transition().duration(duration).attr("stroke-width", (d) => d.weight).attr("opacity", (d) => d.opacity);

  const memoryRows = wrapped ? rows.filter(({ start, end }) => start < end) : [];
  track.selectAll("rect").data(memoryRows, (d) => d.i).join("rect").attr("class", "rgx-memory-region")
    .style("--rg-tone", ({ i }) => tone(i)).attr("x", ({ start }) => boundary(start)).attr("y", top + 0.5)
    .attr("width", ({ start, end }) => boundary(end) - boundary(start)).attr("height", 17).attr("rx", 2);
  const markers = new Map(matches.filter(({ type }) => type === "cell").map(({ k }) => [k, "var(--rg-accent)"]));
  for (const item of [hovered, selected]) {
    if (item?.type === "cell" && !markers.has(item.k)) markers.set(item.k, tone(item.i));
  }
  slots.selectAll("rect").data([...markers], ([k]) => k).join("rect")
    .attr("class", "rgx-slot-highlight").attr("data-k", ([k]) => k).attr("x", ([k]) => boundary(k))
    .attr("y", wrapped ? top + 1 : top - 4).attr("height", wrapped ? 16 : 4).attr("rx", 1)
    .attr("width", ([k]) => boundary(k + 1) - boundary(k)).attr("fill", ([, color]) => color);
  const emptyRows = new Map(rows.filter(({ start, end }) => start === end).map((r) => [r.start, r]));
  ticks.selectAll("path").data(wrapped ? [...boundaries] : [], ([k]) => k).join("path").attr("class", "rgx-memory-tick")
    .attr("data-boundary", ([k]) => k).attr("stroke", ([, i]) => tone(i)).attr("stroke-width", ([k]) => emptyRows.has(k) ? 2 : 1)
    .attr("d", ([k]) => emptyRows.has(k)
      ? `M${boundary(k) - 1},${top}l2,3 -2,3 2,3 -2,3 2,3 -2,3`
      : `M${boundary(k)},${top}v18`);
}

function footprint(id) {
  const panel = element("div", "rgx-footprint");
  const patternId = `${id}-masked`;
  const meters = ["CSR", "Padded"].map((name) => {
    const caption = element("div", "rgx-foot");
    const summary = element("span", "");
    caption.append(element("strong", "rgx-key", name), summary);
    panel.append(caption);
    const svg = d3.select(panel).append("svg").attr("class", "rgx-foot-meter").attr("aria-hidden", "true")
      .attr("viewBox", "0 0 1000 7").attr("preserveAspectRatio", "none");
    if (name === "Padded") {
      const pattern = svg.append("defs").append("pattern").attr("id", patternId).attr("patternUnits", "userSpaceOnUse")
        .attr("width", 14).attr("height", 7).attr("patternTransform", "skewX(-45)");
      pattern.append("rect").attr("width", 14).attr("height", 7).attr("fill", "var(--rg-bg)");
      pattern.append("rect").attr("width", 4).attr("height", 7).attr("fill", "var(--rg-muted)");
    }
    svg.append("rect").attr("width", 1000).attr("height", 7).attr("fill", "var(--rg-line)");
    const parts = svg.selectAll(".rgx-meter-part").data(["var(--rg-teal)", name === "CSR" ? "var(--rg-muted)" : `url(#${patternId})`])
      .join("rect").attr("class", "rgx-meter-part").attr("x", 0).attr("width", 0).attr("height", 7).attr("fill", (d) => d);
    return { summary, parts };
  });
  return {
    panel,
    update({ cells, slots, offsets, rows, max, masked, waste }, duration) {
      const n = cells.length;
      const scale = d3.scaleLinear([0, Math.max(slots, n + offsets.length)], [0, 1000]);
      const captions = [`${n} values + ${offsets.length} offsets, 0% masked`,
        `${rows.length} × ${max} = ${slots} slots, ${masked} masked (${waste}% wasted)`];
      meters.forEach(({ summary, parts }, i) => {
        summary.textContent = captions[i];
        parts.data([n, i ? masked : offsets.length]).interrupt().transition().duration(duration)
          .attr("x", (_, j) => j ? scale(n) : 0).attr("width", scale);
      });
    },
  };
}

export function mountRaggedExplorer(root) {
  if (mounted.has(root)) return;
  mounted.add(root);
  if (!document.getElementById(STYLE_ID)) {
    const style = element("style", "");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.append(style);
  }
  const id = `rgx-${++nextMount}`;
  root.innerHTML = `
    <div class="rgx-toolbar">
      <div class="rgx-search" role="search" aria-label="Search ragged array">
        <div class="rgx-search-box">
          <input type="search" aria-label="Search chunks" placeholder="Search words, doc 2, [2,1], k=3, >5...">
          <button type="button" class="rgx-clear" aria-label="Clear search" hidden>×</button>
        </div>
        <span class="rgx-badge" aria-hidden="true" hidden></span>
      </div>
      <div class="rgx-controls">
        <div class="rgx-segments" role="group" aria-label="Storage mode">
          <button type="button" data-mode="csr">CSR (values + offsets)</button>
          <button type="button" data-mode="padded">Padded (MaskedArray)</button>
        </div>
        <div class="rgx-segments" role="group" aria-label="Dataset">
          <button type="button" data-preset="0">3 docs</button>
          <button type="button" data-preset="1">6 docs</button>
        </div>
        <button type="button" class="rgx-edit" aria-expanded="false" aria-controls="${id}-editor">Edit docs</button>
      </div>
    </div>
    <div id="${id}-editor" class="rgx-editor" hidden>
      <div class="rgx-edit-rows"></div>
      <div class="rgx-tools">
        <button type="button" class="rgx-add">+ Add doc</button>
        <button type="button" class="rgx-reset">Reset</button>
        <span class="rgx-meta rgx-doc-count"></span>
      </div>
    </div>
    <div class="rgx-stage">
      <div class="rgx-logical" role="group" aria-label="Logical ragged array">
        <div class="rgx-title">
          <div><span class="rgx-step">01</span><strong>Logical ragged array</strong></div>
          <span class="rgx-code">doc[i] -> chunks[i, j*]</span>
        </div>
        <div class="rgx-rows"></div>
      </div>
      <div class="rgx-physical" role="group" aria-label="Physical storage">
        <div class="rgx-title">
          <div><span class="rgx-step">02</span><strong>Physical storage</strong></div>
          <span class="rgx-code rgx-storage-note"></span>
        </div>
        <div class="rgx-storage"></div>
      </div>
    </div>
    <div class="rgx-inspector">
      <strong><span class="rgx-step">03</span>Inspector</strong>
      <div class="rgx-code" role="status" aria-live="polite" aria-atomic="true"></div>
    </div>`;
  const get = (selector) => root.querySelector(selector);
  const search = get('input[type="search"]');
  const clear = get(".rgx-clear");
  const badge = get(".rgx-badge");
  const edit = get(".rgx-edit");
  const editor = get(".rgx-editor");
  const editRows = get(".rgx-edit-rows");
  const add = get(".rgx-add");
  const reset = get(".rgx-reset");
  const logical = get(".rgx-rows");
  const storage = get(".rgx-storage");
  const status = get('[role="status"]');
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const duration = () => motion.matches ? 0 : 220;
  const meter = footprint(id);
  const modes = [...root.querySelectorAll("[data-mode]")];
  const presets = [...root.querySelectorAll("[data-preset]")];
  let preset = 0;
  let docs = [...PRESETS[preset]];
  let model = layout(docs);
  let padded = false;
  let selected = null;
  let hovered = null;
  let matches = [];
  let bridge;
  let seams;
  let views;
  let frame = 0;

  function scheduleBridge() {
    if (frame || !bridge) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (bridge) drawBridge(bridge, model, selected, hovered, matches, duration());
    });
  }

  function renderHighlights() {
    const hitKeys = new Set(matches.map(keyOf));
    const hitRows = new Set(matches.map(({ i }) => i));
    const chosen = keyOf(selected);
    const primary = offsetIndices(selected);
    const preview = offsetIndices(hovered?.type === "cell" ? model.rows[hovered.i] : hovered);
    const peek = keyOf(hovered);
    const searching = !!search.value.trim();
    for (const { node, item } of views) {
      const key = keyOf(item);
      const exact = key === chosen;
      const related = exact || (item.type === "offset" ? primary.includes(item.index) : selected?.type === "row" && item.i === selected.i);
      const hint = key === peek || (item.type === "offset" ? preview.includes(item.index) : hovered?.type === "row" && item.i === hovered.i);
      const hit = item.type === "row" ? hitRows.has(item.i) && !node.classList.contains("rgx-memory-button") : hitKeys.has(key);
      if (node.tagName === "BUTTON") node.setAttribute("aria-pressed", String(exact));
      node.classList.toggle("rgx-selected", related);
      node.classList.toggle("rgx-hovered", hint);
      node.classList.toggle("rgx-match", searching && hit);
      node.classList.toggle("rgx-dim", searching && !hit && !related && !hint && item.type === "cell");
    }
    for (const [k, seam] of seams) {
      seam.classList.toggle("is-active", primary.some((p) => model.offsets[p] === k));
    }
    scheduleBridge();
  }

  function renderState() {
    const query = search.value.trim();
    matches = findMatches(query, model);
    renderHighlights();
    clear.hidden = !search.value;
    badge.hidden = !query;
    badge.textContent = matchCount(matches.length);
    const { rows, cells, offsets, slots, waste } = model;
    let readout;
    if (query) {
      const first = matches[0];
      const summary = first?.type === "cell" ? `doc ${first.i} [${first.i}, ${first.j}] -> ${padded ? `padded[${first.i}, ${first.j}]` : `values[${first.k}]`}` :
        first ? `doc ${first.i}, empty ${slice(first)}` : "";
      const preview = summary ? ` (${summary}${matches.length > 1 ? ` and ${matches.length - 1} more` : ""})` : "";
      const at = matches.indexOf(selected);
      const step = at >= 0 ? ` Match ${at + 1} of ${matches.length}.` : "";
      readout = `Search ${JSON.stringify(query)}: ${badge.textContent}${preview}.${step}${first ? " Press Enter to step through matches." : ""}`;
    } else {
      readout = `${rows.length} ${rows.length === 1 ? "doc" : "docs"}, ${cells.length} ${cells.length === 1 ? "chunk" : "chunks"}. CSR stores ${cells.length} values + ${offsets.length} offsets (0% padding) vs ${slots} padded slots (${waste}% masked). Click ${padded ? "any row or chunk" : "any row, chunk, or offset"} to inspect.`;
    }
    if (selected) {
      const details = inspectSelection(selected, model, padded);
      readout = query ? `${details}\n${readout}` : details;
    }
    status.textContent = readout;
  }

  function pickButton(item, className, label) {
    const node = button(className, null, label);
    if (item.i != null) node.style.setProperty("--rg-tone", tone(item.i));
    node.addEventListener("click", () => {
      selected = keyOf(selected) === keyOf(item) ? null : item;
      renderState();
    });
    node.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      hovered = item;
      renderHighlights();
    });
    node.addEventListener("pointerleave", () => {
      if (hovered !== item) return;
      hovered = null;
      renderHighlights();
    });
    views.push({ node, item });
    return node;
  }

  function cellButton(cell, kind, meta) {
    const node = pickButton(cell, `rgx-data ${kind}`);
    node.dataset.k = cell.k;
    node.append(element("span", "rgx-word", JSON.stringify(cell.word)), element("span", "rgx-meta", meta));
    return node;
  }

  function renderEditor() {
    editRows.replaceChildren(...docs.map((doc, i) => {
      const row = element("div", "rgx-edit-row");
      row.style.setProperty("--rg-tone", tone(i));
      const label = element("label", "", `Document ${i}`);
      const input = element("input", "");
      input.type = "text";
      input.id = label.htmlFor = `${id}-doc-${i}`;
      input.setAttribute("aria-label", `Document ${i} text`);
      input.value = doc;
      input.addEventListener("input", () => {
        docs[i] = input.value;
        rebuild();
      });
      row.append(label, input);
      if (docs.length > 1) {
        const remove = button("", "×", `Remove document ${i}`);
        remove.addEventListener("click", () => {
          docs.splice(i, 1);
          renderEditor();
          rebuild();
          editRows.children[Math.min(i, docs.length - 1)].querySelector("input").focus();
        });
        row.append(remove);
      }
      return row;
    }));
    add.disabled = docs.length >= MAX_DOCS;
    get(".rgx-doc-count").textContent = `${docs.length} of ${MAX_DOCS} docs`;
  }

  function renderCsr() {
    const { offsets, cells, rows } = model;
    const csr = element("div", "rgx-csr");
    const labels = element("div", "rgx-map-labels");
    labels.append(element("strong", "rgx-key", "offsets"), element("span", "rgx-key", "values + scores"));
    const offsetStrip = element("div", "rgx-offsets");
    const controls = offsets.map((offset, index) => {
      const node = pickButton({ type: "offset", index }, "rgx-offset", `offsets[${index}] = ${offset}`);
      node.append(element("span", "rgx-meta", `[${index}]`), document.createTextNode(offset));
      offsetStrip.append(node);
      return node;
    });
    const host = element("div", "rgx-bridge");
    const graphic = bridgeGraphic(host, id);
    const buttons = element("div", "rgx-memory-buttons");
    buttons.hidden = true;
    buttons.setAttribute("role", "group");
    buttons.setAttribute("aria-label", "Flat memory slices");
    for (const row of rows) {
      if (row.start === row.end) continue;
      const node = pickButton(row, "rgx-memory-button", `doc ${row.i}: values${slice(row)}`);
      node.style.left = `${100 * row.start / cells.length}%`;
      node.style.width = `${100 * row.chunks.length / cells.length}%`;
      buttons.append(node);
    }
    host.append(buttons);
    const values = element("div", "rgx-values");
    const valueButtons = cells.map((cell) => {
      const slot = element("div", "rgx-slot");
      const node = cellButton(cell, "rgx-value", `score = ${cell.score}`);
      node.prepend(element("span", "rgx-meta", `k=${cell.k}`));
      slot.append(node);
      values.append(slot);
      return node;
    });
    if (!cells.length) values.append(element("div", "rgx-slot rgx-no-values", "No values stored"));
    const boundaries = new Map(offsets.map((k, i) => [k, { i: Math.min(i, rows.length - 1), empty: false }]));
    for (const { start, end, i } of rows) {
      if (start === end) boundaries.set(start, { i, empty: true });
    }
    for (const [k, { i, empty }] of boundaries) {
      const seam = element("span", "rgx-boundary");
      seam.setAttribute("aria-hidden", "true");
      seam.classList.toggle("is-empty", empty);
      seam.classList.toggle("is-end", !!cells.length && k === cells.length);
      seam.style.setProperty("--rg-tone", tone(i));
      (values.children[k] ?? values.lastElementChild).append(seam);
      seams.set(k, seam);
    }
    bridge = { ...graphic, controls, buttons, values: valueButtons, boundaries: new Map([...boundaries].map(([k, { i }]) => [k, i])) };
    csr.append(labels, offsetStrip, host, values);
    storage.append(csr);
  }

  function renderPadded() {
    const { max, rows } = model;
    if (!max) {
      storage.append(element("div", "rgx-no-values", "No chunks to pad. All docs are empty."));
    } else {
      const scroll = element("div", "rgx-matrix-scroll");
      const matrix = element("div", "rgx-matrix");
      matrix.style.setProperty("--rgx-cols", max);
      for (const row of rows) {
        for (let j = 0; j < max; j++) {
          const cell = row.chunks[j];
          const node = cell ? cellButton(cell, "rgx-padded", `j=${j} · ${cell.score}`) : element("div", "rgx-masked");
          if (!cell) {
            node.append(element("span", "", "masked"));
            node.style.setProperty("--rg-tone", tone(row.i));
            views.push({ node, item: row });
          }
          matrix.append(node);
        }
      }
      scroll.append(matrix);
      storage.append(scroll);
    }
    storage.append(meter.panel);
    meter.update(model, duration());
  }

  function renderBands() {
    bridge = null;
    hovered = null;
    seams = new Map();
    views = [];
    logical.replaceChildren(...model.rows.map((row) => {
      const { i, chunks, sum } = row;
      const group = element("div", "rgx-row");
      const head = pickButton(row, "rgx-data rgx-row-head");
      head.append(document.createTextNode(`doc ${i}`), element("span", "rgx-meta", `len ${chunks.length} sum ${sum}`));
      const words = element("div", "rgx-chunks");
      for (const cell of chunks) {
        words.append(cellButton(cell, "rgx-chunk", `j=${cell.j} · ${cell.score}`));
      }
      if (!chunks.length) {
        const empty = pickButton(row, "rgx-data rgx-empty", `(empty) doc ${i}`);
        empty.textContent = "(empty)";
        words.append(empty);
      }
      group.append(head, words);
      return group;
    }));
    storage.replaceChildren();
    get(".rgx-storage-note").textContent = padded ? "MaskedArray, April 2025 PR #720" : "CSR, pipefunc v0.94.0";
    if (padded) renderPadded();
    else renderCsr();
    const totals = element("div", "rgx-totals");
    totals.append(element("strong", "rgx-key", "total = ["));
    for (const row of model.rows) {
      if (row.i) totals.append(element("span", "rgx-code", ","));
      const total = pickButton(row, "rgx-data", `${row.sum}, total for doc ${row.i}`);
      total.textContent = row.sum;
      totals.append(total);
    }
    totals.append(element("span", "rgx-code", "]"));
    storage.append(totals);
    for (const [i, control] of modes.entries()) control.setAttribute("aria-pressed", String(padded === (i === 1)));
    for (const [i, control] of presets.entries()) {
      control.setAttribute("aria-pressed", String(preset === i && docs.length === PRESETS[i].length && docs.every((doc, j) => doc === PRESETS[i][j])));
    }
    renderState();
  }

  function rebuild() {
    model = layout(docs);
    selected = null;
    renderBands();
  }

  function resetDocs() {
    docs = [...PRESETS[preset]];
    renderEditor();
    rebuild();
  }

  search.addEventListener("input", () => {
    selected = null;
    renderState();
  });
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing || !matches.length) return;
    event.preventDefault();
    selected = matches[(matches.indexOf(selected) + 1) % matches.length];
    renderState();
  });
  clear.addEventListener("click", () => {
    search.value = "";
    search.focus();
    selected = null;
    renderState();
  });
  for (const control of modes) control.addEventListener("click", () => {
    const next = control.dataset.mode === "padded";
    if (padded === next) return;
    padded = next;
    if (selected?.type === "offset") selected = null;
    renderBands();
  });
  for (const control of presets) control.addEventListener("click", () => {
    preset = +control.dataset.preset;
    resetDocs();
  });
  edit.addEventListener("click", () => {
    editor.hidden = !editor.hidden;
    edit.setAttribute("aria-expanded", String(!editor.hidden));
  });
  add.addEventListener("click", () => {
    if (docs.length >= MAX_DOCS) return;
    docs.push("");
    renderEditor();
    rebuild();
    editRows.lastElementChild.querySelector("input").focus();
  });
  reset.addEventListener("click", resetDocs);

  renderEditor();
  renderBands();
  new ResizeObserver(scheduleBridge).observe(storage);
  document.fonts.ready.then(scheduleBridge);
}

for (const root of document.querySelectorAll(".rg-explorer")) mountRaggedExplorer(root);

// Observable Plot charts for "Making AI agents token-efficient: four layers most tools ignore".
const GREEN = "#16a34a";
const RED = "#dc2626";
const BLUE = "#2563eb";
const SLATE = "#94a3b8";
const GREEN_TEXT = "var(--pl-green-text)";
const RED_TEXT = "var(--pl-red-text)";
const BLUE_TEXT = "var(--pl-blue-text)";
const BG = "var(--bg, #ffffff)";
const STYLE = `
  --pl-green-text: light-dark(#15803d, ${GREEN});
  --pl-red-text: light-dark(${RED}, #f87171);
  --pl-blue-text: light-dark(${BLUE}, #8db5ee);
  background: transparent;
  color: var(--text, currentColor);
  font: var(--fs-2xs, 12px) var(--body, system-ui, sans-serif);
`;
const X_LABEL = { labelAnchor: "center", labelOffset: 39, labelArrow: false };
const HALO = { stroke: BG, strokeWidth: 4, paintOrder: "stroke", fontWeight: 600 };
const percent = (n) => `${n}%`;
const num = (n, maximumFractionDigits = 0) => n.toLocaleString("en-US", { maximumFractionDigits });

function cleanPlotNodes(root) {
  for (const svg of root.querySelectorAll("svg[fill]")) {
    svg.style.fill = svg.getAttribute("fill");
  }
  for (const el of root.querySelectorAll("svg [aria-label]")) {
    el.removeAttribute("aria-label");
  }
}

function withKey(items, plot) {
  const wrap = document.createElement("div");
  wrap.className = "pl-wrap";
  const key = document.createElement("div");
  key.style.cssText = `display:flex;flex-wrap:wrap;gap:var(--space-3xs) var(--space-md);
    margin-block-end:var(--space-xs);color:var(--text-2);font:var(--fs-2xs)/1.4 var(--body)`;
  for (const { label, color, dashed } of items) {
    const item = document.createElement("span");
    item.style.cssText = "display:inline-flex;align-items:center;gap:var(--space-2xs);min-width:0";
    const swatch = document.createElement("span");
    swatch.style.cssText = `width:12px;flex:none;border-top:3px ${dashed ? "dashed" : "solid"} ${color}`;
    swatch.setAttribute("aria-hidden", "true");
    item.append(swatch, label);
    key.append(item);
  }
  wrap.append(key, plot);
  cleanPlotNodes(wrap);
  return wrap;
}

const WRITE_READ_RATIOS = [
  { label: "40:1 write/read (1h cache)", color: RED, mult: 39 },
  { label: "20:1 write/read (95% discount)", color: BLUE, mult: 19 },
  { label: "10:1 write/read (90% discount)", color: "#64748b", mult: 9 },
];
const DELETED_FRACTIONS = Array.from(new Set([
  0.01, 0.05, 0.10, 0.20, 0.50,
  ...Array.from({ length: 58 }, (_, i) => 0.01 * 50 ** ((i + 1) / 59)),
])).sort((a, b) => a - b);
// Break-even requests = (write/read - 1) times the remaining-to-deleted ratio.
const BREAK_EVEN = WRITE_READ_RATIOS.flatMap((ratio) => DELETED_FRACTIONS.map((f) => {
  const remainingPerDeleted = (1 - f) / f;
  return { ...ratio, deleted: f * 100, remainingPerDeleted, requests: ratio.mult * remainingPerDeleted };
}));
const BREAK_EVEN_CALLOUTS = BREAK_EVEN.filter((d) => d.mult === 39 && [1, 10].includes(d.deleted));

// Share of cold cache-write cost, 204 cold requests over 2.57 h on Nov 17, 2026.
const COLD_CAUSES = [
  { cause: "System prompt or skill catalog edits", short: "System, skills", detail: "AGENTS.md edits and skill catalog updates", group: "Self-inflicted", pct: 50, n: 72 },
  { cause: "Preloaded memory or turn context", short: "Memory, context", detail: "MEMORY.md reloads and per-turn context ahead of history", group: "Self-inflicted", pct: 10, n: 15 },
  { cause: "Side-fork tool schema mismatch", short: "Fork schemas", detail: "Background forks sent slightly different tool definitions", group: "Self-inflicted", pct: 6, n: 15 },
  { cause: "Idle past TTL, or first request", short: "Idle or first", detail: "Cache expired past 1h TTL or cold first turn", group: "Expired or first", pct: 14, n: 26 },
  { cause: "Identical prefix, still missed", short: "Unexplained", detail: "Matching request bytes that still missed upstream", group: "Unexplained", pct: 11, n: 42 },
  { cause: "Other request kinds, new content", short: "Other", detail: "Small turns, new tasks, and other request types", group: "Other", pct: 8, n: 34 },
];
const CAUSE_GROUPS = [
  { id: "Self-inflicted", label: "Self-inflicted (66%)", color: RED },
  { id: "Expired or first", label: "Expired or first (14%)", color: BLUE },
  { id: "Unexplained", label: "Unexplained (11%)", color: SLATE },
  { id: "Other", label: "Other (8%)", color: "#cbd5e1" },
];

// Live prompt-hold test: [turn, input tokens, cache-read tokens, cache-write tokens], one value per thread.
//    Turn 1 (cold start) is omitted. One system prompt edit lands before every turn.
const HOLD_ONE_LINE = [
  [2, [38644, 38668, 38621], [38253, 38260, 38257], [231, 248, 204]],
  [3, [39037, 39048, 39027], [38461, 38508, 38484], [416, 380, 383]],
  [4, [39403, 39400, 39426], [38867, 38877, 38888], [375, 362, 377]],
  [5, [39801, 39792, 39818], [39265, 39242, 39239], [377, 391, 420]],
  [6, [40185, 40236, 40175], [39633, 39659, 39642], [392, 417, 373]],
  [7, [40571, 40549, 40654], [40025, 40015, 40076], [386, 374, 418]],
  [8, [41073, 40924, 40961], [40494, 40389, 40411], [420, 376, 391]],
  [9, [41295, 41348, 41485], [40765, 40802, 40914], [370, 386, 411]],
  [10, [41668, 41735, 41893], [41135, 41188, 41325], [372, 386, 407]],
  [11, [42123, 42037, 42310], [41574, 41507, 41732], [391, 372, 420]],
  [12, [42511, 42726, 42407], [41965, 42152, 41879], [387, 415, 369]],
  [13, [42887, 42776, 43141], [42352, 42248, 42567], [376, 369, 415]],
  [14, [43549, 43146, 43267], [42982, 42617, 42728], [408, 370, 380]],
  [15, [43848, 43540, 43406], [43390, 43108, 42987], [410, 384, 371]],
  [16, [44277, 43934, 43781], [43800, 43492, 43358], [318, 283, 264]],
];
const HOLD_GROWING = [
  [2, [29668, 29690], [28819, 28821], [178, 198]],
  [3, [30840, 30904], [28997, 29019], [889, 931]],
  [4, [32390, 32306], [29950, 29886], [1200, 1180]],
  [5, [34065, 34177], [31066, 31150], [1485, 1513]],
  [6, [36232, 36103], [32663, 32551], [1766, 1749]],
  [7, [38419, 38580], [34300, 34429], [2040, 2072]],
  [8, [40735, 40941], [36340, 36501], [2309, 2354]],
  [9, [43607, 43375], [38855, 38649], [2379, 2353]],
  [10, [46270, 46555], [41002, 41234], [2618, 2671]],
  [11, [49790, 49457], [43905, 43620], [2956, 2908]],
  [12, [52623, 53024], [46528, 46861], [3179, 3247]],
  [13, [33977, 33739], [5797, 5797], [28176, 27938]],
  [14, [34972, 35283], [33735, 33973], [299, 372]],
  [15, [36484, 36844], [34034, 34345], [1224, 1273]],
  [16, [39244, 38824], [35618, 35258], [1555, 1495]],
];
const sum = (a) => a.reduce((s, v) => s + v, 0);
const HOLD_SERIES = [
  { label: "One-line edits (3 threads)", color: GREEN, rows: HOLD_ONE_LINE },
  { label: "Growing rule list (2 threads)", color: BLUE, rows: HOLD_GROWING },
].map(({ rows, ...series }) => ({
  ...series,
  rows: rows.map(([turn, input, read, written]) => ({
    ...series,
    turn,
    pct: (100 * sum(read)) / sum(input),
    read: sum(read) / read.length,
    written: sum(written) / written.length,
    reset: rows === HOLD_GROWING && turn === 13, // The diff passed 8,000 characters.
  })),
}));

// One screenshot per step, with byte limits inactive. Step values are measured after eviction.
const SCREENSHOT_STEPS = 30;
const SCREENSHOT_CAP = 10;
const SCREENSHOT_TARGET = 2;
const SCREENSHOT_POLICIES = [
  { id: "unbounded", label: "Unbounded", color: SLATE, dashed: true, retain: (n) => n },
  { id: "sliding", label: "Sliding window", color: RED, retain: (n) => Math.min(n, SCREENSHOT_CAP) },
  {
    id: "batch",
    label: `At ${SCREENSHOT_CAP + 1}, keep ${SCREENSHOT_TARGET}`,
    color: BLUE,
    retain: (n) => (n > SCREENSHOT_CAP ? SCREENSHOT_TARGET : n),
  },
].map(({ retain, ...policy }) => {
  let count = 0;
  const rows = Array.from({ length: SCREENSHOT_STEPS }, (_, i) => {
    const added = count + 1;
    count = retain(added);
    return { step: i + 1, count, bust: count < added };
  });
  return { ...policy, rows, busts: rows.filter((d) => d.bust) };
});

// 76,525 consecutive pairs above 20k input tokens, excluding post-compaction shrinks.
// Production data, 2026-11-20 to 2026-12-04. Counts are [warm, total].
const PAUSE_BINS = ["0-30s", "30-60s", "60-90s", "90-120s", "120-150s", "150-180s", "3-5m", "5-15m", "15-30m", "30-60m", ">60m"];
const RETENTION_SERIES = [
  {
    label: "Claude Opus 1h cache (OpenRouter)",
    color: GREEN,
    counts: [[32815, 32827], [2079, 2079], [911, 911], [1203, 1205], [961, 962], [31, 32], [122, 125], [434, 454], [230, 256], [85, 109], [0, 35]],
  },
  {
    label: "Gemini 4 Neon (direct Google AI Studio)",
    color: BLUE,
    counts: [[3195, 3253], [448, 466], [135, 142], [84, 91], [69, 73], [37, 41], [85, 98], [89, 118], [20, 30], [3, 14], [0, 2]],
  },
  {
    label: "Gemini 4 Neon (OpenRouter)",
    color: RED,
    counts: [[23093, 23638], [3694, 3817], [1018, 1103], [471, 573], [402, 624], [158, 282], [395, 812], [686, 1613], [154, 490], [40, 172], [0, 78]],
  },
].map(({ label, color, counts }) => ({
  label: `${label}, n = ${num(sum(counts.map(([, total]) => total)))}`,
  color,
  rows: counts.map(([warm, total], i) => ({ label, bin: PAUSE_BINS[i], warm, total, pct: (100 * warm) / total })),
}));

export default {
  cacheBreakEven({ Plot, width }) {
    const narrow = width < 520;
    const xy = { x: "deleted", y: "requests" };
    return withKey(WRITE_READ_RATIOS, Plot.plot({
      width,
      height: narrow ? 310 : 340,
      marginLeft: 50,
      marginRight: 20,
      marginTop: 29,
      marginBottom: 46,
      style: STYLE,
      x: {
        type: "log", domain: [1, 55], ticks: [1, 2, 5, 10, 20, 50], tickFormat: percent,
        label: "Share of cached suffix deleted (%)", ...X_LABEL,
      },
      y: {
        type: "log", domain: [1, 6000], ticks: [1, 10, 100, 1000], tickFormat: (d) => num(d),
        label: "Warm requests needed to break even", labelArrow: false, grid: true,
      },
      marks: [
        Plot.rectY([{ x1: 1, x2: 55, y1: 5, y2: 30 }], {
          x1: "x1", x2: "x2", y1: "y1", y2: "y2", fill: GREEN, fillOpacity: 0.14,
        }),
        Plot.line(BREAK_EVEN, { ...xy, z: "label", stroke: "color", strokeWidth: 2.4 }),
        Plot.dot(BREAK_EVEN_CALLOUTS, { ...xy, fill: RED, stroke: BG, strokeWidth: 1.5, r: 5 }),
        Plot.text(narrow ? BREAK_EVEN_CALLOUTS.slice(0, 1) : BREAK_EVEN_CALLOUTS, {
          ...xy,
          text: (d) => !narrow && d.deleted === 1
            ? "Delete 1% near front: 3,861 requests"
            : `${d.deleted}% deleted: ${num(d.requests)} requests`,
          dx: 9, dy: -8, textAnchor: "start", fill: RED_TEXT, ...HALO,
        }),
        Plot.text([narrow ? "Typical warm requests (5 to 30)" : "Typical remaining warm requests (5 to 30)"], {
          x: 1.08, y: 12, text: (d) => d, textAnchor: "start", fill: GREEN_TEXT, ...HALO,
        }),
        Plot.tip(BREAK_EVEN, Plot.pointer({
          ...xy,
          title: (d) => `${d.label}\nSuffix deleted: ${num(d.deleted, 2)}%\nS/D ratio: ${num(d.remainingPerDeleted, 2)}\nBreak-even: ${num(d.requests, 2)} warm requests\nWhole requests needed: ${num(Math.ceil(d.requests))}`,
        })),
      ],
    }));
  },

  coldWriteCauses({ Plot, width }) {
    const narrow = width < 540;
    const label = (d) => narrow ? d.short : d.cause;
    const order = COLD_CAUSES.map(label);
    const marginLeft = narrow ? 110 : 220;
    const marginRight = narrow ? 34 : 160;
    const unitsPerPixel = 52 / (width - marginLeft - marginRight);
    const bracket = [[38, order[0]], [45, order[0]], [45, order[2]], [38, order[2]]];
    return withKey(CAUSE_GROUPS, Plot.plot({
      width,
      height: 34 * COLD_CAUSES.length + 64,
      marginLeft,
      marginRight,
      marginBottom: 46,
      style: STYLE,
      x: {
        domain: [0, 52], grid: true, ticks: narrow ? [0, 25, 50] : [0, 10, 20, 30, 40, 50],
        tickFormat: percent, label: "Share of cold cache-write cost (%)", ...X_LABEL,
      },
      y: { domain: order, label: null, padding: 0.3 },
      color: { domain: CAUSE_GROUPS.map((g) => g.id), range: CAUSE_GROUPS.map((g) => g.color) },
      marks: [
        Plot.barX(COLD_CAUSES, { y: label, x: "pct", fill: "group", rx: 3 }),
        Plot.text(COLD_CAUSES, {
          y: label, x: "pct", text: (d) => percent(d.pct), textAnchor: "start", dx: 6, fontWeight: 600,
        }),
        ...(!narrow ? [
          Plot.line(bracket, { x: ([px]) => 50 + px * unitsPerPixel, y: ([, row]) => row, stroke: RED, strokeWidth: 1.5 }),
          Plot.text(["66% self-inflicted"], {
            x: 50, y: () => order[1], text: (d) => d, dx: 53, textAnchor: "start", fontWeight: 700, fill: RED_TEXT,
          }),
        ] : []),
        Plot.tip(COLD_CAUSES, Plot.pointerY({
          y: label, x: "pct", lineWidth: 22,
          title: (d) => `${d.cause}\n${d.detail}\n${d.pct}% of cold cache-write cost\n${d.n} of 204 cold requests\nGroup: ${d.group}`,
        })),
      ],
    }));
  },

  holdVsRewrite({ Plot, width }) {
    const narrow = width < 520;
    const [one, grow] = HOLD_SERIES;
    const xy = { x: "turn", y: "pct" };
    return withKey(HOLD_SERIES, Plot.plot({
      width,
      height: narrow ? 270 : 300,
      marginLeft: 48,
      marginRight: 20,
      marginTop: 31,
      marginBottom: 46,
      style: STYLE,
      r: { type: "identity" },
      x: {
        domain: [2, 16], ticks: one.rows.map((d) => d.turn).filter((d) => !narrow || d % 2 === 0),
        label: narrow ? "Turn (one more prompt edit before each)" : "Turn (one more system prompt edit lands before each)",
        ...X_LABEL,
      },
      y: {
        domain: [0, 104], ticks: [0, 25, 50, 75, 100], tickFormat: percent, grid: true,
        label: "Input tokens read from cache (%)", labelArrow: false,
      },
      marks: [
        Plot.ruleY([0]),
        ...HOLD_SERIES.flatMap((s) => [
          Plot.line(s.rows, { ...xy, stroke: s.color, strokeWidth: 2.6 }),
          Plot.dot(s.rows, {
            ...xy, fill: (d) => d.reset ? RED : s.color, stroke: BG, strokeWidth: 1.5, r: (d) => d.reset ? 5.5 : 3.5,
          }),
        ]),
        Plot.text(grow.rows.filter((d) => d.reset), {
          ...xy,
          text: () => "Diff passed 8,000 characters\nHold resets: 17% cached",
          textAnchor: "end", lineAnchor: "bottom", dx: -12, dy: -6, lineHeight: 1.25, fill: RED_TEXT, ...HALO,
        }),
        Plot.text(grow.rows.filter((d) => d.turn === 12), {
          ...xy, text: (d) => percent(Math.round(d.pct)), textAnchor: "end", dx: -8, dy: 14, fill: BLUE_TEXT, ...HALO,
        }),
        Plot.text([one.rows.at(-1)], {
          ...xy, text: (d) => percent(Math.round(d.pct)), textAnchor: "end", dx: 2, dy: -10, fill: GREEN_TEXT, ...HALO,
        }),
        Plot.tip(HOLD_SERIES.flatMap((s) => s.rows), Plot.pointer({
          ...xy,
          title: (d) => `Turn ${d.turn}: ${d.label}\n${d.pct.toFixed(1)}% of input tokens read from cache\n${num(d.written)} tokens written, ${num(d.read)} read${d.reset ? "\nHold reset: the updated system prompt was written" : ""}`,
        })),
      ],
    }));
  },

  screenshotHysteresis({ Plot, width }) {
    const narrow = width < 520;
    const [unbounded, sliding, batch] = SCREENSHOT_POLICIES;
    const items = [
      { ...unbounded, label: `${unbounded.label} (no cap)` },
      { ...sliding, label: `${sliding.label} (${sliding.busts.length} cache busts)` },
      { ...batch, label: `${batch.label} (${batch.busts.length} batch busts)` },
    ];
    const xy = { x: "step", y: "count" };
    const callouts = [
      { y: 27, color: RED_TEXT, note: narrow ? `Sliding window: ${sliding.busts.length} busts` : "Sliding window: busts the cache every step once full" },
      { y: 23, color: BLUE_TEXT, note: narrow ? `Batch prune: ${batch.busts.length} busts` : `Batch prune: only ${batch.busts.length} busts in ${SCREENSHOT_STEPS} steps` },
    ];
    return withKey(items, Plot.plot({
      width,
      height: narrow ? 270 : 300,
      marginLeft: 48,
      marginRight: 20,
      marginTop: 29,
      marginBottom: 46,
      style: STYLE,
      x: { domain: [1, SCREENSHOT_STEPS], ticks: [1, 5, 10, 15, 20, 25, 30], label: "Tool step", ...X_LABEL },
      y: { domain: [0, 32], ticks: [0, 10, 20, 30], label: "Screenshots in context", labelArrow: false, grid: true },
      marks: [
        ...SCREENSHOT_POLICIES.map((s) => Plot.line(s.rows, {
          ...xy, stroke: s.color, strokeDasharray: s.dashed ? "5 4" : null, strokeWidth: s.dashed ? 1.8 : 2.6,
        })),
        Plot.dot(sliding.busts, { ...xy, fill: RED, r: narrow ? 3 : 3.5 }),
        Plot.dot(batch.busts, { ...xy, fill: BG, stroke: BLUE, strokeWidth: 2, r: 4.5 }),
        ...callouts.map(({ y, color, note }) => Plot.text([note], {
          x: 1, y, text: (d) => d, dx: 6, textAnchor: "start", fill: color, ...HALO,
        })),
        Plot.tip(SCREENSHOT_POLICIES.flatMap((s) => s.rows.map((d) => ({ ...d, label: s.label }))), Plot.pointer({
          ...xy,
          title: (d) => `Tool step ${d.step}: ${d.label}\n${d.count} ${d.count === 1 ? "screenshot" : "screenshots"} in context\n${d.bust ? "Eviction busted the prefix cache" : "No eviction on this step"}`,
        })),
      ],
    }));
  },

  cacheRetentionByGap({ Plot, width }) {
    const narrow = width < 520;
    const xy = { x: "bin", y: "pct" };
    const idleBin = "30-60m";
    const gemini = RETENTION_SERIES[2].rows.find((d) => d.bin === "120-150s");
    return withKey(RETENTION_SERIES, Plot.plot({
      width,
      height: narrow ? 292 : 325,
      marginLeft: 48,
      marginRight: 18,
      marginTop: 46,
      marginBottom: 46,
      style: STYLE,
      x: {
        type: "point", domain: PAUSE_BINS, padding: 0.4,
        ticks: width < 600 ? PAUSE_BINS.filter((_, i) => i % 2 === 0) : PAUSE_BINS,
        label: "Pause since the previous request", ...X_LABEL,
      },
      y: { domain: [0, 105], ticks: [0, 25, 50, 75, 100], tickFormat: percent, label: "Warm cache hits (%)", labelArrow: false, grid: true },
      marks: [
        Plot.ruleY([0]),
        Plot.ruleX([idleBin], { stroke: GREEN, strokeDasharray: "4 4", strokeOpacity: 0.75 }),
        ...RETENTION_SERIES.flatMap((s) => [
          Plot.line(s.rows, { ...xy, stroke: s.color, strokeWidth: 2.4 }),
          Plot.dot(s.rows, { ...xy, fill: s.color, stroke: BG, strokeWidth: 1.2, r: 3.5 }),
        ]),
        Plot.text([narrow ? "Idle compact (~50m)" : "Idle compaction (~50m)"], {
          x: () => idleBin, y: 105, text: (d) => d, textAnchor: "end", dx: -4, dy: -13, fill: GREEN_TEXT, ...HALO,
        }),
        ...(!narrow ? [Plot.text([gemini], {
          ...xy, text: () => "64% at 2 to 2.5m", textAnchor: "start", dx: 6, dy: -12, fill: RED_TEXT, ...HALO,
        })] : []),
        Plot.tip(RETENTION_SERIES.flatMap((s) => s.rows), Plot.pointer({
          ...xy,
          title: (d) => `${d.label}\nPause: ${d.bin}\n${d.pct.toFixed(1)}% warm (${num(d.warm)} of ${num(d.total)} pairs)`,
        })),
      ],
    }));
  },
};

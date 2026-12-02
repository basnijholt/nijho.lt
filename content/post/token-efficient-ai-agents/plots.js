// Interactive Observable Plot charts for "Making AI agents token-efficient: four layers most tools ignore"
// Sources (Nov 2026):
//   COLD_BY_GAP:  28,651 consecutive Claude Opus request pairs (input > 20k tokens, gap < 1 h), server logs.
//   COLD_CAUSES:  204 cold requests in a 2.57 h wire-log sample on Nov 17 (13:03 to 15:37 PST, 114 sessions).
//   HOLD_*:       live prompt-hold test on a throwaway deployment, Nov 18 (Claude Opus 5.5, 1 h cache).
//   SCREENSHOT_*: simulation of the transient screenshot count rule in MindRoom's message_content.py.
//   CODE_MODE_*:  per-task totals from the five-model live MCP benchmark against Pi 1.7.0.

const STYLE = {
  background: "transparent",
  fontSize: "12.5px",
  fontFamily: "system-ui, -apple-system, sans-serif",
};

const X_LABEL = { labelAnchor: "center", labelOffset: 42 };

const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`);

// Persist pinned legend selections across ResizeObserver redraws
const PINNED_STATE = new Map();

function ensureLegendStyles() {
  if (typeof document === "undefined") return;
  const ID = "mr-plot-legend-styles";
  if (document.getElementById(ID)) return;
  const style = document.createElement("style");
  style.id = ID;
  style.textContent = `
    .pl-wrap {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 100%;
    }
    .pl-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 5px;
      font-family: var(--body, var(--mr-font, system-ui, -apple-system, sans-serif));
      font-size: 11.5px;
      line-height: 1.25;
    }
    .pl-pill {
      appearance: none;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px solid var(--line, var(--mr-border, #cbd5e1));
      background: var(--bg, var(--mr-bg, #ffffff));
      color: var(--text, var(--mr-text, #0f172a));
      font: inherit;
      cursor: pointer;
      user-select: none;
      transition: opacity 0.16s ease, border-color 0.16s ease, background 0.16s ease, box-shadow 0.16s ease;
    }
    .pl-pill:hover {
      border-color: var(--accent, var(--mr-accent, #3b82f6));
    }
    .pl-pill.is-pinned {
      border-color: var(--pill-color, var(--accent, #3b82f6));
      box-shadow: 0 0 0 1px var(--pill-color, var(--accent, #3b82f6));
      font-weight: 600;
    }
    .pl-pill.is-dim {
      opacity: 0.62;
    }
    .pl-swatch {
      width: 9px;
      height: 9px;
      border-radius: 2px;
      flex: none;
    }
    .pl-reset {
      appearance: none;
      padding: 3px 8px;
      border-radius: 999px;
      border: 1px dashed var(--line, var(--mr-border, #cbd5e1));
      background: transparent;
      color: var(--muted, var(--mr-text-muted, #64748b));
      font: inherit;
      font-size: 11px;
      cursor: pointer;
    }
    .pl-reset:hover {
      color: var(--text, var(--mr-text, #0f172a));
      border-color: var(--text, var(--mr-text, #0f172a));
    }
    .pl-hint {
      font-size: 11px;
      color: var(--muted, var(--mr-text-muted, #64748b));
      margin-left: auto;
    }
    @media (max-width: 520px) {
      .pl-hint { display: none; }
    }
    .pl-stage {
      width: 100%;
    }
  `;
  document.head.appendChild(style);
}

function cleanPlotNodes(root) {
  for (const svg of root.querySelectorAll("svg[fill]")) {
    svg.style.fill = svg.getAttribute("fill");
  }
  for (const el of root.querySelectorAll("svg [aria-label]")) {
    el.removeAttribute("aria-label");
  }
}

function withInteractiveLegend({ key, items, render, hint = "Click to filter" }) {
  ensureLegendStyles();
  if (!PINNED_STATE.has(key)) PINNED_STATE.set(key, new Set());
  const pinned = PINNED_STATE.get(key);
  let hovered = null;

  const wrap = document.createElement("div");
  wrap.className = "pl-wrap";

  const bar = document.createElement("div");
  bar.className = "pl-bar";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Filter chart series");

  const stage = document.createElement("div");
  stage.className = "pl-stage";

  const btns = new Map();
  for (const item of items) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pl-pill";
    btn.style.setProperty("--pill-color", item.color);
    btn.innerHTML = `<span class="pl-swatch" style="background:${item.color}"></span><span>${item.label}</span>`;

    btn.addEventListener("mouseenter", () => {
      hovered = item.id;
      update();
    });
    btn.addEventListener("mouseleave", () => {
      if (hovered === item.id) {
        hovered = null;
        update();
      }
    });
    btn.addEventListener("focus", () => {
      hovered = item.id;
      update();
    });
    btn.addEventListener("blur", () => {
      if (hovered === item.id) {
        hovered = null;
        update();
      }
    });
    btn.addEventListener("click", () => {
      if (pinned.has(item.id)) {
        pinned.delete(item.id);
        hovered = null;
      } else {
        pinned.add(item.id);
      }
      // If user clicked every single item, reset to unfiltered
      if (pinned.size === items.length) {
        pinned.clear();
        hovered = null;
      }
      update();
    });

    btns.set(item.id, btn);
    bar.appendChild(btn);
  }

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "pl-reset";
  resetBtn.textContent = "Show all";
  resetBtn.addEventListener("click", () => {
    pinned.clear();
    hovered = null;
    update();
  });
  bar.appendChild(resetBtn);

  const hintEl = document.createElement("span");
  hintEl.className = "pl-hint";
  hintEl.textContent = hint;
  bar.appendChild(hintEl);

  wrap.append(bar, stage);

  // Keep interactive buttons valid for screen readers / Axe if parent container carries role="img"
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => {
      const parent = wrap.parentElement;
      if (!parent) return;
      if (parent.getAttribute("role") === "img") {
        parent.dataset.plotLabel = parent.getAttribute("aria-label") || "";
        parent.removeAttribute("role");
        parent.removeAttribute("aria-label");
      }
      const label = parent.dataset.plotLabel;
      if (label !== undefined) {
        stage.setAttribute("role", "img");
        if (label) stage.setAttribute("aria-label", label);
      }
    });
  }

  function activeSet() {
    if (pinned.size > 0) {
      const s = new Set(pinned);
      if (hovered) s.add(hovered);
      return s;
    }
    if (hovered) return new Set([hovered]);
    return null; // null = all active (default)
  }

  function update() {
    const active = activeSet();
    for (const item of items) {
      const btn = btns.get(item.id);
      const isPinned = pinned.has(item.id);
      btn.setAttribute("aria-pressed", String(isPinned));
      btn.classList.toggle("is-pinned", isPinned);
      btn.classList.toggle("is-dim", active !== null && !active.has(item.id));
    }
    resetBtn.hidden = pinned.size === 0;
    hintEl.hidden = pinned.size > 0;

    const rendered = render(active, { pinned, hovered });
    if (Array.isArray(rendered)) {
      stage.replaceChildren(...rendered);
    } else {
      stage.replaceChildren(rendered);
    }
    cleanPlotNodes(stage);
  }

  update();
  return wrap;
}

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const num = (n) => Math.round(n).toLocaleString("en-US");

// 1. Did the request go cold? Split by pause since the previous request and by whether a new turn had started.
const COLD_BY_GAP = [
  { gap: "Under 5 min", turn: "Same turn", cold: 449, pairs: 27117 },
  { gap: "Under 5 min", turn: "New turn", cold: 144, pairs: 445 },
  { gap: "5 to 60 min", turn: "Same turn", cold: 33, pairs: 579 },
  { gap: "5 to 60 min", turn: "New turn", cold: 341, pairs: 510 },
].map((d) => ({ ...d, pct: (100 * d.cold) / d.pairs }));

// 2. First block that differed from the best earlier request, for 204 cold requests (share of cold cache-write cost).
const COLD_CAUSES = [
  { cause: "AGENTS.md or skill catalog edit", short: "AGENTS.md, skills", group: "Self-inflicted", pct: 50, n: 72 },
  { cause: "MEMORY.md reload, turn context", short: "MEMORY.md reload", group: "Self-inflicted", pct: 10, n: 15 },
  { cause: "Fork with other tool schemas", short: "Fork tool schemas", group: "Self-inflicted", pct: 6, n: 15 },
  { cause: "Idle over 1 h, or first request", short: "Idle or first start", group: "Expired or first", pct: 14, n: 26 },
  { cause: "Identical prefix, still missed", short: "Unexplained miss", group: "Unexplained", pct: 11, n: 42 },
  { cause: "Other request kinds, new content", short: "Other", group: "Other", pct: 8, n: 34 },
];
const CAUSE_GROUPS = [
  { id: "Self-inflicted", label: "Self-inflicted (66%)", color: "#dc2626" },
  { id: "Expired or first", label: "Expired or first request (14%)", color: "#2563eb" },
  { id: "Unexplained", label: "Unexplained (11%)", color: "#94a3b8" },
  { id: "Other", label: "Other (8%)", color: "#cbd5e1" },
];

// 3. Live prompt-hold test: [turn, input tokens, cache-read tokens, cache-write tokens], one value per thread.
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
const holdRows = (rows, series) =>
  rows.map(([turn, input, read, written]) => ({
    turn,
    series,
    pct: (100 * sum(read)) / sum(input),
    read: sum(read) / read.length,
    written: sum(written) / written.length,
    reset: series === "grow" && turn === 13, // the diff passed 8,000 characters, so the hold started over
  }));
const HOLD_SERIES = [
  { id: "one", label: "One-line edits", color: "#16a34a", name: "One-line edits (3 threads)" },
  { id: "grow", label: "Growing rule list", color: "#4269d0", name: "Growing rule list (2 threads)" },
];
const HOLD = { one: holdRows(HOLD_ONE_LINE, "one"), grow: holdRows(HOLD_GROWING, "grow") };
// The in-place AGENTS.md edit from the intro: 12,934 tokens read, 210,982 written.
const INTRO_TRACE_PCT = (100 * 12934) / (12934 + 210982);

// One screenshot per step, with byte limits inactive. Step values are measured after eviction.
const SCREENSHOT_STEPS = 30;
const SCREENSHOT_CAP = 10;
const SCREENSHOT_TARGET = 2;
const SCREENSHOT_POLICIES = [
  { id: "unbounded", label: "Unbounded", color: "#94a3b8", retain: (n) => n },
  { id: "sliding", label: "Sliding window", color: "#dc2626", retain: (n) => Math.min(n, SCREENSHOT_CAP) },
  {
    id: "batch",
    label: `${SCREENSHOT_CAP}-to-${SCREENSHOT_TARGET} hysteresis`,
    color: "#2563eb",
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

const CODE_MODE_ARMS = [
  { id: "pi", label: "Pi 1.7.0", color: "#94a3b8" },
  { id: "mindroom", label: "MindRoom Code Mode", color: "#2563eb" },
];
// Task, mobile label, Pi and MindRoom totals in thousands, Pi and MindRoom passes, outlier flag.
const CODE_MODE_TASKS = [
  ["Catalog discovery", "Catalog discovery", 156.2, 104.5, 5, 5, false],
  ["Partial-fail batch", "Partial-fail batch", 138.4, 112.7, 4, 4, false],
  ["Mixed struct/text", "Mixed struct/text", 104.1, 86.7, 5, 4, false],
  ["Bulk update", "Bulk update", 151.2, 134.3, 5, 5, false],
  ["Strict write & verify", "Strict write", 259.4, 241.6, 4, 4, false],
  ["Fanout regressions", "Fanout regressions", 128.2, 137.7, 5, 5, false],
  ["Paginated incidents", "Paginated", 57.6, 76.8, 5, 5, false],
  ["Large log needle", "Large log needle", 362.7, 465.3, 5, 5, true],
].map(([task, short, pi, mr, piPass, mrPass, outlier]) => ({
  task,
  short,
  outlier,
  delta: (100 * (mr - pi)) / pi,
  results: [[pi, piPass], [mr, mrPass]],
}));

const signedPct = (n, digits = 0) => `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;

export default {
  turnBoundary({ Plot, width }) {
    const narrow = width < 520;
    const items = [
      { id: "Same turn", label: "Same turn", color: "#94a3b8" },
      { id: "New turn", label: "New turn", color: "#dc2626" },
    ];
    return withInteractiveLegend({
      key: "turnBoundary",
      items,
      render: (active) =>
        Plot.plot({
          width,
          height: 190,
          marginLeft: narrow ? 92 : 112,
          marginRight: narrow ? 52 : 170,
          marginBottom: 48,
          style: STYLE,
          x: {
            domain: [0, 70],
            label: "Requests that went cold (%)",
            grid: true,
            ticks: narrow ? [0, 25, 50] : [0, 10, 20, 30, 40, 50, 60, 70],
            tickFormat: (d) => `${d}%`,
            ...X_LABEL,
          },
          y: { axis: null, domain: ["Same turn", "New turn"] },
          fy: { domain: ["Under 5 min", "5 to 60 min"], label: null, padding: 0.28 },
          color: { domain: ["Same turn", "New turn"], range: ["#94a3b8", "#dc2626"] },
          marks: [
            Plot.barX(COLD_BY_GAP, {
              fy: "gap",
              y: "turn",
              x: "pct",
              fill: "turn",
              fillOpacity: (d) => (!active || active.has(d.turn) ? 1 : 0.16),
              insetTop: 1,
              insetBottom: 1,
              rx: 2,
            }),
            Plot.text(COLD_BY_GAP, {
              fy: "gap",
              y: "turn",
              x: "pct",
              text: (d) =>
                narrow
                  ? `${d.pct < 10 ? d.pct.toFixed(1) : Math.round(d.pct)}%`
                  : `${d.pct < 10 ? d.pct.toFixed(1) : Math.round(d.pct)}% (${num(d.cold)} of ${num(d.pairs)})`,
              textAnchor: "start",
              dx: 6,
              fontSize: 11.5,
              fontWeight: (d) => (d.turn === "New turn" ? 700 : 500),
              fillOpacity: (d) => (!active || active.has(d.turn) ? 1 : 0.3),
            }),
            Plot.tip(
              COLD_BY_GAP,
              Plot.pointer({
                fy: "gap",
                y: "turn",
                x: "pct",
                title: (d) =>
                  `${d.gap} since the previous request, ${d.turn.toLowerCase()}\n${num(d.cold)} of ${num(d.pairs)} requests went cold (${d.pct.toFixed(1)}%)`,
              })
            ),
          ],
        }),
    });
  },

  coldWriteCauses({ Plot, width }) {
    const narrow = width < 520;
    const label = (d) => (narrow ? d.short : d.cause);
    const order = COLD_CAUSES.map(label);
    return withInteractiveLegend({
      key: "coldWriteCauses",
      items: CAUSE_GROUPS,
      render: (active) => {
        const on = (d) => !active || active.has(d.group);
        return Plot.plot({
          width,
          height: 34 * COLD_CAUSES.length + 66,
          marginLeft: narrow ? 140 : 226,
          marginRight: narrow ? 44 : 176,
          marginBottom: 48,
          style: STYLE,
          x: {
            domain: [0, 52],
            label: "Share of cold cache-write cost (%)",
            grid: true,
            ticks: narrow ? [0, 25, 50] : [0, 10, 20, 30, 40, 50],
            tickFormat: (d) => `${d}%`,
            ...X_LABEL,
          },
          y: { domain: order, label: null, padding: 0.3 },
          color: { domain: CAUSE_GROUPS.map((g) => g.id), range: CAUSE_GROUPS.map((g) => g.color) },
          marks: [
            Plot.barX(COLD_CAUSES, { y: label, x: "pct", fill: "group", fillOpacity: (d) => (on(d) ? 1 : 0.16), rx: 3 }),
            Plot.text(COLD_CAUSES, {
              y: label,
              x: "pct",
              text: (d) => `${d.pct}%`,
              textAnchor: "start",
              dx: 6,
              fontWeight: 600,
              fillOpacity: (d) => (on(d) ? 1 : 0.3),
            }),
            ...(narrow
              ? []
              : [
                  Plot.ruleX([{ x: 50, y1: order[0], y2: order[2] }], {
                    x: "x",
                    y1: "y1",
                    y2: "y2",
                    dx: 44,
                    stroke: "#dc2626",
                    strokeWidth: 1.5,
                    strokeOpacity: !active || active.has("Self-inflicted") ? 1 : 0.2,
                  }),
                  Plot.text([{ x: 50, y: order[1] }], {
                    x: "x",
                    y: "y",
                    text: () => "66% self-inflicted",
                    dx: 52,
                    textAnchor: "start",
                    fontWeight: 700,
                    fill: "#dc2626",
                    fillOpacity: !active || active.has("Self-inflicted") ? 1 : 0.2,
                  }),
                ]),
            Plot.tip(
              COLD_CAUSES,
              Plot.pointerY({
                y: label,
                x: "pct",
                title: (d) =>
                  `${d.cause}\n${d.pct}% of cold cache-write cost\n${d.n} of 204 cold requests\nGroup: ${d.group}`,
              })
            ),
          ],
        });
      },
    });
  },

  holdVsRewrite({ Plot, width }) {
    const narrow = width < 520;
    const turns = HOLD.grow.map((d) => d.turn);
    const reset = HOLD.grow.find((d) => d.reset);
    const halo = { stroke: "var(--bg, var(--mr-bg, #ffffff))", strokeWidth: 4, paintOrder: "stroke" };
    return withInteractiveLegend({
      key: "holdVsRewrite",
      items: HOLD_SERIES,
      render: (active) => {
        const on = (id) => !active || active.has(id);
        const marks = [
          Plot.ruleY([INTRO_TRACE_PCT], { stroke: "#ef4444", strokeDasharray: "5 4" }),
          Plot.text([{ turn: turns[0], y: INTRO_TRACE_PCT }], {
            x: "turn",
            y: "y",
            text: () => (narrow ? "Edit in place (intro): 5.8%" : "Edit in place, no hold (the trace from the intro): 5.8%"),
            textAnchor: "start",
            dx: -4,
            dy: -9,
            fontWeight: 600,
            fill: "#ef4444",
          }),
        ];
        for (const s of HOLD_SERIES) {
          marks.push(
            Plot.line(HOLD[s.id], {
              x: "turn",
              y: "pct",
              stroke: s.color,
              strokeWidth: on(s.id) ? 2.6 : 1.6,
              strokeOpacity: on(s.id) ? 1 : 0.14,
            }),
            Plot.dot(HOLD[s.id], {
              x: "turn",
              y: "pct",
              fill: (d) => (d.reset ? "#ef4444" : s.color),
              fillOpacity: on(s.id) ? 1 : 0.16,
              stroke: "var(--bg, var(--mr-bg, #ffffff))",
              strokeWidth: 1.5,
              r: (d) => (d.reset ? 5.5 : 3.5),
            })
          );
        }
        if (on("grow")) {
          marks.push(
            Plot.text([reset], {
              x: "turn",
              y: "pct",
              text: () => (narrow ? "Hold resets: one\nfull rewrite (17%)" : "Diff passed 8,000 characters: the hold\nresets, one full rewrite (17%)"),
              textAnchor: "end",
              lineAnchor: "bottom",
              dx: -10,
              dy: -6,
              lineHeight: 1.25,
              fontWeight: 600,
              fill: "currentColor",
              ...halo,
            }),
            Plot.text([HOLD.grow.find((d) => d.turn === 12)], {
              x: "turn",
              y: "pct",
              text: (d) => `${Math.round(d.pct)}%`,
              dy: 14,
              fontWeight: 700,
              fontSize: 11.5,
              fill: "currentColor",
              ...halo,
            })
          );
        }
        if (on("one")) {
          marks.push(
            Plot.text([HOLD.one[HOLD.one.length - 1]], {
              x: "turn",
              y: "pct",
              text: (d) => `${Math.round(d.pct)}%`,
              dy: -11,
              fontWeight: 700,
              fontSize: 11.5,
              fill: "currentColor",
              ...halo,
            })
          );
        }
        marks.push(
          Plot.ruleY([0]),
          Plot.tip(
            HOLD_SERIES.filter((s) => on(s.id)).flatMap((s) => HOLD[s.id]),
            Plot.pointer({
              x: "turn",
              y: "pct",
              title: (d) =>
                `Turn ${d.turn}: ${HOLD_SERIES.find((s) => s.id === d.series).name}\n${d.pct.toFixed(1)}% of input tokens read from cache\n${num(d.written)} tokens written, ${num(d.read)} read${d.reset ? "\nHold reset: the whole prompt was written again" : ""}`,
            })
          )
        );
        return Plot.plot({
          width,
          height: narrow ? 270 : 300,
          marginLeft: 50,
          marginRight: narrow ? 14 : 22,
          marginTop: 28,
          marginBottom: 46,
          style: STYLE,
          x: {
            type: "point",
            domain: turns,
            padding: 0.5,
            label: narrow ? "Turn (one more prompt edit before each)" : "Turn (one more system prompt edit lands before each)",
            labelAnchor: "center",
            labelOffset: 40,
            tickFormat: (d) => (narrow && d % 2 ? "" : `${d}`),
          },
          y: {
            domain: [0, 104],
            ticks: [0, 25, 50, 75, 100],
            label: "Input tokens read from cache (%)",
            grid: true,
            tickFormat: (d) => `${d}%`,
          },
          marks,
        });
      },
    });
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
    const bg = "var(--bg, var(--mr-bg, #ffffff))";
    const callouts = [
      {
        id: sliding.id,
        y: 27,
        note: narrow ? `Sliding window: ${sliding.busts.length} busts` : "Sliding window: busts the cache every step once full",
      },
      {
        id: batch.id,
        y: 23,
        note: narrow ? `Batch prune: ${batch.busts.length} busts` : `Batch prune: only ${batch.busts.length} busts in ${SCREENSHOT_STEPS} steps`,
      },
    ];
    return withInteractiveLegend({
      key: "screenshotHysteresis",
      items,
      render: (active) => {
        const on = (id) => !active || active.has(id);
        return Plot.plot({
          width,
          height: narrow ? 270 : 300,
          marginLeft: 52,
          marginRight: narrow ? 14 : 22,
          marginBottom: 48,
          style: STYLE,
          x: { domain: [1, SCREENSHOT_STEPS], ticks: [1, 5, 10, 15, 20, 25, 30], label: "Tool step", ...X_LABEL },
          y: { domain: [0, 32], ticks: [0, 10, 20, 30], label: "Screenshots in context", grid: true },
          marks: [
            ...items.map((s) => Plot.line(s.rows, {
              ...xy,
              stroke: s.color,
              strokeDasharray: s.id === "unbounded" ? "5 4" : null,
              strokeWidth: s.id === "unbounded" ? 1.8 : 2.6,
              strokeOpacity: on(s.id) ? 1 : 0.14,
            })),
            Plot.dot(sliding.busts, {
              ...xy,
              fill: sliding.color,
              fillOpacity: on(sliding.id) ? 1 : 0.16,
              r: narrow ? 3 : 3.5,
            }),
            Plot.dot(batch.busts, {
              ...xy,
              fill: bg,
              stroke: batch.color,
              strokeWidth: 2,
              opacity: on(batch.id) ? 1 : 0.16,
              r: 4.5,
            }),
            Plot.text(callouts.filter((d) => on(d.id)), {
              x: 1,
              y: "y",
              text: "note",
              dx: 6,
              textAnchor: "start",
              fontWeight: 600,
              stroke: bg,
              strokeWidth: 4,
              paintOrder: "stroke",
            }),
            Plot.tip(
              SCREENSHOT_POLICIES.filter((s) => on(s.id)).flatMap((s) => s.rows.map((d) => ({ ...d, label: s.label }))),
              Plot.pointer({
                ...xy,
                title: (d) =>
                  `Tool step ${d.step}: ${d.label}\n${d.count} ${d.count === 1 ? "screenshot" : "screenshots"} in context\n${d.bust ? "Eviction busted the prefix cache" : "Prefix cache stayed warm"}`,
              })
            ),
          ],
        });
      },
    });
  },

  codeModeTasks({ Plot, width }) {
    const narrow = width < 520;
    const taskLabel = (d) => (narrow ? d.short : d.task);
    const items = CODE_MODE_ARMS;
    const rows = CODE_MODE_TASKS.flatMap((d) => d.results.map(([tokens, pass], i) => ({
      ...d, arm: items[i].id, label: items[i].label, tokens, pass,
    })));
    const arms = items.map((s) => s.id);
    const barXY = { fy: taskLabel, y: "arm", x: "tokens" };
    const maxTokens = 520;
    return withInteractiveLegend({
      key: "codeModeTasks",
      items,
      render: (active) => {
        const on = (id) => !active || active.has(id);
        return Plot.plot({
          width,
          height: 40 * CODE_MODE_TASKS.length + 66,
          marginLeft: narrow ? 118 : 140,
          marginRight: narrow ? 44 : 54,
          marginBottom: 48,
          style: STYLE,
          x: {
            domain: [0, maxTokens],
            label: "Total tokens across 5 models",
            grid: true,
            ticks: narrow ? [0, 200, 400] : [0, 100, 200, 300, 400, 500],
            tickFormat: (d) => (d === 0 ? "0" : `${d}k`),
            ...X_LABEL,
          },
          y: { axis: null, domain: arms },
          fy: { domain: CODE_MODE_TASKS.map(taskLabel), axis: null, padding: 0.2 },
          color: { domain: arms, range: items.map((s) => s.color) },
          marks: [
            Plot.axisFy({ anchor: "left", label: null, fontSize: narrow ? 11 : 12.5 }),
            Plot.barX(rows, {
              ...barXY, fill: "arm", fillOpacity: (d) => (on(d.arm) ? 1 : 0.16),
              insetTop: 1, insetBottom: 1, rx: 2,
            }),
            Plot.text(CODE_MODE_TASKS, {
              fy: taskLabel, x: maxTokens, text: (d) => signedPct(d.delta),
              textAnchor: "start", dx: 4, fontSize: 11.5, fontWeight: 600,
            }),
            Plot.text(rows.filter((d) => d.outlier && d.arm === "mindroom" && on(d.arm)), {
              ...barXY,
              text: (d) => `${narrow ? "50 KiB cap" : "50 KiB stdout cap"}: +${Math.round(d.results[1][0] - d.results[0][0])}k`,
              textAnchor: "end", dx: -6, fontSize: 11, fontWeight: 600, fill: "white",
            }),
            Plot.tip(
              rows.filter((d) => on(d.arm)),
              Plot.pointerY({
                ...barXY,
                px: 0, // Use a shared x for hit-testing so the nearest bar row wins across facets.
                title: (d) =>
                  `${d.task}\n${d.label}\n${d.tokens.toFixed(1)}k tokens\nDelta vs. Pi: ${signedPct(d.arm === "pi" ? 0 : d.delta, 1)}\nPassed: ${d.pass}/5`,
              })
            ),
          ],
        });
      },
    });
  },
};

// Interactive Observable Plot charts for "Designing functions for AI isn't the same as designing them for humans"
// Data measured on 2026-11-27 (PST) from mindroom-ai/mindroom git snapshots:
//   before: df7f97a04 (2026-11-24 13:16 PST, before #4332 prompt tightening and Waves 1-9)
//   after:  295a31a16 (2026-11-27 17:34 PST, origin/main after Agno deletion + tool schema pass)
// Tokenized as compact JSON with tiktoken o200k_base.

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
      opacity: 0.42;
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

// 1. Representative agent request (tests/fixtures/agno_parity/prompts/agent_anthropic.json)
const AGENT_REQUEST = [
  { stage: "Before (Nov 24)", part: "System prompt", x1: 0, x2: 2968, total: 6877, fns: 23 },
  { stage: "Before (Nov 24)", part: "Tool schemas", x1: 2968, x2: 6877, total: 6877, fns: 23 },
  { stage: "After (Nov 27)", part: "System prompt", x1: 0, x2: 1215, total: 2955, fns: 9 },
  { stage: "After (Nov 27)", part: "Tool schemas", x1: 1215, x2: 2955, total: 2955, fns: 9 },
];

const AGENT_TOTALS = [
  { stage: "Before (Nov 24)", total: 6877, label: "6,877 tok (23 tools)" },
  { stage: "After (Nov 27)", total: 2955, label: "2,955 tok (9 tools, -57%)" },
];

// 2. Top toolkits in tests/fixtures/agno_parity/tools/schemas.json (df7f97a04 -> 295a31a16)
const TOOLKIT_ROWS = [
  ["github", 39, 5, 6670, 1658],
  ["gmail", 26, 5, 4180, 1266],
  ["workflow", 6, 2, 3454, 2033],
  ["outlook_mail", 10, 4, 3243, 1540],
  ["outlook_calendar", 8, 2, 3203, 1183],
  ["docker", 24, 3, 3129, 819],
  ["spotify", 18, 4, 3123, 820],
  ["microsoft_teams", 11, 2, 2808, 923],
  ["google_calendar", 14, 2, 2564, 788],
  ["e2b", 19, 4, 2397, 726],
  ["atlassian", 13, 4, 2384, 1490],
  ["slack", 9, 3, 2224, 1163],
  ["homeassistant", 11, 2, 1449, 488],
];

export default {
  agentRequest({ Plot, width }) {
    const narrow = width < 520;
    const items = [
      { id: "System prompt", label: "System prompt", color: "#97bbf5" },
      { id: "Tool schemas", label: "Tool schemas", color: "#4269d0" },
    ];
    return withInteractiveLegend({
      key: "agentRequest",
      items,
      render: (active) => {
        const single = active && active.size === 1 ? [...active][0] : null;
        const labels = single
          ? AGENT_REQUEST.filter((d) => d.part === single).map((d) => ({
              stage: d.stage,
              total: d.total,
              label: `${(d.x2 - d.x1).toLocaleString()} tok`,
            }))
          : AGENT_TOTALS;
        return Plot.plot({
          width,
          height: 175,
          marginLeft: narrow ? 108 : 128,
          marginRight: narrow ? 132 : 172,
          marginBottom: 48,
          style: STYLE,
          x: {
            domain: [0, 7400],
            label: "Fixed tokens sent on every request (o200k_base)",
            grid: true,
            tickFormat: (d) => `${d / 1000}k`,
            ...X_LABEL,
          },
          y: {
            domain: ["Before (Nov 24)", "After (Nov 27)"],
            label: null,
            padding: 0.32,
          },
          color: {
            domain: ["System prompt", "Tool schemas"],
            range: ["#97bbf5", "#4269d0"],
          },
          marks: [
            Plot.barX(AGENT_REQUEST, {
              y: "stage",
              x1: "x1",
              x2: "x2",
              fill: "part",
              fillOpacity: (d) => (!active || active.has(d.part) ? 1 : 0.16),
              rx: 3,
            }),
            Plot.text(labels, {
              y: "stage",
              x: "total",
              text: "label",
              textAnchor: "start",
              dx: 8,
              fontWeight: 600,
            }),
            Plot.tip(
              AGENT_REQUEST,
              Plot.pointer({
                y: "stage",
                x: (d) => (d.x1 + d.x2) / 2,
                title: (d) =>
                  `${d.stage}\n${d.part}: ${(d.x2 - d.x1).toLocaleString()} tokens\nTotal fixed prefix: ${d.total.toLocaleString()} tokens (${d.fns} functions)`,
              })
            ),
          ],
        });
      },
    });
  },

  catalogReduction({ Plot, width }) {
    const narrow = width < 520;
    const data = TOOLKIT_ROWS.flatMap(([toolkit, bf, af, bt, at]) => {
      const pct = Math.round(((at - bt) / bt) * 100);
      return [
        { toolkit, state: "Before (Nov 24)", tokens: bt, fns: bf, bf, af, bt, at, pct },
        { toolkit, state: "After (Nov 27)", tokens: at, fns: af, bf, af, bt, at, pct },
      ];
    });
    const labels = TOOLKIT_ROWS.map(([toolkit, bf, af, bt, at]) => ({
      toolkit,
      x: bt,
      label: `${bf} -> ${af} fns (${Math.round(((at - bt) / bt) * 100)}%)`,
    }));
    const items = [
      { id: "Before (Nov 24)", label: "Before (Nov 24)", color: "#cbd5e1" },
      { id: "After (Nov 27)", label: "After (Nov 27)", color: "#4269d0" },
    ];

    return withInteractiveLegend({
      key: "catalogReduction",
      items,
      render: (active) =>
        Plot.plot({
          width,
          height: 36 * TOOLKIT_ROWS.length + 86,
          marginLeft: narrow ? 118 : 138,
          marginRight: narrow ? 105 : 135,
          marginBottom: 52,
          style: STYLE,
          x: {
            domain: [0, 7200],
            label: "Schema tokens per toolkit (o200k_base)",
            grid: true,
            tickFormat: (d) => `${d / 1000}k`,
            ...X_LABEL,
          },
          y: { axis: null, domain: ["Before (Nov 24)", "After (Nov 27)"] },
          fy: { domain: TOOLKIT_ROWS.map((r) => r[0]), label: null, padding: 0.28 },
          color: {
            domain: ["Before (Nov 24)", "After (Nov 27)"],
            range: ["#cbd5e1", "#4269d0"],
          },
          marks: [
            Plot.barX(data, {
              fy: "toolkit",
              y: "state",
              x: "tokens",
              fill: "state",
              fillOpacity: (d) => (!active || active.has(d.state) ? 1 : 0.16),
              insetTop: 1,
              insetBottom: 1,
              rx: 2,
            }),
            Plot.text(labels, {
              fy: "toolkit",
              y: () => "Before (Nov 24)",
              x: "x",
              text: "label",
              textAnchor: "start",
              dx: 6,
              fontSize: 11.5,
            }),
            Plot.tip(
              data,
              Plot.pointer({
                fy: "toolkit",
                y: "state",
                x: "tokens",
                title: (d) =>
                  `${d.toolkit} (${d.state})\nSchema: ${d.tokens.toLocaleString()} tokens (${d.fns} functions)\nChange: ${d.bf} -> ${d.af} functions, ${k(d.bt)} -> ${k(d.at)} tokens (${d.pct}%)`,
              })
            ),
          ],
        }),
    });
  },

  githubShapes({ Plot, width }) {
    const narrow = width < 520;
    const ml = 54;
    const mr = narrow ? 16 : 24;
    const ORDER = ["1 fn", "2 fns", "5 fns", "39 fns"];
    const ARMS = [
      { arm: "1 fn", fns: 1, avgTok: 1649, schemaTok: 1258, maxParams: 42, pass: 79, wrongOp: 5, leaked: 7, missing: 9, passLabel: "79%" },
      { arm: "2 fns", fns: 2, avgTok: 1751, schemaTok: 1338, maxParams: 28, pass: 83, wrongOp: 8, leaked: 1, missing: 8, passLabel: "83%" },
      { arm: "5 fns", fns: 5, avgTok: 1971, schemaTok: 1488, maxParams: 15, pass: 93, wrongOp: 4, leaked: 0, missing: 3, passLabel: narrow ? "93%" : "93% avg" },
      { arm: "39 fns", fns: 39, avgTok: 5710, schemaTok: 4480, maxParams: 10, pass: 93, wrongOp: 4, leaked: 0, missing: 3, passLabel: "93%" },
    ];
    const MODEL_POINTS = [
      { model: "gpt-5-mini", arm: "1 fn", avgTok: 1235, pass: 100, n: "20/20" },
      { model: "gpt-5-mini", arm: "2 fns", avgTok: 1283, pass: 95, n: "19/20" },
      { model: "gpt-5-mini", arm: "5 fns", avgTok: 1337, pass: 100, n: "20/20" },
      { model: "gpt-5-mini", arm: "39 fns", avgTok: 3290, pass: 100, n: "20/20" },
      { model: "gemma-4-31b", arm: "1 fn", avgTok: 1624, pass: 90, n: "18/20" },
      { model: "gemma-4-31b", arm: "2 fns", avgTok: 1718, pass: 100, n: "20/20" },
      { model: "gemma-4-31b", arm: "5 fns", avgTok: 1921, pass: 100, n: "20/20" },
      { model: "gemma-4-31b", arm: "39 fns", avgTok: 5572, pass: 90, n: "18/20" },
      { model: "gemma-4-26b", arm: "1 fn", avgTok: 1626, pass: 70, n: "14/20" },
      { model: "gemma-4-26b", arm: "2 fns", avgTok: 1719, pass: 75, n: "15/20" },
      { model: "gemma-4-26b", arm: "5 fns", avgTok: 1922, pass: 90, n: "18/20" },
      { model: "gemma-4-26b", arm: "39 fns", avgTok: 5578, pass: 95, n: "19/20" },
      { model: "qwen3.5-9b", arm: "1 fn", avgTok: 1682, pass: 70, n: "14/20" },
      { model: "qwen3.5-9b", arm: "2 fns", avgTok: 1798, pass: 80, n: "16/20" },
      { model: "qwen3.5-9b", arm: "5 fns", avgTok: 2058, pass: 90, n: "18/20" },
      { model: "qwen3.5-9b", arm: "39 fns", avgTok: 6188, pass: 100, n: "20/20" },
      { model: "inkling-2:mini", arm: "1 fn", avgTok: 2080, pass: 65, n: "13/20" },
      { model: "inkling-2:mini", arm: "2 fns", avgTok: 2236, pass: 65, n: "13/20" },
      { model: "inkling-2:mini", arm: "5 fns", avgTok: 2618, pass: 85, n: "17/20" },
      { model: "inkling-2:mini", arm: "39 fns", avgTok: 7921, pass: 80, n: "16/20" },
    ];
    const COLORS = {
      "5-model avg": "#16a34a",
      "gpt-5-mini": "#64748b",
      "gemma-4-31b": "#0ea5e9",
      "gemma-4-26b": "#8b5cf6",
      "qwen3.5-9b": "#f59e0b",
      "inkling-2:mini": "#ec4899",
    };
    const ITEMS = Object.entries(COLORS).map(([id, color]) => ({ id, label: id, color }));

    return withInteractiveLegend({
      key: "githubShapes",
      items: ITEMS,
      render: (active) => {
        const showAvg = !active || active.has("5-model avg");
        const selectedModels = active ? [...active].filter((id) => id !== "5-model avg") : [];
        const singleModel = active && active.size === 1 && selectedModels.length === 1 ? selectedModels[0] : null;

        // Compute bottom token bars: follow selected model(s), or 5-model average by default
        const tokBars = ORDER.map((arm) => {
          const base = ARMS.find((a) => a.arm === arm);
          let val = base.avgTok;
          if (selectedModels.length > 0 && !active.has("5-model avg")) {
            const pts = MODEL_POINTS.filter((p) => p.arm === arm && selectedModels.includes(p.model));
            val = Math.round(pts.reduce((s, p) => s + p.avgTok, 0) / pts.length);
          }
          return { arm, avgTok: val };
        });
        const tok5 = tokBars.find((b) => b.arm === "5 fns").avgTok;
        const tok39 = tokBars.find((b) => b.arm === "39 fns").avgTok;
        const mult = (tok39 / tok5).toFixed(1).replace(/\.0$/, "");
        tokBars.forEach((b) => {
          b.tokLabel = b.arm === "39 fns" ? `${(b.avgTok / 1000).toFixed(1)}k (${mult}x)` : `${(b.avgTok / 1000).toFixed(1)}k`;
        });
        const maxTok = Math.max(...tokBars.map((b) => b.avgTok));
        const yMax = Math.ceil((maxTok * 1.2) / 1000) * 1000;
        const tokAxisLabel = singleModel
          ? `Avg prompt tok (${singleModel})`
          : selectedModels.length > 0 && !active.has("5-model avg")
            ? `Avg prompt tok (${selectedModels.length} selected)`
            : "Avg prompt tok (5-model avg)";

        const marks = [
          Plot.barY([{ arm: "5 fns", y1: 58, y2: 108 }], {
            x: "arm",
            y1: "y1",
            y2: "y2",
            fill: "#16a34a",
            fillOpacity: 0.08,
            rx: 4,
          }),
        ];

        // Draw dimmed model lines first, then highlighted model lines on top
        const modelNames = ["gpt-5-mini", "gemma-4-31b", "gemma-4-26b", "qwen3.5-9b", "inkling-2:mini"];
        const orderedModels = [
          ...modelNames.filter((m) => active && !active.has(m)),
          ...modelNames.filter((m) => !active || active.has(m)),
        ];
        for (const m of orderedModels) {
          const pts = MODEL_POINTS.filter((p) => p.model === m);
          const isHi = active ? active.has(m) : false;
          const isDim = active ? !active.has(m) : false;
          marks.push(
            Plot.line(pts, {
              x: "arm",
              y: "pass",
              stroke: COLORS[m],
              strokeOpacity: isHi ? 1 : isDim ? 0.14 : 0.5,
              strokeWidth: isHi ? 3.2 : 1.6,
            }),
            Plot.dot(pts, {
              x: "arm",
              y: "pass",
              fill: COLORS[m],
              fillOpacity: isHi ? 1 : isDim ? 0.16 : 0.78,
              stroke: isHi ? "var(--bg, var(--mr-bg, #ffffff))" : "none",
              strokeWidth: isHi ? 2 : 0,
              r: isHi ? 5.5 : 3.5,
            })
          );
        }

        // 5-model average line
        marks.push(
          Plot.line(ARMS, {
            x: "arm",
            y: "pass",
            stroke: "#16a34a",
            strokeOpacity: showAvg ? 1 : 0.14,
            strokeWidth: showAvg ? 3.4 : 1.8,
          }),
          Plot.dot(ARMS, {
            x: "arm",
            y: "pass",
            fill: "#16a34a",
            fillOpacity: showAvg ? 1 : 0.16,
            stroke: "var(--bg, var(--mr-bg, #ffffff))",
            strokeWidth: showAvg ? 2 : 0,
            r: showAvg ? 5.5 : 3.5,
          })
        );

        // Clean non-overlapping point labels: single selected model OR 5-model avg
        if (singleModel) {
          const pts = MODEL_POINTS.filter((p) => p.model === singleModel);
          marks.push(
            Plot.text(pts, {
              x: "arm",
              y: "pass",
              text: (d) => `${d.n} (${d.pass}%)`,
              dy: -13,
              textAnchor: "middle",
              fontWeight: 700,
              fontSize: 11.5,
              fill: COLORS[singleModel],
              stroke: "var(--bg, var(--mr-bg, #ffffff))",
              strokeWidth: 4,
              paintOrder: "stroke",
            })
          );
        } else if (showAvg) {
          marks.push(
            Plot.text(ARMS, {
              x: "arm",
              y: "pass",
              text: "passLabel",
              dy: -12,
              textAnchor: "middle",
              fontWeight: 700,
              fontSize: 12,
              fill: "#16a34a",
              stroke: "var(--bg, var(--mr-bg, #ffffff))",
              strokeWidth: 4,
              paintOrder: "stroke",
            })
          );
        }

        // Hover tips for active series
        if (showAvg) {
          marks.push(
            Plot.tip(
              ARMS,
              Plot.pointerX({
                x: "arm",
                y: "pass",
                title: (d) =>
                  `${d.arm} (5-model avg: ${d.pass}/100)\nSchema: ${d.schemaTok.toLocaleString()} tok (max ${d.maxParams} params/fn)\nAvg prompt: ${d.avgTok.toLocaleString()} tok/call\nWrong op: ${d.wrongOp} | Leaked args: ${d.leaked} | Missing args: ${d.missing}`,
              })
            )
          );
        }
        const tipModels = active ? MODEL_POINTS.filter((p) => active.has(p.model)) : MODEL_POINTS;
        if (tipModels.length > 0) {
          marks.push(
            Plot.tip(
              tipModels,
              Plot.pointer({
                x: "arm",
                y: "pass",
                title: (d) => `${d.model} · ${d.arm}\nPassed: ${d.n} (${d.pass}%)\nAvg prompt: ${d.avgTok.toLocaleString()} tok`,
              })
            )
          );
        }

        const accPlot = Plot.plot({
          width,
          height: narrow ? 240 : 260,
          marginLeft: ml,
          marginRight: mr,
          marginTop: 24,
          marginBottom: 14,
          style: STYLE,
          x: { domain: ORDER, axis: null, padding: 0.35 },
          y: {
            domain: [58, 110],
            ticks: [60, 70, 80, 90, 100],
            label: "First-try pass rate (%)",
            grid: true,
            tickFormat: (d) => `${d}%`,
          },
          marks,
        });

        const tokPlot = Plot.plot({
          width,
          height: 140,
          marginLeft: ml,
          marginRight: mr,
          marginTop: 22,
          marginBottom: 38,
          style: STYLE,
          x: { domain: ORDER, label: "GitHub schema shape (same 39 operations)", padding: 0.35 },
          y: {
            domain: [0, yMax],
            ticks: 4,
            label: tokAxisLabel,
            grid: true,
            tickFormat: (d) => (d === 0 ? "0" : `${(d / 1000).toFixed(0)}k`),
          },
          marks: [
            Plot.barY(tokBars, {
              x: "arm",
              y: "avgTok",
              fill: (d) => (d.arm === "5 fns" ? "#16a34a" : d.arm === "39 fns" ? "#ef4444" : "#94a3b8"),
              fillOpacity: (d) => (d.arm === "5 fns" ? 0.9 : 0.72),
              rx: 3,
            }),
            Plot.text(tokBars, {
              x: "arm",
              y: "avgTok",
              text: "tokLabel",
              dy: -7,
              fontSize: 11.5,
              fontWeight: (d) => (d.arm === "5 fns" || d.arm === "39 fns" ? 700 : 500),
              fill: (d) => (d.arm === "5 fns" ? "#16a34a" : d.arm === "39 fns" ? "#ef4444" : "currentColor"),
            }),
            Plot.ruleY([0]),
          ],
        });

        return [accPlot, tokPlot];
      },
    });
  },

  spendBreakdown({ Plot, width }) {
    const narrow = width < 520;
    // 7-day real MindRoom usage (345,924 OpenRouter-priced requests, Nov 20-27 2026)
    // OpenRouter list-price spend share (%) by billing bucket
    const ROWS = [
      ["All models", 29.7, 21.6, 30.0, 18.7, 345924, 91.8],
      ["GPT-6.2 Sol", 40.1, 41.2, 0.1, 18.6, 19026, 95.6],
      ["Claude Opus 5.5", 38.7, 35.7, 2.7, 22.9, 85883, 95.6],
      ["GPT-6.2 Astra", 33.4, 54.0, 0.2, 12.5, 61155, 93.6],
      ["Claude Fable 5.2", 28.3, 24.6, 7.4, 39.6, 14897, 97.0],
      ["Gemini 4 Neon", 24.8, 0.0, 58.1, 17.1, 161925, 89.0],
    ];
    const segs = ROWS.flatMap(([model, cr, cw, unc, out, reqs, crTok]) => {
      let x = 0;
      const parts = [
        ["Cache read", cr],
        ["Cache write", cw],
        ["Uncached input", unc],
        ["Output", out],
      ];
      return parts
        .filter(([, v]) => v > 0)
        .map(([bucket, v]) => {
          const item = { model, bucket, x1: x, x2: x + v, pct: v, reqs, crTok };
          x += v;
          return item;
        });
    });
    const items = [
      { id: "Cache read", label: "Cache read", color: "#2563eb" },
      { id: "Cache write", label: "Cache write", color: "#60a5fa" },
      { id: "Uncached input", label: "Uncached input", color: "#f59e0b" },
      { id: "Output", label: "Output", color: "#16a34a" },
    ];

    return withInteractiveLegend({
      key: "spendBreakdown",
      items,
      render: (active) => {
        const minLabelPct = active ? 7 : 12;
        return Plot.plot({
          width,
          height: 255,
          marginLeft: narrow ? 120 : 128,
          marginRight: narrow ? 14 : 24,
          marginBottom: 48,
          style: STYLE,
          x: {
            domain: [0, 100],
            label: "Share of estimated spend (%)",
            grid: true,
            tickFormat: (d) => `${d}%`,
            ...X_LABEL,
          },
          y: {
            domain: ROWS.map((r) => r[0]),
            label: null,
            padding: 0.28,
          },
          color: {
            domain: ["Cache read", "Cache write", "Uncached input", "Output"],
            range: ["#2563eb", "#60a5fa", "#f59e0b", "#16a34a"],
          },
          marks: [
            Plot.barX(segs, {
              y: "model",
              x1: "x1",
              x2: "x2",
              fill: "bucket",
              fillOpacity: (d) => (!active || active.has(d.bucket) ? 1 : 0.14),
              rx: 2,
            }),
            Plot.text(
              segs.filter((d) => d.pct >= minLabelPct && (!active || active.has(d.bucket))),
              {
                y: "model",
                x: (d) => (d.x1 + d.x2) / 2,
                text: (d) => (active ? `${d.pct.toFixed(0)}%` : `${Math.round(d.pct)}%`),
                fill: (d) => (d.bucket === "Cache read" ? "#ffffff" : "#0f172a"),
                fontWeight: 600,
                fontSize: 11,
              }
            ),
            Plot.tip(
              active ? segs.filter((d) => active.has(d.bucket)) : segs,
              Plot.pointer({
                y: "model",
                x: (d) => (d.x1 + d.x2) / 2,
                title: (d) =>
                  `${d.model} (${d.reqs.toLocaleString()} requests)\n${d.bucket}: ${d.pct.toFixed(1)}% of spend\nCache-read token share: ${d.crTok}%`,
              })
            ),
          ],
        });
      },
    });
  },
};

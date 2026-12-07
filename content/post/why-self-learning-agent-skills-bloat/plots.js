const TEXT = "var(--text, var(--mr-text, #0f172a))";
const MUTED = "var(--muted, var(--mr-text-muted, #64748b))";
const LINE = "var(--line, var(--mr-border, #cbd5e1))";
const SURFACE = "var(--mr-surface-raised, var(--bg, var(--mr-bg, #ffffff)))";
const FONT = "system-ui, -apple-system, sans-serif";
const STYLE = { background: "transparent", color: TEXT, fontFamily: FONT, fontSize: "12px" };
const TEAL = "#168091";
const AMBER = "#bf6232";
const OPUS = "#4774c7";
const ASTRA = "#865fba";
const TIP = { fill: SURFACE, stroke: LINE, fontSize: 12, lineWidth: 23 };

// The stratified audit sampled 100 rules across 8 live auto-learned skills.
const RULES = [
  { category: "Local environment traps", pct: 24, row: 1.2, color: TEAL, detail: "Local pitfalls not inferable from code." },
  { category: "Explicit user preferences", pct: 16, row: 2.1, color: TEAL, detail: "Explicit workflow and style rules." },
  { category: "Generic engineering advice", pct: 28, row: 4.2, color: AMBER, detail: "Generic advice models already know." },
  { category: "Stale one-off lore", pct: 19, row: 5.1, color: AMBER, detail: "Fixed bugs, merged PRs, dead workarounds." },
  { category: "Duplicates of AGENTS/MEMORY", pct: 13, row: 6, color: AMBER, detail: "Already in the standing prompt context." },
];

// A/B 1, Stratum × Arm, S1. Scores and trap-error counts use completed runs.
const ARMS = [
  { arm: "No skills", row: 0, opus: 0.32, astra: 0.40, tokens: 232444, errors: 6, completed: 25, color: "#738198" },
  { arm: "Bloated live", row: 1, opus: 2.63, astra: 2.17, tokens: 3622631, errors: 3, completed: 30, color: AMBER },
  { arm: "Compact distilled", row: 2, opus: 2.33, astra: 2.10, tokens: 809388, errors: 0, completed: 30, color: TEAL },
];
const [, bloated, compact] = ARMS;
const retained = Math.round(100 * (compact.opus + compact.astra) / (bloated.opus + bloated.astra));
const tokenRatio = (bloated.tokens / compact.tokens).toFixed(1);
const score = (n) => n.toFixed(2);
const millions = (n) => `${(n / 1e6).toFixed(2)}M`;
const trapErrorCount = (d) => `${d.errors}/${d.completed}`;
const trapErrors = (d) => `${trapErrorCount(d)} trap errors`;
const armTip = (d) => [
  d.arm,
  `Opus 5.5: ${score(d.opus)} / 3`,
  `Astra: ${score(d.astra)} / 3`,
  `Input: ${d.tokens.toLocaleString("en-US")} tokens`,
  `Trap errors (wrong/stale local convention): ${trapErrorCount(d)}`,
  ...(d === compact ? ["Skill files: 90.8% smaller"] : []),
].join("\n");

function element(tag, text, style) {
  const node = document.createElement(tag);
  if (text !== null) node.textContent = text;
  Object.assign(node.style, style);
  return node;
}

function figure({ width, kicker, title, subtitle }) {
  const wrap = element("div", null, { color: TEXT, fontFamily: FONT, lineHeight: "1.4" });
  wrap.append(
    element("div", kicker, {
      color: MUTED, fontSize: "11px", fontWeight: "700", letterSpacing: "0.1em", textTransform: "uppercase",
    }),
    element("div", title, {
      color: "currentColor", margin: "5px 0 3px", fontSize: width < 520 ? "21px" : "24px",
      fontWeight: "700", lineHeight: "1.2", letterSpacing: "-0.025em",
    }),
    element("div", subtitle, { color: MUTED, fontSize: "13px" }),
  );
  return wrap;
}

function cleanPlotNodes(root) {
  for (const svg of root.querySelectorAll("svg[fill]")) {
    svg.style.fill = svg.getAttribute("fill");
  }
  for (const el of root.querySelectorAll("svg [aria-label]")) {
    el.removeAttribute("aria-label");
  }
  return root;
}

function rects(Plot, data, { x, halfHeight, fill, fillOpacity }) {
  return Plot.rectX(data, {
    x1: 0, x2: x, y1: (d) => d.row - halfHeight, y2: (d) => d.row + halfHeight,
    fill, fillOpacity, rx: 2,
  });
}

function valueLabels(Plot, data, x, text) {
  return Plot.text(data, { x, y: "row", text, dx: 6, textAnchor: "start", fontWeight: 650 });
}

function armLabels(Plot, marginLeft, showTrapErrors = false) {
  const left = { x: 0, y: "row", dx: 1 - marginLeft, textAnchor: "start" };
  return [
    Plot.text(ARMS, { ...left, text: "arm", dy: showTrapErrors ? -7 : 0, fontWeight: 650 }),
    ...(showTrapErrors ? [Plot.text(ARMS, { ...left, text: trapErrors, dy: 9, fill: MUTED, fontSize: 11 })] : []),
  ];
}

function armTips(Plot, px, { marginLeft, marginRight }) {
  // Center the wide tip horizontally and open it toward the interior of the panel.
  const options = {
    ...TIP, lineWidth: 26, frameAnchor: "middle", dx: (marginRight - marginLeft) / 2,
    px, y: "row", maxRadius: 21, title: armTip,
  };
  return [
    Plot.tip(ARMS.slice(0, -1), Plot.pointerY({ ...options, anchor: "top" })),
    Plot.tip(ARMS.slice(-1), Plot.pointerY({ ...options, anchor: "bottom" })),
  ];
}

export default {
  ruleAudit({ Plot, width }) {
    const narrow = width < 520;
    const marginLeft = narrow ? 12 : 225;
    const marginRight = 32;
    const cap = 30;
    const halfHeight = narrow ? 0.13 : 0.15;
    const groups = [{ row: 0.33, label: "40% useful" }, { row: 3.28, label: "60% waste" }];
    // Sample the entire bar for hit testing, independent of where the tip is drawn.
    const hitTargets = RULES.flatMap((d) => {
      const steps = Math.ceil((width - marginLeft - marginRight) * d.pct / cap / 24);
      return Array.from({ length: steps + 1 }, (_, i) => ({ ...d, hit: d.pct * i / steps }));
    });
    const wrap = figure({
      width, kicker: "Stratified rule audit", title: "Useful knowledge vs. waste",
      subtitle: "100 rules across 8 live auto-learned skills",
    });
    wrap.append(Plot.plot({
      width,
      height: narrow ? 317 : 255,
      marginLeft,
      marginRight,
      marginTop: 8,
      marginBottom: 25,
      style: STYLE,
      ariaLabel: "40% useful knowledge, 60% waste",
      ariaDescription: RULES.map((d) => `${d.category}: ${d.pct}%. ${d.detail}`).join(" "),
      x: { domain: [0, cap], ticks: [0, 10, 20, 30], tickFormat: (d) => `${d}%`, label: null },
      y: { domain: [6.55, 0], axis: null },
      marks: [
        rects(Plot, RULES, { x: cap, halfHeight, fill: LINE, fillOpacity: 0.22 }),
        rects(Plot, RULES, { x: "pct", halfHeight, fill: "color" }),
        Plot.text(groups, {
          x: 0, y: "row", text: "label", dx: 1 - marginLeft, textAnchor: "start", fontSize: 14, fontWeight: 750,
        }),
        Plot.text(RULES, {
          x: 0, y: "row", text: "category", dx: 1 - marginLeft, dy: narrow ? -15 : 0,
          textAnchor: "start", fontWeight: 500,
        }),
        valueLabels(Plot, RULES, "pct", (d) => `${d.pct}%`),
        Plot.tip(hitTargets, Plot.pointer({
          ...TIP, x: narrow ? cap / 2 : (d) => d.pct / 2, px: "hit", y: "row", maxRadius: 21,
          anchor: narrow ? "bottom" : undefined,
          title: (d) => `${d.category}: ${d.pct}%\n${d.detail}`,
        })),
      ],
    }));
    return cleanPlotNodes(wrap);
  },

  abTrapEval({ Plot, width }) {
    const marginLeft = width < 520 ? 119 : 148;
    const frame = {
      width, height: 169, marginLeft, marginRight: 36, marginTop: 5, marginBottom: 24, style: STYLE,
      y: { domain: [2.54, -0.54], axis: null },
    };
    const wrap = figure({
      width, kicker: "A/B evaluation · S1 local traps", title: `Compact skills kept ${retained}% of the mean score`,
      subtitle: `Bloated live used ${tokenRatio}x as many input tokens as compact distilled.`,
    });
    const panelTitle = (text) => element("div", text, {
      color: "currentColor", margin: "15px 0 3px", paddingTop: "10px", borderTop: `1px solid ${LINE}`,
      fontSize: "13px", fontWeight: "700",
    });
    const legend = element("div", null, { display: "flex", gap: "14px", color: MUTED, fontSize: "12px" });
    for (const [judge, color] of [["Opus 5.5", OPUS], ["Astra", ASTRA]]) {
      const item = element("span", null, { display: "inline-flex", alignItems: "center", gap: "5px" });
      item.append(element("span", null, { width: "9px", height: "9px", borderRadius: "2px", background: color }), judge);
      legend.append(item);
    }
    const scores = ARMS.flatMap((d) => [
      { row: d.row - 0.16, value: d.opus, color: OPUS },
      { row: d.row + 0.16, value: d.astra, color: ASTRA },
    ]);
    wrap.append(
      panelTitle("Blind-judge score (0 to 3)"),
      legend,
      Plot.plot({
        ...frame,
        ariaLabel: "Mean blind-judge scores by arm",
        ariaDescription: ARMS.map((d) => `${d.arm}: Opus 5.5 ${score(d.opus)}, Astra ${score(d.astra)}.`).join(" "),
        x: { domain: [0, 3], ticks: [0, 1, 2, 3], grid: true, tickFormat: "d", label: null },
        marks: [
          rects(Plot, scores, { x: "value", halfHeight: 0.105, fill: "color" }),
          armLabels(Plot, marginLeft),
          valueLabels(Plot, scores, "value", (d) => score(d.value)),
          ...armTips(Plot, (d) => (d.opus + d.astra) / 2, frame),
        ],
      }),
      panelTitle("Total input tokens"),
      Plot.plot({
        ...frame,
        ariaLabel: "Total S1 input tokens and trap errors by arm",
        ariaDescription: ARMS.map((d) => `${d.arm}: ${d.tokens.toLocaleString("en-US")} input tokens, ${trapErrors(d)}.`).join(" "),
        x: { domain: [0, 4e6], ticks: [0, 1e6, 2e6, 3e6, 4e6], grid: true, tickFormat: (d) => d ? `${d / 1e6}M` : "0", label: null },
        marks: [
          rects(Plot, ARMS, { x: "tokens", halfHeight: 0.16, fill: "color" }),
          armLabels(Plot, marginLeft, true),
          valueLabels(Plot, ARMS, "tokens", (d) => millions(d.tokens)),
          ...armTips(Plot, (d) => d.tokens / 2, frame),
        ],
      }),
      element("div", "6 tasks across 5 models. No skills completed 25 of 30 runs. Both skill arms completed all 30.", {
        color: MUTED, fontSize: "12px", marginTop: "5px",
      }),
    );
    return cleanPlotNodes(wrap);
  },
};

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
const [noSkills, bloated, compact] = ARMS;
const retained = Math.round(100 * (compact.opus + compact.astra) / (bloated.opus + bloated.astra));
const tokenRatio = (bloated.tokens / compact.tokens).toFixed(1);
const score = (n) => n.toFixed(2);
const millions = (n) => `${(n / 1e6).toFixed(2)}M`;
const tokenLabel = (d) => `${millions(d.tokens)}${d === noSkills ? ` (${d.completed} runs)` : ""}`;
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

const panelTitle = (text) => element("div", text, {
  color: "currentColor", margin: "15px 0 3px", paddingTop: "10px", borderTop: `1px solid ${LINE}`,
  fontSize: "13px", fontWeight: "700",
});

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

function ruleAudit({ Plot, width }) {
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
}

function abTrapEval({ Plot, width }) {
  const marginLeft = width < 520 ? 119 : 148;
  const frame = {
    width, height: 169, marginLeft, marginRight: 36, marginTop: 5, marginBottom: 24, style: STYLE,
    y: { domain: [2.54, -0.54], axis: null },
  };
  const wrap = figure({
    width, kicker: "A/B evaluation · S1 local traps", title: `Compact skills kept ${retained}% of the mean score`,
    subtitle: `Bloated live used ${tokenRatio}x as many input tokens as compact distilled.`,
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
        valueLabels(Plot, ARMS, "tokens", tokenLabel),
        ...armTips(Plot, (d) => d.tokens / 2, frame),
      ],
    }),
    element("div", "6 tasks across 5 models. No skills completed 25 of 30 runs. Both skill arms completed all 30.", {
      color: MUTED, fontSize: "12px", marginTop: "5px",
    }),
  );
  return cleanPlotNodes(wrap);
}

const LEARNER_OLD = "#c26a35";
const LEARNER_NEW = "#1e7e8c";
const GATES = [
  { gate: "Old step counter", rate: 163, color: LEARNER_OLD },
  {
    gate: "New evidence gate", rate: 13.5, color: LEARNER_NEW,
    recall: "Caught 8 of 9 sessions flagged by either judge, and 2 of 2 explicit user preferences",
  },
];
const PROMPT_GROUPS = [
  { metric: "False edits on agreed skips", sessions: 12, edits: [3, 0], oldColor: LEARNER_OLD },
  { metric: "Candidate lessons saved", sessions: 8, edits: [2, 1], oldColor: "#5078c9" },
];
const PROMPTS = ['Old "Be ACTIVE" prompt', "New default prompt"];
const replayRate = (d) => `${d.rate} reviews per day in replay`;
const gateLabel = (d) => `${d.rate} / day${d.recall ? ` (${Math.round(GATES[0].rate / d.rate)}x fewer)` : ""}`;
const metricLabel = (d) => `${d.metric} (${d.sessions} sessions)`;
const fraction = (d) => `${d.edits} / ${d.sessions}`;

function replayChart({ Plot, width }) {
  const marginLeft = width < 520 ? 130 : 164;
  const marginRight = 72;
  return Plot.plot({
    width, height: 128, marginLeft, marginRight, marginTop: 4, marginBottom: 4, style: STYLE,
    ariaLabel: "Trigger gate reviews per day in a 160-session replay",
    ariaDescription: GATES.map((d) => `${d.gate}: ${replayRate(d)}. ${d.recall ? d.recall + "." : ""}`).join(" "),
    x: { domain: [0, GATES[0].rate], axis: null },
    y: { domain: GATES.map((d) => d.gate), axis: null, padding: 0.58 },
    marks: [
      Plot.ruleX([0], { stroke: LINE }),
      Plot.barX(GATES, { x: "rate", y: "gate", fill: "color", rx: 2 }),
      Plot.text(GATES, {
        x: 0, y: "gate", text: "gate", dx: 1 - marginLeft, textAnchor: "start", fontWeight: 650,
      }),
      Plot.text(GATES, {
        x: "rate", y: "gate", text: gateLabel, dx: 6, textAnchor: "start", fontWeight: 650,
      }),
      ...GATES.map((gate, i) => Plot.tip([gate], Plot.pointerY({
        ...TIP, ariaHidden: true, frameAnchor: "middle", dx: (marginRight - marginLeft) / 2,
        anchor: i === 0 ? "top" : "bottom",
        px: (d) => d.rate / 2, y: "gate", maxRadius: 16,
        title: (d) => [replayRate(d), d.recall].filter(Boolean).join("\n"),
      }))),
    ],
  });
}

function promptChart({ Plot, width }) {
  const marginLeft = 164;
  const countOffset = 46;
  const maxSessions = PROMPT_GROUPS[0].sessions;
  // Cap the dot pitch on wide plots and reserve label space on both sides on phones.
  const marginRight = Math.max(countOffset + 2, width - marginLeft - (maxSessions - 1) * 20);
  const groups = PROMPT_GROUPS.map((d, i) => ({ ...d, row: i * 3.5 }));
  const rows = groups.flatMap((d) => PROMPTS.map((prompt, i) => ({
    prompt, row: d.row + 1 + i, edits: d.edits[i], sessions: d.sessions,
    color: i === 0 ? d.oldColor : LEARNER_NEW,
  })));
  const dots = rows.flatMap((d) => Array.from({ length: d.sessions }, (_, i) => ({
    x: i + 1, row: d.row, color: i < d.edits ? d.color : "none",
  })));
  const ring = `color-mix(in srgb, ${MUTED} 66%, ${LINE})`;
  const highlight = `color-mix(in srgb, ${LEARNER_NEW} 72%, ${TEXT})`;
  const left = { x: 1, y: "row", dx: 1 - marginLeft, textAnchor: "start" };
  return Plot.plot({
    width, height: 166, marginLeft, marginRight, marginTop: 10, marginBottom: 10, style: STYLE,
    ariaLabel: "Reviewer outcomes on a 20-session panel",
    ariaDescription: groups.map((d) => `${metricLabel(d)}. ${PROMPTS.map((p, i) => `${p}: ${d.edits[i]} / ${d.sessions}.`).join(" ")}`).join(" "),
    x: { domain: [1, maxSessions], axis: null },
    y: { domain: [rows.at(-1).row, 0], axis: null },
    marks: [
      Plot.text(groups, { ...left, text: metricLabel, fontWeight: 700, fontSize: 12 }),
      Plot.text(rows, { ...left, text: "prompt", fontWeight: 500 }),
      Plot.dot(dots, {
        x: "x", y: "row", r: width < 520 ? 3.5 : 4.5, fill: "color", strokeWidth: 1,
        stroke: (d) => d.color === "none" ? ring : d.color,
      }),
      Plot.text(rows, {
        x: maxSessions, y: "row", dx: countOffset, text: fraction, textAnchor: "end", fontWeight: 700,
        fill: (d) => d.edits === 0 ? highlight : TEXT,
      }),
    ],
  });
}

function learnerBeforeAfter({ Plot, width }) {
  const wrap = figure({
    width, kicker: "TRIGGER GATE & PROMPT EVALUATION", title: "Fewer reviews, zero false edits",
    subtitle: "Two separate benchmarks: replay trigger frequency on top, prompt behavior on a 20-session panel below.",
  });
  wrap.append(
    panelTitle("Trigger gate: reviews per day (160-session replay)"),
    replayChart({ Plot, width }),
    panelTitle("Reviewer prompt: outcomes per session (20-session panel)"),
    promptChart({ Plot, width }),
    element("div", "Filled dots mark sessions where the reviewer edited a skill. Optional two-stage triage saved 2 of 8 with 0 of 12 false edits.", {
      color: MUTED, fontSize: "12px", marginTop: "5px",
    }),
  );
  return cleanPlotNodes(wrap);
}

export default { ruleAudit, abTrapEval, learnerBeforeAfter };

// MindRoom collaboration and review costs, net production LOC by PR, and pipefunc 0.94.0 MapSpec lowering.
const STYLE_ID = "rg-frontier-model-plots-styles";
const CSS = `
  .rg-wf, .rg-map-lower, .rg-loc, .rg-hub, .rg-dag, .rg-cost {
    color-scheme: light;
    --rg-surface: var(--mr-surface, var(--surface, light-dark(#f8fafc, #111827)));
    --rg-bg: var(--mr-bg, var(--bg, light-dark(#ffffff, #0b1120)));
    --rg-line: var(--mr-border, var(--line, light-dark(#cbd5e1, #334155)));
    --rg-text: var(--mr-text, var(--text, light-dark(#0f172a, #e2e8f0)));
    --rg-muted: var(--mr-text-muted, var(--muted, light-dark(#475569, #94a3b8)));
    --rg-accent: var(--mr-accent, var(--accent, light-dark(#2563eb, #60a5fa)));
    --rg-teal: light-dark(#0b5d56, #5eead4);
    --rg-orange: light-dark(#9a3412, #fdba74);
    --rg-blue: light-dark(#1d4ed8, #93c5fd);
    --rg-body: var(--body, var(--mr-font, system-ui, -apple-system, sans-serif));
    --rg-mono: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    width: 100%;
    color: var(--rg-text);
    font: 13px/1.4 var(--rg-body);
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) .rg-wf,
    :root:not([data-theme="light"]) .rg-map-lower,
    :root:not([data-theme="light"]) .rg-loc,
    :root:not([data-theme="light"]) .rg-hub,
    :root:not([data-theme="light"]) .rg-dag,
    :root:not([data-theme="light"]) .rg-cost { color-scheme: dark; }
  }
  :root[data-theme="dark"] .rg-wf,
  :root[data-theme="dark"] .rg-map-lower,
  :root[data-theme="dark"] .rg-loc,
  :root[data-theme="dark"] .rg-hub,
  :root[data-theme="dark"] .rg-dag,
  :root[data-theme="dark"] .rg-cost { color-scheme: dark; }

  .rg-map-lower {
    padding: 12px;
    border: 1px solid var(--rg-line);
    border-radius: var(--r, 14px);
    background: var(--rg-surface);
  }
  .rg-lower-flow {
    display: grid;
    gap: 12px;
    margin-top: 10px;
  }
  .rg-map-lower.is-wide .rg-lower-flow { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .rg-lower-stage {
    position: relative;
    display: grid;
    align-content: start;
    gap: 6px;
    min-width: 0;
    padding: 10px;
    border: 1px solid var(--rg-line);
    border-top: 3px solid var(--rg-tone);
    border-radius: var(--r-sm, 8px);
    background: var(--rg-bg);
  }
  .rg-lower-stage:nth-child(1) { --rg-tone: var(--rg-teal); }
  .rg-lower-stage:nth-child(2) { --rg-tone: var(--rg-orange); }
  .rg-lower-stage:nth-child(3) { --rg-tone: var(--rg-accent); }
  .rg-lower-heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 7px; }
  .rg-lower-role { color: var(--rg-muted); font-size: 12px; font-weight: 600; }
  .rg-lower-map {
    display: grid;
    gap: 4px;
    margin-block: 2px;
    padding: 6px;
    border-radius: var(--r-sm, 8px);
    background: var(--rg-surface);
  }
  .rg-map-lower .rg-code { overflow-wrap: anywhere; }
  .rg-map-lower .rg-title .rg-code { font-size: inherit; font-weight: 650; }
  .rg-lower-heading .rg-code { font-weight: 600; }
  .rg-lower-before { color: var(--rg-muted); }
  .rg-lower-after { font-weight: 700; }
  .rg-lower-arrow {
    position: absolute;
    z-index: 1;
    bottom: -15px;
    left: 14px;
    color: var(--rg-accent);
    background: var(--rg-surface);
    font: 600 14px/16px var(--rg-mono);
  }
  .rg-map-lower.is-wide .rg-lower-arrow { inset: 46% -13px auto auto; }

  .rg-card {
    min-width: 0;
    padding: 12px 10px;
    background: var(--rg-surface);
    border: 1px solid var(--rg-line);
    border-top: 3px solid var(--rg-tone);
    border-radius: var(--r, 10px);
  }
  .rg-title { color: var(--rg-tone); font-size: 15px; font-weight: 700; }
  .rg-sub, .rg-note { color: var(--rg-muted); font-size: 12px; }
  .rg-code { font: 11px/1.4 var(--rg-mono); }
  .rg-rows { display: grid; gap: 4px; margin: 10px 0 6px; }
  .rg-row {
    padding: 4px 7px;
    background: var(--rg-bg);
    border: 1px solid var(--rg-line);
    border-radius: var(--r-sm, 6px);
    overflow-wrap: anywhere;
  }
  .rg-row-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 4px;
    margin-bottom: 2px;
    font-size: 11px;
    font-weight: 700;
  }
  .rg-badge {
    padding: 0 5px;
    border-radius: 999px;
    background: var(--rg-surface);
    color: var(--rg-muted);
    font-weight: 500;
    white-space: nowrap;
  }

  .rg-loc {
    --rg-first-pr: light-dark(#a65037, #e28b72);
    --rg-shipped-pr: light-dark(#2166af, #67adfa);
  }
  .rg-loc, .rg-cost {
    --rg-scope-fill: color-mix(in srgb, var(--rg-text) 7%, transparent);
  }
  .rg-legend { display: flex; flex-wrap: wrap; gap: 6px 18px; padding-bottom: 5px; }
  .rg-legend-item { display: flex; align-items: baseline; gap: 6px; }
  .rg-swatch { width: 10px; height: 10px; align-self: center; flex: none; border-radius: 2px; }
  .rg-legend-id { font-weight: 700; }
  .rg-loc-note, .rg-wf-note, .rg-cost-note { padding-top: 7px; border-top: 1px solid var(--rg-line); }

  .rg-wf-google { --rg-lab: var(--rg-blue); }
  .rg-wf-anthropic { --rg-lab: var(--rg-orange); }
  .rg-wf-openai { --rg-lab: var(--rg-teal); }
  .rg-wf-human { --rg-lab: var(--rg-text); }
  .rg-wf-header {
    --rg-tone: var(--rg-blue);
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 16px;
  }
  .rg-wf-byline { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-bottom: 3px; }
  .rg-wf-byline .rg-title { color: var(--rg-text); }
  .rg-wf-chip {
    padding: 1px 6px;
    border: 1px solid color-mix(in srgb, var(--rg-lab) 35%, var(--rg-line));
    border-radius: 999px;
    color: var(--rg-lab);
    background: color-mix(in srgb, var(--rg-lab) 5%, var(--rg-bg));
    font-size: 11px;
    font-weight: 700;
  }
  .rg-wf-legend { gap: 4px 10px; padding-bottom: 0; font-size: 11px; }
  .rg-wf-legend .rg-swatch { width: 7px; height: 7px; border-radius: 50%; background: var(--rg-lab); }
  .rg-wf-grid { display: grid; gap: 10px; margin-block: 10px; }
  .rg-wf-stage { --rg-tone: var(--rg-line); }
  .rg-wf-stage-heading { display: flex; align-items: center; gap: 6px; font-weight: 700; }
  /* Share the heading row so wrapped titles align without reserving two lines at every width. */
  .rg-wf-grid.is-wide .rg-wf-stage {
    display: grid;
    grid-row: span 2;
    grid-template-rows: subgrid;
    row-gap: 8px;
  }
  .rg-wf-grid.is-wide .rg-wf-stage-heading { min-height: 2.2em; }
  .rg-wf-number {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    flex: none;
    border: 1px solid var(--rg-line);
    border-radius: var(--r-sm, 6px);
    background: var(--rg-bg);
    font: 11px/1 var(--rg-mono);
  }
  .rg-wf-stage .rg-rows { margin: 8px 0 0; }
  .rg-wf-grid.is-wide .rg-rows { align-self: start; margin: 0; }
  .rg-wf-grid.is-stacked .rg-row {
    display: grid;
    grid-template-columns: minmax(0, 7rem) minmax(0, 1fr);
    align-items: center;
    gap: 10px;
  }
  .rg-wf-grid.is-stacked .rg-row-head { margin: 0; }
  .rg-wf-actors { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 5px; }
  .rg-wf-actor { color: var(--rg-lab); white-space: nowrap; }
  .rg-wf-detail { font-size: 12px; font-variant-ligatures: none; }
  .rg-wf-detail .rg-code { white-space: nowrap; }
  .rg-wf-gate { border-color: color-mix(in srgb, var(--rg-text) 28%, var(--rg-line)); }

  .rg-diagram-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 6px; }
  .rg-diagram-stage { display: grid; align-content: start; gap: 6px; }
  .rg-diagram-tag { padding: 2px 5px; border-radius: 5px; background: var(--rg-bg); color: var(--rg-muted); }
  .rg-diagram-effort { margin-left: 4px; color: var(--rg-muted); font-size: 10px; font-weight: 500; }
  .rg-diagram-footer {
    display: grid;
    gap: 4px;
    margin-top: 8px;
    padding: 8px 10px;
    border: 1px solid var(--rg-line);
    border-radius: var(--r-sm, 8px);
    background: var(--rg-surface);
  }
  .rg-diagram-arrow { display: block; color: var(--rg-accent); }

  .rg-hub-parent { --rg-tone: var(--rg-blue); width: fit-content; max-width: 100%; margin-inline: auto; }
  .rg-hub:not(.is-wide) .rg-hub-parent { width: 100%; }
  .rg-hub-fan { width: 100%; height: 36px; }
  .rg-hub-spokes { display: grid; gap: 8px; }
  .rg-hub.is-wide .rg-hub-spokes { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
  .rg-hub-spoke { position: relative; --rg-tone: var(--rg-line); }
  .rg-hub:not(.is-wide) .rg-hub-spoke:first-child { --rg-spoke-lead: 8px; }
  .rg-hub:not(.is-wide) .rg-hub-spoke { padding: var(--rg-spoke-lead, 0px) 0 0 24px; }
  .rg-hub-spoke:not(:last-child):has(.rg-hub-branch)::before {
    content: "";
    position: absolute;
    inset: 0 auto -8px 7.25px;
    width: 1.5px;
    background: var(--rg-accent);
  }
  .rg-hub-branch { position: absolute; inset: var(--rg-spoke-lead, 0px) auto auto 0; width: 24px; height: 26px; }
  .rg-hub.is-wide .rg-hub-spoke > .rg-card { height: 100%; }
  .rg-hub-heading { font-weight: 700; }

  .rg-dag-header { --rg-tone: var(--rg-blue); margin-bottom: 9px; }
  .rg-dag-top { justify-content: space-between; }
  .rg-dag-name { color: var(--rg-text); font-size: 13px; font-weight: 650; overflow-wrap: anywhere; }
  .rg-dag-composes { color: var(--rg-muted); margin-top: 3px; }
  .rg-dag-stages { display: grid; }
  .rg-dag.is-wide .rg-dag-stages { grid-template-columns: repeat(3, minmax(0, 1fr) 18px) minmax(0, 1fr); }
  .rg-dag-arrow { width: 18px; height: 18px; margin-left: 13px; }
  .rg-dag.is-wide .rg-dag-arrow { margin: 16px 0 0; }
  .rg-dag-stage { --rg-tone: var(--rg-line); }
  .rg-dag-heading { display: flex; align-items: center; gap: 5px; font-weight: 700; }
  .rg-dag-gate {
    margin-top: 3px;
    padding: 5px 6px;
    border: 1px dashed var(--rg-muted);
    border-radius: var(--r-sm, 8px);
    background: var(--rg-bg);
  }
  .rg-dag-review { display: grid; gap: 6px; }
  .rg-dag-review > div + div { padding-top: 5px; border-top: 1px solid var(--rg-line); }
  .rg-dag-loop { display: block; width: fit-content; border: 1px solid var(--rg-line); }

`;

const SUBSYSTEMS = [
  ["Runner and eager hooks", 1919, 280],
  ["MapSpec and shapes", 1243, 275],
  ["Core CSR and I/O", 1166, 509],
  ["RunInfo and loading", 684, 218],
  ["Cut v1 integrations", 1199, 10],
];
const PRS = [
  { pr: "#1010", label: "First pass", total: "6,211", color: "var(--rg-first-pr)" },
  { pr: "#1014", label: "After redesign", total: "1,292", color: "var(--rg-shipped-pr)" },
];
const formatLines = new Intl.NumberFormat("en").format;
const REVIEW_COSTS = [
  { model: "GPT-6.2 Sol", lab: "openai", p50: 0.39, mult: "1x", stage: "gate", n: 1323 },
  { model: "GPT-6.2 Sol (xhigh)", lab: "openai", p50: 0.94, mult: "2.4x", stage: "gate", n: 95 },
  { model: "Claude Opus 5.5", lab: "anthropic", p50: 1.13, mult: "2.9x", stage: "heavy", n: 2438 },
  { model: "Gemini 4 Neon", lab: "google", p50: 1.29, mult: "3.3x", stage: "heavy", n: 120 },
  { model: "GPT-6.2 Astra", lab: "openai", p50: 1.76, mult: "4.5x", stage: "heavy", n: 3549 },
  { model: "Claude Fable 5.2", lab: "anthropic", p50: 3.68, mult: "9.4x", stage: "heavy", n: 58 },
  { model: "GPT-6.2 Astra (xhigh)", lab: "openai", p50: 4.34, mult: "11x", stage: "heavy", n: 427 },
];

const LABS = { google: "Google", anthropic: "Anthropic", openai: "OpenAI", human: "Me" };
const MODEL_LABS = {
  Neon: "google", "Gemini 4 Neon": "google", "Fable 5.2": "anthropic", "Opus 5.5": "anthropic",
  Astra: "openai", Sol: "openai",
};
const WORKFLOW = [
  ["Design debate", [
    [["Fable 5.2"], '<span class="rg-code">j*</span> + CSR', "xhigh"],
    [["Astra"], '<span class="rg-code">explode</span> / <span class="rg-code">regroup</span>'],
    [["Me"], 'picked <span class="rg-code">j*</span> UX'],
  ]],
  ["First full pass", [
    [["Neon"], '<span class="rg-code">#1010</span> (+13,136 lines, green tests)', "xhigh"],
    [["Sol", "Opus 5.5", "Astra"], "code review"],
    [["Me"], "rejected bloat, restart"],
  ]],
  ["Audit & rebuild", [
    [["Fable 5.2"], "audit + 405-line prototype", "xhigh"],
    [["Neon"], 'spike <span class="rg-code">#1011</span>, clean <span class="rg-code">#1014</span> (1,292 prod)', "xhigh"],
    [["Sol"], 'prereqs <span class="rg-code">#1012</span>, <span class="rg-code">#1013</span>', "xhigh"],
  ]],
  ["Code & API critique", [
    [["Sol", "Opus 5.5", "Astra"], "code reviews"],
    [["Me"], "asked for UX pass"],
    [["Opus 5.5", "Astra"], 'API critique -> <span class="rg-code">v0.94.0</span>'],
  ]],
];

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

export function mapLowering({ width }) {
  ensureStyles();
  const wide = width >= 600;
  const root = document.createElement("div");
  root.className = `rg-map-lower${wide ? " is-wide" : ""}`;
  const stages = [
    ["Producer", "split_doc", "doc[i] -> chunks[i, j*]", "doc[i] -> chunks[i]",
      'Run once per doc. Pack CSR as <span class="rg-code">values</span> and <span class="rg-code">offsets</span>.'],
    ["Consumer", "score_chunk", "chunks[i, j*] -> scores[i, j*]", "chunks[j] -> scores[j]",
      'Map over flat <span class="rg-code">values</span> in 1-D. Keep the runner and schedulers unchanged.'],
    ["Reducer", "sum_scores", "scores[i, :] -> total[i]", "total = [10, 0, 16]",
      'Slice flat <span class="rg-code">scores</span> by <span class="rg-code">offsets</span> and sum each row.'],
  ];
  root.innerHTML = `
    <div class="rg-title"><span class="rg-code">MapSpec.lowered</span>: Flatten the map</div>
    <div class="rg-lower-flow">${stages.map(([role, func, before, after, note], i) => `
      <div class="rg-lower-stage">
        <div class="rg-lower-heading">
          <span class="rg-lower-role">${i + 1}. ${role}</span>
          <strong class="rg-code">${func}</strong>
        </div>
        <div class="rg-lower-map">
          <div class="rg-code rg-lower-before">${before}</div>
          <div class="rg-code rg-lower-after">${i < 2 ? 'Lowered: ' : ''}${after}</div>
        </div>
        <div class="rg-sub">${note}</div>
        ${i < 2 ? `<span class="rg-lower-arrow" aria-hidden="true">${wide ? "→" : "↓"}</span>` : ""}
      </div>`).join("")}</div>`;
  return root;
}

function labLegend(human = false) {
  return `<div class="rg-legend rg-wf-legend">${Object.entries(LABS).filter(([lab]) => human || lab !== "human")
    .map(([lab, name]) => `<div class="rg-legend-item rg-wf-${lab}"><span class="rg-swatch"></span>${lab === "human" ? "Human" : name}</div>`)
    .join("")}</div>`;
}

function modelChip(name, effort) {
  return `<span class="rg-wf-chip rg-wf-${MODEL_LABS[name]}">${name}${effort ? `<small class="rg-diagram-effort">${effort}</small>` : ""}</span>`;
}

function diagramArrow(path, viewBox, className) {
  return `<svg class="rg-diagram-arrow ${className}" viewBox="${viewBox}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="${path}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

function orchestratorHub({ width }) {
  ensureStyles();
  const wide = width >= 600;
  const root = document.createElement("div");
  root.className = `rg-hub${wide ? " is-wide" : ""}`;
  const roles = [
    ["Design & cold audit", `${modelChip("Fable 5.2")} + ${modelChip("Astra")}`,
      "Independent reads, debate, cold prototype. Zero sunk cost."],
    ["Implement & fix", `${modelChip("Sol")} / ${modelChip("Neon")}`,
      "Minimal mode (1 shell tool). Bounded spec in an isolated worktree."],
    ["Staged review & UX", `${modelChip("Sol")} → ${modelChip("Opus 5.5")} + ${modelChip("Astra")}`,
      "Cross-lab code audit, fresh blind re-checks, separate API pass."],
  ];
  const center = width / 2;
  const left = (width - 24) / 6;
  const down = "v23m-4 -4 4 4 4 -4";
  const fan = `M${center} 0v13M${left} 13H${width - left}` +
    [left, center, width - left].map((x) => `M${x} 13${down}`).join("");
  const branch = diagramArrow("M8 0v12q0 6 6 6h10m-4 -4 4 4 -4 4", "0 0 24 26", "rg-hub-branch");
  root.innerHTML = `
    <div class="rg-card rg-diagram-stage rg-hub-parent">
      <div class="rg-diagram-row"><strong class="rg-title">Orchestrator</strong>${modelChip("Gemini 4 Neon")}</div>
      <div class="rg-sub">One context-rich parent per thread</div>
      <div class="rg-diagram-row">${["AGENTS.md", "Skills", "Memories", "Human thread"]
        .map((item) => `<span class="rg-code rg-diagram-tag">${item}</span>`).join("")}</div>
    </div>
    ${wide ? diagramArrow(fan, `0 0 ${width} 36`, "rg-hub-fan") : ""}
    <div class="rg-hub-spokes">${roles.map(([role, models, detail]) => `
      <div class="rg-hub-spoke">
        ${wide ? "" : branch}
        <div class="rg-card rg-diagram-stage">
          <div class="rg-hub-heading">${role}</div>
          <div class="rg-diagram-row">${models}</div>
          <div class="rg-sub">${detail}</div>
        </div>
      </div>`).join("")}</div>
    <div class="rg-diagram-footer">
      ${labLegend()}
      <div class="rg-note">Fresh minimal context per run (low token overhead, no sunk cost). Agents can also message peers or hand off threads.</div>
    </div>`;
  return root;
}

function workflowDag({ width }) {
  ensureStyles();
  const wide = width >= 660;
  const root = document.createElement("div");
  root.className = `rg-dag${wide ? " is-wide" : ""}`;
  const arrow = diagramArrow(wide ? "M1 9h16m-4 -4 4 4 -4 4" : "M9 1v16m-4 -4 4 4 4 -4", "0 0 18 18", "rg-dag-arrow");
  const review = `<div class="rg-dag-review">
    <div><div class="rg-sub">Pre-gate</div>${modelChip("Sol")}</div>
    <div><div class="rg-sub">Cross-lab parallel</div><div class="rg-diagram-row">${modelChip("Opus 5.5")} + ${modelChip("Astra")}</div></div>
    <div><span class="rg-code rg-diagram-tag rg-dag-loop">↻ Fix → fresh blind pass</span></div>
    <div class="rg-sub">Optional: <strong>Simplify</strong> → <strong>Verified SHA</strong></div>
  </div>`;
  const stages = [
    ["Design consult", "foreach", `${modelChip("Astra", "xhigh")} ${modelChip("Neon", "xhigh")} ${modelChip("Opus 5.5")}`,
      "Read-only parallel reads, JSON schema output", ""],
    ["Synthesize", "", modelChip("Neon"), "Reconcile consensus and scope", `
      <div class="rg-dag-gate"><div class="rg-diagram-row"><strong>Human gate</strong><span class="rg-code">ask_user</span></div>
        <div class="rg-sub">Only on product or scope split</div></div>`],
    ["Implement", "run()", modelChip("Sol", "xhigh"), "Isolated git worktree + remote tests", ""],
    ["Staged review", "run()", "", "", review],
  ];
  root.innerHTML = `
    <div class="rg-card rg-dag-header">
      <div class="rg-diagram-row rg-dag-top">
        <div class="rg-diagram-row"><strong class="rg-code rg-dag-name">design_implement_review.py</strong><span class="rg-code rg-diagram-tag">mindroom.workflow</span></div>
        ${labLegend(true)}
      </div>
      <div class="rg-sub">Saved Python workflow: every node is cached and resumable</div>
      <div class="rg-diagram-row rg-dag-composes"><span class="rg-sub">Composes</span>
        <span class="rg-code">implement_and_review.py</span> + <span class="rg-code">pr_review_cycle.py</span></div>
    </div>
    <div class="rg-dag-stages">${stages.map(([title, badge, models, detail, extra], i) => `
      <div class="rg-card rg-diagram-stage rg-dag-stage">
        <div class="rg-dag-heading"><span class="rg-wf-number">${i + 1}</span><span>${title}</span></div>
        ${badge ? `<div class="rg-diagram-row"><span class="rg-code rg-diagram-tag">${badge}</span>${i === 0 ? '<span class="rg-sub">parallel</span>' : ""}</div>` : ""}
        ${models ? `<div class="rg-diagram-row">${models}</div>` : ""}
        ${detail ? `<div class="rg-sub">${detail}</div>` : ""}
        ${extra}
      </div>`).join(arrow)}</div>
    <div class="rg-note rg-diagram-footer">Every agent(), shell(), and tool() call is saved. A failure or restart resumes from the last completed node.</div>`;
  return root;
}

export default {
  orchestratorHub,
  workflowDag,

  modelWorkflow({ width }) {
    ensureStyles();
    const columns = width >= 680 ? 4 : width >= 460 ? 2 : 1;
    const root = document.createElement("div");
    root.className = "rg-wf";
    const legend = Object.entries(LABS).map(([lab, name]) => `
      <div class="rg-legend-item rg-wf-${lab}"><span class="rg-swatch"></span>${name}</div>`).join("");
    const stages = WORKFLOW.map(([title, rows], i) => `
      <div class="rg-card rg-wf-stage">
        <div class="rg-wf-stage-heading"><span class="rg-wf-number">${i + 1}</span><span>${title}</span></div>
        <div class="rg-rows">${rows.map(([actors, detail, effort]) => `
          <div class="rg-row${actors[0] === "Me" ? " rg-wf-gate" : ""}">
            <div class="rg-row-head">
              <div class="rg-wf-actors">${actors.map((actor) => actor === "Me"
                ? '<span class="rg-wf-chip rg-wf-human">Me</span>'
                : `<span class="rg-wf-actor rg-wf-${MODEL_LABS[actor]}">${actor}</span>`).join(" ")}</div>
              ${effort ? `<span class="rg-badge">${effort}</span>` : ""}
            </div>
            <div class="rg-wf-detail">${detail}</div>
          </div>`).join("")}</div>
      </div>`).join("");
    root.innerHTML = `
      <div class="rg-card rg-wf-header">
        <div>
          <div class="rg-wf-byline">
            <span class="rg-title">MindRoom orchestrator</span>
            <span class="rg-wf-chip rg-wf-google">Gemini 4 Neon</span>
          </div>
          <div class="rg-sub">116 subagent runs across 3 labs (Dec 4-6, 2026)</div>
        </div>
        <div class="rg-legend rg-wf-legend">${legend}</div>
      </div>
      <div class="rg-wf-grid${columns === 4 ? " is-wide" : columns === 1 ? " is-stacked" : ""}"
           style="grid-template-columns: ${columns === 1 ? "minmax(0, 1fr)" : `repeat(${columns}, minmax(0, 1fr))`}">
        ${stages}
      </div>
      <div class="rg-note rg-wf-note">Human steering at 3 gates (UX choice, bloat reset, API critique). Models debated, prototyped, built, and reviewed across labs.</div>`;
    return root;
  },

  mapLowering,

  reviewCostByModel({ Plot, width }) {
    ensureStyles();
    const narrow = width < 500;
    const channels = { fy: "model", x: "p50" };
    const chart = Plot.plot({
      width,
      height: 36 * REVIEW_COSTS.length + 55,
      marginTop: 8,
      marginLeft: narrow ? 108 : 144,
      marginRight: 88,
      marginBottom: 46,
      style: { background: "transparent", fontFamily: "var(--rg-body)", fontSize: "12px" },
      x: {
        domain: [0, 4.8],
        label: "Median cost per fresh code review (USD)",
        labelAnchor: "center",
        labelArrow: false,
        grid: true,
        ticks: narrow ? [0, 2, 4] : [0, 1, 2, 3, 4],
        tickFormat: (d) => `$${d}`,
      },
      y: { axis: null },
      fy: {
        domain: REVIEW_COSTS.map(({ model }) => model),
        label: null,
        padding: 0.14,
        tickSize: 0,
        tickPadding: 8,
        tickFormat: narrow ? (label) => label.replace(" (xhigh)", "\n(xhigh)") : undefined,
      },
      color: {
        domain: ["openai", "anthropic", "google"],
        range: ["var(--rg-teal)", "var(--rg-orange)", "var(--rg-blue)"],
      },
      marks: [
        Plot.rect(REVIEW_COSTS.filter(({ stage }) => stage === "gate"), { fy: "model", fill: "var(--rg-scope-fill)", rx: 3 }),
        Plot.barX(REVIEW_COSTS, { ...channels, fill: "lab", insetTop: 5, insetBottom: 5, rx: 2 }),
        Plot.text(REVIEW_COSTS, {
          ...channels,
          text: ({ p50, mult }) => `$${p50.toFixed(2)} (${mult})`,
          fill: "var(--text, var(--mr-text, currentColor))",
          textAnchor: "start",
          dx: 5,
          fontSize: 11.5,
        }),
      ],
    });
    // The shortcode's container supplies the image role and accessible name.
    chart.removeAttribute("role");
    chart.removeAttribute("aria-label");
    for (const node of chart.querySelectorAll("[role], [aria-label]")) {
      node.removeAttribute("role");
      node.removeAttribute("aria-label");
    }

    const root = document.createElement("div");
    root.className = "rg-cost";
    root.innerHTML = labLegend();
    const note = document.createElement("div");
    note.className = "rg-note rg-cost-note";
    const total = formatLines(REVIEW_COSTS.reduce((sum, { n }) => sum + n, 0));
    note.textContent = `Shaded rows: Stage 1 pre-gate (Sol). Default effort is high unless noted. n = ${total} reviews (Nov 16 to Dec 7, 2026).`;
    root.append(chart, note);
    return root;
  },

  locComparison({ Plot, width }) {
    ensureStyles();
    const narrow = width < 500;
    // Scope cuts are separate from the core-engine comparison and stay at the bottom.
    const subsystems = SUBSYSTEMS.map(([subsystem]) => subsystem);
    const data = SUBSYSTEMS.flatMap(([subsystem, ...counts]) =>
      PRS.map(({ pr }, i) => ({ subsystem, pr, lines: counts[i] }))
    );
    const prOrder = PRS.map(({ pr }) => pr);
    const channels = { fy: "subsystem", y: "pr", x: "lines" };
    const chart = Plot.plot({
      width,
      height: 50 * subsystems.length + 55,
      marginTop: 8,
      marginLeft: narrow ? 112 : 150,
      marginRight: 49,
      marginBottom: 46,
      style: { background: "transparent", fontFamily: "var(--rg-body)", fontSize: "12px" },
      x: {
        domain: [0, 2000],
        label: "Net production lines",
        labelAnchor: "center",
        labelArrow: false,
        grid: true,
        ticks: narrow ? [0, 1000, 2000] : [0, 500, 1000, 1500, 2000],
        tickFormat: formatLines,
      },
      y: { axis: null, domain: prOrder, padding: 0.17 },
      fy: {
        domain: subsystems,
        label: null,
        padding: 0.23,
        tickSize: 0,
        tickPadding: 8,
        tickFormat: narrow ? (label) => label.replace(" and ", "\nand ").replace(" integrations", "\nintegrations") : undefined,
      },
      color: { domain: prOrder, range: PRS.map(({ color }) => color) },
      marks: [
        Plot.rect([subsystems.at(-1)], { fy: (d) => d, fill: "var(--rg-scope-fill)", rx: 3 }),
        Plot.barX(data, { ...channels, fill: { value: "pr", scale: "color" }, rx: 2 }),
        Plot.text(data, {
          ...channels,
          text: (d) => formatLines(d.lines),
          fill: "var(--text, var(--mr-text, currentColor))",
          textAnchor: "start",
          dx: 5,
          fontSize: 11.5,
        }),
      ],
    });
    // The shortcode's container supplies the image role and accessible name.
    chart.removeAttribute("role");
    chart.removeAttribute("aria-label");
    for (const node of chart.querySelectorAll("[aria-label]")) node.removeAttribute("aria-label");

    const root = document.createElement("div");
    root.className = "rg-loc";
    root.innerHTML = `<div class="rg-legend">${PRS.map(({ pr, label, total, color }) => `
      <div class="rg-legend-item">
        <div class="rg-swatch" style="background: ${color}"></div>
        <div class="rg-legend-id">${pr}</div>
        <div>${label} (${total} lines)</div>
      </div>`).join("")}</div>`;
    const note = document.createElement("div");
    note.className = "rg-note rg-loc-note";
    note.textContent = "Core engine: 5,012 -> 1,282 lines (-74%). Cut v1 scope (xarray, Slurm, etc.): 1,199 -> 10.";
    root.append(chart, note);
    return root;
  },
};

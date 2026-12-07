// MindRoom collaboration, net production LOC by PR, and the pipefunc 0.94.0 CSR lowering.
const STYLE_ID = "rg-frontier-model-plots-styles";
const CSS = `
  .rg-wf, .rg-wrap, .rg-loc {
    color-scheme: light;
    --rg-surface: var(--mr-surface, var(--surface, light-dark(#f8fafc, #111827)));
    --rg-bg: var(--mr-bg, var(--bg, light-dark(#ffffff, #0b1120)));
    --rg-line: var(--mr-border, var(--line, light-dark(#cbd5e1, #334155)));
    --rg-text: var(--mr-text, var(--text, light-dark(#0f172a, #e2e8f0)));
    --rg-muted: var(--mr-text-muted, var(--muted, light-dark(#475569, #94a3b8)));
    --rg-accent: var(--mr-accent, var(--accent, light-dark(#2563eb, #60a5fa)));
    --rg-teal: light-dark(#0b5d56, #5eead4);
    --rg-orange: light-dark(#9a3412, #fdba74);
    --rg-body: var(--body, var(--mr-font, system-ui, -apple-system, sans-serif));
    --rg-mono: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    width: 100%;
    color: var(--rg-text);
    font: 13px/1.4 var(--rg-body);
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) .rg-wf,
    :root:not([data-theme="light"]) .rg-wrap,
    :root:not([data-theme="light"]) .rg-loc { color-scheme: dark; }
  }
  :root[data-theme="dark"] .rg-wf,
  :root[data-theme="dark"] .rg-wrap,
  :root[data-theme="dark"] .rg-loc { color-scheme: dark; }

  .rg-wrap {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(148px, 0.52fr) minmax(0, 1.25fr);
    gap: 10px;
  }
  .rg-wrap.is-narrow { grid-template-columns: minmax(0, 1fr); }
  .rg-card {
    min-width: 0;
    padding: 12px 10px;
    background: var(--rg-surface);
    border: 1px solid var(--rg-line);
    border-top: 3px solid var(--rg-tone);
    border-radius: var(--r, 10px);
  }
  .rg-card--ragged { --rg-tone: var(--rg-teal); }
  .rg-card--runner { --rg-tone: var(--rg-orange); }
  .rg-card--ragged, .rg-card--runner {
    background: color-mix(in srgb, var(--rg-tone) 4%, var(--rg-surface));
  }
  .rg-title { color: var(--rg-tone); font-size: 15px; font-weight: 700; }
  .rg-sub, .rg-note { color: var(--rg-muted); font-size: 12px; }
  .rg-mapspec { margin: 2px 0; overflow-wrap: anywhere; }
  .rg-code, .rg-pill, .rg-arrow, .rg-cell { font: 11px/1.4 var(--rg-mono); }
  .rg-inline-code { display: inline; }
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
  .rg-doc-first { --rg-doc-tone: var(--rg-teal); }
  .rg-doc-last { --rg-doc-tone: var(--rg-orange); }
  .rg-doc-label { color: var(--rg-doc-tone, var(--rg-muted)); }
  .rg-badge {
    padding: 0 5px;
    border-radius: 999px;
    background: var(--rg-surface);
    color: var(--rg-muted);
    font-weight: 500;
    white-space: nowrap;
  }
  .rg-mid { display: grid; align-content: center; justify-items: center; gap: 6px; text-align: center; }
  .rg-step { font-size: 13px; font-weight: 700; }
  .rg-step-action { display: block; white-space: nowrap; }
  .rg-pill {
    padding: 3px 6px;
    border: 1px solid var(--rg-accent);
    border-radius: 999px;
    background: var(--rg-bg);
    white-space: nowrap;
  }
  .rg-arrow { color: var(--rg-accent); font-size: 18px; font-weight: 600; line-height: 1; }
  .rg-offsets {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 2px 5px;
    padding: 4px 6px;
    border: 1px solid var(--rg-line);
    border-radius: var(--r-sm, 6px);
    background: var(--rg-surface);
  }
  .rg-offset-label { color: var(--rg-muted); }
  .rg-strip {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    margin-top: 10px;
    border: 1px solid var(--rg-line);
    border-radius: var(--r-sm, 6px);
    background: var(--rg-bg);
    text-align: center;
    overflow: hidden;
  }
  .rg-strip > * { background: color-mix(in srgb, var(--rg-doc-tone) 10%, var(--rg-bg)); }
  .rg-strip-label { padding-block: 3px; border-bottom: 1px solid var(--rg-line); font-size: 11px; font-weight: 700; }
  .rg-strip-label.rg-doc-first { grid-column: span 2; border-right: 1px solid var(--rg-line); }
  .rg-strip-label.rg-doc-last { grid-column: span 3; }
  .rg-cell { padding-block: 6px; overflow-wrap: anywhere; }
  .rg-cell:not(:last-child) { border-right: 1px solid var(--rg-line); }
  .rg-empty { margin-top: 5px; }
  .rg-actions { display: grid; gap: 6px; margin-top: 9px; padding-top: 7px; border-top: 1px solid var(--rg-line); }
  .rg-action { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 6px; font-size: 12px; }
  .rg-action-label { font-weight: 700; }
  .rg-total { margin-top: 3px; font-weight: 600; }

  .rg-loc {
    --rg-first-pr: light-dark(#a65037, #e28b72);
    --rg-shipped-pr: light-dark(#2166af, #67adfa);
    --rg-scope-fill: color-mix(in srgb, var(--rg-text) 7%, transparent);
  }
  .rg-legend { display: flex; flex-wrap: wrap; gap: 6px 18px; padding-bottom: 5px; }
  .rg-legend-item { display: flex; align-items: baseline; gap: 6px; }
  .rg-swatch { width: 10px; height: 10px; align-self: center; flex: none; border-radius: 2px; }
  .rg-legend-id { font-weight: 700; }
  .rg-loc-note, .rg-wf-note { padding-top: 7px; border-top: 1px solid var(--rg-line); }

  .rg-wf { --rg-blue: light-dark(#1d4ed8, #93c5fd); }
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
`;

const DOCS = [["hello", "world"], [], ["ragged", "arrays", "rock"]];
const DOC_CLASSES = ["rg-doc-first", "", "rg-doc-last"];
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

const LABS = { google: "Google", anthropic: "Anthropic", openai: "OpenAI", human: "Me" };
const MODEL_LABS = {
  Neon: "google", "Fable 5.2": "anthropic", "Opus 5.5": "anthropic",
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

export default {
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

  csrLowering({ width }) {
    ensureStyles();
    const narrow = width < 560;
    const root = document.createElement("div");
    root.className = narrow ? "rg-wrap is-narrow" : "rg-wrap";
    const rows = DOCS.map((words, i) => `
      <div class="rg-row">
        <div class="rg-row-head">
          <div class="rg-doc-label ${DOC_CLASSES[i]}">doc ${i}</div>
          <div class="rg-badge">len ${words.length}</div>
        </div>
        <div class="rg-code">[${words.map((word) => `"${word}"`).join(", ")}]</div>
      </div>`).join("");
    const cells = DOCS.flatMap((words, i) => words.map((word) =>
      `<div class="rg-cell ${DOC_CLASSES[i]}">${word}</div>`
    )).join("");
    root.innerHTML = `
      <div class="rg-card rg-card--ragged">
        <div class="rg-title">Ragged rows</div>
        <div class="rg-code rg-mapspec">doc[i] -> chunks[i, j*]</div>
        <div class="rg-sub">Variable lengths per parent</div>
        <div class="rg-rows">${rows}</div>
        <div class="rg-note">No padding sentinels</div>
      </div>
      <div class="rg-mid">
        <div class="rg-step">Pack as CSR<div class="rg-step-action">+ lower consumer <span class="rg-code rg-inline-code">j*</span></div></div>
        <div class="rg-pill">MapSpec.lowered</div>
        <div class="rg-arrow" aria-hidden="true">${narrow ? "↓" : "→"}</div>
        <div class="rg-offsets rg-code"><div class="rg-offset-label">offsets</div><div>[0, 2, 2, 5]</div></div>
        <div class="rg-note">5 flat items, 1-D index</div>
      </div>
      <div class="rg-card rg-card--runner">
        <div class="rg-title">Existing 1-D runner</div>
        <div class="rg-code rg-mapspec">chunks[j] -> scores[j]</div>
        <div class="rg-sub">Unchanged storage and schedulers</div>
        <div class="rg-strip">
          <div class="rg-strip-label rg-doc-label rg-doc-first">doc 0</div>
          <div class="rg-strip-label rg-doc-label rg-doc-last">doc 2</div>
          ${cells}
        </div>
        <div class="rg-note rg-empty">doc 1: empty slice <div class="rg-code rg-inline-code">[2:2]</div></div>
        <div class="rg-actions">
          <div class="rg-action">
            <div class="rg-action-label">Map</div>
            <div><div class="rg-code rg-inline-code">scores</div> runs over all 5 items in parallel</div>
          </div>
          <div class="rg-action">
            <div class="rg-action-label">Reduce</div>
            <div><div class="rg-code rg-inline-code">offsets</div> slices rows back <div class="rg-code rg-total">-> total = [10, 0, 16]</div></div>
          </div>
        </div>
      </div>`;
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

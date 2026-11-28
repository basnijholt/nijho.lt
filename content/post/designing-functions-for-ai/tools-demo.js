// Auto-playing 4-step proportional schema shrink animation for
// "Designing functions for AI isn't the same as designing them for humans"
// o200k_base counts from mindroom-ai/mindroom, tests/fixtures/agno_parity/tools/schemas.json:
//   df7f97a04: 39 functions, 6,670 tokens
//   33d8053ea:  5 functions, 2,431 tokens
//   c4ea7f762:  5 functions, 2,049 tokens
//   154614019:  5 functions, 1,658 tokens
// Individually tokenized functions sum to slightly more than the compact JSON
// array total because the JSON delimiters share BPE tokens at function boundaries.
// Works standalone in Hugo (nijho.lt) and inside MindRoom review canvases.

(function initSchemaAnimation() {
  if (typeof document === "undefined") return;

  const STYLE_ID = "mr-tools-demo-styles";
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .td-card, .td-card * { box-sizing: border-box; }
      .td-card {
        margin: 1.4rem 0;
        padding: 1rem 1.05rem;
        border: 1px solid var(--mr-border, var(--line, #d8dee9));
        border-radius: 10px;
        background: var(--mr-surface, var(--surface, #f8fafc));
        color: var(--mr-text, var(--text, #0f172a));
        font-family: var(--mr-font, var(--body, system-ui, -apple-system, sans-serif));
        font-size: 0.9rem;
        line-height: 1.45;
      }
      .td-top {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.65rem;
      }
      .td-steps {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
      }
      .td-step-btn {
        appearance: none;
        border: 1px solid var(--mr-border, var(--line, #cbd5e1));
        background: var(--mr-bg, var(--bg, #ffffff));
        color: var(--mr-text-muted, var(--muted, #475569));
        border-radius: 999px;
        padding: 0.22rem 0.62rem;
        font: inherit;
        font-size: 0.78rem;
        cursor: pointer;
        transition: background 0.15s, color 0.15s, border-color 0.15s;
      }
      .td-step-btn:hover { border-color: var(--mr-accent, var(--accent, #3b82f6)); color: var(--mr-text, var(--text, #0f172a)); }
      .td-step-btn.active {
        background: var(--mr-accent, var(--accent, #3b82f6));
        color: var(--mr-accent-text, #ffffff);
        border-color: var(--mr-accent, var(--accent, #3b82f6));
        font-weight: 600;
      }
      .td-controls {
        display: inline-flex;
        gap: 0.35rem;
      }
      .td-ctrl {
        appearance: none;
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        border: 1px solid var(--mr-border, var(--line, #cbd5e1));
        background: var(--mr-bg, var(--bg, #ffffff));
        color: var(--mr-text, var(--text, #1e293b));
        border-radius: 6px;
        padding: 0.22rem 0.55rem;
        font: inherit;
        font-size: 0.76rem;
        cursor: pointer;
      }
      .td-ico {
        width: 11px;
        height: 11px;
        flex: none;
        display: block;
      }
      .td-ctrl:hover { border-color: var(--mr-accent, var(--accent, #3b82f6)); }
      .td-caption {
        margin: 0 0 0.55rem;
        font-size: 0.86rem;
      }
      .td-bar-row {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.5rem;
        font-size: 0.8rem;
        margin-bottom: 0.3rem;
      }
      .td-bar-num { font-weight: 700; }
      .td-bar-num.good { color: var(--mr-success, var(--code-str, #15803d)); }
      .td-stack-track {
        display: flex;
        height: 14px;
        border-radius: 999px;
        background: var(--mr-border, var(--surface-2, #e2e8f0));
        overflow: hidden;
        margin-bottom: 0.4rem;
      }
      .td-seg {
        height: 100%;
        transition: width 0.55s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s ease;
      }
      .td-seg-core { background: #16a34a; }
      .td-seg-wrap { background: #3b82f6; }
      .td-seg-anyof { background: #ef4444; }
      .td-seg-meta { background: #f59e0b; }
      .td-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 0.75rem;
        font-size: 0.73rem;
        color: var(--mr-text-muted, var(--muted, #475569));
        margin-bottom: 0.8rem;
      }
      .td-leg-item {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        transition: opacity 0.3s ease;
      }
      .td-leg-item.gone { text-decoration: line-through; }
      .td-dot {
        width: 8px;
        height: 8px;
        border-radius: 2px;
        flex: none;
      }
      .td-wall {
        position: relative;
        border: 1px solid var(--mr-border, var(--line, #cbd5e1));
        border-radius: 8px;
        background: var(--mr-bg, var(--bg, #ffffff));
        padding: 0.65rem 0.75rem;
        margin-bottom: 0.7rem;
      }
      .td-wall-head {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.4rem;
        font-size: 0.74rem;
        color: var(--mr-text-muted, var(--muted, #475569));
        margin-bottom: 0.48rem;
      }
      .td-wall-head strong {
        color: var(--mr-text, var(--text, #0f172a));
        font-weight: 600;
      }
      .td-rows {
        display: flex;
        flex-direction: column;
        gap: 0.42rem;
      }
      .td-row {
        display: grid;
        grid-template-columns: 9.2rem 1fr 4.3rem;
        align-items: center;
        gap: 0.5rem;
      }
      @media (max-width: 540px) {
        .td-row {
          grid-template-columns: 1fr auto;
          gap: 0.2rem 0.4rem;
        }
        .td-row-track { grid-column: 1 / -1; }
        .td-row-tok { grid-row: 1; grid-column: 2; }
      }
      .td-row-label {
        font-size: 0.74rem;
        color: var(--mr-text-muted, var(--muted, #475569));
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .td-row-tok {
        font-size: 0.73rem;
        font-variant-numeric: tabular-nums;
        text-align: right;
        color: var(--mr-text-muted, var(--muted, #475569));
        white-space: nowrap;
      }
      .td-row-tok.good {
        color: var(--mr-success, var(--code-str, #15803d));
        font-weight: 600;
      }
      .td-row-track {
        --td-tile-gap: 2px;
        display: flex;
        align-items: stretch;
        gap: var(--td-tile-gap);
        height: 24px;
        width: 100%;
        background: color-mix(in srgb, var(--mr-border, var(--surface-2, #e2e8f0)) 45%, transparent);
        border-radius: 5px;
        padding: 2px;
        overflow: hidden;
      }
      .td-tile {
        appearance: none;
        padding: 0;
        margin: 0;
        font: inherit;
        display: flex;
        align-items: center;
        box-sizing: border-box;
        flex: none;
        min-width: 4px;
        height: 100%;
        border-radius: 3px;
        overflow: hidden;
        background: rgba(59, 130, 246, 0.22);
        border: 1px solid rgba(59, 130, 246, 0.45);
        position: relative;
        transition: width 0.5s cubic-bezier(0.22, 1, 0.36, 1), background 0.15s ease, border-color 0.15s ease;
        cursor: pointer;
      }
      .td-tile:hover,
      .td-tile:focus-visible,
      .td-tile.is-active {
        background: rgba(59, 130, 246, 0.44);
        border-color: var(--mr-accent, var(--accent, #2563eb));
        box-shadow: 0 0 0 1px var(--mr-accent, var(--accent, #2563eb));
        outline: none;
      }
      .td-tile.focus {
        border-color: var(--mr-accent, var(--accent, #2563eb));
        box-shadow: 0 0 0 1px var(--mr-accent, var(--accent, #2563eb));
      }
      .td-tile.merged {
        background: rgba(22, 163, 74, 0.24);
        border-color: rgba(22, 163, 74, 0.75);
      }
      .td-tile.merged:hover,
      .td-tile.merged:focus-visible,
      .td-tile.merged.is-active {
        background: rgba(22, 163, 74, 0.4);
      }
      .td-tip {
        position: absolute;
        z-index: 10;
        pointer-events: none;
        padding: 0.28rem 0.55rem;
        border-radius: 6px;
        background: #0f172a;
        color: #f8fafc;
        font-size: 0.73rem;
        line-height: 1.3;
        white-space: nowrap;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.22);
      }
      .td-tip code {
        font-family: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 0.72rem;
        font-weight: 600;
        color: inherit;
        background: none;
        padding: 0;
      }
      .td-tip-sep { opacity: 0.7; margin: 0 0.3rem; }
      .td-merged-name {
        display: inline-flex;
        align-items: center;
        padding-left: 0.45rem;
        font-family: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 0.7rem;
        color: var(--mr-text, var(--text, #0f172a));
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .td-merged-sub {
        font-family: var(--mr-font, var(--body, system-ui, -apple-system, sans-serif));
        color: var(--mr-text-muted, var(--muted, #475569));
        margin-left: 0.35rem;
      }
      .td-tile-body {
        flex: 1 1 auto;
        min-width: 0;
        height: 100%;
      }
      .td-cap-anyof { height: 100%; flex: none; background: rgba(239, 68, 68, 0.78); }
      .td-cap-meta { height: 100%; flex: none; background: rgba(245, 158, 11, 0.82); }
      .td-zoom-head {
        font-size: 0.75rem;
        color: var(--mr-text-muted, var(--muted, #475569));
        margin-bottom: 0.28rem;
      }
      .td-zoom-head code {
        font-family: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 0.74rem;
        color: var(--mr-text, var(--text, #0f172a));
      }
      .td-code {
        margin: 0;
        padding: 0.68rem 0.82rem;
        border: 1px solid var(--mr-border, var(--line, #cbd5e1));
        border-radius: 8px;
        background: var(--mr-bg, var(--bg, #ffffff));
        color: var(--mr-text, var(--text, #0f172a));
        font-family: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
        font-size: 0.74rem;
        line-height: 1.46;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .td-hl-red { background: rgba(239, 68, 68, 0.18); color: #b91c1c; border-radius: 3px; padding: 0 2px; }
      .td-hl-amber { background: rgba(245, 158, 11, 0.22); color: #92400e; border-radius: 3px; padding: 0 2px; }
      .td-hl-green { background: rgba(34, 197, 94, 0.18); color: #166534; border-radius: 3px; padding: 0 2px; }
      @media (prefers-color-scheme: dark) {
        :root:not([data-theme="light"]) .td-step-btn.active { color: #0f172a; }
        :root:not([data-theme="light"]) .td-tip { background: #e6edf3; color: #0f172a; }
        :root:not([data-theme="light"]) .td-hl-red { background: rgba(239, 68, 68, 0.28); color: #fca5a5; }
        :root:not([data-theme="light"]) .td-hl-amber { background: rgba(245, 158, 11, 0.26); color: #fcd34d; }
        :root:not([data-theme="light"]) .td-hl-green { background: rgba(34, 197, 94, 0.26); color: #86efac; }
      }
      :root[data-theme="dark"] .td-step-btn.active { color: #0f172a; }
      :root[data-theme="dark"] .td-tip { background: #e6edf3; color: #0f172a; }
      :root[data-theme="dark"] .td-hl-red { background: rgba(239, 68, 68, 0.28); color: #fca5a5; }
      :root[data-theme="dark"] .td-hl-amber { background: rgba(245, 158, 11, 0.26); color: #fcd34d; }
      :root[data-theme="dark"] .td-hl-green { background: rgba(34, 197, 94, 0.26); color: #86efac; }
    `;
    document.head.appendChild(style);
  }

  const BASE_TOK = 6670;

  // Per-function counts: before = [name, tokens], afterToks = steps 2 through 4.
  const GROUPS = [
    {
      label: "Read issues/PRs",
      afterName: "github_read_issues_prs",
      afterToks: [633, 532, 442],
      before: [
        ["list_issues", 204],
        ["get_issue", 129],
        ["list_issue_comments", 129],
        ["get_pull_requests", 254],
        ["get_pull_request", 141],
        ["get_pull_request_changes", 146],
        ["get_pull_request_comments", 167],
        ["get_pull_request_with_details", 150],
        ["get_pull_request_count", 219],
        ["search_issues_and_prs", 332],
      ],
    },
    {
      label: "Read repos",
      afterName: "github_read_repo",
      afterToks: [523, 427, 364],
      before: [
        ["list_repositories", 87],
        ["search_repositories", 251],
        ["get_repository", 116],
        ["get_repository_with_stats", 118],
        ["get_repository_languages", 118],
        ["get_repository_stars", 120],
        ["list_branches", 114],
        ["get_file_content", 172],
        ["get_directory_content", 177],
        ["get_branch_content", 142],
        ["search_code", 214],
      ],
    },
    {
      label: "Write repos",
      afterName: "github_write_repo",
      afterToks: [465, 391, 301],
      before: [
        ["create_repository", 200],
        ["delete_repository", 124],
        ["create_branch", 167],
        ["set_default_branch", 144],
        ["create_file", 203],
        ["update_file", 227],
        ["delete_file", 205],
      ],
    },
    {
      label: "Write issues",
      afterName: "github_write_issues",
      afterToks: [353, 291, 244],
      before: [
        ["create_issue", 155],
        ["edit_issue", 170],
        ["comment_on_issue", 152],
        ["close_issue", 126],
        ["reopen_issue", 129],
        ["assign_issue", 161],
        ["label_issue", 158],
      ],
    },
    {
      label: "Write PRs",
      afterName: "github_write_pr",
      afterToks: [460, 411, 310],
      before: [
        ["create_pull_request", 264],
        ["create_pull_request_comment", 243],
        ["edit_pull_request_comment", 163],
        ["create_review_request", 216],
      ],
    },
  ];

  // Reserve room for gaps in the first (widest) row on the shared scale.
  const ROW_MAX_TOK = GROUPS[0].before.reduce((sum, [, tok]) => sum + tok, 0);
  const tileWidth = (tok) => `calc((100% - ${GROUPS[0].before.length - 1} * var(--td-tile-gap)) * ${tok / ROW_MAX_TOK})`;

  const READ_ACTION = `"action": {"type": "string", "enum": [
      "list_issues", "get_issue", "list_issue_comments", "get_pull_requests",
      "get_pull_request", "get_pull_request_changes", "get_pull_request_comments",
      "get_pull_request_with_details", "get_pull_request_count", "search_issues_and_prs"
    ]}`;
  const NULLABLE_READ_FIELDS = `"repo_name": <span class="td-hl-red">{"anyOf": [{"type": "string"}, {"type": "null"}]}</span>,
    "number": <span class="td-hl-red">{"anyOf": [{"type": "integer"}, {"type": "null"}]}</span>,
    "state": <span class="td-hl-red">{"anyOf": [{"type": "string"}, {"type": "null"}]}</span>,
    "per_page": <span class="td-hl-red">{"anyOf": [{"type": "integer"}, {"type": "null"}]}</span>`;

  const STEPS = [
    {
      short: "1. Start",
      label: "Start with 39 separate GitHub functions that repeat shared arguments and helper descriptions.",
      fns: 39,
      tok: 6670,
      segs: { core: 1658, anyof: 391, meta: 382, wrap: 4239 },
      merged: false,
      zoomTitle: "Schema excerpt: <code>list_issues</code> (204 tok)",
      code: `{
  "name": "list_issues",
  "parameters": { "type": "object", "properties": {
    "repo_name": {"type": "string", "description": "(str) The full name of the repository (e.g., 'owner/repo')."},
    "state": {"type": "string", "description": "(str) The state of issues to list ('open', 'closed', 'all'). Defaults to 'open'."},
    "mindroom_output_path": {
      "anyOf": [{"type": "string"}, {"type": "null"}],
      "default": null,
      "description": "Optional workspace-relative path: save the full supported output there and return a short receipt."
    }
  }}
}`,
    },
    {
      short: "2. Read/write pairs",
      label: "Group the same 39 GitHub actions into five tools with an action parameter.",
      fns: 5,
      tok: 2431,
      segs: { core: 1658, anyof: 391, meta: 382, wrap: 0 },
      tokIdx: 0,
      merged: true,
      zoomTitle: "Schema excerpt: <code>github_read_issues_prs</code> (633 tok, replaces 10 functions)",
      code: `{
  "name": "github_read_issues_prs",
  "parameters": { "type": "object", "properties": {
    ${READ_ACTION},
    ${NULLABLE_READ_FIELDS},
    "mindroom_output_path": {
      "anyOf": [{"type": "string"}, {"type": "null"}],
      <span class="td-hl-amber">"default": null,
      "description": "Optional workspace-relative path: save full supported output to file and return a receipt."</span>
    }
  }}
}`,
    },
    {
      short: "3. Trim helper + prose",
      label: "Move the output helper description to the system prompt and trim tool prose.",
      fns: 5,
      tok: 2049,
      segs: { core: 1658, anyof: 391, meta: 0, wrap: 0 },
      tokIdx: 1,
      merged: true,
      zoomTitle: "Schema excerpt: <code>github_read_issues_prs</code> (532 tok, replaces 10 functions)",
      code: `{
  "name": "github_read_issues_prs",
  "parameters": { "type": "object", "properties": {
    ${READ_ACTION},
    ${NULLABLE_READ_FIELDS},
    "mindroom_output_path": {"anyOf": [{"type": "string"}, {"type": "null"}]}
  }}
}`,
    },
    {
      short: "4. Unwrap anyOf",
      label: "Unwrap derived nullable arguments into plain types. The output helper keeps its anyOf wrapper.",
      fns: 5,
      tok: 1658,
      segs: { core: 1658, anyof: 0, meta: 0, wrap: 0 },
      tokIdx: 2,
      merged: true,
      zoomTitle: "Schema excerpt: <code>github_read_issues_prs</code> (442 tok, replaces 10 functions)",
      code: `{
  "name": "github_read_issues_prs",
  "parameters": { "type": "object", "properties": {
    ${READ_ACTION},
    "repo_name": <span class="td-hl-green">{"type": "string"}</span>,
    "number": <span class="td-hl-green">{"type": "integer"}</span>,
    "state": <span class="td-hl-green">{"type": "string"}</span>,
    "per_page": <span class="td-hl-green">{"type": "integer"}</span>,
    "mindroom_output_path": {"anyOf": [{"type": "string"}, {"type": "null"}]}
  }}
}`,
    },
  ];

  function renderWall(step) {
    return GROUPS.map((g) => {
      if (step.merged) {
        const tok = g.afterToks[step.tokIdx];
        const [paired, trimmed, core] = g.afterToks;
        const caps =
          (step.segs.anyof ? `<span class="td-cap-anyof" style="width:${(100 * (trimmed - core)) / tok}%"></span>` : "") +
          (step.segs.meta ? `<span class="td-cap-meta" style="width:${(100 * (paired - trimmed)) / tok}%"></span>` : "");
        return `
          <div class="td-row">
            <span class="td-row-label">${g.label}</span>
            <div class="td-row-track">
              <button type="button" class="td-tile merged" style="width:${tileWidth(tok)}" data-fn="${g.afterName}" data-tok="${tok}" data-meta="${g.before.length} actions" aria-label="${g.afterName}: ${tok} tokens, ${g.before.length} actions"><span class="td-tile-body"></span>${caps}</button>
              <span class="td-merged-name">${g.afterName}<span class="td-merged-sub">(${g.before.length} actions)</span></span>
            </div>
            <span class="td-row-tok good">${tok} tok</span>
          </div>`;
      }
      const rowTok = g.before.reduce((s, [, tok]) => s + tok, 0);
      const tiles = g.before
        .map(([name, tok]) => {
          const focus = name === "list_issues" ? " focus" : "";
          return `<button type="button" class="td-tile${focus}" style="width:${tileWidth(tok)}" data-fn="${name}" data-tok="${tok}" aria-label="${name}: ${tok} tokens"></button>`;
        })
        .join("");
      return `
        <div class="td-row">
          <span class="td-row-label">${g.label} (${g.before.length})</span>
          <div class="td-row-track">${tiles}</div>
          <span class="td-row-tok">${rowTok.toLocaleString()} tok</span>
        </div>`;
    }).join("");
  }

  const ICONS = {
    pause:
      '<svg class="td-ico" viewBox="0 0 16 16" aria-hidden="true" style="fill:currentColor"><rect x="3" y="2.5" width="3.5" height="11" rx="1"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="1"/></svg>',
    play:
      '<svg class="td-ico" viewBox="0 0 16 16" aria-hidden="true" style="fill:currentColor"><path d="M4 2.75a.75.75 0 0 1 1.14-.64l8.25 5.25a.75.75 0 0 1 0 1.28l-8.25 5.25A.75.75 0 0 1 4 13.25V2.75z"/></svg>',
    replay:
      '<svg class="td-ico" viewBox="0 0 16 16" aria-hidden="true" style="fill:none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 8a5.2 5.2 0 1 0 1.4-3.55L2.5 6.1"/><path d="M2.5 2.7v3.4h3.4"/></svg>',
  };

  function mountShrinker(el) {
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let idx = 0;
    let playing = !reduced;
    let timer = null;

    el.innerHTML = `
      <div class="td-card">
        <div class="td-top">
          <div class="td-steps" data-role="steps"></div>
          <div class="td-controls">
            <button type="button" class="td-ctrl" data-role="toggle">${playing ? ICONS.pause + "<span>Pause</span>" : ICONS.play + "<span>Play</span>"}</button>
            <button type="button" class="td-ctrl" data-role="replay">${ICONS.replay}<span>Replay</span></button>
          </div>
        </div>
        <p class="td-caption" data-role="caption"></p>
        <div class="td-bar-row">
          <span data-role="meta"></span>
          <span class="td-bar-num" data-role="num"></span>
        </div>
        <div class="td-stack-track">
          <div class="td-seg td-seg-core" data-seg="core"></div>
          <div class="td-seg td-seg-anyof" data-seg="anyof"></div>
          <div class="td-seg td-seg-meta" data-seg="meta"></div>
          <div class="td-seg td-seg-wrap" data-seg="wrap"></div>
        </div>
        <div class="td-legend" data-role="legend"></div>
        <div class="td-wall" data-role="wall">
          <div class="td-wall-head">
            <strong data-role="wall-title"></strong>
            <span>Hover or tap any block to inspect its function and token count.</span>
          </div>
          <div class="td-rows" data-role="rows"></div>
          <div class="td-tip" data-role="tip" role="tooltip" hidden></div>
        </div>
        <div class="td-zoom-head" data-role="zoom-head"></div>
        <pre class="td-code" data-role="code"></pre>
      </div>
    `;

    const stepsEl = el.querySelector('[data-role="steps"]');
    const toggleBtn = el.querySelector('[data-role="toggle"]');
    const replayBtn = el.querySelector('[data-role="replay"]');
    const captionEl = el.querySelector('[data-role="caption"]');
    const barRowEl = el.querySelector(".td-bar-row");
    const cardEl = el.querySelector(".td-card");
    const metaEl = el.querySelector('[data-role="meta"]');
    const numEl = el.querySelector('[data-role="num"]');
    const segEls = {
      core: el.querySelector('[data-seg="core"]'),
      wrap: el.querySelector('[data-seg="wrap"]'),
      anyof: el.querySelector('[data-seg="anyof"]'),
      meta: el.querySelector('[data-seg="meta"]'),
    };
    const legendEl = el.querySelector('[data-role="legend"]');
    const wallEl = el.querySelector('[data-role="wall"]');
    const wallHeadEl = el.querySelector(".td-wall-head");
    const wallTitleEl = el.querySelector('[data-role="wall-title"]');
    const rowsEl = el.querySelector('[data-role="rows"]');
    const tipEl = el.querySelector('[data-role="tip"]');
    const zoomHeadEl = el.querySelector('[data-role="zoom-head"]');
    const codeEl = el.querySelector('[data-role="code"]');
    let activeTile = null;
    let hoveringWall = false;
    let inView = true;

    function hideTip() {
      if (activeTile) activeTile.classList.remove("is-active");
      activeTile = null;
      tipEl.hidden = true;
    }

    function showTip(tile) {
      if (!tile) return;
      if (activeTile && activeTile !== tile) activeTile.classList.remove("is-active");
      activeTile = tile;
      tile.classList.add("is-active");
      const fn = tile.dataset.fn || "";
      const tok = Number(tile.dataset.tok || 0).toLocaleString();
      const meta = tile.dataset.meta || "";
      tipEl.innerHTML = `<code>${fn}</code><span class="td-tip-sep">&middot;</span>${tok} tok${meta ? `<span class="td-tip-sep">&middot;</span>${meta}` : ""}`;
      tipEl.hidden = false;
      const wallRect = wallEl.getBoundingClientRect();
      const tileRect = tile.getBoundingClientRect();
      const tipRect = tipEl.getBoundingClientRect();
      const center = tileRect.left - wallRect.left + tileRect.width / 2;
      const left = Math.max(6, Math.min(center - tipRect.width / 2, wallRect.width - tipRect.width - 6));
      let top = tileRect.top - wallRect.top - tipRect.height - 6;
      if (top < 4) top = tileRect.bottom - wallRect.top + 6;
      tipEl.style.left = `${left}px`;
      tipEl.style.top = `${top}px`;
    }

    rowsEl.addEventListener("mouseover", (e) => {
      const tile = e.target.closest(".td-tile");
      if (tile) showTip(tile);
    });
    rowsEl.addEventListener("focusin", (e) => {
      const tile = e.target.closest(".td-tile");
      if (tile) showTip(tile);
    });
    rowsEl.addEventListener("click", (e) => {
      const tile = e.target.closest(".td-tile");
      if (tile) {
        stop();
        showTip(tile);
      }
    });
    wallEl.addEventListener("mouseenter", () => {
      hoveringWall = true;
      clearTimeout(timer);
    });
    wallEl.addEventListener("mouseleave", () => {
      hoveringWall = false;
      hideTip();
      if (playing) schedule();
    });
    rowsEl.addEventListener("focusout", (e) => {
      if (!rowsEl.contains(e.relatedTarget)) hideTip();
    });
    rowsEl.addEventListener("keydown", (e) => {
      if (e.key === "Escape") hideTip();
    });

    const btns = STEPS.map((s, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "td-step-btn";
      b.textContent = s.short;
      b.addEventListener("click", () => {
        stop();
        render(i);
      });
      stepsEl.appendChild(b);
      return b;
    });

    function render(i) {
      idx = i;
      const s = STEPS[i];
      btns.forEach((b, j) => {
        b.classList.toggle("active", j === i);
        if (j === i) b.setAttribute("aria-current", "step");
        else b.removeAttribute("aria-current");
      });
      captionEl.textContent = s.label;
      metaEl.textContent = `GitHub toolkit: ${s.fns} ${s.fns === 1 ? "function" : "functions"}`;
      const saved = Math.round(((BASE_TOK - s.tok) / BASE_TOK) * 100);
      numEl.textContent = saved > 0 ? `${s.tok.toLocaleString()} tokens (-${saved}%)` : `${s.tok.toLocaleString()} tokens`;
      numEl.classList.toggle("good", s.merged);

      for (const k of ["core", "wrap", "anyof", "meta"]) {
        segEls[k].style.width = `${((s.segs[k] / BASE_TOK) * 100).toFixed(2)}%`;
      }
      const items = [
        ["#16a34a", "Final 5-tool schema", 1658, false],
        ["#ef4444", "anyOf null wrappers", 391, s.segs.anyof === 0],
        ["#f59e0b", "Helper + param prose", 382, s.segs.meta === 0],
        ["#3b82f6", "39-fn wrappers & repeated args", 4239, s.segs.wrap === 0],
      ];
      legendEl.innerHTML = items
        .map(
          ([col, name, tok, gone]) =>
            `<span class="td-leg-item${gone ? " gone" : ""}"><span class="td-dot" style="background:${col}"></span>${name}: ${tok.toLocaleString()} tok</span>`
        )
        .join("");

      wallTitleEl.textContent = s.merged
        ? "All 5 merged GitHub functions (same token scale)"
        : "All 39 GitHub functions grouped by target tool";
      rowsEl.innerHTML = renderWall(s);
      hideTip();
      zoomHeadEl.innerHTML = s.zoomTitle;
      codeEl.innerHTML = s.code;
    }

    function schedule() {
      clearTimeout(timer);
      if (!playing || hoveringWall || !inView) return;
      const delay = idx === STEPS.length - 1 ? 4500 : 3200;
      timer = setTimeout(() => {
        render((idx + 1) % STEPS.length);
        schedule();
      }, delay);
    }

    function syncHeights() {
      const savedIdx = idx;
      captionEl.style.minHeight = "";
      barRowEl.style.minHeight = "";
      wallHeadEl.style.minHeight = "";
      zoomHeadEl.style.minHeight = "";
      codeEl.style.minHeight = "";
      cardEl.style.minHeight = "";
      let maxCap = 0;
      let maxBar = 0;
      let maxHead = 0;
      let maxZoom = 0;
      let maxCode = 0;
      let maxCard = 0;
      for (let i = 0; i < STEPS.length; i++) {
        render(i);
        maxCap = Math.max(maxCap, Math.ceil(captionEl.getBoundingClientRect().height));
        maxBar = Math.max(maxBar, Math.ceil(barRowEl.getBoundingClientRect().height));
        maxHead = Math.max(maxHead, Math.ceil(wallHeadEl.getBoundingClientRect().height));
        maxZoom = Math.max(maxZoom, Math.ceil(zoomHeadEl.getBoundingClientRect().height));
        maxCode = Math.max(maxCode, Math.ceil(codeEl.getBoundingClientRect().height));
      }
      if (maxCap) captionEl.style.minHeight = `${maxCap}px`;
      if (maxBar) barRowEl.style.minHeight = `${maxBar}px`;
      if (maxHead) wallHeadEl.style.minHeight = `${maxHead}px`;
      if (maxZoom) zoomHeadEl.style.minHeight = `${maxZoom}px`;
      if (maxCode) codeEl.style.minHeight = `${maxCode}px`;
      for (let i = 0; i < STEPS.length; i++) {
        render(i);
        maxCard = Math.max(maxCard, Math.ceil(cardEl.getBoundingClientRect().height));
      }
      if (maxCard) cardEl.style.minHeight = `${maxCard}px`;
      render(savedIdx);
    }

    function setToggle(isPlaying) {
      toggleBtn.innerHTML = (isPlaying ? ICONS.pause : ICONS.play) + (isPlaying ? "<span>Pause</span>" : "<span>Play</span>");
    }

    function stop() {
      playing = false;
      clearTimeout(timer);
      setToggle(false);
    }

    toggleBtn.addEventListener("click", () => {
      if (playing) {
        stop();
      } else {
        playing = true;
        setToggle(true);
        schedule();
      }
    });

    replayBtn.addEventListener("click", () => {
      playing = true;
      setToggle(true);
      render(0);
      schedule();
    });

    render(0);
    syncHeights();
    if (typeof ResizeObserver === "function") {
      let lastWidth = el.clientWidth;
      new ResizeObserver(() => {
        const w = el.clientWidth;
        if (w && w !== lastWidth) {
          lastWidth = w;
          syncHeights();
        }
      }).observe(el);
    }
    if (typeof IntersectionObserver === "function") {
      inView = false;
      new IntersectionObserver(
        (entries) => {
          const visible = entries.some((entry) => entry.isIntersecting);
          if (visible === inView) return;
          inView = visible;
          if (inView) {
            if (playing && !hoveringWall) schedule();
          } else {
            clearTimeout(timer);
          }
        },
        { threshold: 0.1 }
      ).observe(el);
    } else if (playing) {
      schedule();
    }
  }

  function boot() {
    document.querySelectorAll(".mr-schema-shrinker").forEach((el) => {
      if (!el.dataset.tdMounted) {
        el.dataset.tdMounted = "1";
        mountShrinker(el);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();

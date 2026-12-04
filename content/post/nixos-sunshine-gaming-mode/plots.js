// Theme-native lifecycle diagram for "My AI server moonlights as a Linux gaming PC"
// Facts from basnijholt/dotfiles at 1838764a207315658ed950b0bd89a80cbbac5373:
//   gaming.nix, gaming-mode.py, sunshine-mode.sh, sunshine.conf, nvidia-undervolt.nix

const STYLE_ID = "ml-mode-lifecycle-styles";

const CSS = `
  .ml-wrap {
    --ml-surface: var(--mr-surface, var(--surface, #f8fafc));
    --ml-bg: var(--mr-bg, var(--bg, #ffffff));
    --ml-line: var(--mr-border, var(--line, #cbd5e1));
    --ml-text: var(--mr-text, var(--text, #0f172a));
    --ml-muted: var(--mr-text-muted, var(--muted, #475569));
    --ml-accent: var(--mr-accent, var(--accent, #2563eb));
    --ml-ai: #0f766e;
    --ml-ai-soft: rgba(15, 118, 110, 0.08);
    --ml-game: #c2410c;
    --ml-game-soft: rgba(194, 65, 12, 0.08);
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(150px, 0.8fr) minmax(0, 1fr);
    gap: 12px;
    align-items: stretch;
    width: 100%;
    font-family: var(--body, var(--mr-font, system-ui, -apple-system, sans-serif));
    font-size: 13px;
    line-height: 1.4;
    color: var(--ml-text);
  }
  .ml-wrap.is-narrow {
    grid-template-columns: minmax(0, 1fr);
  }
  .ml-card {
    background: var(--ml-surface);
    border: 1px solid var(--ml-line);
    border-top: 4px solid var(--ml-tone);
    border-radius: 10px;
    padding: 12px 14px;
    min-width: 0;
  }
  .ml-card--ai {
    --ml-tone: var(--ml-ai);
    background: linear-gradient(var(--ml-ai-soft), var(--ml-ai-soft)), var(--ml-surface);
  }
  .ml-card--game {
    --ml-tone: var(--ml-game);
    background: linear-gradient(var(--ml-game-soft), var(--ml-game-soft)), var(--ml-surface);
  }
  .ml-title {
    margin: 0 0 2px;
    font-size: 15px;
    font-weight: 700;
    color: var(--ml-tone);
  }
  .ml-sub {
    margin: 0 0 10px;
    font-size: 12px;
    color: var(--ml-muted);
  }
  .ml-rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  .ml-rows li {
    display: grid;
    grid-template-columns: 54px minmax(0, 1fr);
    gap: 6px;
    margin: 0;
  }
  .ml-key {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ml-muted);
    padding-top: 2px;
  }
  .ml-val {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .ml-val code {
    font-family: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: 11px;
    background: var(--ml-bg);
    border: 1px solid var(--ml-line);
    border-radius: 4px;
    padding: 0 3px;
  }
  .ml-off {
    color: var(--ml-muted);
    text-decoration: line-through;
  }
  .ml-mid {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 14px;
    min-width: 0;
  }
  .ml-step {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    text-align: center;
  }
  .ml-pill {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 999px;
    border: 1px solid var(--ml-accent);
    background: var(--ml-bg);
    color: var(--ml-text);
    font-size: 12px;
    font-weight: 600;
  }
  .ml-arrow {
    font-size: 18px;
    line-height: 1;
    color: var(--ml-accent);
  }
  .ml-cmd {
    font-family: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: 11px;
    color: var(--ml-muted);
    overflow-wrap: anywhere;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) .ml-wrap {
      --ml-surface: var(--mr-surface, var(--surface, #111827));
      --ml-bg: var(--mr-bg, var(--bg, #0b1120));
      --ml-line: var(--mr-border, var(--line, #334155));
      --ml-text: var(--mr-text, var(--text, #e2e8f0));
      --ml-muted: var(--mr-text-muted, var(--muted, #94a3b8));
      --ml-accent: var(--mr-accent, var(--accent, #60a5fa));
      --ml-ai: #2dd4bf;
      --ml-ai-soft: rgba(45, 212, 191, 0.08);
      --ml-game: #fb923c;
      --ml-game-soft: rgba(251, 146, 60, 0.08);
    }
  }
  :root[data-theme="dark"] .ml-wrap {
    --ml-surface: var(--mr-surface, var(--surface, #111827));
    --ml-bg: var(--mr-bg, var(--bg, #0b1120));
    --ml-line: var(--mr-border, var(--line, #334155));
    --ml-text: var(--mr-text, var(--text, #e2e8f0));
    --ml-muted: var(--mr-text-muted, var(--muted, #94a3b8));
    --ml-accent: var(--mr-accent, var(--accent, #60a5fa));
    --ml-ai: #2dd4bf;
    --ml-ai-soft: rgba(45, 212, 191, 0.08);
    --ml-game: #fb923c;
    --ml-game-soft: rgba(251, 146, 60, 0.08);
  }
`;

const NORMAL = {
  tone: "ai",
  title: "Normal AI mode",
  sub: "Most days",
  rows: [
    ["Display", "Office monitor"],
    ["AI", "<code>llama.cpp</code> and <code>vLLM</code> via <code>llama-swap</code>"],
    ["GPUs", "Both limited to <code>270 W</code>"],
    ["CPU", "Power saving"],
  ],
};

const GAMING = {
  tone: "game",
  title: "Gaming mode",
  sub: "Game night",
  rows: [
    ["Display", "4K HDMI dummy plug only"],
    ["AI", "<code>llama-swap</code> paused, guarded by <code>/run/gaming-mode.active</code>"],
    ["GPUs", "GPU 0 limit <code>350 W</code>, GPU 1 stays <code>270 W</code>"],
    ["CPU", "Performance"],
  ],
};

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

function card(mode) {
  const rows = mode.rows
    .map(([key, val]) => `<li><span class="ml-key">${key}</span><span class="ml-val">${val}</span></li>`)
    .join("");
  return `<div class="ml-card ml-card--${mode.tone}">
    <p class="ml-title">${mode.title}</p>
    <p class="ml-sub">${mode.sub}</p>
    <ul class="ml-rows">${rows}</ul>
  </div>`;
}

function step({ pill, cmd, arrow }) {
  return `<div class="ml-step">
    <span class="ml-pill">${pill}</span>
    <span class="ml-arrow" aria-hidden="true">${arrow}</span>
    <span class="ml-cmd">${cmd}</span>
  </div>`;
}

export default {
  modeLifecycle({ width }) {
    ensureStyles();
    const narrow = width < 540;
    const startArrow = narrow ? "&darr;" : "&rarr;";
    const stopArrow = narrow ? "&uarr;" : "&larr;";
    const root = document.createElement("div");
    root.className = narrow ? "ml-wrap is-narrow" : "ml-wrap";
    const transitions = `<div class="ml-mid">
      ${step({ pill: "Moonlight: Start App", cmd: "sunshine-mode.sh start<br>gaming-mode on", arrow: startArrow })}
      ${step({ pill: "Moonlight: Quit App", cmd: "stop hook (or crash)<br>gaming-mode off", arrow: stopArrow })}
    </div>`;
    root.innerHTML = card(NORMAL) + transitions + card(GAMING);
    return root;
  },
};

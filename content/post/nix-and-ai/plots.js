// Charts for this post, rendered by layouts/_shortcodes/plot.html with Observable Plot.
// Numbers from https://repology.org/repositories/statistics/total, checked 2026-12-09.
// Repology counts projects, not packages: python3-foo and py313-foo are both the project "foo".

const STYLE = { fontSize: "13px", fontFamily: "system-ui, sans-serif", background: "transparent" };
const X_LABEL = { labelAnchor: "center", labelArrow: "none", labelOffset: 42 };
const NEWEST = "#4269d0";
const OTHER = "#97bbf5";

// [repository, total projects, projects at their newest version]
const REPOS = [
  ["nixpkgs unstable", 121282, 73671],
  ["AUR", 101978, 26780],
  ["Debian Unstable", 42222, 21987],
  ["Ubuntu 26.04", 39763, 14167],
  ["FreeBSD Ports", 33873, 21674],
  ["GNU Guix", 32230, 8671],
  ["Fedora Rawhide", 22508, 14782],
  ["MacPorts", 20226, 8916],
  ["Gentoo", 18113, 9935],
  ["openSUSE Tumbleweed", 16541, 9778],
  ["Alpine Linux Edge", 12310, 7766],
  ["Arch Linux", 12176, 9904],
  ["Homebrew", 8468, 7146],
  ["Scoop", 4957, 3025],
  ["Chocolatey", 3843, 1322],
];

const k = (n) => `${Math.round(n / 1000)}k`;
const pct = (a, b) => `${Math.round((100 * a) / b)}%`;

// The two diagrams below are plain DOM, not Plot. They use the theme's CSS variables, so they follow light and dark
// mode, and they keep their state in this module, so a redraw on resize doesn't reset them.
// Their hashes are illustrative: a tiny string hash spelled in Nix's base32 alphabet, not what Nix would compute.

const NIX32 = "0123456789abcdfghijklmnpqrsvwxyz";

function fakeHash(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  let out = "";
  for (let i = 0; i < 32; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    h >>>= 0;
    out += NIX32[h >>> 27];
  }
  return out;
}

const STYLE_ID = "nx-diagram-styles";
const CSS = `
  .nx {
    --nx-bg: var(--bg, light-dark(#f5f5f4, #141413));
    --nx-surface: var(--surface, light-dark(#ebebea, #1d1d1c));
    --nx-line: var(--line, light-dark(#d6d6d3, #333331));
    --nx-text: var(--text, light-dark(#1a1a19, #ededeb));
    --nx-text-2: var(--text-2, var(--nx-text));
    --nx-muted: var(--muted, light-dark(#61615f, #9c9c98));
    --nx-accent: var(--accent, light-dark(#b9431a, #ee8257));
    --nx-soft: var(--accent-soft, light-dark(rgb(185 67 26 / .08), rgb(238 130 87 / .11)));
    --nx-mono: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    display: grid;
    gap: 12px;
    width: 100%;
    font-family: var(--body, system-ui, sans-serif);
    font-size: 14px;
    line-height: 1.45;
    color: var(--nx-text);
  }
  .nx-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
  }
  .nx-group {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .nx-label {
    font-size: 12.5px;
    color: var(--nx-muted);
  }
  .nx-btn {
    appearance: none;
    height: 32px;
    padding: 0 12px;
    border: 1px solid var(--nx-line);
    border-radius: var(--r-sm, 8px);
    background: transparent;
    color: var(--nx-text-2);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
    transition: background .15s, border-color .15s, color .15s;
  }
  @media (hover: hover) { .nx-btn:hover:not(:disabled):not([aria-pressed="true"]) { background: var(--nx-surface); } }
  .nx-btn:focus-visible { outline: 2px solid var(--nx-accent); outline-offset: 2px; }
  .nx-btn[aria-pressed="true"] { border-color: var(--nx-text); background: var(--nx-text); color: var(--nx-bg); }
  .nx-btn:disabled { opacity: .45; cursor: default; }
  .nx-card {
    min-width: 0;
    padding: 10px 12px;
    border: 1px solid var(--nx-line);
    border-radius: var(--r-sm, 8px);
    background: var(--nx-surface);
  }
  .nx-title {
    margin: 0 0 6px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: .04em;
    text-transform: uppercase;
    color: var(--nx-muted);
  }
  .nx-code {
    font-family: var(--nx-mono);
    font-size: 12.5px;
    overflow-wrap: anywhere;
  }
  .nx-hash { color: var(--nx-accent); }
  .nx-title.nx-code { font-size: 12.5px; font-weight: 500; letter-spacing: 0; text-transform: none; }
  .nx-arrow {
    color: var(--nx-muted);
    font-size: 18px;
    line-height: 1;
    text-align: center;
  }
  .nx-status {
    margin: 0;
    min-height: 1.45em;
    font-size: 13.5px;
    color: var(--nx-muted);
  }
  .nx-new { animation: nx-in .35s ease-out; }
  @keyframes nx-in { from { opacity: .3; transform: translateY(-4px); } }
  @media (prefers-reduced-motion: reduce) {
    .nx * { animation: none !important; transition: none !important; }
  }

  .nx-flow {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    gap: 10px;
    align-items: center;
  }
  .nx.is-narrow .nx-flow { grid-template-columns: minmax(0, 1fr); }
  .nx-inputs { display: grid; gap: 2px; }
  .nx-input {
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr);
    gap: 8px;
    padding: 2px 6px;
    margin: 0 -6px;
    border-radius: 4px;
    transition: background .3s;
  }
  .nx-input.is-changed { background: var(--nx-soft); }
  .nx-input.is-changed .nx-code { color: var(--nx-accent); }
  .nx-key { font-size: 12.5px; color: var(--nx-muted); }
  .nx-bighash { font-size: 13px; white-space: nowrap; }
  .nx.is-narrow .nx-bighash { white-space: normal; }
  .nx-note { margin: 4px 0 0; font-size: 12px; color: var(--nx-muted); }
  .nx-paths { display: grid; gap: 6px; }
  .nx-path {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 12px;
    padding: 6px 8px;
    border: 1px solid var(--nx-line);
    border-radius: 6px;
    background: var(--nx-bg);
  }
  .nx-path.is-current { border-color: var(--nx-accent); }
  .nx-path .nx-code { flex: 1 1 260px; }
  .nx-tag { font-size: 12px; white-space: nowrap; color: var(--nx-muted); }
  .nx-path.is-current .nx-tag { font-weight: 600; color: var(--nx-accent); }

  .nx-gens {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
    gap: 8px;
  }
  .nx-gen {
    display: grid;
    align-content: start;
    gap: 2px;
    min-width: 0;
    padding: 8px 8px 10px;
    border: 1px solid var(--nx-line);
    border-radius: var(--r-sm, 8px);
    background: var(--nx-surface);
  }
  .nx-gen.is-booted { border-color: var(--nx-accent); box-shadow: 0 0 0 1px var(--nx-accent); }
  .nx-badge {
    justify-self: start;
    min-height: 20px;
    padding: 0 7px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    line-height: 20px;
    color: var(--nx-muted);
  }
  .nx-gen.is-booted .nx-badge { background: var(--nx-accent); color: var(--nx-bg); }
  .nx-gen-name { font-weight: 600; white-space: nowrap; }
  .nx-gen-change { font-size: 12.5px; color: var(--nx-muted); }
  .nx-gen .nx-arrow { margin: 4px 0 2px; font-size: 14px; text-align: left; }
  .nx-gen .nx-code { font-size: 11.5px; color: var(--nx-text-2); overflow-wrap: normal; }
  .nx-gen .nx-hash, .nx-nowrap { white-space: nowrap; }
`;

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.append(style);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, onClick) {
  const node = el("button", "nx-btn", label);
  node.type = "button";
  node.dataset.nx = label;
  node.addEventListener("click", onClick);
  return node;
}

// Redraw the diagram, and keep keyboard focus on the same button.
function redraw(root, ...children) {
  const focused = root.contains(document.activeElement) ? document.activeElement.dataset.nx : null;
  root.replaceChildren(...children);
  const target = focused && root.querySelector(`[data-nx="${focused}"]:not(:disabled)`);
  if (target) target.focus();
}

// A store path with its hash highlighted: /nix/store/<hash>-<name>.
function storePath(hash, name) {
  const node = el("span", "nx-code");
  node.append("/nix/store/", el("span", "nx-hash", hash), `-${name}`);
  return node;
}

// The shortcode marks its container as one image, but these diagrams have buttons, so they label themselves instead.
function diagramRoot(width) {
  ensureStyles();
  const root = el("div", width < 560 ? "nx is-narrow" : "nx");
  root.setAttribute("role", "group");
  // Runs right after plot.js has put the diagram in its container.
  queueMicrotask(() => {
    const parent = root.parentElement;
    if (!parent) return;
    if (parent.getAttribute("role") === "img") {
      parent.dataset.plotLabel = parent.getAttribute("aria-label") || "";
      parent.removeAttribute("role");
      parent.removeAttribute("aria-label");
    }
    if (parent.dataset.plotLabel) root.setAttribute("aria-label", parent.dataset.plotLabel);
  });
  return root;
}

// nixStore: the same recipe with different inputs lands at a different path, next to the old one.
const PY_VERSIONS = ["3.13.1", "3.13.2"];
const python = (version, optimized) => ({
  key: `${version}${optimized ? "+opt" : ""}`,
  name: `python3-${version}`,
  inputs: [
    ["Source", `Python-${version}.tar.xz`, version !== PY_VERSIONS[0]],
    ["Build script", `./configure${optimized ? " --enable-optimizations" : ""}`, optimized],
    ["Compiler", "gcc-14.3.0", false],
    ["Dependencies", "openssl-3.5.4, zlib-1.3.1, …", false],
  ],
});
const pythonHash = (p) => fakeHash(p.inputs.map(([key, value]) => `${key}=${value}`).join("\n"));
const STORE_START = () => ({ version: PY_VERSIONS[0], optimized: false, built: [python(PY_VERSIONS[0], false).key], reused: false });
let store = STORE_START();

function nixStore({ width }) {
  const root = diagramRoot(width);
  const draw = (animate) => {
    const current = python(store.version, store.optimized);
    const hash = pythonHash(current);

    const bar = el("div", "nx-bar");
    const versions = el("div", "nx-group");
    versions.setAttribute("role", "group");
    versions.setAttribute("aria-label", "Python version");
    versions.append(el("span", "nx-label", "Python"));
    for (const version of PY_VERSIONS) {
      const b = button(version, () => update({ version }));
      b.setAttribute("aria-pressed", String(store.version === version));
      versions.append(b);
    }
    const flags = el("div", "nx-group");
    flags.setAttribute("role", "group");
    flags.setAttribute("aria-label", "Build flag");
    flags.append(el("span", "nx-label", "Optimizations"));
    for (const [label, optimized] of [["Off", false], ["On", true]]) {
      const b = button(label, () => update({ optimized }));
      b.setAttribute("aria-pressed", String(store.optimized === optimized));
      flags.append(b);
    }
    const reset = button("Reset", () => {
      store = STORE_START();
      draw(false);
    });
    reset.disabled = store.built.length === 1 && store.version === PY_VERSIONS[0] && !store.optimized;
    bar.append(versions, flags, reset);

    const inputs = el("div", "nx-card");
    const rows = el("div", "nx-inputs");
    for (const [key, value, changed] of current.inputs) {
      const row = el("div", changed ? "nx-input is-changed" : "nx-input");
      row.append(el("span", "nx-key", key), el("span", "nx-code", value));
      rows.append(row);
    }
    inputs.append(el("p", "nx-title", "Inputs"), rows);

    const hashCard = el("div", "nx-card");
    const hashText = el("div", `nx-code nx-hash nx-bighash${animate ? " nx-new" : ""}`, hash);
    hashCard.append(el("p", "nx-title", "Hash of all inputs"), hashText, el("p", "nx-note", "Change any input and it changes."));

    const flow = el("div", "nx-flow");
    flow.append(inputs, el("div", "nx-arrow", width < 560 ? "↓" : "→"), hashCard);

    const storeCard = el("div", "nx-card");
    const paths = el("div", "nx-paths");
    for (const key of store.built) {
      const [version, opt] = [key.replace("+opt", ""), key.endsWith("+opt")];
      const p = python(version, opt);
      const isCurrent = key === current.key;
      const isNewest = key === store.built.at(-1);
      const row = el("div", isCurrent ? "nx-path is-current" : "nx-path");
      if (animate && isCurrent && isNewest && !store.reused) row.classList.add("nx-new");
      let tag = "untouched";
      if (isCurrent) tag = store.built.length === 1 ? "built" : store.reused ? "already there, reused" : "just built";
      row.append(storePath(pythonHash(p), p.name), el("span", "nx-tag", tag));
      paths.append(row);
    }
    storeCard.append(el("p", "nx-title nx-code", "/nix/store"), paths);

    const status = el("p", "nx-status");
    status.setAttribute("aria-live", "polite");
    if (store.built.length === 1) status.textContent = "Change the version or the build flag.";
    else if (store.reused) status.textContent = "Same inputs as before, so the same hash. That path is already in the store, so there's nothing to build.";
    else status.textContent = "New inputs, new hash, new path. The old path is untouched.";

    redraw(root, bar, flow, el("div", "nx-arrow", "↓"), storeCard, status);
  };
  const update = (change) => {
    const next = { ...store, ...change };
    const key = python(next.version, next.optimized).key;
    if (key === python(store.version, store.optimized).key) return;
    next.reused = store.built.includes(key);
    next.built = next.reused ? store.built : [...store.built, key];
    store = next;
    draw(true);
  };
  draw(false);
  return root;
}

// generations: every rebuild adds a frozen generation, and rolling back only moves the pointer.
const GEN_CHANGES = ["add nginx", "open port 80", "block USB", "unblock USB", "add ffmpeg", "kernel update"];
const GEN_FIRST = 41;
const GEN_START = () => ({ count: 3, booted: GEN_FIRST + 2, message: null });
let gens = GEN_START();

const stillThere = (from, to) => (from === to ? `generation ${from} is still there` : `generations ${from} to ${to} are still there`);

function generations({ width }) {
  const root = diagramRoot(width);
  const draw = (fresh) => {
    const newest = GEN_FIRST + gens.count - 1;
    const bar = el("div", "nx-bar");
    const rebuild = button("Rebuild", () => {
      gens = { ...gens, count: gens.count + 1, booted: newest + 1 };
      gens.message = `Built generation ${newest + 1} and booted it. Older ${stillThere(GEN_FIRST, newest)}.`;
      draw(newest + 1);
    });
    rebuild.disabled = gens.count === GEN_CHANGES.length;
    const rollback = button("Roll back", () => {
      const from = gens.booted;
      gens = { ...gens, booted: from - 1 };
      gens.message = `Booted generation ${from - 1}. Nothing was deleted, ${stillThere(from, newest)}.`;
      draw(null);
    });
    rollback.disabled = gens.booted === GEN_FIRST;
    const reset = button("Reset", () => {
      gens = GEN_START();
      draw(null);
    });
    reset.disabled = gens.count === 3 && gens.booted === GEN_FIRST + 2;
    bar.append(rebuild, rollback, reset);

    const row = el("div", "nx-gens");
    for (let n = GEN_FIRST; n <= newest; n++) {
      const change = GEN_CHANGES[n - GEN_FIRST];
      const booted = n === gens.booted;
      const box = el("div", booted ? "nx-gen is-booted" : "nx-gen");
      if (n === fresh) box.classList.add("nx-new");
      const badge = el("span", "nx-badge", booted ? "booted" : n === newest ? "newest" : "");
      const path = el("span", "nx-code");
      path.title = `/nix/store/${fakeHash(`nixos-system ${n} ${change}`)}-nixos-system-26.05`;
      // Break only between the parts, never inside the hash.
      const hash = el("span", "nx-hash", `${fakeHash(`nixos-system ${n} ${change}`).slice(0, 8)}…`);
      path.append(el("span", "nx-nowrap", "/nix/store/"), document.createElement("wbr"), hash, document.createElement("wbr"));
      path.append(el("span", "nx-nowrap", "-nixos-system"));
      box.append(badge, el("span", "nx-gen-name", `${width < 560 ? "Gen" : "Generation"} ${n}`), el("span", "nx-gen-change", change), el("span", "nx-arrow", "↓"), path);
      row.append(box);
    }

    const status = el("p", "nx-status");
    status.setAttribute("aria-live", "polite");
    status.textContent = gens.message || `Booted generation ${gens.booted}.`;
    if (gens.count === GEN_CHANGES.length && fresh) status.textContent += " That's enough for this demo, so Reset to start over.";
    redraw(root, bar, row, status);
  };
  draw(null);
  return root;
}

export default {
  repoSizes: ({ Plot, width }) => {
    const parts = ["Newest version", "Everything else"];
    const data = REPOS.flatMap(([repo, total, newest]) => [
      { repo, part: parts[0], x1: 0, x2: newest, total, newest },
      { repo, part: parts[1], x1: newest, x2: total, total, newest },
    ]);
    return Plot.plot({
      width,
      height: 26 * REPOS.length + 90,
      marginLeft: 168,
      marginRight: 44,
      marginBottom: 52,
      style: STYLE,
      x: { label: "Projects", grid: true, tickFormat: (d) => `${d / 1000}k`, ...X_LABEL },
      y: { label: null, domain: REPOS.map((r) => r[0]) },
      color: { domain: parts, range: [NEWEST, OTHER], legend: true },
      marks: [
        Plot.barX(data, { y: "repo", x1: "x1", x2: "x2", fill: "part", insetTop: 3, insetBottom: 3 }),
        Plot.text(REPOS, { y: (d) => d[0], x: (d) => d[1], text: (d) => k(d[1]), textAnchor: "start", dx: 5 }),
        Plot.tip(
          data,
          Plot.pointerY({
            y: "repo",
            x: "x2",
            title: (d) =>
              `${d.repo}\n${d.total.toLocaleString("en-US")} projects\n${d.newest.toLocaleString("en-US")} at their newest version (${pct(d.newest, d.total)})`,
          })
        ),
        Plot.ruleX([0]),
      ],
    });
  },
  nixStore,
  generations,
};

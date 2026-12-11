// Draw every Observable Plot chart on the page (plot shortcode): each container names a chart in an ES module of the
// page bundle, which exports { chartName: ({ Plot, width }) => Plot.plot({...}) }. Charts redraw when their width changes.
import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.17/+esm";

// Plot 0.6.17 can pick a horizontal tip anchor even when neither side fits. Match only its getPath shapes.
const PAD = 8;
const n = String.raw`\d+(?:\.\d+)?(?:e[+-]?\d+)?`;
const signed = `-?${n}`, w = `(?<w>${n})`, h = `(?<h>${n})`;
const [corner, vertical, horizontal, middle] = [
  String.raw`M0,0l-?(?<m>${n}),-?\k<m>h${signed}v-?${h}h-?${w}`,
  String.raw`M0,0l(?<half>${n}),-?\k<half>h(?<edge>${signed})v-?${h}h-?${w}v-?\k<h>h\k<edge>`,
  String.raw`M0,0l-?(?<half>${n}),-?\k<half>v(?<edge>${signed})h-?${w}v${h}h-?\k<w>v\k<edge>`,
  String.raw`M(?<x>${signed}),(?<y>${signed})h${w}v${h}h-?\k<w>`,
].map((shape) => new RegExp(`^${shape}z$`));
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function clampTip(path) {
  if (!path.isConnected || path.tagName !== "path") return;
  const g = path.parentElement, text = path.nextElementSibling;
  if (g?.tagName !== "g" || g.childElementCount !== 2 || g.firstElementChild !== path || text?.tagName !== "text") return;
  const svg = g.closest('svg[class^="plot-"]');
  if (!svg) return;
  const d = path.getAttribute("d");
  const match = corner.exec(d) || vertical.exec(d) || horizontal.exec(d) || middle.exec(d);
  if (!match) return;
  const { w, h, m: full, half, x, y } = match.groups;
  const W = +w, H = +h, isMiddle = x !== undefined;
  if (isMiddle && (+x !== -W / 2 || +y !== -H / 2)) return;
  const vw = document.documentElement.clientWidth;
  const { left, right } = path.getBoundingClientRect();
  if (left >= 0 && right <= vw) return;
  const ctm = g.getScreenCTM();
  if (!ctm?.a || !ctm.d) return;
  const minX = (PAD - ctm.e) / ctm.a, maxX = (vw - PAD - ctm.e) / ctm.a;
  const boxLeft = W > maxX - minX ? (minX + maxX - W) / 2 : clamp(-W / 2, minX, maxX - W);
  if (isMiddle) {
    g.setAttribute("transform", `${g.getAttribute("transform")} translate(${boxLeft + W / 2},0)`);
    return;
  }
  const { top, bottom } = svg.getBoundingClientRect();
  const m = full === undefined ? +half * 2 : +full;
  const depth = (H + m / 2) * ctm.d;
  const headerBottom = Math.max(0, document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0);
  const fitsAbove = ctm.f - depth >= Math.max(top, headerBottom + PAD);
  const fitsBelow = ctm.f + depth <= Math.min(bottom, innerHeight - PAD);
  const above = fitsAbove || (!fitsBelow && ctm.f - headerBottom >= innerHeight - ctm.f);
  const dir = above ? -1 : 1, base = dir * m / 2;
  if (m) {
    const boxRight = boxLeft + W, cW = Math.min(m, W);
    const tipX = clamp(0, boxLeft, boxRight);
    const cL = clamp(-cW / 2, boxLeft, boxRight - cW), cR = cL + cW;
    path.setAttribute("d", `M${tipX},0L${cR},${base}h${boxRight - cR}v${dir * H}h${-W}v${-dir * H}h${cL - boxLeft}z`);
  } else path.setAttribute("d", `M${boxLeft},${above ? -H : 0}h${W}v${H}h${-W}z`);
  const r = Math.max(0, (W - Math.round(text.getBBox().width)) / 2);
  // Match Plot's getLineOffset for the new vertical anchor.
  const lineHeight = parseFloat(text.firstElementChild?.getAttribute("dy")) || 1;
  const offset = above ? -0.29 - text.childNodes.length * lineHeight : 0.94 - lineHeight;
  text.setAttribute("y", `${+offset.toFixed(6)}em`);
  text.setAttribute("transform", `translate(${boxLeft + r},${base + dir * r})`);
}

// The charts arrive after the browser has scrolled to a #fragment, and push it down; once all are drawn, scroll to it
// again, unless the reader has started scrolling on their own.
let readerScrolled = false;
for (const event of ["wheel", "touchstart", "keydown", "pointerdown"]) {
  addEventListener(event, () => (readerScrolled = true), { once: true, passive: true });
}
const firstDraws = [];

const modules = new Map();
for (const container of document.querySelectorAll(".plot-container[data-plot-module]")) {
  // Tip.postrender writes d after insertion, including when a pointer move replaces the tip. Clamp before paint.
  const observer = new MutationObserver((records) => {
    try {
      for (const { target } of records) clampTip(target);
    } finally {
      observer.takeRecords(); // Ignore our own writes, even when the tooltip is too wide to fit.
    }
  });
  observer.observe(container, { subtree: true, attributes: true, attributeFilter: ["d"] });
  const { plotModule, plotName } = container.dataset;
  if (!modules.has(plotModule)) modules.set(plotModule, import(plotModule).then((module) => module.default));
  let lastWidth = 0;
  let drawn;
  firstDraws.push(new Promise((resolve) => (drawn = resolve)));
  // A chart in a closed <details> takes no space and draws only when opened, so the scroll does not wait for it.
  if (container.closest("details:not([open])")) drawn();
  new ResizeObserver(async () => {
    const width = Math.round(container.clientWidth);
    if (!width || width === lastWidth) return;
    lastWidth = width;
    const plots = await modules.get(plotModule);
    container.replaceChildren(plots[plotName]({ Plot, width }));
    // The theme sets `svg { fill: currentColor }`, which beats the fill attribute on legend swatches.
    for (const svg of container.querySelectorAll("svg[fill]")) svg.style.fill = svg.getAttribute("fill");
    // The container is one labelled image; Plot's labels on its inner groups are not allowed there.
    for (const element of container.querySelectorAll("svg [aria-label]")) element.removeAttribute("aria-label");
    drawn();
  }).observe(container);
}

Promise.all(firstDraws).then(() => {
  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target && !readerScrolled) target.scrollIntoView({ behavior: "instant" });
});

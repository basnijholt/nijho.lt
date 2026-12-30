// Three towns growing house by house, for the Descartes section. The layouts are made up, and a fixed seed keeps them
// the same on every visit.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const SIZE = 200;
  const HANDS = ["#438acb", "#d9822b", "#4f9d69", "#a56cc1", "#c9504b"];
  const DURATION = 7000;

  const random = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const corners = ({ x, y, w, h, angle }, pad = 0) => {
    const a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), W = w / 2 + pad, H = h / 2 + pad;
    return [[-W, -H], [W, -H], [W, H], [-W, H]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
  };
  // Separating axes: two rectangles overlap unless some edge direction separates them.
  const overlap = (a, b) => {
    const A = corners(a, 1.6), B = corners(b, 1.6);
    return [a.angle, a.angle + 90, b.angle, b.angle + 90].every((angle) => {
      const c = Math.cos((angle * Math.PI) / 180), s = Math.sin((angle * Math.PI) / 180);
      const p = A.map(([x, y]) => x * c + y * s), q = B.map(([x, y]) => x * c + y * s);
      return Math.max(...p) > Math.min(...q) && Math.max(...q) > Math.min(...p);
    });
  };

  // Every house gets squeezed in as close to the middle as it fits, by someone with their own idea of straight.
  function manyHands() {
    const r = random(1637), tilt = [8, -24, 37, -52, 66], houses = [];
    for (let i = 0; i < 74; i++) {
      const hand = Math.floor(r() * HANDS.length);
      let best;
      for (let k = 0; k < 260; k++) {
        const radius = 86 * Math.sqrt(r()), a = r() * 2 * Math.PI;
        const house = {
          x: 100 + radius * Math.cos(a), y: 100 + radius * Math.sin(a), w: 9 + r() * 11, h: 8 + r() * 8,
          angle: tilt[hand] + (r() - 0.5) * 22, fill: HANDS[hand], radius,
        };
        if ((!best || radius < best.radius) && !houses.some((other) => overlap(house, other))) best = house;
      }
      if (best) houses.push(best);
    }
    return { houses };
  }

  const CELL = 17;
  const square = (col, row) => ({ x: 100 + col * CELL, y: 100 + row * CELL, w: 12.5, h: 12.5, angle: 0, fill: "var(--accent)" });

  // The whole town is drawn first and then filled in, row by row.
  function planned() {
    const houses = [];
    for (let row = -5; row <= 5; row++)
      for (let col = -5; col <= 5; col++)
        if (row && col && Math.max(Math.abs(row), Math.abs(col)) > 1 && Math.abs(row) + Math.abs(col) < 9) houses.push(square(col, row));
    return { houses, plan: houses };
  }

  // One street gets drawn, its houses go up, and the next street branches off from what's there.
  function streetByStreet() {
    const line = (col, row, dc, dr, n) => Array.from({ length: n }, (_, i) => [col + dc * i, row + dr * i]);
    const streets = [
      line(-3, 0, 1, 0, 6), line(2, -1, 0, -1, 4), line(-3, 1, 0, 1, 4), line(-2, 3, 1, 0, 7), line(1, -3, -1, 0, 6), line(3, 0, 1, 0, 2),
    ];
    const taken = new Set(streets.flat().map(String)), houses = [], plan = [];
    let slot = 0;
    for (const street of streets) {
      const lots = [];
      for (const [col, row] of street)
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const lot = [col + dc, row + dr];
          if (Math.max(...lot.map(Math.abs)) > 5 || taken.has(String(lot))) continue;
          taken.add(String(lot));
          lots.push(square(...lot));
        }
      plan.push(...lots.map((lot) => ({ ...lot, slot })));
      slot += 5; // the drawing is there for a moment before its first house
      houses.push(...lots.map((lot) => ({ ...lot, slot: slot++ })));
    }
    return { houses, plan };
  }

  const TOWNS = [
    ["Many hands", "Everyone patches in what they need", manyHands],
    ["One engineer", "The whole plan comes first", planned],
    ["Street by street", "One person, and each street shows the next", streetByStreet],
  ];

  const style = document.createElement("style");
  style.textContent = `
    .towns { margin: 2rem 0; }
    .towns-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: clamp(8px, 2.5vw, 20px); }
    .towns svg { display: block; width: 100%; height: auto; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface); }
    .towns-name { margin: .5rem 0 0; font-size: var(--fs-sm); font-weight: 600; line-height: 1.3; }
    .towns-how { margin: .15rem 0 0; font-size: var(--fs-xs); line-height: 1.35; color: var(--muted); }
    .towns-house { transform-box: fill-box; transform-origin: center; opacity: 0; scale: .2; transition: opacity .25s, scale .25s; }
    .towns-house.built { opacity: 1; scale: 1; }
    .towns-foot { display: flex; gap: 1rem; justify-content: space-between; align-items: start; margin-top: .7rem; }
    .towns-foot figcaption { margin: 0; font-size: .85em; color: var(--muted); }
    .towns button { flex: none; padding: .25rem .7rem; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
    .towns button:hover { border-color: var(--accent); }
    @media (max-width: 480px) { .towns-name { font-size: var(--fs-xs); } .towns-how { font-size: var(--fs-2xs); } }
    @media (prefers-reduced-motion: reduce) { .towns-house { transition: none; } }`;
  document.head.append(style);

  const rect = ({ x, y, w, h, angle, fill }, className) => {
    const g = document.createElementNS(NS, "g"), el = document.createElementNS(NS, "rect");
    g.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)})`);
    for (const [key, value] of Object.entries({ x: -w / 2, y: -h / 2, width: w, height: h, rx: 1.5 })) el.setAttribute(key, value.toFixed(1));
    el.style.fill = fill;
    if (className) el.setAttribute("class", className);
    g.append(el);
    return [g, el];
  };

  for (const figure of document.querySelectorAll(".towns")) {
    const row = document.createElement("div");
    row.className = "towns-row";
    const towns = TOWNS.map(([name, how, layout]) => {
      const { houses, plan } = layout();
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`);
      svg.setAttribute("aria-hidden", "true");
      const parts = [];
      // `slot` is when something appears. The engineer's plan has none, so it is there from the start.
      for (const house of plan ?? []) {
        const [g, el] = rect({ ...house, w: house.w - 1, h: house.h - 1, fill: "none" }, "towns-house");
        el.style.stroke = "var(--muted)";
        el.style.strokeDasharray = "2 2";
        el.style.strokeWidth = ".8";
        svg.append(g);
        parts.push({ el, slot: house.slot ?? -1 });
      }
      houses.forEach((house, i) => {
        const [g, el] = rect(house, "towns-house");
        svg.append(g);
        parts.push({ el, slot: house.slot ?? i });
      });
      const slots = Math.max(...parts.map((part) => part.slot)) + 1;
      const cell = document.createElement("div");
      const label = document.createElement("p"), detail = document.createElement("p");
      label.className = "towns-name";
      label.textContent = name;
      detail.className = "towns-how";
      detail.textContent = how;
      cell.append(svg, label, detail);
      row.append(cell);
      return { parts, slots };
    });

    const show = (progress) => {
      for (const { parts, slots } of towns) for (const { el, slot } of parts) el.classList.toggle("built", slot < progress * slots);
    };
    show(0);
    let frame;
    const play = () => {
      cancelAnimationFrame(frame);
      const start = performance.now();
      const step = (now) => {
        const progress = Math.min(1, Math.max(0, now - start) / DURATION);
        show(progress);
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };

    const foot = document.createElement("div");
    foot.className = "towns-foot";
    figure.prepend(row);
    foot.append(figure.querySelector("figcaption"));
    figure.append(foot);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      show(1);
      continue;
    }
    const replay = document.createElement("button");
    replay.type = "button";
    replay.textContent = "Replay";
    replay.addEventListener("click", play);
    foot.append(replay);
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      play();
    }, { threshold: 0.4 });
    observer.observe(row);
  }
})();

// Replays how the files of the MindRoom backend moved around. Data: reproduce/trace_files.py
import { DAYS, FILES, FOLDERS, START } from "./files.js";

const SECONDS = 28; // for the whole replay
const SPREAD = 1.45; // distance between dots, in dot radii
const TICK = 1 / 60;
const LOOSE = 0; // index of the files that aren't in any folder

const style = document.createElement("style");
style.textContent = `
  .arch { margin: 2rem 0; }
  .arch-head { display: flex; flex-wrap: wrap; gap: .1rem 1.2rem; align-items: baseline; font-variant-numeric: tabular-nums; }
  .arch-date { font-weight: 600; min-width: 7.5em; color: var(--text); border: 0 solid var(--accent); }
  .arch-counts { font-size: var(--fs-sm); color: var(--muted); }
  .arch canvas { display: block; width: 100%; aspect-ratio: 3 / 2; margin: .5rem 0; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface); }
  .arch-controls { display: flex; gap: .8rem; align-items: start; }
  .arch-slider { flex: 1; min-width: 0; }
  .arch-slider input { display: block; width: 100%; height: 1.4rem; margin: 0; accent-color: var(--accent); cursor: pointer; }
  .arch-months { display: flex; padding: 0 8px; font-size: var(--fs-xs); line-height: 1.2; color: var(--muted); }
  .arch-months span { flex-basis: 0; min-width: 0; text-align: center; }
  .arch figcaption { margin: .6rem 0 0; font-size: .85em; color: var(--muted); }
  .arch button { flex: none; min-width: 5.2rem; padding: .25rem .7rem; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
  .arch button:hover { border-color: var(--accent); }
  @media (max-width: 480px) { .arch canvas { aspect-ratio: 1; } .arch-months { font-size: .6rem; } }`;
document.head.append(style);

// Everything that happens, in order: a file appears, moves to a folder, is changed, or is deleted.
const events = [];
FILES.forEach(([gone, weeks, ...homes], id) => {
  for (let i = 0; i < homes.length; i += 2) events.push({ day: homes[i], id, folder: homes[i + 1] });
  const mask = BigInt(`0x${weeks}`);
  // The data only has the week of a change, so spread the changes over that week.
  for (let week = 0; week * 7 <= DAYS; week++)
    if ((mask >> BigInt(week)) & 1n) events.push({ day: week * 7 + ((id * 13) % 70) / 10, id, changed: true });
  if (gone) events.push({ day: gone, id, deleted: true });
});
events.sort((a, b) => a.day - b.day);

const dateOf = (day) => new Date(Date.parse(START) + Math.floor(day) * 864e5);
const name = (folder) => (folder === LOOSE ? "not in a folder" : FOLDERS[folder]);

function createMap() {
  const folders = FOLDERS.map((_, index) => ({ index, files: [], x: 0, y: 0, r: 0 }));
  const dots = FILES.map(() => ({ folder: null, x: 0, y: 0, size: 0, heat: 0, alive: false }));
  const map = { folders, dots, day: 0, next: 0, moved: 0, deleted: 0, scale: 0 };

  const leave = (dot) => {
    const { files } = dot.folder;
    const last = files.pop();
    if (last !== dot) {
      files[dot.slot] = last; // the last dot fills the gap, so the others stay where they are
      last.slot = dot.slot;
    }
  };
  const enter = (dot, folder) => {
    if (!folder.files.length) {
      // A new folder starts where its first file is, or somewhere around the edge.
      const angle = folder.index * 2.4;
      const edge = Math.max(12, ...folders.map((f) => (f.files.length ? Math.hypot(f.x, f.y) + f.r : 0)));
      folder.x = dot.alive ? dot.x * 1.3 : Math.cos(angle) * edge;
      folder.y = dot.alive ? dot.y * 1.3 : Math.sin(angle) * edge * 0.7;
      folder.r = 0;
    }
    if (!dot.alive) [dot.x, dot.y] = [folder.x, folder.y];
    dot.folder = folder;
    dot.slot = folder.files.push(dot) - 1;
    dot.alive = true;
  };

  map.advance = (day) => {
    map.day = Math.min(day, DAYS);
    for (; map.next < events.length && events[map.next].day <= map.day; map.next++) {
      const event = events[map.next];
      const dot = dots[event.id];
      const recent = event.day > map.day - 3; // after a jump, only light up the last few days
      if (event.changed) dot.heat = Math.max(dot.heat, recent ? 0.5 : 0);
      else if (event.deleted) {
        leave(dot);
        dot.alive = false;
        map.deleted++;
      } else {
        const moving = dot.alive;
        if (moving) {
          leave(dot);
          map.moved++;
        }
        enter(dot, folders[event.folder]);
        if (event.day > 0 && recent) dot.heat = 1;
      }
    }
  };

  // Going back replays everything up to that day, but what's on screen moves there from where it is now.
  map.goTo = (day) => {
    if (day >= map.day) return map.advance(day);
    const places = folders.map(({ x, y, r, files }) => ({ x, y, r: files.length ? r : 0 }));
    const before = dots.map(({ x, y, alive }) => ({ x, y, alive }));
    for (const folder of folders) folder.files = [];
    for (const dot of dots) Object.assign(dot, { alive: false, heat: 0 });
    map.next = map.moved = map.deleted = 0;
    map.advance(day);
    folders.forEach((folder, i) => Object.assign(folder, places[i]));
    dots.forEach((dot, i) => {
      const { x, y } = before[i].alive || !dot.alive ? before[i] : dot.folder;
      Object.assign(dot, { x, y });
    });
  };

  // Folders are pulled to the middle and push each other away. Dots are pulled to their place in the folder.
  map.settle = (aspect) => {
    const shown = folders.filter((folder) => folder.files.length);
    for (const folder of shown) {
      folder.r += (SPREAD * Math.sqrt(folder.files.length) + 1.6 - folder.r) * 0.1;
      const pull = 0.004 + 0.0012 * Math.sqrt(folder.files.length);
      folder.x -= folder.x * pull;
      folder.y -= folder.y * pull * aspect * aspect;
    }
    for (let round = 0; round < 3; round++)
      for (let i = 0; i < shown.length; i++)
        for (let j = i + 1; j < shown.length; j++) {
          const a = shown[i], b = shown[j];
          const dx = b.x - a.x || 0.01, dy = b.y - a.y || 0.01, distance = Math.hypot(dx, dy);
          const overlap = a.r + b.r - distance;
          if (overlap <= 0) continue;
          const push = (overlap * 0.35) / distance, share = (b.r * b.r) / (a.r * a.r + b.r * b.r + 0.01);
          a.x -= dx * push * share;
          a.y -= dy * push * share;
          b.x += dx * push * (1 - share);
          b.y += dy * push * (1 - share);
        }
    let halfWidth = 10;
    for (const folder of shown)
      halfWidth = Math.max(halfWidth, Math.abs(folder.x) + folder.r, (Math.abs(folder.y) + folder.r) * aspect);
    const scale = 1 / (halfWidth + 2);
    map.scale += (scale - map.scale) * (map.scale ? 0.04 : 1);
    for (const dot of dots) {
      dot.heat *= 0.975;
      dot.size += ((dot.alive ? 1 : 0) - dot.size) * 0.12;
      if (!dot.alive) continue;
      const radius = SPREAD * Math.sqrt(dot.slot + 0.5), angle = dot.slot * 2.39996;
      dot.x += (dot.folder.x + radius * Math.cos(angle) - dot.x) * 0.075;
      dot.y += (dot.folder.y + radius * Math.sin(angle) - dot.y) * 0.075;
    }
  };
  return map;
}

function setup(figure) {
  const make = (tag, className) => Object.assign(document.createElement(tag), { className });
  const head = make("div", "arch-head"), controls = make("div", "arch-controls");
  const date = make("span", "arch-date"), counts = make("span", "arch-counts");
  const canvas = document.createElement("canvas"), button = document.createElement("button");
  const timeline = make("div", "arch-slider"), slider = document.createElement("input"), months = make("div", "arch-months");
  const context = canvas.getContext("2d");
  button.type = "button";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", figure.dataset.label);
  head.append(date, counts);
  Object.assign(slider, { type: "range", min: 0, max: DAYS, step: 1, value: 0 });
  slider.setAttribute("aria-label", "Date");
  months.setAttribute("aria-hidden", "true");
  for (let day = 0; day < DAYS; ) {
    const from = dateOf(day), next = (Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1) - Date.parse(START)) / 864e5;
    const month = document.createElement("span");
    month.textContent = from.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
    month.style.flexGrow = Math.min(next, DAYS) - day; // as wide as the month is long
    months.append(month);
    day = next;
  }
  timeline.append(slider, months);
  controls.append(button, timeline);
  figure.prepend(head, canvas, controls);

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let map, playing = false, started = false, visible = false, rest = 0, last = 0, frame = 0, pointer = null;
  let resume = false, awake = 0; // awake: until when to keep drawing, so that everything gets to its place
  const aspect = () => canvas.clientWidth / canvas.clientHeight || 1.5;

  const restart = (day = 0) => {
    map = createMap();
    map.advance(0);
    for (let i = 0; i < 400; i++) map.settle(aspect());
    // Jumping ahead still goes through the days in between, so it ends up looking the same.
    for (let d = 0; d < day; d += DAYS / SECONDS / 60) {
      map.advance(d);
      map.settle(aspect());
    }
    if (day) map.advance(day);
    rest = 0;
  };

  const draw = () => {
    const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
    if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
    // A canvas can't read CSS variables, so take the colors from elements that use them.
    const accent = getComputedStyle(date).borderColor, text = getComputedStyle(date).color, surface = getComputedStyle(canvas).backgroundColor;
    const zoom = Math.min((width / 2) * map.scale, 9);
    const X = (x) => width / 2 + x * zoom, Y = (y) => height / 2 + y * zoom;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);

    const shown = map.folders.filter((folder) => folder.files.length);
    context.fillStyle = "#438acb";
    context.globalAlpha = 0.1;
    for (const folder of shown) {
      if (folder.index === LOOSE) continue; // these files aren't in a folder, so they don't get a circle
      context.beginPath();
      context.arc(X(folder.x), Y(folder.y), folder.r * zoom, 0, 7);
      context.fill();
    }
    for (const [color, alpha] of [["#438acb", (dot) => 0.85 * (1 - dot.heat)], [accent, (dot) => dot.heat]]) {
      context.fillStyle = color;
      for (const dot of map.dots) {
        if (dot.size < 0.02 || alpha(dot) < 0.02) continue;
        context.globalAlpha = alpha(dot);
        context.beginPath();
        context.arc(X(dot.x), Y(dot.y), dot.size * zoom, 0, 7);
        context.fill();
      }
    }

    context.globalAlpha = 1;
    context.font = `600 ${width < 480 ? 11 : 13}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = 4;
    context.strokeStyle = surface;
    context.fillStyle = text;
    const hovered = pointer && shown.find((f) => Math.hypot(X(f.x) - pointer[0], Y(f.y) - pointer[1]) < f.r * zoom);
    for (const folder of shown) {
      const label = name(folder.index);
      const fits = context.measureText(label).width < folder.r * zoom * 1.6 && folder.r * zoom > 20;
      if (folder !== hovered && (!fits || hovered)) continue;
      const full = folder === hovered ? `${label}: ${folder.files.length}` : label;
      const half = context.measureText(full).width / 2 + 4;
      const x = Math.min(Math.max(X(folder.x), half), width - half);
      context.strokeText(full, x, Y(folder.y));
      context.fillText(full, x, Y(folder.y));
    }

    date.textContent = dateOf(map.day).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
    slider.value = map.day;
    slider.setAttribute("aria-valuetext", date.textContent);
    const total = shown.reduce((sum, folder) => sum + folder.files.length, 0);
    counts.textContent = `${total.toLocaleString("en-US")} files, ${shown.length - 1} folders, ${map.moved} moved, ${map.deleted} deleted`;
    button.textContent = playing ? "Pause" : map.day >= DAYS ? "Replay" : "Play";
  };

  const step = (now) => {
    frame = 0;
    rest += Math.min((now - last) / 1000, 0.1);
    last = now;
    for (; rest >= TICK; rest -= TICK) {
      if (playing) map.advance(map.day + (DAYS / SECONDS) * TICK);
      map.settle(aspect());
    }
    if (playing) awake = now + 4000;
    if (map.day >= DAYS) playing = false;
    draw();
    if (now < awake && visible) request();
  };
  const request = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  button.addEventListener("click", () => {
    if (!playing && map.day >= DAYS) restart();
    playing = !playing;
    started = true;
    draw();
    request();
  });
  slider.addEventListener("input", () => {
    resume ||= playing;
    playing = false;
    started = true;
    map.goTo(slider.valueAsNumber);
    if (still) for (let i = 0; i < 300; i++) map.settle(aspect());
    awake = performance.now() + (still ? 0 : 4000);
    draw();
    request();
  });
  slider.addEventListener("change", () => {
    playing = resume; // it was playing before the drag, so continue from the new date
    resume = false;
    draw();
    request();
  });
  canvas.addEventListener("pointermove", (event) => {
    pointer = [event.offsetX, event.offsetY];
    draw();
  });
  canvas.addEventListener("pointerleave", () => {
    pointer = null;
    draw();
  });
  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true });

  restart(still ? DAYS : 0);
  if (still) started = true;
  draw();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (entry.intersectionRatio > 0.5 && !started) started = playing = true;
    if (visible) request();
  }, { threshold: [0, 0.55] }).observe(canvas);
}

document.querySelectorAll(".arch").forEach(setup);

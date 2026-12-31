// Replays how the files of the MindRoom backend moved around. Data: reproduce/trace_files.py
import { DAYS, FILES, FOLDERS, START } from "./files.js";

const PACE = 12, SLOW = 1.2; // days per second, normally and during the moments below
const MOMENTS = [
  { from: 249.5, until: 253, text: "121 loose files move into folders" },
  { from: 297, until: 300.5, text: "Import loops: from 183 files to 6 in two days" },
  { from: 330.01, until: 331, text: "35 more loose files move into folders" },
];
const GAP = 0.45; // between dots
const TICK = 1 / 60;
const LOOSE = 0; // index of the files that aren't in any folder

const style = document.createElement("style");
style.textContent = `
  .arch { margin: 2rem 0; }
  .arch-head { display: flex; flex-wrap: wrap; gap: .1rem 1.2rem; align-items: baseline; font-variant-numeric: tabular-nums; }
  .arch-date { font-weight: 600; min-width: 7.5em; color: var(--text); border: 0 solid var(--accent); }
  .arch-counts { font-size: var(--fs-sm); color: var(--muted); }
  .arch-looped { color: var(--accent); }
  .arch-stage { position: relative; }
  .arch-moment { position: absolute; top: .7rem; left: 50%; width: max-content; max-width: 92%; padding: .3rem .8rem; transform: translate(-50%, -.4rem); border: 1px solid var(--line); border-radius: 99px; background: var(--bg, Canvas); color: var(--text); font-size: var(--fs-sm); font-weight: 600; text-align: center; opacity: 0; transition: opacity .3s, transform .3s; pointer-events: none; }
  .arch-moment.on { opacity: 1; transform: translate(-50%, 0); }
  .arch canvas { display: block; width: 100%; aspect-ratio: 5 / 4; margin: .5rem 0; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface); }
  .arch-controls { display: flex; gap: .8rem; align-items: end; }
  .arch-slider { flex: 1; min-width: 0; }
  .arch-slider input { display: block; width: 100%; height: 1.4rem; margin: 0; accent-color: var(--muted); cursor: pointer; }
  .arch-history { position: relative; height: 2.2rem; margin: 0 8px -.35rem; }
  .arch-history div { height: 100%; background: linear-gradient(90deg, var(--accent) var(--at), color-mix(in srgb, var(--accent) 35%, transparent) var(--at)); }
  .arch-history span { position: absolute; top: 0; left: 0; font-size: var(--fs-xs); line-height: 1; color: var(--accent); }
  .arch-months { display: flex; padding: 0 8px; font-size: var(--fs-xs); line-height: 1.2; color: var(--muted); }
  .arch-months span { flex-basis: 0; min-width: 0; text-align: center; }
  .arch figcaption { margin: .6rem 0 0; font-size: .85em; color: var(--muted); }
  .arch button { flex: none; min-width: 5.2rem; padding: .25rem .7rem; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface); color: var(--text); font: inherit; font-size: var(--fs-xs); cursor: pointer; }
  .arch button:hover { border-color: var(--accent); }
  @media (max-width: 480px) { .arch canvas { aspect-ratio: 1; } .arch-months { font-size: .6rem; } }`;
document.head.append(style);

// Strings in the data hold one number per character.
const decode = (text) => Array.from(text, (c) => c.charCodeAt(0) - (c > "\\" ? 36 : 35));
const groups = (list, size) => Array.from({ length: list.length / size }, (_, i) => list.slice(i * size, (i + 1) * size));

// The data has whole days. Not everything on a day happens at once, but it's all done at the end of it.
const during = (day, id) => day && day - ((id * 7) % 10) / 10;

// Everything that happens, in order: a file appears, moves to a folder, changes, gets in or out of a loop, or is deleted.
const events = [];
const links = []; // every import, with the weeks in which it was there
const looped = Array(DAYS + 1).fill(0); // the number of files in a loop on each day
FILES.forEach(([, gone, homes, sizes, loops, imports], id) => {
  for (const [day, folder] of groups(homes, 2)) events.push({ day: during(day, id), id, folder });
  groups(decode(sizes), 3).forEach(([week, high, low], i) => {
    // The data only has the week of a change, so spread the changes over that week.
    const day = i ? Math.min(week * 7 + ((id * 13) % 70) / 10, DAYS) : during(homes[0], id);
    events.push({ day, id, lines: high * 90 + low });
  });
  loops.forEach((day, i) => events.push({ day: during(day, id), id, loop: i % 2 === 0 }));
  for (const [first, end = gone || DAYS + 1] of groups([...loops, ...(loops.length % 2 ? [undefined] : [])], 2))
    for (let day = first; day < end; day++) looped[day]++;
  if (gone) events.push({ day: during(gone, id), id, deleted: true });
  for (const [high, low, first, end] of groups(decode(imports), 4)) links.push({ from: id, to: high * 90 + low, first, end });
});
events.sort((a, b) => a.day - b.day);

const dateOf = (day) => new Date(Date.parse(START) + Math.ceil(day) * 864e5);
const name = (folder) => (folder === LOOSE ? "not in a folder" : FOLDERS[folder]);

function createMap() {
  const folders = FOLDERS.map((_, index) => ({ index, files: [], x: 0, y: 0, r: 0 }));
  const dots = FILES.map(() => ({ folder: null, x: 0, y: 0, lines: 0, r: 0, heat: 0, changed: 0, loop: false, red: 0, tail: null, alive: false }));
  const map = { folders, dots, day: 0, next: 0, links: [], scale: 0 };

  const leave = (dot) => dot.folder.files.splice(dot.folder.files.indexOf(dot), 1);
  const enter = (dot, folder) => {
    if (!folder.files.length) {
      // A new folder starts where its first file is, or somewhere around the edge.
      const angle = folder.index * 2.4;
      const edge = Math.max(12, ...folders.map((f) => (f.files.length ? Math.hypot(f.x, f.y) + f.r : 0)));
      folder.x = dot.alive ? dot.x * 1.3 : Math.cos(angle) * edge;
      folder.y = dot.alive ? dot.y * 1.3 : Math.sin(angle) * edge * 0.7;
      folder.r = 0;
    }
    if (!dot.alive) {
      const angle = folder.files.length * 2.4, edge = 0.8 * Math.sqrt(folder.files.length); // never two in the same spot
      Object.assign(dot, { x: folder.x + edge * Math.cos(angle), y: folder.y + edge * Math.sin(angle), r: 0 });
    }
    dot.folder = folder;
    folder.files.push(dot);
    dot.alive = true;
  };

  map.advance = (day) => {
    map.day = Math.min(day, DAYS);
    for (; map.next < events.length && events[map.next].day <= map.day; map.next++) {
      const event = events[map.next];
      const dot = dots[event.id];
      const recent = event.day > map.day - 3; // after a jump, only light up the last few days
      if (event.lines !== undefined) {
        dot.lines = event.lines;
        dot.changed = event.day;
        if (event.day > 0 && recent) dot.heat = Math.max(dot.heat, 0.6);
      } else if (event.loop !== undefined) dot.loop = event.loop;
      else if (event.deleted) {
        leave(dot);
        dot.alive = false;
      } else {
        if (dot.alive) {
          leave(dot);
          if (recent) dot.tail = { x: dot.x, y: dot.y };
        }
        enter(dot, folders[event.folder]);
        if (event.day > 0 && recent) dot.heat = 1;
      }
    }
    const week = Math.floor(map.day / 7);
    map.links = links.filter((link) => link.first <= week && week < link.end && dots[link.from].alive && dots[link.to].alive);
  };

  // Going back replays everything up to that day, but what's on screen moves there from where it is now.
  map.goTo = (day) => {
    if (day >= map.day) return map.advance(day);
    const places = folders.map(({ x, y, r, files }) => ({ x, y, r: files.length ? r : 0 }));
    const before = dots.map(({ x, y, r, alive }) => ({ x, y, r: alive ? r : 0, alive }));
    for (const folder of folders) folder.files = [];
    for (const dot of dots) Object.assign(dot, { alive: false, heat: 0, loop: false, tail: null });
    map.next = 0;
    map.advance(day);
    folders.forEach((folder, i) => Object.assign(folder, places[i]));
    dots.forEach((dot, i) => {
      const { x, y } = before[i].alive || !dot.alive ? before[i] : dot.folder;
      Object.assign(dot, { x, y, r: before[i].r, tail: null });
    });
  };

  // Folders are pulled to the middle and push each other away. So are the dots in a folder.
  map.settle = (aspect) => {
    const shown = folders.filter((folder) => folder.files.length);
    const before = shown.map(({ x, y }) => [x, y]);
    for (const folder of shown) {
      const area = folder.files.reduce((sum, dot) => sum + (dot.r + GAP / 2) ** 2, 0);
      folder.r += (1.12 * Math.sqrt(area) + 0.7 - folder.r) * 0.1;
      const pull = 0.0004 + 0.00005 * folder.r;
      folder.x -= folder.x * pull;
      folder.y -= folder.y * pull * aspect * aspect;
    }
    for (let round = 0; round < 6; round++)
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
    shown.forEach((folder, i) => {
      // The dots move along with their folder.
      for (const dot of folder.files) {
        dot.x += folder.x - before[i][0];
        dot.y += folder.y - before[i][1];
      }
    });
    let halfWidth = 10;
    for (const folder of shown)
      halfWidth = Math.max(halfWidth, Math.abs(folder.x) + folder.r, (Math.abs(folder.y) + folder.r) * aspect);
    const scale = 1 / (halfWidth + 2);
    map.scale += (scale - map.scale) * (map.scale ? (scale < map.scale ? 0.2 : 0.04) : 1); // zoom out in time
    for (const dot of dots) {
      dot.heat *= 0.975;
      if (dot.tail) {
        // Follows a file that moves to another folder.
        dot.tail.x += (dot.x - dot.tail.x) * 0.025;
        dot.tail.y += (dot.y - dot.tail.y) * 0.025;
        if (Math.hypot(dot.x - dot.tail.x, dot.y - dot.tail.y) < dot.r) dot.tail = null;
      }
      dot.red += ((dot.loop ? 1 : 0) - dot.red) * 0.06;
      dot.r += ((dot.alive ? 0.3 + Math.sqrt(dot.lines) / 15 : 0) - dot.r) * 0.1; // the area shows the number of lines
    }
    for (const { files, x, y, r } of shown) {
      for (const dot of files) {
        // Quickly to a new folder, but gently once inside, or the dots would be squeezed together.
        const pull = Math.hypot(x - dot.x, y - dot.y) > r ? 0.05 : 0.006;
        dot.x += (x - dot.x) * pull;
        dot.y += (y - dot.y) * pull;
      }
      files.sort((a, b) => a.x - b.x); // then only the next few can touch
      const biggest = Math.max(...files.map((dot) => dot.r));
      for (let round = 0; round < 2; round++) for (let i = 0; i < files.length; i++)
        for (let j = i + 1; j < files.length; j++) {
          const a = files[i], b = files[j], reach = a.r + b.r + GAP, dx = b.x - a.x, dy = b.y - a.y;
          if (dx > a.r + biggest + 2 * GAP) break;
          const square = dx * dx + dy * dy;
          if (square >= reach * reach) continue;
          const distance = Math.sqrt(square) || 0.01, push = ((reach - distance) * 0.45) / distance;
          const share = (b.r * b.r) / (a.r * a.r + b.r * b.r + 0.001);
          a.x -= dx * push * share;
          a.y -= dy * push * share;
          b.x += dx * push * (1 - share);
          b.y += dy * push * (1 - share);
        }
    }
  };
  return map;
}

function setup(figure) {
  const make = (tag, className) => Object.assign(document.createElement(tag), { className });
  const head = make("div", "arch-head"), controls = make("div", "arch-controls");
  const date = make("span", "arch-date"), counts = make("span", "arch-counts"), inLoops = make("span", "arch-counts arch-looped");
  const stage = make("div", "arch-stage"), moment = make("div", "arch-moment"), history = make("div", "arch-history");
  const canvas = document.createElement("canvas"), button = document.createElement("button");
  const timeline = make("div", "arch-slider"), slider = document.createElement("input"), months = make("div", "arch-months");
  const context = canvas.getContext("2d");
  button.type = "button";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", figure.dataset.label);
  head.append(date, counts, inLoops);
  stage.append(canvas, moment);
  moment.setAttribute("aria-hidden", "true");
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
  const most = Math.max(...looped), area = document.createElement("div"), label = document.createElement("span");
  const points = looped.map((count, day) => `${(day / DAYS) * 100}% ${100 - (count / most) * 100}%`);
  area.style.clipPath = `polygon(0% 100%, ${points.join(", ")}, 100% 100%)`;
  label.textContent = "Files in import loops";
  history.append(area, label);
  history.setAttribute("aria-hidden", "true");
  timeline.append(history, slider, months);
  controls.append(button, timeline);
  figure.prepend(head, stage, controls);

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let map, playing = false, started = false, visible = false, rest = 0, last = 0, frame = 0, pointer = null;
  let resume = false, awake = 0; // awake: until when to keep drawing, so that everything gets to its place
  const aspect = () => canvas.clientWidth / canvas.clientHeight || 1.5;
  const settleStillFrame = () => {
    for (let i = 0; i < 300; i++) map.settle(aspect());
  };

  const restart = (day = 0) => {
    map = createMap();
    map.advance(0);
    for (let i = 0; i < 400; i++) map.settle(aspect());
    // Jumping ahead still goes through the days in between, so it ends up looking the same.
    for (let d = 0; d < day; d += PACE / 60) {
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
    const away = ({ x, y }) => Math.hypot(X(x) - pointer[0], Y(y) - pointer[1]);
    const hovered = pointer && shown.find((folder) => away(folder) < folder.r * zoom);
    const hoveredDot = hovered && hovered.files.find((dot) => away(dot) < dot.r * zoom + 2);
    context.fillStyle = "#438acb";
    context.globalAlpha = 0.1;
    for (const folder of shown) {
      if (folder.index === LOOSE) continue; // these files aren't in a folder, so they don't get a circle
      context.beginPath();
      context.arc(X(folder.x), Y(folder.y), folder.r * zoom, 0, 7);
      context.fill();
    }
    // Imports between folders: the more there are, the thicker the line.
    const between = new Map();
    for (const { from, to } of map.links) {
      const a = map.dots[from].folder, b = map.dots[to].folder;
      if (a === b) continue;
      const key = Math.min(a.index, b.index) * 1000 + Math.max(a.index, b.index);
      between.set(key, (between.get(key) ?? 0) + 1);
    }
    // Lines between files first go towards the middle of their folder, so the ones between the same folders run together.
    const line = (a, b) => {
      const from = a.folder, to = b.folder, bend = from === to ? 0 : 0.8;
      context.beginPath();
      context.moveTo(X(a.x), Y(a.y));
      context.bezierCurveTo(
        X(a.x + (from.x * 0.75 + to.x * 0.25 - a.x) * bend), Y(a.y + (from.y * 0.75 + to.y * 0.25 - a.y) * bend),
        X(b.x + (to.x * 0.75 + from.x * 0.25 - b.x) * bend), Y(b.y + (to.y * 0.75 + from.y * 0.25 - b.y) * bend),
        X(b.x), Y(b.y),
      );
      context.stroke();
    };
    const hoveredFolder = hovered && !hoveredDot && hovered.index !== LOOSE ? hovered : null;
    for (const [key, count] of between) {
      const a = map.folders[Math.floor(key / 1000)], b = map.folders[key % 1000], picked = a === hoveredFolder || b === hoveredFolder;
      context.strokeStyle = picked ? text : "#438acb";
      context.globalAlpha = picked ? 0.5 : hovered ? 0.08 : 0.22;
      context.lineWidth = Math.min(Math.sqrt(count) * 0.45, 8);
      context.beginPath();
      context.moveTo(X(a.x), Y(a.y));
      context.quadraticCurveTo(X((a.x + b.x) / 2 + (b.y - a.y) * 0.12), Y((a.y + b.y) / 2 - (b.x - a.x) * 0.12), X(b.x), Y(b.y));
      context.stroke();
    }

    for (const dot of map.dots) {
      if (dot.r < 0.05 || dot.heat < 0.03) continue;
      context.globalAlpha = dot.heat * 0.45;
      context.beginPath();
      context.arc(X(dot.x), Y(dot.y), (dot.r + 1.3 * dot.heat) * zoom, 0, 7);
      context.fill();
    }
    context.lineCap = "round";
    for (const { x, y, r, tail, alive } of map.dots) {
      if (!tail || !alive) continue;
      const fade = context.createLinearGradient(X(tail.x), Y(tail.y), X(x), Y(y));
      fade.addColorStop(0, "transparent");
      fade.addColorStop(1, text);
      context.globalAlpha = 0.55;
      context.strokeStyle = fade;
      context.lineWidth = Math.max(r * zoom * 0.7, 1.5);
      context.beginPath();
      context.moveTo(X(tail.x), Y(tail.y));
      context.lineTo(X(x), Y(y));
      context.stroke();
    }
    for (const color of ["#438acb", accent]) {
      context.fillStyle = color;
      for (const dot of map.dots) {
        if (dot.r < 0.05 || (color === accent && dot.red < 0.03)) continue;
        // Files fade when they haven't changed for a while.
        context.globalAlpha = color === accent ? dot.red : 0.4 + 0.55 * Math.exp((dot.changed - map.day) / 30);
        context.beginPath();
        context.arc(X(dot.x), Y(dot.y), dot.r * zoom, 0, 7);
        context.fill();
      }
    }
    context.strokeStyle = accent;
    context.lineWidth = 1;
    for (const { from, to } of map.links) {
      const a = map.dots[from], b = map.dots[to], red = Math.min(a.red, b.red);
      if (red < 0.03) continue;
      context.globalAlpha = red * (hovered ? 0.1 : 0.4);
      line(a, b);
    }
    if (hoveredDot) {
      context.strokeStyle = text;
      context.globalAlpha = 0.6;
      for (const { from, to } of map.links)
        if (map.dots[from] === hoveredDot || map.dots[to] === hoveredDot) line(map.dots[from], map.dots[to]);
    }

    context.globalAlpha = 1;
    context.font = `600 ${width < 480 ? 11 : 13}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = 4;
    context.strokeStyle = surface;
    context.fillStyle = text;
    const write = (label, x, y) => {
      const maxWidth = width - 8;
      const half = Math.min(context.measureText(label).width, maxWidth) / 2 + 4;
      const center = Math.min(Math.max(x, half), width - half);
      context.strokeText(label, center, y, maxWidth);
      context.fillText(label, center, y, maxWidth);
    };
    for (const folder of shown) {
      const label = name(folder.index);
      if (hovered || folder.r * zoom < 20 || context.measureText(label).width > folder.r * zoom * 1.8) continue;
      write(label, X(folder.x), Y(folder.y));
    }
    const amount = (number, what) => `${number.toLocaleString("en-US")} ${what}${number === 1 ? "" : "s"}`;
    if (hoveredDot) {
      const id = map.dots.indexOf(hoveredDot);
      const { 0: lastPath, 6: renames } = FILES[id];
      const path = renames?.find(([day]) => during(day, id) > map.day)?.[1] ?? lastPath;
      const uses = map.links.filter((link) => link.from === id).length, used = map.links.filter((link) => link.to === id).length;
      const top = Math.max(Y(hoveredDot.y) - hoveredDot.r * zoom - 30, 12);
      write(`${path}: ${amount(hoveredDot.lines, "line")}`, X(hoveredDot.x), top);
      write(`imports ${uses}, imported by ${used}`, X(hoveredDot.x), top + 17);
    } else if (hovered) {
      const uses = new Set(), used = new Set();
      for (const link of map.links) {
        const a = map.dots[link.from].folder, b = map.dots[link.to].folder;
        if (a === hovered && b !== hovered) uses.add(b);
        if (b === hovered && a !== hovered) used.add(a);
      }
      write(`${name(hovered.index)}: ${amount(hovered.files.length, "file")}`, X(hovered.x), Y(hovered.y) - 9);
      write(`imports from ${amount(uses.size, "folder")}, imported by ${used.size}`, X(hovered.x), Y(hovered.y) + 9);
    }

    date.textContent = dateOf(map.day).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
    slider.value = map.day;
    slider.setAttribute("aria-valuetext", date.textContent);
    history.style.setProperty("--at", `${(map.day / DAYS) * 100}%`);
    const now = (map.day < DAYS || performance.now() < awake) && MOMENTS.find(
      ({ from, until }) => map.day >= from && map.day < until + PACE,
    );
    if (now) moment.textContent = now.text;
    moment.classList.toggle("on", Boolean(now));
    const files = map.dots.filter((dot) => dot.alive);
    const lines = files.reduce((sum, dot) => sum + dot.lines, 0);
    counts.textContent = `${amount(files.length, "file")}, ${amount(Math.round(lines / 1000) * 1000, "line")}`;
    inLoops.textContent = `${amount(files.filter((dot) => dot.loop).length, "file")} in import loops`;
    button.textContent = playing ? "Pause" : map.day >= DAYS ? "Replay" : "Play";
  };

  const step = (now) => {
    frame = 0;
    rest += Math.min((now - last) / 1000, 0.1);
    last = now;
    for (; rest >= TICK; rest -= TICK) {
      const slow = MOMENTS.some(({ from, until }) => map.day >= from && map.day < until);
      if (playing) map.advance(map.day + (slow ? SLOW : PACE) * TICK);
      map.settle(aspect());
    }
    if (playing) awake = now + 4000;
    if (map.day >= DAYS) playing = false;
    draw();
    if (now < awake && visible) frame = requestAnimationFrame(step); // not request(), or the time it took to draw would be lost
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
    if (still) settleStillFrame();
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
  const point = (event) => {
    pointer = [event.offsetX, event.offsetY];
    draw();
  };
  canvas.addEventListener("pointermove", point);
  canvas.addEventListener("pointerdown", point);
  canvas.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "touch") return; // after a tap, the names stay until the next tap
    pointer = null;
    draw();
  });
  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true });

  restart(still ? DAYS : 0);
  if (still) {
    settleStillFrame();
    started = true;
  }
  draw();
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (entry.intersectionRatio > 0.5 && !started) started = playing = true;
    if (visible) request();
  }, { threshold: [0, 0.55] }).observe(canvas);
}

document.querySelectorAll(".arch").forEach(setup);

// Tooltips: tell each tooltip how much room it has before the right edge of the screen, so the CSS can shift it
// left instead of letting it run off screen. Hidden tooltips are laid out too, so all of them are placed up front,
// which also keeps a tooltip from sliding sideways the first time it fades in.
const margin = 8;

function place(tip) {
  const room = document.documentElement.clientWidth - margin - tip.getClientRects()[0].left;
  tip.style.setProperty("--tip-room", `${room}px`);
}

function placeAll() {
  for (const tip of document.querySelectorAll(".hover-tip")) place(tip);
}

placeAll();
addEventListener("load", placeAll); // web fonts can reflow the text after the first pass
addEventListener("resize", placeAll);

// Taps: a tap toggles its tooltip, and a tap anywhere else closes it. Phones never fire click on plain text, so the
// outside tap is caught with pointerdown on the whole page; it runs before the tapped tooltip's own click.
let open = null;

function close() {
  open?.classList.remove("is-open");
  open = null;
}

for (const tip of document.querySelectorAll(".hover-tip")) {
  tip.addEventListener("click", () => {
    if (tip === open) return close();
    open = tip;
    tip.classList.add("is-open");
  });
}
addEventListener("pointerdown", (event) => {
  if (!open?.contains(event.target)) close();
});
addEventListener("keydown", (event) => {
  if (event.key === "Escape") close();
});

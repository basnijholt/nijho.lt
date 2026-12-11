// Keep both toggles on the first row, independent of the full-width drawers below.
const bar = document.querySelector("[data-post-bar]");
if (bar) {
  const pills = document.createElement("div");
  pills.className = "post-bar-pills";
  const items = [...bar.children].map((details) => {
    const [summary, drawer] = details.children;
    const kind = details.classList.contains("post-bar-tldr") ? "post-bar-tldr" : "post-bar-toc";
    const button = document.createElement("button");
    button.type = "button";
    button.className = `post-bar-pill ${kind}`;
    button.append(...summary.childNodes);
    drawer.id = `${kind}-drawer`;
    drawer.classList.add(kind);
    drawer.hidden = !details.open;
    button.setAttribute("aria-controls", drawer.id);
    button.setAttribute("aria-expanded", String(details.open));
    pills.append(button);
    return { button, drawer };
  });
  bar.replaceChildren(pills, ...items.map(({ drawer }) => drawer));

  function show(panel) {
    for (const { button, drawer } of items) {
      drawer.hidden = drawer !== panel;
      button.setAttribute("aria-expanded", String(!drawer.hidden));
    }
  }

  for (const { button, drawer } of items) {
    button.addEventListener("click", () => show(drawer.hidden ? drawer : null));
  }
  bar.querySelector(".post-bar-toc-drawer")?.addEventListener("click", (event) => {
    if (event.target.closest("a")) show(null);
  });
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const active = items.find(({ drawer }) => !drawer.hidden);
    if (!active) return;
    if (active.drawer.contains(document.activeElement)) active.button.focus();
    show(null);
  });
}

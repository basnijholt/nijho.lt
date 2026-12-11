// Keep both toggles on the first row, independent of the full-width drawers below.
const bar = document.querySelector("[data-post-bar]");
if (bar) {
  function setOpen(button, drawer, open) {
    if (open) drawer.removeAttribute("hidden");
    else drawer.setAttribute("hidden", drawer.classList.contains("post-bar-tldr") ? "until-found" : "");
    button.setAttribute("aria-expanded", String(open));
  }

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
    button.setAttribute("aria-controls", drawer.id);
    setOpen(button, drawer, details.open);
    pills.append(button);
    return { button, drawer };
  });
  bar.replaceChildren(pills, ...items.map(({ drawer }) => drawer));

  function show(panel) {
    for (const { button, drawer } of items) {
      setOpen(button, drawer, drawer === panel);
    }
  }

  for (const { button, drawer } of items) {
    button.addEventListener("click", () => show(drawer.hasAttribute("hidden") ? drawer : null));
  }
  bar.querySelector(".post-bar-tldr-drawer")?.addEventListener("beforematch", (event) => show(event.currentTarget));
  bar.querySelector(".post-bar-toc-drawer")?.addEventListener("click", (event) => {
    if (event.target.closest("a")) show(null);
  });
  bar.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    const active = items.find(({ drawer }) => !drawer.hasAttribute("hidden"));
    if (!active) return;
    event.preventDefault();
    if (active.drawer.contains(document.activeElement)) active.button.focus();
    show(null);
  });
}

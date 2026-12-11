// Reveal more homepage posts in batches while keeping the archive link available.
const more = document.querySelector("[data-blog-more]");
if (more) {
  const step = Number(more.dataset.step) || 10;
  const button = more.querySelector("[data-blog-more-btn]");
  const list = document.getElementById(button.getAttribute("aria-controls"));
  const template = document.querySelector("template[data-blog-more-items]");
  const label = button.querySelector("span");
  const status = more.querySelector("[data-blog-more-status]");
  const total = list.children.length + template.content.children.length;

  button.addEventListener("click", () => {
    const batch = Array.from(template.content.children).slice(0, step);
    const hadFocus = document.activeElement === button;
    list.append(...batch);
    const remaining = template.content.children.length;
    if (remaining > 0) {
      label.textContent = `Show ${Math.min(step, remaining)} more`;
      status.textContent = `Showing ${list.children.length} of ${total} blog posts`;
    } else {
      button.hidden = true;
      template.remove();
      status.textContent = `Showing all ${total} blog posts`;
      if (hadFocus) batch[0].querySelector(".blog-title a")?.focus();
    }
  });
}

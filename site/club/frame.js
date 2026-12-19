// The business page: pick a sample company and the embedded view switches to it.
const frame = document.getElementById("biz"), full = document.getElementById("full");
const chips = [...document.querySelectorAll("[data-frame-src]")];
chips.forEach((c) => c.addEventListener("click", () => {
  chips.forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
  frame.src = c.dataset.frameSrc;
  if (full) full.href = c.dataset.frameSrc;
}));

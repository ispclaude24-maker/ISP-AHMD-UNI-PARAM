// The black site's behaviour: the hero drawing, scroll reveals, the figures counting up, the six explanations.
// Everything is visible without this script; it only adds motion.
const css = getComputedStyle(document.documentElement);
const token = (n) => css.getPropertyValue(n).trim();
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

document.documentElement.classList.add("js");

// bar gets a backdrop once the page moves
const bar = document.querySelector(".bar");
const onScroll = () => bar && bar.classList.toggle("is-scrolled", scrollY > 24);
addEventListener("scroll", onScroll, { passive: true }); onScroll();

// reveals
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); seen.unobserve(e.target); if (e.target.matches(".gap")) countUp(e.target); }
}, { threshold: 0.25 });
document.querySelectorAll("[data-reveal], .gap").forEach((el) => (reduced ? (el.classList.add("is-in"), el.matches(".gap") && countUp(el, true)) : seen.observe(el)));

// the two figures: claimed and backed, from the sample run
function countUp(root, instant) {
  root.querySelectorAll("[data-count]").forEach((el) => {
    const to = Number(el.dataset.count), fmt = (n) => "Rs " + Math.round(n).toLocaleString("en-IN");
    if (instant) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), dur = 1300;
    const step = (now) => { const k = Math.min((now - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

// the six explanations: one open at a time
const buttons = [...document.querySelectorAll(".six button")];
buttons.forEach((b) => b.addEventListener("click", () => {
  const open = b.getAttribute("aria-expanded") === "true";
  buttons.forEach((x) => x.setAttribute("aria-expanded", "false"));
  b.setAttribute("aria-expanded", String(!open));
}));
buttons[0]?.setAttribute("aria-expanded", "true");

// the hero: six months of one sample borrower. Outline: credit claimed. Brass: what GSTR-2B backs.
const canvas = document.getElementById("stage");
if (canvas) {
  const ctx = canvas.getContext("2d");
  const claimed = [405, 418, 520, 640, 730, 855], backed = [398, 410, 425, 432, 438, 441];
  const max = Math.max(...claimed);
  let w = 0, h = 0, dpr = 1, grow = reduced ? 1 : 0, mx = 0, raf = 0, visible = true;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(performance.now());
  };
  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    const floor = h * 0.84, maxH = h * 0.34, n = claimed.length;
    const span = Math.min(w * 0.86, 1100), gap = span / n, bw = Math.min(gap * 0.46, 74);
    const x0 = (w - span) / 2 + gap / 2 + mx * 14;
    const brass = token("--brass"), ink = token("--ink"), line2 = token("--line-2");
    // floor line
    ctx.strokeStyle = line2; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(w * 0.04, floor); ctx.lineTo(w * 0.96, floor); ctx.stroke();
    for (let i = 0; i < n; i++) {
      const ease = Math.max(0, Math.min(1, grow * 1.4 - i * 0.08)), e = 1 - Math.pow(1 - ease, 3);
      const breathe = reduced ? 0 : Math.sin(now / 1800 + i * 0.9) * 0.012;
      const hc = (claimed[i] / max) * maxH * e * (1 + breathe), hb = (backed[i] / max) * maxH * e * (1 + breathe);
      const x = x0 + i * gap - bw / 2;
      // reflection
      ctx.save(); ctx.globalAlpha = 0.16;
      const rg = ctx.createLinearGradient(0, floor, 0, floor + hb * 0.55); rg.addColorStop(0, brass); rg.addColorStop(1, "transparent");
      ctx.fillStyle = rg; ctx.fillRect(x, floor + 2, bw, hb * 0.55); ctx.restore();
      // backed: brass block
      const g = ctx.createLinearGradient(0, floor - hb, 0, floor); g.addColorStop(0, brass); g.addColorStop(1, token("--brass-deep"));
      ctx.fillStyle = g; ctx.fillRect(x, floor - hb, bw, hb);
      // claimed: outline over it
      ctx.strokeStyle = ink; ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.strokeRect(x - 5 + 0.5, floor - hc + 0.5, bw + 10, hc);
      ctx.globalAlpha = 1;
    }
  }
  const frame = (now) => {
    raf = visible ? requestAnimationFrame(frame) : 0;
    if (grow < 1) grow = Math.min(1, grow + 0.012);
    draw(now);
  };
  new ResizeObserver(resize).observe(canvas); resize();
  if (!reduced) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(frame); }).observe(canvas);
    addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth - 0.5; }, { passive: true });
    raf = requestAnimationFrame(frame);
  }
}

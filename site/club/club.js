// The black site's behaviour: the hero drawing, scroll reveals, the figures counting up, the six explanations.
// Everything is visible without this script; it only adds motion.
const css = getComputedStyle(document.documentElement);
const token = (n) => css.getPropertyValue(n).trim();
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

document.documentElement.classList.add("js");

// the bar gets a backdrop once the page moves; a brass hairline shows how far down you are
const bar = document.querySelector(".bar");
const progress = document.getElementById("progress");
const onScroll = () => {
  bar && bar.classList.toggle("is-scrolled", scrollY > 24);
  if (progress) progress.style.transform = `scaleX(${Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight))})`;
};
addEventListener("scroll", onScroll, { passive: true }); onScroll();

// reveals: single blocks fade up, lists arrive one item after another
document.querySelectorAll("[data-stagger]").forEach((g) => [...g.children].forEach((c, i) => c.style.setProperty("--i", i)));
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); seen.unobserve(e.target); if (e.target.matches(".gap")) countUp(e.target); }
}, { threshold: 0.2 });
document.querySelectorAll("[data-reveal], [data-stagger], .gap").forEach((el) => (reduced ? (el.classList.add("is-in"), el.matches(".gap") && countUp(el, true)) : seen.observe(el)));

// the two figures: claimed and backed, from the sample run
function countUp(root, instant) {
  root.querySelectorAll("[data-count]").forEach((el) => {
    const to = Number(el.dataset.count), fmt = (n) => "Rs " + Math.round(n).toLocaleString("en-IN");
    if (instant) { el.textContent = fmt(to); return; }
    const t0 = performance.now(), dur = 1500;
    const step = (now) => { const k = Math.min((now - t0) / dur, 1), e = 1 - Math.pow(1 - k, 4); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(step); };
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
// Red hatching between them is the part nobody can vouch for.
const canvas = document.getElementById("stage");
if (canvas) {
  const hero = canvas.closest(".hero"), cta = hero.querySelector(".actions");
  const ctx = canvas.getContext("2d");
  const months = ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
  const claimed = [405, 418, 520, 640, 730, 855], backed = [398, 410, 425, 432, 438, 441];
  const max = Math.max(...claimed);
  let w = 0, h = 0, dpr = 1, grow = reduced ? 1 : 0, mx = 0, raf = 0, visible = true, hatch = null;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = document.createElement("canvas"); t.width = t.height = 8;
    const x = t.getContext("2d"); x.strokeStyle = token("--alert"); x.globalAlpha = 0.85; x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(-2, 10); x.lineTo(10, -2); x.moveTo(-2, 6); x.lineTo(6, -2); x.moveTo(2, 10); x.lineTo(10, 2); x.stroke();
    hatch = ctx.createPattern(t, "repeat");
    draw(performance.now());
  };
  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    const brass = token("--brass"), brassHi = token("--brass-hi"), brassDeep = token("--brass-deep"), ink = token("--ink"), line2 = token("--line-2"), ink2 = token("--ink-2"), alert = token("--alert");
    // the drawing lives below the buttons, never behind them
    const floor = h - 118, top = cta.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top + 40;
    const maxH = Math.max(86, floor - top - 30), n = claimed.length;
    const span = Math.min(w * 0.88, 1180), gap = span / n, bw = Math.min(gap * 0.5, 84);
    const x0 = (w - span) / 2 + gap / 2 + mx * 16;
    // floor
    const fl = ctx.createLinearGradient(w * 0.04, 0, w * 0.96, 0); fl.addColorStop(0, "transparent"); fl.addColorStop(0.5, line2); fl.addColorStop(1, "transparent");
    ctx.strokeStyle = fl; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(w * 0.04, floor + 0.5); ctx.lineTo(w * 0.96, floor + 0.5); ctx.stroke();
    ctx.font = `400 13px ${token("--font-body")}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (let i = 0; i < n; i++) {
      const ease = Math.max(0, Math.min(1, grow * 1.5 - i * 0.1)), e = 1 - Math.pow(1 - ease, 4);
      const breathe = reduced ? 0 : Math.sin(now / 1900 + i * 0.9) * 0.01;
      const hc = (claimed[i] / max) * maxH * e * (1 + breathe), hb = (backed[i] / max) * maxH * e * (1 + breathe);
      const x = x0 + i * gap - bw / 2, last = i === n - 1;
      // reflection of the backed block
      ctx.save(); ctx.globalAlpha = 0.2;
      const rg = ctx.createLinearGradient(0, floor, 0, floor + Math.min(hb * 0.5, 60)); rg.addColorStop(0, brass); rg.addColorStop(1, "transparent");
      ctx.fillStyle = rg; ctx.fillRect(x, floor + 2, bw, Math.min(hb * 0.5, 60)); ctx.restore();
      // the unbacked part: red hatching between brass and outline
      if (hc > hb + 1) { ctx.save(); ctx.globalAlpha = 0.5 + (last ? 0.25 : 0); ctx.fillStyle = hatch; ctx.fillRect(x, floor - hc, bw, hc - hb); ctx.restore(); }
      // backed: lit brass block with a glow
      const g = ctx.createLinearGradient(0, floor - hb, 0, floor); g.addColorStop(0, brassHi); g.addColorStop(0.3, brass); g.addColorStop(1, brassDeep);
      ctx.save(); ctx.shadowColor = brass; ctx.shadowBlur = last ? 38 : 22; ctx.fillStyle = g; ctx.fillRect(x, floor - hb, bw, hb); ctx.restore();
      ctx.fillStyle = brassHi; ctx.globalAlpha = 0.9; ctx.fillRect(x, floor - hb, bw, 1.5); ctx.globalAlpha = 1;
      // claimed: thin outline over it
      ctx.strokeStyle = ink; ctx.globalAlpha = last ? 0.9 : 0.5; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, floor - hc + 0.5, bw - 1, hc); ctx.globalAlpha = 1;
      // month
      ctx.fillStyle = ink2; ctx.globalAlpha = ease; ctx.fillText(months[i], x + bw / 2, floor + 16); ctx.globalAlpha = 1;
      // the callout on the last month
      if (last && ease > 0.95) {
        ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillStyle = alert; ctx.shadowColor = alert; ctx.shadowBlur = 22;
        ctx.font = `800 ${Math.round(Math.min(34, w * 0.045))}px ${token("--font-display")}`; ctx.fillText("+94%", x + bw / 2, floor - hc - 10); ctx.restore();
      }
    }
  }
  const frame = (now) => {
    raf = visible ? requestAnimationFrame(frame) : 0;
    if (grow < 1) grow = Math.min(1, grow + 0.009);
    draw(now);
  };
  new ResizeObserver(resize).observe(canvas); resize();
  if (document.fonts?.ready) document.fonts.ready.then(() => draw(performance.now()));
  if (!reduced) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(frame); }).observe(canvas);
    addEventListener("pointermove", (e) => {
      mx = e.clientX / innerWidth - 0.5;
      hero.style.setProperty("--mx", `${(e.clientX / innerWidth) * 100}%`);
      hero.style.setProperty("--my", `${Math.min(70, (e.clientY / innerHeight) * 100)}%`);
    }, { passive: true });
    raf = requestAnimationFrame(frame);
  }
}

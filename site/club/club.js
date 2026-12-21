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

// headings arrive word by word, each rising out of a mask
if (!reduced) document.querySelectorAll(".scene h2.display, .close h2").forEach((h) => {
  const words = h.textContent.trim().split(/\s+/); h.textContent = "";
  words.forEach((t, i) => { const w = document.createElement("span"), s = document.createElement("span"); w.className = "w"; s.textContent = t; s.style.setProperty("--wi", i); w.append(s); h.append(w, i < words.length - 1 ? " " : ""); });
});

// reveals: single blocks fade up, lists arrive one item after another
document.querySelectorAll("[data-stagger]").forEach((g) => [...g.children].forEach((c, i) => c.style.setProperty("--i", i)));
const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add("is-in"); seen.unobserve(e.target); if (e.target.matches(".gap")) countUp(e.target); }
}, { threshold: 0.2 });
document.querySelectorAll("[data-reveal], [data-stagger], .gap").forEach((el) => (reduced ? (el.classList.add("is-in"), el.matches(".gap") && countUp(el, true)) : seen.observe(el)));

// the two figures: claimed and backed, from the sample run
function countUp(root, instant) {
  root.parentElement?.querySelectorAll("[data-pct]").forEach((el) => {
    const to = Number(el.dataset.pct);
    if (instant) { el.textContent = to; return; }
    const t0 = performance.now() + 500, step = (now) => { const k = Math.max(0, Math.min((now - t0) / 1400, 1)); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 4))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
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
  // Six prisms in a turning, lit space: pointer and scroll move the camera, never the data.
  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    const brass = token("--brass"), brassHi = token("--brass-hi"), brassDeep = token("--brass-deep"), ink = token("--ink"), line2 = token("--line-2"), ink2 = token("--ink-2"), alert = token("--alert");
    // the drawing lives below the buttons, never behind them
    const floor = h - 158, top = cta.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top + 40;
    const maxH = Math.max(86, floor - top - 30), n = claimed.length;
    const span = Math.min(w * 0.8, 1040), gap = span / n, bw = Math.min(gap * 0.44, 74);
    const intro = reduced ? 1 : 1 - Math.pow(1 - Math.min(1, grow * 1.15), 3);
    const sway = reduced ? 0 : Math.sin(now / 3800) * 0.05;
    const yaw = 0.52 + mx * 0.5 + (1 - intro) * 0.75 + sway;
    const pitch = 0.36 - Math.min(scrollY, 600) / 600 * 0.14;
    const ca = Math.cos(yaw), sa = Math.sin(yaw), cx = w / 2;
    const P = (x, y, z) => { const X = x * ca + z * sa, Z = -x * sa + z * ca, k = 1 + Z * 0.00035; return [cx + X * k, floor + Z * pitch * k - y * k]; };
    const prism = (px, y0, y1, ww) => {
      const x0 = px - ww / 2, x1 = px + ww / 2, z0 = -ww / 2, z1 = ww / 2, f = [];
      const quad = (id, nx, nz, pts) => { if (id === "top" || -nx * sa + nz * ca > 0) f.push({ id, pts: pts.map((p) => P(...p)) }); };
      quad("front", 0, 1, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
      quad("left", -1, 0, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
      quad("right", 1, 0, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]);
      quad("top", 0, 0, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]);
      return f;
    };
    const path = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };
    // floor: a quiet grid in the same perspective
    ctx.save(); ctx.strokeStyle = line2; ctx.lineWidth = 1;
    for (let j = -3; j <= 3; j++) { const a = P(-span / 2 - 50, 0, j * 70), b = P(span / 2 + 50, 0, j * 70); ctx.globalAlpha = 0.34 - Math.abs(j) * 0.07; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    for (let i = 0; i <= n; i++) { const x = (i - n / 2) * gap, a = P(x, 0, -210), b = P(x, 0, 210); ctx.globalAlpha = 0.2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    ctx.restore();
    ctx.font = `400 13px ${token("--font-body")}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
    const order = [...Array(n).keys()].sort((p, q) => (-(p - (n - 1) / 2) * gap * sa) - (-(q - (n - 1) / 2) * gap * sa));
    for (const i of order) {
      const ease = Math.max(0, Math.min(1, grow * 1.5 - i * 0.1)), e = 1 - Math.pow(1 - ease, 4);
      const breathe = reduced ? 0 : Math.sin(now / 1900 + i * 0.9) * 0.01;
      const hc = (claimed[i] / max) * maxH * e * (1 + breathe), hb = (backed[i] / max) * maxH * e * (1 + breathe);
      const px = (i - (n - 1) / 2) * gap, last = i === n - 1;
      // pool of light under each block
      const [gx, gy] = P(px, 0, 0); ctx.save(); ctx.translate(gx, gy); ctx.scale(1, 0.32);
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, bw * 1.5); pool.addColorStop(0, brass); pool.addColorStop(1, "transparent");
      ctx.globalAlpha = (last ? 0.3 : 0.18) * ease; ctx.fillStyle = pool; ctx.beginPath(); ctx.arc(0, 0, bw * 1.5, 0, 7); ctx.fill(); ctx.restore();
      // backed: lit brass block, front brightest, sides falling into shade
      const body = prism(px, 0, hb, bw);
      for (const fc of body) {
        const ys = fc.pts.map((p) => p[1]), yt = Math.min(...ys), yb = Math.max(...ys);
        ctx.save();
        if (fc.id === "front") { const g = ctx.createLinearGradient(0, yt, 0, yb); g.addColorStop(0, brassHi); g.addColorStop(0.3, brass); g.addColorStop(1, brassDeep); ctx.fillStyle = g; ctx.shadowColor = brass; ctx.shadowBlur = last ? 34 : 18; }
        else if (fc.id === "top") ctx.fillStyle = brassHi;
        else if (fc.id === "left") { const g = ctx.createLinearGradient(0, yt, 0, yb); g.addColorStop(0, brass); g.addColorStop(1, brassDeep); ctx.fillStyle = g; }
        else ctx.fillStyle = brassDeep;
        path(fc.pts); ctx.fill(); ctx.restore();
      }
      // the unbacked part: red hatching on the face the viewer sees, tinted sides
      if (hc > hb + 1) for (const fc of prism(px, hb, hc, bw)) {
        ctx.save(); path(fc.pts);
        if (fc.id === "front") { ctx.globalAlpha = 0.14 + (last ? 0.08 : 0); ctx.fillStyle = alert; ctx.fill(); ctx.globalAlpha = 0.5 + (last ? 0.25 : 0); ctx.fillStyle = hatch; ctx.fill(); }
        else { ctx.globalAlpha = fc.id === "top" ? 0.32 : 0.2; ctx.fillStyle = alert; ctx.fill(); }
        ctx.restore();
      }
      // claimed: thin outline over the whole prism
      ctx.save(); ctx.strokeStyle = ink; ctx.globalAlpha = last ? 0.9 : 0.5; ctx.lineWidth = 1; ctx.lineJoin = "round";
      for (const fc of prism(px, 0, hc, bw)) { path(fc.pts); ctx.stroke(); }
      ctx.restore();
      // month, on the floor in front of its block
      const [mxp, myp] = P(px, 0, bw / 2 + 14); ctx.fillStyle = ink2; ctx.globalAlpha = ease; ctx.fillText(months[i], mxp, myp); ctx.globalAlpha = 1;
      // the callout on the last month
      if (last && ease > 0.95) {
        const [tx, ty] = P(px, hc, 0);
        ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillStyle = alert; ctx.shadowColor = alert; ctx.shadowBlur = 22;
        ctx.font = `800 ${Math.round(Math.min(34, w * 0.045))}px ${token("--font-display")}`; ctx.fillText("+94%", tx, ty - 14); ctx.restore();
      }
    }
  }
  const frame = (now) => {
    raf = visible ? requestAnimationFrame(frame) : 0;
    if (grow < 1) grow = Math.min(1, grow + 0.0065);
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

// depth on the cards: the card tilts toward the pointer inside a still frame, so its edge never slides out from under the pointer
if (!reduced && matchMedia("(hover: hover) and (pointer: fine)").matches) {
  document.querySelectorAll(".pair__card").forEach((card) => {
    const wrap = document.createElement("div"); wrap.className = "tiltwrap";
    card.replaceWith(wrap); wrap.append(card);
    wrap.addEventListener("pointermove", (e) => {
      const r = wrap.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--ry", `${((x - 0.5) * 7).toFixed(2)}deg`);
      card.style.setProperty("--rx", `${((0.5 - y) * 6).toFixed(2)}deg`);
      card.style.setProperty("--sx", `${(x * 100).toFixed(1)}%`); card.style.setProperty("--sy", `${(y * 100).toFixed(1)}%`);
    });
    wrap.addEventListener("pointerleave", () => { card.style.setProperty("--rx", "0deg"); card.style.setProperty("--ry", "0deg"); });
  });
  // the gap figure leans back as it leaves the screen
  const gapEl = document.querySelector(".gap");
  if (gapEl) addEventListener("scroll", () => {
    const r = gapEl.getBoundingClientRect(), k = Math.max(-1, Math.min(1, (r.top + r.height / 2 - innerHeight / 2) / innerHeight));
    gapEl.style.setProperty("--lean", `${(k * 7).toFixed(2)}deg`);
  }, { passive: true });
}

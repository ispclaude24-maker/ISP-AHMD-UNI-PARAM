// The black site's behaviour: the hero drawing, scroll reveals, the figures counting up, the six explanations.
// Everything is visible without this script; it only adds motion.
const css = getComputedStyle(document.documentElement);
const token = (n) => css.getPropertyValue(n).trim();
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

document.documentElement.classList.add("js");

// the moving backdrop: a fixed layer behind every page, built from the stuff of GST work.
// Columns of ledger entries (invoice numbers, GSTINs, rupee amounts, matched and unmatched marks) roll past at different depths,
// a "GSTR-2B matched" seal turns, a ruled ledger floor runs toward you and two glows drift, all driven by scrolling.
const backdrop = document.createElement("div");
backdrop.className = "backdrop"; backdrop.setAttribute("aria-hidden", "true");
let seed = 2026; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const digits = (n) => Array.from({ length: n }, () => Math.floor(rnd() * 10)).join("");
const letters = (n) => Array.from({ length: n }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(rnd() * 24)]).join("");
const rupees = () => "₹" + Math.round(800 + rnd() * rnd() * 480000).toLocaleString("en-IN") + ".00";
const gstin = () => pick(["24", "27", "29", "33", "07", "09"]) + letters(5) + digits(4) + letters(1) + "1Z" + pick(["K", "5", "Y", "N", "Q", "G"]);
const inv = () => "INV/26-27/" + digits(4);
const mark = () => { const r = rnd(); return r < 0.62 ? '<b class="ok">✓ matched</b>' : r < 0.84 ? '<b class="warn">• in 2B next month</b>' : '<b class="bad">✗ not in 2B</b>'; };
const kinds = [
  () => `${inv()}   ${rupees().padStart(13)}   ${mark()}`,
  () => `${gstin()}   ${rupees().padStart(13)}`,
  () => `${pick(["CGST 9%", "SGST 9%", "IGST 18%", "CGST 6%", "SGST 6%", "IGST 12%"])}   ${rupees().padStart(12)}`,
  () => `${pick(["HSN 5208", "HSN 3204", "HSN 8708", "HSN 1904", "SAC 9983", "HSN 7318"])}  ${pick(["GSTR-3B", "GSTR-2B", "GSTR-1"])}  ${pick(["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"])}-26`,
  () => `ITC claimed ${rupees().padStart(13)}   backed ${rupees().padStart(13)}`,
  () => `e-way bill ${digits(12)}   ${mark()}`,
];
const roll = (rows) => { const lines = Array.from({ length: rows }, () => pick(kinds)()).join("\n"); return lines + "\n" + lines; };
// columns: left edge, text size, opacity, speed (negative rolls up) — near columns are bigger, fainter and faster
const cols = [[2, 12, 0.12, -0.35], [19, 14, 0.08, 0.55], [38, 11, 0.13, -0.25], [55, 17, 0.06, 0.8], [72, 12, 0.11, -0.45], [86, 13, 0.08, 0.4]];
const ring = "GSTR-2B MATCHED · ITC VERIFIED · GSTIN CHECKED · E-WAY BILL ON FILE · ";
backdrop.innerHTML =
  '<i class="bd__orb bd__orb--a"></i><i class="bd__orb bd__orb--b"></i><i class="bd__orb bd__orb--c"></i><i class="bd__grid"></i>' +
  cols.map(([x, size, o], i) => `<div class="bd__col${i % 2 ? " bd__col--far" : ""}" style="--x:${x}%;--size:${size}px;--o:${o}"><pre class="bd__roll">${roll(46)}</pre></div>`).join("") +
  `<svg class="bd__seal" viewBox="0 0 400 400"><defs><path id="bd-ring" d="M200,200 m-160,0 a160,160 0 1,1 320,0 a160,160 0 1,1 -320,0"/></defs>` +
  `<circle cx="200" cy="200" r="182" class="bd__seal-line"/><circle cx="200" cy="200" r="136" class="bd__seal-line"/><circle cx="200" cy="200" r="128" class="bd__seal-dash"/>` +
  `<text class="bd__seal-text"><textPath href="#bd-ring" textLength="1000">${ring}${ring}</textPath></text>` +
  `<text x="200" y="232" text-anchor="middle" class="bd__seal-rupee">₹</text></svg>`;
document.body.prepend(backdrop);
const rolls = [...backdrop.querySelectorAll(".bd__roll")], halves = [];
addEventListener("resize", () => (halves.length = 0));
const moveBackdrop = () => {
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  backdrop.style.setProperty("--sp", scrollY.toFixed(1));
  backdrop.style.setProperty("--sy", Math.min(1, scrollY / max).toFixed(4));
  backdrop.style.setProperty("--gy", ((scrollY * 0.9) % 60).toFixed(1));
  rolls.forEach((r, i) => {
    const half = halves[i] || (halves[i] = r.scrollHeight / 2) || 1, speed = cols[i][3];
    let y = (scrollY * speed) % half; if (y > 0) y -= half;   // loops seamlessly: the content is written twice
    r.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
  });
};
if (!reduced) {
  let bdRaf = 0;
  addEventListener("scroll", () => { if (!bdRaf) bdRaf = requestAnimationFrame(() => { bdRaf = 0; moveBackdrop(); }); }, { passive: true });
  addEventListener("resize", moveBackdrop);
}
moveBackdrop();

// the bar gets a backdrop once the page moves; a brass hairline shows how far down you are
const bar = document.querySelector(".bar");
const progress = document.getElementById("progress");
const onScroll = () => {
  bar && bar.classList.toggle("is-scrolled", scrollY > 24);
  if (progress) progress.style.transform = `scaleX(${Math.min(1, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight))})`;
};
addEventListener("scroll", onScroll, { passive: true }); onScroll();

// scroll-linked motion: every section gets --p, its distance from the middle of the screen (-1 above, 0 centred, 1 below),
// and the hero gets --hp, how far it has been scrolled away (0 to 1). The CSS turns these into parallax, tilt and scale.
const scrubbed = [...document.querySelectorAll(".hero, .scene, .close")];
let scrubRaf = 0;
const scrub = () => {
  scrubRaf = 0;
  const vh = innerHeight;
  for (const el of scrubbed) {
    const r = el.getBoundingClientRect();
    if (r.bottom < -vh || r.top > vh * 2) continue;
    if (el.matches(".hero")) el.style.setProperty("--hp", Math.max(0, Math.min(1, -r.top / Math.max(1, r.height))).toFixed(3));
    else el.style.setProperty("--p", Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / vh)).toFixed(3));
  }
};
if (!reduced) {
  addEventListener("scroll", () => { if (!scrubRaf) scrubRaf = requestAnimationFrame(scrub); }, { passive: true });
  addEventListener("resize", scrub); scrub();
}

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

// the hero: six months of one sample borrower. Outline: credit claimed. Solid blue: what GSTR-2B backs.
// Magenta hatching between them is the part nobody can vouch for.
const canvas = document.getElementById("stage");
if (canvas) {
  const hero = canvas.closest(".hero"), cta = hero.querySelector(".actions");
  const ctx = canvas.getContext("2d");
  const months = ["Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
  const claimed = [405, 418, 520, 640, 730, 855], backed = [398, 410, 425, 432, 438, 441];
  const max = Math.max(...claimed);
  let w = 0, h = 0, dpr = 1, grow = reduced ? 1 : 0, mx = 0, mxTarget = 0, raf = 0, visible = true, hatch = null;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = document.createElement("canvas"); t.width = t.height = 8;
    const x = t.getContext("2d"); x.strokeStyle = token("--tower-alert"); x.globalAlpha = 0.85; x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(-2, 10); x.lineTo(10, -2); x.moveTo(-2, 6); x.lineTo(6, -2); x.moveTo(2, 10); x.lineTo(10, 2); x.stroke();
    hatch = ctx.createPattern(t, "repeat");
    draw(performance.now());
  };
  // Six prisms in a turning, lit space: pointer and scroll move the camera, never the data.
  function draw(now) {
    ctx.clearRect(0, 0, w, h);
    const brass = token("--tower"), brassHi = token("--tower-hi"), brassDeep = token("--tower-deep"), ink = token("--ink"), line2 = token("--line-2"), ink2 = token("--ink-2"), alert = token("--tower-alert");
    // the drawing lives below the buttons, never behind them
    const floor = h - 140, top = cta.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top + 30;
    const maxH = Math.max(120, floor - top - 26), n = claimed.length;
    const span = Math.min(w * 0.9, 1180), gap = span / n, bw = Math.min(gap * 0.58, 110); // wide, tall blocks: the drawing is the picture
    const intro = reduced ? 1 : 1 - Math.pow(1 - Math.min(1, grow * 1.15), 3);
    const turn = reduced ? 0 : (now / 1000) * (Math.PI * 2 / 28); // a slow, endless turn: one full revolution every 28 seconds
    const spin = reduced ? 0 : Math.min(scrollY, 900) / 900 * 0.9; // the drawing turns as the page scrolls away
    const yaw = 0.52 + mx * 0.5 + (1 - intro) * 0.75 + turn + spin;
    const pitch = 0.36 - Math.min(scrollY, 600) / 600 * 0.14;
    const ca = Math.cos(yaw), sa = Math.sin(yaw), cx = w / 2;
    const P = (x, y, z) => { const X = x * ca + z * sa, Z = -x * sa + z * ca, k = 1 + Z * 0.00035; return [cx + X * k, floor + Z * pitch * k - y * k]; };
    const prism = (px, y0, y1, ww) => {
      const x0 = px - ww / 2, x1 = px + ww / 2, z0 = -ww / 2, z1 = ww / 2, f = [];
      const quad = (id, nx, nz, pts) => { if (id === "top" || -nx * sa + nz * ca > 0) f.push({ id, pts: pts.map((p) => P(...p)) }); };
      quad("front", 0, 1, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
      quad("back", 0, -1, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]); // seen once the drawing has turned past 90 degrees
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
        if (fc.id === "front" || fc.id === "back") { const g = ctx.createLinearGradient(0, yt, 0, yb); g.addColorStop(0, brassHi); g.addColorStop(0.3, brass); g.addColorStop(1, brassDeep); ctx.fillStyle = g; ctx.shadowColor = brass; ctx.shadowBlur = last ? 34 : 18; }
        else if (fc.id === "top") ctx.fillStyle = brassHi;
        else if (fc.id === "left") { const g = ctx.createLinearGradient(0, yt, 0, yb); g.addColorStop(0, brass); g.addColorStop(1, brassDeep); ctx.fillStyle = g; }
        else ctx.fillStyle = brassDeep;
        path(fc.pts); ctx.fill(); ctx.restore();
      }
      // the unbacked part: red hatching on the face the viewer sees, tinted sides
      if (hc > hb + 1) for (const fc of prism(px, hb, hc, bw)) {
        ctx.save(); path(fc.pts);
        if (fc.id === "front" || fc.id === "back") { ctx.globalAlpha = 0.14 + (last ? 0.08 : 0); ctx.fillStyle = alert; ctx.fill(); ctx.globalAlpha = 0.5 + (last ? 0.25 : 0); ctx.fillStyle = hatch; ctx.fill(); }
        else { ctx.globalAlpha = fc.id === "top" ? 0.32 : 0.2; ctx.fillStyle = alert; ctx.fill(); }
        ctx.restore();
      }
      // claimed: thin outline over the whole prism
      ctx.save(); ctx.strokeStyle = ink; ctx.globalAlpha = last ? 0.9 : 0.5; ctx.lineWidth = 1; ctx.lineJoin = "round";
      for (const fc of prism(px, 0, hc, bw)) { path(fc.pts); ctx.stroke(); }
      ctx.restore();
      // month, on the floor in front of its block
      const [mxp, myp] = P(px, 0, bw / 2 + 14); ctx.fillStyle = ink2; ctx.globalAlpha = ease; ctx.fillText(months[i], mxp, myp); ctx.globalAlpha = 1;
      // a callout on every month: how much more was claimed than GSTR-2B backs. The last month is the headline figure.
      if (ease > 0.95) {
        const pct = Math.round((claimed[i] / backed[i] - 1) * 100), small = pct < 10;
        const [tx, ty] = P(px, hc, 0), fade = Math.min(1, (ease - 0.95) / 0.05);
        const size = last ? Math.min(28, Math.max(16, w * 0.032)) : Math.min(16, Math.max(11, w * 0.017));
        ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.globalAlpha = fade * (last ? 1 : 0.9);
        ctx.fillStyle = small ? ink2 : alert; ctx.shadowColor = small ? "transparent" : alert; ctx.shadowBlur = last ? 22 : 10;
        ctx.font = `800 ${Math.round(size)}px ${token("--font-display")}`; ctx.fillText(`+${pct}%`, tx, ty - (last ? 14 : 9)); ctx.restore();
      }
    }
  }
  const frame = (now) => {
    raf = visible ? requestAnimationFrame(frame) : 0;
    if (grow < 1) grow = Math.min(1, grow + 0.0065);
    mx += (mxTarget - mx) * 0.07; // ease the camera toward the pointer instead of snapping to it
    draw(now);
  };
  new ResizeObserver(resize).observe(canvas); resize();
  if (document.fonts?.ready) document.fonts.ready.then(() => draw(performance.now()));
  if (!reduced) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(frame); }).observe(canvas);
    addEventListener("pointermove", (e) => {
      mxTarget = e.clientX / innerWidth - 0.5;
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

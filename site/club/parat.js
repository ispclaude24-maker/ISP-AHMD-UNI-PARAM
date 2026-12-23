// Parat, the mascot, works one sample case from invoice to report, then the next. Both cases are real samples of the run page:
// Kothari Plastics (rated High, Parat turns red) and Desai Auto Components (every invoice matches, rated Low).
const root = document.getElementById("parat");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const STOPS = ["Read", "Match", "Test the story", "Rate", "Report"];
const CASES = [
  { bad: true, say: [
    ["Reading the invoice.", "SG-14 from Shree Ganesh Traders, ₹1,62,000 of GST."],
    ["Not in GSTR-2B.", "The supplier never reported this invoice."],
    ["The story fails.", "The owner says “filed late”. The portal says the supplier was cancelled."],
    ["High risk.", "No payments and no e-way bills back this credit."],
    ["Report ready.", "Kothari Plastics: every red flag, with the evidence behind it."]] },
  { bad: false, say: [
    ["Next invoice.", "MP-1101 from Mehta Packaging Works, ₹75,600 of GST."],
    ["Found in GSTR-2B.", "The supplier reported the same amount."],
    ["Nothing to explain.", "All 12 invoices match and no red flags came up."],
    ["Low risk.", "The credit is backed."],
    ["Report ready.", "Desai Auto Components: a clean file for the analyst."]] },
];
const eye = (x) => `<g class="parat__lid"><circle cx="${x}" cy="136" r="12" fill="#fff"/><circle cx="${x + 3.5}" cy="136" r="7" fill="#1b1006"/><circle cx="${x + 5.5}" cy="133" r="2.2" fill="#fff"/></g>`;
const ME = `<svg class="parat__me" viewBox="22 30 184 180"><g class="parat__shake">
  <g class="f" style="stroke:var(--c)" stroke-width="9" stroke-linecap="round"><path class="parat__leg" d="M80 196v11"/><path class="parat__leg" d="M118 196v11"/></g>
  <g class="parat__body"><rect class="parat__p3 f" x="98" y="36" width="98" height="98" rx="28" style="fill:var(--c)"/>
  <g stroke="#040302" stroke-width="7"><rect class="parat__p2 f" x="74" y="64" width="102" height="102" rx="29" style="fill:var(--b)"/><rect class="f" x="46" y="92" width="106" height="106" rx="30" style="fill:var(--a)"/></g>
  <g class="f" fill="none" style="stroke:var(--a)" stroke-width="9" stroke-linecap="round"><path d="M50 152q-18 4-20 20"/><path d="M148 154q20 2 28-8"/></g>
  ${eye(82)}${eye(117)}
  <g fill="none" stroke="#1b1006" stroke-width="3.6" stroke-linecap="round"><path class="parat__glad" d="M91 160q9 9 18 0"/><g class="parat__sad"><path d="M91 165q9-8 18 0"/><path d="M70 119l16 4M129 119l-16 4"/></g></g></g></g></svg>`;
const paper = (x, y, w, h, fill = "#f6efe2") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${fill}"/>`;
const rows = (x, y, ws, gap = 11, c = "#b7a98f") => ws.map((w, i) => `<path d="M${x} ${y + i * gap}h${w}" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`).join("");
const tick = (x, y) => `<g class="good"><circle cx="${x}" cy="${y}" r="11" fill="#e0a24f"/><path d="M${x - 5} ${y}l4 4 7-8" fill="none" stroke="#1b1006" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
const cross = (x, y) => `<g class="bad"><circle cx="${x}" cy="${y}" r="11" class="hotf"/><path d="M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8" stroke="#1b1006" stroke-width="3" stroke-linecap="round"/></g>`;
const PROPS = [
  `${paper(12, 14, 72, 94)}<text x="48" y="34" fill="#1b1006">Invoice</text>${rows(22, 48, [52, 38, 46, 30])}<path d="M22 96h52" stroke="#1b1006" stroke-width="5" stroke-linecap="round"/><g class="parat__beam"><path d="M4 20h88" stroke="#ffdf9e" stroke-width="3" stroke-linecap="round"/><path d="M8 20h80v14h-80z" fill="#e0a24f" opacity=".28"/></g>`,
  `${paper(0, 34, 42, 58)}${rows(8, 48, [26, 18, 24], 12)}<g class="good">${paper(54, 34, 42, 58)}${rows(62, 48, [26, 18, 24], 12)}</g><rect class="bad hot" x="55" y="35" width="40" height="56" rx="4" fill="none" stroke-width="2" stroke-dasharray="5 4"/><text x="21" y="26" fill="#cfc6b6">Books</text><text x="75" y="26" fill="#cfc6b6">2B</text>${tick(48, 98)}${cross(48, 98)}`,
  `<g class="bad"><path d="M6 22h84a6 6 0 016 6v24a6 6 0 01-6 6h-66l-12 10v-10h-6a6 6 0 01-6-6v-24a6 6 0 016-6z" fill="#f6efe2"/><text x="48" y="45" fill="#1b1006">“Filed late”</text><g transform="rotate(-7 50 84)"><rect class="hot" x="4" y="71" width="92" height="25" rx="4" fill="#1a0705" stroke-width="2.5"/><text class="hotf" x="50" y="88">CANCELLED</text></g></g><g class="good">${paper(12, 26, 72, 58)}<text x="48" y="60" fill="#1b1006">No flags</text></g>${tick(84, 84)}`,
  `<g fill="none" stroke-width="11"><path d="M10 84a38 38 0 0119-33" stroke="#e0a24f"/><path d="M33 49a38 38 0 0130 0" stroke="#94591f"/><path d="M67 51a38 38 0 0119 33" stroke="#f0786b"/></g><path class="parat__needle" d="M48 84V54" stroke="#f6efe2" stroke-width="4" stroke-linecap="round"/><circle cx="48" cy="84" r="5" fill="#f6efe2"/><text class="bad hotf" x="48" y="107">HIGH</text><text class="good hotf" x="48" y="107">LOW</text>`,
  `${paper(12, 10, 72, 98)}<path d="M12 14a4 4 0 014-4h64a4 4 0 014 4v18h-72z" class="hotf"/><text x="48" y="26" fill="#1b1006">Report</text>${rows(22, 46, [52, 44, 50, 34, 46], 12)}${tick(82, 102)}<g class="bad"><path d="M78 114V88" stroke="#f6efe2" stroke-width="3" stroke-linecap="round"/><path d="M79 88h20l-5 7 5 7h-20z" class="hotf"/></g>`,
];

if (root) {
  root.innerHTML = `<div class="wrap"><div class="parat__in">
    <div class="parat__head"><div><h2 id="parat-h" class="display">Watch Parat work a case</h2><p class="parat__note">Synthetic sample cases</p></div><button class="parat__btn" type="button"></button></div>
    <ol class="visually-hidden"><li>Read the invoice.</li><li>Match it with GSTR-2B.</li><li>Test the borrower’s story against independent records.</li><li>Rate the risk: Parat turns red when it is high.</li><li>Write the report.</li></ol>
    <div class="parat__stage" aria-hidden="true"><div class="parat__line"><i></i></div>${STOPS.map((s, n) => `<div class="parat__stop" style="--n:${n}"><span>${s}</span></div>`).join("")}
      <div class="parat__go">${ME}<div class="parat__props">${PROPS.map((p) => `<svg viewBox="0 0 96 112">${p}</svg>`).join("")}</div></div></div>
    <p class="parat__say" aria-hidden="true"></p></div></div>`;
  const $ = (s) => root.querySelector(s), stage = $(".parat__stage"), go = $(".parat__go"), btn = $(".parat__btn"), say = $(".parat__say");
  const props = root.querySelectorAll(".parat__props svg"), stops = root.querySelectorAll(".parat__stop");
  let c = 0, i = 0, timer = 0, seen = false, paused = false;

  // the state of one step: where Parat stands, what is in hand, and how bad it looks so far
  const show = () => {
    const { bad, say: lines } = CASES[c];
    stage.style.setProperty("--i", i); stage.dataset.step = i;
    stage.classList.toggle("is-hot", bad && i > 0); stage.classList.toggle("is-red", bad && i > 2);
    props.forEach((p, n) => p.classList.toggle("is-on", n === i));
    stops.forEach((s, n) => { s.classList.toggle("is-done", n <= i); s.classList.toggle("is-now", n === i); });
    const b = document.createElement("b"); b.textContent = lines[i][0];
    say.replaceChildren(b, " " + lines[i][1]); say.classList.toggle("is-hot", bad && i > 0);
  };
  const wait = (ms, next) => { clearTimeout(timer); if (seen && !paused && !reduced) timer = setTimeout(next, ms); };
  const advance = () => {
    if (i < 4) { i++; if (!reduced) { go.classList.add("is-walking"); setTimeout(() => go.classList.remove("is-walking"), 900); } show(); return wait(3400, advance); }
    const restart = () => { i = 0; c = (c + 1) % CASES.length; go.classList.add("is-jump"); show(); void go.offsetWidth; go.classList.remove("is-jump", "is-out"); wait(2800, advance); };
    if (reduced) return restart();
    go.classList.add("is-out"); setTimeout(restart, 320);
  };
  const label = () => { btn.textContent = reduced ? "Next step" : paused ? "Play" : "Pause"; root.classList.toggle("is-still", paused || !seen); };
  btn.addEventListener("click", () => { if (reduced) return advance(); paused = !paused; label(); if (paused) clearTimeout(timer); else wait(600, advance); });
  new IntersectionObserver(([e]) => { if (e.isIntersecting === seen) return; seen = e.isIntersecting; label(); if (seen) wait(2400, advance); else clearTimeout(timer); }, { threshold: 0.35 }).observe(root);
  show(); label();
}

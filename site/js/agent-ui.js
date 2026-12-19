// The "run it" page: reads the files the visitor picks, runs the agent in agent.js, shows the result.
// Everything happens in the page. The only network use is loading the OCR engine, when photos are added.
import { AgentError, prepare, finish, extractInvoice, borrowerGstin } from "./agent.js";

const $ = (id) => document.getElementById(id);
const FILES = ["figures", "evidence", "register", "gstr2b"];
const state = { files: {}, scans: [], prepared: null, result: null, sampleReplyUrl: null };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const say = (id, msg) => { const el = $(id); el.textContent = msg || ""; el.hidden = !msg; };
const status = (msg) => { $("status").textContent = msg || ""; };

// ---------------------------------------------------------------- picking files

function readText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new AgentError(`${file.name}: the file could not be read`));
    r.readAsText(file);
  });
}

for (const key of FILES) {
  $(`f-${key}`).addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) { delete state.files[key]; $(`o-${key}`).textContent = ""; return; }
    try {
      state.files[key] = { name: file.name, text: await readText(file) };
      $(`o-${key}`).textContent = `✓ ${file.name}`;
    } catch (err) { say("error", err.message); }
  });
}
$("f-scans").addEventListener("change", (e) => {
  state.scanFiles = [...e.target.files];
  $("o-scans").textContent = state.scanFiles.length ? `✓ ${state.scanFiles.length} photo(s)` : "";
});

// --------------------------------------------------------------- the OCR engine

let ocrWorker = null;
async function ocr(file, onProgress) {
  if (!ocrWorker) {
    let T;
    try { T = await import("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js"); }
    catch { throw new AgentError("The invoice reader could not be loaded (it needs an internet connection the first time). Enter the invoices in the purchase register instead."); }
    ocrWorker = await (T.createWorker || T.default.createWorker)("eng", 1, { logger: (m) => m.status === "recognizing text" && onProgress(m.progress) });
  }
  const { data } = await ocrWorker.recognize(file);
  return (data.lines || []).map((l) => ({ text: l.text.replace(/\s+/g, " ").trim(), confidence: Math.max(0, Math.min(1, l.confidence / 100)) })).filter((l) => l.text);
}

async function readScans(files, gstr2bText) {
  const buyer = gstr2bText ? borrowerGstin(gstr2bText) : null, results = [];
  for (const [i, file] of files.entries()) {
    status(`Reading invoice ${i + 1} of ${files.length}: ${file.name}`);
    try {
      const lines = await ocr(file, (p) => status(`Reading invoice ${i + 1} of ${files.length}: ${file.name} (${Math.round(p * 100)}%)`));
      results.push(extractInvoice(lines, buyer, file.name));
    } catch (e) {
      if (e instanceof AgentError && /could not be loaded/.test(e.message)) throw e;
      results.push({ fileName: file.name, invoice: null, needsReview: true, warnings: [`This photo could not be read (${e.message || e}).`] });
    }
  }
  return results;
}

// ------------------------------------------------------------ a tiny Markdown view

function inline(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])_(.+?)_(?=[\s).,;:]|$)/g, "$1<i>$2</i>");
}
function markdown(md) {
  const out = [], lines = md.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\|/.test(l) && /^\|[-| ]+\|$/.test(lines[i + 1] || "")) {
      const split = (row) => row.replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
      const head = split(l); i += 2; const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(split(lines[i++])); i--;
      out.push(`<table><thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
    } else if (/^# /.test(l)) out.push(`<h2>${inline(l.slice(2))}</h2>`);
    else if (/^## /.test(l)) out.push(`<h3>${inline(l.slice(3))}</h3>`);
    else if (/^- /.test(l)) { const items = []; while (i < lines.length && /^- /.test(lines[i])) items.push(lines[i++].slice(2)); i--; out.push(`<ul>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`); }
    else if (/^\d+\. /.test(l)) { const items = []; while (i < lines.length && /^\d+\. /.test(lines[i])) items.push(lines[i++].replace(/^\d+\. /, "")); i--; out.push(`<ol>${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ol>`); }
    else if (l.trim()) out.push(`<p>${inline(l)}</p>`);
  }
  return out.join("\n");
}

// ----------------------------------------------------------------- showing results

function showReport(result) {
  state.result = result;
  $("level").textContent = result.rating.level;
  $("reason").textContent = result.rating.reason;
  $("report").innerHTML = markdown(result.report);
  $("s-report").hidden = false;
  $("s-report").scrollIntoView({ behavior: "smooth", block: "start" });
}

function showPrepared(p) {
  $("flags").innerHTML = p.flags.length
    ? p.flags.map((f) => `<div class="agent__flag">${esc(f)}</div>`).join("")
    : `<p class="muted">Nothing looks odd in the GST figures. LedgerLens rates this borrower Low without asking Claude.</p>`;
  if (p.scanNotes.length) $("flags").innerHTML += `<h3>invoice photos</h3><ul>${p.scanNotes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`;
  $("s-flags").hidden = false;
  $("s-ask").hidden = !p.prompt;
  $("s-report").hidden = true;
  if (p.prompt) {
    $("prompt").value = p.prompt;
    $("reply").value = "";
    say("error2", "");
  } else showReport(p.result);
}

// ------------------------------------------------------------------------ actions

$("case").addEventListener("submit", async (e) => {
  e.preventDefault();
  say("error", ""); $("run").disabled = true; $("run").setAttribute("aria-busy", "true");
  try {
    const scans = state.scanFiles?.length ? await readScans(state.scanFiles, state.files.gstr2b?.text) : [];
    state.prepared = prepare({
      name: $("name").value, figures: state.files.figures?.text, evidence: state.files.evidence?.text,
      register: state.files.register?.text, gstr2b: state.files.gstr2b?.text, scans,
    });
    status("");
    showPrepared(state.prepared);
  } catch (err) {
    status("");
    say("error", err instanceof AgentError ? err.message : `Something unexpected went wrong: ${err.message || err}. Check the files and try again.`);
    if (!(err instanceof AgentError)) console.error(err);
  } finally { $("run").disabled = false; $("run").removeAttribute("aria-busy"); }
});

$("finish").addEventListener("click", () => {
  say("error2", "");
  try { showReport(finish(state.prepared, $("reply").value)); }
  catch (err) {
    say("error2", err instanceof AgentError ? err.message : `Something unexpected went wrong: ${err.message || err}`);
    if (!(err instanceof AgentError)) console.error(err);
  }
});

$("copy").addEventListener("click", async () => {
  const box = $("prompt");
  try { await navigator.clipboard.writeText(box.value); $("copy").textContent = "copied"; }
  catch { box.focus(); box.select(); $("copy").textContent = "press ctrl+c to copy"; }
  setTimeout(() => ($("copy").textContent = "copy the question"), 2500);
});

$("download").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([state.result.report], { type: "text/markdown" }));
  a.download = `${($("name").value || "report").trim().replace(/[^\w.-]+/g, "_")}.md`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$("reset").addEventListener("click", () => {
  $("case").reset(); state.files = {}; state.scanFiles = []; state.prepared = state.result = null;
  document.querySelectorAll("#case output").forEach((o) => (o.textContent = ""));
  for (const id of ["s-flags", "s-ask", "s-report"]) $(id).hidden = true;
  say("error", ""); status("");
});

// --------------------------------------------------------------------- the samples

const BASE = document.documentElement.dataset.samples || "samples/agent/";
async function fetchText(url) {
  const r = await fetch(url);
  if (!r.ok) throw new AgentError(`Could not load ${url}`);
  return r.text();
}

(async () => {
  let manifest = [];
  try { manifest = JSON.parse(await fetchText(BASE + "manifest.json")); } catch { return; }
  for (const c of manifest) $("sample").add(new Option(c.label, c.id));
  $("sample").addEventListener("change", async () => {
    const c = manifest.find((m) => m.id === $("sample").value);
    if (!c) return;
    say("error", ""); status("Loading the sample…");
    try {
      state.files = {}; state.scanFiles = [];
      for (const key of FILES) {
        $(`f-${key}`).value = ""; $(`o-${key}`).textContent = "";
        if (c[key]) { state.files[key] = { name: c[key], text: await fetchText(`${BASE}${c.id}/${c[key]}`) }; $(`o-${key}`).textContent = `✓ ${c[key]} (sample)`; }
      }
      $("f-scans").value = ""; $("o-scans").textContent = "";
      if (c.scans) {
        state.scanFiles = await Promise.all(c.scans.map(async (n) => new File([await (await fetch(`${BASE}${c.id}/scans/${n}`)).blob()], n, { type: "image/png" })));
        $("o-scans").textContent = `✓ ${state.scanFiles.length} photo(s) (sample)`;
      }
      $("name").value = c.id;
      state.sampleReplyUrl = c.reply ? `${BASE}${c.id}/${c.reply}` : null;
      $("sample-reply").hidden = !state.sampleReplyUrl;
      status("Sample loaded. Press “run the agent”.");
    } catch (err) { status(""); say("error", err.message); }
  });
  $("sample-reply").addEventListener("click", async () => { try { $("reply").value = await fetchText(state.sampleReplyUrl); } catch (err) { say("error2", err.message); } });
})();

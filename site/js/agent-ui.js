// The "run it" page: reads the files the visitor picks, runs the agent in agent.js, shows the result.
// Everything happens in the page. The only network use is loading the OCR engine, when photos are added.
import { AgentError, prepare, finish, extractInvoice, borrowerGstin } from "./agent.js";
import { parseReport, toHtml } from "./report-view.js";
import { getClient } from "./auth.js";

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

// ----------------------------------------------------------------- showing results

function showReport(result) {
  state.result = result;
  $("level").textContent = result.rating.level;
  $("reason").textContent = result.rating.reason;
  $("report").innerHTML = toHtml(parseReport(result.report));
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
    say("error2", ""); say("error4", "");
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
  say("error2", ""); say("error4", "");
  try { showReport(finish(state.prepared, $("reply").value)); }
  catch (err) {
    say("error2", err instanceof AgentError ? err.message : `Something unexpected went wrong: ${err.message || err}`);
    if (!(err instanceof AgentError)) console.error(err);
  }
});

// "Get Claude's answer now": the evidence goes to our server function, which adds the fixed instructions,
// asks Claude and sends the answer text back. It then goes through the same checks as a pasted answer.
const apiBase = () => window.LEDGERLENS_API ?? (location.hostname.endsWith("vercel.app") ? "" : "https://isp-ahmd-uni-param-flame.vercel.app");
async function sessionToken() {
  try { const c = await getClient(); const { data } = await c.auth.getSession(); return data.session?.access_token || null; } catch { return null; }
}
$("auto")?.addEventListener("click", async () => {
  const btn = $("auto"), label = btn.textContent, note = $("auto-status");
  say("error4", ""); btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.textContent = "Claude is investigating";
  note.textContent = "This usually takes 20 to 60 seconds. Keep this page open.";
  try {
    const token = await sessionToken();
    const r = await fetch(`${apiBase()}/api/investigate`, {
      method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ message: state.prepared.message }),
    });
    const data = await r.json().catch(() => null);
    if (!r.ok) { const e = new Error(data?.message || `The server answered ${r.status}.`); e.code = data?.error; throw e; }
    $("reply").value = data.text;
    showReport(finish(state.prepared, data.text));
  } catch (err) {
    const box = $("error4");
    if (err.code === "signin") {
      box.textContent = "Sign in to get instant answers. "; const a = document.createElement("a"); a.href = "login.html"; a.textContent = "Go to sign in"; box.append(a); box.hidden = false;
    } else if (err instanceof AgentError) {
      say("error4", `${err.message} Claude's answer is in the box below if you want to look at it.`);
    } else if (err.code) {
      say("error4", err.message);
    } else {
      say("error4", "Could not reach the server. Use the free paste steps below.");
      console.error(err);
    }
  } finally { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.textContent = label; note.textContent = ""; }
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

$("download-pdf")?.addEventListener("click", async () => {
  const btn = $("download-pdf"), label = btn.textContent;
  say("error3", ""); btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.textContent = "building the PDF";
  try {
    const { downloadPdf } = await import("./report-pdf.js");
    const title = (state.result.report.match(/^# (.+)$/m) || [, "LedgerLens report"])[1];
    const file = `${($("name").value || "report").trim().replace(/[^\w.-]+/g, "_")}.pdf`;
    await downloadPdf(state.result.report, { title, level: state.result.rating.level, reason: state.result.rating.reason }, file);
  } catch (err) {
    console.error(err);
    say("error3", `The PDF could not be built (${err.message || err}). You can still press Ctrl+P and choose Save as PDF, or download the Markdown.`);
  } finally { btn.disabled = false; btn.removeAttribute("aria-busy"); btn.textContent = label; }
});

$("startover").addEventListener("click", () => {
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

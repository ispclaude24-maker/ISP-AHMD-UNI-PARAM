// The "run it" page: reads the files the visitor picks, runs the agent in agent.js, shows the result.
// Files are read in the page. When the visitor leaves "Use the AI agent" on, the figures and evidence go to /api/investigate.
import { AgentError, prepare, extractInvoice, borrowerGstin } from "./agent.js";
import { parseReport, toHtml } from "./report-view.js";
import { getClient } from "./auth.js";
import { syncCaseToSupabase, saveAnalysis } from "./backend.js";
import { buildQueue, borrowerEntry, makeDraft, TONES, isEmail, parseEmails, mailtoUrl, gmailUrl } from "./supplier-mail.js";
import { sendWithGmail } from "./gmail-send.js";
import { explain } from "./ask-ai.js";
import * as recon from "./reconcile-view.js";

// the older page (agent.html) has no chat section
const { setChatReport } = document.getElementById("s-chat") ? await import("./chat.js") : { setChatReport() {} };

const $ = (id) => document.getElementById(id);
const FILES = ["figures", "evidence", "register", "gstr2b"];
const FILE_LABEL = { figures: "figures", evidence: "evidence", register: "purchase register", gstr2b: "GSTR-2B" };
const state = { files: {}, scanFiles: [], prepared: null, result: null, backend: null, savedReport: null, persisting: false };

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

// `result.note` says who wrote the explanations: the AI agent or the built-in rules. The reconciliation tables join the report,
// so the PDF and the Markdown download carry them too.
function showReport(result) {
  const full = state.prepared?.results?.length ? `${result.report}\n\n${recon.markdown(state.prepared.results)}` : result.report;
  state.result = { ...result, report: full };
  $("level").textContent = result.rating.level;
  $("level").closest(".rating")?.setAttribute("data-level", String(result.rating.level).toLowerCase()); // low / watch / high: green / yellow / red
  $("reason").textContent = result.rating.reason;
  $("by-note").textContent = result.note || "";
  $("report").innerHTML = toHtml(parseReport(full));
  $("s-report").hidden = false;
  setChatReport(full);
  void persistReport();
  $("s-report").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function persistReport() {
  if (!state.backend || !state.result || state.persisting || state.savedReport === state.result.report) return;
  state.persisting = true;
  const resultToSave = state.result;
  const reportToSave = resultToSave.report;
  let saved = false;
  try {
    await saveAnalysis(state.backend.client, state.backend.borrowerId, state.prepared, resultToSave, resultToSave.ai || "local-rules");
    state.savedReport = reportToSave;
    saved = true;
    status("Report and invoice matches saved to your LedgerLens database.");
    say("error3", "");
  } catch (err) {
    say("error3", `The report is ready, but it could not be saved to Supabase: ${err.message || err}`);
  } finally {
    state.persisting = false;
    if (saved && state.result?.report !== state.savedReport) void persistReport();
  }
}

let asking = null; // the AI request in progress; a new run or "start over" cancels it

async function showPrepared(p) {
  asking?.abort(); const mine = asking = new AbortController();
  $("flags").innerHTML = p.flags.length
    ? p.flags.map((f) => `<div class="agent__flag">${esc(f)}</div>`).join("")
    : `<p class="agent__clear">Nothing looks odd in the GST figures. LedgerLens rates this borrower Low straight away.</p>`;
  if (p.scanNotes.length) $("flags").innerHTML += `<h3>invoice photos</h3><ul>${p.scanNotes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`;
  $("s-flags").hidden = false;
  $("s-report").hidden = true; setChatReport("");
  showMail(p, p.result); showRecon(p.results);
  if (p.prompt) {
    const useAi = !!$("use-ai")?.checked; // the older page (agent.html) has no such box and stays offline
    try {
      if (useAi) status("The AI agent is testing each explanation against the evidence. This can take up to a minute…");
      const client = useAi ? await getClient() : null, token = client && (await client.auth.getSession()).data.session?.access_token;
      const result = await explain(p, { useAi, token, signal: mine.signal });
      if (mine.signal.aborted) return;
      status(""); showMail(p, result); showReport(result);
    } catch (err) {
      if (mine.signal.aborted) return;
      console.error(err); status(""); say("error", "The analysis could not finish. Check the files and try again.");
    }
  } else showReport(p.result);
}



// ------------------------------------------------------------- the reconciliation
const SHOWN = 40;
// a status colour for each reconciliation line: green clean, yellow worth a look, red credit at risk
const STATUS_TONE = { "matched": "good", "amount mismatch": "warn", "missing in books": "warn", "missing in 2B": "bad", "wrong GSTIN": "bad" };
function showRecon(results) {
  const rows = results && results.length ? results : null;
  $("s-recon").hidden = !rows; if (!rows) return;
  const s = recon.summary(rows), L = recon.lines(rows).filter((l) => l.status !== "matched");
  $("recon-intro").textContent = `${s.compared} invoices compared, ${s.matched} matched. ${s.backedPct.toFixed(1)}% of the credit in the books is backed by GSTR-2B.`;
  const kpi = (v, label, tone = "") => `<div class="kpi"${tone ? ` data-tone="${tone}"` : ""}><b>${esc(v)}</b><span>${esc(label)}</span></div>`;
  $("recon-kpis").innerHTML = kpi(inrText(s.itcBooks), "ITC in the books") + kpi(inrText(s.itcBacked), "backed by GSTR-2B", "good")
    + kpi(inrText(s.itcAtRisk), "at risk", s.itcAtRisk > 0 ? "bad" : "good") + kpi(inrText(s.itc2bOnly), "only in GSTR-2B", s.itc2bOnly > 0 ? "warn" : "")
    + kpi(String(s.matched), "invoices matched", "good") + kpi(String(s.compared - s.matched), "need attention", s.compared - s.matched ? "warn" : "good");
  const day = (iso) => (/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "") || []).slice(1).reverse().join("-");
  $("recon-table").innerHTML = L.length
    ? `<thead><tr><th>Status</th><th>Supplier</th><th>Invoice</th><th>Date</th><th>Tax in books</th><th>Tax in GSTR-2B</th><th>At risk</th></tr></thead><tbody>${L.slice(0, SHOWN).map((l) => `<tr><td data-tone="${STATUS_TONE[l.status] || ""}">${esc(l.status)}</td><td>${esc(l.supplier)}</td><td>${esc(l.invoice)}</td><td>${day(l.date)}</td><td>${l.taxBooks == null ? "-" : inrText(l.taxBooks)}</td><td>${l.tax2b == null ? "-" : inrText(l.tax2b)}</td><td>${inrText(l.atRisk)}</td></tr>`).join("")}</tbody>`
    : `<tbody><tr><td>Every invoice in the books matches GSTR-2B.</td></tr></tbody>`;
  $("recon-more").textContent = L.length > SHOWN ? `Showing the ${SHOWN} biggest of ${L.length}. The CSV has every invoice.` : "";
}
$("recon-csv")?.addEventListener("click", () => {
  if (!state.prepared?.results) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([recon.csv(state.prepared.results)], { type: "text/csv" }));
  a.download = `${($("name").value || "case").trim().replace(/[^\w.-]+/g, "_")}_reconciliation.csv`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// ------------------------------------------------------------- supplier emails
// For each supplier whose invoices GSTR-2B does not back: a Polite, Firm or Final warning draft the person can edit.
// "send email now" sends from the person's own Gmail, after Google asks their permission. "open in my email app" hands the draft to the person's own mail program.

const mail = { queue: [], sel: null, tone: {}, to: {}, edits: {}, done: {}, preset: {} };
const inrText = (n) => "Rs " + Math.round(n).toLocaleString("en-IN");
const mailCtx = () => ({ company: state.prepared?.name, companyGstin: state.files.gstr2b ? borrowerGstin(state.files.gstr2b.text) : null });
const mailSay = (msg, bad = false) => { const el = $("mail-status"); el.textContent = msg || ""; el.classList.toggle("is-bad", !!bad); };
const curSupplier = () => mail.queue.find((s) => s.gstin === mail.sel);
const curTone = (s) => mail.tone[s.gstin] || s.auto;
const curDraft = (s) => { const t = curTone(s); return mail.edits[`${s.gstin}|${t}`] || makeDraft(s, t, mailCtx()); };

function renderMail() {
  const s = curSupplier(); if (!s) return;
  const tone = curTone(s), d = curDraft(s);
  $("mail-queue").innerHTML = mail.queue.map((x) => `<button type="button" class="mailq" data-g="${esc(x.gstin)}"${x.gstin === s.gstin ? ' aria-current="true"' : ""}>
    <span class="mailq__t"><span>${esc(x.name)}</span><span>${x.type === "borrower" ? "Borrower" : inrText(x.risk)}</span></span>
    <span class="mailq__s">${x.type === "borrower" ? `${x.questions.length || "no"} question${x.questions.length === 1 ? "" : "s"}` : `${x.rows.length} invoice${x.rows.length > 1 ? "s" : ""}`}, ${esc(mail.tone[x.gstin] || x.auto)}${mail.done[x.gstin] ? ", handled" : ""}</span>
    ${x.type === "borrower" ? "" : `<span class="mailq__s">${esc(x.gstin)}</span>`}</button>`).join("");
  $("mail-tones").innerHTML = (s.tones || TONES).map((t) => `<button type="button" class="chip" data-tone="${esc(t)}" aria-pressed="${t === tone}">${esc(t)}</button>`).join("");
  const to = mail.to[s.gstin] ?? mail.preset[s.gstin] ?? "";
  $("mail-to").value = to; $("mail-to").removeAttribute("aria-invalid");
  $("mail-to-note").textContent = to ? "" : s.type === "borrower" ? "Type the borrower's email address here." : "No email on file for this supplier. Type it here, or load a list of supplier emails below.";
  $("mail-subject").value = d.subject; $("mail-body").value = d.body;
  $("mail-why").textContent = tone === s.auto ? `Why ${tone}: ${s.why}` : `You chose ${tone} instead of the suggested ${s.auto}. (${s.why})`;
  $("mail-done").textContent = mail.done[s.gstin] ? "mark as not handled" : "mark as handled";
}

// Suppliers come first, then the borrower, who is in the list for every case with a report.
function showMail(p, result) {
  const suppliers = p.results ? buildQueue(p.results) : [];
  mail.queue = result ? [...suppliers, borrowerEntry(p.name, result)] : suppliers; mail.sel = mail.queue[0]?.gstin ?? null;
  mail.tone = {}; mail.to = {}; mail.edits = {}; mail.done = {};
  $("s-mail").hidden = !mail.queue.length; mailSay("");
  if (!mail.queue.length) return;
  const total = suppliers.reduce((a, s) => a + s.risk, 0);
  $("mail-intro").textContent = `${suppliers.length ? `${suppliers.length} supplier${suppliers.length > 1 ? "s have" : " has"} invoices that GSTR-2B does not back, ${inrText(total)} of credit in all.` : "No supplier needs chasing here, so the email goes to the borrower."} Pick a tone and check the text, then send it from here or from your own email app. Nothing is sent until you press send.`;
  renderMail();
}

$("mail-queue")?.addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (b) { mail.sel = b.dataset.g; mailSay(""); renderMail(); } });
$("mail-tones")?.addEventListener("click", (e) => { const b = e.target.closest("[data-tone]"); if (b && curSupplier()) { mail.tone[mail.sel] = b.dataset.tone; mailSay(""); renderMail(); } });
$("mail-to")?.addEventListener("input", () => { if (mail.sel) { mail.to[mail.sel] = $("mail-to").value; $("mail-to").removeAttribute("aria-invalid"); $("mail-to-note").textContent = ""; } });
for (const id of ["mail-subject", "mail-body"]) $(id)?.addEventListener("input", () => {
  const s = curSupplier(); if (s) mail.edits[`${s.gstin}|${curTone(s)}`] = { subject: $("mail-subject").value, body: $("mail-body").value };
});
const mailReady = () => {
  const to = $("mail-to").value.trim();
  if (!isEmail(to)) { $("mail-to").setAttribute("aria-invalid", "true"); $("mail-to").focus(); mailSay("Add a valid email address in To first.", true); return null; }
  return to;
};
$("mail-send")?.addEventListener("click", async () => {
  const to = mailReady(); if (!to) return;
  const btn = $("mail-send"), sel = mail.sel; btn.disabled = true; mailSay("Sending from your Gmail. If a Google window opens, choose your account and allow sending.");
  try {
    await sendWithGmail({ to, subject: $("mail-subject").value, body: $("mail-body").value, supplier_gstin: sel === "BORROWER" ? null : sel });
    if (sel) mail.done[sel] = true;
    renderMail(); mailSay(`Sent to ${to} from your Gmail.`);
  } catch (err) { mailSay(`Not sent: ${err.message}. You can send it yourself with “Open in Gmail”.`, true); }
  finally { btn.disabled = false; }
});
$("mail-gmail")?.addEventListener("click", () => {
  const to = mailReady(); if (!to) return;
  window.open(gmailUrl(to, $("mail-subject").value, $("mail-body").value), "_blank", "noopener");
  mailSay("Opened in Gmail in a new tab. Check it there and press send.");
});
$("mail-open")?.addEventListener("click", () => {
  const to = mailReady(); if (!to) return;
  window.location.href = mailtoUrl(to, $("mail-subject").value, $("mail-body").value);
  mailSay("Opened in your email app. Check it there and press send. If nothing opened, use “copy the email”.");
});
$("mail-copy")?.addEventListener("click", async () => {
  const text = `To: ${$("mail-to").value.trim()}\nSubject: ${$("mail-subject").value}\n\n${$("mail-body").value}`;
  try { await navigator.clipboard.writeText(text); mailSay("Copied. Paste it into any email."); }
  catch { $("mail-body").focus(); $("mail-body").select(); mailSay("Press Ctrl+C to copy the text.", true); }
});
$("mail-done")?.addEventListener("click", () => { if (mail.sel) { mail.done[mail.sel] = !mail.done[mail.sel]; renderMail(); } });
$("f-mails")?.addEventListener("change", async (e) => {
  const file = e.target.files[0]; if (!file) { $("o-mails").textContent = ""; return; }
  try {
    const r = parseEmails(await readText(file));
    if (r.error) { $("o-mails").textContent = r.error; return; }
    Object.assign(mail.preset, r.map);
    const hits = mail.queue.filter((s) => r.map[s.gstin]).length;
    $("o-mails").textContent = `Read ${Object.keys(r.map).length} email${Object.keys(r.map).length === 1 ? "" : "s"}, ${hits} match${hits === 1 ? "es" : ""} the suppliers below${r.skipped ? `, ${r.skipped} row${r.skipped === 1 ? "" : "s"} skipped` : ""}.`;
    for (const s of mail.queue) delete mail.to[s.gstin];
    renderMail();
  } catch (err) { $("o-mails").textContent = err.message; }
});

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
    state.backend = null;
    state.savedReport = null;
    const client = await getClient();
    if (!client) {
      status("Supabase could not be reached. The analysis will run locally; check your connection and try again to save it.");
    } else {
      const { data: auth, error: authError } = await client.auth.getSession();
      if (authError) throw authError;
      if (!auth?.session?.user) {
        status("Sign in to save this case to Supabase.");
      } else {
        try {
          state.backend = await syncCaseToSupabase(state.prepared, { ...state.files, scans });
          status("Case data saved to Supabase. Running the LedgerLens analysis…");
        } catch (saveError) {
          say("error", `The analysis can still run locally, but the case could not be saved to Supabase: ${saveError.message || saveError}`);
          status("");
        }
      }
    }
    await showPrepared(state.prepared);
  } catch (err) {
    status("");
    say("error", err instanceof AgentError ? err.message : `Something unexpected went wrong: ${err.message || err}. Check the files and try again.`);
    if (!(err instanceof AgentError)) console.error(err);
  } finally { $("run").disabled = false; $("run").removeAttribute("aria-busy"); }
});

$("download").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([state.result.report], { type: "text/markdown" }));
  a.download = `${($("name").value || "report").trim().replace(/[^\w.-]+/g, "_")}.md`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$("download-pdf")?.addEventListener("click", async () => {
  const btn = $("download-pdf"), label = btn.textContent;
  say("error3", ""); btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.textContent = "Building the PDF";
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
  asking?.abort();
  $("case").reset(); state.files = {}; state.scanFiles = []; state.prepared = state.result = null; state.backend = null;
  document.querySelectorAll("#case output").forEach((o) => (o.textContent = ""));
  for (const id of ["s-flags", "s-report", "s-recon", "s-mail"]) $(id).hidden = true;
  setChatReport("");
  mail.queue = []; mail.sel = null; $("o-mails").textContent = ""; mailSay("");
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
  // Cases with nothing odd come first. The others have red flags, which the AI agent or the built-in rules explain.
  for (const [label, list] of [["nothing odd, rated Low at once", manifest.filter((c) => c.instant)], ["red flags, explanations tested", manifest.filter((c) => !c.instant)]]) {
    if (!list.length) continue;
    const group = document.createElement("optgroup"); group.label = label;
    for (const c of list) group.append(new Option(c.label, c.id));
    $("sample").append(group);
  }
  let latest = 0; // each pick gets a number, so a slow earlier load can never overwrite a newer one
  $("sample").addEventListener("change", async () => {
    const c = manifest.find((m) => m.id === $("sample").value);
    if (!c) return;
    const mine = ++latest;
    say("error", ""); status("Loading the sample…"); $("run").disabled = true;
    try {
      const files = {};
      for (const key of FILES) if (c[key]) files[key] = { name: c[key], text: await fetchText(`${BASE}${c.id}/${c[key]}`) };
      const scanFiles = c.scans ? await Promise.all(c.scans.map(async (n) => new File([await (await fetch(`${BASE}${c.id}/scans/${n}`)).blob()], n, { type: "image/png" }))) : [];
      if (mine !== latest) return; // a newer pick took over while this one was loading
      state.files = files; state.scanFiles = scanFiles;
      for (const key of FILES) { $(`f-${key}`).value = ""; $(`o-${key}`).textContent = files[key] ? `✓ ${c.name}: ${FILE_LABEL[key]} (sample)` : ""; }
      $("f-scans").value = ""; $("o-scans").textContent = scanFiles.length ? `✓ ${scanFiles.length} photo(s) (sample)` : "";
      $("name").value = c.name || c.id;
      status("Sample loaded. Press “run the agent”.");
    } catch (err) {
      if (mine !== latest) return;
      state.files = {}; state.scanFiles = [];
      for (const key of FILES) { $(`f-${key}`).value = ""; $(`o-${key}`).textContent = ""; }
      $("f-scans").value = ""; $("o-scans").textContent = "";
      status(""); say("error", err.message);
    } finally { if (mine === latest) $("run").disabled = false; }
  });
})();

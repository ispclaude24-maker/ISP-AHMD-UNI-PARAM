// Supplier follow-up emails: for every supplier whose invoices the purchase register claims but GSTR-2B does not back,
// draft a Polite, Firm or Last warning email. Pure functions (no page code), so they can be tested on their own.
// The site never sends mail: the person reviews the draft, then opens it in their own email app or copies it.
import { AMOUNT_MISMATCH, MISSING_IN_2B, WRONG_GSTIN, parseCsv } from "./agent.js";

export const TONES = ["Polite", "Firm", "Last warning"];
const FIRM_AT = 25000, MANY_INVOICES = 3;

const inr = (n) => "Rs " + Math.round(n).toLocaleString("en-IN");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${+m[3]} ${MONTHS[+m[2] - 1].slice(0, 3)} ${m[1]}` : String(iso || ""); };
const monthName = (iso) => { const m = /^(\d{4})-(\d{2})/.exec(iso || ""); return m ? `${MONTHS[+m[2] - 1]} ${m[1]}` : ""; };

/** One entry per supplier GSTIN, biggest credit at risk first. Only invoices where credit is at risk are included. */
export function buildQueue(results) {
  const by = new Map();
  for (const r of results || []) {
    if (!r.book || !(r.itcAtRisk > 0)) continue;
    const key = r.book.gstin;
    if (!by.has(key)) by.set(key, { gstin: key, name: r.book.name || key, rows: [], risk: 0 });
    const s = by.get(key); s.rows.push(r); s.risk += r.itcAtRisk;
  }
  const list = [...by.values()].sort((a, b) => b.risk - a.risk);
  for (const s of list) {
    const kinds = new Set(s.rows.map((r) => r.classification));
    s.type = kinds.has(WRONG_GSTIN) ? "wronggstin" : kinds.has(MISSING_IN_2B) ? "missing2b" : "mismatch";
    Object.assign(s, autoTone(s));
  }
  return list;
}

/** The tone LedgerLens suggests, and why. The person can always switch. */
export function autoTone(s) {
  if (s.rows.length >= MANY_INVOICES)
    return { auto: "Last warning", why: `${s.rows.length} invoices from this supplier are not backed by GSTR-2B at the same time, ${inr(s.risk)} in all, so a first nudge is not enough.` };
  if (s.type === "wronggstin" || s.risk >= FIRM_AT)
    return { auto: "Firm", why: s.type === "wronggstin" ? "the invoice was filed under a different GSTIN, which the supplier has to correct." : `${inr(s.risk)} of credit is at risk.` };
  return { auto: "Polite", why: "a small amount and few invoices, so a friendly first reminder fits." };
}

/** The email for one supplier in one tone. `ctx` = { company, companyGstin }. */
export function makeDraft(s, tone, ctx = {}) {
  const company = (ctx.company || "").trim() || "our company";
  const ours = ctx.companyGstin ? ` under our GSTIN ${ctx.companyGstin}` : " under our GSTIN";
  const names = s.name.trim().split(/\s+/);
  const first = names.slice(0, 2).join(" ");
  const when = [...new Set(s.rows.map((r) => monthName(r.book.date)).filter(Boolean))];
  const period = when.length ? when.join(" and ") : "this period";
  const list = s.rows.map((r) => `- ${r.book.number} dated ${longDate(r.book.date)} (taxable ${inr(r.book.taxable)}, GST ${inr(r.book.tax)})`).join("\n");
  let subject, fact, ask;
  if (s.type === "wronggstin") {
    const r = s.rows.find((x) => x.classification === WRONG_GSTIN) || s.rows[0];
    subject = `GSTIN correction needed for invoice ${r.book.number} (${period})`;
    fact = `Your invoice ${r.book.number} dated ${longDate(r.book.date)} carries the GSTIN ${r.book.gstin}, but it appears in our GSTR-2B under ${r.portal ? r.portal.gstin : "a different GSTIN"}. Until the two match, we cannot safely claim ${inr(r.book.tax)} of input tax credit.`;
    ask = "Could you please confirm the correct GSTIN and issue a corrected invoice, or amend your GSTR-1?";
  } else if (s.type === "missing2b") {
    subject = `Invoices not showing in our GSTR-2B (${period})`;
    fact = `These invoices are in our books but do not appear in our GSTR-2B:\n${list}\n\nThis holds back ${inr(s.risk)} of input tax credit.`;
    ask = `Could you please check that they are filed in your GSTR-1${ours}?`;
  } else {
    subject = `Tax amount differs in our GSTR-2B (${period})`;
    const r = s.rows[0];
    fact = `Invoice ${r.book.number} shows GST of ${inr(r.book.tax)} in our books, but ${r.portal ? inr(r.portal.tax) : "a lower amount"} in our GSTR-2B. The difference of ${inr(s.risk)} is on hold.`;
    ask = "Could you please check the amounts you filed in GSTR-1 and amend them, or send a credit note if the invoice changed?";
  }
  const opening = tone === "Polite" ? "We hope you are well. A quick check from our side:\n\n"
    : tone === "Last warning" ? "This is our last warning on the matter below. Please treat it as urgent.\n\n" : "";
  const closing = tone === "Polite" ? "Thank you for your help."
    : tone === "Firm" ? "Please reply within 7 days so we can include this credit in our return."
    : "If this is not corrected before we file our return, we will have to hold back payment for these invoices until it is.";
  if (tone === "Last warning") subject = "Last warning: " + subject;
  return { subject, body: `Dear ${first} team,\n\n${opening}${fact}\n\n${ask}\n\n${closing}\n\nRegards,\nAccounts team\n${company}` };
}

export const isEmail = (v) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(String(v || "").trim());

/** Reads an optional supplier list (columns gstin and email) into { GSTIN: email }. Bad rows are skipped, not fatal. */
export function parseEmails(text) {
  const rows = parseCsv(text);
  if (rows.length < 2) return { map: {}, skipped: rows.length ? 1 : 0, error: "That file has no rows. It needs a header with gstin and email, then one supplier per row." };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const g = head.findIndex((h) => ["gstin", "supplier gstin", "gstin/uin"].includes(h));
  const e = head.findIndex((h) => ["email", "e-mail", "email id", "supplier email"].includes(h));
  if (g < 0 || e < 0) return { map: {}, skipped: 0, error: "The file needs a gstin column and an email column in its first row." };
  const map = {}; let skipped = 0;
  for (const r of rows.slice(1)) {
    const key = (r[g] || "").trim().toUpperCase().replace(/\s+/g, ""), mail = (r[e] || "").trim();
    if (key && isEmail(mail)) map[key] = mail; else skipped++;
  }
  return { map, skipped, error: null };
}

/** A Gmail compose window with the draft filled in, for people without an email app. */
export function gmailUrl(to, subject, body) {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(String(to).trim())}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** A mailto: link that opens the person's own email app with the draft filled in. */
export function mailtoUrl(to, subject, body) {
  return `mailto:${encodeURIComponent(String(to).trim()).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body).replace(/%0A/g, "%0D%0A")}`;
}

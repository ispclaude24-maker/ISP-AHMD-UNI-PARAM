// The GST reconciliation as numbers, a report section and a CSV, built from the matching results.
// Pure functions: the page shows them, the report and the PDF include them, and tools/ can test them.
import { MATCHED, MISSING_IN_2B, MISSING_IN_BOOKS, AMOUNT_MISMATCH, WRONG_GSTIN } from "./agent.js";
import { buildQueue } from "./supplier-mail.js";

const inr = (n) => "Rs " + Math.round(n).toLocaleString("en-IN");
const sum = (a) => a.reduce((x, y) => x + y, 0);
const day = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };
const cell = (s) => String(s ?? "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const ORDER = [WRONG_GSTIN, MISSING_IN_2B, AMOUNT_MISMATCH, MISSING_IN_BOOKS, MATCHED];

export function summary(results) {
  const rows = results || [], by = (c) => rows.filter((r) => r.classification === c);
  const inBooks = sum(rows.filter((r) => r.book).map((r) => r.book.tax)), atRisk = sum(rows.map((r) => r.itcAtRisk));
  return {
    compared: rows.length, matched: by(MATCHED).length, mismatch: by(AMOUNT_MISMATCH).length, missing2b: by(MISSING_IN_2B).length,
    wrongGstin: by(WRONG_GSTIN).length, missingBooks: by(MISSING_IN_BOOKS).length,
    itcBooks: inBooks, itcAtRisk: atRisk, itcBacked: inBooks - atRisk, itc2bOnly: sum(by(MISSING_IN_BOOKS).map((r) => r.portal.tax)),
    backedPct: inBooks > 0 ? ((inBooks - atRisk) / inBooks) * 100 : 100,
  };
}

/** Rows to show: everything that is not a clean match first (worst first), then the matched ones. */
export function lines(results) {
  return [...(results || [])].map((r) => {
    const x = r.book || r.portal;
    return { status: r.classification, supplier: x.name || x.gstin, gstin: x.gstin, invoice: x.number, date: x.date,
      taxable: r.book ? r.book.taxable : null, taxBooks: r.book ? r.book.tax : null, tax2b: r.portal ? r.portal.tax : null, atRisk: r.itcAtRisk, reason: r.reason };
  }).sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.atRisk - a.atRisk);
}

export function csv(results) {
  const q = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["status", "supplier", "gstin", "invoice_no", "invoice_date", "taxable_value_books", "tax_books", "tax_gstr2b", "itc_at_risk", "reason"];
  return [head.join(","), ...lines(results).map((l) => [l.status, l.supplier, l.gstin, l.invoice, l.date, l.taxable ?? "", l.taxBooks ?? "", l.tax2b ?? "", l.atRisk, l.reason].map(q).join(","))].join("\r\n") + "\r\n";
}

/** A report section, appended after the agent's own report. */
export function markdown(results) {
  const s = summary(results), out = ["## Reconciliation detail", "", "Purchase register compared with GSTR-2B, invoice by invoice. Matching is by supplier GSTIN and invoice number.", "",
    "| Measure | Value |", "|---|---|",
    `| Invoices compared | ${s.compared} |`, `| Matched | ${s.matched} |`, `| Amount differs | ${s.mismatch} |`, `| Missing in GSTR-2B | ${s.missing2b} |`,
    `| Filed under a different GSTIN | ${s.wrongGstin} |`, `| In GSTR-2B, not in the books | ${s.missingBooks} |`,
    `| ITC in the books | ${inr(s.itcBooks)} |`, `| ITC backed by GSTR-2B | ${inr(s.itcBacked)} (${s.backedPct.toFixed(1)}%) |`,
    `| ITC at risk | ${inr(s.itcAtRisk)} |`, `| ITC only in GSTR-2B | ${inr(s.itc2bOnly)} |`, ""];
  const queue = buildQueue(results);
  if (queue.length) {
    out.push("**By supplier**", "", "| Supplier | GSTIN | Invoices | ITC at risk | Suggested email tone |", "|---|---|---|---|---|");
    for (const q of queue) out.push(`| ${cell(q.name)} | ${q.gstin} | ${q.rows.length} | ${inr(q.risk)} | ${q.auto} |`);
    out.push("");
  }
  const open = lines(results).filter((l) => l.status !== MATCHED);
  if (open.length) {
    out.push("**Invoices that need attention**", "", "| Status | Supplier | Invoice | Date | Tax in books | Tax in GSTR-2B | At risk |", "|---|---|---|---|---|---|---|");
    for (const l of open) out.push(`| ${l.status} | ${cell(l.supplier)} | ${cell(l.invoice)} | ${day(l.date)} | ${l.taxBooks == null ? "-" : inr(l.taxBooks)} | ${l.tax2b == null ? "-" : inr(l.tax2b)} | ${inr(l.atRisk)} |`);
    out.push("");
  } else out.push("Every invoice in the books matches GSTR-2B.", "");
  return out.join("\n");
}

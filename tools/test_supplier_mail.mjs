// Run: node tools/test_supplier_mail.mjs
import { readFileSync } from "node:fs";
import { prepare } from "../site/js/agent.js";
import { buildQueue, makeDraft, autoTone, parseEmails, mailtoUrl, isEmail, TONES } from "../site/js/supplier-mail.js";
const D = "data/sample/borrowers/fake_invoices/", read = (p) => readFileSync(p, "utf8");
const p = prepare({ name: "Acme Fabrics", figures: read(D + "figures.csv"), evidence: read(D + "evidence.csv"), register: read(D + "purchase_register.csv"), gstr2b: read(D + "gstr2b.json") });
let failed = 0; const check = (n, ok, x = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${ok ? "" : "  " + x}`); if (!ok) failed++; };

const q = buildQueue(p.results);
check("a queue is built from the matching results", q.length > 0, q.length);
check("sorted by credit at risk, biggest first", q.every((s, i) => i === 0 || q[i - 1].risk >= s.risk));
check("only unbacked invoices are included", q.every((s) => s.rows.every((r) => r.itcAtRisk > 0)));
const total = q.reduce((a, s) => a + s.risk, 0), engine = p.results.reduce((a, r) => a + r.itcAtRisk, 0);
check("the queue's total equals the engine's unbacked credit", Math.abs(total - engine) < 0.01, `${total} vs ${engine}`);
check("every supplier has an auto tone and a reason", q.every((s) => TONES.includes(s.auto) && s.why.length > 10));
for (const s of q) for (const t of TONES) {
  const d = makeDraft(s, t, { company: "Acme Fabrics", companyGstin: "24AAAAA0000A1Z5" });
  check(`draft ok: ${s.name} / ${t}`, d.subject && d.body.includes("Acme Fabrics") && d.body.includes(s.rows[0].book.number) && !/undefined|NaN|\[object/.test(d.subject + d.body), d.body);
}
const s0 = q[0];
check("Final warning subject is marked", makeDraft(s0, "Final warning").subject.startsWith("Final warning: "));
check("Polite is friendly, Firm has a deadline, Final warning threatens a payment hold",
  /hope you are well/.test(makeDraft(s0, "Polite").body) && /within 7 days/.test(makeDraft(s0, "Firm").body) && /hold back payment/.test(makeDraft(s0, "Final warning").body));
check("no company given falls back to a plain phrase", makeDraft(s0, "Polite", {}).body.includes("our company"));
check("amounts use Indian grouping", /Rs \d{1,3}(,\d{2})*,\d{3}|Rs \d{1,3}\b/.test(makeDraft(s0, "Firm").body));
check("autoTone: 3+ invoices -> Final warning", autoTone({ rows: [1, 2, 3], risk: 5000, type: "missing2b" }).auto === "Final warning");
check("autoTone: wrong GSTIN -> Firm", autoTone({ rows: [1], risk: 900, type: "wronggstin" }).auto === "Firm");
check("autoTone: small -> Polite", autoTone({ rows: [1], risk: 900, type: "missing2b" }).auto === "Polite");

check("isEmail accepts real, rejects junk", isEmail("a@b.co") && !isEmail("a@b") && !isEmail("a b@c.com") && !isEmail("") && !isEmail("a@b.com,c@d.com"));
const e = parseEmails("GSTIN,Email\n24AAAAA0000A1Z5, ACCOUNTS@Shah.example \nbad,notanemail\n,x@y.com\n");
check("parseEmails reads good rows, skips bad ones", e.map["24AAAAA0000A1Z5"] === "ACCOUNTS@Shah.example" && e.skipped === 2 && !e.error, JSON.stringify(e));
check("parseEmails: wrong header -> a plain error", !!parseEmails("a,b\n1,2").error && !!parseEmails("").error);
const m = mailtoUrl("a@b.co", "Hi & bye", "line1\nline2 100%");
check("mailto keeps @, encodes & and newlines", m.startsWith("mailto:a@b.co?subject=Hi%20%26%20bye&body=") && m.includes("line1%0D%0Aline2%20100%25"), m);
console.log(failed ? `\n${failed} failed` : "\nall checks passed"); process.exit(failed ? 1 : 0);

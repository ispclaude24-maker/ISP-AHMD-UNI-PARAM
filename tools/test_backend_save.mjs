// Saves every sample case into a stand-in database that enforces the live Supabase rules (read 24 Dec 2026).
// Run: node tools/test_backend_save.mjs
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
registerHooks({ load: (url, ctx, next) => (url.endsWith("/site/js/auth.js")
  ? { format: "module", shortCircuit: true, source: "export const getClient = async () => globalThis.testClient;" } : next(url, ctx)) });
const { prepare } = await import("../site/js/agent.js");
const { syncCaseToSupabase, saveAnalysis } = await import("../site/js/backend.js");

const G = (g) => /^[0-9A-Z]{15}$/.test(g), some = (v) => v !== null && v !== undefined, zeroUp = (v) => v >= 0;
const isIn = (...a) => (v) => a.includes(v);
const RULES = {
  borrowers: { business_name: some, gstin: (g) => g === null || G(g) },
  monthly_figures: { month: some, itc_claimed_3b: zeroUp, itc_available_2b: zeroUp, output_tax: (v) => v > 0, purchases: zeroUp },
  evidence: { source: some, finding: some, origin: isIn("statement", "independent") },
  suppliers: { supplier_name: some, gstin: (g) => g === null || G(g) },
  invoices: { invoice_no: some, invoice_date: some, supplier_gstin: (g) => g === null || G(g), matching_status: isIn("pending", "matched", "partial", "unmatched", "exception") },
  gstr2b_invoices: { invoice_no: some, supplier_gstin: (g) => some(g) && G(g) },
  analysis_runs: { status: isIn("queued", "running", "completed", "failed"), risk_rating: isIn("low", "watch", "high") },
  invoice_matches: { classification: isIn("matched", "amount mismatch", "missing in 2B", "missing in books", "wrong GSTIN"), itc_at_risk: zeroUp, reason: some },
};
function database() {
  const tables = {}; let next = 1;
  const write = (t, rows) => {
    for (const r of rows) for (const [c, ok] of Object.entries(RULES[t])) if (!ok(r[c])) return { data: null, error: { message: `${t}.${c} refused ${JSON.stringify(r[c])}` } };
    const saved = rows.map((r) => ({ id: next++, ...r })); (tables[t] ??= []).push(...saved); return { data: saved, error: null };
  };
  const from = (t) => {
    let out = { data: null, error: null };
    const q = { select: () => { out.data ??= tables[t] ?? []; return q; }, eq: () => q, order: () => q, limit: () => q, range: () => q, in: () => q,
      insert: (r) => { out = write(t, [r].flat()); return q; }, upsert: (r) => { out = write(t, [r].flat()); return q; },
      update: (r) => { const bad = Object.keys(r).find((c) => RULES[t][c] && !RULES[t][c](r[c])); out = { data: [], error: bad ? { message: `${t}.${bad} refused` } : null }; return q; },
      single: () => { out = { data: out.data?.[0] ?? null, error: out.error }; return q; }, then: (ok, no) => Promise.resolve(out).then(ok, no) };
    return q;
  };
  return { tables, from, auth: { getUser: async () => ({ data: { user: { id: "u1" } }, error: null }) } };
}

let failed = 0;
async function save(name, files, check = () => true) {
  const db = globalThis.testClient = database(), raw = Object.fromEntries(Object.entries(files).filter(([, t]) => t).map(([k, text]) => [k, { name: `${k} file`, text }]));
  try {
    const p = prepare({ name, ...files }), { client, borrowerId } = await syncCaseToSupabase(p, raw);
    await saveAnalysis(client, borrowerId, p, { rating: { level: "Watch", reason: "test" }, report: "test" });
    if (!check(db.tables)) throw new Error("saved, but not with the expected values");
    console.log(`ok   ${name}`);
  } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
const read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : undefined), A = "site/samples/agent/", S = "site/samples/";
for (const d of readdirSync(A, { withFileTypes: true })) if (d.isDirectory()) {
  const p = `${A}${d.name}/`, register = read(p + "purchase_register.csv");
  await save(d.name, { figures: read(p + "figures.csv"), evidence: read(p + "evidence.csv"), register, gstr2b: register && read(p + "gstr2b.json") });
}
const figures = read(A + "clean/figures.csv"), evidence = read(A + "clean/evidence.csv");
for (const [n, g] of [["shah", "24AAACS4821K1ZG"], ["navrang", "24AAFFN4410C1ZY"], ["sabarmati", "24AABCS7731D1ZN"], ["kutch", "24AAGCK2290E1ZS"], ["rajkot", "24AAHCR3315F1ZQ"]])
  await save(`business files: ${n}`, { figures, evidence, register: read(`${S}purchase_register_${n}_nov2026.csv`), gstr2b: read(`${S}GSTR2B_${g}_112026.json`) });

const p = A + "credit_notes_and_amendments/", base = read(p + "purchase_register.csv").trimEnd(), gstr2b = read(p + "gstr2b.json"), head = base.split(/\r?\n/)[0].split(",");
const row = (o) => head.map((h) => o[h] ?? "").join(",");
const extra = { supplier_name: "Test Traders", gstin: "27AAPFU0939F1ZV", invoice_no: "ZZTEST-991", invoice_date: "2026-01-10", taxable_value: "-5000", tax_amount: "-900" };
const saved = (t) => t.invoices.find((r) => r.invoice_no === "ZZTEST-991");
await save("upload: credit note missing from 2B", { figures, evidence, gstr2b, register: `${base}\n${row(extra)}` }, (t) => saved(t).tax_amount === -900 && t.invoice_matches.some((m) => m.book_invoice_id === saved(t).id && m.itc_at_risk === 0));
await save("upload: blank supplier GSTIN", { figures, evidence, gstr2b, register: `${base}\n${row({ ...extra, gstin: "" })}` }, (t) => saved(t).supplier_gstin === null);
await save("upload: mistyped supplier GSTIN", { figures, evidence, gstr2b, register: `${base}\n${row({ ...extra, gstin: "27AAPFU0939F1Z" })}` }, (t) => saved(t).metadata.gstin_as_written === "27AAPFU0939F1Z");
console.log(failed ? `\n${failed} failed` : "\nall checks passed"); process.exit(failed ? 1 : 0);

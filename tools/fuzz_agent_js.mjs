// Throws odd and broken files at the website's agent. Any failure must be a plain AgentError message,
// never a crash (TypeError, RangeError, ...).  Run: node tools/fuzz_agent_js.mjs
import { readFileSync } from "node:fs";
import { prepare, finish, AgentError, extractInvoice } from "../site/js/agent.js";

const read = (p) => readFileSync(p, "utf8");
const D = "data/sample/borrowers/fake_invoices/";
const good = { name: "x", figures: read(D + "figures.csv"), evidence: read(D + "evidence.csv"), register: read(D + "purchase_register.csv"), gstr2b: read(D + "gstr2b.json") };
let crashes = 0, ran = 0, ok = 0;
const attempt = (label, fn) => {
  ran++;
  try { fn(); ok++; } catch (e) { if (e instanceof AgentError) ok++; else { crashes++; console.log(`CRASH ${label}: ${e.name}: ${e.message}`); } }
};

// 1. messy but valid input must work
const messy = {
  name: "  Messy Co  ",
  figures: "\ufeffMonth , ITC_Claimed_3B,itc_available_2b ,Output_Tax,Purchases\r\n" +
    ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"].map((m, i) => `${m},"₹ ${(1 + i) * 100},000","${(1 + i) * 90},000",5,00,000,"12,00,000"`).join("\r\n").replace(/5,00,000/g, '"5,00,000"') + "\r\n\r\n",
  evidence: 'id,source,finding\r\nE1,"Owner, in an email","He said, ""all fine"""\r\nE2,GST portal,Filed on time\r\n',
};
attempt("messy but valid input", () => { const p = prepare(messy); if (!p.months.length || p.months[0].itcClaimed !== 100000) throw new Error("misread the figures: " + JSON.stringify(p.months[0])); });

// 2. zero credit in 2B (infinite gap)
attempt("2B backs nothing", () => prepare({ ...messy, figures: messy.figures.replace(/"[\d,]+",(?="?\d)/g, (m) => m).replace(/,"(\d),000",/g, ',"0",') }));

// 3. truncations and mutations of every file
const mutate = (s, n) => [s.slice(0, Math.floor(s.length * n)), s.replace(/,/g, ";"), s.replace(/\d/g, "x"), s.replace(/"/g, ""), "", " ", "{", "[]", "null", s + s, s.split("\n").slice(0, 2).join("\n")];
for (const key of ["figures", "evidence", "register", "gstr2b"]) {
  for (const [i, m] of [...mutate(good[key], 0.3), ...mutate(good[key], 0.7)].entries()) attempt(`${key} mutation ${i}`, () => prepare({ ...good, [key]: m }));
}
// 4. wrong things in the right slots
for (const [k1, k2] of [["figures", "evidence"], ["register", "gstr2b"], ["evidence", "register"]]) attempt(`swap ${k1}/${k2}`, () => prepare({ ...good, [k1]: good[k2], [k2]: good[k1] }));
// 5. claude's reply
const p = prepare(good), reply = read("data/sample/runs/fake_invoices.reply.json");
for (const [i, r] of [reply.slice(0, 500), reply.replace(/"E\d"/g, '"E9"'), reply.replace(/"supported"/g, '"maybe"'), "```json\n" + reply + "\n```", "Here you go: " + reply + " hope it helps", "{}", "[1,2]", '{"evidence_origins":null}', reply.replace(/\[/g, "{")].entries()) attempt(`reply ${i}`, () => finish(p, r));
// 6. OCR lines of every shape
for (const [i, ls] of [[], [{ text: "", confidence: 0 }], [{ text: "GSTIN", confidence: 1 }], [{ text: "Total 99999999999999999999", confidence: 1 }], [{ text: "Invoice No: ", confidence: 1 }, { text: "Date: 31-02-2026", confidence: 1 }]].entries()) attempt(`ocr ${i}`, () => extractInvoice(ls));
// 7. random byte soup
let seed = 1; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
for (let i = 0; i < 300; i++) {
  const soup = Array.from({ length: 200 }, () => String.fromCharCode(32 + Math.floor(rnd() * 95))).join("");
  attempt(`soup ${i}`, () => prepare({ ...good, [["figures", "evidence", "register", "gstr2b"][i % 4]]: soup }));
}
console.log(`${ran} attempts, ${ok} handled (worked or a plain error), ${crashes} crashes`);
process.exit(crashes ? 1 : 0);

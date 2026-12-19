// Checks that the website's agent (site/js/agent.js) gives the same answers as the Python agent.
// Run from the repo root:  node tools/check_agent_js.mjs
// It compares the question for claude.ai and the finished report, character for character,
// against the files the Python agent wrote (data/sample/runs).
import { readFileSync, existsSync } from "node:fs";
import { prepare, finish } from "../site/js/agent.js";

const read = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const dir = (c) => `data/sample/borrowers/${c}/`;
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : "  " + detail}`); if (!ok) failed++; };
const firstDiff = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return `at char ${i}: js=${JSON.stringify(a.slice(i, i + 60))} py=${JSON.stringify(b.slice(i, i + 60))}`; };

const inputsFor = (c) => ({
  name: c, figures: read(dir(c) + "figures.csv"), evidence: read(dir(c) + "evidence.csv"),
  register: existsSync(dir(c) + "purchase_register.csv") ? read(dir(c) + "purchase_register.csv") : undefined,
  gstr2b: existsSync(dir(c) + "gstr2b.json") ? read(dir(c) + "gstr2b.json") : undefined,
});

// 1. the question, against the one the Python agent wrote
const p = prepare(inputsFor("fake_invoices"));
const pyPrompt = read("data/sample/runs/fake_invoices.prompt.txt");
check("fake_invoices: question for claude.ai is identical to Python's", p.prompt === pyPrompt, firstDiff(p.prompt, pyPrompt));

// 2. the finished report, against the Python report
const r = finish(p, read("data/sample/runs/fake_invoices.reply.json"));
const pyReport = read("data/sample/runs/fake_invoices.report.md").replace(/\r\n/g, "\n");
check("fake_invoices: report is identical to Python's", r.report.trimEnd() === pyReport.trimEnd(), firstDiff(r.report, pyReport));
check("fake_invoices: rated High", r.rating.level === "High", r.rating.reason);

// 3. the other samples
const clean = prepare(inputsFor("clean"));
check("clean: Low, no question needed", clean.result?.rating.level === "Low" && clean.prompt === null);
const tg = prepare(inputsFor("timing_gap"));
check("timing_gap: asks Claude", !!tg.prompt && tg.flags.length > 0);

// 4. data it has never seen: errors are plain sentences, never crashes
const bad = [
  ["no figures", { evidence: "id,source,finding\n" }, /figures\.csv is needed/],
  ["missing column", { figures: "month,x\n2026-01,1", evidence: "id,source,finding\n" }, /missing columns/],
  ["too few months", { figures: "month,itc_claimed_3b,itc_available_2b,output_tax,purchases\n2026-01,1,1,1,1", evidence: "id,source,finding\n" }, /at least 6 months/],
  ["register without 2B", { ...inputsFor("clean"), register: read(dir("fake_invoices") + "purchase_register.csv") }, /or neither/],
  ["not a 2B file", { ...inputsFor("clean"), register: read(dir("fake_invoices") + "purchase_register.csv"), gstr2b: "{}" }, /not a GSTR-2B file/],
];
for (const [name, input, re] of bad) {
  try { prepare(input); check(`error: ${name}`, false, "did not throw"); }
  catch (e) { check(`error: ${name}`, e.name === "AgentError" && re.test(e.message), `${e.name}: ${e.message}`); }
}
for (const [name, text, re] of [["reply not JSON", "hello", /no JSON object/], ["reply wrong shape", '{"a":1}', /malformed/], ["empty reply", "  ", /empty/]]) {
  try { finish(p, text); check(`error: ${name}`, false, "did not throw"); }
  catch (e) { check(`error: ${name}`, e.name === "AgentError" && re.test(e.message), e.message); }
}
// a Claude reply that cites evidence that is not there
const forged = JSON.parse(read("data/sample/runs/fake_invoices.reply.json")); forged.hypotheses[0].evidence_ids.push("E99");
try { finish(p, JSON.stringify(forged)); check("error: invented evidence id", false); } catch (e) { check("error: invented evidence id", /does not exist/.test(e.message)); }

// 5. matching on other people's files: the five business samples, against the Python engine
//    node tools/check_agent_js.mjs <folder of business samples> <python output of tools/compare_matching.py>
if (process.argv[3]) {
  const { readdirSync } = await import("node:fs");
  const folder = process.argv[2], py = JSON.parse(read(process.argv[3]));
  const { loadRegister, loadGstr2b, reconcile, evidenceFromResults } = await import("../site/js/agent.js");
  for (const [key, want] of Object.entries(py)) {
    const files = readdirSync(folder);
    const reg = files.find((f) => f.startsWith(`purchase_register_${key}_`)), twob = files.find((f) => f.startsWith(`GSTR2B_${key}_`));
    const got = evidenceFromResults(reconcile(loadRegister(read(`${folder}/${reg}`)), loadGstr2b(read(`${folder}/${twob}`)))).map((e) => e.finding);
    check(`matching ${key}: same as Python (${got.length} items)`, JSON.stringify(got) === JSON.stringify(want), firstDiff(got.join("|"), want.join("|")));
  }
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);

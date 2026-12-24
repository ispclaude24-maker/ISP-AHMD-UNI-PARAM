// Tests the AI step on the run page with a stand-in for /api/investigate. Run: node tools/test_ask_ai.mjs
import { readFileSync } from "node:fs";
import { prepare } from "../site/js/agent.js";
import { explain } from "../site/js/ask-ai.js";
const D = "data/sample/borrowers/fake_invoices/", read = (p) => readFileSync(p, "utf8");
const p = prepare({ name: "t", figures: read(D + "figures.csv"), evidence: read(D + "evidence.csv"), register: read(D + "purchase_register.csv"), gstr2b: read(D + "gstr2b.json") });
const reply = read("data/sample/runs/fake_invoices.reply.json");
let failed = 0, calls = 0, sent = null;
const check = (n, ok, x = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${n}${ok ? "" : "  " + x}`); if (!ok) failed++; };
const answer = (status, body) => { globalThis.fetch = async (url, o) => { calls++; sent = { url, ...o }; if (body instanceof Error) throw body; return new Response(JSON.stringify(body), { status }); }; };
const run = (o = {}) => explain(p, { useAi: true, token: "tok", ...o });

answer(200, { text: reply, model: "openai/gpt-test" }); let r = await run();
check("the AI answer is used and named", r.ai === "gpt-test" && /tested by an AI model \(gpt-test\)/.test(r.note) && r.report.includes("an AI model (gpt-test)"), r.note);
check("the rating still comes from the fixed rules", r.rating.level === "High", r.rating.level);
check("it posts the case with the sign-in token", sent.url === "/api/investigate" && sent.headers.authorization === "Bearer tok" && JSON.parse(sent.body).message === p.message);
const soft = JSON.parse(reply); for (const h of soft.hypotheses) { h.verdict = "untested"; h.evidence_ids = []; }
answer(200, { text: JSON.stringify(soft), model: "m" }); r = await run();
check("a rating that differs from the built-in rules is pointed out", r.ai === "m" && /built-in rules alone rate this case High/.test(r.note), `${r.rating.level} ${r.note}`);
for (const [name, status, body, why] of [["busy", 502, { message: "x" }, /busy/], ["hourly limit", 429, {}, /limit/], ["not switched on", 503, {}, /not switched on/], ["sign-in expired", 401, {}, /sign-in/],
  ["network down", 0, new TypeError("failed"), /could not be reached/], ["timeout", 0, new DOMException("t", "TimeoutError"), /too long/], ["not JSON", 200, { text: "sorry, no" }, /did not pass/], ["made-up evidence", 200, { text: reply.replaceAll('"E1"', '"E99"').replaceAll('"M1"', '"M99"') }, /did not pass/]]) {
  answer(status, body); r = await run();
  check(`${name}: the built-in rules answer and say why`, r.ai === null && why.test(r.note) && r.rating.level === "High" && r.report.includes("built-in rules"), r.note);
}
calls = 0; r = await run({ useAi: false }); check("switched off: nothing is sent", calls === 0 && r.ai === null && !/because/.test(r.note), r.note);
r = await run({ token: null }); check("signed out: nothing is sent", calls === 0 && /not signed in/.test(r.note), r.note);
console.log(failed ? `\n${failed} failed` : "\nall checks passed"); process.exit(failed ? 1 : 0);

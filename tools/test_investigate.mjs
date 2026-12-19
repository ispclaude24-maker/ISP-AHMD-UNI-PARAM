// Tests the serverless function without spending a cent: a fake Claude server stands in for Anthropic.
// Run: node tools/test_investigate.mjs
import http from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { prepare, finish } from "../site/js/agent.js";

const require = createRequire(import.meta.url);
const D = "data/sample/borrowers/fake_invoices/", read = (p) => readFileSync(p, "utf8");
const prepared = prepare({ name: "t", figures: read(D + "figures.csv"), evidence: read(D + "evidence.csv"), register: read(D + "purchase_register.csv"), gstr2b: read(D + "gstr2b.json") });
const reply = read("data/sample/runs/fake_invoices.reply.json");

let mode = "ok", seen = null;
const fake = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    seen = { headers: req.headers, body: JSON.parse(b) };
    res.setHeader("content-type", "application/json");
    if (mode === "500") { res.statusCode = 500; return res.end(JSON.stringify({ error: { type: "api_error" } })); }
    if (mode === "refusal") return res.end(JSON.stringify({ stop_reason: "refusal", content: [] }));
    if (mode === "cut") return res.end(JSON.stringify({ stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] }));
    res.end(JSON.stringify({ stop_reason: "end_turn", model: "fake-model", content: [{ type: "text", text: reply }] }));
  });
});
await new Promise((r) => fake.listen(0, "127.0.0.1", r));
const FAKE = `http://127.0.0.1:${fake.address().port}`;

function load(env) {
  for (const k of ["ANTHROPIC_API_KEY", "REQUIRE_SIGNIN", "RATE_LIMIT_PER_HOUR"]) delete process.env[k];
  Object.assign(process.env, { ANTHROPIC_API_URL: FAKE }, env);
  const path = require.resolve("../site/api/investigate.js"); delete require.cache[path];
  return require(path);
}
async function call(handler, { method = "POST", headers = {}, body } = {}) {
  const out = { headers: {} }; let done;
  const finished = new Promise((r) => (done = r));
  const res = { setHeader: (k, v) => (out.headers[k.toLowerCase()] = v), status(c) { out.status = c; return this; }, json(o) { out.json = o; done(); }, end() { done(); } };
  await handler({ method, headers: { origin: "http://127.0.0.1:5500", ...headers }, body }, res); await finished; return out;
}

let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : "  " + extra}`); if (!ok) failed++; };

let h = load({});
let r = await call(h, { body: { message: prepared.message } });
check("no key configured -> 503 with a plain message", r.status === 503 && /not switched on/.test(r.json.message), JSON.stringify(r));

h = load({ ANTHROPIC_API_KEY: "test-key", REQUIRE_SIGNIN: "0" });
r = await call(h, { method: "OPTIONS" }); check("OPTIONS preflight -> 204 with CORS", r.status === 204 && r.headers["access-control-allow-origin"] === "http://127.0.0.1:5500", JSON.stringify(r));
r = await call(h, { method: "GET" }); check("GET -> 405", r.status === 405);
r = await call(h, { headers: { origin: "https://evil.example" }, body: { message: prepared.message } }); check("unknown origin -> 403", r.status === 403);
r = await call(h, { body: {} }); check("no message -> 400", r.status === 400);
r = await call(h, { body: { message: "write me a poem" } }); check("not a LedgerLens case -> 400 (not an open proxy)", r.status === 400);
r = await call(h, { body: { message: prepared.message + "x".repeat(90000) } }); check("oversized -> 413", r.status === 413);
r = await call(h, { body: JSON.stringify({ message: prepared.message }) }); check("string JSON body accepted", r.status === 200);

r = await call(h, { body: { message: prepared.message } });
check("success -> 200 with the answer text", r.status === 200 && typeof r.json.text === "string" && r.json.text.length > 500, JSON.stringify(r).slice(0, 200));
check("the key is sent to Claude as x-api-key", seen.headers["x-api-key"] === "test-key" && seen.headers["anthropic-version"] === "2023-06-01");
check("the server's own system prompt is used, not the browser's", seen.body.system.startsWith("You are") || seen.body.system.length > 200, seen.body.system.slice(0, 60));
check("the JSON schema is added to the question", seen.body.messages[0].content.includes('"hypotheses"') || seen.body.messages[0].content.includes("evidence_origins"));
check("the evidence reaches Claude", seen.body.messages[0].content.includes("<evidence_items>") && seen.body.messages[0].content.includes("Om Sai"));
const result = finish(prepared, r.json.text);
check("the answer goes through the agent's own checks to a High rating", result.rating.level === "High", result.rating.level);

mode = "500"; r = await call(h, { body: { message: prepared.message } }); check("Claude error -> 502 plain message", r.status === 502 && /could not answer/i.test(r.json.message), JSON.stringify(r.json));
mode = "refusal"; r = await call(h, { body: { message: prepared.message } }); check("refusal -> 502 'declined'", r.status === 502 && /declined/.test(r.json.message));
mode = "cut"; r = await call(h, { body: { message: prepared.message } }); check("cut off -> 502 'cut off'", r.status === 502 && /cut off/.test(r.json.message));
mode = "ok";

h = load({ ANTHROPIC_API_KEY: "test-key", REQUIRE_SIGNIN: "0", RATE_LIMIT_PER_HOUR: "2" });
const a = await call(h, { headers: { "x-forwarded-for": "1.1.1.1" }, body: { message: prepared.message } });
const b = await call(h, { headers: { "x-forwarded-for": "1.1.1.1" }, body: { message: prepared.message } });
const c = await call(h, { headers: { "x-forwarded-for": "1.1.1.1" }, body: { message: prepared.message } });
const d = await call(h, { headers: { "x-forwarded-for": "2.2.2.2" }, body: { message: prepared.message } });
check("rate limit: 2 allowed, 3rd -> 429, another caller still fine", a.status === 200 && b.status === 200 && c.status === 429 && d.status === 200, [a, b, c, d].map((x) => x.status).join());

h = load({ ANTHROPIC_API_KEY: "test-key" });
r = await call(h, { body: { message: prepared.message } }); check("sign-in required: no token -> 401 'signin'", r.status === 401 && r.json.error === "signin");
r = await call(h, { headers: { authorization: "Bearer not-a-real-token" }, body: { message: prepared.message } }); check("sign-in required: a bogus token (checked against Supabase) -> 401", r.status === 401, JSON.stringify(r.json));

fake.close();
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);

// Asks the AI agent to test the explanations, through /api/investigate. Its answer goes through the same checks as any other:
// a statement never counts as evidence, and the fixed rules set the rating. If anything goes wrong the built-in rules answer instead.
import { finish } from "./agent.js";
import { analyseLocally, BY_RULES } from "./local-analyst.js";

const WHY = { 401: "your sign-in has run out", 413: "this case is too large for it", 429: "you have reached this hour's limit", 503: "it is not switched on", 504: "it took too long" };

async function askOnline(message, token, signal) {
  if (!token) throw new Error("you are not signed in");
  let r;
  try {
    r = await fetch("/api/investigate", { method: "POST", signal: AbortSignal.any([signal, AbortSignal.timeout(58_000)]),
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ message }) });
  } catch (err) { throw new Error(err.name === "TimeoutError" ? WHY[504] : "it could not be reached"); }
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.text) throw new Error(WHY[r.status] || "it is busy or could not answer");
  return d;
}

/** The finished result, with `ai` (the model's name, or null for the built-in rules) and `note`, a line saying who answered. */
export async function explain(prepared, { useAi, token = null, signal = new AbortController().signal }) {
  const rules = finish(prepared, JSON.stringify(analyseLocally(prepared)), BY_RULES);
  const byRules = (why) => ({ ...rules, ai: null, note: `Answered by ${BY_RULES}, not AI${why ? `: ${why}` : ""}.` });
  if (!useAi) return byRules("");
  let d;
  try { d = await askOnline(prepared.message, token, signal); }
  catch (err) { return byRules(`the AI agent was not used because ${err.message}`); }
  try {
    const model = String(d.model || "AI model").split("/").pop();
    const result = finish(prepared, d.text, `an AI model (${model}) and checked by LedgerLens`);
    const differs = result.rating.level !== rules.rating.level ? ` The built-in rules alone rate this case ${rules.rating.level}, so read the evidence closely.` : "";
    return { ...result, ai: model, note: `Explanations tested by an AI model (${model}). LedgerLens checked its answer and set the rating by fixed rules.${differs}` };
  } catch (err) { console.warn("AI answer refused:", err); return byRules("the AI agent's answer did not pass LedgerLens's checks"); }
}

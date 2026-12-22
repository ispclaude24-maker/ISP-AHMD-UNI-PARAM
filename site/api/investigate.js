// Vercel serverless function: the "get Claude's answer now" button posts the agent's evidence here.
// It checks the visitor is signed in, adds the fixed instructions, asks Claude and returns the answer text.
// The API key lives only in a server environment variable. Never in the browser or the repository.
// Claude is used when ANTHROPIC_API_KEY is set. If it is not, a free Groq key (GROQ_API_KEY) is used as a fallback.
const agent = require("./_agent.json");

const SUPABASE_URL = process.env.SUPABASE_URL || "https://fxygmofitimyyotpsiac.supabase.co";
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || "sb_publishable_6c-zH_jZkairC_MM2UcvBA_QwfV6MXM"; // the publishable key is public by design
const API_URL = process.env.ANTHROPIC_API_URL || "https://api.anthropic.com/v1/messages";
const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const GROQ_URL = process.env.GROQ_API_URL || "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const REQUIRE_SIGNIN = process.env.REQUIRE_SIGNIN !== "0";
const MAX_MESSAGE = 80000;
const LIMIT = { count: Number(process.env.RATE_LIMIT_PER_HOUR || 12), windowMs: 3600_000 };
const ORIGINS = new Set([
  "https://isp-ahmd-uni-param-flame.vercel.app",
  "https://ispclaude24-maker.github.io",
  ...(process.env.EXTRA_ORIGINS ? process.env.EXTRA_ORIGINS.split(",") : []),
]);

const hits = new Map(); // best effort: one warm instance remembers recent callers
function limited(key) {
  const now = Date.now(), list = (hits.get(key) || []).filter((t) => now - t < LIMIT.windowMs);
  if (list.length >= LIMIT.count) { hits.set(key, list); return true; }
  list.push(now); hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < LIMIT.windowMs)) hits.delete(k);
  return false;
}

async function whoIs(authHeader) {
  const token = /^Bearer (.+)$/.exec(authHeader || "")?.[1];
  if (!token) return null;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const u = await r.json();
    return u?.id ? { id: u.id } : null;
  } catch { return null; }
}

module.exports = async function handler(req, res) {
  const origin = req.headers.origin;
  const allowed = origin && (ORIGINS.has(origin) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin));
  if (allowed) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Vary", "Origin"); }
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "method", message: "Use POST." });
  if (origin && !allowed) return res.status(403).json({ error: "origin", message: "This site may not use the endpoint." });

  const key = process.env.ANTHROPIC_API_KEY;
  const groqKeys = [process.env.GROQ_API_KEY, process.env.GROQ_API_KEY_2].filter(Boolean); // the second one is only tried if the first is busy
  if (!key && !groqKeys.length) return res.status(503).json({ error: "not_configured", message: "Instant answers are not switched on yet. Use the free paste steps." });

  let user = null;
  if (REQUIRE_SIGNIN) {
    user = await whoIs(req.headers.authorization);
    if (!user) return res.status(401).json({ error: "signin", message: "Sign in to get instant answers." });
  }
  const caller = user?.id || req.headers["x-forwarded-for"] || "anon";
  if (limited(caller)) return res.status(429).json({ error: "rate", message: "Too many requests this hour. Try again later, or use the free paste steps." });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const message = body?.message;
  if (typeof message !== "string" || !message.trim()) return res.status(400).json({ error: "bad_request", message: "No evidence was sent." });
  if (message.length > MAX_MESSAGE) return res.status(413).json({ error: "too_big", message: "That case is too large to send. Trim the evidence and try again." });
  // only the agent's own evidence format is accepted, so this is not a general-purpose proxy
  if (!message.includes("<evidence_items>") || !message.includes("<known_patterns>") || !message.includes("<figures>"))
    return res.status(400).json({ error: "bad_request", message: "That is not a LedgerLens case." });

  const schema = JSON.stringify(agent.schema, null, 1);
  const user_message = `${message}\n\n${agent.pasteInstructions.replace("{schema}", schema)}`;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 55_000);
  try {
    const useClaude = !!key;
    const r = useClaude
      ? await fetch(API_URL, {
          method: "POST", signal: ctl.signal,
          headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
          body: JSON.stringify({ model: MODEL, max_tokens: 8000, system: agent.system, messages: [{ role: "user", content: user_message }] }),
        })
      : await (async () => {
          let last;
          for (const gk of groqKeys) {
            last = await fetch(GROQ_URL, {
              method: "POST", signal: ctl.signal,
              headers: { "content-type": "application/json", authorization: `Bearer ${gk}` },
              body: JSON.stringify({ model: GROQ_MODEL, max_tokens: 8000, temperature: 0, response_format: { type: "json_object" },
                messages: [{ role: "system", content: agent.system }, { role: "user", content: user_message }] }),
            });
            if (last.status !== 429 && last.status < 500) break; // busy or down: try the next key
          }
          return last;
        })();
    const data = await r.json().catch(() => null);
    const who = useClaude ? "Claude" : "The free model";
    if (!r.ok) {
      console.error(useClaude ? "anthropic error" : "groq error", r.status, data?.error?.type || data?.error?.code);
      const msg = r.status === 429 || r.status === 529 ? `${who} is busy right now. Try again in a minute, or use the free paste steps.`
        : r.status === 413 ? "That case is too large for the free model. Use the free paste steps."
        : r.status === 401 || r.status === 403 ? "The server's AI key was refused. Use the free paste steps and tell the site owner."
        : `${who} could not answer this time. Try again, or use the free paste steps.`;
      return res.status(502).json({ error: "upstream", message: msg });
    }
    let text, model;
    if (useClaude) {
      if (data.stop_reason === "refusal") return res.status(502).json({ error: "refused", message: "Claude declined to analyse this case." });
      if (data.stop_reason === "max_tokens") return res.status(502).json({ error: "cut_off", message: "Claude's answer was cut off. Try again, or use the free paste steps." });
      text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
      model = data.model || MODEL;
    } else {
      const choice = data?.choices?.[0];
      if (choice?.finish_reason === "length") return res.status(502).json({ error: "cut_off", message: "The answer was cut off. Try again, or use the free paste steps." });
      text = choice?.message?.content || "";
      model = data?.model || GROQ_MODEL;
    }
    if (!text.trim()) return res.status(502).json({ error: "empty", message: `${who} returned no answer. Try again.` });
    return res.status(200).json({ text, model });
  } catch (err) {
    const timedOut = err?.name === "AbortError";
    return res.status(timedOut ? 504 : 502).json({ error: timedOut ? "timeout" : "network", message: timedOut ? "Claude took too long. Try again, or use the free paste steps." : "Could not reach Claude. Try again, or use the free paste steps." });
  } finally { clearTimeout(timer); }
};

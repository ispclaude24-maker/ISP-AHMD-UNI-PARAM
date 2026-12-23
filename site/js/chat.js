// The report chatbot: sends the visitor's question, the report on screen and the last few turns to /api/chat.
import { getClient } from "./auth.js";
import { parseReport, toHtml } from "./report-view.js";

const $ = (id) => document.getElementById(id);
let report = "", history = [], round = 0; // round changes with each new report, so a late answer to an old one is dropped

function add(who, text) {
  const item = document.createElement("div");
  item.className = `chat__msg chat__msg--${who}`;
  if (who === "bot") item.innerHTML = toHtml(parseReport(text)); // toHtml escapes the text
  else item.textContent = text;
  $("chat-log").append(item);
  $("chat-log").scrollTop = $("chat-log").scrollHeight;
  return item;
}

function busy(on) {
  $("chat-send").disabled = on;
  $("chat-log").setAttribute("aria-busy", String(on));
  document.querySelectorAll("[data-ask]").forEach((b) => (b.disabled = on));
}

/** Point the chat at a report. A different report starts a new conversation; "" hides the chat. */
export function setChatReport(text) {
  if (text === report) return;
  report = text; history = []; round++;
  $("chat-log").replaceChildren(); $("chat-q").value = ""; busy(false);
  $("s-chat").hidden = !text;
  if (text) add("bot", "Ask me anything about this report, or what a GST term means.");
}

async function ask(question) {
  if (!question || !report || $("chat-send").disabled) return;
  const mine = round;
  const asked = add("user", question);
  $("chat-q").value = ""; busy(true);
  const wait = add("wait", "Thinking…");
  try {
    const client = await getClient();
    const token = client && (await client.auth.getSession()).data.session?.access_token;
    if (!token) throw new Error("Sign in to use the chatbot.");
    const r = await fetch("/api/chat", { method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ question, report, history }) });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d?.answer) throw new Error(d?.message || "The chatbot could not be reached. Try again.");
    if (mine !== round) return;
    wait.remove(); add("bot", d.answer);
    history = [...history, { role: "user", content: question }, { role: "assistant", content: d.answer }].slice(-6);
  } catch (err) {
    if (mine !== round) return;
    wait.remove(); asked.remove();
    add("error", err instanceof TypeError ? "The chatbot could not be reached. Check your connection and try again." : err.message);
    $("chat-q").value ||= question; // keep the question so it can be sent again
  } finally { if (mine === round) busy(false); }
}

$("chat-form").addEventListener("submit", (e) => { e.preventDefault(); void ask($("chat-q").value.trim()); });
document.querySelectorAll("[data-ask]").forEach((b) => b.addEventListener("click", () => ask(b.textContent)));

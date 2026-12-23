// The report chatbot: sends the visitor's question, the report on screen and the last few turns to /api/chat.
// If the online AI cannot answer, chat-local.js answers from the report instead, so a question never ends in an error.
import { getClient } from "./auth.js";
import { parseReport, toHtml } from "./report-view.js";
import { answerLocally } from "./chat-local.js";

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
  if (text) add("bot", "Ask me anything: this report, GST, or something else.");
}

// the online answer. A dropped connection is tried once more; any other failure is thrown with its reason
async function askOnline(question) {
  const client = await getClient();
  const token = client && (await client.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error("Sign in again to use the online AI.");
  const send = () => fetch("/api/chat", { method: "POST", signal: AbortSignal.timeout?.(30_000),
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ question, report, history }) });
  let r;
  try { r = await send(); }
  catch (err) {
    if (err.name === "TimeoutError") throw new Error("The online AI took too long.");
    await new Promise((go) => setTimeout(go, 800));
    try { r = await send(); } catch { throw new Error("The online AI could not be reached."); }
  }
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.answer) throw new Error(d?.message || "The online AI could not be reached.");
  return d.answer;
}

async function ask(question) {
  if (!question || !report || $("chat-send").disabled) return;
  const mine = round;
  add("user", question);
  $("chat-q").value = ""; busy(true);
  const wait = add("wait", "Thinking…");
  try {
    let answer, why = "";
    try { answer = await askOnline(question); }
    catch (err) { console.warn("chat: answered from the report instead:", err); why = err instanceof TypeError ? "The online AI could not be reached." : err.message; answer = answerLocally(question, report); }
    if (mine !== round) return;
    wait.remove();
    const item = add("bot", answer);
    if (why) {
      const note = document.createElement("p"); note.className = "chat__note";
      note.textContent = `Built-in answer, from this report and a GST glossary. ${why}`;
      item.append(note); $("chat-log").scrollTop = $("chat-log").scrollHeight;
    }
    history = [...history, { role: "user", content: question }, { role: "assistant", content: answer }].slice(-6);
  } finally { if (mine === round) busy(false); }
}

$("chat-form").addEventListener("submit", (e) => { e.preventDefault(); void ask($("chat-q").value.trim()); });
document.querySelectorAll("[data-ask]").forEach((b) => b.addEventListener("click", () => ask(b.textContent)));

// Sends an email from the visitor's own Gmail. The first send opens Google's permission pop-up; the pass it returns lasts about
// an hour, lives only in this page's memory and allows sending only, never reading mail. Nothing goes through our server.
// The Google project behind GOOGLE_CLIENT_ID needs the Gmail API on and this site's address in "Authorized JavaScript origins".
import { GOOGLE_CLIENT_ID } from "./config.js";
import { getClient } from "./auth.js";

const SCOPE = "https://www.googleapis.com/auth/gmail.send";
let pass = null; // { token, until }

let googlePromise = null;
function loadGoogle() {
  googlePromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.onload = () => resolve(window.google.accounts.oauth2);
    s.onerror = () => { googlePromise = null; s.remove(); reject(new Error("Google could not be reached")); };
    document.head.append(s);
  });
  return googlePromise;
}
loadGoogle().catch(() => {}); // ready before the first press, so the browser does not block the pop-up

async function getPass(email) {
  if (pass && pass.until > Date.now()) return pass.token;
  const oauth2 = await loadGoogle();
  return new Promise((resolve, reject) => {
    oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: SCOPE, login_hint: email,
      callback: (r) => {
        if (r.error || !oauth2.hasGrantedAllScopes(r, SCOPE)) return reject(new Error("permission to send was not given in the Google window"));
        pass = { token: r.access_token, until: Date.now() + (r.expires_in - 60) * 1000 };
        resolve(pass.token);
      },
      error_callback: (e) => reject(new Error(e.type === "popup_failed_to_open" ? "the browser blocked Google's pop-up; allow pop-ups for this site and try again" : "the Google window was closed before permission was given")),
    }).requestAccessToken();
  });
}

const base64 = (bytes) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const utf8 = (s) => new TextEncoder().encode(s);

/** The raw message Gmail expects. Exported for testing. */
export function buildMessage({ to, subject, body }) {
  const words = []; let part = ""; // a header word may hold at most 42 bytes before encoding, to keep lines short
  for (const ch of subject.replace(/[\r\n]+/g, " ")) { if (utf8(part + ch).length > 42) { words.push(part); part = ""; } part += ch; }
  words.push(part);
  return [`To: ${to.replace(/[\r\n]+/g, "")}`, `Subject: ${words.map((w) => `=?UTF-8?B?${base64(utf8(w))}?=`).join("\r\n ")}`, "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", base64(utf8(body.replace(/\r?\n/g, "\r\n"))).replace(/.{76}/g, "$&\r\n")].join("\r\n");
}

function whyRefused(status, message) {
  if (/has not been used|is disabled|not been enabled/i.test(message)) return "the Gmail API is not switched on in this site's Google project yet";
  if (status === 401) return "Google's permission ran out; press send again";
  if (status === 429 || /limit|quota/i.test(message)) return "Gmail's sending limit is reached, try again later";
  if (status === 400) return "Gmail did not accept that address or message";
  return `Gmail refused the message (${status})`;
}

/** Sends the email, or throws an Error whose message says why not. */
export async function sendWithGmail({ to, subject, body, run_id = null, supplier_gstin = null }) {
  const client = await getClient();
  const session = client ? (await client.auth.getSession()).data.session : null;
  const token = await getPass(session?.user?.email);
  let r;
  try {
    r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", { method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ raw: base64(utf8(buildMessage({ to, subject, body }))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") }) });
  } catch { throw new Error("Gmail could not be reached"); }
  const d = await r.json().catch(() => null);
  if (!r.ok) { if (r.status === 401) pass = null; throw new Error(whyRefused(r.status, d?.error?.message || "")); }
  // keep a record in the person's own account; a failure here never matters to the send
  if (session) try { await client.from("sent_emails").insert({ run_id, supplier_gstin, to_email: to, subject, body, status: "sent", provider_id: d?.id || null }); } catch { /* not recorded */ }
}

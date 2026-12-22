// Google-only authentication through Supabase Auth.
import { configured, getClient } from "./auth.js";

const button = document.getElementById("google-signin");
const help = document.getElementById("help");
const say = (message, error = false) => {
  help.textContent = message;
  help.classList.toggle("err", error);
};

const hash = new URLSearchParams(location.hash.slice(1));
const query = new URLSearchParams(location.search);
const authError = hash.get("error_description") || query.get("error_description") || query.get("error");
if (authError) say(authError.replace(/\+/g, " "), true);

if (query.get("needed") && !authError) say("Please sign in to open that page.");

if (!configured) {
  button.disabled = true;
  say("Sign-in is not configured. Please contact the LedgerLens administrator.", true);
}

button.addEventListener("click", async () => {
  if (!configured) return;
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  say("Redirecting to Google…");
  try {
    const client = await getClient();
    if (!client) throw new Error("Could not connect to Supabase. Try again.");
    const redirectTo = new URL("index.html", location.href).href;
    const { error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, queryParams: { prompt: "select_account" } },
    });
    if (error) throw error;
  } catch (err) {
    say(err.message || "Google sign-in could not be started.", true);
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
});

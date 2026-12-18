// Sign in or create an account with Supabase Auth (email and password).
import { configured, getClient } from "./auth.js";

const form = document.getElementById("auth");
const email = document.getElementById("email");
const password = document.getElementById("password");
const submit = document.getElementById("submit");
const help = document.getElementById("help");
const switchBtn = document.getElementById("switch");
const switchText = document.getElementById("switch-text");
let mode = "signin";

const say = (text, isError = false) => { help.textContent = text; help.classList.toggle("err", isError); };

if (!configured) {
  [email, password, submit].forEach((el) => { el.disabled = true; });
  switchBtn.disabled = true;
  say("Sign-in is not connected yet: the Supabase project URL and key still need to be added to js/config.js.");
}

switchBtn.addEventListener("click", () => {
  mode = mode === "signin" ? "signup" : "signin";
  submit.textContent = mode === "signin" ? "sign in" : "create account";
  switchText.textContent = mode === "signin" ? "No account yet?" : "Already have one?";
  switchBtn.textContent = mode === "signin" ? "create one" : "sign in instead";
  password.autocomplete = mode === "signin" ? "current-password" : "new-password";
  document.querySelector("h1").textContent = mode === "signin" ? "sign in" : "create an account";
  say("");
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!configured) return;
  const okEmail = email.checkValidity(), okPass = password.checkValidity();
  email.toggleAttribute("aria-invalid", !okEmail);
  password.toggleAttribute("aria-invalid", !okPass);
  if (!okEmail) { say("That email looks incomplete. Write it as name@example.com.", true); email.focus(); return; }
  if (!okPass) { say("The password needs at least 6 characters.", true); password.focus(); return; }

  const client = await getClient();
  if (!client) { say("Could not reach Supabase. Check your connection and try again.", true); return; }
  submit.setAttribute("aria-busy", "true");
  submit.disabled = true;
  try {
    if (mode === "signin") {
      const { error } = await client.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
      if (error) throw error;
      say("Signed in. Taking you to the home page.");
      location.href = "index.html";
    } else {
      const redirect = new URL("index.html", location.href).href;
      const { data, error } = await client.auth.signUp({ email: email.value.trim(), password: password.value, options: { emailRedirectTo: redirect } });
      if (error) throw error;
      say(data.session ? "Account created and signed in." : "Account created. Open the link in the email Supabase sent you, then sign in.");
    }
  } catch (err) {
    say(err.message || "That did not work. Try again in a minute.", true);
  } finally {
    submit.removeAttribute("aria-busy");
    submit.disabled = false;
  }
});

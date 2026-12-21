// Sign in, create an account, reset a forgotten password, or set a new one (Supabase Auth).
import { configured, getClient } from "./auth.js";

// Read the link's hash now, before Supabase consumes it. A password-reset link lands here
// with type=recovery; an expired or reused link lands with an error description.
const hash = new URLSearchParams(location.hash.slice(1));
const cameFromReset = hash.get("type") === "recovery";
const linkError = hash.get("error_description");

const $ = (id) => document.getElementById(id);
const form = $("auth"), email = $("email"), password = $("password"), submit = $("submit");
const help = $("help"), heading = document.querySelector("h1");
const switchBtn = $("switch"), switchText = $("switch-text"), forgotBtn = $("forgot");

const MODES = {
  signin:  { title: "sign in", button: "sign in", email: true, password: true, pwLabel: "password", auto: "current-password", switchText: "No account yet?", switchLabel: "create one", forgot: true },
  signup:  { title: "create an account", button: "create account", email: true, password: true, pwLabel: "password", auto: "new-password", switchText: "Already have one?", switchLabel: "sign in instead", forgot: false },
  forgot:  { title: "reset your password", button: "send reset link", email: true, password: false, switchText: "Remembered it?", switchLabel: "sign in instead", forgot: false },
  recover: { title: "choose a new password", button: "save new password", email: false, password: true, pwLabel: "new password", auto: "new-password", switchText: "", switchLabel: "", forgot: false },
};
let mode = "signin";

const say = (text, isError = false) => { help.textContent = text; help.classList.toggle("err", isError); };

function setMode(next) {
  mode = next;
  const m = MODES[mode];
  heading.textContent = m.title;
  submit.textContent = m.button;
  $("email-field").hidden = !m.email;
  email.required = m.email;
  $("password-field").hidden = !m.password;
  password.required = m.password;
  if (m.password) { $("password-label").textContent = m.pwLabel; password.autocomplete = m.auto; }
  switchText.textContent = m.switchText;
  switchBtn.textContent = m.switchLabel;
  switchBtn.parentElement.hidden = !m.switchLabel;
  $("forgot-row").hidden = !m.forgot;
  say("");
}

if (!configured) {
  [email, password, submit, switchBtn, forgotBtn].forEach((el) => { el.disabled = true; });
  say("Sign-in is not connected yet: the Supabase project URL and key still need to be added to js/config.js.");
} else if (cameFromReset) {
  setMode("recover");
  password.focus();
} else if (linkError) {
  say(linkError.replace(/\+/g, " ") + ". Ask for a new link with \u201cforgot your password?\u201d.", true);
}

switchBtn.addEventListener("click", () => setMode(mode === "signin" ? "signup" : "signin"));
forgotBtn.addEventListener("click", () => { setMode("forgot"); email.focus(); });

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!configured) return;
  const m = MODES[mode];
  if (m.email && !email.checkValidity()) {
    email.setAttribute("aria-invalid", "true");
    say("That email looks incomplete. Write it as name@example.com.", true); email.focus(); return;
  }
  email.removeAttribute("aria-invalid");
  if (m.password && !password.checkValidity()) {
    password.setAttribute("aria-invalid", "true");
    say("The password needs at least 6 characters.", true); password.focus(); return;
  }
  password.removeAttribute("aria-invalid");

  const client = await getClient();
  if (!client) { say("Could not reach Supabase. Check your connection and try again.", true); return; }
  submit.setAttribute("aria-busy", "true");
  submit.disabled = true;
  const here = new URL("login.html", location.href).href.split("#")[0];
  try {
    if (mode === "signin") {
      const { error } = await client.auth.signInWithPassword({ email: email.value.trim(), password: password.value });
      if (error) throw error;
      say("Signed in. Taking you to the home page.");
      location.href = "index.html";
    } else if (mode === "signup") {
      const { data, error } = await client.auth.signUp({ email: email.value.trim(), password: password.value, options: { emailRedirectTo: new URL("index.html", location.href).href } });
      if (error) throw error;
      say(data.session ? "Account created and signed in." : "Account created. Open the link in the email we sent you, then sign in.");
    } else if (mode === "forgot") {
      const { error } = await client.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: here });
      if (error) throw error;
      say("If that email has an account, a reset link is on its way. Open it on this device.");
    } else if (mode === "recover") {
      const { data } = await client.auth.getSession();
      if (!data.session) throw new Error("This reset link has expired or was already used. Ask for a new one");
      const { error } = await client.auth.updateUser({ password: password.value });
      if (error) throw error;
      password.value = "";
      say("Password changed. You are signed in. Taking you to the home page.");
      history.replaceState(null, "", here);
      setTimeout(() => { location.href = "index.html"; }, 1200);
    }
  } catch (err) {
    say(err.message || "That did not work. Try again in a minute.", true);
  } finally {
    submit.removeAttribute("aria-busy");
    submit.disabled = false;
  }
});

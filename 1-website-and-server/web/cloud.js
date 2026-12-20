// ===== Cloud sign-in (Supabase Auth). Active only when /api/config says authMode === "supabase". =====
// Talks to Supabase's login service directly with its PUBLIC key (that key is designed to be public and can do nothing on its own).
// Everything else goes through RemDesk's own API, which checks every request. No third-party library is used.
//   * Links from emails (confirm / reset) are read once from the address bar, then removed from it.
//   * The session is kept in this browser's local storage, like most web apps; the page's strict CSP (no inline script) protects it.

const CLOUD = { on: false, url: "", anon: "", rt: "", exp: 0, flight: null, notice: "", mfa: null };
const SKEY = "remdesk:session";
const TOKEN_OK = t => typeof t === "string" && t.length >= 20 && t.length <= 4096 && /^[\w.\-]+$/.test(t);

function cloudConfigure(c) {
  if (!(c && c.authMode === "supabase" && c.cloud && /^(https:\/\/[^\s/]+|http:\/\/localhost(:\d+)?)$/.test(c.cloud.supabaseUrl || "") && c.cloud.anonKey)) return;
  CLOUD.on = true; CLOUD.url = c.cloud.supabaseUrl.replace(/\/$/, ""); CLOUD.anon = c.cloud.anonKey; document.body.classList.add("cloud");
}
async function gt(path, { method = "POST", body, token } = {}) {
  let r; try { r = await fetch(CLOUD.url + "/auth/v1/" + path, { method, headers: { apikey: CLOUD.anon, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  catch (e) { throw Object.assign(new Error("Can’t reach the sign-in service. Check your connection and try again."), { code: "network" }); }
  let d = {}; try { d = await r.json(); } catch (e) { /* empty body */ }
  if (!r.ok) throw Object.assign(new Error(friendlyAuth(d)), { code: d.error_code || d.code || "", status: r.status });
  return d;
}
function friendlyAuth(d) {
  const c = d.error_code || d.code || "";
  if (c === "invalid_credentials") return "Incorrect email or password.";
  if (c === "email_not_confirmed") return "Please confirm your email first. Check your inbox for the link.";
  if (c === "weak_password") return "Choose a stronger password (at least 8 characters).";
  if (/rate_limit/.test(c) || d.status === 429) return "Too many attempts. Please wait a few minutes and try again.";
  if (c === "mfa_verification_failed") return "That code is not right. Try the newest code in your authenticator app.";
  if (c === "user_banned") return "This account is suspended.";
  return d.msg || d.error_description || d.message || "Something went wrong. Please try again.";
}

// ---------- session ----------
function cloudStore(r) {
  if (!r || !TOKEN_OK(r.access_token)) throw new Error("The sign-in service sent an unexpected reply.");
  CLOUD.rt = r.refresh_token || ""; CLOUD.exp = Date.now() + Math.max(60, +r.expires_in || 3600) * 1000 - 30000; TOKEN = r.access_token;
  localStorage.setItem(SKEY, JSON.stringify({ at: TOKEN, rt: CLOUD.rt, exp: CLOUD.exp }));
}
function cloudLoad() { try { const s = JSON.parse(localStorage.getItem(SKEY) || "null"); if (s && TOKEN_OK(s.at)) { TOKEN = s.at; CLOUD.rt = String(s.rt || ""); CLOUD.exp = +s.exp || 0; } } catch (e) { /* ignore a damaged value */ } }
function cloudClear() { CLOUD.rt = ""; CLOUD.exp = 0; TOKEN = ""; localStorage.removeItem(SKEY); localStorage.removeItem("passpathToken"); }
async function cloudFresh() {   // called before every API request: renews the session shortly before it expires
  if (!CLOUD.on || !TOKEN || !CLOUD.rt || Date.now() < CLOUD.exp) return;
  if (!CLOUD.flight) CLOUD.flight = gt("token?grant_type=refresh_token", { body: { refresh_token: CLOUD.rt } }).then(cloudStore).catch(e => { if (e.code !== "network") cloudClear(); }).finally(() => { CLOUD.flight = null; });
  await CLOUD.flight;
}
async function cloudSignOut() { if (!CLOUD.on) return; try { if (TOKEN) await gt("logout", { token: TOKEN }); } catch (e) { /* best effort */ } cloudClear(); }

// ---------- arriving from an email link ----------
async function cloudBoot() {
  if (!CLOUD.on) return; cloudLoad();
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ""));
  const clean = () => history.replaceState(null, "", location.pathname + (q.get("shared") ? "?shared=" + encodeURIComponent(q.get("shared")) : ""));
  const bad = h.get("error_description") || q.get("error_description");
  if (bad) { CLOUD.notice = String(bad).replace(/\+/g, " ").slice(0, 200); clean(); return; }
  const code = q.get("code");
  const at = h.get("access_token"); if (at && TOKEN_OK(at)) {
    const type = h.get("type") || ""; try { cloudStore({ access_token: at, refresh_token: h.get("refresh_token") || "", expires_in: h.get("expires_in") }); } catch (e) { clean(); return; }
    clean(); if (type === "recovery") CLOUD.recovering = true;
  } else if (code) clean();
}

// ---------- the sign-in form ----------
async function cloudAuthSubmit(e) {
  e.preventDefault(); const up = authKind === "up", m = $("authMsg"), email = $("aEmail").value.trim().toLowerCase(), pw = $("aPass").value; $("resendBtn").hidden = true;
  if (up && !$("aConsent").checked) { m.textContent = "Please read and tick every box to continue."; return; }
  if (up && pw.length < 8) { m.textContent = "Use at least 8 characters."; return; }
  if (up && pw !== $("aPass2").value) { m.textContent = "The two passwords are different. Please retype them."; $("aPass2").focus(); return; }
  m.textContent = "One moment…";
  try {
    if (up) {
      const r = await gt("signup", { body: { email, password: pw, data: { name: $("aName").value.trim().slice(0, 80) } } });
      localStorage.setItem("remdesk:consent:" + email, "1");   // remembered so the Terms are recorded on the first sign-in
      if (r.access_token) { await cloudFinish(r, email); return; }
      // No email confirmation is needed: if the server did not log the student in by itself, log in now with the same details.
      try { const s = await gt("token?grant_type=password", { body: { email, password: pw } }); await cloudFinish(s, email); return; }
      catch (e2) {
        if (e2.code === "email_not_confirmed") { setAuthMode("in"); $("aPass").value = ""; $("aPass2").value = ""; m.textContent = "Your account was created, but this site still asks for email confirmation. Open the link we emailed you, then log in, or tell the RemDesk administrator."; return; }   // switch mode first: it clears the message
        localStorage.removeItem("remdesk:consent:" + email); throw new Error(e2.code === "network" ? e2.message : "We could not create that account. If you already have one, choose Log in instead.");
      }
    }
    const r = await gt("token?grant_type=password", { body: { email, password: pw } });
    const factor = (r.user && r.user.factors || []).find(f => f.factor_type === "totp" && f.status === "verified");
    if (factor) { CLOUD.mfa = { session: r, factorId: factor.id, email, enrolling: false }; openMfa(false); m.textContent = ""; return; }
    await cloudFinish(r, email);
  } catch (err) { m.textContent = err.message; if (err.code === "email_not_confirmed") $("resendBtn").hidden = false; }
}
async function cloudFinish(r, email) {
  cloudStore(r); const d = await api("/api/me");
  if (d.needsConsent && !(await needConsent(d.user))) return;
  $("aPass").value = ""; $("aPass2").value = ""; await finishAuth({ token: TOKEN, user: d.user });
}
async function needConsent(u) {   // true when consent is on record (recording it first if the student ticked the box earlier)
  const k = "remdesk:consent:" + (u.email || "");
  if (localStorage.getItem(k)) { try { await api("/api/me/consent", { method: "POST", body: JSON.stringify({ accept: true }) }); localStorage.removeItem(k); return true; } catch (e) { /* fall through to the dialog */ } }
  showM("authM", false); showM("consentM", true); return false;
}
async function cloudForgot() {
  const m = $("authMsg"), email = $("aEmail").value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { m.textContent = "Type your email above, then tap “Forgot password?” again."; return; }
  try { await gt("recover?redirect_to=" + encodeURIComponent(location.origin + "/"), { body: { email } }); } catch (e) { if (e.code === "network") { m.textContent = e.message; return; } }
  m.textContent = "If that email has an account, we sent a link to reset the password.";   // same message either way: no account guessing
}
async function cloudResend() { const email = $("aEmail").value.trim().toLowerCase(); try { await gt("resend", { body: { type: "signup", email } }); } catch (e) { /* same reply either way */ } $("authMsg").textContent = "If that email is waiting for confirmation, we sent the link again."; }
async function cloudResetPassword() {
  const a = $("rsPass").value, b = $("rsPass2").value, m = $("rsMsg"); if (a.length < 8) { m.textContent = "Use at least 8 characters."; return; } if (a !== b) { m.textContent = "The two passwords are different."; return; }
  try { await gt("user", { method: "PUT", body: { password: a }, token: TOKEN }); showM("resetM", false); CLOUD.recovering = false; toast("Password changed."); await checkSession(); } catch (e) { m.textContent = e.message; }
}

// ---------- two-step verification (authenticator app) ----------
function openMfa(enrolling, secret) {
  $("mfaTitle").textContent = enrolling ? "Set up two-step verification" : "Two-step verification"; $("mfaEnroll").hidden = !enrolling; $("mfaSecret").textContent = secret || ""; $("mfaCode").value = ""; $("mfaMsg").textContent = "";
  $("mfaIntro").textContent = enrolling ? "Add RemDesk to an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…) using the key below, then type the 6-digit code it shows." : "Type the 6-digit code from your authenticator app.";
  showM("authM", false); showM("mfaM", true); setTimeout(() => $("mfaCode").focus(), 50);
}
async function mfaEnroll() {
  if (!CLOUD.on || !TOKEN) { toast("Sign in first."); return; }
  try { const r = await gt("factors", { body: { factor_type: "totp", friendly_name: "RemDesk " + Date.now() }, token: TOKEN }); CLOUD.mfa = { session: null, factorId: r.id, email: ME && ME.email, enrolling: true }; openMfa(true, (r.totp && r.totp.secret) || ""); }
  catch (e) { toast(e.message); }
}
async function mfaVerify() {
  const m = $("mfaMsg"), code = $("mfaCode").value.replace(/\s/g, ""), s = CLOUD.mfa; if (!s) return; if (!/^\d{6}$/.test(code)) { m.textContent = "Type the 6 digits."; return; }
  const tok = s.session ? s.session.access_token : TOKEN;
  try {
    const ch = await gt("factors/" + s.factorId + "/challenge", { body: {}, token: tok }), r = await gt("factors/" + s.factorId + "/verify", { body: { challenge_id: ch.id, code }, token: tok });
    showM("mfaM", false); CLOUD.mfa = null;
    if (s.enrolling) { cloudStore(r); toast("Two-step verification is on for this account."); } else await cloudFinish(r, s.email);
  } catch (e) { m.textContent = e.message; }
}

const RD4_ACT = {
  cloudForgot, cloudResend, cloudResetPassword, mfaVerify, mfaEnroll,
  consentYes: async () => { try { await api("/api/me/consent", { method: "POST", body: JSON.stringify({ accept: true }) }); showM("consentM", false); await checkSession(); } catch (e) { $("consentMsg").textContent = e.message; } },
  consentNo: async () => { showM("consentM", false); await cloudSignOut(); openAuth("in"); },
};

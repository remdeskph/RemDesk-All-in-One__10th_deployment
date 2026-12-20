// Local (development / test) sign-in: email + password, with signed tokens. NOT used in production, where Supabase Auth does this.
import crypto from "node:crypto";
import { err, json, readJson, str, isEmail } from "./http.js";
const hashPw = pw => { const s = crypto.randomBytes(16); return s.toString("hex") + ":" + crypto.scryptSync(pw, s, 64).toString("hex"); };
const checkPw = (pw, stored) => { const [s, h] = String(stored || "").split(":"); if (!s || !h) return false; const a = crypto.scryptSync(pw, Buffer.from(s, "hex"), 64), b = Buffer.from(h, "hex"); return a.length === b.length && crypto.timingSafeEqual(a, b); };
export function createLocalAuth({ store, env }) {
  let SECRET = env.SESSION_SECRET; if (!SECRET) { console.warn("WARNING: SESSION_SECRET not set; sessions reset on restart."); SECRET = crypto.randomBytes(32).toString("hex"); }
  const mac = b => crypto.createHmac("sha256", SECRET).update(b).digest("base64url");
  const sign = p => { const b = Buffer.from(JSON.stringify(p)).toString("base64url"); return b + "." + mac(b); };
  const parse = t => { const [b, s] = String(t).split("."); if (!b || !s) return null; const e = mac(b); if (s.length !== e.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(e))) return null; try { const p = JSON.parse(Buffer.from(b, "base64url")); return p.exp > Date.now() ? p : null; } catch { return null; } };
  const issue = u => sign({ sub: u.id, exp: Date.now() + 7 * 864e5 });
  const idOf = u => ({ id: u.id, email: u.email, emailVerified: true, provider: u.google_sub ? "google" : "email", aal: "aal1", name: u.name, consentAt: u.consent_at || 0 });
  return {
    async verify(token) { const p = parse(token); if (!p) return null; const u = (await store.select("local_users", { eq: { id: p.sub }, limit: 1 }))[0]; return u ? idOf(u) : null; },
    async seedAdmin() {
      if (!(env.ADMIN_EMAIL && env.ADMIN_PASSWORD)) { console.warn("No ADMIN_EMAIL/ADMIN_PASSWORD set: no admin account will exist."); return; }
      const email = env.ADMIN_EMAIL.toLowerCase(); if (!(await store.select("local_users", { eq: { email }, limit: 1 })).length) await store.insert("local_users", { id: crypto.randomUUID(), email, name: "Admin", pw: hashPw(env.ADMIN_PASSWORD), google_sub: "", consent_at: Date.now(), created_at: Date.now() });
    },
    async routes(request, url, { ip, limited, viewFor }) {
      const m = request.method, p = url.pathname; if (m !== "POST" || !p.startsWith("/api/auth/")) return null;
      if (p === "/api/auth/register") {
        if (await limited("reg:" + ip, 10, 36e5)) throw err(429, "Too many attempts. Try again later.");
        const b = await readJson(request), email = str(b.email, 200).toLowerCase();
        if (!isEmail(email)) throw err(400, "Enter a valid email."); if (String(b.password || "").length < 8) throw err(400, "Password must be at least 8 characters.");
        if (b.consent !== true) throw err(400, "Please accept the Terms of Use, Privacy Notice and Disclaimer to create an account.");
        if ((await store.select("local_users", { eq: { email }, limit: 1 })).length) throw err(409, "An account with this email already exists.");
        const u = await store.insert("local_users", { id: crypto.randomUUID(), email, name: str(b.name, 100), pw: hashPw(String(b.password)), google_sub: "", consent_at: Date.now(), created_at: Date.now() });
        return json(201, { token: issue(u), user: await viewFor(idOf(u)) });
      }
      if (p === "/api/auth/login") {
        if (await limited("login:" + ip, 10, 9e5)) throw err(429, "Too many attempts. Try again in 15 minutes.");
        const b = await readJson(request), email = str(b.email, 200).toLowerCase(), u = (await store.select("local_users", { eq: { email }, limit: 1 }))[0];
        if (!u || !u.pw || !checkPw(String(b.password || ""), u.pw)) throw err(401, "Incorrect email or password.");
        return json(200, { token: issue(u), user: await viewFor(idOf(u)) });
      }
      return null;
    },
  };
}

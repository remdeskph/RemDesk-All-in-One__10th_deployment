// Verifies a Supabase access token by asking Supabase itself (GET /auth/v1/user). That also catches signed-out / banned sessions,
// which checking a token's signature locally would miss. Results are cached for a few seconds only.
import { err, isUuid } from "./http.js";
const b64urlJson = s => { try { const p = s.replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p + "=".repeat((4 - p.length % 4) % 4)), c => c.charCodeAt(0)))); } catch { return null; } };
export class SupabaseAuth {
  constructor({ url, anonKey, fetchFn = fetch, cacheMs = 5000 }) {
    if (!url || !anonKey) throw new Error("SupabaseAuth needs SUPABASE_URL and SUPABASE_ANON_KEY.");
    this.url = url.replace(/\/$/, ""); this.anonKey = anonKey; this.fetch = fetchFn.bind(globalThis); this.cacheMs = cacheMs; this.cache = new Map();
  }
  // opts.fresh = true skips the short cache (used for every admin action, so a signed-out or banned admin is refused at once).
  async verify(token, opts = {}) {
    if (typeof token !== "string" || token.length < 20 || token.length > 4096 || /[\s,;"']/.test(token)) return null;
    const hit = opts.fresh ? null : this.cache.get(token); if (hit && hit.exp > Date.now()) return hit.id;
    let r;
    try { r = await this.fetch(this.url + "/auth/v1/user", { headers: { apikey: this.anonKey, authorization: "Bearer " + token }, signal: AbortSignal.timeout(6000) }); }
    catch (e) {
  console.error("[auth] Supabase fetch failed:", e?.name, e?.message);
  throw err(503, "The sign-in service is unreachable. Try again in a moment.");
}
    if (r.status === 401 || r.status === 403 || r.status === 400) return null;
   if (!r.ok) {
  console.error("[auth] Supabase returned HTTP", r.status);
  throw err(503, "The sign-in service is unavailable. Try again in a moment.");
}
    let u; try { u = await r.json(); } catch { return null; }
    if (!u || !isUuid(u.id)) return null;
    const claims = b64urlJson(token.split(".")[1] || "") || {}, meta = u.user_metadata || {};
    const id = { id: u.id, email: String(u.email || "").toLowerCase(), emailVerified: !!(u.email_confirmed_at || u.confirmed_at), provider: (u.app_metadata && u.app_metadata.provider) || "email", aal: claims.aal || "aal1", name: String(meta.name || meta.full_name || "") };
    if (this.cache.size > 500) this.cache.delete(this.cache.keys().next().value);
    this.cache.set(token, { id, exp: Date.now() + this.cacheMs }); return id;
  }
}

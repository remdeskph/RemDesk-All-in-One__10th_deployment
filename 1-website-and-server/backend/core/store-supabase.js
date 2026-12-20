// SupabaseStore: talks to Supabase's REST API (PostgREST) using the SERVICE key, which lives only in server-side secrets.
// The browser never sees this key and never talks to these tables. The tables live in a private schema ("app") that the public
// (anon / signed-in) roles cannot even see; see supabase/schema.sql.
// Injection safety: table and column names come only from our own code. Values are URL-encoded; "in" lists are quoted and escaped.
import { StoreError } from "./errors.js";
const MAX_LIMIT = 5000;
const quoteIn = v => '"' + String(v).replace(/[\u0000-\u001f]/g, "").replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
export class SupabaseStore {
  get kind() { return "supabase"; }
  constructor({ url, key, schema = "app", fetchFn = fetch, timeoutMs = 8000 }) {
    if (!url || !key) throw new Error("SupabaseStore needs SUPABASE_URL and SUPABASE_SERVICE_KEY.");
   this.base = url.replace(/\/$/, "") + "/rest/v1"; this.key = key; this.schema = schema; this.fetch = fetchFn.bind(globalThis); this.timeoutMs = timeoutMs;
  }
  headers(extra = {}) {
    const h = { apikey: this.key, "accept-profile": this.schema, "content-profile": this.schema, ...extra };
    if (this.key.startsWith("eyJ")) h.authorization = "Bearer " + this.key;   // legacy JWT-style service_role key; new secret keys go in apikey only
    return h;
  }
  filters(q) {
    const p = [], add = (op, obj) => { for (const [k, v] of Object.entries(obj || {})) p.push(k + "=" + op + "." + encodeURIComponent(String(v))); };
    add("eq", q.eq); add("neq", q.ne); add("lt", q.lt); add("lte", q.lte); add("gt", q.gt); add("gte", q.gte);
    for (const [k, v] of Object.entries(q.ilike || {})) p.push(k + "=ilike.*" + encodeURIComponent(String(v).replace(/[%*\\,()"\u0000-\u001f]/g, "")) + "*");   // case-insensitive "contains"; wildcard and list characters are removed from the value
    for (const [k, v] of Object.entries(q.in || {})) p.push(k + "=in.(" + v.map(quoteIn).map(encodeURIComponent).join(",") + ")");
    return p;
  }
  async call(method, path, { body, prefer } = {}) {
    let r;
    try { r = await this.fetch(this.base + path, { method, headers: this.headers({ "content-type": "application/json", ...(prefer ? { prefer } : {}) }), body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(this.timeoutMs) }); }
    catch (e) {
  console.error("[store] fetch failed:", e?.name, e?.message);
  throw new StoreError("unreachable", 503);
}
    if (r.status === 409) throw new StoreError("conflict", 409);
    if (!r.ok) { let t = ""; try { t = (await r.text()).slice(0, 300); } catch {} console.error("[store] " + method + " " + path.split("?")[0] + " -> " + r.status + " " + t); throw new StoreError("db_error", r.status); }
    if (r.status === 204) return null; try { return await r.json(); } catch { return null; }
  }
  async select(table, q = {}) {
    const p = this.filters(q); p.push("select=*");
    if (q.order) p.push("order=" + encodeURIComponent(q.order[0]) + "." + (q.order[1] === "desc" ? "desc" : "asc"));
    p.push("limit=" + Math.min(q.limit || MAX_LIMIT, MAX_LIMIT));
    return (await this.call("GET", "/" + table + "?" + p.join("&"))) || [];
  }
  async insert(table, row) { const d = await this.call("POST", "/" + table, { body: row, prefer: "return=representation" }); return Array.isArray(d) ? d[0] : d; }
  needFilter(q) { const p = this.filters(q); if (!p.length) throw new StoreError("filter_required", 500); return p; }
  async update(table, q, patch) { return (await this.call("PATCH", "/" + table + "?" + this.needFilter(q).join("&"), { body: patch, prefer: "return=representation" })) || []; }
  async delete(table, q) { return ((await this.call("DELETE", "/" + table + "?" + this.needFilter(q).join("&"), { prefer: "return=representation" })) || []).length; }
  async rateHit(key, windowMs, max) { const d = await this.call("POST", "/rpc/rl_hit", { body: { p_key: key, p_window_ms: windowMs, p_max: max } }); return d === true; }
  async sweep() { /* handled by a scheduled SQL job; see supabase/schema.sql */ }
}

// MemoryStore: the same table API as the Supabase store, kept in memory and (optionally) in a JSON file.
// Used for local development and for the test-suite. Production uses SupabaseStore.
import fs from "node:fs";
import { StoreError } from "./errors.js";
export { StoreError };
const TABLES = ["local_users", "profiles", "categories", "posts", "comments", "post_helpful", "follows", "community_reports", "shared_notes", "share_reports", "business", "audit_log", "rate_limits", "alerts", "announcements", "support_tickets", "system_issues", "site_views", "schema_migrations", "backup_log", "conversations", "messages", "message_blocks", "dm_settings"];
const UNIQUE = {   // mirrors the unique constraints in supabase/schema.sql
  local_users: [r => r.id, r => r.email], profiles: [r => r.id], categories: [r => r.id, r => String(r.name).toLowerCase()], posts: [r => r.id], comments: [r => r.id],
  post_helpful: [r => r.post_id + "|" + r.user_id], follows: [r => r.follower_id + "|" + r.followee_id], community_reports: [r => r.id], shared_notes: [r => r.id], share_reports: [r => r.id], business: [r => r.id], audit_log: [r => r.id],
  alerts: [r => r.id], announcements: [r => r.id], support_tickets: [r => r.id], system_issues: [r => r.id], site_views: [r => r.day + "|" + r.page], schema_migrations: [r => r.id], backup_log: [r => r.id],
  conversations: [r => r.id, r => r.user_a + "|" + r.user_b], messages: [r => r.id], message_blocks: [r => r.blocker_id + "|" + r.blocked_id], dm_settings: [r => r.user_id],
};
const clone = x => structuredClone(x);
export class MemoryStore {
  get kind() { return "local"; }
  constructor({ file } = {}) {
    this.file = file || ""; this.t = Object.fromEntries(TABLES.map(n => [n, []]));
    if (this.file) { try { const d = JSON.parse(fs.readFileSync(this.file, "utf8")); for (const n of TABLES) if (Array.isArray(d[n])) this.t[n] = d[n]; } catch {} }
  }
  persist() { if (!this.file) return; const tmp = this.file + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(this.t)); fs.renameSync(tmp, this.file); }
  rows(table) { const r = this.t[table]; if (!r) throw new StoreError("unknown_table", 500); return r; }
  match(r, q) {
    for (const [k, v] of Object.entries(q.eq || {})) if (r[k] !== v) return false;
    for (const [k, v] of Object.entries(q.ne || {})) if (r[k] === v) return false;
    for (const [k, v] of Object.entries(q.lt || {})) if (!(r[k] < v)) return false;
    for (const [k, v] of Object.entries(q.lte || {})) if (!(r[k] <= v)) return false;
    for (const [k, v] of Object.entries(q.gt || {})) if (!(r[k] > v)) return false;
    for (const [k, v] of Object.entries(q.gte || {})) if (!(r[k] >= v)) return false;
    for (const [k, v] of Object.entries(q.in || {})) if (!v.includes(r[k])) return false;
    for (const [k, v] of Object.entries(q.ilike || {})) if (!String(r[k] ?? "").toLowerCase().includes(String(v).toLowerCase())) return false;   // case-insensitive "contains"
    return true;
  }
  async select(table, q = {}) {
    let rows = this.rows(table).filter(r => this.match(r, q));
    if (q.order) { const [c, d] = q.order; rows = rows.slice().sort((a, b) => (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0) * (d === "desc" ? -1 : 1)); }
    if (q.limit) rows = rows.slice(0, q.limit);
    return rows.map(clone);
  }
  async insert(table, row) {
    const rows = this.rows(table), r = clone(row);
    if (table === "categories" && r.id === undefined) r.id = Math.max(0, ...rows.map(x => x.id)) + 1;
    if (table === "audit_log" && r.id === undefined) r.id = rows.length + 1;
    for (const key of UNIQUE[table] || []) if (rows.some(x => key(x) === key(r))) throw new StoreError("conflict", 409);
    rows.push(r); this.persist(); return clone(r);
  }
  guard(q) { if (!["eq", "ne", "lt", "lte", "gt", "gte", "in"].some(k => q[k] && Object.keys(q[k]).length)) throw new StoreError("filter_required", 500); }
  async update(table, q, patch) { this.guard(q); const out = []; for (const r of this.rows(table)) if (this.match(r, q)) { Object.assign(r, clone(patch)); out.push(clone(r)); } this.persist(); return out; }
  async delete(table, q) { this.guard(q); const rows = this.rows(table), keep = rows.filter(r => !this.match(r, q)), n = rows.length - keep.length; this.t[table] = keep; this.persist(); return n; }
  // Fixed-window counter. Returns true when the limit is EXCEEDED.
  async rateHit(key, windowMs, max) {
    const now = Date.now(), rows = this.rows("rate_limits"); let r = rows.find(x => x.key === key);
    if (!r || now - r.window_start >= windowMs) { if (r) { r.window_start = now; r.count = 1; } else rows.push({ key, window_start: now, count: 1 }); return 1 > max; }
    r.count++; return r.count > max;
  }
  async sweep() { const cut = Date.now() - 36e5; this.t.rate_limits = this.t.rate_limits.filter(r => r.window_start > cut); }
}

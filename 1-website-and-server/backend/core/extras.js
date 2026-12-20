// RemDesk admin extras: Alerts, Announcements, Support tickets, System issues and Web analytics.
// Same rules as app.js: the server decides who may do what, input is validated here, students' text is plain text, admin actions are audit-logged.
// createExtras() returns { raise, recordIssue, handle }. app.js calls handle() for the routes below and raise() / recordIssue() from its hooks.
import { err, json, readJson, isUuid } from "./http.js";
import { cleanText, linkProblem } from "../community.js";
import { scanText, excerptOf } from "../safety.js";
import { APP_VERSION, BACKEND_VERSION, MIGRATIONS, RELEASES } from "./version.js";

export const HELD_MSG = "Thank you. This is waiting for a moderator to look at it before other students can see it.";
const DAY = 864e5;
const PAGES = new Set(["dashboard", "exams", "learning", "practice", "mock", "progress", "subscription", "intelligence", "grades", "messages", "community", "lessons", "attachments", "calendar", "trash", "subjects", "favorites", "profile", "book", "privacy", "terms"]);
const KINDS = { event: "Event", system: "System update", shoutout: "Student shout-out", general: "General" };
const SUPPORT_CATS = ["technical", "account", "billing", "other"];
const intParam = (v, d = 0) => { if (v === null || v === undefined || v === "") return d; const n = Number(v); return Number.isFinite(n) && Number.isInteger(n) && n >= 0 && n < 1e15 ? n : d; };
// Server tables that hold students' and admins' data and go into a backup. Not included: local_users (password hashes, local development only) and rate_limits (temporary counters).
const BACKUP_TABLES = ["profiles", "categories", "posts", "comments", "post_helpful", "follows", "community_reports", "shared_notes", "share_reports", "business", "audit_log", "alerts", "announcements", "support_tickets", "system_issues", "site_views", "schema_migrations", "backup_log"];
const BACKUP_ROWS = 5000, BACKUP_FRESH_MS = 24 * 36e5;
const dayStr = ts => new Date(ts).toISOString().slice(0, 10);

export function createExtras({ store, user, audit, limited, now }) {
  const bad = (msg, code) => json(400, { error: msg, ...(code ? { code } : {}) });
  const who = async ids => { const u = [...new Set(ids.filter(isUuid))]; return u.length ? await store.select("profiles", { in: { id: u } }) : []; };
  const person = (profs, id) => { const p = profs.find(x => x.id === id); return p ? { id: p.id, name: p.name || "(no name)", email: p.email, plan: p.plan, suspended: !!p.suspended && (!p.suspended_until || p.suspended_until > now()) } : null; };

  // ---------- alerts ----------
  async function raise({ kind, level, source, userId = "", targetId = "", summary, excerpt = "", held = false, dedupeMs = 0 }) {
    try {
      if (dedupeMs) { const dup = await store.select("alerts", { eq: { kind, user_id: userId, source, status: "open" }, gte: { created_at: now() - dedupeMs }, limit: 1 }); if (dup.length) return dup[0]; }
      return await store.insert("alerts", { id: crypto.randomUUID(), kind, level, source, user_id: String(userId || ""), target_id: String(targetId || ""), summary: String(summary).slice(0, 200), excerpt: String(excerpt).slice(0, 1200), held: !!held, status: "open", created_at: now(), decided_by: "", decided_at: 0, decision_note: "" });
    } catch (e) { console.error("[alerts] could not record an alert:", e && e.message); return null; }   // never let a failed alert break the request; callers that hold content do so whether or not this worked
  }
  // Scan text a student is sending. Returns { level, hold } and records the alert.
  async function screen({ text, userId, source, targetId = "", extra = "" }) {
    const sc = scanText(text); if (!sc.level) return { level: "", hold: false };
    const hold = sc.level === "critical";
    await raise({ kind: "threat", level: sc.level, source, userId, targetId, summary: sc.labels.join(" · "), excerpt: excerptOf(extra, text), held: hold && (source === "post" || source === "comment") });
    return { level: sc.level, hold };
  }

  // ---------- system issues ----------
  async function recordIssue(route, message) {
    try {
      const msg = String(message || "Unknown error").replace(/\s+/g, " ").slice(0, 300), rt = String(route).slice(0, 120), t = now();
      const had = (await store.select("system_issues", { eq: { route: rt, message: msg, status: "open" }, limit: 1 }))[0];
      if (had) await store.update("system_issues", { eq: { id: had.id } }, { count: had.count + 1, last_seen: t });
      else await store.insert("system_issues", { id: crypto.randomUUID(), route: rt, message: msg, count: 1, first_seen: t, last_seen: t, status: "open" });
    } catch (e) { /* the place we would write to may be what is broken; never make things worse */ }
  }

  async function handle(request, url, m, p, info) {
    const sp = url.searchParams;

    // ===== public / student side =====
    if (m === "GET" && p === "/api/version") return json(200, { app: APP_VERSION, backend: BACKEND_VERSION });   // for a quick check after a deploy; reveals nothing sensitive
    if (m === "POST" && p === "/api/hit") {   // page views for the admin's web analytics. A page name and a day count only: no cookie, no IP address, no account is stored.
      if (await limited("hit:" + info.ip, 300, 36e5)) return json(204, {});
      const b = await readJson(request, 500), page = typeof b.page === "string" && PAGES.has(b.page) ? b.page : ""; if (!page) return json(204, {});
      const day = dayStr(now()), cur = (await store.select("site_views", { eq: { day, page }, limit: 1 }))[0];
      try { if (cur) await store.update("site_views", { eq: { day, page } }, { views: cur.views + 1 }); else await store.insert("site_views", { day, page, views: 1 }); }
      catch { const again = (await store.select("site_views", { eq: { day, page }, limit: 1 }))[0]; if (again) await store.update("site_views", { eq: { day, page } }, { views: again.views + 1 }); }
      return json(204, {});
    }
    if (m === "GET" && p === "/api/announcements") {
      await user(request); const t = now(), rows = await store.select("announcements", { in: { status: ["live", "resolved"] }, order: ["created_at", "desc"], limit: 60 });
      const list = rows.filter(a => (!a.expires_at || a.expires_at > t) && (a.status === "live" || (a.updated_at || a.created_at) > t - 7 * DAY)).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.created_at - a.created_at).slice(0, 20);
      return json(200, { announcements: list.map(a => ({ id: a.id, kind: a.kind, title: a.title, body: a.body, eventAt: a.event_at || 0, shoutName: a.shout_name || "", status: a.status, pinned: !!a.pinned, createdAt: a.created_at })) });
    }
    if (m === "POST" && p === "/api/support") {   // a suspended student can still ask for help
      const me = await user(request); if (await limited("sup:" + me.id, 5, 36e5) || await limited("supd:" + me.id, 15, DAY)) throw err(429, "You have sent several requests already. We will get back to you; please try again later.");
      const b = await readJson(request, 6000), category = SUPPORT_CATS.includes(b.category) ? b.category : "technical", subject = cleanText(b.subject, 120), message = cleanText(b.message, 2000), context = cleanText(b.context || "", 300);
      if (subject === null || message === null || context === null) return bad("A field is too long or is not plain text."); if (subject.length < 3) return bad("Give your request a short title (at least 3 characters)."); if (message.length < 10) return bad("Tell us what happened, in at least 10 characters.");
      const lp = linkProblem(subject, message); if (lp) return bad(lp);
      const t = now(), row = await store.insert("support_tickets", { id: crypto.randomUUID(), user_id: me.id, category, subject, message, context, status: "open", reply: "", replied_at: 0, replied_by: "", created_at: t, updated_at: t });
      return json(201, { ticket: { id: row.id, status: "open" } });
    }
    if (m === "GET" && p === "/api/support/mine") {
      const me = await user(request), rows = await store.select("support_tickets", { eq: { user_id: me.id }, order: ["created_at", "desc"], limit: 30 });
      return json(200, { tickets: rows.map(r => ({ id: r.id, category: r.category, subject: r.subject, message: r.message, status: r.status, reply: r.reply || "", repliedAt: r.replied_at || 0, createdAt: r.created_at })) });
    }
    if (m === "POST" && p === "/api/safety/message-check") {   // Messages: each message is checked as it is sent. Only a flagged message is kept; everything else is forgotten at once.
      const me = await user(request); if (await limited("msgchk:" + me.id, 120, 6e5)) throw err(429, "You are sending messages too fast.");
      const b = await readJson(request, 6000), text = cleanText(b.text, 2000), to = cleanText(b.to || "", 60); if (text === null || to === null) return bad("That message is too long or is not plain text.");
      const r = await screen({ text, userId: me.id, source: "message", extra: to ? "To: " + to : "" });
      return json(200, { ok: true, held: r.hold, message: r.hold ? "This message was not sent. A moderator will look at it. If you are in trouble or someone is in danger, tell a teacher, a parent or call 911 right now." : "" });
    }
    if (!p.startsWith("/api/admin/")) return null;

    // ===== admin side =====
    const admin = async () => user(request, { admin: true });
    if (m === "GET" && p === "/api/admin/badges") {
      await admin(); const [al, su, is, rp] = await Promise.all([store.select("alerts", { eq: { status: "open" }, limit: 500 }), store.select("support_tickets", { eq: { status: "open" }, limit: 500 }), store.select("system_issues", { eq: { status: "open" }, limit: 500 }), store.select("community_reports", { eq: { status: "open" }, limit: 500 })]);
      return json(200, { alerts: { open: al.length, critical: al.filter(a => a.level === "critical").length }, support: su.length, issues: is.length, reports: rp.length });
    }
    if (m === "GET" && p === "/api/admin/web-analytics") {
      await admin(); const t = now(), from = dayStr(t - 29 * DAY), rows = await store.select("site_views", { gte: { day: from }, limit: 5000 }), by = {};
      rows.forEach(r => { by[r.day] = (by[r.day] || 0) + r.views; });
      const series = Array.from({ length: 14 }, (_, i) => { const d = dayStr(t - (13 - i) * DAY); return { day: d, views: by[d] || 0 }; });
      const sum = n => Array.from({ length: n }, (_, i) => by[dayStr(t - i * DAY)] || 0).reduce((a, b) => a + b, 0), pages = {};
      rows.filter(r => r.day >= dayStr(t - 13 * DAY)).forEach(r => { pages[r.page] = (pages[r.page] || 0) + r.views; });
      return json(200, { today: sum(1), last7: sum(7), last30: sum(30), series, topPages: Object.entries(pages).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([page, views]) => ({ page, views })) });
    }

    // ----- releases and recovery -----
    if (m === "GET" && p === "/api/admin/system") {
      await admin(); const kind = store.kind || "local"; let applied = [], tracking = true, log = [];
      if (kind === "local") applied = MIGRATIONS.map(x => ({ id: x.id, at: 0, note: "local file store: no database to update" }));
      else try { applied = (await store.select("schema_migrations", { limit: 500 })).map(r => ({ id: r.id, at: r.applied_at, note: r.note || "" })); } catch { tracking = false; }
      try { log = await store.select("backup_log", { order: ["created_at", "desc"], limit: 10 }); } catch { log = []; }
      const have = new Set(applied.map(a => a.id)), pending = tracking ? MIGRATIONS.filter(x => !have.has(x.id)).map(x => ({ id: x.id, file: "supabase/" + x.file, note: x.note })) : [], known = new Set(MIGRATIONS.map(x => x.id));
      const stamp = log.reduce((mx, r) => Math.max(mx, r.backup_at || r.created_at || 0), 0), t = now();
      return json(200, { backend: { version: BACKEND_VERSION, app: APP_VERSION }, store: kind, migrations: { tracking, applied, pending, ahead: applied.filter(a => !known.has(a.id)).map(a => a.id) },
        backups: { recent: log.map(r => ({ id: r.id, kind: r.kind, summary: r.summary, backupAt: r.backup_at || 0, at: r.created_at })), lastAt: stamp, ageHours: stamp ? Math.floor((t - stamp) / 36e5) : null, fresh: !!stamp && t - stamp <= BACKUP_FRESH_MS }, releases: RELEASES });
    }
    if (m === "GET" && p === "/api/admin/backup/export") {   // everything the server stores, as one file. Student notes are NOT here: they live in each student's own Google Drive or device.
      const me = await admin(), t = now(), tables = {}, counts = {}, truncated = [], missing = [];
      for (const name of BACKUP_TABLES) { try { const rows = await store.select(name, { limit: BACKUP_ROWS }); tables[name] = rows; counts[name] = rows.length; if (rows.length >= BACKUP_ROWS) truncated.push(name); } catch { missing.push(name); } }
      const summary = Object.entries(counts).filter(([, n]) => n).map(([k, n]) => k + " " + n).join(", ").slice(0, 500) + (truncated.length ? " | INCOMPLETE: " + truncated.join(", ") : "") + (missing.length ? " | missing: " + missing.join(", ") : "");
      await store.insert("backup_log", { id: crypto.randomUUID(), kind: "export", summary: summary || "empty", backup_at: t, created_at: t, created_by: me.id }).catch(() => {});
      await audit(me.id, "backup:export", "", Object.values(counts).reduce((a, b) => a + b, 0) + " rows");
      return json(200, { format: "remdesk-backup-1", takenAt: t, appVersion: APP_VERSION, store: store.kind || "local", counts, truncated, missing, tables });
    }
    if (m === "POST" && p === "/api/admin/backup/confirm") {   // the admin checked a backup that lives outside the app (Supabase's own backups, a database dump) and says so
      const me = await admin(), b = await readJson(request, 2000), kind = b.kind === "supabase" ? "supabase" : "manual", note = cleanText(b.note || "", 300), at = intParam(b.backupAt), t = now();
      if (note === null || note.length < 5) return bad("Write a short note saying where the backup is and what you checked (at least 5 characters)."); if (!at || at > t + 36e5 || at < t - 90 * DAY) return bad("Enter when that backup was taken (within the last 90 days).");
      const row = await store.insert("backup_log", { id: crypto.randomUUID(), kind, summary: note, backup_at: at, created_at: t, created_by: me.id }); await audit(me.id, "backup:confirm", "", kind + ": " + note.slice(0, 80)); return json(201, { id: row.id });
    }
    if (m === "POST" && p === "/api/admin/backup/check") {   // is this backup file readable, and how does it compare with the live database right now?
      await admin(); const b = await readJson(request, 20000), c = b && typeof b.counts === "object" && b.counts ? b.counts : null;
      if (b.format !== "remdesk-backup-1" || !c) return json(200, { ok: false, reason: "This is not a RemDesk backup file." });
      const rows = []; for (const name of BACKUP_TABLES) { if (!(name in c)) continue; const inFile = intParam(c[name], -1); if (inFile < 0) continue; let live = null; try { live = (await store.select(name, { limit: BACKUP_ROWS })).length; } catch {} rows.push({ table: name, inFile, live, status: live === null ? "unreadable" : inFile === live ? "same" : inFile < live ? "newer_in_live" : "only_in_file" }); }
      const must = ["profiles", "posts", "comments"], missing = must.filter(x => !rows.some(r => r.table === x)), takenAt = intParam(b.takenAt);
      return json(200, { ok: missing.length === 0, reason: missing.length ? "The file is missing: " + missing.join(", ") : "", takenAt, ageHours: takenAt ? Math.floor((now() - takenAt) / 36e5) : null, truncated: Array.isArray(b.truncated) ? b.truncated.slice(0, 20).map(String) : [], rows });
    }

    if (m === "GET" && p === "/api/admin/alerts") {
      await admin(); const closed = sp.get("status") === "closed", kind = ["threat", "breach", "free_abuse", "message_report"].includes(sp.get("kind")) ? sp.get("kind") : "";
      const q = closed ? { in: { status: ["resolved", "false_alarm"] }, order: ["decided_at", "desc"], limit: 100 } : { eq: { status: "open" }, order: ["created_at", "desc"], limit: 200 }; if (kind) q.eq = { ...(q.eq || {}), kind };
      const rows = await store.select("alerts", q), profs = await who(rows.flatMap(r => [r.user_id, r.decided_by]));
      const rank = { critical: 0, warning: 1, watch: 2 }; if (!closed) rows.sort((a, b) => (rank[a.level] ?? 3) - (rank[b.level] ?? 3) || b.created_at - a.created_at);
      return json(200, { alerts: rows.map(r => ({ id: r.id, kind: r.kind, level: r.level, source: r.source, summary: r.summary, excerpt: r.excerpt, held: !!r.held, status: r.status, ts: r.created_at, user: person(profs, r.user_id), decision: closed ? { by: (person(profs, r.decided_by) || {}).name || "An admin", at: r.decided_at, note: r.decision_note } : undefined })) });
    }
    let mt = p.match(/^\/api\/admin\/alerts\/([0-9a-f-]{36})\/resolve$/i);
    if (mt && m === "POST") {
      const me = await admin(), a = isUuid(mt[1]) ? (await store.select("alerts", { eq: { id: mt[1] }, limit: 1 }))[0] : null; if (!a) throw err(404, "Alert not found.");
      const b = await readJson(request, 2000), action = ["remove", "release", "resolve", "dismiss"].includes(b.action) ? b.action : "", note = cleanText(b.note, 500); if (!action) return bad("Choose what to do."); if (note === null) return bad("The note is too long or is not plain text.");
      if (a.status !== "open") return bad("This alert has already been decided.");
      const table = a.source === "comment" ? "comments" : "posts", isContent = (a.source === "post" || a.source === "comment") && a.held && a.target_id;
      if ((action === "remove" || action === "release") && !isContent) return bad("That choice only applies to held posts and comments.");
      if (action === "remove") await store.update(table, { eq: { id: a.target_id } }, { status: "removed", ...(table === "posts" ? { removed_by: me.id } : {}) });
      if (action === "release") await store.update(table, { eq: { id: a.target_id } }, { status: "published", ...(table === "posts" ? { removed_by: "" } : {}) });
      await store.update("alerts", { eq: { id: a.id } }, { status: action === "release" || action === "dismiss" ? "false_alarm" : "resolved", decided_by: me.id, decided_at: now(), decision_note: note });
      await audit(me.id, "alert:" + action, a.user_id || a.id, a.summary); return json(200, { ok: true });
    }

    if (m === "GET" && p === "/api/admin/announcements") { await admin(); const rows = await store.select("announcements", { order: ["created_at", "desc"], limit: 100 }); return json(200, { announcements: rows.map(a => ({ id: a.id, kind: a.kind, title: a.title, body: a.body, eventAt: a.event_at || 0, shoutName: a.shout_name || "", status: a.status, pinned: !!a.pinned, createdAt: a.created_at })) }); }
    if (m === "POST" && p === "/api/admin/announcements") {
      const me = await admin(), b = await readJson(request, 8000), kind = Object.keys(KINDS).includes(b.kind) ? b.kind : "", title = cleanText(b.title, 120), body = cleanText(b.body, 2000), shout = cleanText(b.shoutName || "", 60);
      if (!kind) return bad("Choose what kind of announcement this is."); if (title === null || body === null || shout === null) return bad("A field is too long or is not plain text."); if (title.length < 3) return bad("Give the announcement a title of at least 3 characters."); if (body.length < 3) return bad("Write the announcement text.");
      const lp = linkProblem(title, body, shout); if (lp) return bad(lp);
      const eventAt = kind === "event" ? intParam(b.eventAt) : 0; if (kind === "event" && !eventAt) return bad("Pick the date of the event."); if (kind === "shoutout" && shout.length < 2) return bad("Write the student's name for the shout-out.");
      const t = now(), row = await store.insert("announcements", { id: crypto.randomUUID(), kind, title, body, event_at: eventAt, shout_name: kind === "shoutout" ? shout : "", status: "live", pinned: !!b.pinned, expires_at: eventAt ? eventAt + DAY : 0, created_by: me.id, created_at: t, updated_at: t });
      await audit(me.id, "announce:create", row.id, kind + ": " + title); return json(201, { id: row.id });
    }
    mt = p.match(/^\/api\/admin\/announcements\/([0-9a-f-]{36})$/i);
    if (mt && (m === "PUT" || m === "DELETE")) {
      const me = await admin(), a = isUuid(mt[1]) ? (await store.select("announcements", { eq: { id: mt[1] }, limit: 1 }))[0] : null; if (!a) throw err(404, "Announcement not found.");
      if (m === "DELETE") { await store.delete("announcements", { eq: { id: a.id } }); await audit(me.id, "announce:delete", a.id, a.title); return json(200, { ok: true }); }
      const b = await readJson(request, 8000), patch = { updated_at: now() };
      if (b.status !== undefined) { if (!["live", "resolved", "archived"].includes(b.status)) return bad("Unknown status."); patch.status = b.status; }
      if (b.pinned !== undefined) patch.pinned = !!b.pinned;
      for (const [k, col, max] of [["title", "title", 120], ["body", "body", 2000]]) if (b[k] !== undefined) { const v = cleanText(b[k], max); if (v === null || v.length < 3) return bad("Check the " + k + "."); if (linkProblem(v)) return bad("Please remove the link."); patch[col] = v; }
      await store.update("announcements", { eq: { id: a.id } }, patch); await audit(me.id, "announce:update", a.id, patch.status || "edited"); return json(200, { ok: true });
    }

    if (m === "GET" && p === "/api/admin/support") {
      await admin(); const f = ["open", "replied", "resolved"].includes(sp.get("status")) ? sp.get("status") : "", rows = await store.select("support_tickets", { ...(f ? { eq: { status: f } } : {}), order: ["created_at", "desc"], limit: 100 }), profs = await who(rows.map(r => r.user_id));
      return json(200, { tickets: rows.map(r => ({ id: r.id, category: r.category, subject: r.subject, message: r.message, context: r.context || "", status: r.status, reply: r.reply || "", repliedAt: r.replied_at || 0, ts: r.created_at, student: person(profs, r.user_id) })) });
    }
    mt = p.match(/^\/api\/admin\/support\/([0-9a-f-]{36})\/reply$/i);
    if (mt && m === "POST") {
      const me = await admin(), r = isUuid(mt[1]) ? (await store.select("support_tickets", { eq: { id: mt[1] }, limit: 1 }))[0] : null; if (!r) throw err(404, "Request not found.");
      const b = await readJson(request, 4000), reply = cleanText(b.reply || "", 2000), resolve = b.resolve === true; if (reply === null) return bad("The reply is too long or is not plain text."); if (!reply && !resolve) return bad("Write a reply, or mark it resolved.");
      if (reply && linkProblem(reply)) return bad("Please remove the link.");
      await store.update("support_tickets", { eq: { id: r.id } }, { ...(reply ? { reply, replied_at: now(), replied_by: me.id } : {}), status: resolve ? "resolved" : reply ? "replied" : r.status, updated_at: now() });
      await audit(me.id, "support:" + (resolve ? "resolve" : "reply"), r.user_id, r.subject); return json(200, { ok: true });
    }

    if (m === "GET" && p === "/api/admin/issues") {
      await admin(); const all = sp.get("status") === "all", rows = await store.select("system_issues", { ...(all ? {} : { eq: { status: "open" } }), order: ["last_seen", "desc"], limit: 100 });
      return json(200, { issues: rows.map(r => ({ id: r.id, route: r.route, message: r.message, count: r.count, firstSeen: r.first_seen, lastSeen: r.last_seen, status: r.status })) });
    }
    mt = p.match(/^\/api\/admin\/issues\/([0-9a-f-]{36})\/status$/i);
    if (mt && m === "POST") {
      const me = await admin(), b = await readJson(request, 500), st = ["open", "resolved", "ignored"].includes(b.status) ? b.status : ""; if (!st) return bad("Unknown status.");
      const n = isUuid(mt[1]) ? await store.update("system_issues", { eq: { id: mt[1] } }, { status: st }) : []; if (!n.length) throw err(404, "Issue not found."); await audit(me.id, "issue:" + st, mt[1]); return json(200, { ok: true });
    }
    return null;
  }
  return { raise, screen, recordIssue, handle };
}

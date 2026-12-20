// RemDesk API core. Runs unchanged in Node (tests, local dev) and on Cloudflare Pages Functions (production).
// Security model, in short:
//  * The browser never talks to the database. Only this code does, with a server-side key. The database also denies the public role everything.
//  * Every request is checked: method, Origin, JSON content-type and size, the signed-in identity (verified by Supabase), email verified,
//    consent given, role (admin = the ADMIN_EMAIL account with a verified email, optionally with MFA), then per-user rate limits.
//  * All input is validated here; students' text is stored as plain text; code-running links are refused (see ../community.js).
//  * Errors never reveal internals. Admin actions are audit-logged.
import { HttpError, err, json, readJson, isUuid, str, isEmail } from "./http.js";
import { DEFAULT_CATEGORIES, cleanText, linkProblem } from "../community.js";
import { StoreError } from "./errors.js";
import { createExtras, HELD_MSG } from "./extras.js";
import { createMessages } from "./messages.js";

const SHARE_DAYS = 90, SHARE_MAX_PER_USER = 10;
const WRITE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function createApp({ store, auth, env = {}, localRoutes = null, serveStatic = null }) {
  const ADMIN_EMAIL = String(env.ADMIN_EMAIL || "").trim().toLowerCase(), PREMIUM_ALL = env.PREMIUM_FOR_ALL === "true", REQUIRE_MFA = env.ADMIN_REQUIRE_MFA === "true";
  const ORIGINS = String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(s => s && s !== "*");   // never "*"
  const now = () => Date.now();
  // Launch offer: every account gets Premium FREE for PREMIUM_FREE_DAYS (default 365) counted from the day it signs up. Accounts made before
  // PREMIUM_FREE_START (default 2026-12-16) get their year from that date. PREMIUM_FREE_DAYS=0 turns the offer off; PREMIUM_FREE_SIGNUPS_UNTIL=<date>
  // stops giving it to accounts created after that date (accounts that already have it keep it).
  const FREE_DAYS = (v => v === undefined ? 365 : Math.max(0, Math.round(+v) || 0))(env.PREMIUM_FREE_DAYS);
  const FREE_START = Date.parse(env.PREMIUM_FREE_START || "2026-12-16T00:00:00Z") || 0, FREE_SIGNUPS_UNTIL = Date.parse(env.PREMIUM_FREE_SIGNUPS_UNTIL || "") || 0;
  const freeEnd = me => { if (!FREE_DAYS) return 0; const c = +me.created_at || 0; if (FREE_SIGNUPS_UNTIL && c > FREE_SIGNUPS_UNTIL) return 0; return Math.max(c, FREE_START) + FREE_DAYS * 864e5; };
  const limited = (key, max, ms) => store.rateHit(key, ms, max);
  const planOf = me => (me.role === "admin" || PREMIUM_ALL || now() < freeEnd(me) || (me.plan === "premium" && (!me.plan_expires || me.plan_expires > now()))) ? "premium" : "free";
  const isSuspended = u => !!u.suspended && (!u.suspended_until || u.suspended_until > now());   // a suspension with an end date lifts itself
  const publicUser = me => ({ id: me.id, name: me.name, email: me.email, role: me.role, plan: planOf(me), planExpires: me.plan_expires || 0, freeUntil: freeEnd(me) > now() ? freeEnd(me) : 0, suspension: me.suspended ? { reason: me.suspend_reason || "", until: me.suspended_until || 0 } : null });
  const noSuspended = me => { if (me.suspended) throw err(403, "Your community and sharing access is paused" + (me.suspend_reason ? ": " + me.suspend_reason : "") + ". Your notebook is not affected.", "account_suspended"); };
  const audit = (by, action, target, detail = "") => store.insert("audit_log", { ts: now(), by, action, target: String(target || ""), detail: String(detail).slice(0, 300) });

  const extras = createExtras({ store, user: (...a) => user(...a), audit, limited, now });   // alerts, announcements, support, system issues, web analytics (see extras.js)
  const messages = createMessages({ store, user: (...a) => user(...a), noSuspended, isSuspended, limited, now, extras });   // one-to-one student chats (see messages.js)

  // ---------- identity ----------
  async function createProfile(idn) {
    const base = cleanText(idn.name, 80), name = base && !linkProblem(base) ? base : (idn.email.split("@")[0] || "Student").slice(0, 40);
    const row = { id: idn.id, email: idn.email, name, plan: "free", plan_expires: 0, consent_at: idn.consentAt || 0, pub_name: "", pub_school: "", pub_course: "", pub_show: false, created_at: now() };
    try { const made = await store.insert("profiles", row); try { const burst = await store.select("profiles", { gte: { created_at: now() - 36e5 }, limit: 100 }); if (burst.length >= 15) await extras.raise({ kind: "free_abuse", level: "warning", source: "system", summary: burst.length + " new free accounts were created in the last hour", dedupeMs: 36e5 }); } catch {} return made; } catch (e) { if (e instanceof StoreError && e.kind === "conflict") return (await store.select("profiles", { eq: { id: idn.id }, limit: 1 }))[0]; throw e; }
  }
  async function user(request, opts = {}) {
    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const idn = token ? await auth.verify(token, { fresh: !!opts.admin }) : null;
    if (!idn) throw err(401, "Please sign in.");
    return meFrom(idn, opts);
  }
  async function meFrom(idn, { admin = false, consent = true } = {}) {
    if (!idn.emailVerified) throw err(403, "Please verify your email address first. Check your inbox for the link.", "email_not_verified");
    let prof = (await store.select("profiles", { eq: { id: idn.id }, limit: 1 }))[0] || await createProfile(idn);
    if (prof.email !== idn.email) { prof = (await store.update("profiles", { eq: { id: idn.id } }, { email: idn.email }))[0] || prof; }
    const isAdmin = !!ADMIN_EMAIL && idn.email === ADMIN_EMAIL;
    const me = { ...prof, role: isAdmin ? "admin" : "student", aal: idn.aal, suspended: !isAdmin && isSuspended(prof) };
    if (admin) { if (!isAdmin) { await extras.raise({ kind: "breach", level: "warning", source: "account", userId: idn.id, summary: "A student account tried to use an admin function", dedupeMs: 36e5 }); throw err(403, "Admin access required."); } if (REQUIRE_MFA && idn.aal !== "aal2") throw err(403, "Admin actions need two-step verification (MFA). Sign in with your authenticator code.", "mfa_required"); }
    if (consent && !me.consent_at) throw err(403, "Please accept the Terms of Use, Privacy Notice and Disclaimer first.", "needs_consent");
    return me;
  }

  // ---------- shared building blocks ----------
  const authorOf = (id, profs) => { const a = profs.find(x => x.id === id); return a ? { id: a.id, name: a.pub_name || a.name || "Student", school: a.pub_show ? a.pub_school || "" : "", course: a.pub_show ? a.pub_course || "" : "" } : { id, name: "Former student", school: "", course: "" }; };
  async function decorate(posts, me) {
    if (!posts.length) return [];
    const ids = posts.map(p => p.id), aids = [...new Set(posts.map(p => p.author_id))];
    const [cats, profs, help, cmts, fol] = await Promise.all([store.select("categories"), store.select("profiles", { in: { id: aids } }), store.select("post_helpful", { in: { post_id: ids } }), store.select("comments", { in: { post_id: ids }, eq: { status: "published" } }), store.select("follows", { eq: { follower_id: me.id } })]);
    return posts.map(p => ({ id: p.id, title: p.title, description: p.description, body: p.body, categoryId: p.category_id, category: (cats.find(c => c.id === p.category_id) || {}).name || "General", author: authorOf(p.author_id, profs), createdAt: p.created_at,
      helpful: help.filter(h => h.post_id === p.id).length, iHelped: help.some(h => h.post_id === p.id && h.user_id === me.id), comments: cmts.filter(c => c.post_id === p.id).length, mine: p.author_id === me.id, iFollow: fol.some(f => f.followee_id === p.author_id) }));
  }
  async function ensureCategories() { const c = await store.select("categories", { limit: 1 }); if (!c.length) for (const name of DEFAULT_CATEGORIES) { try { await store.insert("categories", { name, active: true }); } catch {} } }
  const intParam = (v, d = 0) => { if (v === null || v === undefined || v === "") return d; const n = Number(v); return Number.isFinite(n) && Number.isInteger(n) && n >= 0 && n < 1e15 ? n : d; };
  const bad = (msg, code) => json(400, { error: msg, ...(code ? { code } : {}) });
  const purgeShares = () => store.delete("shared_notes", { lt: { expires_at: now() } });

  // ---------- the router ----------
  async function route(request, url, info) {
    const m = request.method, p = url.pathname, ip = info.ip;
    if (m === "GET" && p === "/api/health") return json(200, { ok: true });
    if (m === "GET" && p === "/api/config") return json(200, { googleClientId: env.GOOGLE_CLIENT_ID || "", authMode: localRoutes ? "local" : "supabase", cloud: localRoutes ? null : { supabaseUrl: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY } });
    if (localRoutes) { const r = await localRoutes(request, url, { ip, limited, viewFor: async idn => publicUser(await meFrom(idn, { consent: false })) }); if (r) return r; }

    if (m === "GET" && p === "/api/me") { const me = await user(request, { consent: false }); return json(200, { user: publicUser(me), needsConsent: !me.consent_at }); }
    if (m === "POST" && p === "/api/me/consent") { const me = await user(request, { consent: false }), b = await readJson(request, 1000); if (b.accept !== true) return bad("Please accept to continue."); if (!me.consent_at) await store.update("profiles", { eq: { id: me.id } }, { consent_at: now() }); return json(200, { ok: true }); }
    if (m === "POST" && p === "/api/me/public-profile") {
      const me = await user(request); noSuspended(me); const b = await readJson(request, 5000), name = cleanText(b.name, 80), school = cleanText(b.school, 120), course = cleanText(b.course, 120);
      if (name === null || school === null || course === null) return bad("A field is too long or is not plain text.");
      for (const t of [name, school, course]) if (t && linkProblem(t)) return bad("Please remove the link from your profile.");
      await store.update("profiles", { eq: { id: me.id } }, { pub_name: name || "", pub_school: school || "", pub_course: course || "", pub_show: b.show === true }); return json(200, { ok: true });
    }

    // ---- shared pages (text only; capped; expire; deleted on revoke) ----
    if (p === "/api/shared-notes" && m === "POST") {
      const me = await user(request); noSuspended(me); if (await limited("share:" + me.id, 30, 36e5)) throw err(429, "Too many shares. Try again later.");
      const b = await readJson(request, 50000), title = str(b.title, 120), content = str(b.content, 20000); if (!title || !content) return bad("A title and note content are required.");
      await purgeShares(); const mine = await store.select("shared_notes", { eq: { owner_id: me.id } }); if (mine.length >= SHARE_MAX_PER_USER) return json(409, { error: "You can share up to " + SHARE_MAX_PER_USER + " pages at once. Stop sharing one first." });
      const item = await store.insert("shared_notes", { id: crypto.randomUUID(), owner_id: me.id, display_name: str(b.displayName, 40) || "A RemDesk student", title, content, created_at: now(), expires_at: now() + SHARE_DAYS * 864e5 });
      return json(201, { share: { id: item.id, url: "/?shared=" + item.id, title: item.title, expiresAt: item.expires_at } });
    }
    if (p === "/api/shared-notes" && m === "GET") { const me = await user(request); await purgeShares(); const l = await store.select("shared_notes", { eq: { owner_id: me.id }, order: ["created_at", "desc"] }); return json(200, { shares: l.map(x => ({ id: x.id, title: x.title, createdAt: x.created_at, expiresAt: x.expires_at })) }); }
    let mt = p.match(/^\/api\/shared-notes\/([0-9a-f-]{36})$/i);
    if (mt && m === "DELETE") {
      const me = await user(request); if (!isUuid(mt[1])) throw err(404, "Shared note not found.");
      const it = (await store.select("shared_notes", { eq: { id: mt[1] }, limit: 1 }))[0]; if (!it) throw err(404, "Shared note not found."); if (it.owner_id !== me.id) throw err(403, "Only the owner can stop this share.");
      await store.delete("shared_notes", { eq: { id: it.id } }); return json(200, { ok: true });
    }
    mt = p.match(/^\/api\/shared-note\/([0-9a-f-]{36})$/i);
    if (mt && m === "GET") {
      if (await limited("shr:" + ip, 120, 36e5)) throw err(429, "Too many requests. Try again later.");
      const it = isUuid(mt[1]) ? (await store.select("shared_notes", { eq: { id: mt[1] }, gt: { expires_at: now() }, limit: 1 }))[0] : null; if (!it) throw err(404, "This shared note is no longer available.");
      return json(200, { note: { title: it.title, content: it.content, displayName: it.display_name || "A RemDesk student", createdAt: it.created_at } });
    }
    mt = p.match(/^\/api\/shared-note\/([0-9a-f-]{36})\/report$/i);
    if (mt && m === "POST") {
      if (await limited("rep:" + ip, 10, 36e5)) throw err(429, "Too many reports. Try again later.");
      const it = isUuid(mt[1]) ? (await store.select("shared_notes", { eq: { id: mt[1] }, gt: { expires_at: now() }, limit: 1 }))[0] : null; if (!it) throw err(404, "This shared note is no longer available.");
      const b = await readJson(request, 2000), reason = ["inappropriate", "copyright", "private-info", "other"].includes(b.reason) ? b.reason : "other";
      await store.insert("share_reports", { id: crypto.randomUUID(), note_id: it.id, reason, created_at: now() }); return json(201, { ok: true });
    }
    if (m === "GET" && p === "/api/admin/reports") {
      await user(request, { admin: true }); await purgeShares(); const reps = await store.select("share_reports", { order: ["created_at", "desc"], limit: 500 }), by = {};
      for (const r of reps) { const k = by[r.note_id] || (by[r.note_id] = { noteId: r.note_id, reason: r.reason, count: 0 }); k.count++; }
      const out = []; for (const k of Object.values(by)) { const n = (await store.select("shared_notes", { eq: { id: k.noteId }, limit: 1 }))[0]; out.push({ ...k, title: n && n.title, excerpt: n && n.content.slice(0, 160) }); }
      return json(200, { reports: out });
    }
    mt = p.match(/^\/api\/admin\/shared-notes\/([0-9a-f-]{36})$/i);
    if (mt && m === "DELETE") { const me = await user(request, { admin: true }); if (!isUuid(mt[1])) throw err(404, "Shared note not found."); const n = await store.delete("shared_notes", { eq: { id: mt[1] } }); if (!n) throw err(404, "Shared note not found."); await store.delete("share_reports", { eq: { note_id: mt[1] } }); await audit(me.id, "share:takedown", mt[1]); return json(200, { ok: true }); }

    // ---- business details (shown in the legal pages) ----
    if (m === "GET" && p === "/api/business") { const r = (await store.select("business", { eq: { id: 1 }, limit: 1 }))[0]; return json(200, { business: (r && r.data) || {} }); }
    if (m === "PUT" && p === "/api/admin/business") {
      const me = await user(request, { admin: true }), b = await readJson(request, 6e5), old = ((await store.select("business", { eq: { id: 1 }, limit: 1 }))[0] || {}).data || {};
      const out = { name: str(b.name, 120), owner: str(b.owner, 120), address: str(b.address, 200), email: str(b.email, 120), dti: str(b.dti, 40), tin: str(b.tin, 20), reviewed: !!b.reviewed, mark: old.mark || "" };
      if (out.email && !isEmail(out.email)) return bad("Enter a valid contact email."); if (!/^[0-9\- ]*$/.test(out.tin)) return bad("BIR TIN may contain only digits, spaces and dashes."); if (!/^[\w\- \/]*$/.test(out.dti)) return bad("DTI registration number contains invalid characters.");
      if (b.mark !== undefined) { if (b.mark === "") out.mark = ""; else if (typeof b.mark === "string" && b.mark.length <= 450000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(b.mark)) out.mark = b.mark; else return bad("Image must be a PNG, JPG or WebP under about 330 KB."); }
      const had = (await store.select("business", { eq: { id: 1 }, limit: 1 }))[0]; if (had) await store.update("business", { eq: { id: 1 } }, { data: out }); else await store.insert("business", { id: 1, data: out });
      await audit(me.id, "business:update", "1"); return json(200, { business: out });
    }

    // ---- admin: students and plans ----
    const adminRow = u => { const me = { ...u, role: ADMIN_EMAIL && u.email === ADMIN_EMAIL ? "admin" : "student" }; return { id: u.id, name: u.name, email: u.email, role: me.role, plan: planOf(me), planExpires: u.plan_expires || 0, createdAt: u.created_at, suspended: me.role !== "admin" && isSuspended(u), suspendedUntil: u.suspended_until || 0 }; };
    if (m === "GET" && p === "/api/admin/users") {
      await user(request, { admin: true }); const sp = url.searchParams, q = str(sp.get("q"), 80).toLowerCase(), before = intParam(sp.get("before")), status = ["premium", "free", "suspended"].includes(sp.get("status")) ? sp.get("status") : "";
      const all = await store.select("profiles", { order: ["created_at", "desc"], limit: 1000, ...(before ? { lt: { created_at: before } } : {}) });
      const list = all.filter(u => (!q || (u.email || "").includes(q) || String(u.name || "").toLowerCase().includes(q))).map(adminRow).filter(u => !status || (status === "suspended" ? u.suspended : status === "premium" ? u.plan === "premium" : u.plan === "free")), page = list.slice(0, 50);
      return json(200, { users: page, more: list.length > 50, next: page.length ? page[page.length - 1].createdAt : 0 });
    }
    mt = p.match(/^\/api\/admin\/users\/([0-9a-f-]{36})$/i);
    if (mt && m === "GET") {   // one student's account summary: account facts and community activity only. Notebook content is never on the server.
      await user(request, { admin: true }); const u = isUuid(mt[1]) ? (await store.select("profiles", { eq: { id: mt[1] }, limit: 1 }))[0] : null; if (!u) throw err(404, "Student not found.");
      const posts = await store.select("posts", { eq: { author_id: u.id }, limit: 1000 }), cms = await store.select("comments", { eq: { author_id: u.id }, limit: 2000 }), ids = [u.id, ...posts.slice(0, 150).map(x => x.id), ...cms.slice(0, 150).map(x => x.id)];   // the most recent 150 of each keeps the lookup small
      const reps = await store.select("community_reports", { in: { target_id: ids }, limit: 500 }), mine = await store.select("community_reports", { eq: { reporter_id: u.id }, limit: 500 }), shares = await store.select("shared_notes", { eq: { owner_id: u.id }, limit: 100 });
      const trail = (await store.select("audit_log", { eq: { target: u.id }, order: ["ts", "desc"], limit: 20 })), nameIds = [...new Set(trail.map(a => a.by))].filter(isUuid), names = nameIds.length ? await store.select("profiles", { in: { id: nameIds } }) : [];
      return json(200, { user: { ...adminRow(u), consentAt: u.consent_at || 0, suspendReason: isSuspended(u) ? u.suspend_reason || "" : "", publicProfileShown: !!u.pub_show },
        activity: { posts: posts.filter(x => x.status === "published").length, postsRemoved: posts.filter(x => x.status === "removed").length, comments: cms.filter(x => x.status === "published").length, reportsAgainst: reps.filter(x => x.target_id !== u.id).length, openReportsAgainst: reps.filter(x => x.status === "open" && x.target_id !== u.id).length, reportsMade: mine.length, sharedPages: shares.length },
        history: trail.map(a => ({ ts: a.ts, action: a.action, by: (names.find(n => n.id === a.by) || {}).name || (a.by === "system" ? "System" : "An admin"), detail: a.detail })) });
    }
    mt = p.match(/^\/api\/admin\/users\/([0-9a-f-]{36})\/(suspend|reinstate)$/i);
    if (mt && m === "POST") {
      const adm = await user(request, { admin: true }); if (!isUuid(mt[1])) throw err(404, "Student not found."); const u = (await store.select("profiles", { eq: { id: mt[1] }, limit: 1 }))[0]; if (!u) throw err(404, "Student not found.");
      if (u.id === adm.id || (ADMIN_EMAIL && u.email === ADMIN_EMAIL)) return bad("The admin account cannot be suspended.");
      const b = await readJson(request, 2000), reason = cleanText(b.reason, 300);
      if (mt[2] === "suspend") {
        if (reason === null || reason.length < 3) return bad("Give a short reason (3 to 300 characters). The student will see it."); if (linkProblem(reason)) return bad("Please remove the link from the reason.");
        const days = b.days === undefined || b.days === null || b.days === "" || +b.days === 0 ? 0 : Math.min(Math.max(Math.round(+b.days) || 0, 1), 365), until = days ? now() + days * 864e5 : 0;
        await store.update("profiles", { eq: { id: u.id } }, { suspended: true, suspended_until: until, suspend_reason: reason }); await audit(adm.id, "user:suspend", u.id, (days ? days + " days: " : "until reinstated: ") + reason);
        return json(200, { user: adminRow({ ...u, suspended: true, suspended_until: until, suspend_reason: reason }) });
      }
      await store.update("profiles", { eq: { id: u.id } }, { suspended: false, suspended_until: 0, suspend_reason: "" }); await audit(adm.id, "user:reinstate", u.id, reason || "");
      return json(200, { user: adminRow({ ...u, suspended: false, suspended_until: 0, suspend_reason: "" }) });
    }
    if (m === "GET" && p === "/api/admin/stats") {   // counts for the overview. Capped reads keep it cheap; "capped" tells the admin when a number may be a lower bound.
      await user(request, { admin: true }); const CAP = 5000, DAY = 864e5, t = now();
      const [profs, posts, cms, votes, reps, shs, shReps] = await Promise.all([store.select("profiles", { limit: CAP }), store.select("posts", { limit: CAP }), store.select("comments", { limit: CAP }), store.select("post_helpful", { limit: CAP }), store.select("community_reports", { limit: CAP }), store.select("shared_notes", { gt: { expires_at: t }, limit: CAP }), store.select("share_reports", { limit: CAP })]);
      const capped = [profs, posts, cms, votes, reps].some(a => a.length >= CAP), students = profs.filter(u => !(ADMIN_EMAIL && u.email === ADMIN_EMAIL));
      const day = ts => Math.floor(ts / DAY), today = day(t), series = Array.from({ length: 14 }, (_, i) => ({ day: new Date((today - 13 + i) * DAY).toISOString().slice(0, 10), signups: 0, posts: 0, comments: 0 }));
      const bump = (rows, k) => rows.forEach(r => { const i = day(r.created_at) - (today - 13); if (i >= 0 && i < 14) series[i][k]++; }); bump(students, "signups"); bump(posts, "posts"); bump(cms, "comments");
      const open = reps.filter(r => r.status === "open"), kindOf = r => r.kind || "inappropriate";
      return json(200, { capped, generatedAt: t, students: { free: students.length - students.filter(u => u.plan === "premium" && (!u.plan_expires || u.plan_expires > t)).length, total: students.length, new7: students.filter(u => u.created_at >= t - 7 * DAY).length, new30: students.filter(u => u.created_at >= t - 30 * DAY).length, premium: students.filter(u => u.plan === "premium" && (!u.plan_expires || u.plan_expires > t)).length, suspended: students.filter(isSuspended).length, awaitingConsent: students.filter(u => !u.consent_at).length },
        community: { posts: posts.filter(x => x.status === "published").length, postsRemoved: posts.filter(x => x.status === "removed").length, comments: cms.filter(x => x.status === "published").length, helpfulVotes: votes.length, openReports: open.length, openByKind: { inappropriate: open.filter(r => kindOf(r) === "inappropriate").length, plagiarism: open.filter(r => kindOf(r) === "plagiarism").length, copyright: open.filter(r => kindOf(r) === "copyright").length }, decided30: reps.filter(r => r.status !== "open" && (r.decided_at || 0) >= t - 30 * DAY).length },
        sharing: { activePages: shs.length, reports: shReps.length }, series });
    }
    if (m === "GET" && p === "/api/admin/audit") {
      await user(request, { admin: true }); const sp = url.searchParams, before = intParam(sp.get("before")), prefix = ["plan", "user", "community", "business", "share", "category", "alert", "announce", "support", "issue", "backup"].includes(sp.get("area")) ? sp.get("area") + ":" : "", limit = Math.min(Math.max(intParam(sp.get("limit"), 50), 1), 100);
      const rows = (await store.select("audit_log", { order: ["ts", "desc"], limit: 400, ...(before ? { lt: { ts: before } } : {}) })).filter(a => !prefix || a.action.startsWith(prefix)), page = rows.slice(0, limit);
      const ids = [...new Set(page.flatMap(a => [a.by, a.target]).filter(isUuid))], profs = ids.length ? await store.select("profiles", { in: { id: ids } }) : [], nm = id => { const x = profs.find(q => q.id === id); return x ? (x.name || x.email) : ""; };
      return json(200, { entries: page.map(a => ({ ts: a.ts, action: a.action, by: nm(a.by) || (a.by === "system" ? "System" : "Admin"), target: nm(a.target) || (isUuid(a.target) ? "(removed account or item)" : a.target), detail: a.detail })), more: rows.length > limit, next: page.length ? page[page.length - 1].ts : 0 });
    }
    mt = p.match(/^\/api\/admin\/users\/([0-9a-f-]{36})\/plan$/i);
    if (mt && m === "POST") {
      const adm = await user(request, { admin: true }); if (!isUuid(mt[1])) throw err(404, "Student not found.");
      const u = (await store.select("profiles", { eq: { id: mt[1] }, limit: 1 }))[0]; if (!u) throw err(404, "Student not found.");
      const b = await readJson(request, 2000), plan = b.plan === "premium" ? "premium" : "free", days = Math.min(Math.max(Math.round(+b.days) || 30, 1), 366), exp = plan === "premium" ? now() + days * 864e5 : 0;
      await store.update("profiles", { eq: { id: u.id } }, { plan, plan_expires: exp });   // a downgrade never touches the student's data
      await audit(adm.id, "plan:" + plan, u.id, plan === "premium" ? days + " days" : "");
      const me = { ...u, plan, plan_expires: exp, role: ADMIN_EMAIL && u.email === ADMIN_EMAIL ? "admin" : "student" }; return json(200, { user: { id: u.id, name: u.name, email: u.email, role: me.role, plan: planOf(me), planExpires: exp } });
    }

    // ===================== Community (text only) =====================
    { const ex = await extras.handle(request, url, m, p, info); if (ex) return ex; }
    { const mg = await messages.handle(request, url, m, p); if (mg) return mg; }
    if (p.startsWith("/api/community/") || p === "/api/admin/categories" || p.startsWith("/api/admin/community/")) {
      const me = await user(request, { admin: p.startsWith("/api/admin/") }), isPro = planOf(me) === "premium"; if (!p.startsWith("/api/admin/")) noSuspended(me); await ensureCategories();
      if (m === "GET" && p === "/api/community/categories") return json(200, { categories: (await store.select("categories", { eq: { active: true }, order: ["id", "asc"] })).map(c => ({ id: c.id, name: c.name })), canPost: isPro });
      if (m === "GET" && p === "/api/community/topics") {
        const week = now() - 7 * 864e5, cats = await store.select("categories", { eq: { active: true } }), posts = await store.select("posts", { eq: { status: "published" }, order: ["created_at", "desc"], limit: 2000 });
        const rows = cats.map(c => { const ps = posts.filter(x => x.category_id === c.id); return { id: c.id, name: c.name, total: ps.length, week: ps.filter(x => x.created_at >= week).length, latest: ps[0] ? { id: ps[0].id, title: ps[0].title } : null }; });
        return json(200, { topics: rows.sort((a, b) => b.week - a.week || b.total - a.total || a.name.localeCompare(b.name)) });
      }
      if (m === "GET" && p === "/api/community/feed") {
        const sp = url.searchParams, cat = intParam(sp.get("cat")), qt = str(sp.get("q"), 80).toLowerCase(), following = sp.get("following") === "1", before = intParam(sp.get("before")), limit = Math.min(Math.max(intParam(sp.get("limit"), 10), 1), 30);
        const q = { eq: { status: "published" }, order: ["created_at", "desc"], limit: 300 }; if (cat) q.eq.category_id = cat; if (before) q.lt = { created_at: before }; if (isUuid(sp.get("author"))) q.eq.author_id = sp.get("author");
        if (following) { const f = await store.select("follows", { eq: { follower_id: me.id } }); if (!f.length) return json(200, { posts: [], more: false }); q.in = { author_id: f.map(x => x.followee_id) }; }
        let list = await store.select("posts", q); if (qt) list = list.filter(x => (x.title + " " + x.description + " " + x.body).toLowerCase().includes(qt));
        return json(200, { posts: await decorate(list.slice(0, limit), me), more: list.length > limit });
      }
      if (m === "POST" && p === "/api/community/posts") {
        if (!isPro) { if (await limited("fa:post:" + me.id, 2, 864e5)) await extras.raise({ kind: "free_abuse", level: "warning", source: "account", userId: me.id, summary: "Keeps trying to publish posts on a free plan", dedupeMs: 864e5 }); }
        if (!isPro) return json(403, { error: "Publishing is a Premium feature. You can read, mark posts helpful, comment and report with a free account.", code: "premium_required" });
        const b = await readJson(request, 60000), title = cleanText(b.title, 150), description = cleanText(b.description, 300), text = cleanText(b.body, 10000), cat = (await store.select("categories", { eq: { id: intParam(b.categoryId), active: true }, limit: 1 }))[0];
        if (!cat) return bad("Choose a category."); if (title === null || description === null || text === null) return bad("A field is too long or is not plain text.");
        if (title.length < 3) return bad("Give your post a title of at least 3 characters."); if (!description) return bad("Add a short description."); if (text.length < 20) return bad("Write at least 20 characters in the main content.");
        const lp = linkProblem(title, description, text); if (lp) return bad(lp);
        if (await limited("post:" + me.id, 10, 36e5)) throw err(429, "You are posting too fast. Try again later.");   // counts only posts that would be published
        const id = crypto.randomUUID(), sc = await extras.screen({ text: [title, description, text].join("\n"), userId: me.id, source: "post", targetId: id, extra: title });   // a possible threat to life is held back for an admin, never shown to other students first
        const x = await store.insert("posts", { id, author_id: me.id, category_id: cat.id, title, description, body: text, status: sc.hold ? "removed" : "published", created_at: now(), removed_by: sc.hold ? "system" : "" });
        if (sc.hold) return json(202, { held: true, message: HELD_MSG });
        return json(201, { post: (await decorate([x], me))[0] });
      }
      if (m === "GET" && p === "/api/community/mine") {   // the author's own posts with their publication status
        const mine = await store.select("posts", { eq: { author_id: me.id }, order: ["created_at", "desc"], limit: 60 }), ids = mine.map(x => x.id), out = [];
        const reps = ids.length ? await store.select("community_reports", { in: { target_id: ids }, limit: 500 }) : [], votes = ids.length ? await store.select("post_helpful", { in: { post_id: ids }, limit: 5000 }) : [], cms = ids.length ? await store.select("comments", { in: { post_id: ids }, eq: { status: "published" }, limit: 5000 }) : [], cats = await store.select("categories", {});
        for (const x of mine) {
          const open = reps.filter(r => r.target_id === x.id && r.status === "open").length, decided = reps.filter(r => r.target_id === x.id && r.status === "removed").sort((a, b) => (b.decided_at || 0) - (a.decided_at || 0))[0];
          const status = x.status === "removed" ? (x.removed_by === "system" ? "under_review" : "removed") : open ? "under_review" : "published";
          out.push({ id: x.id, title: x.title, category: (cats.find(c => c.id === x.category_id) || {}).name || "", createdAt: x.created_at, status, removedBy: status === "removed" ? (x.removed_by === me.id ? "you" : "moderator") : "", reason: status === "removed" && x.removed_by !== me.id && decided ? (decided.kind === "inappropriate" ? "report" : decided.kind) : "", note: status === "removed" && x.removed_by !== me.id && decided ? decided.decision_note || "" : "", helpful: votes.filter(v => v.post_id === x.id).length, comments: cms.filter(c => c.post_id === x.id).length });
        }
        return json(200, { posts: out });
      }
      if (m === "GET" && p === "/api/community/notifications") {   // replies, comments and moderation outcomes since a time; computed on request, nothing is stored or pushed
        const since = Math.max(intParam(url.searchParams.get("since")), now() - 30 * 864e5), out = [];
        const mine = await store.select("posts", { eq: { author_id: me.id }, limit: 300 }), allIds = mine.map(x => x.id), mineIds = mine.filter(x => x.status === "published").map(x => x.id), myCm = await store.select("comments", { eq: { author_id: me.id, status: "published" }, limit: 300 }), myCmIds = myCm.map(c => c.id);
        const onPosts = mineIds.length ? await store.select("comments", { in: { post_id: mineIds }, eq: { status: "published" }, gte: { created_at: since }, order: ["created_at", "desc"], limit: 100 }) : [], replies = myCmIds.length ? await store.select("comments", { in: { parent_id: myCmIds }, eq: { status: "published" }, gte: { created_at: since }, order: ["created_at", "desc"], limit: 100 }) : [];
        const seen = new Set(), items = [];
        for (const c of replies) if (c.author_id !== me.id && !seen.has(c.id)) { seen.add(c.id); items.push({ c, type: "reply" }); }
        for (const c of onPosts) if (c.author_id !== me.id && !seen.has(c.id)) { seen.add(c.id); items.push({ c, type: "comment" }); }
        items.sort((a, b) => b.c.created_at - a.c.created_at); const top = items.slice(0, 30);
        const profs = await store.select("profiles", { in: { id: [...new Set(top.map(i => i.c.author_id))] } }), postsById = await store.select("posts", { in: { id: [...new Set(top.map(i => i.c.post_id))] } });
        for (const { c, type } of top) out.push({ type, postId: c.post_id, title: (postsById.find(x => x.id === c.post_id) || {}).title || "", by: authorOf(c.author_id, profs).name, text: (c.body || "").slice(0, 100), ts: c.created_at });
        const dec = allIds.length ? await store.select("community_reports", { in: { target_id: allIds }, eq: { status: "removed", type: "post" }, gte: { decided_at: since }, limit: 50 }) : [];
        for (const r of dec) { const x = mine.find(y => y.id === r.target_id); if (x && !out.some(o => o.type === "removed" && o.postId === x.id)) out.push({ type: "removed", postId: x.id, title: x.title, by: "", text: r.decision_note || "", ts: r.decided_at || 0 }); }
        out.sort((a, b) => b.ts - a.ts); return json(200, { notifications: out.slice(0, 30), now: now() });
      }
      const pm = p.match(/^\/api\/community\/posts\/([0-9a-f-]{36})(?:\/(helpful|comments|delete))?$/i);
      if (pm) {
        const x = isUuid(pm[1]) ? (await store.select("posts", { eq: { id: pm[1], status: "published" }, limit: 1 }))[0] : null; if (!x) throw err(404, "That post is not available.");
        if (m === "GET" && !pm[2]) {
          const cs = await store.select("comments", { eq: { post_id: x.id, status: "published" }, order: ["created_at", "asc"], limit: 500 }), profs = await store.select("profiles", { in: { id: [...new Set(cs.map(c => c.author_id))] } });
          return json(200, { post: (await decorate([x], me))[0], comments: cs.map(c => ({ id: c.id, parentId: c.parent_id || "", body: c.body, author: authorOf(c.author_id, profs), createdAt: c.created_at, mine: c.author_id === me.id })) });
        }
        if (m === "POST" && pm[2] === "helpful") {
          if (x.author_id === me.id) return bad("You cannot mark your own post helpful.");
          if (await limited("help:" + me.id, 60, 36e5)) throw err(429, "Too many votes. Try again later.");
          const had = (await store.select("post_helpful", { eq: { post_id: x.id, user_id: me.id }, limit: 1 }))[0];
          if (had) await store.delete("post_helpful", { eq: { post_id: x.id, user_id: me.id } }); else { try { await store.insert("post_helpful", { post_id: x.id, user_id: me.id, created_at: now() }); } catch (e) { if (!(e instanceof StoreError && e.kind === "conflict")) throw e; } }
          return json(200, { helpful: (await store.select("post_helpful", { eq: { post_id: x.id } })).length, iHelped: !had });
        }
        if (m === "POST" && pm[2] === "comments") {
          if (await limited("cmt:" + me.id, 30, 36e5)) throw err(429, "You are commenting too fast. Try again later.");
          if (!isPro && (await store.select("comments", { eq: { author_id: me.id }, gte: { created_at: now() - 864e5 }, limit: 10 })).length >= 5) { if (await limited("fa:cmt:" + me.id, 2, 864e5)) await extras.raise({ kind: "free_abuse", level: "warning", source: "account", userId: me.id, summary: "Keeps hitting the free daily comment limit", dedupeMs: 864e5 }); return json(429, { error: "Free accounts can write 5 comments a day. Premium has no daily limit.", code: "comment_limit" }); }
          const b = await readJson(request, 8000), t = cleanText(b.body, 1000); if (t === null) return bad("Comments must be plain text of up to 1,000 characters."); if (t.length < 1) return bad("Write something first.");
          const lp = linkProblem(t); if (lp) return bad(lp);
          let parentId = ""; if (b.parentId) { const par = isUuid(b.parentId) ? (await store.select("comments", { eq: { id: b.parentId, post_id: x.id, status: "published" }, limit: 1 }))[0] : null; if (!par) return bad("That comment is not available."); parentId = par.parent_id || par.id; }   // replies stay one level deep
          const cid = crypto.randomUUID(), sc = await extras.screen({ text: t, userId: me.id, source: "comment", targetId: cid, extra: "On the post: " + x.title });
          const c = await store.insert("comments", { id: cid, post_id: x.id, author_id: me.id, parent_id: parentId, body: t, status: sc.hold ? "removed" : "published", created_at: now() });
          if (sc.hold) return json(202, { held: true, message: HELD_MSG });
          const cnt = (await store.select("comments", { eq: { post_id: x.id, status: "published" } })).length;
          return json(201, { comment: { id: c.id, parentId, body: t, author: authorOf(me.id, [me]), createdAt: c.created_at, mine: true }, comments: cnt });
        }
        if (m === "POST" && pm[2] === "delete") { if (x.author_id !== me.id) throw err(403, "You can only remove your own posts."); await store.update("posts", { eq: { id: x.id } }, { status: "removed", removed_by: me.id }); return json(200, { ok: true }); }
      }
      const cm = p.match(/^\/api\/community\/comments\/([0-9a-f-]{36})\/delete$/i);
      if (cm && m === "POST") { const c = isUuid(cm[1]) ? (await store.select("comments", { eq: { id: cm[1], status: "published" }, limit: 1 }))[0] : null; if (!c) throw err(404, "Not found."); if (c.author_id !== me.id) throw err(403, "You can only remove your own comments."); await store.update("comments", { eq: { id: c.id } }, { status: "removed" }); return json(200, { ok: true }); }
      const fm = p.match(/^\/api\/community\/follow\/([0-9a-f-]{36})$/i);
      if (fm && m === "POST") {
        if (fm[1] === me.id) return bad("You cannot follow yourself."); const t = isUuid(fm[1]) ? (await store.select("profiles", { eq: { id: fm[1] }, limit: 1 }))[0] : null; if (!t) throw err(404, "Student not found.");
        if (await limited("fol:" + me.id, 60, 36e5)) throw err(429, "Too many requests.");
        const had = (await store.select("follows", { eq: { follower_id: me.id, followee_id: t.id }, limit: 1 }))[0];
        if (had) await store.delete("follows", { eq: { follower_id: me.id, followee_id: t.id } }); else { try { await store.insert("follows", { follower_id: me.id, followee_id: t.id }); } catch (e) { if (!(e instanceof StoreError && e.kind === "conflict")) throw e; } }
        return json(200, { following: !had });
      }
      if (m === "POST" && p === "/api/community/report") {
        if (await limited("crep:" + me.id, 20, 36e5)) throw err(429, "Too many reports. Try again later.");
        const b = await readJson(request, 6000), type = b.type === "comment" ? "comment" : "post", kind = ["plagiarism", "copyright"].includes(b.kind) ? b.kind : "inappropriate";
        let reason = cleanText(b.reason, 300), details = "", source = "";
        if (kind !== "inappropriate") {   // plagiarism and copyright complaints need to say what was copied and from where, and only apply to posts
          if (type !== "post") return bad("Plagiarism and copyright complaints can only be made about a post.");
          details = cleanText(b.details, 1000); source = cleanText(b.source, 300);
          if (details === null || source === null) return bad("A field is too long or is not plain text."); if (source.length < 3) return bad("Tell us where the original work is (its title, author or link)."); if (details.length < 10) return bad("Describe what was copied, in at least 10 characters.");
          const lp = linkProblem(details, source); if (lp) return bad(lp); reason = details.slice(0, 300);
        } else if (!reason || reason.length < 3) return bad("Tell us briefly what is wrong.");
        const target = isUuid(b.id) ? (await store.select(type === "comment" ? "comments" : "posts", { eq: { id: b.id, status: "published" }, limit: 1 }))[0] : null;
        if (!target) throw err(404, "That content is not available."); if (target.author_id === me.id) return bad("You cannot report your own content.");
        if ((await store.select("community_reports", { eq: { reporter_id: me.id, target_id: target.id, status: "open" }, limit: 1 })).length) return json(200, { ok: true, duplicate: true });
        await store.insert("community_reports", { id: crypto.randomUUID(), type, target_id: target.id, reporter_id: me.id, reason, kind, details, source, status: "open", created_at: now(), decision_note: "", decided_by: "", decided_at: 0 }); return json(201, { ok: true });
      }
      if (m === "GET" && p === "/api/admin/community/reports") {
        const sp = url.searchParams, history = sp.get("view") === "history", kindF = ["inappropriate", "plagiarism", "copyright"].includes(sp.get("kind")) ? sp.get("kind") : "";
        const q = history ? { in: { status: ["removed", "dismissed"] }, order: ["decided_at", "desc"], limit: 100 } : { eq: { status: "open" }, order: ["created_at", "desc"], limit: 100 }; if (kindF) q.eq = { ...(q.eq || {}), kind: kindF };
        const open = await store.select("community_reports", q), out = [];
        for (const r of open) { const t = (await store.select(r.type === "comment" ? "comments" : "posts", { eq: { id: r.target_id }, limit: 1 }))[0], ids = [r.reporter_id, t && t.author_id, r.decided_by].filter(Boolean), profs = await store.select("profiles", { in: { id: ids } });
          out.push({ id: r.id, type: r.type, kind: r.kind || "inappropriate", reason: r.reason, details: r.details || "", source: r.source || "", ts: r.created_at, reporter: authorOf(r.reporter_id, profs).name, author: t ? authorOf(t.author_id, profs).name : "", title: t && t.title, excerpt: t ? (t.body || "").slice(0, 200) : "(already removed)", live: !!(t && t.status === "published"), status: r.status, decision: history ? { by: r.decided_by ? authorOf(r.decided_by, profs).name : "", at: r.decided_at || 0, note: r.decision_note || "" } : undefined }); }
        return json(200, { reports: out });
      }
      const rm = p.match(/^\/api\/admin\/community\/reports\/([0-9a-f-]{36})\/resolve$/i);
      if (rm && m === "POST") {
        const r = isUuid(rm[1]) ? (await store.select("community_reports", { eq: { id: rm[1] }, limit: 1 }))[0] : null; if (!r) throw err(404, "Report not found."); const b = await readJson(request, 2000), remove = b.action === "remove", note = cleanText(b.note, 500);
        if (note === null) return bad("The note is too long or is not plain text."); if (r.status !== "open") return bad("This report has already been decided.");
        const rec = { decision_note: note, decided_by: me.id, decided_at: now() };
        if (remove) { await store.update(r.type === "comment" ? "comments" : "posts", { eq: { id: r.target_id } }, { status: "removed", ...(r.type === "post" ? { removed_by: me.id } : {}) }); await store.update("community_reports", { eq: { target_id: r.target_id, status: "open" } }, { status: "removed", ...rec }); }
        else await store.update("community_reports", { eq: { id: r.id } }, { status: "dismissed", ...rec });
        await audit(me.id, "community:" + (remove ? "remove" : "dismiss"), r.target_id); return json(200, { ok: true });
      }
      if (m === "POST" && p === "/api/admin/categories") {
        const b = await readJson(request, 2000), name = cleanText(b.name, 60); if (!name || name.length < 2) return bad("Give the category a name."); if (linkProblem(name)) return bad("Please remove the link.");
        try { const c = await store.insert("categories", { name, active: true }); await audit(me.id, "category:add", c.id); return json(201, { category: { id: c.id, name: c.name } }); } catch (e) { if (e instanceof StoreError && e.kind === "conflict") return bad("That category already exists."); throw e; }
      }
    }
    if (p.startsWith("/api/")) throw err(404, "Not found.");
    if ((m === "GET" || m === "HEAD") && serveStatic) return serveStatic(p);
    throw err(404, "Not found.");
  }

  // ---------- the front door: every request passes through here ----------
  return async function handle(request, info = {}) {
    const requestId = crypto.randomUUID().slice(0, 8); let where = "";
    try {
      const url = new URL(request.url), m = request.method, origin = request.headers.get("origin"); where = m + " " + url.pathname.replace(/[0-9a-f-]{36}/gi, ":id");
      info.ip = info.ip || request.headers.get("cf-connecting-ip") || "unknown";
      if (!["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"].includes(m)) throw err(405, "Method not allowed.");
      const sameOrigin = !origin || origin === url.origin, allowed = sameOrigin || ORIGINS.includes(origin);
      const cors = origin && ORIGINS.includes(origin) ? { "access-control-allow-origin": origin, "access-control-allow-headers": "content-type, authorization", "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS", "access-control-max-age": "600", vary: "origin" } : {};
      if (m === "OPTIONS") return json(allowed ? 204 : 403, allowed ? {} : { error: "Origin not allowed." }, cors);
      if (WRITE.has(m) && (!allowed || request.headers.get("sec-fetch-site") === "cross-site" && !ORIGINS.includes(origin || ""))) { await extras.raise({ kind: "breach", level: "warning", source: "system", summary: "A write request from another website was blocked (" + url.pathname.replace(/[0-9a-f-]{36}/gi, ":id").slice(0, 60) + ")", dedupeMs: 36e5 }); throw err(403, "Request blocked (cross-site)."); }
      if (!url.pathname.startsWith("/api/") && serveStatic) { const r = await route(request, url, info); return r; }
      const res = await route(request, url, info);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message, ...(e.code ? { code: e.code } : {}) });
      if (e instanceof StoreError) { console.error("[" + requestId + "] store:", e.kind, e.status); return json(503, { error: "The service is temporarily unavailable. Please try again.", requestId }); }
      console.error("[" + requestId + "] unexpected:", e && e.stack || e); await extras.recordIssue(where, e && e.message); return json(500, { error: "Something went wrong. Please try again.", requestId });
    }
  };
}

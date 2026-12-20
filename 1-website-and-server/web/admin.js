/* RemDesk admin panel additions: overview statistics, student account summary, suspend / reinstate, audit log.
   The server enforces every one of these (admin sign-in, and the 403 for anyone else); this file only draws the screens.
   Student names, reasons and notes are always shown as plain text (textContent), never as HTML. */
const admEl = id => document.getElementById(id);
const admWhen = t => new Date(t).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
const admPlural = (n, one, many) => n + " " + (n === 1 ? one : many);
const ADM_LABEL = { "plan:premium": "Granted Premium", "plan:free": "Set to free", "user:suspend": "Paused community access", "user:reinstate": "Restored community access", "community:remove": "Removed content", "community:dismiss": "Dismissed a report", "category:add": "Added a category", "business:update": "Updated business details", "share:takedown": "Took down a shared page", "alert:remove": "Removed held content (alert)", "alert:release": "Released held content (false alarm)", "alert:resolve": "Resolved an alert", "alert:dismiss": "Dismissed an alert", "announce:create": "Published an announcement", "announce:update": "Changed an announcement", "announce:delete": "Deleted an announcement", "support:reply": "Replied to a support request", "support:resolve": "Resolved a support request", "issue:resolved": "Marked a system issue resolved", "issue:ignored": "Ignored a system issue", "issue:open": "Reopened a system issue", "backup:export": "Downloaded a backup", "backup:confirm": "Recorded a backup check" };
let ADM_AUDIT = { next: 0 }, ADM_STATS_AT = 0;

// ---------- overview ----------
function admTile(n, label, sub) { const t = mkEl("div", "adm-tile"); t.append(mkEl("b", "", String(n)), mkEl("span", "", label)); if (sub) t.appendChild(mkEl("small", "muted", sub)); return t; }
function admBars(label, rows, key) {
  const wrap = mkEl("div", "adm-series"), total = rows.reduce((n, r) => n + r[key], 0), mx = Math.max(1, ...rows.map(r => r[key]));
  wrap.append(mkEl("span", "adm-slabel", label + " · " + total)); const bars = mkEl("div", "adm-bars"); bars.setAttribute("role", "img"); bars.setAttribute("aria-label", label + ": " + total + " in the last 14 days");
  rows.forEach(r => { const i = mkEl("i"); i.style.height = Math.max(r[key] ? 12 : 3, Math.round(r[key] / mx * 100)) + "%"; i.title = r.day + ": " + r[key]; bars.appendChild(i); }); wrap.appendChild(bars); return wrap;
}
async function admStats() {
  admBadges(); admWeb(); admSystem(); const box = admEl("admStats"); if (!box) return; if (!box.children.length) box.textContent = "Loading…";
  try {
    const d = await api("/api/admin/stats"); ADM_STATS_AT = Date.now(); box.textContent = "";
    const s = d.students, c = d.community, sec = (title, tiles) => { const h = mkEl("h4", "", title), g = mkEl("div", "adm-tiles"); tiles.forEach(t => g.appendChild(t)); box.append(h, g); };
    sec("Students", [admTile(s.total, "students in all"), admTile(s.premium, "Premium subscribers", "paid or granted, not expired"), admTile(s.free, "Free students")]);
    sec("Sign-ups and access", [admTile(s.new7, "new this week", s.new30 + " this month"), admTile(s.suspended, "paused"), admTile(s.awaitingConsent, "not yet accepted the terms")]);
    const ms = admEl("admModSummary"); if (ms) { ms.textContent = ""; const g = mkEl("div", "adm-tiles"); [admTile(c.posts, "published posts", c.postsRemoved + " removed"), admTile(c.comments, "comments"), admTile(c.openReports, "open reports", c.openByKind.inappropriate + " general · " + c.openByKind.plagiarism + " plagiarism · " + c.openByKind.copyright + " copyright"), admTile(c.decided30, "decided in 30 days")].forEach(t => g.appendChild(t)); ms.appendChild(g); }
    sec("Shared pages", [admTile(d.sharing.activePages, "active shared pages"), admTile(d.sharing.reports, "reports on shared pages")]);
    box.appendChild(mkEl("h4", "", "Last 14 days")); const sv = mkEl("div", "adm-serieswrap"); sv.append(admBars("Sign-ups", d.series, "signups"), admBars("Posts", d.series, "posts"), admBars("Comments", d.series, "comments")); box.appendChild(sv);
    box.appendChild(mkEl("p", "muted adm-fine", "Updated " + admWhen(d.generatedAt) + "." + (d.capped ? " Some counts stop at 5,000 and may be higher." : "") + " Payments are not built yet, so there are no payment figures."));
  } catch (e) { box.textContent = e.message; }
}

// ---------- students ----------
function admUserChips(u) {
  const c = mkEl("span", "adm-chips"); c.appendChild(mkEl("span", "chip " + (u.plan === "premium" ? "kind-plagiarism" : ""), u.plan === "premium" ? "Premium" : "Free"));
  if (u.role === "admin") c.appendChild(mkEl("span", "chip kind-inappropriate", "Admin")); if (u.suspended) c.appendChild(mkEl("span", "chip st-removed", "Paused")); return c;
}
function admUserRow(u) {
  const wrap = mkEl("div", "adm-user"); wrap.dataset.id = u.id; const r = mkEl("div", "arow"), info = mkEl("div", "ainfo");
  const nm = mkEl("button", "linkish adm-name", u.name || "(no name)"); nm.type = "button"; nm.dataset.act = "admUserOpen"; nm.dataset.id = u.id; nm.setAttribute("aria-expanded", "false");
  info.append(nm, admUserChips(u), mkEl("small", "muted", u.email + (u.planExpires ? " · Premium until " + dt(u.planExpires) : "") + " · joined " + dt(u.createdAt)));
  r.appendChild(info);
  if (u.role !== "admin") { const mk = (t, plan, cls) => { const b = mkEl("button", cls, t); b.dataset.act = "admPlan"; b.dataset.id = u.id; b.dataset.plan = plan; return b; }; r.append(mk("Premium 30 days", "premium", "btn small"), mk("Make free", "free", "btn small secondary")); }
  wrap.appendChild(r); const det = mkEl("div", "adm-detail"); det.hidden = true; wrap.appendChild(det); return wrap;
}
function admFact(k, v) { const d = mkEl("div", "adm-fact"); d.append(mkEl("span", "muted", k), mkEl("b", "", String(v))); return d; }
async function admUserOpen(el) {
  const wrap = el.closest(".adm-user"), det = wrap.querySelector(".adm-detail"), id = wrap.dataset.id;
  if (!det.hidden) { det.hidden = true; el.setAttribute("aria-expanded", "false"); return; }
  det.hidden = false; el.setAttribute("aria-expanded", "true"); det.textContent = "Loading…"; await admFillDetail(id, det);
}
async function admFillDetail(id, det) {
  try {
    const d = await api("/api/admin/users/" + id), u = d.user, a = d.activity; det.textContent = "";
    const facts = mkEl("div", "adm-facts"); facts.append(admFact("Joined", dt(u.createdAt)), admFact("Terms accepted", u.consentAt ? dt(u.consentAt) : "Not yet"), admFact("School and course shown publicly", u.publicProfileShown ? "Yes (student chose)" : "No"),
      admFact("Posts", a.posts + (a.postsRemoved ? " (" + a.postsRemoved + " removed)" : "")), admFact("Comments", a.comments), admFact("Reports against their content", a.reportsAgainst + (a.openReportsAgainst ? " (" + a.openReportsAgainst + " open)" : "")), admFact("Reports they have made", a.reportsMade), admFact("Shared pages", a.sharedPages));
    det.appendChild(facts);
    det.appendChild(mkEl("p", "muted adm-fine", "Only account and community facts are shown. A student's notebook stays in their own storage and is never visible here."));
    if (u.role !== "admin") {
      const box = mkEl("div", "adm-susp");
      if (u.suspended) {
        box.appendChild(mkEl("h4", "", "Community access is paused")); box.appendChild(mkEl("p", "", "Reason shown to the student: " + (u.suspendReason || "(none)") + (u.suspendedUntil ? ". Ends " + admWhen(u.suspendedUntil) + "." : ". Until you reinstate.")));
        const note = document.createElement("input"); note.className = "adm-sreason"; note.maxLength = 300; note.placeholder = "Note for the record (optional)"; note.setAttribute("aria-label", "Note for the record");
        const b = mkEl("button", "btn small", "Restore access"); b.type = "button"; b.dataset.act = "admReinstate"; b.dataset.id = u.id; box.append(note, b);
      } else {
        box.appendChild(mkEl("h4", "", "Pause community access")); box.appendChild(mkEl("p", "muted adm-fine", "Blocks posting, commenting, voting, reporting, sharing and public profile changes. The student sees the reason you write. Their notebook is not affected."));
        const reason = document.createElement("input"); reason.className = "adm-sreason"; reason.maxLength = 300; reason.placeholder = "Reason (the student will see this)"; reason.setAttribute("aria-label", "Reason for pausing");
        const days = document.createElement("select"); days.className = "adm-sdays"; days.setAttribute("aria-label", "How long"); [["0", "Until I restore it"], ["1", "1 day"], ["3", "3 days"], ["7", "7 days"], ["14", "14 days"], ["30", "30 days"], ["90", "90 days"]].forEach(([v, t]) => { const o = mkEl("option", "", t); o.value = v; days.appendChild(o); });
        const b = mkEl("button", "btn small", "Pause access"); b.type = "button"; b.dataset.act = "admSuspend"; b.dataset.id = u.id; const msg = mkEl("p", "feedback adm-smsg"); msg.setAttribute("role", "status"); box.append(reason, days, b, msg);
      }
      det.appendChild(box);
    }
    det.appendChild(mkEl("h4", "", "Admin history for this student")); if (!d.history.length) det.appendChild(mkEl("p", "muted", "Nothing recorded."));
    d.history.forEach(h => det.appendChild(mkEl("p", "adm-hist", admWhen(h.ts) + " · " + (ADM_LABEL[h.action] || h.action) + " by " + h.by + (h.detail ? " · " + h.detail : ""))));
  } catch (e) { det.textContent = e.message; }
}
async function admSuspend(el) {
  const det = el.closest(".adm-detail"), reason = det.querySelector(".adm-sreason").value, days = det.querySelector(".adm-sdays").value, msg = det.querySelector(".adm-smsg"), id = el.dataset.id; msg.textContent = "Saving…";
  try { const d = await api("/api/admin/users/" + id + "/suspend", { method: "POST", body: JSON.stringify({ reason, days: +days }) }); toast("Community access paused. Their notebook is untouched."); admReplaceRow(d.user, true); } catch (e) { msg.textContent = e.message; }
}
async function admReinstate(el) {
  const det = el.closest(".adm-detail"), note = det.querySelector(".adm-sreason").value, id = el.dataset.id;
  try { const d = await api("/api/admin/users/" + id + "/reinstate", { method: "POST", body: JSON.stringify({ reason: note }) }); toast("Community access restored."); admReplaceRow(d.user, true); } catch (e) { toast(e.message); }
}
function admReplaceRow(u, reopen) {
  const old = document.querySelector('.adm-user[data-id="' + u.id + '"]'); if (!old) return; const fresh = admUserRow(u); old.replaceWith(fresh);
  if (reopen) { const det = fresh.querySelector(".adm-detail"); det.hidden = false; fresh.querySelector(".adm-name").setAttribute("aria-expanded", "true"); admFillDetail(u.id, det); }
}

// ---------- audit log ----------
async function admAudit(more) {
  const box = admEl("admAuditList"), area = (admEl("admAuditArea") || {}).value || ""; if (!more) { box.textContent = "Loading…"; ADM_AUDIT = { next: 0 }; }
  try {
    const d = await api("/api/admin/audit?limit=25" + (area ? "&area=" + area : "") + (more && ADM_AUDIT.next ? "&before=" + ADM_AUDIT.next : "")); if (!more) box.textContent = "";
    if (!d.entries.length && !more) box.appendChild(mkEl("p", "muted", "Nothing recorded yet."));
    d.entries.forEach(e => { const r = mkEl("div", "adm-log"); r.append(mkEl("b", "", ADM_LABEL[e.action] || e.action), mkEl("span", "", " · " + e.by + (e.target ? " → " + e.target : "")), mkEl("small", "muted", admWhen(e.ts) + (e.detail ? " · " + e.detail : ""))); box.appendChild(r); });
    ADM_AUDIT.next = d.next; admEl("admAuditMore").hidden = !d.more;
  } catch (e) { box.textContent = e.message; }
}
const RD7_ACT_BASE = { admStats, admUserOpen, admSuspend, admReinstate, admAudit: () => admAudit(false), admAuditMore: () => admAudit(true), admUsersMore: () => admUsers(true) };

// ================= Admin tabs: Overview | Reports | Alerts | Announcements | Support =================
const ADM_TABS = ["overview", "reports", "alerts", "announce", "support"], ADM_LOADED = {};
const admAct = (cls, text, act, data) => { const b = mkEl("button", cls, text); b.type = "button"; b.dataset.act = act; Object.entries(data || {}).forEach(([k, v]) => b.dataset[k] = v); return b; };
const admEmpty = (box, text) => { box.textContent = ""; box.appendChild(mkEl("p", "muted", text)); };
function admTab(el) {
  const tab = el.dataset.tab; if (!ADM_TABS.includes(tab)) return;
  ADM_TABS.forEach(t => { const on = t === tab, b = admEl("admT-" + t), p = admEl("admP-" + t); if (b) { b.setAttribute("aria-selected", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; } if (p) p.hidden = !on; });
  if (tab === "overview") admStats(); if (tab === "reports") { if (typeof admReports === "function") admReports(); admIssues(); admAudit(false); }
  if (tab === "alerts") admAlerts(); if (tab === "announce") admAnList(); if (tab === "support") admSupport(); admBadges();
  window.scrollTo({ top: 0 }); { const sg = document.querySelector(".stage"); if (sg) sg.scrollTop = 0; }
}
document.addEventListener("keydown", e => { const t = e.target.closest && e.target.closest("#admTabs [role=tab]"); if (!t || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return; const i = ADM_TABS.indexOf(t.dataset.tab), n = ADM_TABS[(i + (e.key === "ArrowRight" ? 1 : ADM_TABS.length - 1)) % ADM_TABS.length], b = admEl("admT-" + n); if (b) { b.focus(); b.click(); } });

// counts on the tabs, and the red bar when a threat to life is waiting
async function admBadges() {
  try {
    const d = await api("/api/admin/badges"), set = (id, n) => { const e = admEl(id); if (e) { e.hidden = !n; e.textContent = String(n); } };
    set("admB-alerts", d.alerts.open); set("admB-support", d.support); set("admB-reports", d.reports);
    const nav = admEl("navAdmin"); if (nav) { let b = nav.querySelector(".adm-badge"); if (!b) { b = mkEl("span", "adm-badge crit"); nav.appendChild(b); } b.hidden = !d.alerts.critical; b.textContent = String(d.alerts.critical); b.setAttribute("aria-label", d.alerts.critical + " urgent alerts"); }
    const bar = admEl("admAlertBar"); if (bar) { bar.hidden = !d.alerts.critical; bar.textContent = ""; if (d.alerts.critical) { bar.append(mkEl("b", "", "⚠ " + admPlural(d.alerts.critical, "urgent alert", "urgent alerts") + " waiting. "), admAct("btn small", "Review now", "admTab", { tab: "alerts" })); } }
  } catch (e) { /* the badges are a convenience; the tabs still work */ }
}
if (!window.ADM_POLL) window.ADM_POLL = setInterval(() => { const a = admEl("adminTools"); if (a && a.style.display !== "none" && document.visibilityState === "visible") admBadges(); }, 45000);

// ---------- overview: web analytics ----------
async function admWeb() {
  const box = admEl("admWeb"); if (!box) return; if (!box.children.length) box.textContent = "Loading…";
  try {
    const d = await api("/api/admin/web-analytics"); box.textContent = "";
    const g = mkEl("div", "adm-tiles"); [admTile(d.today, "page views today"), admTile(d.last7, "last 7 days"), admTile(d.last30, "last 30 days")].forEach(t => g.appendChild(t)); box.appendChild(g);
    const sv = mkEl("div", "adm-serieswrap"); sv.appendChild(admBars("Page views", d.series, "views")); box.appendChild(sv);
    if (d.topPages.length) { box.appendChild(mkEl("h4", "", "Most viewed pages (14 days)")); d.topPages.forEach(t => box.appendChild(mkEl("p", "adm-hist", t.page + " · " + t.views))); }
    else box.appendChild(mkEl("p", "muted adm-fine", "No page views counted yet."));
  } catch (e) { box.textContent = e.message; }
}

// ---------- reports tab: issues in the system ----------
async function admIssues() {
  const box = admEl("admIssueList"); if (!box) return; box.textContent = "Loading…";
  try {
    const d = await api("/api/admin/issues?status=" + (admEl("admIssueView").value || "open")); box.textContent = "";
    if (!d.issues.length) return admEmpty(box, "No issues. Nothing has gone wrong that the server noticed.");
    d.issues.forEach(i => { const r = mkEl("div", "adm-log"); r.append(mkEl("b", "", i.route + (i.count > 1 ? "  ×" + i.count : "")), mkEl("span", "", i.message), mkEl("small", "muted", "First " + admWhen(i.firstSeen) + " · last " + admWhen(i.lastSeen) + " · " + i.status));
      const row = mkEl("div", "notes-actions"); if (i.status === "open") row.append(admAct("btn small", "Mark resolved", "admIssueSet", { id: i.id, st: "resolved" }), admAct("btn small secondary", "Ignore", "admIssueSet", { id: i.id, st: "ignored" })); else row.appendChild(admAct("btn small secondary", "Reopen", "admIssueSet", { id: i.id, st: "open" })); r.appendChild(row); box.appendChild(r); });
  } catch (e) { box.textContent = e.message; }
}
async function admIssueSet(el) { try { await api("/api/admin/issues/" + el.dataset.id + "/status", { method: "POST", body: JSON.stringify({ status: el.dataset.st }) }); admIssues(); } catch (e) { toast(e.message); } }

// ---------- alerts ----------
const ALERT_KIND = { threat: "Threat to life", breach: "System breach", free_abuse: "Free-plan abuse", message_report: "Reported chat" }, ALERT_SRC = { post: "Community post", comment: "Community comment", message: "Message", account: "Account", system: "System" };
async function admAlerts() {
  const box = admEl("admAlertList"); if (!box) return; box.textContent = "Loading…";
  try {
    const kind = admEl("admAlertKind").value, closed = admEl("admAlertView").value === "closed", d = await api("/api/admin/alerts?status=" + (closed ? "closed" : "open") + (kind ? "&kind=" + kind : "")); box.textContent = "";
    if (!d.alerts.length) return admEmpty(box, closed ? "Nothing decided yet." : "No open alerts.");
    d.alerts.forEach(a => {
      const r = mkEl("div", "adm-alert lvl-" + a.level), head = mkEl("div", "adm-alert-head");
      head.append(mkEl("span", "chip lvl-" + a.level, a.level === "critical" ? "Urgent" : a.level === "watch" ? "Watch" : "Warning"), mkEl("b", "", ALERT_KIND[a.kind] || a.kind), mkEl("span", "muted", " · " + (ALERT_SRC[a.source] || a.source) + " · " + admWhen(a.ts)));
      r.appendChild(head); r.appendChild(mkEl("p", "adm-alert-sum", a.summary));
      if (a.user) r.appendChild(mkEl("small", "muted", "Student: " + a.user.name + " · " + a.user.email + " · " + a.user.plan + (a.user.suspended ? " · community access paused" : "")));
      if (a.excerpt) { const q = mkEl("pre", "adm-excerpt", a.excerpt); r.appendChild(q); }
      if (a.held) r.appendChild(mkEl("p", "adm-fine", a.status === "open" ? "This was held back. Other students cannot see it yet." : "This was held back."));
      if (closed) r.appendChild(mkEl("small", "muted", (a.status === "false_alarm" ? "Marked as a false alarm" : "Resolved") + " by " + a.decision.by + ", " + admWhen(a.decision.at) + (a.decision.note ? " · " + a.decision.note : "")));
      else {
        const note = document.createElement("input"); note.className = "adm-note"; note.maxLength = 300; note.placeholder = "Note for the record (what you did, who you told)"; note.setAttribute("aria-label", "Note for the record"); r.appendChild(note);
        const row = mkEl("div", "notes-actions");
        if (a.held) row.append(admAct("btn small", "Remove for good", "admAlertDo", { id: a.id, action: "remove" }), admAct("btn small secondary", "Not a threat: publish it", "admAlertDo", { id: a.id, action: "release" }));
        else row.append(admAct("btn small", "Resolved", "admAlertDo", { id: a.id, action: "resolve" }), admAct("btn small secondary", "False alarm", "admAlertDo", { id: a.id, action: "dismiss" }));
        if (a.user && !a.user.suspended) row.appendChild(admAct("btn small secondary", "Pause community access", "admAlertPause", { uid: a.user.id }));
        r.appendChild(row);
      }
      box.appendChild(r);
    });
  } catch (e) { box.textContent = e.message; }
}
async function admAlertDo(el) {
  const note = (el.closest(".adm-alert").querySelector(".adm-note") || {}).value || "";
  try { await api("/api/admin/alerts/" + el.dataset.id + "/resolve", { method: "POST", body: JSON.stringify({ action: el.dataset.action, note }) }); toast("Recorded."); admAlerts(); admBadges(); } catch (e) { toast(e.message); }
}
async function admAlertPause(el) {
  if (!confirm("Pause this student's community and sharing access? Their notebook is not affected. You can restore it later from Students and plans.")) return;
  try { await api("/api/admin/users/" + el.dataset.uid + "/suspend", { method: "POST", body: JSON.stringify({ reason: "Paused while a moderator looks into a safety concern.", days: 0 }) }); toast("Community access paused."); admAlerts(); } catch (e) { toast(e.message); }
}

// ---------- announcements ----------
const AN_KIND = { event: "Event", system: "System update", shoutout: "Student shout-out", general: "General" };
function admAnKindUI() { const k = admEl("anKind").value; admEl("anEventRow").hidden = k !== "event"; admEl("anShoutRow").hidden = k !== "shoutout"; }
document.addEventListener("change", e => { if (e.target && e.target.id === "anKind") admAnKindUI(); });
async function admAnPost() {
  const m = admEl("anMsg"), k = admEl("anKind").value, when = admEl("anWhen").value; m.textContent = "Publishing…";
  try {
    await api("/api/admin/announcements", { method: "POST", body: JSON.stringify({ kind: k, title: admEl("anTitle").value, body: admEl("anBody").value, eventAt: when ? new Date(when).getTime() : 0, shoutName: admEl("anShout").value, pinned: admEl("anPin").checked }) });
    ["anTitle", "anBody", "anShout", "anWhen"].forEach(i => admEl(i).value = ""); admEl("anPin").checked = false; m.textContent = "Published. Students will see it on their dashboard."; admAnList();
  } catch (e) { m.textContent = e.message; }
}
async function admAnList() {
  const box = admEl("admAnList"); if (!box) return; box.textContent = "Loading…"; admAnKindUI();
  try {
    const d = await api("/api/admin/announcements"); box.textContent = ""; if (!d.announcements.length) return admEmpty(box, "No announcements yet.");
    d.announcements.forEach(a => {
      const r = mkEl("div", "adm-log"); r.append(mkEl("b", "", (a.pinned ? "📌 " : "") + a.title), mkEl("span", "", AN_KIND[a.kind] + " · " + (a.status === "live" ? (a.kind === "system" ? "Ongoing" : "Live") : a.status === "resolved" ? "Resolved" : "Archived") + (a.eventAt ? " · " + admWhen(a.eventAt) : "") + (a.shoutName ? " · " + a.shoutName : "")), mkEl("small", "muted", a.body.slice(0, 160) + (a.body.length > 160 ? "…" : "")));
      const row = mkEl("div", "notes-actions");
      if (a.kind === "system" && a.status === "live") row.appendChild(admAct("btn small", "Mark resolved", "admAnSet", { id: a.id, st: "resolved" }));
      if (a.status !== "archived") row.appendChild(admAct("btn small secondary", "Archive", "admAnSet", { id: a.id, st: "archived" })); else row.appendChild(admAct("btn small secondary", "Show again", "admAnSet", { id: a.id, st: "live" }));
      row.append(admAct("btn small secondary", a.pinned ? "Unpin" : "Pin", "admAnPinToggle", { id: a.id, pin: a.pinned ? "" : "1" }), admAct("btn small secondary", "Delete", "admAnDel", { id: a.id })); r.appendChild(row); box.appendChild(r);
    });
  } catch (e) { box.textContent = e.message; }
}
async function admAnSet(el) { try { await api("/api/admin/announcements/" + el.dataset.id, { method: "PUT", body: JSON.stringify({ status: el.dataset.st }) }); admAnList(); } catch (e) { toast(e.message); } }
async function admAnPinToggle(el) { try { await api("/api/admin/announcements/" + el.dataset.id, { method: "PUT", body: JSON.stringify({ pinned: !!el.dataset.pin }) }); admAnList(); } catch (e) { toast(e.message); } }
async function admAnDel(el) { if (!confirm("Delete this announcement for everyone?")) return; try { await api("/api/admin/announcements/" + el.dataset.id, { method: "DELETE" }); admAnList(); } catch (e) { toast(e.message); } }

// ---------- support ----------
const SUP_CAT = { technical: "Technical", account: "Account", billing: "Premium / payment", other: "Other" };
async function admSupport() {
  const box = admEl("admSupList"); if (!box) return; box.textContent = "Loading…";
  try {
    const st = admEl("admSupView").value, d = await api("/api/admin/support" + (st ? "?status=" + st : "")); box.textContent = ""; if (!d.tickets.length) return admEmpty(box, "Nothing here.");
    d.tickets.forEach(t => {
      const r = mkEl("div", "adm-alert"), head = mkEl("div", "adm-alert-head"); head.append(mkEl("span", "chip", SUP_CAT[t.category] || t.category), mkEl("b", "", t.subject), mkEl("span", "muted", " · " + admWhen(t.ts) + " · " + t.status));
      r.appendChild(head); if (t.student) r.appendChild(mkEl("small", "muted", t.student.name + " · " + t.student.email + " · " + t.student.plan)); r.appendChild(mkEl("pre", "adm-excerpt", t.message)); if (t.context) r.appendChild(mkEl("small", "muted", "Where: " + t.context));
      if (t.reply) r.appendChild(mkEl("p", "adm-fine", "Your reply (" + admWhen(t.repliedAt) + "): " + t.reply));
      if (t.status !== "resolved") { const ta = document.createElement("textarea"); ta.className = "adm-note"; ta.rows = 2; ta.maxLength = 2000; ta.placeholder = "Reply to the student"; ta.setAttribute("aria-label", "Reply to the student"); r.appendChild(ta);
        const row = mkEl("div", "notes-actions"); row.append(admAct("btn small", "Send reply", "admSupReply", { id: t.id }), admAct("btn small secondary", "Reply and resolve", "admSupReply", { id: t.id, resolve: "1" }), admAct("btn small secondary", "Resolve without reply", "admSupReply", { id: t.id, resolve: "1", bare: "1" })); r.appendChild(row); }
      box.appendChild(r);
    });
  } catch (e) { box.textContent = e.message; }
}
async function admSupReply(el) {
  const ta = el.closest(".adm-alert").querySelector("textarea"), reply = el.dataset.bare ? "" : ta.value;
  try { await api("/api/admin/support/" + el.dataset.id + "/reply", { method: "POST", body: JSON.stringify({ reply, resolve: !!el.dataset.resolve }) }); toast("Saved."); admSupport(); admBadges(); } catch (e) { toast(e.message); }
}


// ---------- releases and recovery ----------
const BK_KIND = { export: "Downloaded from here", supabase: "Supabase backup checked", manual: "Other backup checked" };
const admAgo = h => h === null || h === undefined ? "never" : h < 1 ? "less than an hour ago" : h < 48 ? h + " hours ago" : Math.floor(h / 24) + " days ago";
async function admSystem() {
  const box = admEl("admSystem"); if (!box) return; if (!box.children.length) box.textContent = "Loading…";
  try {
    const d = await api("/api/admin/system"); let web = null; try { const r = await fetch("version.json?" + Date.now(), { cache: "no-store" }); if (r.ok) web = await r.json(); } catch (e) {}
    box.textContent = "";
    const rows = mkEl("div", "adm-sys"), row = (label, value, state, hint) => { const r = mkEl("div", "adm-sysrow" + (state ? " " + state : "")); r.append(mkEl("span", "adm-syslabel", label), mkEl("b", "", value)); if (hint) r.appendChild(mkEl("small", "muted", hint)); rows.appendChild(r); };
    const wv = web && web.version ? web.version : "unknown";
    row("Website", wv + (web && web.commit ? "  ·  build " + web.commit : "") + (web && web.builtAt ? "  ·  " + admWhen(Date.parse(web.builtAt)) : ""), wv === "unknown" || wv === "dev" ? "" : wv === d.backend.version ? "ok" : "warn", wv === "dev" ? "Development copy (not a Cloudflare build)." : wv !== "unknown" && wv !== d.backend.version ? "This browser is showing an older website than the server. Refresh the page (Ctrl+Shift+R)." : "");
    row("Backend (API)", d.backend.version, "ok", d.store === "local" ? "Running on the local file store (development)." : "");
    const mg = d.migrations;
    if (!mg.tracking) row("Database updates", "Not tracked yet", "bad", "Run supabase/upgrade-2026-12-release-tracking.sql once in the Supabase SQL editor.");
    else if (mg.pending.length) row("Database updates", mg.applied.length + " applied, " + mg.pending.length + " waiting", "bad", "Run these in the Supabase SQL editor, in this order: " + mg.pending.map(x => x.file).join(", "));
    else row("Database updates", mg.applied.length + " applied, none waiting", "ok", mg.ahead.length ? "The database is ahead of this code by: " + mg.ahead.join(", ") + ". That is fine after a rollback." : "");
    const bk = d.backups; row("Latest backup", bk.lastAt ? admAgo(bk.ageHours) : "None recorded", bk.fresh ? "ok" : "bad", bk.fresh ? "" : "Take or confirm a backup before a major release.");
    box.appendChild(rows);
    if (bk.recent.length) { const det = document.createElement("details"); det.className = "hl-list"; det.appendChild(mkEl("summary", "", "Backup log (" + bk.recent.length + ")")); bk.recent.forEach(r => det.appendChild(mkEl("p", "adm-hist", admWhen(r.at) + " · " + (BK_KIND[r.kind] || r.kind) + " · " + r.summary))); box.appendChild(det); }
    box.appendChild(mkEl("h4", "adm-h4", "Update history"));
    d.releases.slice(0, 8).forEach((r, i) => { const det = document.createElement("details"); det.className = "hl-list"; if (i === 0) det.open = true; det.appendChild(mkEl("summary", "", r.version + " · " + r.date + (r.approx ? " (approx.)" : "") + " · " + r.title)); const ul = mkEl("ul", "adm-steps"); r.changes.forEach(c => ul.appendChild(mkEl("li", "", c))); det.appendChild(ul); if (r.migrations && r.migrations.length) det.appendChild(mkEl("small", "muted", "Database updates: " + r.migrations.join(", "))); box.appendChild(det); });
  } catch (e) { box.textContent = e.message; }
}
async function admBackupDownload() {
  const m = admEl("admBackupMsg"); m.textContent = "Preparing the backup…";
  try {
    const d = await api("/api/admin/backup/export"), name = "remdesk-backup-" + new Date(d.takenAt).toISOString().slice(0, 16).replace(/[:T]/g, "-") + ".json", url = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: "application/json" })), a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    const total = Object.values(d.counts).reduce((x, y) => x + y, 0);
    m.textContent = "Downloaded " + name + " (" + total + " rows)." + (d.truncated.length ? " WARNING: " + d.truncated.join(", ") + " have more rows than one backup holds, so this file is incomplete. Also use Supabase's backups." : "") + (d.missing.length ? " Some tables could not be read: " + d.missing.join(", ") + "." : ""); admSystem();
  } catch (e) { m.textContent = e.message; }
}
function admBackupPick() { admEl("admBackupFile").click(); }
document.addEventListener("change", async e => {
  if (!e.target || e.target.id !== "admBackupFile" || !e.target.files[0]) return; const box = admEl("admBackupCheck"), f = e.target.files[0]; e.target.value = ""; box.textContent = "Reading the file…";
  try {
    const j = JSON.parse(await f.text()), r = await api("/api/admin/backup/check", { method: "POST", body: JSON.stringify({ format: j.format, takenAt: j.takenAt, counts: j.counts, truncated: j.truncated }) }); box.textContent = "";
    box.appendChild(mkEl("p", r.ok ? "adm-ok" : "adm-bad", r.ok ? "This backup file is readable and complete enough to restore from. Taken " + admAgo(r.ageHours) + "." : "This file is not usable as a backup. " + r.reason));
    if (r.truncated && r.truncated.length) box.appendChild(mkEl("p", "adm-bad", "Incomplete: " + r.truncated.join(", ") + " had more rows than the file holds."));
    const say = { same: "same as now", newer_in_live: "has grown since the backup", only_in_file: "some rows were removed since", unreadable: "could not read the live table" };
    r.rows.forEach(x => box.appendChild(mkEl("p", "adm-hist", x.table + ": " + x.inFile + " in the file, " + (x.live === null ? "?" : x.live) + " now (" + say[x.status] + ")")));
  } catch (err) { box.textContent = "That file could not be read as a backup. " + (err && err.message || ""); }
});
async function admBackupConfirm() {
  const m = admEl("admBackupMsg"), at = admEl("bkAt").value;
  try { await api("/api/admin/backup/confirm", { method: "POST", body: JSON.stringify({ kind: admEl("bkKind").value, backupAt: at ? new Date(at).getTime() : 0, note: admEl("bkNote").value }) }); admEl("bkNote").value = ""; m.textContent = "Recorded."; admSystem(); } catch (e) { m.textContent = e.message; }
}

const RD7_ACT = { ...RD7_ACT_BASE, admSystem, admBackupDownload, admBackupPick, admBackupConfirm, admTab, admWeb, admIssues, admIssueSet, admAlerts, admAlertDo, admAlertPause, admAnPost, admAnSet, admAnPinToggle, admAnDel, admSupport, admSupReply };

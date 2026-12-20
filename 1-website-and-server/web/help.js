/* RemDesk student-side pieces for the Admin tabs: page-view counting, "Get help" (Support) on My Profile, dashboard announcements,
   and the Messages safety check. Everything a student typed is shown as plain text (textContent), never as HTML.
   Loaded after app.js so it can wrap showPage() and loadProfile(). */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const when = t => new Date(t).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
  const signedIn = () => typeof ME !== "undefined" && !!ME;

  // ---- page views: the page name only. No cookie, no account, no IP address is sent or stored. ----
  function siteHit(id) { try { fetch((window.API_BASE || "") + "/api/hit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ page: id }), keepalive: true }).catch(() => {}); } catch (e) {} }

  // ---- announcements on the dashboard ----
  const ANN_ICON = { event: "📅", system: "🛠", shoutout: "🌟", general: "📣" }, ANN_LABEL = { event: "Event", system: "System update", shoutout: "Shout-out", general: "Announcement" };
  async function annLoad() {
    const box = $("dashAnn"); if (!box) return;
    if (!signedIn()) { box.hidden = true; return; }
    try {
      const d = await api("/api/announcements"); box.textContent = ""; box.hidden = !d.announcements.length;
      d.announcements.forEach(a => {
        const c = document.createElement("div"); c.className = "adm-ann kind-" + a.kind + (a.status === "resolved" ? " done" : "");
        const h = document.createElement("div"); h.className = "adm-ann-h"; const ic = document.createElement("span"); ic.setAttribute("aria-hidden", "true"); ic.textContent = ANN_ICON[a.kind] || "📣";
        const t = document.createElement("b"); t.textContent = a.title; const tag = document.createElement("span"); tag.className = "chip"; tag.textContent = a.kind === "system" ? (a.status === "resolved" ? "Fixed" : "Ongoing") : ANN_LABEL[a.kind];
        h.append(ic, t, tag); c.appendChild(h);
        if (a.eventAt) { const w = document.createElement("small"); w.className = "muted"; w.textContent = when(a.eventAt); c.appendChild(w); }
        if (a.shoutName) { const w = document.createElement("small"); w.className = "muted"; w.textContent = "Congratulations, " + a.shoutName + "!"; c.appendChild(w); }
        const p = document.createElement("p"); p.textContent = a.body; c.appendChild(p); box.appendChild(c);
      });
    } catch (e) { box.hidden = true; }
  }

  // ---- Get help (Support) on the Help & Support page ----
  const SUP_STATUS = { open: "Waiting for a reply", replied: "Replied", resolved: "Resolved" };
  async function supLoad() {
    const box = $("supMine"); if (!box || !signedIn()) return;
    try {
      const d = await api("/api/support/mine"); box.textContent = "";
      if (!d.tickets.length) { const p = document.createElement("p"); p.className = "muted"; p.textContent = "Nothing sent yet."; box.appendChild(p); return; }
      d.tickets.forEach(t => {
        const r = document.createElement("div"); r.className = "adm-log"; const b = document.createElement("b"); b.textContent = t.subject; const s = document.createElement("small"); s.className = "muted"; s.textContent = when(t.createdAt) + " · " + (SUP_STATUS[t.status] || t.status);
        r.append(b, s);
        if (t.reply) { const q = document.createElement("p"); q.className = "adm-fine"; q.textContent = "Support: " + t.reply; r.appendChild(q); }
        box.appendChild(r);
      });
    } catch (e) { box.textContent = ""; }
  }
  async function supSend() {
    const m = $("supFeedback"); m.textContent = "Sending…";
    const page = document.body.dataset.page || "", ctx = ("Page: " + page + " · " + (navigator.userAgent || "").slice(0, 120)).slice(0, 300);
    try {
      await api("/api/support", { method: "POST", body: JSON.stringify({ category: $("supCat").value, subject: $("supSubject").value, message: $("supMsg").value, context: ctx }) });
      $("supSubject").value = ""; $("supMsg").value = ""; m.textContent = "Sent. The support team has been notified. Their reply will appear below."; supLoad();
    } catch (e) { m.textContent = e.message; }
  }

  // ---- wire in: wrap the two global functions, add the click actions ----
  if (typeof showPage === "function") { const orig = showPage; window.showPage = function (id, btn) { const r = orig.apply(this, arguments); try { if (document.body.dataset.page === id) { siteHit(id); if (id === "help") supLoad(); if (id === "dashboard") annLoad(); } } catch (e) {} return r; }; }
  if (typeof loadProfile === "function") { const orig = loadProfile; window.loadProfile = function () { const r = orig.apply(this, arguments); annLoad(); return r; }; }
  if (typeof ACT !== "undefined") { ACT.supSend = supSend; }
  // ---- Notebook fills the area to the right of the RemDesk sidebar ----
  function nbFit() {
    const n = $("notesPanel"), m = document.querySelector(".stage") || document.querySelector("main"); if (!n || !m) return;
    if (window.innerWidth <= 900) { ["left", "right"].forEach(k => n.style.removeProperty("--nb-" + k)); return; }
    const r = m.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    if (r.width > 200) { n.style.setProperty("--nb-left", Math.round(r.left) + "px"); n.style.setProperty("--nb-right", Math.round(vw - r.right) + "px"); }
  }
  window.addEventListener("resize", nbFit);
  if ($("notesPanel")) new MutationObserver(nbFit).observe($("notesPanel"), { attributes: true, attributeFilter: ["class"] });
  nbFit();
  window.annLoad = annLoad; window.supLoad = supLoad; window.siteHit = siteHit;
  siteHit(document.body.dataset.page || "dashboard");
})();

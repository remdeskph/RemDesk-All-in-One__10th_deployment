/* ===== RemDesk Messages =====
   One-to-one, text-only chats. The server (backend/core/messages.js) decides who may message whom; this file only shows the result.
   TEXT SAFETY: nothing a student writes is ever put on the page as HTML. Every message, name and note goes in with textContent or text nodes.
   Web addresses in a message are shown by richText() from community.js: as plain text with an "Open" button that asks "You are leaving RemDesk" first.
   Delivery is by polling (every few seconds while the page is open and visible), which suits the Cloudflare Pages Functions host. */
const MG = { tab: "chats", q: "", list: [], open: false, loaded: false, active: null, conv: null, state: null, msgs: [], sig: "", busy: false, suspended: false, wired: false, timer: 0, badgeAt: 0, badgeBackoff: 0, prevFocus: null, listErr: "" };
const mgEl = id => document.getElementById(id);
const mgHue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
function mgAv(c, cls) { const a = mkEl("span", cls || "mg-av", (String(c.name || "?").trim().charAt(0) || "?").toUpperCase()); a.style.background = "hsl(" + mgHue(c.id || c.name) + " 55% 42%)"; a.style.color = "#fff"; a.style.fontWeight = "700"; a.setAttribute("aria-hidden", "true"); return a; }
function mgWhen(ts) {
  if (!ts) return ""; const d = new Date(ts), n = new Date(), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(n) - day(d)) / 864e5);
  if (diff <= 0) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (diff === 1) return "Yesterday"; if (diff < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}
const mgDayLabel = ts => { const d = new Date(ts), n = new Date(), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(n) - day(d)) / 864e5); return diff <= 0 ? "Today" : diff === 1 ? "Yesterday" : d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" }); };
const mgSay = t => { if (typeof toast === "function") toast(t); };
const mgPageOpen = () => { const p = mgEl("messages"); return !!p && p.classList.contains("active") && !document.hidden; };
const mgSub = c => [c.school, c.course].filter(Boolean).join(" · ");
const mgSignedIn = () => typeof ME !== "undefined" && !!ME;

// ---------- sign-in / suspension gating ----------
function mgGate() {
  const login = mgEl("mgLogin"), sus = mgEl("mgSuspended"), app = mgEl("mgApp");
  if (!mgSignedIn()) { MG.list = []; MG.active = null; MG.conv = null; MG.msgs = []; MG.sig = ""; MG.loaded = false; MG.open = false; MG.suspended = false; login.hidden = false; sus.hidden = true; app.hidden = true; mgBadge(0); return false; }
  if (ME.suspension || MG.suspended) { login.hidden = true; app.hidden = true; sus.hidden = false; mgEl("mgSuspendedText").textContent = typeof suspensionText === "function" && ME.suspension ? suspensionText(ME.suspension) : "Your community and sharing access is paused."; mgBadge(0); return false; }
  login.hidden = true; sus.hidden = true; app.hidden = false; return true;
}
function mgFail(e) { if (e && e.code === "account_suspended") { MG.suspended = true; mgGate(); return true; } return false; }

// ---------- nav badge (unread messages + requests), checked about once a minute ----------
function mgBadge(n) { const b = mgEl("mgNavBadge"); if (!b) return; b.textContent = n > 99 ? "99+" : String(n); b.hidden = !n; b.setAttribute("aria-label", n + " unread message" + (n === 1 ? "" : "s") + " or requests"); }
async function mgBadgeTick() {
  if (!mgSignedIn()) { MG.badgeAt = 0; MG.suspended = false; mgBadge(0); return; }
  if (MG.suspended || document.hidden || Date.now() < MG.badgeBackoff) return;
  if (mgPageOpen() && MG.loaded) return;   // the open page refreshes the badge itself
  if (MG.badgeAt && Date.now() - MG.badgeAt < 6e4) return; MG.badgeAt = Date.now();
  try { const d = await api("/api/messages/unread"); mgBadge((d.unread || 0) + (d.requests || 0)); }
  catch (e) { if (!mgFail(e)) MG.badgeBackoff = Date.now() + 3e5; }   // offline or a server problem: stay quiet and try again in five minutes
}

// ---------- loading ----------
async function mgLoadList() {
  try {
    const d = await api("/api/messages/conversations"); MG.list = d.conversations; MG.open = d.open; MG.loaded = true; MG.listErr = ""; MG.badgeAt = Date.now();
    mgBadge(MG.list.filter(c => !c.incoming).reduce((n, c) => n + c.unread, 0) + MG.list.filter(c => c.incoming).length);
  } catch (e) { if (mgFail(e)) return; MG.listErr = e.message || "Could not load your chats."; }
  mgRenderList();
}
async function mgOpenChat(id, opts = {}) {
  if (!id) return;
  try {
    const d = await api("/api/messages/conversations/" + encodeURIComponent(id) + (opts.peek ? "?peek=1" : ""));
    if (MG.active !== id) return;   // the student moved to another chat while this was loading
    const sig = d.messages.map(m => m.id + m.status).join() + "|" + d.conversation.status + "|" + JSON.stringify(d.state) + "|" + d.conversation.blocked;
    MG.conv = d.conversation; MG.state = d.state;
    if (sig !== MG.sig) { const t = mgEl("mgThread"), atEnd = !MG.msgs.length || t.scrollHeight - t.scrollTop - t.clientHeight < 80; MG.msgs = d.messages; MG.sig = sig; mgRenderThread(atEnd || !opts.silent); }
    mgRenderHead();
  } catch (e) { if (mgFail(e)) return; if (!opts.silent) { mgSay(e.message); if (e.status === 404) { MG.active = null; MG.conv = null; mgRenderHead(); mgRenderThread(true); } } }
}
function mgSelect(id) {
  MG.active = id; MG.conv = null; MG.msgs = []; MG.sig = ""; MG.state = null; mgEl("mgApp").classList.remove("show-list"); mgEmojiBar(false);
  const note = mgEl("mgNote"); delete note.dataset.keep; note.hidden = true; note.textContent = "";
  mgRenderList(); mgRenderHead(); mgRenderThread(true);
  mgOpenChat(id).then(() => mgLoadList());   // opening a chat marks it read, so refresh the numbers
  if (innerWidth > 760) mgEl("mgInput").focus();
}

// ---------- rendering ----------
function mgRenderList() {
  const host = mgEl("mgChats"); host.textContent = ""; const req = MG.tab === "requests", q = MG.q.trim().toLowerCase();
  const reqN = MG.list.filter(c => c.incoming).length, rc = mgEl("mgReqCount"); rc.hidden = !reqN; rc.textContent = String(reqN);
  mgEl("mgLabel").textContent = req ? "Message requests" : "Conversations";
  if (MG.listErr && !MG.list.length) { host.appendChild(mkEl("p", "mg-empty", MG.listErr)); return; }
  if (!MG.loaded) { host.appendChild(mkEl("p", "mg-empty", "Loading…")); return; }
  const rows = MG.list.filter(c => c.incoming === req && (!q || c.other.name.toLowerCase().includes(q) || (c.last && c.last.text.toLowerCase().includes(q))));
  if (!rows.length) {
    const t = q ? "No chats found." : req ? "No message requests. When a classmate wants to chat, it shows up here and nothing is shared until you accept." : !MG.open ? "Messages are off. Turn them on in Message settings to find classmates and be found." : "No chats yet. Tap + to find a classmate.";
    host.appendChild(mkEl("p", "mg-empty", t)); return;
  }
  for (const c of rows) {
    const b = mkEl("button", "mg-item" + (c.id === MG.active ? " active" : "")); b.type = "button"; b.dataset.id = c.id;
    const who = mkEl("span", "mg-who"), preview = c.last ? (c.last.mine ? "You: " : "") + c.last.text : c.awaiting ? "Request sent" : "Say hello!";
    who.append(mkEl("b", "", c.other.name), mkEl("small", "", c.blocked ? "Blocked" : preview));
    const meta = mkEl("span", "mg-meta"); meta.appendChild(mkEl("small", "", mgWhen(c.ts))); if (c.unread) { const u = mkEl("i", "mg-unread", c.unread >= 20 ? "20+" : String(c.unread)); u.setAttribute("aria-label", c.unread + " unread"); meta.appendChild(u); }
    b.append(mgAv(c.other), who, meta); host.appendChild(b);
  }
}
function mgRenderHead() {
  const c = MG.conv, has = !!MG.active, av = mgEl("mgHeadAv");
  mgEl("mgMore").hidden = !c; av.hidden = !c; av.textContent = "";
  if (!c) { mgEl("mgHeadName").textContent = has ? "Loading…" : ""; mgEl("mgHeadStatus").textContent = ""; }
  else { const n = mgAv(c.other, "mg-av"); av.style.background = n.style.background; av.style.color = "#fff"; av.style.fontWeight = "700"; av.textContent = n.textContent; mgEl("mgHeadName").textContent = c.other.name; mgEl("mgHeadStatus").textContent = c.incoming ? "Wants to chat with you" : c.awaiting ? "Waiting for them to accept" : mgSub(c.other) || "Student"; }
  const incoming = !!(c && c.incoming), st = MG.state, off = !c || incoming, blocked = !!(st && !st.ok);
  mgEl("mgReqBar").hidden = !incoming; if (incoming) mgEl("mgReqText").textContent = c.other.name + " would like to chat. They won’t know whether you read this, and nothing more is shared until you accept. You can also decline or block.";
  mgEl("mgForm").hidden = off; mgEl("mgInput").disabled = blocked; mgEl("mgSend").disabled = blocked || MG.busy; mgEl("mgEmoji").disabled = blocked;
  const note = mgEl("mgNote");
  if (c && !incoming && blocked) {
    note.textContent = ""; delete note.dataset.keep; note.hidden = false; note.appendChild(document.createTextNode(st.note + " "));
    if (st.code === "off") { const b = mkEl("button", "mg-set", "Open Message settings"); b.type = "button"; b.dataset.mg = "settings"; note.appendChild(b); }
    if (st.code === "blocked_by_me") { const b = mkEl("button", "mg-set", "Unblock"); b.type = "button"; b.dataset.mg = "unblock"; note.appendChild(b); }
  } else if (!note.dataset.keep) { note.textContent = ""; note.hidden = true; }   // a "held for a moderator" notice stays until the next action
}
function mgRenderThread(toEnd) {
  const t = mgEl("mgThread"), c = MG.conv; t.textContent = "";
  if (!MG.active) { const w = mkEl("div", "mg-welcome"), i = mkEl("div"); i.append(mkEl("div", "mg-big", "💌"), mkEl("h3", "", "Your chat corner"), mkEl("p", "", MG.open ? "Pick a chat, or tap + to find a classmate." : "Messages are off. Turn them on in Message settings to chat with classmates.")); w.appendChild(i); t.appendChild(w); return; }
  if (!c) return;
  if (!MG.msgs.length) { t.appendChild(mkEl("p", "mg-empty", "No messages yet.")); return; }
  let day = "";
  for (const m of MG.msgs) {
    const dl = mgDayLabel(m.ts); if (dl !== day) { day = dl; const d = mkEl("div", "mg-day"); d.appendChild(mkEl("span", "", dl)); t.appendChild(d); }
    const row = mkEl("div", "mg-row" + (m.mine ? " mine" : "")); if (!m.mine) row.appendChild(mgAv(c.other, "mg-mini"));
    const bw = mkEl("div", "mg-bw"), bub = mkEl("div", "mg-bubble" + (m.status === "removed" ? " gone" : m.status === "held" ? " held" : ""));
    if (m.status === "removed") bub.textContent = "This message was deleted."; else if (typeof richText === "function") richText(bub, m.text); else bub.textContent = m.text;
    bw.appendChild(bub);
    if (m.status === "held") bw.appendChild(mkEl("div", "mg-heldnote", "Not sent. A moderator will look at it."));
    const tm = mkEl("div", "mg-time", mgWhen(m.ts) + " "); tm.title = new Date(m.ts).toLocaleString();
    if (m.mine && m.status !== "removed") { const d = mkEl("button", "mg-del", "Delete"); d.type = "button"; d.dataset.mg = "delete"; d.dataset.id = m.id; d.setAttribute("aria-label", "Delete this message"); tm.appendChild(d); }
    bw.appendChild(tm); row.appendChild(bw); t.appendChild(row);
  }
  if (toEnd) t.scrollTop = t.scrollHeight;
}

// ---------- sending ----------
async function mgSend(text) {
  const v = text.trim(); if (!v || !MG.active || MG.busy || (MG.state && !MG.state.ok)) return;
  MG.busy = true; mgEl("mgSend").disabled = true; const note = mgEl("mgNote"); delete note.dataset.keep;
  try {
    const r = await api("/api/messages/conversations/" + encodeURIComponent(MG.active) + "/send", { method: "POST", body: JSON.stringify({ text: v.slice(0, 1000) }) });
    mgEl("mgInput").value = ""; if (r.held) { note.textContent = r.message; note.hidden = false; note.dataset.keep = "1"; }
    await mgOpenChat(MG.active, { peek: true }); mgLoadList();
  } catch (e) {
    if (!mgFail(e)) { mgSay(e.message); if (e.status === 403) mgOpenChat(MG.active, { peek: true, silent: true }); }   // the text stays in the box
  } finally { MG.busy = false; mgRenderHead(); if (!mgEl("mgInput").disabled) mgEl("mgInput").focus(); }
}

// ---------- small dialog (new chat, settings, confirmations) ----------
function mgDialog(title, build) {
  const card = mgEl("mgDialogCard"); card.textContent = ""; const h = mkEl("h3", "", title); h.id = "mgDialogTitle"; card.appendChild(h);
  MG.prevFocus = document.activeElement; build(card); mgEl("mgDialog").hidden = false;
  const f = card.querySelector("input,textarea,button"); if (f) setTimeout(() => f.focus(), 30);
}
function mgClose() { mgEl("mgDialog").hidden = true; mgEl("mgDialogCard").textContent = ""; if (MG.prevFocus && MG.prevFocus.focus && document.contains(MG.prevFocus)) MG.prevFocus.focus(); MG.prevFocus = null; }
function mgBtns(card, items) { const row = mkEl("div", "notes-actions"); for (const [label, cls, fn] of items) { const b = mkEl("button", "btn small " + (cls || ""), label); b.type = "button"; b.addEventListener("click", fn); row.appendChild(b); } card.appendChild(row); return row; }
const mgErrLine = card => { const p = mkEl("p", "feedback"); p.setAttribute("role", "alert"); card.appendChild(p); return p; };

function mgNewChat() {
  mgDialog("New chat", card => {
    if (!MG.open) {
      card.appendChild(mkEl("p", "", "Messages are off for your account. Turn them on to find classmates who have also turned messages on, and to let them find you."));
      mgBtns(card, [["Turn on messages", "", async () => { if (await mgSetOpen(true)) { mgClose(); mgNewChat(); } }], ["Cancel", "secondary", mgClose]]); return;
    }
    card.appendChild(mkEl("p", "muted", "Search for a classmate by name. Only students who turned messages on can be found. Your first message is a request: they can accept or decline it."));
    const inp = document.createElement("input"); inp.type = "search"; inp.placeholder = "Classmate’s name"; inp.maxLength = 40; inp.autocomplete = "off"; inp.setAttribute("aria-label", "Search for a classmate by name"); card.appendChild(inp);
    const res = mkEl("div", "mg-results"); res.setAttribute("aria-live", "polite"); card.appendChild(res); const err = mgErrLine(card); let to = 0, seq = 0, picked = null;
    const compose = mkEl("div", "mg-compose-box"); card.appendChild(compose);
    const pick = p => {
      picked = p; res.textContent = ""; inp.hidden = true; compose.textContent = "";
      compose.appendChild(mkEl("p", "", "To: " + p.name + (mgSub(p) ? " (" + mgSub(p) + ")" : "")));
      const ta = document.createElement("textarea"); ta.rows = 3; ta.maxLength = 1000; ta.placeholder = "Say hello. Never share phone numbers or addresses."; ta.setAttribute("aria-label", "Your first message"); compose.appendChild(ta); ta.focus();
      mgBtns(compose, [["Send request", "", async ev => {
        const text = ta.value.trim(); err.textContent = ""; if (!text) { err.textContent = "Write a message first."; return; }
        ev.target.disabled = true;
        try { const r = await api("/api/messages/conversations", { method: "POST", body: JSON.stringify({ to: p.id, text }) }); mgClose(); mgSay(r.held ? r.message : "Request sent. " + p.name + " can accept or decline it."); MG.tab = "chats"; mgTabs(); await mgLoadList(); mgSelect(r.conversationId); }
        catch (e) { ev.target.disabled = false; if (!mgFail(e)) err.textContent = e.message; }
      }], ["Back", "secondary", () => { picked = null; compose.textContent = ""; inp.hidden = false; inp.focus(); }]]);
    };
    inp.addEventListener("input", () => {
      clearTimeout(to); const q = inp.value.trim(); res.textContent = ""; err.textContent = ""; if (q.length < 2) return;
      to = setTimeout(async () => {
        const me = ++seq;
        try {
          const d = await api("/api/messages/people?q=" + encodeURIComponent(q)); if (me !== seq || picked) return; res.textContent = "";
          if (!d.people.length) { res.appendChild(mkEl("p", "mg-empty", "No one found. They may not have turned messages on.")); return; }
          for (const p of d.people) { const b = mkEl("button", "mg-item"); b.type = "button"; const w = mkEl("span", "mg-who"); w.append(mkEl("b", "", p.name), mkEl("small", "", mgSub(p) || "Student")); b.append(mgAv(p), w); b.addEventListener("click", () => pick(p)); res.appendChild(b); }
        } catch (e) { if (!mgFail(e)) err.textContent = e.message; }
      }, 300);
    });
    mgBtns(card, [["Close", "secondary", mgClose]]);
  });
}
async function mgSetOpen(on) {
  try { const d = await api("/api/messages/settings", { method: "POST", body: JSON.stringify({ open: !!on }) }); MG.open = d.open; mgSay(d.open ? "Messages are on." : "Messages are off. Your chats are paused until you turn them back on."); await mgLoadList(); if (MG.active) await mgOpenChat(MG.active, { peek: true, silent: true }); mgRenderThread(false); return true; }
  catch (e) { if (!mgFail(e)) mgSay(e.message); return false; }
}
async function mgSettings() {
  let s; try { s = await api("/api/messages/settings"); } catch (e) { if (!mgFail(e)) mgSay(e.message); return; } MG.open = s.open;
  mgDialog("Message settings", card => {
    const lab = mkEl("label", "mg-switch"), cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = MG.open; lab.append(cb, mkEl("span", "", "Let classmates find and message me")); card.appendChild(lab);
    card.appendChild(mkEl("p", "muted", "Off by default. When it’s on, students who also turned messages on can find you by your display name (and see your school and course only if you chose to show them in your profile). Their first message is a request you can accept, decline or block. Turning it off pauses all your chats."));
    cb.addEventListener("change", async () => { cb.disabled = true; const ok = await mgSetOpen(cb.checked); if (!ok) cb.checked = !cb.checked; cb.disabled = false; });
    card.appendChild(mkEl("h4", "", "Blocked students"));
    const box = mkEl("div", "mg-results"); card.appendChild(box);
    const paint = list => { box.textContent = ""; if (!list.length) { box.appendChild(mkEl("p", "mg-empty", "You haven’t blocked anyone.")); return; } for (const b of list) { const row = mkEl("div", "mg-blockrow"); row.appendChild(mkEl("span", "", b.name)); const u = mkEl("button", "btn small secondary", "Unblock"); u.type = "button"; u.addEventListener("click", async () => { try { await api("/api/messages/unblock/" + b.id, { method: "POST", body: "{}" }); s.blocked = s.blocked.filter(x => x.id !== b.id); paint(s.blocked); mgLoadList(); } catch (e) { mgSay(e.message); } }); row.appendChild(u); box.appendChild(row); } };
    paint(s.blocked);
    card.appendChild(mkEl("p", "muted", "Messages are checked for threats to anyone’s safety. Administrators do not read chats; they only see a chat if a student reports it or the safety check flags it. If someone is in danger, tell a teacher or a parent and call 911."));
    mgBtns(card, [["Done", "", mgClose]]);
  });
}
function mgChatMenu() {
  const c = MG.conv; if (!c) return;
  mgDialog(c.other.name, card => {
    mgBtns(card, [[c.blocked ? "Unblock " + c.other.name : "Block " + c.other.name, "secondary", () => c.blocked ? mgUnblock(c.other.id) : mgBlockDialog(c.other)], ["Report this chat", "secondary", mgReportDialog], ["Close", "", mgClose]]).classList.add("mg-stack");
  });
}
function mgBlockDialog(o) {
  mgDialog("Block " + o.name + "?", card => {
    card.appendChild(mkEl("p", "", "They won’t be told. They won’t be able to message you or find you, and you won’t get their messages. You can unblock them any time in Message settings."));
    const err = mgErrLine(card);
    mgBtns(card, [["Block", "", async () => { try { await api("/api/messages/block/" + o.id, { method: "POST", body: "{}" }); mgClose(); mgSay(o.name + " is blocked."); await mgLoadList(); if (MG.active) mgOpenChat(MG.active, { peek: true, silent: true }); } catch (e) { if (!mgFail(e)) err.textContent = e.message; } }], ["Cancel", "secondary", mgClose]]);
  });
}
async function mgUnblock(id) { try { await api("/api/messages/unblock/" + id, { method: "POST", body: "{}" }); if (!mgEl("mgDialog").hidden) mgClose(); mgSay("Unblocked."); await mgLoadList(); if (MG.active) mgOpenChat(MG.active, { peek: true, silent: true }); } catch (e) { if (!mgFail(e)) mgSay(e.message); } }
function mgReportDialog() {
  const c = MG.conv; if (!c) return;
  mgDialog("Report this chat", card => {
    card.appendChild(mkEl("p", "muted", "Tell us what’s wrong. An administrator will see your reason and the latest messages in this chat. " + c.other.name + " won’t be told it was you."));
    const ta = document.createElement("textarea"); ta.rows = 3; ta.maxLength = 300; ta.placeholder = "What happened?"; ta.setAttribute("aria-label", "What happened?"); card.appendChild(ta);
    const lab = mkEl("label", "mg-switch"), cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = true; lab.append(cb, mkEl("span", "", "Also block " + c.other.name)); card.appendChild(lab);
    const err = mgErrLine(card);
    mgBtns(card, [["Send report", "", async ev => {
      err.textContent = ""; if (ta.value.trim().length < 3) { err.textContent = "Tell us briefly what is wrong."; return; } ev.target.disabled = true;
      try { await api("/api/messages/conversations/" + c.id + "/report", { method: "POST", body: JSON.stringify({ reason: ta.value.trim() }) }); if (cb.checked) await api("/api/messages/block/" + c.other.id, { method: "POST", body: "{}" }); mgClose(); mgSay("Thank you. Your report was sent to an administrator."); await mgLoadList(); if (MG.active) mgOpenChat(MG.active, { peek: true, silent: true }); }
      catch (e) { ev.target.disabled = false; if (!mgFail(e)) err.textContent = e.message; }
    }], ["Cancel", "secondary", mgClose]]);
  });
}
function mgDeleteDialog(id) {
  mgDialog("Delete this message?", card => {
    card.appendChild(mkEl("p", "", "The text is erased. " + (MG.conv ? MG.conv.other.name : "The other student") + " will see that a message was deleted. This can’t be undone."));
    const err = mgErrLine(card);
    mgBtns(card, [["Delete", "", async () => { try { await api("/api/messages/conversations/" + MG.active + "/messages/" + id + "/delete", { method: "POST", body: "{}" }); mgClose(); await mgOpenChat(MG.active, { peek: true }); mgLoadList(); } catch (e) { if (!mgFail(e)) err.textContent = e.message; } }], ["Cancel", "secondary", mgClose]]);
  });
}

// ---------- tabs, emoji, polling ----------
function mgTabs() {
  const req = MG.tab === "requests"; mgEl("mgTabChats").classList.toggle("active", !req); mgEl("mgTabReq").classList.toggle("active", req);
  mgEl("mgTabChats").setAttribute("aria-selected", String(!req)); mgEl("mgTabReq").setAttribute("aria-selected", String(req)); mgRenderList();
}
const MG_EMOJI = ["😊", "😂", "🥰", "👍", "🙏", "🎉", "📚", "✏️", "💡", "🌟", "💪", "😅"];
function mgEmojiBar(on) {   // on = true opens the emoji row, false closes it (a second tap on the button closes it)
  const old = mgEl("mgEmojis"); if (old) old.remove(); mgEl("mgEmoji").setAttribute("aria-expanded", "false"); if (!on) return;
  const bar = mkEl("div", "mg-emojis"); bar.id = "mgEmojis";
  for (const e of MG_EMOJI) { const b = mkEl("button", "mg-ib", e); b.type = "button"; b.setAttribute("aria-label", "Add " + e); b.addEventListener("click", () => { const i = mgEl("mgInput"); i.value = (i.value + e).slice(0, 1000); i.focus(); }); bar.appendChild(b); }
  mgEl("mgForm").before(bar); mgEl("mgEmoji").setAttribute("aria-expanded", "true");
}
function mgPoll() {
  clearTimeout(MG.timer); MG.timer = setTimeout(async () => {
    if (mgPageOpen() && mgSignedIn() && !MG.suspended && !MG.busy && mgEl("mgDialog").hidden) { await mgLoadList(); if (MG.active) await mgOpenChat(MG.active, { silent: true }); }
    mgPoll();
  }, 8000);
}

// ---------- entry point (called whenever the Messages page is opened) ----------
async function msgRender() {
  mgWire(); if (!mgGate()) return;
  mgTabs(); mgRenderHead(); mgRenderThread(false);
  if (innerWidth <= 760 && !MG.active) mgEl("mgApp").classList.add("show-list");
  await mgLoadList(); if (MG.active) mgOpenChat(MG.active, { silent: true });
  mgRenderThread(false);
}
function mgWire() {
  if (MG.wired || !mgEl("mgApp")) return; MG.wired = true;
  mgEl("mgForm").addEventListener("submit", e => { e.preventDefault(); mgSend(mgEl("mgInput").value); });
  mgEl("mgChats").addEventListener("click", e => { const b = e.target.closest(".mg-item"); if (b) mgSelect(b.dataset.id); });
  mgEl("mgSearch").addEventListener("input", e => { MG.q = e.target.value; mgRenderList(); });
  mgEl("mgTabChats").addEventListener("click", () => { MG.tab = "chats"; mgTabs(); });
  mgEl("mgTabReq").addEventListener("click", () => { MG.tab = "requests"; mgTabs(); });
  mgEl("mgNew").addEventListener("click", mgNewChat);
  mgEl("mgSettingsBtn").addEventListener("click", mgSettings);
  mgEl("mgMore").addEventListener("click", mgChatMenu);
  mgEl("mgEmoji").addEventListener("click", () => mgEmojiBar(!mgEl("mgEmojis")));
  mgEl("mgBack").addEventListener("click", () => mgEl("mgApp").classList.add("show-list"));
  mgEl("mgAccept").addEventListener("click", async () => { try { await api("/api/messages/conversations/" + MG.active + "/accept", { method: "POST", body: "{}" }); MG.tab = "chats"; mgTabs(); await mgOpenChat(MG.active, { peek: true }); mgLoadList(); mgEl("mgInput").focus(); } catch (e) { if (!mgFail(e)) mgSay(e.message); } });
  mgEl("mgDecline").addEventListener("click", async () => { try { await api("/api/messages/conversations/" + MG.active + "/decline", { method: "POST", body: "{}" }); MG.active = null; MG.conv = null; MG.msgs = []; mgRenderHead(); mgRenderThread(false); await mgLoadList(); mgEl("mgApp").classList.add("show-list"); } catch (e) { if (!mgFail(e)) mgSay(e.message); } });
  mgEl("mgReqBlock").addEventListener("click", () => MG.conv && mgBlockDialog(MG.conv.other));
  const act = e => { const b = e.target.closest("[data-mg]"); if (!b) return; if (b.dataset.mg === "settings") mgSettings(); else if (b.dataset.mg === "unblock" && MG.conv) mgUnblock(MG.conv.other.id); else if (b.dataset.mg === "delete") mgDeleteDialog(b.dataset.id); };
  mgEl("mgThread").addEventListener("click", act); mgEl("mgNote").addEventListener("click", act);
  const dlg = mgEl("mgDialog");
  dlg.addEventListener("click", e => { if (e.target === dlg) mgClose(); });
  dlg.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.stopPropagation(); mgClose(); return; }
    if (e.key === "Tab") { const f = [...dlg.querySelectorAll("input,textarea,button")].filter(x => !x.disabled && !x.hidden && x.offsetParent !== null); if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
  });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && mgPageOpen()) msgRender(); });
  mgPoll(); setInterval(mgBadgeTick, 15000); setTimeout(mgBadgeTick, 3000);
}
if (document.readyState !== "loading") mgWire(); else document.addEventListener("DOMContentLoaded", mgWire);

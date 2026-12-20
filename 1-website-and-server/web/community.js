// ===== RemDesk Community (text only) =====
// LINK SAFETY, in plain words:
//  * Student text is only ever put on the page as TEXT NODES. There is no innerHTML, no insertAdjacentHTML and no <a href> anywhere
//    in this file, so nothing a student writes can become markup, a script, or a clickable link.
//  * A web address (http/https only) is shown as plain text next to an "Open" button. The button does NOT navigate: it first shows
//    a "You are leaving RemDesk" screen with the real address, and only then opens it in a new tab with no access back to RemDesk.
//  * Anything else is shown as dead text and is never openable: javascript:, data:, file:, blob: and other schemes; addresses with a
//    hidden username/password; localhost / private / numeric addresses; and links to programs or scripts (.exe, .js, .html, .apk ...).
// The server refuses code-running links as a second, independent layer (backend/community.js).

Object.assign(ICONS2, {
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17.5" cy="9.5" r="2.5"/><path d="M17 14.5a5 5 0 0 1 4.5 5"/>',
  thumb: '<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7c1.7 0 2.5 1 2.2 2.6L12.7 10H19a2 2 0 0 1 2 2.4l-1.2 6A2 2 0 0 1 17.8 20H7"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
});

// ---------- link classification (used for display AND again right before opening) ----------
const EXEC_EXT = /\.(exe|msi|bat|cmd|com|scr|pif|js|jse|mjs|vbs|vbe|wsf|wsh|ps1|psm1|sh|bash|jar|apk|ipa|app|dmg|pkg|deb|rpm|hta|lnk|reg|dll|cpl|iso|img|swf|html?|xhtml|svg|xml)$/i;
function classifyUrl(raw) {
  let u; try { u = new URL(String(raw)); } catch (e) { return { ok: false, why: "it is not a valid address" }; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, why: "only web addresses (http or https) can be opened" };
  if (u.username || u.password) return { ok: false, why: "it hides a username or password in the address, a common trick" };
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost") || h.startsWith("[") || h.includes(":") || /^\d+(\.\d+){0,3}$/.test(h)) return { ok: false, why: "it points to a private or numeric address" };
  if (!h.includes(".")) return { ok: false, why: "it is not a normal website address" };
  if (EXEC_EXT.test(u.pathname)) return { ok: false, why: "it points to a program or script file" };
  return { ok: true, url: u, host: u.hostname, warn: h.includes("xn--") ? "This address uses special characters and could be imitating another website." : "" };
}
const URL_RE = /https?:\/\/[^\s<>"'`\u0000-\u001f\u007f-\u009f]+/gi;
function trimUrl(s) {   // peel off sentence punctuation and unmatched closing brackets that are not part of the address
  let tail = "";
  for (;;) {
    const c = s.slice(-1);
    if (/[.,;:!?'"]/.test(c) || (c === ")" && (s.match(/\(/g) || []).length < (s.match(/\)/g) || []).length) || (c === "]" && (s.match(/\[/g) || []).length < (s.match(/\]/g) || []).length)) { tail = c + tail; s = s.slice(0, -1); } else break;
  }
  return [s, tail];
}
// Puts `text` into `el` using ONLY text nodes and our own spans/buttons.
function richText(el, text) {
  el.textContent = ""; let last = 0, m; URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(text))) {
    const [url, tail] = trimUrl(m[0]); if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
    const box = mkEl("span", "urlbox"), c = classifyUrl(url); box.appendChild(mkEl("span", "urltxt", url));
    if (c.ok) { const b = mkEl("button", "linkbtn", "Open"); b.type = "button"; b.dataset.act = "openLink"; b.dataset.url = c.url.href; b.setAttribute("aria-label", "Open link to " + c.host + " (asks first)"); box.appendChild(b); }
    else { const w = mkEl("span", "chip warn", "can’t be opened"); w.title = "Not openable because " + c.why + "."; box.appendChild(w); }
    el.appendChild(box); if (tail) el.appendChild(document.createTextNode(tail)); last = m.index + m[0].length;
  }
  if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
}
let LINK_PENDING = "";
function openLink(el) {
  const c = classifyUrl(el.dataset.url); if (!c.ok) { toast("That link can’t be opened: " + c.why + "."); return; }
  LINK_PENDING = c.url.href; const full = c.url.href, i = full.indexOf(c.url.host);
  $("linkHost").textContent = c.url.host; $("linkRest").textContent = full.slice(i + c.url.host.length); $("linkPre").textContent = full.slice(0, i);
  $("linkWarn").textContent = c.warn; $("linkWarn").hidden = !c.warn; showM("linkM", true); setTimeout(() => $("linkGoBtn").focus(), 50);
}
function linkGo() {
  const c = classifyUrl(LINK_PENDING); showM("linkM", false); if (!c.ok) return;   // checked again, right before opening
  window.open(c.url.href, "_blank", "noopener,noreferrer"); LINK_PENDING = "";
}

// ---------- state + helpers ----------
let CM = { cat: 0, following: false, q: "", author: null, view: "feed", mine: [], posts: [], more: false, cats: [], canPost: false, loaded: false, openC: new Set(), expanded: new Set(), busy: false, reportTarget: null };
const initial = n => (String(n || "?").trim().charAt(0) || "?").toUpperCase();
const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
function avatar(name, id, cls) { const a = mkEl("span", "avatar " + (cls || ""), initial(name)); a.style.background = "hsl(" + hue(id || name) + " 55% 42%)"; a.setAttribute("aria-hidden", "true"); return a; }
const cmBtn = (label, act, id, extra) => { const b = mkEl("button", "pbtn", label || ""); b.type = "button"; b.dataset.act = act; b.dataset.id = id; if (extra) Object.entries(extra).forEach(([k, v]) => b.dataset[k] = v); return b; };

// ---------- feed ----------
async function loadCategories() { try { const d = await api("/api/community/categories"); CM.cats = d.categories; CM.canPost = d.canPost; } catch (e) { /* offline */ } }
async function loadFeed(append) {
  if (CM.busy) { if (!append) CM.again = true; return; } CM.busy = true; const host = $("cmFeed"), ver = CM.ver || 0;   // ver changes when this student publishes: an older response must never overwrite the list and hide the new post
  try {
    const before = append && CM.posts.length ? "&before=" + CM.posts[CM.posts.length - 1].createdAt : "";
    const d = await api("/api/community/feed?limit=10" + (CM.cat ? "&cat=" + CM.cat : "") + (CM.following ? "&following=1" : "") + (CM.q ? "&q=" + encodeURIComponent(CM.q) : "") + (CM.author ? "&author=" + encodeURIComponent(CM.author.id) : "") + before);
    if (!append && (CM.ver || 0) !== ver) { CM.busy = false; return loadFeed(false); }   // stale: a post was published while this was loading
    CM.posts = append ? CM.posts.concat(d.posts) : d.posts; CM.more = d.more; CM.loaded = true; $("cmErr").textContent = "";
  } catch (e) { $("cmErr").textContent = "Could not load the community: " + e.message; }
  CM.busy = false; renderFeed(); if (CM.again) { CM.again = false; loadFeed(false); }
}
async function renderCommunity() {
  const host = $("cmHost"); if (!host) return;
  if (!ME) { host.hidden = true; $("cmLogin").hidden = false; return; }
  if (ME.suspension) { host.hidden = true; $("cmLogin").hidden = true; $("cmSuspended").hidden = false; $("cmSuspendedText").textContent = suspensionText(ME.suspension); return; }
  $("cmSuspended").hidden = true; host.hidden = false; $("cmLogin").hidden = true;
  if (!CM.cats.length) await loadCategories();
  renderComposer(); renderTabs2(); await Promise.all([loadFeed(false), loadTopics()]); CARD.at = 0;
}
function renderComposer() {
  const box = $("cmComposer"); box.textContent = "";
  const nm = (BOOK && BOOK.profile && BOOK.profile.name) || (ME && ME.name) || "";
  const row = mkEl("div", "cm-comp-row"); row.appendChild(avatar(nm, ME && ME.id));
  if (CM.canPost || isPremium()) {
    const b = mkEl("button", "cm-ask", "Share something helpful, " + (nm.split(" ")[0] || "friend") + "…"); b.type = "button"; b.dataset.act = "cmCompose"; row.appendChild(b);
    box.appendChild(row); box.appendChild(mkEl("p", "muted cm-note", "Text only. Share notes, explanations, problem solutions and study tips."));
  } else {
    row.appendChild(mkEl("div", "cm-ask locked", "Publishing is a Premium feature. You can read, mark posts helpful, comment and report."));
    box.appendChild(row); const b = mkEl("button", "btn small secondary", "See what’s coming"); b.dataset.act = "explorePremium"; box.appendChild(b);
  }
}
function renderTabs2() {
  const t = $("cmTabs"); t.textContent = "";
  const add = (label, on, act, id) => { const b = mkEl("button", "tab", label); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(on)); b.dataset.act = act; b.dataset.id = id; t.appendChild(b); };
  const f = CM.view === "feed"; add("All", f && !CM.cat && !CM.following, "cmFilter", "0"); add("Following", f && CM.following, "cmFollowing", ""); add("My posts", CM.view === "mine", "cmMine", "");
  CM.cats.forEach(c => add(c.name, f && CM.cat === c.id && !CM.following, "cmFilter", String(c.id)));
}
function renderAuthorBar() {
  const bar = $("cmAuthorBar"); if (!bar) return; bar.textContent = ""; bar.hidden = !(CM.author && CM.view === "feed"); if (bar.hidden) return;
  bar.appendChild(mkEl("span", "", "Showing posts by ")); bar.appendChild(mkEl("b", "", CM.author.name));
  const x = mkEl("button", "linkish", "Show everyone"); x.type = "button"; x.dataset.act = "cmAuthorClear"; bar.appendChild(x);
}
const STATUS = { published: ["Published", "Visible to students in the community."], under_review: ["Under review", "Someone reported this post. It stays visible until a moderator decides."], removed: ["Removed", ""] };
function mineCard(p) {
  const c = mkEl("article", "post"); c.dataset.id = p.id; const st = STATUS[p.status] || STATUS.published;
  const head = mkEl("div", "post-head"), chip = mkEl("span", "chip st-" + p.status, st[0]); head.append(mkEl("b", "", p.category || "Post"), chip); c.appendChild(head); c.appendChild(mkEl("h3", "post-title", p.title));
  let line = st[1];
  if (p.status === "removed") line = p.removedBy === "you" ? "You removed this post." : "A moderator removed this post" + (p.reason === "plagiarism" ? " after a plagiarism complaint." : p.reason === "copyright" ? " after a copyright complaint." : " after a report.");
  c.appendChild(mkEl("p", "post-desc", line)); if (p.note) c.appendChild(mkEl("p", "muted", "Moderator’s note: " + p.note));
  const bar = mkEl("div", "post-bar"); bar.appendChild(mkEl("span", "muted", p.helpful + " helpful · " + p.comments + (p.comments === 1 ? " comment" : " comments") + " · " + ago(p.createdAt)));
  if (p.status !== "removed") { const d = cmBtn("Remove", "cmDelete", p.id); bar.appendChild(d); } c.appendChild(bar); return c;
}
async function loadMine() {
  const host = $("cmFeed"); host.textContent = "Loading…"; $("cmErr").textContent = "";
  try { const d = await api("/api/community/mine"); CM.mine = d.posts; } catch (e) { $("cmErr").textContent = "Could not load your posts: " + e.message; CM.mine = []; }
  renderFeed();
}
function renderFeed() {
  const host = $("cmFeed"); host.textContent = ""; renderAuthorBar();
  if (CM.view === "mine") {
    $("cmMore").hidden = true; if (!CM.mine.length) { const c = mkEl("div", "card"); c.append(mkEl("h3", "", "You have not published anything yet"), mkEl("p", "", "Posts you publish appear here with their status: published, under review or removed.")); host.appendChild(c); return; }
    CM.mine.forEach(p => host.appendChild(mineCard(p))); return;
  }
  if (!CM.posts.length) { const c = mkEl("div", "card"); c.append(mkEl("h3", "", CM.loaded ? "No posts here yet" : "Loading…"), mkEl("p", "", CM.following ? "Follow classmates to see their posts here." : CM.q ? "Nothing matches your search." : "Be the first to share something helpful with your classmates.")); host.appendChild(c); }
  CM.posts.forEach(p => host.appendChild(postCard(p)));
  $("cmMore").hidden = !CM.more;
}
function postCard(p) {
  const c = mkEl("article", "post"); c.dataset.id = p.id;
  const head = mkEl("div", "post-head"), who = mkEl("div", "post-who"), meta = [p.author.school, p.author.course].filter(Boolean).join(" · ");
  const an = mkEl("button", "linkish authorlink", p.author.name); an.type = "button"; an.dataset.act = "cmAuthor"; an.dataset.id = p.author.id; an.dataset.name = p.author.name; an.title = "See posts by " + p.author.name; who.append(an, mkEl("small", "muted", (meta ? meta + " · " : "") + ago(p.createdAt)));
  const cat = mkEl("button", "chip catchip", p.category); cat.type = "button"; cat.dataset.act = "cmFilter"; cat.dataset.id = String(p.categoryId); head.append(avatar(p.author.name, p.author.id), who, cat); c.appendChild(head);
  c.appendChild(mkEl("h3", "post-title", p.title)); c.appendChild(mkEl("p", "post-desc", p.description));
  const body = mkEl("div", "post-body"), long = p.body.length > 700 && !CM.expanded.has(p.id); richText(body, long ? p.body.slice(0, 700) + "…" : p.body); c.appendChild(body);
  if (long) { const m = mkEl("button", "linkish", "Show more"); m.type = "button"; m.dataset.act = "cmExpand"; m.dataset.id = p.id; c.appendChild(m); }
  const bar = mkEl("div", "post-bar");
  const hp = cmBtn("", "cmHelpful", p.id); hp.setAttribute("aria-pressed", String(p.iHelped)); hp.append(ico("thumb"), document.createTextNode(" Helpful · " + p.helpful)); if (p.mine) { hp.disabled = true; hp.title = "You can’t mark your own post helpful"; } bar.appendChild(hp);
  const cm = cmBtn("", "cmComments", p.id); cm.append(ico("chat"), document.createTextNode(" Comment · " + p.comments)); bar.appendChild(cm);
  if (!p.mine) { const f = cmBtn(p.iFollow ? "Following" : "Follow", "cmFollow", p.author.id); f.setAttribute("aria-pressed", String(p.iFollow)); bar.appendChild(f); const r = cmBtn("", "cmReport", p.id, { type: "post" }); r.append(ico("flag"), document.createTextNode(" Report")); bar.appendChild(r); }
  else { const d = cmBtn("Remove", "cmDelete", p.id); bar.appendChild(d); }
  c.appendChild(bar); const cbox = mkEl("div", "post-comments"); cbox.hidden = !CM.openC.has(p.id); cbox.id = "cc-" + p.id; c.appendChild(cbox); if (CM.openC.has(p.id)) fillComments(p.id, cbox);   // the card is not on the page yet, so hand it its own box
  return c;
}
const findPost = id => CM.posts.find(p => p.id === id);
async function fillComments(id, boxEl) {
  const box = boxEl || document.getElementById("cc-" + id); if (!box) return; box.hidden = false; box.textContent = "Loading comments…";
  try {
    const d = await api("/api/community/posts/" + id); box.textContent = ""; const top = d.comments.filter(c => !c.parentId), kids = pid => d.comments.filter(c => c.parentId === pid);
    const one = (c, reply) => {
      const r = mkEl("div", "cmt" + (reply ? " reply" : "")), b = mkEl("div", "cmt-body"), t = mkEl("div", "cmt-text"); richText(t, c.body);
      b.append(mkEl("b", "", c.author.name), mkEl("small", "muted", " · " + ago(c.createdAt)), t);
      const acts = mkEl("div", "cmt-acts"); if (!reply) { const rp = cmBtn("Reply", "cmReplyTo", id, { cid: c.id, name: c.author.name }); rp.className = "linkish"; acts.appendChild(rp); }
      if (c.mine) { const dl = cmBtn("Delete", "cmDelComment", id, { cid: c.id }); dl.className = "linkish"; acts.appendChild(dl); } else { const rr = cmBtn("Report", "cmReport", c.id, { type: "comment" }); rr.className = "linkish"; acts.appendChild(rr); }
      b.appendChild(acts); r.append(avatar(c.author.name, c.author.id, "sm"), b); return r;
    };
    top.forEach(c => { box.appendChild(one(c, false)); kids(c.id).forEach(k => box.appendChild(one(k, true))); });
    if (!d.comments.length) box.appendChild(mkEl("p", "muted", "No comments yet."));
    const form = mkEl("div", "cmt-form"), ta = document.createElement("textarea"); ta.rows = 2; ta.maxLength = 1000; ta.placeholder = "Write a comment (text only)"; ta.id = "ct-" + id; ta.setAttribute("aria-label", "Write a comment");
    const send = cmBtn("Comment", "cmComment", id); send.className = "btn small"; send.textContent = "Comment"; const note = mkEl("p", "feedback", ""); note.id = "cn-" + id; note.setAttribute("role", "status");
    form.append(ta, send); box.append(form, note);
  } catch (e) { box.textContent = "Could not load comments: " + e.message; }
}
async function postComment(id) {
  const ta = document.getElementById("ct-" + id), note = document.getElementById("cn-" + id); if (!ta) return;
  const parent = ta.dataset.parent || ""; note.textContent = "Posting…";
  try { const d = await api("/api/community/posts/" + id + "/comments", { method: "POST", body: JSON.stringify({ body: ta.value, parentId: parent }) }); if (d.held) { ta.value = ""; note.textContent = d.message; return; } const p = findPost(id); if (p) p.comments = d.comments; CM.openC.add(id); renderFeed(); }
  catch (e) { note.textContent = e.message; }
}
async function toggleHelpful(id) { try { const d = await api("/api/community/posts/" + id + "/helpful", { method: "POST", body: "{}" }); const p = findPost(id); if (p) { p.helpful = d.helpful; p.iHelped = d.iHelped; } renderFeed(); } catch (e) { toast(e.message); } }
async function toggleFollow(authorId) { try { const d = await api("/api/community/follow/" + authorId, { method: "POST", body: "{}" }); CM.posts.forEach(p => { if (p.author.id === authorId) p.iFollow = d.following; }); if (CM.following && !d.following) await loadFeed(false); else renderFeed(); } catch (e) { toast(e.message); } }
async function deletePost(id) { if (!confirm("Remove your post? This can’t be undone.")) return; try { await api("/api/community/posts/" + id + "/delete", { method: "POST", body: "{}" }); CARD.at = 0; CM.posts = CM.posts.filter(p => p.id !== id); renderFeed(); loadTopics(); } catch (e) { toast(e.message); } }
async function deleteComment(postId, cid) { if (!confirm("Delete your comment?")) return; try { await api("/api/community/comments/" + cid + "/delete", { method: "POST", body: "{}" }); const p = findPost(postId); if (p) p.comments = Math.max(0, p.comments - 1); renderFeed(); } catch (e) { toast(e.message); } }

// ---------- composer + report dialogs ----------
function openCompose() {
  if (!(CM.canPost || isPremium())) { toast("Publishing is a Premium feature. Premium is not on sale yet, so no payment is collected."); return; }
  const s = $("cpCat"); s.textContent = ""; CM.cats.forEach(c => { const o = mkEl("option", "", c.name); o.value = String(c.id); s.appendChild(o); });
  if (CM.cat) s.value = String(CM.cat); $("cpTitle").value = ""; $("cpDesc").value = ""; $("cpBody").value = ""; $("cpMsg").textContent = ""; showM("composeM", true); setTimeout(() => { if (!$("composeM").contains(document.activeElement)) $("cpTitle").focus(); }, 50);   // never pull focus away from a box the student has already started using
}
async function publishPost() {
  const m = $("cpMsg"), b = $("cpGo"); m.textContent = "Publishing…"; b.disabled = true;
  try {
    const d = await api("/api/community/posts", { method: "POST", body: JSON.stringify({ categoryId: +$("cpCat").value, title: $("cpTitle").value, description: $("cpDesc").value, body: $("cpBody").value }) });
    if (d.held) { showM("composeM", false); toast(d.message); b.disabled = false; return; } showM("composeM", false); CARD.at = 0; CM.ver = (CM.ver || 0) + 1; CM.posts.unshift(d.post); if (CM.cat && CM.cat !== d.post.categoryId) { CM.cat = 0; CM.following = false; await loadFeed(false); renderTabs2(); } else renderFeed(); loadTopics(); toast("Published. Thank you for sharing!");
  } catch (e) { m.textContent = e.message; }
  b.disabled = false;
}
function syncReportKind() { const k = $("rpKind").value, c = k !== "inappropriate"; $("rpBasic").hidden = c; $("rpComplaint").hidden = !c; }
function openReport(el) {
  CM.reportTarget = { id: el.dataset.id, type: el.dataset.type }; ["rpReason", "rpSource", "rpDetails"].forEach(i => $(i).value = ""); $("rpKind").value = "inappropriate"; $("rpKindRow").hidden = el.dataset.type === "comment"; syncReportKind(); $("rpMsg").textContent = ""; showM("reportM", true);
  setTimeout(() => { if (!$("reportM").contains(document.activeElement)) ($("rpKindRow").hidden ? $("rpReason") : $("rpKind")).focus(); }, 50);
}
async function sendReport() {
  const t = CM.reportTarget; if (!t) return; const m = $("rpMsg"), kind = t.type === "comment" ? "inappropriate" : $("rpKind").value; m.textContent = "Sending…";
  const body = { type: t.type, id: t.id, kind }; if (kind === "inappropriate") body.reason = $("rpReason").value; else { body.source = $("rpSource").value; body.details = $("rpDetails").value; }
  try { await api("/api/community/report", { method: "POST", body: JSON.stringify(body) }); showM("reportM", false); toast(kind === "inappropriate" ? "Thanks. An admin will review this." : "Thanks. Your complaint was recorded and a moderator will review it."); } catch (e) { m.textContent = e.message; }
}

// ---------- topics overview (right rail + dashboard) ----------
let TOPICS = [], TOPICS_AT = 0;
async function loadTopics() {
  try { const d = await api("/api/community/topics"); TOPICS = d.topics; TOPICS_AT = Date.now(); } catch (e) { return; }
  const rail = $("cmTopics"); if (!rail) return; rail.textContent = "";
  const hot = TOPICS.filter(t => t.total > 0).slice(0, 8);
  if (!hot.length) rail.appendChild(mkEl("p", "muted", "No topics yet. Start the first conversation."));
  hot.forEach(t => {
    const b = mkEl("button", "crow" + (CM.cat === t.id ? " on" : "")), r = mkEl("div", "r1"); r.append(mkEl("b", "", t.name), mkEl("small", "", t.week ? t.week + " new this week" : t.total + " post" + (t.total === 1 ? "" : "s")));
    b.appendChild(r); if (t.latest) b.appendChild(mkEl("small", "crow-latest", "Latest: " + t.latest.title)); b.dataset.act = "cmFilter"; b.dataset.id = String(t.id); rail.appendChild(b);
  });
}
let CARD = { at: 0, posts: [] };
async function renderCommunityCard() {
  const r = $("communityRow"); if (!r) return; if (!ME) { r.textContent = ""; r.hidden = true; return; }
  if (ME.suspension) { r.textContent = ""; r.hidden = true; return; }
  cmFetchNotices();
  try {
    if (Date.now() - CARD.at > 60000) { const d = await api("/api/community/topics"); TOPICS = d.topics; const f0 = await api("/api/community/feed?limit=3"); CARD = { at: Date.now(), posts: f0.posts }; }
    r.textContent = ""; const f = { posts: CARD.posts };
    r.hidden = false; const c = mkEl("div", "ncard wide"), h = mkEl("div", "n-top"), i = mkEl("div", "n-ico"); i.style.background = "var(--brand)"; i.appendChild(ico("users")); const x = mkEl("div"); x.append(mkEl("h4", "", "From your classmates"), mkEl("small", "", "What students are posting about")); h.append(i, x); c.appendChild(h);
    const chips = mkEl("div", "topicchips"); TOPICS.filter(t => t.total > 0).slice(0, 5).forEach(t => { const b = mkEl("button", "chip catchip", t.name + (t.week ? " · " + t.week : "")); b.type = "button"; b.dataset.act = "cmOpenTopic"; b.dataset.id = String(t.id); chips.appendChild(b); }); if (chips.children.length) c.appendChild(chips);
    if (!f.posts.length) c.appendChild(mkEl("p", "", "No posts yet. Be the first to share something helpful."));
    f.posts.forEach(p => { const d = mkEl("span", "dot"); d.style.background = "hsl(" + hue(p.category) + " 55% 42%)"; c.appendChild(stackRow(d, p.title, p.category + " · " + p.author.name + " · " + ago(p.createdAt), "cmOpenPost", p.id)); });
    const b = mkEl("button", "btn small secondary", "Open Community"); b.dataset.act = "goCommunity"; b.style.marginTop = "6px"; c.appendChild(b); c.appendChild(mkEl("p", "cm-disclaimer", "Shared by students. Check important facts with your teacher or textbook.")); r.appendChild(c);
  } catch (e) { r.hidden = true; }
}

// ---------- profile: opt-in to showing school/course on posts ----------
async function syncPublicProfile() {
  if (!ME || !BOOK) return; const pr = BOOK.profile || {}, show = !!pr.showPublic;
  try { await api("/api/me/public-profile", { method: "POST", body: JSON.stringify({ name: pr.name || ME.name, school: show ? pr.school || "" : "", course: show ? pr.course || "" : "", show }) }); } catch (e) { /* offline: the notebook copy is saved either way */ }
}

// ---------- admin moderation ----------
const KIND_LABEL = { inappropriate: "Inappropriate", plagiarism: "Plagiarism", copyright: "Copyright" };
async function admReports() {
  const box = $("admReportList"), view = ($("admView") || {}).value || "open", kind = ($("admKind") || {}).value || ""; box.textContent = "Loading…";
  try {
    const d = await api("/api/admin/community/reports?view=" + (view === "history" ? "history" : "open") + (kind ? "&kind=" + kind : "")); box.textContent = "";
    if (!d.reports.length) { box.appendChild(mkEl("p", "muted", view === "history" ? "No decisions recorded yet." : "No open reports.")); return; }
    d.reports.forEach(r => {
      const row = mkEl("div", "arow"), info = mkEl("div", "ainfo"), kk = r.kind || "inappropriate";
      info.append(mkEl("b", "", (r.type === "comment" ? "Comment" : "Post") + (r.title ? ": " + r.title : "")), mkEl("span", "chip kind-" + kk, KIND_LABEL[kk] || kk), mkEl("small", "muted", "by " + r.author + " · reported by " + r.reporter + " · " + ago(r.ts)));
      if (kk !== "inappropriate") { info.append(mkEl("small", "", "Original: " + r.source), mkEl("small", "", "What was copied: " + r.details)); } else info.append(mkEl("small", "", "Reason: " + r.reason));
      info.append(mkEl("small", "muted", r.excerpt || ""));
      if (view === "history") { const dc = r.decision || {}; info.append(mkEl("small", "", (r.status === "removed" ? "Removed" : "Dismissed") + " by " + (dc.by || "an admin") + (dc.at ? " · " + ago(dc.at) : "") + (dc.note ? ". Note: " + dc.note : "."))); row.append(info); box.appendChild(row); return; }
      const note = document.createElement("input"); note.className = "adm-note"; note.maxLength = 500; note.placeholder = "Note for the record (optional)"; note.setAttribute("aria-label", "Note for the record"); info.appendChild(note);
      const mk = (t, action, cls) => { const b = mkEl("button", cls, t); b.dataset.act = "admResolve"; b.dataset.id = r.id; b.dataset.action = action; return b; };
      row.append(info); if (r.live) row.append(mk("Remove content", "remove", "btn small")); row.append(mk("Dismiss", "dismiss", "btn small secondary")); box.appendChild(row);
    });
  } catch (e) { box.textContent = e.message; }
}
async function admResolve(el) { const id = el.dataset.id, action = el.dataset.action, noteEl = el.closest(".arow") && el.closest(".arow").querySelector(".adm-note"); try { await api("/api/admin/community/reports/" + id + "/resolve", { method: "POST", body: JSON.stringify({ action, note: noteEl ? noteEl.value : "" }) }); toast(action === "remove" ? "Content removed. Decision recorded." : "Report dismissed. Decision recorded."); admReports(); } catch (e) { toast(e.message); } }
async function admAddCat() { const i = $("admCatName"); try { await api("/api/admin/categories", { method: "POST", body: JSON.stringify({ name: i.value }) }); i.value = ""; CM.cats = []; toast("Category added."); } catch (e) { toast(e.message); } }

// ---------- notifications: replies, comments and moderation outcomes (fetched when the dashboard or bell opens, never polled) ----------
const NOTES = { items: [], seen: null, at: 0 };
const seenKey = () => "remdesk:cmseen:" + (ME && ME.id);
async function cmFetchNotices(force) {
  if (!ME) return; if (!force && Date.now() - NOTES.at < 60000) return;
  if (NOTES.seen === null) { try { NOTES.seen = +localStorage.getItem(seenKey()) || 0; } catch (e) { NOTES.seen = 0; } }
  try { const d = await api("/api/community/notifications?since=" + NOTES.seen); NOTES.items = d.notifications.filter(n => n.ts > NOTES.seen); NOTES.at = Date.now(); NOTES.now = d.now; if (typeof updateBell === "function") updateBell(); } catch (e) { /* offline: the bell simply shows nothing new */ }
}
function cmNotices() {
  return NOTES.items.map(n => {
    const q = n.title ? "“" + n.title + "”" : "your post", ex = n.text ? ": " + n.text : "";
    if (n.type === "removed") return { t: "A moderator removed your post " + q + (n.text ? ". Note: " + n.text : "."), act: "cmMineGo", b: "My posts" };
    return { t: n.by + (n.type === "reply" ? " replied to your comment on " : " commented on ") + q + ex, act: "cmOpenPost", b: "Open", id: n.postId };
  });
}
function cmMarkNoticesSeen() {
  if (!NOTES.items.length) return; const top = Math.max(...NOTES.items.map(n => n.ts)); NOTES.seen = Math.max(NOTES.seen || 0, top); NOTES.items = [];
  try { localStorage.setItem(seenKey(), String(NOTES.seen)); } catch (e) { /* not saved: they may show again next time */ } if (typeof updateBell === "function") updateBell();
}

// ---------- wiring ----------
function wireP3() {
  let t; const s = $("cmSearch"); if (s) s.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { CM.q = s.value.trim(); loadFeed(false); }, 300); });
  const rk = $("rpKind"); if (rk) rk.addEventListener("change", syncReportKind);
  const lt = $("cpBody"), cnt = $("cpCount"); if (lt && cnt) lt.addEventListener("input", () => { cnt.textContent = lt.value.length + " / 10,000"; });
}
const RD3_ACT = {
  openLink, linkGo, goCommunity: () => { goPage("community"); renderCommunity(); },
  cmFilter: el => { CM.view = "feed"; CM.cat = +el.dataset.id || 0; CM.following = false; if (document.body.dataset.page !== "community") goPage("community"); renderTabs2(); loadFeed(false); loadTopics(); },
  cmFollowing: () => { CM.view = "feed"; CM.following = true; CM.cat = 0; renderTabs2(); loadFeed(false); }, cmMore: () => loadFeed(true),
  cmOpenTopic: el => { CM.view = "feed"; CM.cat = +el.dataset.id || 0; CM.following = false; goPage("community"); renderCommunity(); },
  cmOpenPost: el => { CM.view = "feed"; CM.author = null; CM.cat = 0; CM.following = false; CM.openC.add(el.dataset.id); goPage("community"); renderCommunity(); },
  cmCompose: openCompose, cmPublish: publishPost, cmHelpful: el => toggleHelpful(el.dataset.id), cmFollow: el => toggleFollow(el.dataset.id), cmDelete: el => deletePost(el.dataset.id).then(() => { if (CM.view === "mine") loadMine(); }),
  cmComments: el => { const id = el.dataset.id; if (CM.openC.has(id)) { CM.openC.delete(id); const b = document.getElementById("cc-" + id); if (b) b.hidden = true; } else { CM.openC.add(id); fillComments(id); } },
  cmComment: el => postComment(el.dataset.id),
  cmReplyTo: el => { const ta = document.getElementById("ct-" + el.dataset.id); if (ta) { ta.dataset.parent = el.dataset.cid; ta.placeholder = "Reply to " + el.dataset.name; ta.focus(); } },
  cmDelComment: el => deleteComment(el.dataset.id, el.dataset.cid), cmExpand: el => { CM.expanded.add(el.dataset.id); renderFeed(); },
  cmMine: () => { if (document.body.dataset.page !== "community") goPage("community"); CM.view = "mine"; renderTabs2(); loadMine(); },
  cmAuthor: el => { CM.author = { id: el.dataset.id, name: el.dataset.name }; CM.view = "feed"; CM.cat = 0; CM.following = false; renderTabs2(); loadFeed(false); },
  cmAuthorClear: () => { CM.author = null; loadFeed(false); }, cmMineGo: () => RD3_ACT.cmMine(),
  cmReport: openReport, cmReportSend: sendReport, admReports, admResolve, admAddCat,
};

// ===== RemDesk Phase 2: Lessons, Attachments, Calendar, Recently Deleted, Export, Search filters, Favorites =====
// Loaded BEFORE app.js. It only defines things; it uses app.js helpers ($, mkEl, st, BOOK, ...) at call time.
// Everything the student keeps (files, lessons, events, the bin) lives in THEIR storage, never on RemDesk's server.

const ICONS2 = {
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
  bin: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
};
const TRASH_DAYS = 15;
const KINDS = { exam: ["Exam", "#d64575"], assignment: ["Assignment", "#f08a24"], project: ["Project", "#8a4fd6"], task: ["Task", "#0f9d74"], other: ["Other", "#7a8599"] };
const REMINDERS = [[0, "No reminder"], [1, "At the time"], [60, "1 hour before"], [1440, "1 day before"], [2880, "2 days before"], [10080, "1 week before"]];
const pad2 = n => String(n).padStart(2, "0");
const dkey = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const fmtSize = n => n < 1024 ? n + " B" : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(1) + " MB";
const fmt12 = t => { const [h, m] = t.split(":").map(Number); return ((h % 12) || 12) + ":" + pad2(m) + " " + (h < 12 ? "AM" : "PM"); };
const evTs = e => { const [y, m, d] = e.date.split("-").map(Number), [h, mi] = (e.time || "00:00").split(":").map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };

// ---------- plan ----------
// The server says whether the account is premium (admins always are). Features whose data is only in the student's own
// storage can only be gated by the app, not by the server; see docs/IMPLEMENTATION_PLAN.md.
const isPremium = () => !!(ME && (ME.role === "admin" || ME.plan === "premium"));
function needPro(what) { if (isPremium()) return false; toast(what + " is a Premium feature. Premium is not on sale yet, so no payment is collected."); return true; }
function proLock(host, what, blurb) {
  const c = mkEl("div", "card");
  c.append(mkEl("h3", "", what + " is a Premium feature"), mkEl("p", "", blurb), mkEl("p", "muted", "Everything you have already saved stays yours and visible. Premium is not on sale yet."));
  const b = mkEl("button", "btn small", "See what’s coming"); b.dataset.act = "explorePremium"; c.appendChild(b); host.appendChild(c);
}
// Launch offer: while the server says Premium is free (ME.freeUntil), the menu badges say FREE instead of PRO, and the upgrade card says so.
const promoOn = () => !!(ME && ME.plan === "premium" && ME.freeUntil && ME.freeUntil > Date.now());
function proBadges() {
  const promo = promoOn();
  document.querySelectorAll(".pro").forEach(e => { e.hidden = isPremium() && !promo; e.textContent = promo ? "FREE" : "PRO"; e.classList.toggle("free", promo); });
  const date = promo ? new Date(ME.freeUntil).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" }) : "";
  const line = $("promoLine"); if (line) line.textContent = promo ? "Your Premium is FREE until " + date + "." : "1 year FREE after sign up. Nothing to pay.";
  document.querySelectorAll(".upsell [data-act=explorePremium]").forEach(b => { b.hidden = promo; });
  const pb = $("planProBtn"), fb = $("planFreeBtn");
  if (pb) { pb.textContent = promo ? "You have Premium (FREE)" : "Sign up: 1 year FREE"; pb.disabled = promo; }
  if (fb) fb.textContent = promo ? "Included" : "Current Sample Plan";
}

// ---------- upload checks (also used by notes) ----------
const VIDEO_EXT = /\.(mp4|m4v|mov|webm|avi|mkv|wmv|flv|mpe?g|3gp)$/i;
const PK = [[0, [0x50, 0x4b, 0x03, 0x04]]], OLE = [[0, [0xd0, 0xcf, 0x11, 0xe0]]];
const SIGS = { pdf: [[0, [0x25, 0x50, 0x44, 0x46]]], png: [[0, [0x89, 0x50, 0x4e, 0x47]]], jpg: [[0, [0xff, 0xd8, 0xff]]], jpeg: [[0, [0xff, 0xd8, 0xff]]], gif: [[0, [0x47, 0x49, 0x46, 0x38]]],
  webp: [[0, [0x52, 0x49, 0x46, 0x46]], [8, [0x57, 0x45, 0x42, 0x50]]], docx: PK, xlsx: PK, pptx: PK, odt: PK, ods: PK, odp: PK, doc: OLE, xls: OLE, ppt: OLE, rtf: [[0, [0x7b, 0x5c, 0x72, 0x74, 0x66]]] };
async function checkUpload(f) {
  if (BLOCKED_EXT.test(f.name)) return "scripts, web pages and SVG files are not allowed";
  if (VIDEO_EXT.test(f.name) || /^video\//.test(f.type)) return "students cannot upload videos (only the RemDesk administrator can)";
  if (f.size === 0) return "the file is empty";
  if (f.size > MAX_FILE) return "it is over 25 MB";
  const ext = (f.name.split(".").pop() || "").toLowerCase(), b = new Uint8Array(await f.slice(0, 1024).arrayBuffer()), sig = SIGS[ext];
  if (sig && !sig.every(([o, s]) => s.every((v, i) => b[o + i] === v))) return "its contents do not match a ." + ext + " file";
  if (/^(txt|md|csv)$/.test(ext) && b.includes(0)) return "it does not look like a text file";
  return "";
}
async function storeFiles(target, list) {
  let n = 0;
  for (const f of list) {
    const bad = await checkUpload(f); if (bad) { toast(f.name + " was not added: " + bad + "."); continue; }
    setSaveStatus("Saving " + f.name + "…");
    try { const id = uid(), extra = await st().put(id, f, f.name); target.files.push({ id, name: f.name, type: f.type || "", size: f.size, fav: false, ...extra }); target.updated = Date.now(); markDirty(); n++; }
    catch (e) { toast("Could not save " + f.name + ": " + e.message); setSaveStatus("⚠ Unable to save: " + e.message); }
  }
  return n;
}
function fileKind(f) {
  const e = (f.name.split(".").pop() || "").toLowerCase();
  if (e === "pdf") return "PDF"; if (/^(doc|docx|odt|rtf)$/.test(e)) return "Word"; if (/^(xls|xlsx|ods|csv)$/.test(e)) return "Excel";
  if (/^(ppt|pptx|odp)$/.test(e)) return "PowerPoint"; if (/^(png|jpe?g|gif|webp)$/.test(e) || /^image\//.test(f.type)) return "Image"; if (/^(txt|md)$/.test(e)) return "Text"; return "Other";
}
async function openStoredFile(f) {
  if (!f) return;
  try {
    const b = await st().get(f); if (!b) { toast("This file is stored on another device or location."); return; }
    const blob = b.type ? b : new Blob([b], { type: f.type });
    if (/^image\/(png|jpeg|gif|webp)$/.test(blob.type)) window.open(URL.createObjectURL(blob), "_blank"); else saveBlob(blob, f.name);
  } catch (e) { toast("Could not open the file: " + e.message); }
}
const ownerList = ot => ot === "lesson" ? BOOK.lessons : BOOK.pages;
function findFile(ot, oid, fid) { const o = ownerList(ot).find(x => x.id === oid); return { o, f: o && o.files.find(x => x.id === fid) }; }

// ---------- data shape (called from normalizeBook) ----------
function normP2(b) {
  const nf = f => f && f.id && f.name ? { ...f, fav: !!f.fav } : null;
  b.pages.forEach(p => { p.files = (p.files || []).map(nf).filter(Boolean); });
  b.lessons = (Array.isArray(b.lessons) ? b.lessons : []).filter(l => l && l.id).map(l => ({ id: String(l.id), title: String(l.title || "").slice(0, 150), subjectId: b.subjects.some(s => s.id === l.subjectId) ? l.subjectId : "", description: String(l.description || "").slice(0, 2000),
    files: (l.files || []).map(nf).filter(Boolean), noteIds: Array.isArray(l.noteIds) ? l.noteIds.map(String) : [], pinned: !!l.pinned, fav: !!l.fav, opened: +l.opened || 0, created: +l.created || Date.now(), updated: +l.updated || Date.now() }));
  b.events = (Array.isArray(b.events) ? b.events : []).filter(e => e && e.id && /^\d{4}-\d{2}-\d{2}$/.test(e.date)).map(e => ({ id: String(e.id), title: String(e.title || "").slice(0, 120), kind: KINDS[e.kind] ? e.kind : "other", date: e.date,
    time: /^\d{2}:\d{2}$/.test(e.time || "") ? e.time : "", remind: REMINDERS.some(r => r[0] === e.remind) ? e.remind : 0, subjectId: b.subjects.some(s => s.id === e.subjectId) ? e.subjectId : "", notes: String(e.notes || "").slice(0, 1000), done: !!e.done, created: +e.created || Date.now() }));
  b.trash = (Array.isArray(b.trash) ? b.trash : []).filter(t => t && t.id && t.item && ["page", "lesson", "file"].includes(t.type)).map(t => ({ ...t, deletedAt: +t.deletedAt || Date.now() }));
}

// ---------- selects ----------
function fillSubSel(id, o) {
  const s = $(id); if (!s || !BOOK) return; const keep = s.value; s.textContent = "";
  const add = (v, t) => { const e = mkEl("option", "", t); e.value = v; s.appendChild(e); };
  if (o.all) add("", o.all); if (o.choose) add("", o.choose);
  BOOK.subjects.forEach(x => add(x.id, x.name)); if (o.none) add("__none", "No subject"); if (o.newOpt) add("__new", "＋ New subject…");
  s.value = [...s.options].some(e => e.value === keep) ? keep : "";
}
function fillP2Selects() {
  ["lessonSubject", "attSubject", "sfSub"].forEach(id => fillSubSel(id, { all: "All subjects", none: true }));
  fillSubSel("lsSubject", { choose: "— Choose a subject —", newOpt: true }); fillSubSel("evSubject", { choose: "No subject" });
}

// ---------- Recently Deleted (premium keeps 15 days; free deletes for good) ----------
const keepDays = t => Math.max(0, Math.ceil((t.deletedAt + TRASH_DAYS * 864e5 - Date.now()) / 864e5));
async function delBlobs(t) { const files = t.type === "file" ? [t.item] : (t.item.files || []); for (const f of files) await st().del(f); }
// Moves the item to the bin (premium) or deletes its stored files now (free). The caller has already removed it from its list.
async function discard(type, item, parent, parentType) {
  if (type === "page") sfGone(item.id);   // remembered so a synced copy on another device does not bring the page back
  if (isPremium()) { BOOK.trash.push({ id: uid(), type, deletedAt: Date.now(), item, parentId: parent ? parent.id : "", parentType: parentType || "" }); markDirty(); return "trash"; }
  // Save the notebook WITHOUT the item first, and only then delete its files. If the save fails the files are kept (a leftover file is harmless, a lost one is not).
  markDirty(); await flushSave(); if (DIRTY) { toast("Your notebook could not be saved, so the files were not deleted yet."); return "pending"; }
  await delBlobs({ type, item }); return "gone";
}
async function purgeTrash() {
  if (!BOOK || !BOOK.trash) return;
  const dead = BOOK.trash.filter(t => Date.now() - t.deletedAt >= TRASH_DAYS * 864e5); if (!dead.length) return;
  BOOK.trash = BOOK.trash.filter(t => !dead.includes(t)); markDirty(); await flushSave(); if (DIRTY) return;   // same rule: record first, files second
  for (const t of dead) await delBlobs(t);
}
function restoreTrash(id) {
  const t = BOOK.trash.find(x => x.id === id); if (!t) return;
  if (t.type === "page") { const p = t.item; if (!BOOK.subjects.some(s => s.id === p.subjectId)) p.subjectId = ""; p.updated = Date.now(); BOOK.pages.push(p); }
  else if (t.type === "lesson") { const l = t.item; if (!BOOK.subjects.some(s => s.id === l.subjectId)) l.subjectId = ""; l.noteIds = (l.noteIds || []).filter(i => BOOK.pages.some(p => p.id === i)); BOOK.lessons.push(l); }
  else { const par = ownerList(t.parentType).find(x => x.id === t.parentId); if (!par) { toast("Restore the " + (t.parentType === "lesson" ? "lesson" : "page") + " this file belonged to first."); return; } par.files.push(t.item); }
  BOOK.trash = BOOK.trash.filter(x => x !== t); markDirty(); renderAll(); toast("Restored.");
}
async function deleteForever(id) {
  const t = BOOK.trash.find(x => x.id === id); if (!t) return;
  if (!confirm("Delete “" + trashTitle(t) + "” forever? This also removes its files from " + where() + " and cannot be undone.")) return;
  BOOK.trash = BOOK.trash.filter(x => x !== t); markDirty(); await flushSave(); if (!DIRTY) await delBlobs(t); renderAll();
}
const trashTitle = t => t.type === "file" ? t.item.name : (t.item.title || "Untitled");
function renderTrash() {
  const host = $("trashList"); if (!host) return; host.textContent = "";
  if (BOOKSTATE !== "ready") { const c = mkEl("div", "card"); c.appendChild(lockContent()); host.appendChild(c); return; }
  $("trashSub").textContent = isPremium() ? "Deleted pages, lessons and files are kept for " + TRASH_DAYS + " days, then removed from " + where() + " for good." : "Deleting is permanent on the free plan. Premium keeps deleted items for " + TRASH_DAYS + " days so you can restore them. Anything already in this list stays restorable.";
  if (!BOOK.trash.length) { const c = mkEl("div", "card"); c.append(mkEl("h3", "", "Nothing here"), mkEl("p", "", isPremium() ? "Deleted pages, lessons and files will appear here." : "Premium keeps deleted items here for " + TRASH_DAYS + " days.")); if (!isPremium()) { const b = mkEl("button", "btn small", "See what’s coming"); b.dataset.act = "explorePremium"; c.appendChild(b); } host.appendChild(c); return; }
  BOOK.trash.slice().sort((a, b) => b.deletedAt - a.deletedAt).forEach(t => {
    const r = mkEl("div", "arow"), kind = { page: "Page", lesson: "Lesson", file: "File" }[t.type], left = keepDays(t);
    const info = mkEl("div", "ainfo"); info.append(mkEl("b", "", trashTitle(t)), mkEl("small", "muted", kind + " · deleted " + ago(t.deletedAt) + " · " + left + " day" + (left === 1 ? "" : "s") + " left"));
    const a = mkEl("button", "btn small", "Restore"), d = mkEl("button", "btn small secondary", "Delete forever"); a.dataset.act = "trashRestore"; a.dataset.id = t.id; d.dataset.act = "trashForever"; d.dataset.id = t.id;
    r.append(mkEl("span", "chip", kind), info, a, d); host.appendChild(r);
  });
}

// notes: delete / remove file (used by app.js)
async function removeStoredFile(owner, ot, f) {
  const pro = isPremium();
  if (!confirm(pro ? "Move “" + f.name + "” to Recently Deleted? You can restore it for " + TRASH_DAYS + " days." : "Permanently delete “" + f.name + "” from " + where() + "? This cannot be undone. Premium keeps deleted files for " + TRASH_DAYS + " days.")) return;
  owner.files = owner.files.filter(x => x !== f); await discard("file", f, owner, ot); owner.updated = Date.now(); markDirty(); renderAll();
}

// ---------- Lessons ----------
let LCUR = null; const curLesson = () => BOOK && BOOK.lessons.find(l => l.id === LCUR);
function pruneEmptyLessons() { if (BOOK && BOOK.lessons.some(l => !l.title.trim() && !l.files.length && !l.description.trim() && l.id !== LCUR)) BOOK.lessons = BOOK.lessons.filter(l => l.title.trim() || l.files.length || l.description.trim() || l.id === LCUR); }
function renderMyLessons() {
  const g = $("lessonGrid"); if (!g) return; g.textContent = ""; $("lessonTools").hidden = BOOKSTATE !== "ready";
  if (BOOKSTATE !== "ready") { const c = mkEl("div", "card"); c.appendChild(lockContent()); g.appendChild(c); return; }
  const q = $("lessonSearch").value.trim().toLowerCase(), sub = $("lessonSubject").value;
  const list = BOOK.lessons.filter(l => l.id !== LCUR || l.title || l.files.length).filter(l => (!sub || (sub === "__none" ? !l.subjectId : l.subjectId === sub)) && (!q || (l.title + " " + l.description + " " + l.files.map(f => f.name).join(" ")).toLowerCase().includes(q))).sort((a, b) => (b.pinned - a.pinned) || b.updated - a.updated);
  if (!list.length) {
    const c = mkEl("div", "card"); c.append(mkEl("h3", "", BOOK.lessons.length ? "No lessons match" : "No lessons yet"), mkEl("p", "", BOOK.lessons.length ? "Try a different search or subject." : "Upload a lesson file, file it under a subject and link your own notes to it."));
    if (!BOOK.lessons.length) { const b = mkEl("button", "btn small"); b.append(ico("plus"), document.createTextNode("Upload lesson")); b.dataset.act = "newLesson"; c.appendChild(b); } g.appendChild(c); return;
  }
  list.forEach(l => {
    const c = mkEl("div", "card sub-card"); c.style.setProperty("--ac", subColor(l));
    const notes = l.noteIds.filter(id => BOOK.pages.some(p => p.id === id)).length;
    c.append(subTag(l), mkEl("h3", "", l.title || "Untitled lesson"), mkEl("p", "", l.description.trim().slice(0, 140) || "No description"),
      mkEl("p", "muted", (l.pinned ? "Pinned · " : "") + (l.fav ? "Favorite · " : "") + l.files.length + " file" + (l.files.length === 1 ? "" : "s") + " · " + notes + " note" + (notes === 1 ? "" : "s")));
    const row = mkEl("div", "notes-actions"), mk = (t, act, cls, pressed) => { const b = mkEl("button", cls, t); b.dataset.act = act; b.dataset.id = l.id; if (pressed !== undefined) b.setAttribute("aria-pressed", String(pressed)); row.appendChild(b); return b; };
    mk("Open", "openLesson", "btn small"); mk("Pin", "lessonPin", "iconbtn", l.pinned); mk("Favorite", "lessonFav", "iconbtn", l.fav); mk("Delete", "lessonDel", "iconbtn");
    c.appendChild(row); g.appendChild(c);
  });
}
function openLessonEditor(id) {
  if (BOOKSTATE !== "ready") { toast("Open your notebook first."); return; }
  let l = id && BOOK.lessons.find(x => x.id === id);
  if (!l) { const f = $("lessonSubject").value; l = { id: uid(), title: "", subjectId: BOOK.subjects.some(s => s.id === f) ? f : "", description: "", files: [], noteIds: [], pinned: false, fav: false, opened: Date.now(), created: Date.now(), updated: Date.now() }; BOOK.lessons.push(l); }
  else if (Date.now() - l.opened > 60000) { l.opened = Date.now(); markDirty(); }
  LCUR = l.id; paintLesson(); showM("lessonM", true); setTimeout(() => $("lsTitle").focus(), 50);
}
function paintLesson() {
  const l = curLesson(); if (!l) return;
  fillP2Selects(); $("lsHead").textContent = l.title ? "Lesson" : "New lesson"; $("lsTitle").value = l.title; $("lsDesc").value = l.description; $("lsSubject").value = l.subjectId; $("lsMsg").textContent = "";
  const fb = $("lsFiles"); fb.textContent = "";
  if (!l.files.length) fb.appendChild(mkEl("p", "muted", "No files yet. Add a PDF, Word, PowerPoint, Excel, picture or text file."));
  l.files.forEach(f => {
    const r = mkEl("div", "file"), th = mkEl("span", "fthumb"); th.appendChild(ico("clip")); if (/^image\/(png|jpeg|gif|webp)$/.test(f.type) && f.size <= 8 * 1048576) loadThumb(f, th);
    const o = mkEl("button", "btn small secondary", "Open"), s = mkEl("button", "iconbtn", "Star"), x = mkEl("button", "iconbtn", "Remove");
    o.dataset.act = s.dataset.act = x.dataset.act = ""; o.dataset.act = "lsOpenFile"; s.dataset.act = "lsFav"; x.dataset.act = "lsDelFile"; o.dataset.id = s.dataset.id = x.dataset.id = f.id; s.setAttribute("aria-pressed", String(!!f.fav)); x.setAttribute("aria-label", "Remove " + f.name);
    r.append(th, mkEl("span", "fname", f.name), mkEl("span", "chip", fileKind(f)), mkEl("span", "fsize", fmtSize(f.size)), o, s, x); fb.appendChild(r);
  });
  const nb = $("lsNotes"); nb.textContent = ""; const linked = l.noteIds.map(id => BOOK.pages.find(p => p.id === id)).filter(Boolean);
  if (!linked.length) nb.appendChild(mkEl("p", "muted", "No related notes yet."));
  linked.forEach(p => { const r = mkEl("div", "file"), o = mkEl("button", "mini", ""), u = mkEl("button", "iconbtn", "Unlink"); const d = mkEl("span", "dot"); d.style.background = subColor(p); o.append(d, mkEl("span", "t", p.title || "Untitled")); o.dataset.act = "lsOpenNote"; o.dataset.id = p.id; u.dataset.act = "lsUnlink"; u.dataset.id = p.id; r.append(o, u); nb.appendChild(r); });
  const sel = $("lsLinkSel"); sel.textContent = ""; const first = mkEl("option", "", "Link an existing note…"); first.value = ""; sel.appendChild(first);
  BOOK.pages.filter(p => !l.noteIds.includes(p.id)).forEach(p => { const o = mkEl("option", "", p.title || "Untitled"); o.value = p.id; sel.appendChild(o); });
}
function lessonInput() {
  const l = curLesson(); if (!l) return;
  l.title = $("lsTitle").value; l.description = $("lsDesc").value; const s = $("lsSubject").value;
  if (s === "__new") { $("lsSubject").value = l.subjectId; openSubjectEditor(null, id => { l.subjectId = id; l.updated = Date.now(); markDirty(); renderAll(); paintLesson(); }); return; }
  l.subjectId = s; l.updated = Date.now(); $("lsHead").textContent = l.title ? "Lesson" : "New lesson"; markDirty();
}
function closeLesson() {
  const l = curLesson();
  if (l) { if (!l.title.trim() && !l.files.length && !l.description.trim()) { BOOK.lessons = BOOK.lessons.filter(x => x !== l); markDirty(); } else if (!l.title.trim()) { l.title = l.files[0] ? l.files[0].name.replace(/\.[^.]+$/, "") : "Untitled lesson"; markDirty(); } }
  LCUR = null; showM("lessonM", false); renderAll();
}
async function lessonFilesChosen(list) { const l = curLesson(); if (!l) return; $("lsMsg").textContent = "Saving to " + where() + "…"; const n = await storeFiles(l, list); $("lsMsg").textContent = n ? n + " file" + (n === 1 ? "" : "s") + " added." : ""; $("lsAttach").value = ""; if (!l.title.trim() && l.files.length) { l.title = l.files[0].name.replace(/\.[^.]+$/, ""); } paintLesson(); renderMyLessons(); }
async function lessonDelete(id) {
  const l = BOOK.lessons.find(x => x.id === id); if (!l) return; const pro = isPremium();
  if (!confirm(pro ? "Move the lesson “" + (l.title || "Untitled") + "” and its " + l.files.length + " file(s) to Recently Deleted? You can restore it for " + TRASH_DAYS + " days." : "Permanently delete the lesson “" + (l.title || "Untitled") + "” and its " + l.files.length + " file(s) from " + where() + "? This cannot be undone. Premium keeps deleted items for " + TRASH_DAYS + " days.")) return;
  BOOK.lessons = BOOK.lessons.filter(x => x !== l); await discard("lesson", l); markDirty(); renderAll();
}

// ---------- Attachments manager (premium) ----------
function allFiles() { const out = []; BOOK.pages.forEach(p => p.files.forEach(f => out.push({ f, ot: "page", o: p }))); BOOK.lessons.forEach(l => l.files.forEach(f => out.push({ f, ot: "lesson", o: l }))); return out; }
function renderAttachments() {
  const host = $("attList"); if (!host) return; host.textContent = ""; $("attTools").hidden = true;
  if (BOOKSTATE !== "ready") { const c = mkEl("div", "card"); c.appendChild(lockContent()); host.appendChild(c); return; }
  if (!isPremium()) { proLock(host, "The Attachments manager", "See every file from your notes and lessons in one place, filter by type or subject and star the ones you need. You can still attach files to your notes and lessons."); return; }
  $("attTools").hidden = false;
  const q = $("attSearch").value.trim().toLowerCase(), ty = $("attType").value, sub = $("attSubject").value;
  const list = allFiles().filter(x => (!ty || fileKind(x.f) === ty) && (!sub || (sub === "__none" ? !x.o.subjectId : x.o.subjectId === sub)) && (!q || (x.f.name + " " + (x.o.title || "")).toLowerCase().includes(q))).sort((a, b) => b.o.updated - a.o.updated);
  if (!list.length) { const c = mkEl("div", "card"); c.append(mkEl("h3", "", allFiles().length ? "No files match" : "No files yet"), mkEl("p", "", allFiles().length ? "Try a different search, type or subject." : "Files you attach to notes and lessons show up here.")); host.appendChild(c); return; }
  list.forEach(({ f, ot, o }) => {
    const r = mkEl("div", "arow"), th = mkEl("span", "fthumb"); th.appendChild(ico("clip")); if (/^image\/(png|jpeg|gif|webp)$/.test(f.type) && f.size <= 8 * 1048576) loadThumb(f, th);
    const info = mkEl("div", "ainfo"); info.append(mkEl("b", "", f.name), mkEl("small", "muted", fileKind(f) + " · " + fmtSize(f.size) + " · " + (ot === "lesson" ? "Lesson" : "Note") + ": " + (o.title || "Untitled")));
    const mk = (t, act, cls) => { const b = mkEl("button", cls, t); b.dataset.act = act; b.dataset.ot = ot; b.dataset.oid = o.id; b.dataset.id = f.id; return b; };
    const star = mk("Star", "attFav", "iconbtn"); star.setAttribute("aria-pressed", String(!!f.fav));
    r.append(th, info, subTag(o), mk("Open", "attOpen", "btn small secondary"), star, mk("Remove", "attDel", "iconbtn")); host.appendChild(r);
  });
}

// ---------- Favorites (notes, lessons, files) ----------
function renderFavs() {
  const g = $("favGrid"); if (!g) return; g.textContent = "";
  if (BOOKSTATE !== "ready") { const c = mkEl("div", "card"); c.appendChild(lockContent()); g.appendChild(c); return; }
  const items = [];
  BOOK.pages.filter(p => p.fav).forEach(p => items.push({ k: "Note", t: p.title || "Untitled", s: p.text.trim().slice(0, 120) || "Empty page", o: p, open: ["openPage", { id: p.id }], off: ["unfav", { id: p.id }], u: p.updated }));
  BOOK.lessons.filter(l => l.fav).forEach(l => items.push({ k: "Lesson", t: l.title || "Untitled lesson", s: l.description.trim().slice(0, 120) || l.files.length + " file(s)", o: l, open: ["openLesson", { id: l.id }], off: ["lessonFav", { id: l.id }], u: l.updated }));
  allFiles().filter(x => x.f.fav).forEach(({ f, ot, o }) => items.push({ k: "File", t: f.name, s: fileKind(f) + " · " + fmtSize(f.size) + " · on “" + (o.title || "Untitled") + "”", o, open: ["attOpen", { ot, oid: o.id, id: f.id }], off: ["attFav", { ot, oid: o.id, id: f.id }], u: o.updated }));
  if (!items.length) { g.appendChild(mkEl("div", "card", "Nothing starred yet. Star a note, lesson or file and it shows up here as a shortcut. Removing a favorite never deletes the original.")); return; }
  items.sort((a, b) => b.u - a.u).forEach(it => {
    const c = mkEl("div", "card sub-card"); c.style.setProperty("--ac", subColor(it.o));
    const top = mkEl("div"); top.append(subTag(it.o), document.createTextNode(" "), mkEl("span", "chip", it.k)); c.append(top, mkEl("h3", "", it.t), mkEl("p", "", it.s));
    const row = mkEl("div", "notes-actions"), o = mkEl("button", "btn small", "Open"), r = mkEl("button", "btn small secondary", "Remove from favorites");
    o.dataset.act = it.open[0]; r.dataset.act = it.off[0]; Object.entries(it.open[1]).forEach(([k, v]) => o.dataset[k] = v); Object.entries(it.off[1]).forEach(([k, v]) => r.dataset[k] = v); row.append(o, r); c.appendChild(row); g.appendChild(c);
  });
}

// ---------- Calendar (premium) ----------
let CAL = null, EVCUR = null;
function renderCalendar() {
  const host = $("calHost"); if (!host) return; host.textContent = ""; $("calAddBtn").hidden = !(BOOKSTATE === "ready" && isPremium());
  $("calTz").textContent = "Dates and times use your device’s time zone (" + (Intl.DateTimeFormat().resolvedOptions().timeZone || "local") + ").";
  if (BOOKSTATE !== "ready") { const c = mkEl("div", "card"); c.appendChild(lockContent()); host.appendChild(c); return; }
  if (!isPremium()) { proLock(host, "The academic calendar", "Add exams, assignment and project deadlines, set reminders, and see today’s plan on your dashboard."); return; }
  const now = new Date(); if (!CAL) CAL = { y: now.getFullYear(), m: now.getMonth() };
  const nav = mkEl("div", "cal-nav"), mkb = (t, act, label) => { const b = mkEl("button", "iconbtn", t); b.dataset.act = act; if (label) b.setAttribute("aria-label", label); return b; };
  nav.append(mkb("‹", "calPrev", "Previous month"), mkEl("h2", "cal-title", new Date(CAL.y, CAL.m, 1).toLocaleDateString("en", { month: "long", year: "numeric" })), mkb("›", "calNext", "Next month"), mkb("Today", "calToday")); host.appendChild(nav);
  const grid = mkEl("div", "cal-grid"); ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(d => grid.appendChild(mkEl("div", "cal-h", d)));
  const first = new Date(CAL.y, CAL.m, 1).getDay(), days = new Date(CAL.y, CAL.m + 1, 0).getDate(), todayKey = dkey(now), by = {};
  BOOK.events.forEach(e => (by[e.date] || (by[e.date] = [])).push(e));
  for (let i = 0; i < first; i++) grid.appendChild(mkEl("div", "cal-cell off"));
  for (let d = 1; d <= days; d++) {
    const key = CAL.y + "-" + pad2(CAL.m + 1) + "-" + pad2(d), cell = mkEl("div", "cal-cell" + (key === todayKey ? " today" : ""));
    const nb = mkEl("button", "cal-n", String(d)); nb.dataset.act = "calAdd"; nb.dataset.date = key; nb.setAttribute("aria-label", "Add an event on " + key); cell.appendChild(nb);
    const evs = (by[key] || []).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
    evs.slice(0, 3).forEach(e => { const c = mkEl("button", "cal-ev" + (e.done ? " done" : ""), (e.time ? e.time + " " : "") + e.title); c.style.setProperty("--k", KINDS[e.kind][1]); c.dataset.act = "calEdit"; c.dataset.id = e.id; c.title = KINDS[e.kind][0] + ": " + e.title; cell.appendChild(c); });
    if (evs.length > 3) cell.appendChild(mkEl("div", "cal-more", "+" + (evs.length - 3) + " more")); grid.appendChild(cell);
  }
  host.appendChild(grid);
  host.appendChild(mkEl("h2", "", "Upcoming")); const up = upcoming(8);
  if (!up.length) host.appendChild(mkEl("div", "card", "Nothing coming up. Click a date, or “Add event”, to plan something."));
  up.forEach(e => host.appendChild(eventRow(e)));
}
function upcoming(n, fromTomorrow) { const d0 = new Date(); d0.setHours(0, 0, 0, 0); const from = fromTomorrow ? d0.getTime() + 864e5 : d0.getTime(); return BOOK.events.filter(e => evTs(e) >= from && !e.done).sort((a, b) => evTs(a) - evTs(b)).slice(0, n); }
function whenText(e) { const [y, m, d] = e.date.split("-").map(Number), d0 = new Date(); d0.setHours(0, 0, 0, 0); const n = Math.round((new Date(y, m - 1, d) - d0) / 864e5); return (n === 0 ? "today" : n === 1 ? "tomorrow" : n > 1 ? "in " + n + " days" : Math.abs(n) + " days ago") + (e.time ? " at " + fmt12(e.time) : ""); }
function stackRow(lead, title, detail, act, id, cls) { const b = mkEl("button", "mini stack" + (cls || "")), c = mkEl("span", "col"); c.append(mkEl("span", "t", title), mkEl("span", "d", detail)); b.append(lead, c); b.dataset.act = act; b.dataset.id = id; return b; }
const evWhen = e => new Date(...e.date.split("-").map((v, i) => i === 1 ? +v - 1 : +v)).toLocaleDateString("en", { month: "short", day: "numeric" }) + (e.time ? " · " + fmt12(e.time) : "");
function eventRow(e) {
  const b = mkEl("button", "mini"), d = mkEl("span", "dot"); d.style.background = KINDS[e.kind][1]; b.append(d, mkEl("span", "t", KINDS[e.kind][0] + ": " + e.title), mkEl("span", "d", new Date(...e.date.split("-").map((v, i) => i === 1 ? +v - 1 : +v)).toLocaleDateString("en", { month: "short", day: "numeric" }) + (e.time ? " · " + fmt12(e.time) : ""))); b.dataset.act = "calEdit"; b.dataset.id = e.id; return b;
}
function openEventEditor(id, date) {
  if (BOOKSTATE !== "ready") { toast("Open your notebook first."); return; } if (needPro("The academic calendar")) return;
  const e = id && BOOK.events.find(x => x.id === id); EVCUR = e ? e.id : null; fillP2Selects();
  $("evHead").textContent = e ? "Edit event" : "New event"; $("evTitle").value = e ? e.title : ""; $("evKind").value = e ? e.kind : "exam"; $("evDate").value = e ? e.date : (date || dkey(new Date())); $("evTime").value = e ? e.time : "";
  $("evRemind").value = String(e ? e.remind : 1440); $("evSubject").value = e ? e.subjectId : ""; $("evNotes").value = e ? e.notes : ""; $("evDone").checked = !!(e && e.done); $("evMsg").textContent = ""; $("evDelete").hidden = !e;
  showM("eventM", true); setTimeout(() => $("evTitle").focus(), 50);
}
function saveEvent() {
  const title = $("evTitle").value.trim().slice(0, 120), date = $("evDate").value, m = $("evMsg");
  if (!title) { m.textContent = "Give the event a title."; return; } if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { m.textContent = "Choose a date."; return; }
  const o = { title, kind: KINDS[$("evKind").value] ? $("evKind").value : "other", date, time: /^\d{2}:\d{2}$/.test($("evTime").value) ? $("evTime").value : "", remind: +$("evRemind").value || 0, subjectId: $("evSubject").value, notes: $("evNotes").value.slice(0, 1000), done: $("evDone").checked };
  if (EVCUR) Object.assign(BOOK.events.find(x => x.id === EVCUR), o); else BOOK.events.push({ id: uid(), created: Date.now(), ...o });
  EVCUR = null; markDirty(); showM("eventM", false); const [y, mo] = date.split("-").map(Number); CAL = { y, m: mo - 1 }; renderAll();
}
function deleteEvent() { if (!EVCUR || !confirm("Delete this event?")) return; BOOK.events = BOOK.events.filter(x => x.id !== EVCUR); EVCUR = null; markDirty(); showM("eventM", false); renderAll(); }
function toggleDone(id) { const e = BOOK.events.find(x => x.id === id); if (!e) return; e.done = !e.done; markDirty(); renderAll(); }
function reminderNotices() {
  if (BOOKSTATE !== "ready" || !isPremium()) return []; const now = Date.now(), out = [];
  BOOK.events.forEach(e => { if (e.done || !e.remind) return; const ts = evTs(e); if (now >= ts - e.remind * 60000 && now < ts + (e.time ? 36e5 : 864e5)) out.push({ t: KINDS[e.kind][0] + ": " + e.title + " · " + whenText(e), act: "goCalendar", b: "Open calendar" }); });
  return out.slice(0, 5);
}

// ---------- dashboard cards: Today's plan, Academic calendar, Continue lesson ----------
function renderPlan() {
  const r = $("planRow"); r.textContent = "";
  const card = (title, sub) => { const c = mkEl("div", "ncard"), h = mkEl("div", "n-top"), i = mkEl("div", "n-ico"); i.style.background = "var(--brand)"; i.appendChild(ico(title.startsWith("Continue") ? "cap" : "cal")); const x = mkEl("div"); x.append(mkEl("h4", "", title), mkEl("small", "", sub)); h.append(i, x); c.appendChild(h); r.appendChild(c); return c; };
  const pro = isPremium(), todayKey = dkey(new Date());
  const plan = card("Today’s plan", pro ? new Date().toLocaleDateString("en", { weekday: "long", month: "short", day: "numeric" }) : "Premium");
  if (!pro) plan.appendChild(mkEl("p", "", "Tasks, deadlines and reminders for the day show here with Premium."));
  else {
    const today = BOOK.events.filter(e => e.date === todayKey).sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
    if (!today.length) plan.appendChild(mkEl("p", "", "Nothing planned today."));
    today.slice(0, 5).forEach(e => { const c = mkEl("span", "tick"); if (e.done) c.appendChild(ico("check")); const b = stackRow(c, e.title, (e.time ? fmt12(e.time) + " · " : "") + KINDS[e.kind][0], "toggleDone", e.id, e.done ? " done" : ""); b.setAttribute("aria-pressed", String(e.done)); b.setAttribute("aria-label", (e.done ? "Mark not done: " : "Mark done: ") + e.title); plan.appendChild(b); });
    const wk = BOOK.events.filter(e => e.done && evTs(e) > Date.now() - 7 * 864e5).length; if (wk) plan.appendChild(mkEl("small", "muted", wk + " completed this week"));
  }
  const cal = card("Academic calendar", pro ? "Coming up" : "Premium");
  if (!pro) cal.appendChild(mkEl("p", "", "Exams, assignments and project dates show here with Premium."));
  else { const up = upcoming(3, true); if (!up.length) cal.appendChild(mkEl("p", "", "No upcoming events.")); up.forEach(e => { const d = mkEl("span", "dot"); d.style.background = KINDS[e.kind][1]; cal.appendChild(stackRow(d, e.title, KINDS[e.kind][0] + " · " + evWhen(e), "calEdit", e.id)); }); const b = mkEl("button", "btn small secondary", "Open calendar"); b.dataset.act = "goCalendar"; b.style.marginTop = "6px"; cal.appendChild(b); }
  const lessons = BOOK.lessons.filter(l => l.title).sort((a, b) => (b.opened || 0) - (a.opened || 0)), last = lessons[0];
  const cont = card("Continue lesson", last ? "Recently opened" : "Lessons");
  if (!last) { cont.appendChild(mkEl("p", "", "Upload a lesson to pick up where you left off.")); const b = mkEl("button", "btn small secondary"); b.append(ico("plus"), document.createTextNode("Upload lesson")); b.dataset.act = "newLesson"; cont.appendChild(b); }
  else { lessons.slice(0, 3).forEach(l => { const d = mkEl("span", "dot"); d.style.background = subColor(l); cont.appendChild(stackRow(d, l.title, subName(l) + " · " + ago(l.opened || l.updated), "openLesson", l.id)); }); }
}

// ---------- search with filters ----------
let SF = { type: "", sub: "", days: 0, fav: false };
function searchActive() { return !!($("dashSearch").value.trim() || SF.type || SF.sub || SF.days || SF.fav); }
function runSearch() {
  const out = $("dashSearchOut"), q = $("dashSearch").value.trim().toLowerCase(); out.textContent = "";
  document.querySelectorAll("#sfTypes [data-id]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === SF.type))); $("sfFav").setAttribute("aria-pressed", String(SF.fav));
  if (!searchActive()) { out.hidden = true; return; } out.hidden = false;
  if (BOOKSTATE !== "ready") { out.appendChild(lockContent()); return; }
  const cutoff = SF.days ? Date.now() - SF.days * 864e5 : 0, hay = (...a) => a.join(" ").toLowerCase(), subOk = o => !SF.sub || (SF.sub === "__none" ? !o.subjectId : o.subjectId === SF.sub), res = [];
  const add = (type, title, detail, act, data, color, upd, rank) => { if ((SF.type && SF.type !== type) || (cutoff && upd && upd < cutoff)) return; res.push({ type, title, detail, act, data, color, upd: upd || 0, rank }); };
  const match = (txt, ttl) => !q || txt.includes(q) ? (ttl.toLowerCase().includes(q) ? 0 : 1) : -1;
  if (!SF.fav) BOOK.subjects.forEach(x => { if (SF.sub && SF.sub !== "__none" && SF.sub !== x.id) return; const r = match(x.name.toLowerCase(), x.name); if (r >= 0 && !cutoff) add("Subject", x.name, pgs(BOOK.pages.filter(p => p.subjectId === x.id).length), "openSubject", { id: x.id }, x.color, 0, r); });
  BOOK.pages.forEach(p => { if (!subOk(p) || (SF.fav && !p.fav)) return; const r = match(hay(p.title, p.text), p.title || ""); if (r >= 0) add("Note", p.title || "Untitled", subName(p), "openPage", { id: p.id }, subColor(p), p.updated, r); });
  BOOK.lessons.forEach(l => { if (!l.title || !subOk(l) || (SF.fav && !l.fav)) return; const r = match(hay(l.title, l.description, l.files.map(f => f.name).join(" ")), l.title); if (r >= 0) add("Lesson", l.title, subName(l), "openLesson", { id: l.id }, subColor(l), l.updated, r); });
  allFiles().forEach(({ f, ot, o }) => { if (!subOk(o) || (SF.fav && !f.fav)) return; const r = match(hay(f.name), f.name); if (r >= 0) add("File", f.name, fileKind(f) + " · " + (ot === "lesson" ? "lesson" : "note") + " “" + (o.title || "Untitled") + "”", "attOpen", { ot, oid: o.id, id: f.id }, subColor(o), o.updated, r); });
  if (isPremium() && !SF.fav) BOOK.events.forEach(e => { if (!subOk(e)) return; const r = match(hay(e.title, e.notes), e.title); if (r >= 0 && (!cutoff || evTs(e) >= cutoff)) add("Event", e.title, KINDS[e.kind][0] + " · " + e.date, "goCalendar", {}, KINDS[e.kind][1], evTs(e), r); });
  res.sort((a, b) => a.rank - b.rank || b.upd - a.upd);
  out.appendChild(mkEl("p", "muted", res.length ? res.length + " result" + (res.length === 1 ? "" : "s") + " in your notebook" : "No matches in your notebook."));
  res.slice(0, 30).forEach(r => { const b = miniBtn(r.title, r.detail, r.act, r.data.id || "", r.color); b.prepend(mkEl("span", "chip", r.type)); Object.entries(r.data).forEach(([k, v]) => b.dataset[k] = v); out.appendChild(b); });
}
function showFilters(on) { $("sfWrap").hidden = !on && !searchActive(); }

// ---------- Export / download / print (premium) ----------
const safeName = s => String(s || "Untitled").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "").trim().slice(0, 80) || "Untitled";
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function makeZip(entries) {   // "stored" ZIP (no compression), UTF-8 names; opens in Windows, macOS, Android, iOS
  const enc = new TextEncoder(), chunks = [], central = [], now = new Date(); let off = 0;
  const dosT = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dosD = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const e of entries) {
    const name = enc.encode(e.name), data = e.data, crc = crc32(data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dosT, true); h.setUint16(12, dosD, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    chunks.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dosT, true); c.setUint16(14, dosD, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name); off += 30 + name.length + data.length;
  }
  let csz = 0; for (const x of central) csz += x.length;
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, csz, true); end.setUint32(16, off, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: "application/zip" });
}
function openExport(subjectId) {
  if (BOOKSTATE !== "ready") { toast("Open your notebook first."); return; } if (needPro("Downloading a subject or a selection")) return;
  const box = $("exList"); box.textContent = ""; const groups = [...BOOK.subjects.map(s => [s.id, s.name, s.color]), ["", "No subject", "var(--muted)"]];
  groups.forEach(([sid, name, color]) => {
    const pages = BOOK.pages.filter(p => p.subjectId === sid), lessons = BOOK.lessons.filter(l => l.subjectId === sid && l.title); if (!pages.length && !lessons.length) return;
    const g = mkEl("div", "exgroup"), h = mkEl("label", "exhead"), cb = document.createElement("input"); cb.type = "checkbox"; cb.dataset.act = "exToggleSub"; cb.dataset.sid = sid; cb.checked = subjectId != null && subjectId === sid;
    const d = mkEl("span", "dot"); d.style.background = color; h.append(cb, d, mkEl("b", "", name)); g.appendChild(h);
    const item = (kind, o, label) => { const l = mkEl("label", "exitem"), i = document.createElement("input"); i.type = "checkbox"; i.className = "exItem"; i.value = kind + ":" + o.id; i.dataset.sid = sid; i.checked = subjectId != null && subjectId === sid; l.append(i, mkEl("span", "", label), mkEl("small", "muted", o.files.length ? o.files.length + " file" + (o.files.length === 1 ? "" : "s") : "")); g.appendChild(l); };
    pages.forEach(p => item("page", p, "Note: " + (p.title || "Untitled"))); lessons.forEach(l => item("lesson", l, "Lesson: " + l.title)); box.appendChild(g);
  });
  if (!box.children.length) { toast("There is nothing to export yet."); return; }
  $("exMsg").textContent = ""; exSummary(); showM("exportM", true);
}
const exSelected = () => [...$("exList").querySelectorAll("input.exItem:checked")].map(i => { const [k, id] = i.value.split(":"); return { k, o: (k === "lesson" ? BOOK.lessons : BOOK.pages).find(x => x.id === id) }; }).filter(x => x.o);
function exSummary() { const s = exSelected(), files = s.reduce((a, x) => a + x.o.files.length, 0), bytes = s.reduce((a, x) => a + x.o.files.reduce((b, f) => b + f.size, 0), 0); $("exSummary").textContent = s.length ? s.length + " item" + (s.length === 1 ? "" : "s") + ", " + files + " file" + (files === 1 ? "" : "s") + " (" + fmtSize(bytes) + ")" : "Nothing selected yet."; $("exPrint").disabled = $("exZip").disabled = !s.length; }
function exPrint() {
  const s = exSelected(); if (!s.length) return; showM("exportM", false);
  printSheet(a => {
    a.append(mkEl("h1", "", "RemDesk export"), mkEl("div", "pa-meta", (ME && ME.name ? ME.name + " · " : "") + dt(Date.now()) + " · " + s.length + " item(s)"));
    s.sort((x, y) => subName(x.o).localeCompare(subName(y.o)) || x.o.created - y.o.created).forEach(({ k, o }) => {
      const sec = mkEl("div", "pa-page"); sec.append(mkEl("h2", "", (k === "lesson" ? "Lesson: " : "") + (o.title || "Untitled")), mkEl("div", "pa-meta", subName(o) + " · updated " + dt(o.updated)), (k !== "lesson" && typeof hlBody === "function") ? hlBody(o) : mkEl("div", "pa-body", k === "lesson" ? (o.description || "") : o.text));
      if (o.files.length) sec.append(mkEl("div", "pa-meta", "Files: " + o.files.map(f => f.name).join(", ")));
      if (k === "lesson") { const rel = o.noteIds.map(id => BOOK.pages.find(p => p.id === id)).filter(Boolean); if (rel.length) sec.append(mkEl("div", "pa-meta", "Related notes: " + rel.map(p => p.title || "Untitled").join(", "))); }
      a.appendChild(sec);
    });
  });
}
async function fileBytes(f) { const b = await st().get(f); if (!b) return null; return new Uint8Array(await (b.arrayBuffer ? b.arrayBuffer() : new Response(b).arrayBuffer())); }
async function exZip() {
  const s = exSelected(); if (!s.length) return; const total = s.reduce((a, x) => a + x.o.files.reduce((b, f) => b + f.size, 0), 0);
  if (total > 200 * 1048576) { $("exMsg").textContent = "That is over 200 MB. Select fewer items so your browser can build the ZIP."; return; }
  $("exMsg").textContent = "Collecting your files from " + where() + "…"; $("exZip").disabled = true;
  const enc = new TextEncoder(), entries = [], used = new Set(), missing = [];
  const uniq = path => { let p = path, i = 2; while (used.has(p.toLowerCase())) { p = path.replace(/(\.[^./]*)?$/, m => " (" + i + ")" + m); i++; } used.add(p.toLowerCase()); return p; };
  try {
    for (const { k, o } of s) {
      const sub = safeName(subName(o)), title = safeName(o.title || "Untitled");
      if (k === "page") entries.push({ name: uniq("Notes/" + sub + "/" + title + ".txt"), data: enc.encode((o.title || "Untitled") + "\r\n" + subName(o) + " · updated " + dt(o.updated) + "\r\n\r\n" + o.text) });
      else { const rel = o.noteIds.map(id => BOOK.pages.find(p => p.id === id)).filter(Boolean).map(p => p.title || "Untitled"); entries.push({ name: uniq("Lessons/" + sub + "/" + title + "/About this lesson.txt"), data: enc.encode(o.title + "\r\n" + subName(o) + "\r\n\r\n" + (o.description || "") + (rel.length ? "\r\n\r\nRelated notes: " + rel.join(", ") : "")) }); }
      for (const f of o.files) {
        const data = await fileBytes(f).catch(() => null);
        if (!data) { missing.push(f.name + " (" + (k === "lesson" ? "lesson" : "note") + ": " + (o.title || "Untitled") + ")"); continue; }
        entries.push({ name: uniq((k === "lesson" ? "Lessons/" + sub + "/" + title + "/" : "Attachments/" + sub + "/" + title + "/") + safeName(f.name)), data });
      }
    }
    entries.unshift({ name: "README.txt", data: enc.encode("RemDesk export\r\nStudent: " + (ME ? ME.name : "") + "\r\nDate: " + new Date().toLocaleString() + "\r\nItems: " + s.length + "\r\nStored in: " + where() + "\r\n\r\nNotes/ holds your notes as text. Lessons/ and Attachments/ hold your files.\r\nThis ZIP was built in your browser from your own storage; RemDesk's servers never saw it.\r\n") });
    if (missing.length) entries.push({ name: "MISSING FILES.txt", data: enc.encode("These files could not be read from " + where() + " and are not in this ZIP:\r\n\r\n" + missing.join("\r\n")) });
    saveBlob(makeZip(entries), "remdesk-export-" + new Date().toISOString().slice(0, 10) + ".zip");
    $("exMsg").textContent = missing.length ? "Downloaded, but " + missing.length + " file(s) could not be read. See MISSING FILES.txt in the ZIP." : "Downloaded.";
  } catch (e) { $("exMsg").textContent = "Could not build the ZIP: " + e.message; }
  $("exZip").disabled = false;
}

// ---------- admin: students and plans (pilot, until payments exist) ----------
let ADM_USERS = { next: 0 };
async function admUsers(more) {
  const box = $("admUserList"); if (!more) { box.textContent = "Loading…"; ADM_USERS = { next: 0 }; }
  const q = $("admUserQ").value.trim(), st = ($("admUserStatus") || {}).value || "";
  try {
    const d = await api("/api/admin/users?q=" + encodeURIComponent(q) + (st ? "&status=" + st : "") + (more && ADM_USERS.next ? "&before=" + ADM_USERS.next : "")); if (!more) box.textContent = "";
    if (!d.users.length && !more) { box.appendChild(mkEl("p", "muted", "No students found.")); $("admUserMore").hidden = true; return; }
    d.users.forEach(u => box.appendChild(admUserRow(u))); ADM_USERS.next = d.next; $("admUserMore").hidden = !d.more;
  } catch (e) { box.textContent = e.message; }
}
async function admPlan(id, plan) { try { await api("/api/admin/users/" + id + "/plan", { method: "POST", body: JSON.stringify({ plan, days: 30 }) }); toast(plan === "premium" ? "Premium granted for 30 days." : "Set to free. Their notebook is untouched."); const d = await api("/api/admin/users/" + id); admReplaceRow(d.user, false); admStats(); } catch (e) { toast(e.message); } }

// ---------- wiring ----------
function wireP2() {
  const on = (id, ev, fn) => { const e = $(id); if (e) e.addEventListener(ev, fn); };
  on("lessonSearch", "input", renderMyLessons); on("lessonSubject", "change", renderMyLessons);
  ["attSearch", "attType", "attSubject"].forEach(id => on(id, id === "attSearch" ? "input" : "change", renderAttachments));
  on("lsTitle", "input", lessonInput); on("lsDesc", "input", lessonInput); on("lsSubject", "change", lessonInput); on("lsAttach", "change", e => lessonFilesChosen([...e.target.files]));
  on("exList", "change", exSummary); on("sfSub", "change", e => { SF.sub = e.target.value; runSearch(); }); on("sfDays", "change", e => { SF.days = +e.target.value || 0; runSearch(); });
  on("evKind", "change", () => {});
  const k = $("evKind"); if (k && !k.options.length) Object.entries(KINDS).forEach(([v, [t]]) => { const o = mkEl("option", "", t); o.value = v; k.appendChild(o); });
  const r = $("evRemind"); if (r && !r.options.length) REMINDERS.forEach(([v, t]) => { const o = mkEl("option", "", t); o.value = String(v); r.appendChild(o); });
  const w = $("sfWrap"), ds = $("dashSearch");
  if (ds) { ds.addEventListener("focus", () => showFilters(true)); }
  if (w) w.parentElement.addEventListener("focusout", ev => { setTimeout(() => { if (!w.parentElement.contains(document.activeElement)) showFilters(false); }, 120); });
  setInterval(() => { if (typeof updateBell === "function") updateBell(); }, 60000);
}

const RD2_ACT = {
  newLesson: () => openLessonEditor(null), openLesson: el => { showM("noticeM", false); openLessonEditor(el.dataset.id); }, closeLesson,
  lsPick: () => $("lsAttach").click(), lsOpenFile: el => { const l = curLesson(); if (l) openStoredFile(l.files.find(f => f.id === el.dataset.id)); },
  lsFav: el => { const l = curLesson(), f = l && l.files.find(x => x.id === el.dataset.id); if (f) { f.fav = !f.fav; markDirty(); paintLesson(); } },
  lsDelFile: async el => { const l = curLesson(), f = l && l.files.find(x => x.id === el.dataset.id); if (f) { await removeStoredFile(l, "lesson", f); paintLesson(); } },
  lsLink: () => { const l = curLesson(), v = $("lsLinkSel").value; if (l && v && !l.noteIds.includes(v)) { l.noteIds.push(v); l.updated = Date.now(); markDirty(); paintLesson(); } },
  lsUnlink: el => { const l = curLesson(); if (l) { l.noteIds = l.noteIds.filter(i => i !== el.dataset.id); markDirty(); paintLesson(); } },
  lsOpenNote: el => { const id = el.dataset.id; closeLesson(); openPage(id); },
  lsNewNote: () => { const l = curLesson(); if (!l) return; if (!l.title.trim()) { $("lsMsg").textContent = "Give the lesson a title first."; return; } const p = newPageObj("Notes: " + l.title); p.subjectId = l.subjectId; p.opened = Date.now(); BOOK.pages.push(p); l.noteIds.push(p.id); l.updated = Date.now(); markDirty(); closeLesson(); openPage(p.id); },
  lessonPin: el => { const l = BOOK.lessons.find(x => x.id === el.dataset.id); if (l) { l.pinned = !l.pinned; l.updated = Date.now(); markDirty(); renderAll(); } },
  lessonFav: el => { const l = BOOK.lessons.find(x => x.id === el.dataset.id); if (l) { l.fav = !l.fav; markDirty(); renderAll(); } },
  lessonDel: el => lessonDelete(el.dataset.id),
  attOpen: el => { const { f } = findFile(el.dataset.ot, el.dataset.oid, el.dataset.id); openStoredFile(f); },
  attFav: el => { const { f } = findFile(el.dataset.ot, el.dataset.oid, el.dataset.id); if (f) { f.fav = !f.fav; markDirty(); renderAll(); } },
  attDel: async el => { const { o, f } = findFile(el.dataset.ot, el.dataset.oid, el.dataset.id); if (f) await removeStoredFile(o, el.dataset.ot, f); },
  unfavFile: el => RD2_ACT.attFav(el),
  calPrev: () => { CAL.m--; if (CAL.m < 0) { CAL.m = 11; CAL.y--; } renderCalendar(); }, calNext: () => { CAL.m++; if (CAL.m > 11) { CAL.m = 0; CAL.y++; } renderCalendar(); },
  calToday: () => { const n = new Date(); CAL = { y: n.getFullYear(), m: n.getMonth() }; renderCalendar(); },
  calAdd: el => openEventEditor(null, el.dataset.date), calAddToday: () => openEventEditor(null), calEdit: el => { showM("noticeM", false); openEventEditor(el.dataset.id); }, calSave: saveEvent, calDel: deleteEvent,
  toggleDone: el => toggleDone(el.dataset.id), goCalendar: () => goPage("calendar"), goLessons: () => goPage("lessons"),
  trashRestore: el => restoreTrash(el.dataset.id), trashForever: el => deleteForever(el.dataset.id),
  subjLessons: el => { $("lessonSubject").value = el.dataset.id; goPage("lessons"); renderMyLessons(); }, subjExport: el => openExport(el.dataset.id), exportOpen: () => openExport(null),
  exToggleSub: el => { $("exList").querySelectorAll('input.exItem[data-sid="' + el.dataset.sid + '"]').forEach(i => i.checked = el.checked); exSummary(); }, exPrint, exZip,
  exAll: () => { const all = [...$("exList").querySelectorAll("input")], on = !all.every(i => i.checked); all.forEach(i => i.checked = on); exSummary(); },
  sfType: el => { SF.type = SF.type === el.dataset.id ? "" : el.dataset.id; runSearch(); }, sfFav: () => { SF.fav = !SF.fav; runSearch(); }, sfClear: () => { SF = { type: "", sub: "", days: 0, fav: false }; $("dashSearch").value = ""; $("sfSub").value = ""; $("sfDays").value = "0"; runSearch(); },
  admUsers: () => admUsers(false), admPlan: el => admPlan(el.dataset.id, el.dataset.plan),
};

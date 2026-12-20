/* RemDesk data safety: automatic restore points, recovery, page history, cross-device sync (Google Drive), storage monitor,
   offline copy, and optional passphrase encryption.
   PRIVACY RULES (do not relax):
   * Nothing here ever goes to RemDesk's servers. Restore points and the offline copy live in this browser (IndexedDB, one database per
     account). For a Google Drive notebook they are kept ONLY if the student turns on "safety copies on this device".
   * Encryption is AES-256-GCM with a key made from the student's passphrase (PBKDF2-SHA-256, 310,000 rounds). The passphrase and key
     exist only in this tab's memory. Nobody, including RemDesk, can recover a notebook whose passphrase is forgotten. */

const SAF = { seen: "", offline: false, pending: false, hasCache: false, chain: Promise.resolve(), lastSync: 0, lastEdit: 0, revGate: new Map(), enabling: false, plainFiles: false, reloadDirty: false, warn: "", usage: null };
const VT = { key: null, salt: "", iter: 310000 };   // the vault: key in memory only
const SF_MAGIC = [82, 68, 69, 78, 67, 49];            // "RDENC1" at the start of an encrypted attachment

// ---------- small helpers ----------
const sfB64 = u => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
const sfUnB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const sfTxt = new TextEncoder(), sfDec = new TextDecoder();
const sfFmt = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GB" : n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
const sfWhen = t => new Date(t).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" });
const sfLocalOK = () => !!(META && (META.store === "device" || META.localCopy));
const sfClone = o => JSON.parse(JSON.stringify(o));
const sfKvGet = k => idbDo("kv", "readonly", s => s.get(k));
const sfKvSet = (k, v) => idbDo("kv", "readwrite", s => s.put(v, k));
const sfKvDel = k => idbDo("kv", "readwrite", s => s.delete(k));

// ---------- encryption ----------
async function sfDerive(pass, salt, iter) {
  const km = await crypto.subtle.importKey("raw", sfTxt.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, km, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function sfSealObj(obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, VT.key, sfTxt.encode(JSON.stringify(obj))));
  return { rdenc: 1, v: 1, iter: VT.iter, salt: VT.salt, iv: sfB64(iv), data: sfB64(ct) };
}
const sfOpenWith = async (key, env) => JSON.parse(sfDec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: sfUnB64(env.iv) }, key, sfUnB64(env.data))));
const sfLocked = msg => { const e = new Error(msg || "Your notebook is encrypted. Type your passphrase to open it."); e.code = "locked"; return e; };
async function sfOpenEnv(env, why) {
  if (VT.key && VT.salt === env.salt) { try { return await sfOpenWith(VT.key, env); } catch (e) { throw new Error("This data could not be decrypted."); } }
  let note = "";
  for (let i = 0; i < 5; i++) {
    const pass = await sfAsk(why, note); if (pass == null) throw sfLocked();
    try {
      const key = await sfDerive(pass, sfUnB64(env.salt), env.iter || 310000), obj = await sfOpenWith(key, env);
      if (!VT.key) { VT.key = key; VT.salt = env.salt; VT.iter = env.iter || 310000; }
      return obj;
    } catch (e) { note = "That passphrase did not work. Try again."; }
  }
  throw sfLocked("Too many wrong passphrases. Try again later.");
}
async function sfSeal(book) { return VT.key ? sfSealObj(book) : book; }
async function sfOpen(v, fromSync) {
  if (v && v.rdenc) return sfOpenEnv(v, "Your notebook is encrypted. Type your passphrase to open it.");
  if (v && fromSync && VT.key && !SAF.enabling) VT.key = null;   // encryption was turned off on another device
  return v;
}
async function sfSealFile(blob) {
  if (!VT.key || SAF.plainFiles) return { blob, extra: {} };
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, VT.key, await blob.arrayBuffer()));
  return { blob: new Blob([new Uint8Array(SF_MAGIC), iv, ct], { type: "application/octet-stream" }), extra: { enc: 1 } };
}
async function sfOpenFile(blob, f) {
  if (!blob || !blob.slice) return blob;
  const head = new Uint8Array(await blob.slice(0, 6).arrayBuffer());
  if (!SF_MAGIC.every((b, i) => head[i] === b)) return blob;
  if (!VT.key) throw new Error("Unlock your notebook first.");
  const buf = new Uint8Array(await blob.arrayBuffer());
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(6, 18) }, VT.key, buf.slice(18));
  return new Blob([pt], { type: (f && f.type) || "application/octet-stream" });
}
async function sfExportWrap(data) {   // used by "Download a backup file": no page history inside, and encrypted when encryption is on
  data.pages = data.pages.map(p => { const { rev, ...r } = p; return r; });
  return VT.key ? sfSealObj(data) : data;
}

// passphrase prompt (a modal; resolves with the text, or null when cancelled)
let sfAskRes = null;
function sfAsk(why, note) {
  return new Promise(res => {
    if (sfAskRes) sfAskRes(null);
    sfAskRes = res; $("sfUnlockWhy").textContent = why || ""; $("sfUnlockMsg").textContent = note || ""; $("sfUnlockPass").value = "";
    showM("unlockM", true); setTimeout(() => $("sfUnlockPass").focus(), 50);
  });
}
function sfUnlockGo() { const v = $("sfUnlockPass").value; if (!v) return; showM("unlockM", false); const r = sfAskRes; sfAskRes = null; if (r) r(v); }
function sfUnlockCancel() { showM("unlockM", false); const r = sfAskRes; sfAskRes = null; if (r) r(null); }
function sfUnlock() { if (BOOKSTATE === "locked" || BOOKSTATE === "choose") loadBookNow(); }

// ---------- page history ----------
const sfNormRev = a => Array.isArray(a) ? a.filter(r => r && typeof r.text === "string").slice(-15).map(r => ({ t: +r.t || Date.now(), title: String(r.title || "").slice(0, 200), text: r.text.slice(0, 300000), note: r.note ? String(r.note).slice(0, 40) : undefined })) : [];
function sfNormBook(b) { b.gone = (Array.isArray(b.gone) ? b.gone : []).filter(g => g && g.id && +g.at).map(g => ({ id: String(g.id), at: +g.at })).slice(-500); }
const sfRevMax = p => (p.text || "").length > 60000 ? 5 : 15;
function sfPushRev(p, rec) {
  p.rev = Array.isArray(p.rev) ? p.rev : [];
  const last = p.rev[p.rev.length - 1];
  if (last && last.text === rec.text && last.title === rec.title) return;
  if ((rec.text || "").length > 300000) return;
  p.rev.push(rec); if (p.rev.length > sfRevMax(p)) p.rev.splice(0, p.rev.length - sfRevMax(p));
}
// called after every edit of the open page: keeps the state the page was in BEFORE the edit, at most once every 5 minutes
function sfRev(p, oldText, oldTitle, oldUpd) {
  SAF.lastEdit = Date.now();
  if (p.text === oldText && p.title === oldTitle) return;
  const now = Date.now(); if (now - (SAF.revGate.get(p.id) || 0) < 300000) return;
  SAF.revGate.set(p.id, now); if (!oldText && !oldTitle) return;
  sfPushRev(p, { t: oldUpd || now, title: oldTitle, text: oldText });
}
function sfHistory() { const p = curPage(); if (!p) return; sfRenderHist(p); showM("historyM", true); }
function sfRenderHist(p) {
  const box = $("sfHistList"); box.textContent = "";
  $("sfHistSub").textContent = "“" + (p.title || "Untitled") + "”. Versions are kept every few minutes while you write (the last " + sfRevMax(p) + "). Restoring one saves your current text as a version first, so you can undo it.";
  const revs = (p.rev || []).map((r, i) => ({ r, i })).reverse();
  if (!revs.length) { box.appendChild(mkEl("p", "muted", "No earlier versions yet. They appear as you edit this page.")); return; }
  revs.forEach(({ r, i }) => {
    const row = mkEl("div", "sfrow"), words = (r.text.trim() ? r.text.trim().split(/\s+/).length : 0);
    const info = mkEl("div", "sfinfo"); info.append(mkEl("b", "", sfWhen(r.t) + (r.note ? " · " + r.note : "")), mkEl("div", "muted", (r.title || "Untitled") + " · " + words + " words"), mkEl("div", "sfprev", r.text.slice(0, 140).replace(/\s+/g, " ")));
    const b = mkEl("button", "btn small secondary", "Restore"); b.dataset.act = "sfRestoreRev"; b.dataset.i = i; row.append(info, b); box.appendChild(row);
  });
}
function sfRestoreRev(el) {
  const p = curPage(), r = p && (p.rev || [])[+el.dataset.i]; if (!r) return;
  if (!confirm("Restore the version from " + sfWhen(r.t) + "? Your current text is kept as a version first.")) return;
  sfPushRev(p, { t: Date.now(), title: p.title, text: p.text, note: "Before restore" });
  const old = p.text; p.title = r.title; p.text = r.text; if (typeof hlOnEdit === "function") hlOnEdit(p, old);
  p.updated = Date.now(); markDirty(); renderNotesPanel(); showM("historyM", false); toast("Version restored.");
}

// ---------- restore points (automatic + manual) ----------
const sfHasContent = () => !!(BOOK && (BOOK.pages.length > 1 || BOOK.pages.some(p => p.text || p.files.length || (p.title && p.title !== "My first page")) || BOOK.lessons.length || BOOK.events.length));

async function sfSnaps() {
  try { return (await sfKvGet("sf:snaps")) || []; }
  catch (e) { return []; }
}

async function sfSnap(kind) {
  if (!BOOK || !sfLocalOK()) return null;

  const raw = sfClone(BOOK);
  const list = await sfSnaps();

  list.push({
    id: uid(),
    at: Date.now(),
    kind,
    pages: raw.pages.length,
    bytes: JSON.stringify(raw).length,
    data: VT.key ? await sfSealObj(raw) : raw
  });

  const autos = list.filter(s => s.kind === "auto").slice(-7);
  const others = list.filter(s => s.kind !== "auto").slice(-6);

  await sfKvSet("sf:snaps", [...autos, ...others].sort((a, b) => a.at - b.at));

  META.lastSnap = Date.now();
  writeMeta();
  return true;
}

async function sfMaybeSnap() {
  if (!sfLocalOK() || !BOOK || !sfHasContent() || Date.now() - (META.lastSnap || 0) < 864e5) return;

  try {
    await sfSnap("auto");
  } catch (e) {
    // Keep the previous timestamp so a later save can retry.
  }
}

async function sfSnapNow() {
  const m = $("sfSnapMsg");

  if (!sfLocalOK()) {
    m.textContent = "Turn on safety copies first.";
    return;
  }

  try {
    await sfSnap("manual");
    m.textContent = "Restore point saved on this device.";
    sfRender();
  } catch (e) {
    m.textContent = "Could not save a restore point: " + e.message;
  }
}

async function sfRestoreSnap(el) {
  const m = $("sfSnapMsg"), s = (await sfSnaps()).find(x => x.id === el.dataset.id);
  if (!s) return;

  if (!confirm("Restore your notebook to how it was on " + sfWhen(s.at) + "? Your current notebook is saved as a restore point first, so you can undo this.")) return;

  try {
    let data = s.data;
    if (data && data.rdenc) data = await sfOpenEnv(data, "This restore point is encrypted. Type the passphrase it was made with.");

    const book = normalizeBook(sfClone(data));
    if (!book) throw new Error("This restore point is damaged.");

    await sfSnap("before-restore");

    const now = Date.now(), keep = new Set(book.pages.map(p => p.id));
    BOOK.pages.forEach(p => { if (!keep.has(p.id)) sfGone(p.id, BOOK); });

    book.gone = (BOOK.gone || []).filter(g => !keep.has(g.id));
    book.pages.forEach(p => { p.updated = now; });
    book.cur = book.pages.some(p => p.id === BOOK.cur) ? BOOK.cur : (book.pages[0] && book.pages[0].id) || "";

    BOOK = book;
    BOOK.updated = now;
    applyBook();
    markDirty();

    m.textContent = "Restored. Files you deleted after that date cannot come back.";
    sfRender();
  } catch (e) {
    m.textContent = e.code === "locked" ? e.message : "Could not restore: " + e.message;
  }
}

async function sfDelSnap(el) {
  try {
    await sfKvSet("sf:snaps", (await sfSnaps()).filter(s => s.id !== el.dataset.id));
  } catch (e) {
    // Ignore deletion errors.
  }
  sfRender();
}

function sfGone(id, book) {
  const b = book || BOOK;
  if (!b) return;
  b.gone = (b.gone || []).filter(g => g.id !== id);
  b.gone.push({ id, at: Date.now() });
}

async function sfToggleLocal() {
  const on = $("sfLocalChk").checked, m = $("sfSnapMsg");

  if (on) {
    META.localCopy = true;
    writeMeta();

    try {
      await sfSnap("auto");
      await sfCacheWrite(BOOK, false);
      SAF.hasCache = true;
      m.textContent = "Safety copies are on.";
    } catch (e) {
      m.textContent = "Could not save on this device: " + e.message;
    }
  } else {
    if (!confirm("Delete the restore points and the offline copy kept on this device? Your notebook in Google Drive is not touched.")) {
      $("sfLocalChk").checked = true;
      return;
    }

    META.localCopy = false;
    writeMeta();

    try {
      await sfKvDel("sf:snaps");
      await sfKvDel("sf:cache");
    } catch (e) {
      // Ignore cleanup errors.
    }

    SAF.hasCache = false;
    m.textContent = "Safety copies are off and deleted.";
  }

  sfRender();
  sfBanner();
}
// ---------- offline copy (Google Drive notebooks) ----------
async function sfCacheWrite(book, pending) {
  if (!META || META.store !== "drive" || !META.localCopy || !book) return;
  await sfKvSet("sf:cache", { at: Date.now(), pending: !!pending, data: VT.key ? await sfSealObj(book) : sfClone(book) });
}
const sfCacheRead = async () => { try { return (await sfKvGet("sf:cache")) || null; } catch (e) { return null; } };
async function sfPendingMerge() {   // opening the real Drive copy while offline edits are still waiting: merge them in, never drop them
  if (!META || META.store !== "drive" || !sfLocalOK()) return;
  const c = await sfCacheRead(); if (!c || !c.pending || !c.data) return;
  try { const d = c.data.rdenc ? await sfOpenEnv(c.data, "Your offline changes are encrypted. Type your passphrase to merge them.") : c.data, mine = normalizeBook(sfClone(d)); if (mine) { sfMerge(BOOK, mine); SAF.reloadDirty = true; } } catch (e) { if (e.code === "locked") throw e; }
}
async function sfOpenOffline() {
  const c = await sfCacheRead(); if (!c || !c.data) return false;
  BOOKSTATE = "loading"; renderAll();
  try {
    const d = c.data.rdenc ? await sfOpenEnv(c.data, "Your offline copy is encrypted. Type your passphrase to open it.") : c.data, b = normalizeBook(sfClone(d)); if (!b) return false;
    BOOK = b; SAF.offline = true; SAF.pending = !!c.pending; applyBook();
    setSaveStatus("Offline copy opened (" + sfWhen(c.at) + "). Changes save on this device; reconnect to upload them."); sfBanner(); return true;
  } catch (e) { BOOK = null; BOOKERR = e.message; BOOKSTATE = "locked"; renderAll(); return true; }
}
async function sfOfflineFallback(e) {
  if (!META || META.store !== "drive" || !sfLocalOK()) return false;
  const net = !navigator.onLine || e instanceof TypeError || /connection|network|fetch/i.test(e && e.message || "");
  return net && SAF.hasCache ? sfOpenOffline() : false;
}
async function sfGoOnline() {
  await gInit(); SAF.seen = ""; SAF.offline = false; DIRTY = true; await flushSave();
  if (!DIRTY) { toast("Back online. Your changes were uploaded."); } sfBanner(); sfRender();
}
function sfBanner() {
  const b = $("sfBanner"); if (!b) return; b.textContent = "";
  let t = "", act = "";
  if (ME && META) {
    if (!navigator.onLine) t = META.store === "device" ? "You are offline. Your notebook still works and saves on this device." : SAF.offline ? "You are offline. Working from your offline copy; changes upload when you reconnect." : sfLocalOK() ? "You are offline. Changes are kept on this device until you are back online." : "You are offline. Google Drive cannot be reached, so changes cannot be saved yet.";
    else if (SAF.offline) { t = "You are back online. Reconnect to upload what you changed offline."; act = "reconnect"; }
  }
  b.append(t); if (act) { const bt = mkEl("button", "btn small", "Reconnect"); bt.dataset.act = act; b.append(" ", bt); }
  b.hidden = !t;
}
// a person who was already signed in can open the app offline: their account name is remembered in this browser
function sfRememberUser(u) { try { localStorage.setItem("remdesk:lastUser", JSON.stringify({ id: u.id, name: u.name || "", email: u.email || "", role: "student", plan: u.plan || "" })); } catch (e) { /* ignore */ } }
function sfOfflineUser() { try { const u = JSON.parse(localStorage.getItem("remdesk:lastUser") || "null"); return u && u.id ? u : null; } catch (e) { return null; } }

// ---------- saving hooks (called from flushSave in app.js) ----------
async function sfBeforeSave() {
  if (SAF.offline) { await sfCacheWrite(BOOK, true); SAF.pending = true; setSaveStatus("Saved on this device (offline) · " + stamp() + ". Reconnect to upload."); sfBanner(); return true; }
  if (META && META.store === "drive") await sfCheck(true);
  return false;
}
function sfAfterSave() {
  SAF.lastSync = Date.now(); SAF.pending = false;
  try { if (META && META.store === "drive" && META.localCopy) sfCacheWrite(BOOK, false).then(() => { SAF.hasCache = true; }).catch(() => {}); sfMaybeSnap(); sfBanner(); } catch (e) { /* ignore */ }
}
async function sfSaveFailed(e) {
  if (!META || META.store !== "drive" || !sfLocalOK()) return false;
  if (!(!navigator.onLine || e instanceof TypeError || /Failed to fetch|NetworkError|Load failed/i.test(e.message || ""))) return false;
  try { await sfCacheWrite(BOOK, true); SAF.pending = true; SAF.hasCache = true; } catch (x) { return false; }
  keepDraft(); setSaveStatus("⚠ Unable to save: you are offline. Your changes are kept on this device and upload when you are back online (you may need to reconnect)."); sfBanner(); return true;
}
function sfAfterLoad() {
  try { if (typeof stAfterLoad === "function") stAfterLoad(); if (typeof lfRefresh === "function") lfRefresh(); SAF.lastSync = Date.now(); sfMaybeSnap(); sfRefreshUsage(); sfBanner(); if (SAF.reloadDirty) { SAF.reloadDirty = false; markDirty(); } } catch (e) { /* ignore */ }
}
function sfReset() { if (typeof lfRefresh === "function") setTimeout(lfRefresh, 0); VT.key = null; VT.salt = ""; SAF.seen = ""; SAF.offline = false; SAF.pending = false; SAF.hasCache = false; SAF.lastSync = 0; SAF.revGate.clear(); SAF.warn = ""; SAF.usage = null; sfBanner(); }

// ---------- cross-device sync (Google Drive) ----------
async function sfRemoteMod() { if (!GD.bookId) return ""; return ((await (await gf(GAPI + "/" + GD.bookId + "?fields=modifiedTime")).json()).modifiedTime) || ""; }
// Merge rules: pages are merged one by one (the most recently edited copy wins, the other copy is kept in Page history);
// a page deleted on one device stays deleted; subjects, lessons, calendar, grades, exam results and profile follow whichever copy is newer.
function sfMerge(L, R, protectId) {
  const out = { changed: false, needsSave: false, ids: [] }, now = Date.now(), gone = new Map();
  [...(L.gone || []), ...(R.gone || [])].forEach(g => { if (g && g.id) gone.set(g.id, Math.max(gone.get(g.id) || 0, +g.at || 0)); });
  L.gone = [...gone].map(([id, at]) => ({ id, at })).filter(g => now - g.at < 60 * 864e5);
  const dead = p => { const g = gone.get(p.id); return !!g && g >= (p.updated || 0); };
  const n0 = L.pages.length; L.pages = L.pages.filter(p => !dead(p)); if (L.pages.length !== n0) out.changed = true;
  const lmap = new Map(L.pages.map(p => [p.id, p])), rids = new Set();
  for (const r of R.pages) {
    rids.add(r.id); if (dead(r)) continue;
    const l = lmap.get(r.id);
    if (!l) { L.pages.push(r); out.changed = true; out.ids.push(r.id); continue; }
    if ((r.updated || 0) === (l.updated || 0)) continue;
    const differs = l.text !== r.text || l.title !== r.title;
    if ((r.updated || 0) > (l.updated || 0) && r.id !== protectId) {
      if (differs) sfPushRev(l, { t: l.updated || now, title: l.title, text: l.text, note: "Before sync" });
      const revs = [...(l.rev || []), ...(r.rev || [])].sort((a, b) => a.t - b.t).filter((x, i, a) => !i || x.t !== a[i - 1].t || x.text !== a[i - 1].text).slice(-15);
      Object.assign(l, r, { rev: revs }); out.changed = true; out.ids.push(r.id);
    } else { if (differs) sfPushRev(l, { t: r.updated || now, title: r.title, text: r.text, note: "From another device" }); out.needsSave = true; }
  }
  if (L.pages.some(p => !rids.has(p.id))) out.needsSave = true;
  const lu = L.updated || 0, ru = R.updated || 0, cols = ["lessons", "events", "grades", "trash", "mocks"], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (ru > lu) {
    cols.forEach(c => { if (!same(L[c], R[c])) { L[c] = R[c]; out.changed = true; } });
    const have = new Set(R.subjects.map(s => s.id)), subs = [...R.subjects, ...L.subjects.filter(s => !have.has(s.id))]; if (!same(subs, L.subjects)) { L.subjects = subs; out.changed = true; }
    ["stats", "profile"].forEach(k => { if (!same(L[k], R[k])) { Object.keys(L[k]).forEach(x => delete L[k][x]); Object.assign(L[k], R[k]); out.changed = true; } });
  } else if (ru < lu) { if (cols.concat(["subjects", "stats", "profile"]).some(c => !same(L[c], R[c]))) out.needsSave = true; }
  L.updated = Math.max(lu, ru);
  if (!L.pages.length) L.pages.push(newPageObj("My first page"));
  if (!L.pages.some(p => p.id === L.cur)) L.cur = L.pages[0].id;
  return out;
}
function sfRefreshUI() {
  const ae = document.activeElement; let pos = null; try { pos = ae && ae.selectionStart; } catch (e) { /* not a text field */ }
  loadProfile(); stats = BOOK.stats; renderAll();
  if (ae && ae.id && document.body.contains(ae)) { ae.focus(); try { if (pos != null) ae.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } }
}
// one check at a time, queued; `inline` = called from inside a save, so the merged book is saved right after by the caller
function sfCheck(inline) { SAF.chain = SAF.chain.then(() => sfCheckRun(inline)).catch(() => false); return SAF.chain; }
async function sfCheckRun(inline) {
  if (!BOOK || !META || META.store !== "drive" || SAF.offline || !GD.bookId || !gTok || Date.now() > gExp - 60000) return false;
  try {
    const m = await sfRemoteMod(); if (!m || m === SAF.seen) return false;
    const remote = normalizeBook(await sfOpen(await (await gf(GAPI + "/" + GD.bookId + "?alt=media")).json(), true));
    SAF.seen = m; if (!remote) return false;
    const protectId = Date.now() - SAF.lastEdit < 8000 ? BOOK.cur : "", out = sfMerge(BOOK, remote, protectId);
    SAF.lastSync = Date.now();
    if (out.changed) { sfRefreshUI(); if (!inline) toast("Updated with changes from another device."); }
    if (out.needsSave && !inline) { DIRTY = true; clearTimeout(saveT); saveT = setTimeout(flushSave, 300); }
    return out.changed;
  } catch (e) { return false; }
}
async function sfSyncNow() {
  const m = $("sfSyncMsg"); if (!BOOK || META.store !== "drive") return;
  try { m.textContent = "Checking Google Drive…"; await gAuth(true); await flushSave(); SAF.seen = ""; const ch = await sfCheck(false); m.textContent = ch ? "Merged changes from another device." : "Everything is up to date."; sfRender(); } catch (e) { m.textContent = e.message; }
}

// ---------- storage monitor ----------
function sfAllFiles() {
  if (!BOOK) return [];
  const out = []; BOOK.pages.forEach(p => out.push(...(p.files || []))); BOOK.lessons.forEach(l => out.push(...(l.files || [])));
  (BOOK.trash || []).forEach(t => { if (t.type === "file") out.push(t.item); else out.push(...((t.item && t.item.files) || [])); });
  return out;
}
async function sfUsage() {
  const o = {};
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); o.device = { used: e.usage || 0, quota: e.quota || 0 }; } } catch (e) { /* not supported */ }
  try { o.persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (e) { o.persisted = null; }
  if (META && META.store === "drive" && gTok && Date.now() < gExp) { try { const q = ((await (await gf("https://www.googleapis.com/drive/v3/about?fields=storageQuota")).json()).storageQuota) || {}; o.drive = { used: +q.usage || 0, quota: +q.limit || 0 }; } catch (e) { /* not allowed or offline */ } }
  if (BOOK) { const files = sfAllFiles(); o.book = { bytes: JSON.stringify(BOOK).length, pages: BOOK.pages.length, files: files.length, fileBytes: files.reduce((a, f) => a + (+f.size || 0), 0), biggest: files.slice().sort((a, b) => b.size - a.size).slice(0, 3) }; }
  return o;
}
async function sfRefreshUsage() {
  try {
    const u = await sfUsage(); SAF.usage = u; let w = "";
    const dp = u.device && u.device.quota ? u.device.used / u.device.quota : 0, gp = u.drive && u.drive.quota ? u.drive.used / u.drive.quota : 0;
    if (gp >= 0.9) w = "Your Google Drive is " + Math.round(gp * 100) + "% full. Free some space so your notebook can keep saving.";
    else if (dp >= 0.8) w = "This browser's storage for RemDesk is " + Math.round(dp * 100) + "% full. Download a backup and remove large files you no longer need.";
    SAF.warn = w; if (typeof updateBell === "function") updateBell();
  } catch (e) { /* ignore */ }
}
function sfNotices() {
  const n = [];
  if (SAF.warn) n.push({ t: SAF.warn, act: "sfOpenPage", b: "Open" });
  if (SAF.offline) n.push({ t: "You are working from your offline copy. Reconnect to upload your changes.", act: "reconnect", b: "Reconnect" });
  return n;
}
function sfBar(pct) { const b = mkEl("div", "sfbar"), s = mkEl("span"); s.style.width = Math.min(100, Math.max(1, pct)) + "%"; if (pct >= 95) s.className = "bad"; else if (pct >= 80) s.className = "warn"; b.appendChild(s); return b; }
async function sfPersist() {
  try { const ok = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false; toast(ok ? "Your browser will keep RemDesk's data unless you clear it yourself." : "Your browser did not agree. Installing RemDesk as an app often helps."); } catch (e) { toast("This browser cannot do that."); }
  sfRender();
}

// ---------- encryption: turning on and off ----------
async function sfReencryptFiles(msg, toEnc) {
  const files = sfAllFiles().filter(f => toEnc ? !f.enc : !!f.enc); let i = 0, fail = 0;
  for (const f of files) {
    i++; msg.textContent = (toEnc ? "Encrypting" : "Decrypting") + " file " + i + " of " + files.length + "…";
    try {
      const blob = await st().get(f); if (!blob) continue; const old = f.driveId; SAF.plainFiles = !toEnc; let extra;
      try { extra = await st().put(f.id, blob, f.name); } finally { SAF.plainFiles = false; }
      if (toEnc) Object.assign(f, extra); else { delete f.enc; if (extra.driveId) f.driveId = extra.driveId; }
      if (old && extra.driveId && old !== extra.driveId) await st().del({ driveId: old });
    } catch (e) { fail++; }
  }
  if (fail) throw new Error(fail + " file(s) could not be " + (toEnc ? "encrypted" : "decrypted") + ". Check your connection and try again.");
}
async function sfResealLocal(toEnc) {
  try {
    const list = await sfSnaps();
    for (const s of list) {
      if (toEnc && !s.data.rdenc) s.data = await sfSealObj(s.data);
      else if (!toEnc && s.data.rdenc && s.data.salt === VT.salt) s.data = await sfOpenWith(VT.key, s.data);
    }
    await sfKvSet("sf:snaps", list); await sfKvDel("sf:cache");
  } catch (e) { /* restore points that cannot be converted stay as they are */ }
}
async function sfEncOn() {
  const m = $("sfEncMsg"), a = $("sfPw1").value, b = $("sfPw2").value;
  if (!BOOK || BOOKSTATE !== "ready") { m.textContent = "Open your notebook first."; return; }
  if (!(window.crypto && crypto.subtle)) { m.textContent = "This browser cannot encrypt here. Use the RemDesk website over HTTPS."; return; }
  if (a.length < 10) { m.textContent = "Use at least 10 characters. A few random words work well."; return; }
  if (a !== b) { m.textContent = "The two passphrases are different."; return; }
  if (!$("sfEncAck").checked) { m.textContent = "Please tick the box to confirm you understand."; return; }
  $("sfEncGo").disabled = true; SAF.enabling = true; let started = false;
  try {
    m.textContent = "Setting up…"; const salt = crypto.getRandomValues(new Uint8Array(16));
    VT.salt = sfB64(salt); VT.iter = 310000; VT.key = await sfDerive(a, salt, VT.iter);
    markDirty(); await flushSave(); if (DIRTY) throw new Error("Could not save the encrypted notebook, so nothing was changed.");
    started = true; await sfReencryptFiles(m, true); await sfResealLocal(true);
    markDirty(); await flushSave(); $("sfPw1").value = ""; $("sfPw2").value = ""; $("sfEncAck").checked = false; m.textContent = ""; toast("Encryption is on.");
  } catch (e) { if (!started) { VT.key = null; VT.salt = ""; DIRTY = true; flushSave(); } m.textContent = e.message; }
  finally { SAF.enabling = false; $("sfEncGo").disabled = false; sfRender(); }
}
async function sfEncOff() {
  const m = $("sfEncMsg"); if (!VT.key || !BOOK) return;
  if (!confirm("Turn off encryption? Your notebook, files and restore points will be stored without a passphrase again.")) return;
  $("sfEncOff").disabled = true; SAF.enabling = true;
  try {
    await sfReencryptFiles(m, false); await sfResealLocal(false);
    VT.key = null; VT.salt = ""; markDirty(); await flushSave(); m.textContent = ""; toast("Encryption is off.");
  } catch (e) { m.textContent = e.message; }
  finally { SAF.enabling = false; $("sfEncOff").disabled = false; sfRender(); }
}

// ---------- the Data safety page ----------
function sfRow(info, sub, btns) {
  const row = mkEl("div", "sfrow"), i = mkEl("div", "sfinfo"); i.appendChild(mkEl("b", "", info)); if (sub) i.appendChild(mkEl("div", "muted", sub)); row.appendChild(i);
  (btns || []).forEach(([t, act, id]) => { const b = mkEl("button", "btn small secondary", t); b.dataset.act = act; if (id) b.dataset.id = id; row.appendChild(b); }); return row;
}
async function sfRender() {
  const ready = BOOKSTATE === "ready"; $("sfLocked").hidden = ready; $("sfBody").hidden = !ready; if (!ready) return;
  const drive = META.store === "drive", on = !!VT.key;
  // backups and recovery
  $("sfLocalRow").hidden = !drive; $("sfLocalChk").checked = !!META.localCopy;
  $("sfBackupInfo").textContent = sfLocalOK() ? "RemDesk keeps a restore point on this device about once a day (the last 7) and whenever you press Back up now. A restore point holds your pages, subjects, lessons, calendar and grades. Attached files stay where they are." : "Turn on safety copies below to keep restore points on this device. You can always download a backup file.";
  const box = $("sfSnapList"); box.textContent = "";
  if (sfLocalOK()) {
    const list = (await sfSnaps()).slice().reverse(); const lab = { auto: "Automatic", manual: "Made by you", "before-restore": "Before a restore" };
    if (!list.length) box.appendChild(mkEl("p", "muted", "No restore points yet. The first one is made automatically soon, or press Back up now."));
    list.forEach(s => box.appendChild(sfRow(sfWhen(s.at), (lab[s.kind] || "Restore point") + " · " + s.pages + " page(s) · " + sfFmt(s.bytes) + (s.data && s.data.rdenc ? " · encrypted" : ""), [["Restore", "sfRestoreSnap", s.id], ["Delete", "sfDelSnap", s.id]])));
  }
  // sync
  $("sfSyncDrive").hidden = !drive; $("sfSyncDevice").hidden = drive;
  if (!drive) { const l = !!window.REMDESK_DRIVE_LIVE; $("sfSyncDeviceTxt").textContent = l ? "Your notebook is stored only in this browser, so it cannot sync. Move it to Google Drive to use the same notebook on your phone and your computer." : "Syncing across devices is not available yet: it will work through Google Drive once that storage option goes live. Until then your notebook stays on this device, so use the same device every time and download a backup file now and then."; $("sfSyncChoose").hidden = !l; }
  if (drive) $("sfSyncStatus").textContent = SAF.offline ? "Offline copy. Reconnect to sync." : "Last checked " + (SAF.lastSync ? sfWhen(SAF.lastSync) : "not yet") + ". RemDesk checks every minute and whenever you come back to this tab.";
  // offline
  let off = "";
  if (!drive) off = "Your notebook is stored on this device, so it always works offline. The app's screens also open offline after your first visit. Messages, the Community and AI tools need a connection.";
  else if (META.localCopy) { const c = await sfCacheRead(); off = "An offline copy is kept on this device" + (c ? " (saved " + sfWhen(c.at) + ")" : "") + ". With no connection you can still open and edit your notebook; changes upload when you reconnect." + (SAF.pending ? " Some changes are waiting to upload." : ""); }
  else off = "Turn on safety copies above to open and edit your Google Drive notebook without a connection.";
  $("sfOfflineInfo").textContent = off + (navigator.onLine ? "" : " You are offline right now.");
  // encryption
  $("sfEncStatus").textContent = on ? "Encryption is ON. Your notebook, attached files and restore points on this device are encrypted with your passphrase." : "Encryption is off.";
  $("sfEncForm").hidden = on; $("sfEncOffRow").hidden = !on;
  // storage monitor
  const u = await sfUsage(); SAF.usage = u; const s = $("sfStorage"); s.textContent = "";
  const addBar = (label, used, quota) => { const w = mkEl("div", "sfmeter"); w.appendChild(mkEl("b", "", label)); if (quota) { const p = used / quota * 100; w.appendChild(sfBar(p)); w.appendChild(mkEl("div", "muted", sfFmt(used) + " of " + sfFmt(quota) + " (" + Math.round(p) + "%)")); } else w.appendChild(mkEl("div", "muted", sfFmt(used) + " used")); s.appendChild(w); };
  if (u.book) { const w = mkEl("div", "sfmeter"); w.appendChild(mkEl("b", "", "Your notebook")); w.appendChild(mkEl("div", "muted", u.book.pages + " page(s) · notes " + sfFmt(u.book.bytes) + " · " + u.book.files + " attached file(s) " + sfFmt(u.book.fileBytes))); if (u.book.biggest.length) w.appendChild(mkEl("div", "muted", "Largest: " + u.book.biggest.map(f => f.name + " (" + sfFmt(+f.size || 0) + ")").join(", "))); s.appendChild(w); }
  if (u.drive) addBar("Google Drive", u.drive.used, u.drive.quota);
  if (u.device) addBar("This browser (all RemDesk data on this device)", u.device.used, u.device.quota);
  if (u.persisted != null) { const w = mkEl("div", "sfmeter"); w.appendChild(mkEl("div", "muted", u.persisted ? "Your browser has agreed to keep RemDesk's data on this device." : "Your browser may clear RemDesk's data on this device if it runs low on space.")); if (!u.persisted && navigator.storage && navigator.storage.persist) { const b = mkEl("button", "btn small secondary", "Ask the browser to keep it"); b.dataset.act = "sfPersist"; w.appendChild(b); } s.appendChild(w); }
  SAF.warn = ""; sfRefreshUsage();
}

const SF_ACT = {
  sfHistory, sfRestoreRev, sfSnapNow, sfRestoreSnap, sfDelSnap, sfToggleLocal, sfSyncNow, sfPersist, sfEncOn, sfEncOff, sfUnlockGo, sfUnlockCancel, sfUnlock,
  sfOffline: () => sfOpenOffline(), sfOpenPage: () => { closeModals(); goPage("safety"); }
};

// ---------- wiring ----------
try {
  if (typeof document !== "undefined" && document.addEventListener) {
    const tick = () => { try { if (!document.hidden && BOOK && META && META.store === "drive") sfCheck(false); } catch (e) { /* app not ready */ } };
    document.addEventListener("visibilitychange", tick);
    setInterval(tick, 60000);
    window.addEventListener("online", () => { try { sfBanner(); if (DIRTY && !SAF.offline) flushSave(); else tick(); } catch (e) { /* ignore */ } });
    window.addEventListener("offline", () => { try { sfBanner(); } catch (e) { /* ignore */ } });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && sfAskRes) sfUnlockCancel(); if (e.key === "Enter" && e.target && e.target.id === "sfUnlockPass") { e.preventDefault(); sfUnlockGo(); } });
  }
} catch (e) { /* tests */ }


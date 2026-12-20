/* RemDesk Profile & Settings: ten sections (Profile, Account & Security, Appearance, Notebook Preferences, Notifications, Storage & Data,
   Privacy & Community, Subscription & Billing, Accessibility, About). Real settings are wired to what already exists: the profile in your own
   notebook storage and the public profile / message settings on the server, the theme and background colour, storage, plan. Preferences that
   only affect this device (writing size, reminders, accessibility) live in localStorage under "remdesk:prefs" and are never sent anywhere. */
(function () {
  const $ = id => document.getElementById(id);
  const PK = "remdesk:prefs", DEF = { editor: "md", spell: true, start: "dashboard", nBackup: true, nStore: true, nCal: true, text: "md", reduce: false, contrast: false, links: false };
  let P = {}; try { P = JSON.parse(localStorage.getItem(PK) || "{}") || {}; } catch (e) { P = {}; }
  window.stPref = k => (k in P ? P[k] : DEF[k]);
  function applyPrefs() {
    const r = document.documentElement; r.dataset.editor = stPref("editor"); r.dataset.text = stPref("text");
    r.dataset.reduce = stPref("reduce") ? "1" : "0"; r.dataset.contrast = stPref("contrast") ? "1" : "0"; r.dataset.links = stPref("links") ? "1" : "0";
    ["notesText", "notesTitle"].forEach(id => { const e = $(id); if (e) e.spellcheck = !!stPref("spell"); });
  }
  function setPref(k, v) { P[k] = v; try { localStorage.setItem(PK, JSON.stringify(P)); } catch (e) { /* private mode */ } applyPrefs(); if (typeof updateBell === "function") try { updateBell(); } catch (e) { /* app not ready */ } }
  applyPrefs();

  const PANES = [["profile", "Profile", "Your personal information", "user"], ["account", "Account & Security", "Password, email and protection", "shield"], ["appearance", "Appearance", "Themes, colors and interface", "palette"],
    ["notebook", "Notebook Preferences", "Default writing and notebook behavior", "book"], ["notifications", "Notifications", "Manage alerts and reminders", "bell"], ["storage", "Storage & Data", "Backup, storage and exports", "cloud"],
    ["privacy", "Privacy & Community", "Visibility and sharing options", "eye"], ["subscription", "Subscription & Billing", "Premium membership and payments", "card"], ["accessibility", "Accessibility", "Text size, contrast and motion", "access"], ["about", "About RemDesk", "Version, policies and support", "info"]];
  let cur = "profile";
  const ready = () => typeof BOOKSTATE !== "undefined" && BOOKSTATE === "ready" && typeof BOOK !== "undefined" && BOOK;
  const signedIn = () => typeof ME !== "undefined" && !!ME;

  // ---------- the section list ----------
  function buildNav() {
    const nav = $("stNav"); nav.textContent = "";
    PANES.forEach(([id, t, d, ico]) => {
      const b = mkEl("button", "st-tab"); b.type = "button"; b.dataset.pane = id; b.setAttribute("aria-current", String(id === cur));
      const i = mkEl("span", "ico"); i.dataset.ico = ico; const w = mkEl("span", "st-tabt"); w.append(mkEl("b", "", t), mkEl("small", "", d)); b.append(i, w, mkEl("span", "chev", "›")); nav.appendChild(b);
    });
    if (typeof paintIcons === "function") paintIcons(nav);
  }
  function show(id) {
    cur = id; try { sessionStorage.setItem("remdesk:stpane", id); } catch (e) { /* ignore */ }
    document.querySelectorAll(".st-pane").forEach(p => { p.hidden = p.id !== "stp-" + id; });
    document.querySelectorAll(".st-tab").forEach(b => b.setAttribute("aria-current", String(b.dataset.pane === id)));
    (LOAD[id] || (() => {}))();
  }

  // ---------- Profile ----------
  const chip = (t, cls) => { const c = $("stChip"); if (!c) return; c.textContent = t; c.className = "st-chip " + (cls || ""); };
  function paintAvatar() {
    const pr = (ready() && BOOK.profile) || {}, nm = (pr.name || (signedIn() && ME.name) || "").trim(), ini = (nm.charAt(0) || "R").toUpperCase();
    [$("stAvatar"), $("dashAvatar")].forEach(e => { if (!e) return; if (pr.avatar) { e.style.backgroundImage = "url(" + pr.avatar + ")"; e.textContent = ""; } else { e.style.backgroundImage = ""; e.textContent = ini; } });
    const d = $("stAvatarDel"); if (d) d.hidden = !pr.avatar;
  }
  window.stPaintAvatar = paintAvatar;
  async function loadFind() {
    const c = $("stFindMe"), n = $("stFindNote"); if (!c) return;
    if (!signedIn()) { c.disabled = true; c.checked = false; n.textContent = "Log in to change this."; return; }
    try { const s = await api("/api/messages/settings"); c.checked = !!s.open; c.disabled = false; n.textContent = s.open ? "On. Classmates with messages on can find you by your display name." : "Off by default. Turn it on to let classmates with messages on find you by your display name and send you a chat request."; if (typeof MG !== "undefined") MG.open = !!s.open; const b = $("stBlocked"); if (b) b.textContent = s.blocked && s.blocked.length ? "You have blocked " + s.blocked.length + " student" + (s.blocked.length === 1 ? "" : "s") + ". Open Message settings to unblock." : "You have not blocked anyone."; }
    catch (e) { c.disabled = true; n.textContent = /paused|suspend/i.test(e.message || "") ? e.message : "Messages could not be reached right now."; }
  }
  async function setFind() {
    const c = $("stFindMe"), n = $("stFindNote"); c.disabled = true;
    try { const d = await api("/api/messages/settings", { method: "POST", body: JSON.stringify({ open: c.checked }) }); c.checked = !!d.open; if (typeof MG !== "undefined") MG.open = !!d.open; n.textContent = d.open ? "On. Classmates with messages on can find you by your display name." : "Off. Classmates can no longer find you."; }
    catch (e) { c.checked = !c.checked; n.textContent = e.message || "That did not work. Try again."; }
    c.disabled = false;
  }
  function loadProfilePane() {
    if (typeof loadProfile === "function") loadProfile();
    const pr = (ready() && BOOK.profile) || {}; $("profileYear").value = pr.year || ""; count(); paintAvatar(); loadFind();
    if (!ready()) chip("Open your notebook to save", "bad"); else chip("Changes saved automatically", "");
  }
  const count = () => { const e = $("profileBioCount"), t = $("profileBio"); if (e && t) e.textContent = t.value.length + "/300"; };
  let timer = 0;
  function queue() { count(); if (!ready()) { chip("Open your notebook to save", "bad"); return; } chip("Saving…", "busy"); clearTimeout(timer); timer = setTimeout(saveNow, 1100); }
  function saveNow() { clearTimeout(timer); if (!ready()) return; saveProfile(); chip("Saved to " + (typeof where === "function" ? where() : "your notebook"), "ok"); }
  async function pickAvatar(f) {
    if (!f) return; const m = $("profileMessage");
    if (!ready()) { m.textContent = "Open your notebook first, so your picture has somewhere to be saved."; return; }
    if (!/^image\//.test(f.type) || f.size > 8 * 1048576) { m.textContent = "Choose a picture (JPG or PNG) under 8 MB."; return; }
    let bmp; try { bmp = await createImageBitmap(f); } catch (e) { m.textContent = "That picture could not be read. Try a JPG or PNG."; return; }
    const S = 192, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d"), s = Math.min(bmp.width, bmp.height);
    x.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, S, S);
    BOOK.profile = Object.assign({}, BOOK.profile, { avatar: c.toDataURL("image/jpeg", 0.85) }); markDirty(); paintAvatar(); m.textContent = "Picture saved to " + where() + "."; chip("Saved to " + where(), "ok");
  }

  // ---------- Account & Security ----------
  function loadAccount() { $("stEmail").textContent = signedIn() ? ME.email : "Not signed in"; $("stResetPw").disabled = !signedIn(); }
  async function resetPw() {
    const m = $("stAcctMsg"); if (!signedIn()) return;
    if (typeof CLOUD === "undefined" || !CLOUD.on) { m.textContent = "Password links are sent by the sign-in service on your live RemDesk site. On the login screen choose “Forgot password?”."; return; }
    try { await gt("recover?redirect_to=" + encodeURIComponent(location.origin + "/"), { body: { email: ME.email } }); m.textContent = "We sent a link to " + ME.email + " to choose a new password. Check your spam folder too."; }
    catch (e) { m.textContent = e.code === "network" ? e.message : "If that email has an account, we sent a link to reset the password."; }
  }
  function askDelete() {
    if (typeof showPage !== "function") return; showPage("help");
    setTimeout(() => { const c = $("supCat"), s = $("supSubject"), t = $("supMsg"); if (c) c.value = "account"; if (s) s.value = "Delete my account"; if (t) t.value = "Please delete my RemDesk account and the information stored on RemDesk’s servers. I understand my notebook stays in my own storage and I will remove it myself."; if (typeof ACT !== "undefined" && ACT.faqContact) ACT.faqContact(); }, 250);
  }

  // ---------- Appearance ----------
  const THEMES = [["", "Match my device", "#5a74da,#eaecf3,#0c1235"], ["light", "Light", "#5a74da,#fcfcfe,#0c1235"], ["dark", "Dark", "#2f2d86,#151a30,#eef0ff"], ["midnight", "Midnight", "#1b2a6b,#0a0e1d,#dfe6ff"], ["ocean", "Ocean", "#0b578c,#eaf6fb,#10324a"], ["forest", "Forest", "#1f6f4a,#eef7f0,#17352a"], ["sunset", "Sunset", "#c2410c,#fff4ea,#4a1d0c"], ["lavender", "Lavender", "#7c3aed,#f4f0ff,#1e1b3a"], ["mint", "Mint", "#0f766e,#ecfaf5,#10302c"], ["rose", "Rose", "#be123c,#fff0f4,#3b1020"], ["latte", "Latte", "#92400e,#f6efe6,#2b1d12"], ["aurora", "Aurora", "#0e7490,#0c1626,#e6f1ff"], ["neon", "Neon", "#a21caf,#140b24,#f5ebff"], ["graphite", "Graphite", "#334155,#14181d,#e9edf2"], ["ember", "Ember", "#b91c1c,#1c1210,#fdeee6"]];
  function buildThemes() {
    const box = $("stThemes"); box.textContent = ""; const now = localStorage.getItem("remdesk:theme") || "";
    THEMES.forEach(([v, n, cols]) => {
      const b = mkEl("button", "st-theme"); b.type = "button"; b.dataset.v = v; b.setAttribute("aria-pressed", String(v === now));
      const sw = mkEl("span", "st-sw"); cols.split(",").forEach(c => { const i = mkEl("i"); i.style.background = c; sw.appendChild(i); }); b.append(sw, mkEl("span", "", n)); box.appendChild(b);
    });
  }

  // ---------- Notebook / Notifications / Accessibility ----------
  function loadNotebook() { $("stEditor").value = stPref("editor"); $("stSpell").checked = !!stPref("spell"); $("stStart").value = stPref("start"); }
  function loadNotifs() { $("stNBackup").checked = !!stPref("nBackup"); $("stNStore").checked = !!stPref("nStore"); $("stNCal").checked = !!stPref("nCal"); }
  function loadAccess() { $("stText").value = stPref("text"); $("stReduce").checked = !!stPref("reduce"); $("stContrast").checked = !!stPref("contrast"); $("stLinks").checked = !!stPref("links"); }

  // ---------- Storage, Privacy, Subscription, About ----------
  const fmt = n => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  async function loadStorage() {
    const w = $("stStoreWhere"), u = $("stStoreUse"); u.textContent = "";
    if (!ready()) { w.textContent = signedIn() ? "Not open. Choose where to save your notebook, or open it from the Notebook page." : "Log in to open your notebook."; return; }
    w.textContent = META && META.store === "drive" ? "Your Google Drive" : "This device (this browser or app)";
    try { if (typeof sfUsage === "function") { const x = await sfUsage(); if (x.book) u.textContent = x.book.pages + " page(s), notes " + fmt(x.book.bytes) + ", " + x.book.files + " attached file(s) " + fmt(x.book.fileBytes) + "."; } } catch (e) { /* optional */ }
  }
  function loadPrivacy() {
    const pr = (ready() && BOOK.profile) || {}, nm = pr.name || (signedIn() && ME.name) || "Your name", ul = $("stSeen"); ul.textContent = "";
    [["Your display name", nm + " (always shown on your posts)"], ["School and course", pr.showPublic ? [pr.school, pr.course].filter(Boolean).join(" · ") || "Shown, but you have not filled them in" : "Hidden"], ["Year level, biography and picture", "Only you can see these"]].forEach(([a, b]) => { const li = mkEl("li"); li.append(mkEl("b", "", a + ": "), document.createTextNode(b)); ul.appendChild(li); });
    loadFind();
  }
  function loadPlan() {
    const n = $("stPlanName"), t = $("stPlanNote"); if (!signedIn()) { n.textContent = "Not signed in"; t.textContent = "Log in to see your plan."; return; }
    const on = typeof promoOn === "function" && promoOn(), d = x => new Date(x).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });
    if (on) { n.textContent = "Premium: 1 year FREE"; t.textContent = "Your free year lasts until " + d(ME.freeUntil) + ". Nothing to pay, and you are not charged automatically."; }
    else if (ME.plan === "premium") { n.textContent = "Premium"; t.textContent = ME.planExpires ? "Active until " + d(ME.planExpires) + "." : "Active."; }
    else { n.textContent = "Free plan"; t.textContent = "Limited sample reviewers and practice questions, with your notebook and study tools unlimited. See the plans to learn about Premium."; }
  }
  async function loadAbout() {
    const v = $("stVersion"); v.textContent = "Version …";
    try { const r = await fetch("version.json?" + Date.now(), { cache: "no-store" }); const j = r.ok ? await r.json() : null; v.textContent = j && j.version && j.version !== "dev" ? "Version " + j.version : "Development build"; } catch (e) { v.textContent = "Version not available offline"; }
  }
  const LOAD = { profile: loadProfilePane, account: loadAccount, appearance: buildThemes, notebook: loadNotebook, notifications: loadNotifs, storage: loadStorage, privacy: loadPrivacy, subscription: loadPlan, accessibility: loadAccess, about: loadAbout };

  // ---------- wiring ----------
  function init() {
    if (!$("stNav")) return; let last = ""; try { last = sessionStorage.getItem("remdesk:stpane") || ""; } catch (e) { /* ignore */ }
    if (PANES.some(p => p[0] === last)) cur = last; buildNav(); buildThemes();
    $("stNav").addEventListener("click", e => { const b = e.target.closest(".st-tab"); if (b) show(b.dataset.pane); });
    $("stNav").addEventListener("keydown", e => { if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return; const t = [...document.querySelectorAll(".st-tab")], i = t.indexOf(document.activeElement); if (i < 0) return; e.preventDefault(); t[(i + (e.key === "ArrowDown" ? 1 : t.length - 1)) % t.length].focus(); });
    ["profileName", "profileSchool", "profileCourse", "profileBio", "profileYear", "profileShowSchool"].forEach(id => { const e = $(id); e.addEventListener(id === "profileYear" || id === "profileShowSchool" ? "change" : "input", queue); });
    $("stReset").addEventListener("click", () => { clearTimeout(timer); loadProfilePane(); $("profileMessage").textContent = "Reset to your last saved profile."; });
    $("stAvatarBtn").addEventListener("click", () => $("stAvatarFile").click());
    $("stAvatarFile").addEventListener("change", e => { pickAvatar(e.target.files[0]); e.target.value = ""; });
    $("stAvatarDel").addEventListener("click", () => { if (!ready()) return; const p = Object.assign({}, BOOK.profile); delete p.avatar; BOOK.profile = p; markDirty(); paintAvatar(); chip("Saved to " + where(), "ok"); });
    $("stFindMe").addEventListener("change", setFind);
    $("stResetPw").addEventListener("click", resetPw); $("stDelete").addEventListener("click", askDelete);
    $("stThemes").addEventListener("click", e => { const b = e.target.closest(".st-theme"); if (!b) return; setTheme(b.dataset.v); $("themeSel").value = b.dataset.v; buildThemes(); });
    $("stEditor").addEventListener("change", e => setPref("editor", e.target.value)); $("stSpell").addEventListener("change", e => setPref("spell", e.target.checked)); $("stStart").addEventListener("change", e => setPref("start", e.target.value));
    $("stNBackup").addEventListener("change", e => setPref("nBackup", e.target.checked)); $("stNStore").addEventListener("change", e => setPref("nStore", e.target.checked)); $("stNCal").addEventListener("change", e => setPref("nCal", e.target.checked));
    $("stText").addEventListener("change", e => setPref("text", e.target.value)); $("stReduce").addEventListener("change", e => setPref("reduce", e.target.checked));
    $("stContrast").addEventListener("change", e => setPref("contrast", e.target.checked)); $("stLinks").addEventListener("change", e => setPref("links", e.target.checked));
    $("stGoProfile").addEventListener("click", () => show("profile")); $("stMsgSettings").addEventListener("click", () => { if (typeof showPage === "function") showPage("messages"); setTimeout(() => { if (typeof mgSettings === "function") mgSettings(); }, 350); });
    if (typeof ACT !== "undefined") ACT.saveProfile = () => { saveNow(); };
    show(cur);
  }
  // opening the page, and the first page after login
  let started = false;
  window.stAfterLoad = function () { if (started) return; started = true; if (stPref("start") === "book" && typeof showPage === "function") showPage("book"); };
  if (typeof showPage === "function") { const orig = showPage; window.showPage = function (id) { const r = orig.apply(this, arguments); try { if (document.body.dataset.page === "profile") show(cur); } catch (e) { /* not ready */ } return r; }; }
  init();
})();

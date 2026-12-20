/* RemDesk for Windows: a small desktop window around the RemDesk website.
   The student's notebook, messages and account all live in the website (and in the student's own Google Drive when chosen),
   exactly as in the browser app. This program only adds: its own window and title bar, a Start-menu icon, and safe link handling.
   SAFETY RULES (do not relax): contextIsolation on, nodeIntegration off, sandbox on; the window may only show your RemDesk address;
   every other link opens in the normal browser; no camera, microphone or location access. */
const { app, BrowserWindow, Menu, shell, ipcMain, session, screen } = require("electron");
const path = require("path");
const fs = require("fs");

const isWin = process.platform === "win32";
const CFG = () => path.join(app.getPath("userData"), "desktop-config.json");
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return {}; } };
const writeJson = (f, o) => { try { fs.writeFileSync(f, JSON.stringify(o)); } catch (e) { /* ignore */ } };

// Accept only https addresses (and http://localhost for testing). Returns the origin with a trailing slash, or "".
function normUrl(u) {
  try {
    const x = new URL(String(u || "").trim());
    if (x.protocol === "https:" || (x.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(x.hostname))) return x.origin + "/";
  } catch (e) { /* not a web address */ }
  return "";
}
const baked = () => readJson(path.join(__dirname, "app-config.json")).url || "";
const getUrl = () => normUrl(process.env.REMDESK_URL) || normUrl(readJson(CFG()).url) || normUrl(baked());
const sameOrigin = u => { try { const a = getUrl(); return !!a && new URL(u).origin === new URL(a).origin; } catch (e) { return false; } };
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };

// Google refuses its sign-in inside windows that call themselves "Electron": present a plain Chromium name.
const cleanUA = app.userAgentFallback.replace(/\sElectron\/\S+/i, "").replace(/\s(remdesk|RemDesk)\/\S+/i, "");
app.userAgentFallback = cleanUA;

if (!app.requestSingleInstanceLock()) { app.quit(); }
let win = null;
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function openExternal(u) { try { const x = new URL(u); if (/^(https?:|mailto:)$/.test(x.protocol)) shell.openExternal(x.toString()); } catch (e) { /* ignore */ } }

function showStart() {
  const url = getUrl();
  if (url) win.loadURL(url); else win.loadFile(path.join(__dirname, "setup.html"));
}

function createWindow() {
  const cfg = readJson(CFG()), st = cfg.bounds || {};
  // Forget the saved position if that screen is no longer connected.
  const onScreen = st.x != null && screen.getAllDisplays().some(d => st.x >= d.bounds.x - 50 && st.x < d.bounds.x + d.bounds.width - 100 && st.y >= d.bounds.y - 50 && st.y < d.bounds.y + d.bounds.height - 100);
  win = new BrowserWindow({
    width: st.width || 1360, height: st.height || 860, x: onScreen ? st.x : undefined, y: onScreen ? st.y : undefined, minWidth: 420, minHeight: 560,
    show: false, backgroundColor: "#fdf3ea", title: "RemDesk", icon: path.join(__dirname, "build", "icon.png"),
    ...(isWin ? { titleBarStyle: "hidden", titleBarOverlay: { color: "#fdf3ea", symbolColor: "#1c2340", height: 36 } } : {}),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true }
  });
  if (cfg.max) win.maximize();
  win.once("ready-to-show", () => win.show());
  const save = () => { if (win.isDestroyed()) return; const c = readJson(CFG()); c.max = win.isMaximized(); c.bounds = win.getNormalBounds(); writeJson(CFG(), c); };
  win.on("close", save);

  win.webContents.on("will-navigate", (e, u) => { if (u.startsWith("file:") || sameOrigin(u)) return; e.preventDefault(); openExternal(u); });
  win.webContents.setWindowOpenHandler(({ url }) => {
    let host = ""; try { host = new URL(url).hostname; } catch (e) { /* ignore */ }
    if (sameOrigin(url)) return { action: "allow" };
    if (host === "accounts.google.com") return { action: "allow", overrideBrowserWindowOptions: { width: 520, height: 700, autoHideMenuBar: true, parent: win } };   // Google Drive permission window
    openExternal(url); return { action: "deny" };
  });
  win.webContents.on("did-fail-load", (e, code, desc, failedUrl, isMain) => {
    if (!isMain || code === -3 || failedUrl.startsWith("file:")) return;
    win.loadFile(path.join(__dirname, "offline.html"), { query: { url: getUrl() } });
  });
  showStart();
}

ipcMain.on("rd:titlebar", (e, color) => {   // the page tells us its colour so the window buttons blend in
  if (!isWin || !win || win.isDestroyed() || !/^#[0-9a-f]{6}$/i.test(color || "")) return;
  const from = e.senderFrame && e.senderFrame.url || "";
  if (!(from.startsWith("file:") || sameOrigin(from))) return;
  win.setTitleBarOverlay({ color, symbolColor: lum(color) > 0.4 ? "#1c2340" : "#ffffff", height: 36 });
  win.setBackgroundColor(color);
});
ipcMain.handle("rd:seturl", (e, u) => {
  if (!(e.senderFrame && e.senderFrame.url.startsWith("file:"))) return { ok: false };
  const n = normUrl(u); if (!n) return { ok: false, error: "Type your RemDesk address, starting with https://" };
  const c = readJson(CFG()); c.url = n; writeJson(CFG(), c); win.loadURL(n); return { ok: true };
});
ipcMain.on("rd:retry", () => { if (win && !win.isDestroyed()) showStart(); });

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "View", submenu: [{ role: "reload" }, { role: "forceReload" }, { type: "separator" }, { role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" }, { type: "separator" }, { role: "togglefullscreen" }] },
    { label: "Window", submenu: [{ role: "minimize" }, { role: "close" }] },
    { label: "Help", submenu: [
      { label: "Change RemDesk address…", click: () => { const c = readJson(CFG()); delete c.url; writeJson(CFG(), c); win.loadFile(path.join(__dirname, "setup.html")); } },
      { label: "About RemDesk for Windows " + app.getVersion(), enabled: false } ] }
  ]));
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(["notifications", "clipboard-sanitized-write", "fullscreen"].includes(perm)));
  buildMenu(); createWindow();
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });

/* RemDesk service worker: lets the installed app open fast and show its screens when the connection drops.
   PRIVACY RULES (do not relax):
   * It NEVER touches /api/ requests, other websites, or anything that is not a plain GET of this site's own files. Nothing a student
     typed, no message, no token and no notebook content is ever put in this cache. Only the app's own code and pictures are.
   * Network first: when online you always get the newest version of the app (so an update is never hidden behind an old copy).
     The saved copy is used only when the network fails.
   * The big offline OCR engine (/vendor/tesseract) is left to the browser's normal cache, not stored here. */
const CACHE = "remdesk-shell-v16";
const SHELL = ["./", "index.html", "style.css", "app.webmanifest", "icons/icon192.png", "icons/icon512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin || u.pathname.startsWith("/api/") || u.pathname.startsWith("/vendor/tesseract") || u.pathname === "/version.json" || u.pathname === "/sw.js") return;   // not ours to cache
  e.respondWith(fetch(r).then(res => { if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); } return res; })
    .catch(() => caches.match(r).then(hit => hit || (r.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});

/* Makes RemDesk installable (Windows, Mac, Chromebook, Android): registers the service worker and offers an "Install app" button
   when the browser says the app can be installed. No tracking, nothing is sent anywhere. */
(function () {
  if ("serviceWorker" in navigator && location.protocol !== "file:" && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { /* the app works fine without it */ }));
  }
  let deferred = null; const btn = () => document.getElementById("navInstall");
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; const b = btn(); if (b) b.hidden = false; });
  window.addEventListener("appinstalled", () => { deferred = null; const b = btn(); if (b) b.hidden = true; if (typeof toast === "function") toast("RemDesk is installed. Find it in your Start menu."); });
  document.addEventListener("click", async e => {
    if (!e.target.closest("#navInstall") || !deferred) return;
    deferred.prompt(); try { await deferred.userChoice; } catch (x) { /* ignore */ } deferred = null; const b = btn(); if (b) b.hidden = true;
  });
})();

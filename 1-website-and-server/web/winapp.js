/* RemDesk for Windows: the dashboard prompt and the Windows download page.
   The link, version, size and fingerprint come from window.REMDESK_WINDOWS (written at build time from windows-app.json).
   Nothing is sent anywhere. The only thing saved is when you hid the prompt, on this device. */
(function () {
  "use strict";
  const W = window.REMDESK_WINDOWS || {}, KEY = "remdesk:winprompt", HIDE_DAYS = 30;
  const $ = id => document.getElementById(id);
  const goodUrl = /^https:\/\/[^\s"'<>]+$/i.test(W.url || "");
  const onWindowsPc = () => /Windows NT/i.test(navigator.userAgent || "") && !/Mobile|Android/i.test(navigator.userAgent || "");
  const inDesktopApp = () => document.documentElement.classList.contains("app-electron") || !!window.remdeskDesktop;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode: the prompt just comes back next visit */ } }
  };
  const say = t => { if (typeof toast === "function") toast(t); };
  const hiddenRecently = () => { const t = Number(store.get(KEY)); return t > 0 && Date.now() - t < HIDE_DAYS * 864e5; };
  const mb = n => (n / 1048576 >= 10 ? Math.round(n / 1048576) : (n / 1048576).toFixed(1)) + " MB";

  function paintPrompt() {
    const box = $("winPrompt"); if (!box) return;
    box.hidden = !(goodUrl && onWindowsPc() && !inDesktopApp() && !hiddenRecently());
  }

  function paintPage() {
    const a = $("waDownload"); if (!a) return;
    const file = W.fileName || "RemDesk-Setup.exe";
    $("waFile").textContent = file; $("waFile2").textContent = file;
    $("waAddr").textContent = location.origin && location.origin !== "null" ? location.origin : "";
    const bits = ["Windows 10 or 11, 64-bit"]; if (W.version) bits.push("version " + W.version); if (W.sizeBytes) bits.push(mb(W.sizeBytes));
    $("waMeta").textContent = bits.join(" · ");
    const note = $("waNote"); let text = "";
    if (goodUrl) { a.href = W.url; a.removeAttribute("aria-disabled"); a.textContent = "Download for Windows"; }
    else { a.href = "#"; a.setAttribute("aria-disabled", "true"); a.textContent = "Download coming soon"; text = "The Windows download is not published yet. Please check back soon. You can already use RemDesk in your browser."; }
    if (inDesktopApp()) text = "You are already using RemDesk for Windows. Nothing more to install.";
    else if (!onWindowsPc() && goodUrl) text = "This installer is for Windows PCs. Open this page on your Windows computer to install it there.";
    note.textContent = text; note.hidden = !text;
    const v = $("waVerify"); if (v) { v.hidden = !W.sha256; $("waHash").textContent = W.sha256 || ""; }
  }

  async function copy(text, done) {
    if (!text) return;
    try { await navigator.clipboard.writeText(text); say(done); return; } catch (e) { /* fall through */ }
    const t = document.createElement("textarea"); t.value = text; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0"; document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); say(done); } catch (e) { say("Could not copy. Select the text and copy it."); } t.remove();
  }

  document.addEventListener("click", e => {
    if (e.target.closest("#winPromptX")) { store.set(KEY, String(Date.now())); paintPrompt(); return; }
    const dl = e.target.closest("#waDownload");
    if (dl) { if (dl.getAttribute("aria-disabled") === "true") { e.preventDefault(); return; } store.set(KEY, String(Date.now())); say("Your download is starting. When it finishes, open the file to install."); return; }
    const c = e.target.closest("[data-wa]"); if (!c) return;
    if (c.dataset.wa === "copyAddr") copy($("waAddr").textContent, "Address copied.");
    if (c.dataset.wa === "copyHash") copy($("waHash").textContent, "Fingerprint copied.");
  });

  function init() { paintPage(); paintPrompt(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

/* "Use one device" notice and local-first storage guidance, for as long as Google Drive storage is not live.
   One setting controls it: window.REMDESK_DRIVE_LIVE (config.js; build variable DRIVE_LIVE=true). While it is false:
   * a banner on every page tells the student the notebook stays on one device, with a button to download a backup;
   * the storage window recommends "This device", and Google Drive shows "Coming soon" and cannot be picked;
   * Help and Data safety explain the same thing.
   Students who already use a Google Drive notebook are not affected. Set the flag to true when Drive goes live and all of this switches itself off. */
(function () {
  const $ = id => document.getElementById(id);
  const live = () => !!window.REMDESK_DRIVE_LIVE;
  const store = () => (typeof META !== "undefined" && META) ? META.store : "";
  const signedIn = () => typeof ME !== "undefined" && !!ME;
  const KEY = () => "remdesk:syncbar:" + (signedIn() ? ME.id : "");
  const hiddenToday = () => { try { return Date.now() - (+localStorage.getItem(KEY()) || 0) < 864e5; } catch (e) { return false; } };

  function refresh() {
    const b = $("syncBanner"); if (!b) return;
    const show = signedIn() && !live() && store() !== "drive" && !hiddenToday();
    b.hidden = !show; if (!show) return;
    const chosen = store() === "device";
    $("syncBannerText").textContent = chosen
      ? "Your notebook is saved on this device only. It will not appear on your other phones or computers until Google Drive storage goes live, so use the same device every time and download a backup file now and then."
      : "Choose “This device” to start your notebook. Google Drive storage is not live yet, so your notebook stays on the device where you save it.";
    $("syncChoose").hidden = chosen; $("syncBackup").hidden = !chosen || typeof BOOKSTATE === "undefined" || BOOKSTATE !== "ready";
  }
  window.lfRefresh = refresh;

  // the storage window: recommend This device, show Google Drive as coming soon
  window.lfStorageDialog = function () {
    const tip = $("stLocalTip"), dr = $("stCardDrive"), dv = $("stCardDevice"), dTag = $("stDriveTag"), vTag = $("stDeviceTag"), btn = dr && dr.querySelector("[data-store=drive]");
    if (!tip || !dr || !dv) return; const l = live();
    tip.hidden = l; vTag.hidden = l; dTag.textContent = l ? "Recommended" : "Coming soon"; dTag.classList.toggle("soon", !l);
    if (btn) { btn.disabled = !l; btn.setAttribute("aria-disabled", String(!l)); btn.textContent = l ? "Use Google Drive" : "Not live yet"; }
    dr.classList.toggle("lf-off", !l);
    const hint = $("stDriveHint"); if (hint && !l) hint.textContent = "";   // the "coming soon" label already says it
    const parent = dr.parentNode; if (l) parent.insertBefore(dr, dv); else parent.insertBefore(dv, dr);   // recommended option first
  };

  if (typeof ACT !== "undefined") {
    ACT.syncHide = () => { try { localStorage.setItem(KEY(), String(Date.now())); } catch (e) { /* ignore */ } refresh(); };
    ACT.syncMore = () => { if (typeof showPage === "function") showPage("help"); setTimeout(() => { const s = $("faqSearch"); if (s) { s.value = "one device"; s.dispatchEvent(new Event("input", { bubbles: true })); } }, 200); };
  }
  if (typeof showPage === "function") { const orig = showPage; window.showPage = function () { const r = orig.apply(this, arguments); try { refresh(); } catch (e) { /* not ready */ } return r; }; }
  setInterval(() => { try { refresh(); } catch (e) { /* not ready */ } }, 2000);
  refresh();
})();

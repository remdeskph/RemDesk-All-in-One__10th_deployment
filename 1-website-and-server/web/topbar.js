/* The top bar: search, messages, notifications and your account chip.
   It reuses the sidebar buttons and the dashboard search, so nothing here stores or sends anything. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);

  function syncUser() {
    const inn = $("acctIn"), chip = $("topUser"); if (!inn || !chip) return;
    const signed = !inn.hidden, name = (($("acctName") || {}).textContent || "").trim();
    $("topName").textContent = signed ? (name || "My account") : "Log in";
    $("topAv").textContent = signed ? (name.charAt(0) || "R").toUpperCase() : "";
    chip.classList.toggle("guest", !signed);
    chip.setAttribute("aria-label", signed ? "Open profile and settings" : "Log in");
  }

  function clickNav(page) { const b = document.querySelector('.nav-btn[data-page="' + page + '"]'); if (b) b.click(); }

  document.addEventListener("click", e => {
    const t = e.target.closest("[data-top]"); if (!t) return;
    if (t.dataset.top === "messages") clickNav("messages");
    else if (t.dataset.top === "account") {
      if (t.classList.contains("guest")) { const b = document.querySelector('[data-act="authIn"]'); if (b) b.click(); }
      else clickNav("profile");
    }
  });

  const ts = $("topSearch"), ds = $("dashSearch");
  if (ts && ds) {
    ts.addEventListener("input", () => {
      if (document.body.dataset.page !== "dashboard") clickNav("dashboard");
      ds.value = ts.value; ds.dispatchEvent(new Event("input", { bubbles: true }));
    });
    ts.addEventListener("keydown", e => { if (e.key === "Escape" && ts.value) { ts.value = ""; ts.dispatchEvent(new Event("input")); } });
  }

  const inn = $("acctIn");
  if (inn) new MutationObserver(syncUser).observe(inn, { attributes: true, attributeFilter: ["hidden"], subtree: true, childList: true, characterData: true });
  syncUser();
})();

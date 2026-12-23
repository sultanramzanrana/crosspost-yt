/* CrossPost96 PWA: service worker registration + optional quiet install.
   No install banner, button or message is shown; nobody is forced. */
"use strict";
(function () {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js?v=64", { updateViaCache: "none" }).then(function (reg) { return reg.update(); }).catch(function () {});
    });
  }
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
  });

  /* PWA splash: full logo once per app launch, tap or 1.8s to dismiss. */
  document.addEventListener("DOMContentLoaded", function () {
    var splash = document.getElementById("pwa-splash");
    if (!splash) return;
    var standalone = window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true ||
      /[?&]source=pwa/.test(window.location.search);
    if (!standalone) { splash.remove(); return; }
    try {
      if (window.sessionStorage.getItem("crosspost96-splash-shown")) { splash.remove(); return; }
      window.sessionStorage.setItem("crosspost96-splash-shown", "1");
    } catch (err) {}
    splash.classList.add("is-shown");
    var done = false;
    function hide() {
      if (done) return; done = true;
      splash.classList.add("is-hidden");
      setTimeout(function () { splash.remove(); }, 500);
    }
    splash.addEventListener("click", hide);
    setTimeout(hide, 1800);
  });
})();

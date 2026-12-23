/* CrossPost96 PWA: service worker registration + optional quiet install.
   No install banner or message is shown automatically; nobody is forced.
   The optional button only appears when the browser offers installation
   (or on iPhone, where install is a manual Share-menu choice). */
"use strict";
(function () {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
  var deferred = null;
  function btn() { return document.getElementById("btn-install-app"); }
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferred = event;
    var b = btn(); if (b) b.hidden = false;
  });
  window.addEventListener("appinstalled", function () {
    deferred = null;
    var b = btn(); if (b) b.hidden = true;
  });
  document.addEventListener("DOMContentLoaded", function () {
    var b = btn(); if (!b) return;
    var standalone = window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    if (standalone) { b.hidden = true; return; }
    var ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    if (ios) b.hidden = false;
    b.addEventListener("click", function () {
      if (!deferred) {
        if (ios) b.textContent = "Tap Share, then Add to Home Screen";
        return;
      }
      deferred.prompt();
      deferred.userChoice.then(function () {
        deferred = null;
        b.hidden = true;
      });
    });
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

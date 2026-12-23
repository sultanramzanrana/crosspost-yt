/* CrossPost96 PWA: service worker registration + install prompt. */
"use strict";
(function () {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
  var deferred = null;
  function els() {
    return { btn: document.getElementById("btn-install-app"),
             msg: document.getElementById("msg-install") };
  }
  var msgTimer = null;
  function show(text, showButton) {
    var e = els(); if (!e.btn) return;
    if (showButton !== false) e.btn.hidden = false;
    if (e.msg && text) {
      e.msg.hidden = false; e.msg.textContent = text;
      e.msg.className = "msg ok";
      clearTimeout(msgTimer);
      msgTimer = setTimeout(function () { e.msg.hidden = true; }, 6000);
    }
  }
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferred = event;
    show("Install CrossPost96 on this device for one-tap access.");
  });
  window.addEventListener("appinstalled", function () {
    deferred = null;
    var e = els();
    if (e.btn) e.btn.hidden = true;
    show("CrossPost96 installed on this device.", false);
  });
  document.addEventListener("DOMContentLoaded", function () {
    var e = els(); if (!e.btn) return;
    var standalone = window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    if (standalone) { e.btn.hidden = true; return; }
    var ios = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    if (ios) show("On iPhone: tap Share, then Add to Home Screen to install CrossPost96.");
    e.btn.addEventListener("click", function () {
      if (!deferred) {
        show(ios
          ? "Tap Share, then Add to Home Screen to install CrossPost96."
          : "Use your browser menu and choose Install app / Add to Home screen.");
        return;
      }
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; });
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

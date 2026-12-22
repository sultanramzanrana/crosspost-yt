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
  function show(text) {
    var e = els(); if (!e.btn) return;
    e.btn.hidden = false;
    if (e.msg && text) { e.msg.hidden = false; e.msg.textContent = text; }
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
    if (e.msg) { e.msg.hidden = false; e.msg.textContent = "CrossPost96 installed on this device."; }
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
        if (e.msg) { e.msg.hidden = false;
          e.msg.textContent = ios
            ? "Tap Share, then Add to Home Screen to install CrossPost96."
            : "Use your browser menu and choose Install app / Add to Home screen."; }
        return;
      }
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; });
    });
  });
})();

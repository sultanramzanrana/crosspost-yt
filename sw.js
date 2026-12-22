/* CrossPost96 PWA service worker. Offline shell only:
   account, OAuth and posting traffic is never cached. */
"use strict";
var CACHE = "crosspost96-pwa-v2";
var SHELL = [
  "./", "./index.html", "./offline.html", "./manifest.webmanifest",
  "./theme.css?v=11", "./app.js?v=24", "./pwa.js?v=1", "./logo.svg",
  "./privacy.html", "./terms.html", "./support.html",
  "https://crosspost96-connector.sultanramzanrana.workers.dev/pwa/icon-192.png",
  "https://crosspost96-connector.sultanramzanrana.workers.dev/pwa/icon-512.png",
  "https://crosspost96-connector.sultanramzanrana.workers.dev/pwa/icon-maskable-512.png"
];
self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(SHELL);
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  // Never cache OAuth callback, API or account traffic.
  if (url.pathname.indexOf("callback") >= 0) return;
  if (url.origin !== self.location.origin &&
      url.pathname.indexOf("/pwa/icon-") !== 0) return;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put("./index.html", copy); });
      return res;
    }).catch(function () {
      return caches.match("./index.html").then(function (hit) {
        return hit || caches.match("./offline.html");
      });
    }));
    return;
  }
  event.respondWith(caches.match(req).then(function (hit) {
    var network = fetch(req).then(function (res) {
      if (res && res.status === 200) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () { return hit; });
    return hit || network;
  }));
});

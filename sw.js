/* CrossPost96 PWA service worker. Offline shell only:
   account, OAuth and posting traffic is never cached. */
"use strict";
var CACHE = "crosspost96-pwa-v10";
var SHELL = [
  "./", "./index.html", "./offline.html", "./manifest.webmanifest",
  "./theme.css?v=19", "./app.js?v=29", "./pwa.js?v=2", "./logo.svg",
  "https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css",
  "./privacy.html", "./terms.html", "./support.html",
  "https://crosspost96-connector.sultanramzanrana.workers.dev/pwa/icon-192.png",
  "https://crosspost96-connector.sultanramzanrana.workers.dev/pwa/icon-512.png",
  "https://crosspost96-connector.sultanramzanrana.workers.dev/pwa/icon-maskable-512.png"
];
self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return Promise.allSettled(SHELL.map(function (u) { return cache.add(u); }));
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
      url.pathname.indexOf("/pwa/icon-") !== 0 && url.hostname !== "cdn.jsdelivr.net") return;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).then(function (res) {
      // Only the home page may refresh the cached home shell; visiting
      // Privacy/Terms must never overwrite it.
      if (res.ok && (url.pathname === "/" || url.pathname.endsWith("/index.html"))) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put("./index.html", copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || caches.match("./offline.html");
      });
    }));
    return;
  }
  event.respondWith(fetch(req).then(function (res) {
    if (res && res.status === 200) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () { return caches.match(req, { ignoreSearch: true }); }));
});

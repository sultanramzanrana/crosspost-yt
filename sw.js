/* CrossPost96 PWA service worker. Offline shell only:
   account, OAuth and posting traffic is never cached. */
"use strict";
var CACHE = "crosspost96-pwa-v22";
var SHELL = [
  "./", "./index.html", "./offline.html", "./manifest.webmanifest",
  "./bootstrap-subset.css?v=1", "./theme.min.css?v=26", "./app.min.js?v=37", "./pwa.min.js?v=3", "./logo.svg?v=3",
  "./privacy.html", "./terms.html", "./support.html",
  "https://crosspost96-connector.sultanramzanrana.workers.dev/pwa/icon-192.png?v=3",
  "https://crosspost96-connector.sultanramzanrana.workers.dev/pwa/icon-512.png?v=3",
  "https://crosspost96-connector.sultanramzanrana.workers.dev/pwa/icon-maskable-512.png?v=3"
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
      url.pathname.indexOf("/pwa/icon-") !== 0 && false) return;
  if (req.mode === "navigate") {
    // cache-first for versioned static assets (long cache lifetime)
  if (/[?&]v=/.test(url.search) || /\.(css|js|svg|png|webmanifest)$/.test(url.pathname)) {
    event.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        if (res && res.status === 200) { var c2 = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, c2); }); }
        return res;
      });
    }));
    return;
  }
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
  // cache-first for versioned static assets (long cache lifetime)
  if (/[?&]v=/.test(url.search) || /\.(css|js|svg|png|webmanifest)$/.test(url.pathname)) {
    event.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        if (res && res.status === 200) { var c2 = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, c2); }); }
        return res;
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

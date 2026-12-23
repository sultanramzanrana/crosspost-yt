"use strict";
(function () {
  var btn = document.getElementById("btn-logout");
  if (!btn) return;
  var demo = {}, device = null;
  try { demo = JSON.parse(localStorage.getItem("crosspost96-demo") || "{}"); } catch (e) {}
  try { device = JSON.parse(localStorage.getItem("crosspost96-device96") || "null"); } catch (e) {}
  var params = new URLSearchParams(window.location.search);
  var connected = !!((demo.youtube && demo.youtubeProof) || (demo.tiktok && demo.tiktokProof) ||
    (device && device.deviceId) || params.get("connect_proof"));
  btn.hidden = !connected;
  btn.addEventListener("click", function () {
    var finish = function () {
      try {
        localStorage.removeItem("crosspost96-demo");
        localStorage.removeItem("crosspost96-device96");
        localStorage.removeItem("crosspost96-habit");
        localStorage.removeItem("crosspost96-draft");
        localStorage.removeItem("crosspost96-96-activated");
        sessionStorage.removeItem("msr4096_session");
      } catch (e) {}
      // Sultan: logout clears cache and refreshes the page. Deleting
      // caches alone did not work: the still-active service worker
      // re-cached the old shell on refresh. Unregister every service
      // worker first, then delete all caches, then refresh fresh.
      var refresh = function () {
        window.location.replace("index.html?logged-out=" + Date.now());
      };
      var clearAll = function () {
        var jobs = [];
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations)
          jobs.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
            return Promise.all(regs.map(function (r) { return r.unregister(); }));
          }));
        if (window.caches && caches.keys)
          jobs.push(caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) { return caches.delete(k); }));
          }));
        return Promise.all(jobs);
      };
      Promise.race([clearAll(),
        new Promise(function (resolve) { setTimeout(resolve, 2500); })
      ]).then(refresh).catch(refresh);
    };
    var proof = demo.tiktokProof || demo.youtubeProof || "";
    if (device && device.deviceId && demo.tiktok && proof) {
      fetch("https://crosspost96-connector.sultanramzanrana.workers.dev/device/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + proof },
        body: JSON.stringify({ device_id: device.deviceId, handle: demo.tiktok })
      }).then(finish).catch(finish);
    } else finish();
  });
})();

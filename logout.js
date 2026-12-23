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
      // Sultan: logout clears cache and refreshes the page.
      var refresh = function () {
        window.location.replace("index.html?logged-out=" + Date.now());
      };
      if (window.caches && caches.keys) {
        Promise.race([
          caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) { return caches.delete(k); }));
          }),
          new Promise(function (resolve) { setTimeout(resolve, 1500); })
        ]).then(refresh).catch(refresh);
      } else refresh();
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

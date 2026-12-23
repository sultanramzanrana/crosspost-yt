"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const dir = __dirname;
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8");
function pngSize(file) {
  const b = fs.readFileSync(path.join(dir, file));
  assert.equal(b.subarray(1, 4).toString(), "PNG");
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
test("manifest installable fields and theme", () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  assert.equal(m.name, "CrossPost96");
  assert.equal(m.short_name, "CrossPost96");
  assert.equal(m.display, "standalone");
  assert.equal(m.theme_color, "#0a0a0a");
  assert.equal(m.background_color, "#0a0a0a");
  assert.match(m.start_url, /index\.html/);
  const sizes = m.icons.map((i) => i.sizes + ":" + i.purpose);
  assert.ok(sizes.includes("192x192:any"));
  assert.ok(sizes.includes("512x512:any"));
  assert.ok(sizes.includes("512x512:maskable"));
  assert.ok(m.icons.every((i) => i.src.includes("?v=6")), "new logo icon cache version");
  assert.ok(m.shortcuts.every((s) => s.icons[0].src.includes("?v=6")));
});
test("icon files exact sizes", () => {
  assert.deepEqual(pngSize("icons/icon-192.png"), [192, 192]);
  assert.deepEqual(pngSize("icons/icon-512.png"), [512, 512]);
  assert.deepEqual(pngSize("icons/icon-maskable-512.png"), [512, 512]);
  assert.deepEqual(pngSize("icons/apple-touch-icon.png"), [180, 180]);
});
test("service worker offline shell, no oauth/api cache", () => {
  const sw = read("sw.js");
  assert.match(sw, /crosspost96-pwa-v93/);
  assert.match(sw, /offline\.html/);
  assert.match(sw, /Promise\.allSettled/);
  assert.match(sw, /callback/);
  assert.match(sw, /req\.method !== "GET"/);
  assert.match(sw, /skipWaiting/);
  assert.match(sw, /clients\.claim/);
});
test("index links manifest theme and pwa script with only Install app button", () => {
  const html = read("index.html");
  assert.match(html, /rel="manifest" href="manifest\.webmanifest\?v=6"/);
  assert.match(html, /name="theme-color" content="#0a0a0a"/);
  assert.match(html, /apple-touch-icon/);
  assert.match(html, /id="btn-install-app"[^>]*>Install app<\/button>/); assert.doesNotMatch(html, /Install CrossPost96|Install app \(optional\)|msg-install/);
  assert.match(html, /pwa\.min\.js\?v=14/);
  assert.match(read("theme.css"), /\.button\.install-button\{background:var\(--orange\);border-color:var\(--orange\);color:var\(--black\)/);
  const pwa = read("pwa.js");
  assert.match(pwa, /beforeinstallprompt/);
  assert.match(pwa, /register\("sw\.js", \{ updateViaCache: "none" \}\)/);
  assert.doesNotMatch(pwa, /reg\.update/);
  assert.match(pwa, /btn-install-app/); assert.doesNotMatch(pwa, /Add to Home Screen|msg-install/);
});

test("final audit: sw never caches cross-origin api, shortcut anchor real", () => {
  const sw = read("sw.js");
  assert.doesNotMatch(sw, /&& false/);
  assert.match(sw, /url\.origin !== self\.location\.origin && !isIcon/);
  assert.match(sw, /theme\.min\.css\?v=68/);
  assert.match(sw, /app\.min\.js\?v=79/);
  assert.match(sw, /bootstrap-subset\.css\?v=3/);
  const m = JSON.parse(read("manifest.webmanifest"));
  assert.equal(m.shortcuts[0].url, "./index.html#connect-section");
  assert.match(read("index.html"), /id="connect-section"/);
  const pwa2 = read("pwa.js");
  assert.doesNotMatch(pwa2, /msg-install|msg ok|Install CrossPost96 on this device|installed on this device/);
  assert.doesNotMatch(read("index.html"), /msg-install/);
  assert.match(read("index.html"), /id="btn-install-app"[^>]*>Install app<\/button>/); assert.doesNotMatch(read("index.html"), /Install CrossPost96|Install app \(optional\)/);
});
test("pwa splash full logo on app open", () => {
  const html = read("index.html");
  assert.match(html, /id="pwa-splash"/);
  assert.match(html, /data-src="logo-full\.svg\?v=2"/); assert.doesNotMatch(html, /<img src="logo-full/);
  const css = read("theme.css");
  assert.match(css, /@media\(display-mode:standalone\)\{[\s\S]*\.pwa-splash\{/);
  const pwa = read("pwa.js");
  assert.match(pwa, /crosspost96-splash-shown/);
  assert.match(pwa, /setTimeout\(hide, 1800\)/);
  const sw = read("sw.js");
  assert.doesNotMatch(sw, /logo-full/);
  const full = read("logo-full.svg");
  assert.match(full, /data:image\/webp;base64,/);
});

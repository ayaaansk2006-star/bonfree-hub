/* BONFREE service worker — offline shell for the digital stamp card.
   • Pages: network first, cached copy when offline, offline.html as last resort.
   • Static assets (css/js/images/fonts): stale-while-revalidate.
   • Supabase API calls are NEVER cached (stamps must always be live). */
var VERSION = "bf-v2.0.0";
var SHELL = [
  "/", "/index.html", "/card.html", "/rewards.html", "/scan.html", "/offline.html",
  "/css/bf.css", "/css/site.css", "/css/card.css",
  "/js/config.js", "/js/supabase.js", "/js/layout.js", "/js/main.js", "/js/card-core.js", "/js/card-page.js", "/js/rewards-page.js", "/js/pwa.js",
  "/assets/brand/logo.png", "/assets/icons/icon-192.png", "/manifest.webmanifest"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.hostname.endsWith("supabase.co")) return;           // live data only
  if (url.pathname.indexOf("/admin/") === 0 || url.pathname.indexOf("/staff/") === 0) return; // staff tools: always network

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(VERSION).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || caches.match("/offline.html"); });
    }));
    return;
  }

  var cacheable = url.origin === self.location.origin || /fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/.test(url.hostname);
  if (!cacheable) return;
  e.respondWith(caches.open(VERSION).then(function (c) {
    return c.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && (res.ok || res.type === "opaque")) c.put(req, res.clone());
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    });
  }));
});

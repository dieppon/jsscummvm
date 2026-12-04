/*
 * The service worker that makes JS ScummVM an installable app that opens
 * without a connection. It keeps the page's own files -- the page, its
 * scripts, fonts and icons -- as they were last fetched, and gives them
 * back when the network cannot. Online it always asks the network first,
 * so a new version is never held back. The games are not its business:
 * zip.js keeps what has been read of them in IndexedDB, and feeds and
 * archives from other sites go straight to the network.
 */
"use strict";

var CACHE = "jsscummvm-shell-1";
var SCOPE = self.registration.scope;
var SHELL = ["./", "manifest.webmanifest", "favicon.ico", "fonts/LessPerfectDOSVGA.ttf",
             "icons/logo.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", function(e) {
  e.waitUntil(caches.open(CACHE).then(function(cache) {
    // one missing file does not stop the rest
    return Promise.all(SHELL.map(function(path) {
      return cache.add(new URL(path, SCOPE).href).catch(function() {});
    }));
  }).then(function() { return self.skipWaiting(); }));
});

self.addEventListener("activate", function(e) {
  e.waitUntil(caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(k) {
      return k.indexOf("jsscummvm-shell-") == 0 && k != CACHE;
    }).map(function(k) { return caches.delete(k); }));
  }).then(function() { return self.clients.claim(); }));
});

// the page's own files: the page itself, and its scripts, styles, fonts and
// icons -- not the games' archives under games/, nor a part of a file
function isShell(req, url) {
  if (req.method != "GET" || url.origin != self.location.origin) return false;
  if (url.href.indexOf(SCOPE) != 0 || req.headers.has("range")) return false;
  if (req.mode == "navigate") return true;
  if (url.pathname.indexOf("/games/") >= 0) return false;
  return /\.(js|css|ttf|woff2?|png|ico|svg|webmanifest)$/.test(url.pathname);
}

self.addEventListener("fetch", function(e) {
  var req = e.request, url = new URL(req.url);
  if (!isShell(req, url)) return;
  // the page is kept once, whatever its ?feed= and ?game=
  var key = req.mode == "navigate" ? SCOPE : req;
  e.respondWith(fetch(req).then(function(res) {
    if (res.ok && res.type == "basic") {
      var copy = res.clone();
      caches.open(CACHE).then(function(cache) { return cache.put(key, copy); });
    }
    return res;
  }).catch(function() {
    return caches.match(key).then(function(hit) {
      // a script whose ?v= has moved on since: the copy kept of it
      return hit || caches.match(req, {ignoreSearch: true});
    }).then(function(hit) {
      return hit || Response.error();
    });
  }));
});

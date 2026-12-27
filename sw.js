'use strict';
// Keeps the whole app on the phone. Raise V with every new version, so that phones pick it up.
const V = 'training-2.0.0';
const FILES = ['./', 'index.html', 'style.css', 'engine.js', 'extra.js', 'data.js', 'core.js', 'program.js', 'history.js', 'coach.js', 'motion.js', 'store.js', 'app.js', 'ui_program.js', 'ui_progress.js', 'merge.js', 'sync.js', 'start.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-mask.png'];

// One file at a time, with a few tries each: a weak signal must not stop the app from being kept.
async function get(c, f) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(new Request(f, {cache: 'reload'}));
      if (!r.ok) throw new Error(f + ' ' + r.status);
      return await c.put(f, r);
    } catch (e) {
      if (i >= 4) throw e;
      await new Promise(x => setTimeout(x, 400 * i));
    }
  }
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(async c => { for (const f of FILES) await get(c, f); }));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('training-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'use now') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const page = e.request.mode === 'navigate';
  e.respondWith(caches.open(V).then(c => c.match(page ? 'index.html' : e.request, {ignoreSearch: true})).then(r => r || fetch(e.request)));
});

'use strict';
// Keeps the whole app on the phone. Raise V with every new version, so that phones pick it up.
const V = 'training-3.0.0';
const FILES = ['./', 'index.html', 'style.css', 'food.css', 'wide.css', 'words.js', 'nutri.js', 'food.js', 'parse.js', 'kit.js', 'ui_diary.js', 'ui_foods.js', 'ui_scan.js', 'ui_nutri.js', 'ui_trends.js', 'ui_targets.js', 'ui_body.js', 'ui_fast.js', 'food_worker.js', 'foodsync.js', 'engine.js', 'extra.js', 'data.js', 'core.js', 'program.js', 'history.js', 'coach.js', 'motion.js', 'store.js', 'app.js', 'ui_program.js', 'programs.js', 'ui_progress.js', 'merge.js', 'sync.js', 'start.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-mask.png'];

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

const BIG = 'foodlist-1';
async function big(q) {
  const c = await caches.open(BIG), had = await c.match(q, {ignoreSearch: true}); if (had) return had;
  const r = await fetch(q); if (r.ok && r.status === 200) { try { await c.put(q, r.clone()); } catch (e) { /* no room: it still works with internet */ } }
  return r;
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
  // The label reader is big: kept from its first use on, and never thrown away by an update of the app.
  if (u.pathname.includes('/ocr/')) { e.respondWith(big(e.request)); return; }
  // The food lists are kept by food_worker.js itself, in the same place.
  if (u.pathname.includes('/lists/')) return;
  const page = e.request.mode === 'navigate';
  e.respondWith(caches.open(V).then(c => c.match(page ? 'index.html' : e.request, {ignoreSearch: true})).then(r => r || fetch(e.request)));
});

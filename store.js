'use strict';
// Everything is kept in the device's own database (IndexedDB).
const Store = (() => {
  const NAME = 'training', KEEP = 7;
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((ok, bad) => {
      const r = indexedDB.open(NAME, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('main'); r.result.createObjectStore('copies'); };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; r.result.onclose = () => { dbp = null; }; ok(r.result); };
      r.onerror = () => { dbp = null; bad(r.error); };
      r.onblocked = () => { dbp = null; bad(new Error('blocked')); };
    });
    return dbp;
  }
  async function run(stores, mode, fn) {
    const db = await open();
    return new Promise((ok, bad) => {
      const t = db.transaction(stores, mode);
      const req = fn(t);
      t.oncomplete = () => ok(req && 'result' in req ? req.result : undefined);
      t.onerror = t.onabort = () => bad(t.error || new Error('The phone could not save'));
    });
  }
  const load = () => run(['main'], 'readonly', t => t.objectStore('main').get('state'));

  // The state and, once a day, a copy of how it was before that day's first change: written together or not at all.
  async function save(text, day) {
    return run(['main', 'copies'], 'readwrite', t => {
      const main = t.objectStore('main'), copies = t.objectStore('copies');
      const had = copies.getKey(day);
      had.onsuccess = () => {
        if (had.result !== undefined) { main.put(text, 'state'); return; }
        const was = main.get('state');
        was.onsuccess = () => {
          if (was.result) copies.put(was.result, day);
          main.put(text, 'state');
          const all = copies.getAllKeys();
          all.onsuccess = () => {
            const days = all.result.filter(k => /^\d{4}-/.test(k)).sort();
            days.slice(0, Math.max(0, days.length - KEEP)).forEach(k => copies.delete(k));
          };
        };
      };
    });
  }
  // Before something replaces everything: keep what was there.
  const keep = text => run(['copies'], 'readwrite', t => t.objectStore('copies').put(text, 'replaced'));
  const copies = () => run(['copies'], 'readonly', t => t.objectStore('copies').getAllKeys());
  const copy = k => run(['copies'], 'readonly', t => t.objectStore('copies').get(k));
  const clear = () => run(['main', 'copies'], 'readwrite', t => { t.objectStore('main').delete('state'); return t.objectStore('copies').clear(); });
  // Things about this device only, such as the link for syncing. Never part of a backup.
  const meta = (k, v) => (v === undefined ? run(['main'], 'readonly', t => t.objectStore('main').get('meta-' + k)) : run(['main'], 'readwrite', t => (v === null ? t.objectStore('main').delete('meta-' + k) : t.objectStore('main').put(v, 'meta-' + k))));
  return {load, save, keep, copies, copy, clear, meta};
})();

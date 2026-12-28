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
      t.onerror = t.onabort = e => bad(t.why || t.error || (e && e.target && e.target.error) || new Error('The phone could not save'));
    });
  }
  // Something that refuses inside an answer: the whole thing is off, and it is said why.
  const sure = (t, fn) => { try { fn(); } catch (e) { t.why = e; t.abort(); } };
  const load = () => run(['main'], 'readonly', t => t.objectStore('main').get('state'));

  // The state and, once a day, a copy of how it was before that day's first change: written together or not at all.
  // was: what should be stored now. When another window stored something else, nothing is written and that is what you get back.
  async function save(text, day, was) {
    const back = {result: undefined};
    return run(['main', 'copies'], 'readwrite', t => {
      const main = t.objectStore('main'), now = main.get('state');
      now.onsuccess = () => { if (was !== undefined && (now.result || '') !== was) back.result = now.result || ''; else sure(t, () => write(t, text, day)); };
      return back;
    });
  }
  function write(t, text, day) {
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
  }
  // Before something replaces everything: keep what was there.
  const keep = text => run(['copies'], 'readwrite', t => t.objectStore('copies').put(text, 'replaced'));
  const copies = () => run(['copies'], 'readonly', t => t.objectStore('copies').getAllKeys());
  const copy = k => run(['copies'], 'readonly', t => t.objectStore('copies').get(k));
  const clear = () => run(['main', 'copies'], 'readwrite', t => { t.objectStore('main').delete('state'); return t.objectStore('copies').clear(); });
  // Things about this device only, such as the link for syncing. Never part of a backup.
  const meta = (k, v) => (v === undefined ? run(['main'], 'readonly', t => t.objectStore('main').get('meta-' + k)) : run(['main'], 'readwrite', t => (v === null ? t.objectStore('main').delete('meta-' + k) : t.objectStore('main').put(v, 'meta-' + k))));
  // The food diary: small documents and photos, each under its own name.
  const get = k => run(['main'], 'readonly', t => t.objectStore('main').get(k)), keys = () => run(['main'], 'readonly', t => t.objectStore('main').getAllKeys());
  const put = (k, v) => run(['main'], 'readwrite', t => t.objectStore('main').put(v, k)), del = k => run(['main'], 'readwrite', t => t.objectStore('main').delete(k));
  // Together or not at all. Before the first change of a day, how it was is kept too ('' = it was not there yet), for the last 7 days with changes.
  // rev: a mark that says which tab stored last. Gives back the mark that was there before.
  // only: [mark]: nothing is written when the mark there before is another one.
  async function putAll(l, day, rev, only) {
    const write = keep => run(['main'], 'readwrite', t => {
      const m = t.objectStore('main'), before = m.get('food-rev'), go = () => { if (rev) m.put(rev, 'food-rev'); l.forEach(([k, v]) => {
        if (!keep) { m.put(v, k); return; }
        const at = 'old-' + k + '|', had = m.getKey(at + day);
        had.onsuccess = () => {
          if (had.result !== undefined) { m.put(v, k); return; }
          const was = m.get(k);
          was.onsuccess = () => {
            m.put(was.result || '', at + day); m.put(v, k);
            const all = m.getAllKeys(IDBKeyRange.bound(at, at + '~')); all.onsuccess = () => all.result.slice(0, Math.max(0, all.result.length - KEEP)).forEach(x => m.delete(x));
          };
        };
      }); };
      before.onsuccess = () => { if (!only || before.result === only[0]) sure(t, go); };
      return before;
    });
    try { return await write(true); } catch (e) {
      // No room left: what you just did is worth more than the copies of earlier days.
      if (!e || !/quota/i.test(e.name + ' ' + e.message)) throw e;
      const old = (await keys()).filter(k => typeof k === 'string' && k.startsWith('old-')); await putMany(old.map(k => [k, null])); return write(false);
    }
  }
  // Several things at once, without copies. null removes.
  const putMany = l => run(['main'], 'readwrite', t => { const m = t.objectStore('main'); l.forEach(([k, v]) => { if (v === null) m.delete(k); else m.put(v, k); }); });
  return {load, save, keep, copies, copy, clear, meta, get, put, del, keys, putAll, putMany};
})();

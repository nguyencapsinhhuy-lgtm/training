'use strict';
// Keeps the food and body documents and the photos the same on all devices: food/<name>.json and photos/<id>.jpg in the private
// repository that sync.js is linked to. Also: food in backups, and going back to an earlier day.
// Rules that protect the data: what comes in is stored first and only then noted as "the same on both"; a file on GitHub is only
// replaced when it is exactly the one we put our changes together with (its sha); a document that could not be read never counts as emptied.
const FoodSync = (() => {
  const {$, esc, toast, show, close, acts} = UI, NAME = /^[a-z][a-z0-9-]{0,40}$/, ID = /^[\w-]{1,60}$/, STEADY = 90000, LATE = 600000, LOOSE = 864e5;
  let ok = false, R = {}, top = null, trouble = '', lastBad = '', unread = {}, got = new Set();
  const all = () => Food.all(), sleep = ms => new Promise(r => setTimeout(r, ms)), isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const first = {foods: 0, set: 1, photos: 2}, order = l => l.sort((a, b) => (a in first ? first[a] : 9) - (b in first ? first[b] : 9) || (a < b ? 1 : -1));      // a diary that arrives before its foods would show gaps

  // ------------------------------------------------------------ what was last the same on both, per document: {sha, text, t (ours then), bt (its own), seen}
  async function records(k) {
    const to = k.owner + '/' + k.repo, was = (await Store.meta('foodsync')) || null;
    if (was && was.to === to) { if (top && top.n === was.n && top.to === to) return; top = was; }
    const ks = (await Store.keys()).filter(x => typeof x === 'string' && x.startsWith('meta-foodsync-'));
    if (!was || was.to !== to) { await Store.putMany(ks.map(x => [x, null])); top = {to: to, n: 0, etag: '', up: {}, known: [], gone: {}, odd: {}}; R = {}; return; }
    const v = await Promise.all(ks.map(x => Store.get(x))); R = {}; ks.forEach((x, i) => { R[x.slice(14)] = v[i]; });
  }
  const note = names => { top.n = Date.now() + Math.random(); return Store.putMany([['meta-foodsync', top]].concat((names || []).map(n => ['meta-foodsync-' + n, R[n]]))); };
  const record = (sha, text, t, bt, was) => ({sha: sha, text: text, t: t, bt: bt, seen: ((was && was.seen) || []).filter(x => x !== sha).concat([sha]).slice(-40)});

  // ------------------------------------------------------------ one round. false: not now, a panel is open
  async function round(k, api) {
    if (!ok) return true;
    if (UI.busy() && !document.hidden) return false;
    await Food.saved(); await records(k); trouble = '';
    // Another tab stored something that this one has not taken over yet: never build on what is old here.
    if (!Food.owed && (await Store.get('food-rev')) !== Food.rev) { await take(); if (!UI.busy()) UI.draw(); }
    for (let i = 0; ; i++) {
      const l = await listing(k, api), wait = await incoming(k, api, l.files), more = await outgoing(k, api, l.files, wait);
      if (!more) {
        if (l.files && l.etag && !wait.size && Object.keys(l.files).every(n => R[n] && R[n].sha === l.files[n])) { if (top.etag !== l.etag) { top.etag = l.etag; await note(); } }
        if (wait.busy) return false;
        break;
      }
      if (i >= 9) throw new Error('Other devices keep writing');
      top.etag = ''; await sleep(200 * (i + 1) * (.5 + Math.random()));
    }
    await pictures(k, api);
    return true;
  }
  // {files: {name: sha}, etag}; files null: nothing new since the last complete round
  async function listing(k, api) {
    const r = await api.call(k, '/contents/food', {headers: top.etag ? {'If-None-Match': top.etag} : {}});
    if (r.status === 304) return {files: null}; if (r.status === 404) return {files: {}};
    api.check(r); const j = await r.json(), files = {};
    if (Array.isArray(j)) j.forEach(x => { const n = /^(.+)\.json$/.exec(x.name); if (n && NAME.test(n[1])) files[n[1]] = x.sha; });
    return {files: files, etag: r.headers.get('etag')};
  }
  // GitHub can hand out an older list for a moment. What was here before, or is older than what both had, is believed only once it stays.
  function stale(n, sha) { const o = top.odd = top.odd || {}; if (!o[n] || o[n].sha !== sha) o[n] = {sha: sha, at: Date.now()}; return Date.now() - o[n].at < STEADY; }

  // Gives back the names that have to wait.
  async function incoming(k, api, files) {
    const wait = new Set(); if (!files) return wait;
    const news = order(Object.keys(files).filter(n => !R[n] || R[n].sha !== files[n])), text = {};
    if (!news.length) return wait;
    const get = news.filter(n => { if (unread[files[n]]) { wait.add(n); trouble = 'Part of your food data on GitHub cannot be read, and was left as it is: ' + n + '.'; return false; } if (R[n] && R[n].seen.includes(files[n]) && stale(n, files[n])) { wait.add(n); return false; } return true; });
    // By its sha: always exactly that version, and no limit of 1 MB.
    for (let i = 0; i < get.length; i += 6) await Promise.all(get.slice(i, i + 6).map(async n => { const r = await api.call(k, '/git/blobs/' + files[n], {headers: {Accept: 'application/vnd.github.raw+json'}}); api.check(r); text[n] = await r.text(); }));
    await Food.saved();
    if (UI.busy()) { get.forEach(n => wait.add(n)); wait.busy = true; return wait; }
    // From here to the last put nothing else can happen in between.
    const done = []; let seen = false;
    get.forEach(n => {
      let x = null; try { x = JSON.parse(text[n]); if (n.startsWith('prog-') && typeof x.x === 'string') JSON.parse(x.x); } catch (e) { x = null; }
      if (!isObj(x)) { unread[files[n]] = 1; wait.add(n); trouble = 'Part of your food data on GitHub cannot be read, and was left as it is: ' + n + '.'; return; }
      const rec = R[n]; if (rec && (x.t || 0) < rec.bt && stale(n, files[n])) { wait.add(n); return; }
      const theirs = Food.whole(n, x), mine = all()[n] && all()[n].t ? all()[n] : null, base = rec && rec.text ? Food.whole(n, JSON.parse(rec.text)) : Food.blank(n);
      let out = theirs, clean = true; const bt = x.t || 0;
      if (mine && !(rec && rec.t === mine.t) && !(rec && Merge.like(mine, base))) { out = Merge.tree(base, JSON.parse(JSON.stringify(mine)), theirs, (mine.t || 0) > bt); clean = Merge.like(out, theirs); }
      if (clean) { out = theirs; out.t = Math.max(bt, (mine && mine.t) || 0) || 1; }
      // A picture that the other device had removed, but that is used here: send it again.
      else { const had = refs({[n]: theirs}); refs({[n]: out}).forEach(i => { if (!had.has(i)) delete top.up[i]; }); }
      if (!mine || !Merge.like(out, mine)) { Food.put(n, out); seen = true; } else out = mine;      // the same already: nothing to store
      if (top.odd) delete top.odd[n];
      done.push([n, record(files[n], text[n], clean ? out.t : 0, bt, rec)]);
    });
    if (seen) UI.draw();
    await Food.saved(); if (Food.owed) throw new Error('not stored here, so not counted as the same');
    done.forEach(x => { R[x[0]] = x[1]; }); await note(done.map(x => x[0]));
    return wait;
  }
  // true: another device was first, look again.
  async function outgoing(k, api, files, wait) {
    for (const n of order(Object.keys(all()))) {
      if (!NAME.test(n) || wait.has(n) || !all()[n] || !all()[n].t || Food.lost.has(n)) continue;
      let rec = R[n];
      if (files && rec && rec.sha && !(n in files)) {      // gone from the repository, or the list is behind
        const r = await api.call(k, '/contents/food/' + n + '.json'); if (r.status !== 404) { api.check(r); continue; } rec = R[n] = Object.assign({}, rec, {sha: '', t: 0});
      }
      const d = all()[n]; if (rec && rec.t === d.t) continue;
      if (rec && rec.sha && Merge.like(d, Food.whole(n, JSON.parse(rec.text)))) { rec.t = d.t; await note([n]); continue; }
      if (rec && d.t <= rec.bt) d.t = rec.bt + 1;      // every next version is newer than the one before, also with a clock that is behind
      const t = d.t, text = JSON.stringify(d), b = {message: 'Food and body ' + new Date().toISOString().slice(0, 16).replace('T', ' '), content: api.enc64(new TextEncoder().encode(text))}; if (rec && rec.sha) b.sha = rec.sha;
      const r = await api.call(k, '/contents/food/' + n + '.json', {method: 'PUT', body: JSON.stringify(b)});
      if (r.status === 409 || r.status === 422) return true;
      if (r.status === 404) throw new api.Stop('The access key may not write. It needs Contents: Read and write.');
      api.check(r);
      R[n] = record((await r.json()).content.sha, text, t, t, rec); await note([n]);
    }
    return false;
  }

  // The sets logged in a program that the other device switched away from go into its stored copy. false: not now
  async function fold(k, api, base, s) {
    return await round(k, api) && (!await stow(base, s) || round(k, api));
  }
  // The same on this device alone, when another window switched. true: something was added
  async function stow(base, s) {
    const id = Merge.line(s), n = 'prog-' + id, had = all()[n]; if (!ID.test(id)) return false;
    const when = new Date(s.touched || Date.now()), c = JSON.parse(JSON.stringify(s)), text = JSON.stringify(Core.park(c, Core.compute(c, when), when)); let x = text; if (had && had.x) { const t = JSON.parse(had.x); x = Merge.program(base && Merge.line(base) === id ? JSON.stringify(base) : '', text, had.x, (s.touched || 0) > (t.touched || 0)); }
    const bare = q => { const o = JSON.parse(q); delete o.touched; delete o.changed; delete o.line; return o; };
    if (had && had.x && (had.x === x || Merge.eq(bare(had.x), bare(x)))) return false; Food.change(w => { const p = w(n); Object.assign(p, {y: 'p', n: p.n || s.name, at: Math.max(p.at || 0, s.touched || 0) || 1, x: x}); }); let p; do { p = Food.saved(); await p; } while (Food.saved() !== p); if (Food.owed) throw new Error('not stored');
    return true;
  }

  // ------------------------------------------------------------ photos: sent once, fetched when shown, removed some minutes after nothing uses them any more
  function refs(D) { const s = new Set(), add = i => { if (typeof i === 'string' && ID.test(i)) s.add(i); }; Object.entries(D || all()).forEach(([n, x]) => { if (n === 'photos') Object.keys(x.p || {}).forEach(add); Object.values(x.d || {}).forEach(d => Object.values((d && d.e) || {}).forEach(e => { if (e && Array.isArray(e.ph)) e.ph.forEach(add); })); }); return s; }
  const path = i => '/contents/photos/' + i + '.jpg';
  async function pictures(k, api) {
    const r = refs(), now = Date.now(), was = JSON.stringify([top.up, top.known, top.gone]), here = new Set(await Store.keys()); let n = 0;
    got.forEach(i => { top.up[i] = 1; }); got.clear();
    top.known.forEach(i => { if (!r.has(i) && !top.gone[i]) top.gone[i] = now; }); Object.keys(top.gone).forEach(i => { if (r.has(i)) delete top.gone[i]; }); top.known = [...r];
    try {
      for (const i of r) {
        if (top.up[i] || !here.has('photo-' + i)) continue; if (n >= 15) { Sync.soon(20000); break; }
        const p = await Store.get('photo-' + i); if (!(p instanceof Blob)) continue; n++;
        const x = await api.call(k, path(i), {method: 'PUT', body: JSON.stringify({message: 'Photo', content: api.enc64(new Uint8Array(await p.arrayBuffer()))})});
        if (x.status === 409) { Sync.soon(3000); break; } if (x.status !== 422) api.check(x); top.up[i] = 1;      // 422: it is there already
      }
      for (const i of Object.keys(top.gone)) {
        if (now - top.gone[i] < LATE) continue;
        const x = await api.call(k, path(i)); if (x.status !== 404) { api.check(x); const y = await api.call(k, path(i), {method: 'DELETE', body: JSON.stringify({message: 'Photo removed', sha: (await x.json()).sha})}); if (y.status === 409 || y.status === 422) break; if (y.status !== 404) api.check(y); }
        delete top.gone[i]; delete top.up[i];
      }
    } finally { if (JSON.stringify([top.up, top.known, top.gone]) !== was) await note(); }
  }
  const asking = {};
  // The picture as a Blob, or null when it is not on this device and cannot be fetched now.
  function photo(i) {
    if (!ID.test(i || '')) return Promise.resolve(null);
    return asking[i] || (asking[i] = (async () => {
      const had = await Store.get('photo-' + i); if (had instanceof Blob) return had;
      const s = Sync.api(); if (!s || !navigator.onLine) return null;
      const r = await s.call(s.k, path(i), {headers: {Accept: 'application/vnd.github.raw+json'}}); if (!r.ok) return null;
      const b = new Blob([await r.arrayBuffer()], {type: 'image/jpeg'}); try { await Store.put('photo-' + i, b); got.add(i); } catch (e) { /* no room: shown, not kept */ } return b;
    })().catch(() => null).finally(() => { delete asking[i]; }));
  }
  // Pictures on this device that nothing uses for a day.
  async function tidy() {
    if (!ok || Food.lost.size) return; const r = refs(), was = (await Store.meta('loose')) || {}, now = Date.now(), next = {};
    for (const x of await Store.keys()) { if (typeof x !== 'string' || !x.startsWith('photo-')) continue; const i = x.slice(6); if (r.has(i)) continue; if (was[i] && now - was[i] > LOOSE) await Store.del(x); else next[i] = was[i] || now; }
    await Store.meta('loose', next);
  }

  // ------------------------------------------------------------ backups
  const count = x => { let days = 0, last = '', bio = 0; Object.entries(x || {}).forEach(([n, d]) => { if (/^m-/.test(n)) Object.entries(d.d || {}).forEach(([k, y]) => { if (y && Object.keys(y.e || {}).length) { days++; if (k > last) last = k; } }); if (/^bio-/.test(n)) bio += Object.keys(d.e || {}).length; }); return {days: days, last: last, bio: bio, own: Object.keys(((x || {}).foods || {}).f || {}).filter(i => i.charAt(0) === 'O').length + Object.keys(((x || {}).foods || {}).r || {}).length, pics: refs(x || {}).size}; };
  const words = x => { const c = count(x), p = (n, a, b) => (n ? n + ' ' + (n === 1 ? a : b) : ''); return [p(c.days, 'day', 'days') + (c.days ? ' with food, the last on ' + fmt_(Core.dateOf(c.last), 'EEE d MMM') + ' ' + c.last.slice(0, 4) : ''), p(c.bio, 'measurement', 'measurements'), p(c.own, 'own food or recipe', 'own foods and recipes')].filter(Boolean).join(', ') || 'nothing yet'; };
  const any = () => { const c = count(all()); return !!(c.days || c.bio || c.own || c.pics || Object.keys((all().fast || {}).f || {}).length || (all().set && all().set.t)); };
  const progs = () => Object.keys(all()).filter(n => n.startsWith('prog-')), away = x => { Object.keys(x).forEach(n => { if (n.startsWith('prog-')) delete x[n]; }); return x; };
  const touched = () => Object.values(all()).reduce((a, x) => Math.max(a, x.t || 0), 0);
  const b64 = b => new Promise((r, bad) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1] || ''); f.onerror = () => bad(f.error); f.readAsDataURL(b); });
  // The training log with everything of food and body in it. {text, missing: photos that could not be had}
  async function pack(state, pics) {
    if (!any() && !progs().length) return {text: JSON.stringify(state), missing: 0};
    const x = Object.assign({}, state, {v: 3, was: state.v, food: Food.backup()}); let missing = 0;      // v 3: version 2.0 says "update first" instead of opening half of it
    if (pics) { x.photos = {}; for (const i of refs()) { const b = await photo(i); if (b) x.photos[i] = await b64(b); else missing++; } }
    return {text: JSON.stringify(x), missing: missing};
  }
  // Takes the food part out of a backup: {text (the training log), food, photos} or {msg}
  function unpack(text) {
    let x; try { x = JSON.parse(text); } catch (e) { return {text: text}; }
    if (!isObj(x) || x.v !== 3 || !isObj(x.food)) return {text: text};
    // One bad value is repaired or left out; a whole part that is broken is said.
    const f = {}, good = Object.entries(x.food).every(([n, d]) => { if (!isObj(d)) return false; if (NAME.test(n)) f[n] = Food.whole(n, d); return true; });
    if (!good) return {msg: 'The food part of this backup is damaged, so it was not opened.'};
    const p = x.photos; delete x.food; delete x.photos; x.v = x.was || 2; delete x.was; return {text: JSON.stringify(x), food: f, photos: isObj(p) ? p : null};
  }
  // Everything as in x; what x does not have goes away. How it was is kept first, or nothing happens.
  async function bring(x, pics) {
    await Food.saved(); await Store.put('food-replaced', JSON.stringify({at: Date.now(), food: Food.backup()}));
    for (const i of Object.keys(pics || {})) if (ID.test(i)) { const s = atob(pics[i]), b = new Uint8Array(s.length); for (let j = 0; j < s.length; j++) b[j] = s.charCodeAt(j); await Store.put('photo-' + i, new Blob([b], {type: 'image/jpeg'})); }
    const D = all(), names = new Set(Object.keys(D).concat(Object.keys(x)).filter(n => NAME.test(n) && !n.startsWith('prog-')));      // your stored programs are not part of food: they stay
    Food.change(w => names.forEach(n => { const t = w(n).t || 0; D[n] = Food.whole(n, JSON.parse(JSON.stringify(x[n] || {}))); D[n].t = t; }));
    await Food.saved(); UI.draw(); if (Food.owed) throw new Error('not stored');
  }
  // ---- how it was at the start of a day
  async function days() { const s = new Set(); (await Store.keys()).forEach(k => { const m = typeof k === 'string' && /^old-doc-.+\|(\d{4}-\d\d-\d\d)$/.exec(k); if (m) s.add(m[1]); }); return [...s].sort().reverse().slice(0, 7); }
  async function at(day) {
    const x = Food.backup(), firstOf = {}; (await Store.keys()).filter(k => typeof k === 'string').sort().forEach(k => { const m = /^old-doc-(.+)\|(.+)$/.exec(k); if (m && m[2] >= day && !firstOf[m[1]]) firstOf[m[1]] = k; });
    for (const n of Object.keys(firstOf)) { const t = await Store.get(firstOf[n]); if (t) x[n] = JSON.parse(t); else delete x[n]; } return away(x);
  }
  async function fill() {
    const el = $('foodcopies'); if (!el) return; const l = await days(), r = await Store.get('food-replaced');
    if ($('foodcopies')) $('foodcopies').innerHTML = !l.length && !r && !any() ? '' : '<h3>Food and body</h3>' + UI.list((r ? [{act: 'foodcopy', v: 'replaced', t: 'What was here before the last replacement'}] : []).concat(l.map(d => ({act: 'foodcopy', v: d, t: 'Before your first change on ' + fmt_(Core.dateOf(d), 'EEE d MMM')})))) + (any() ? '<button class="btn wide" data-act="foodclear">Clear food and body</button>' : '');
  }
  const linked = () => (Sync.on ? ' This also happens on your linked devices.' : ''); let picked = null;
  const ask = (title, sub, button, x, said) => { picked = {x: x, said: said}; show('<h2 id="sheet-title">' + esc(title) + '</h2>' + sub.map(s => '<p class="sub">' + esc(s) + '</p>').join('') + '<div class="row"><button class="btn" data-act="close">Keep what I have</button><button class="btn main" data-act="foodbring">' + esc(button) + '</button></div>', {kind: 'food'}); };
  Object.assign(acts, {
    foodcopy: async b => { try { const v = b.dataset.v, x = v === 'replaced' ? away(JSON.parse(await Store.get('food-replaced')).food) : await at(v); ask('Go back with food and body?', ['Now: ' + words(all()) + '.', 'Then: ' + words(x) + '.', 'Your training log stays as it is. You can come back to what you have now.' + linked()], 'Go back', x, 'Food and body are back to how they were.'); } catch (e) { toast('That copy could not be opened. Nothing was changed.'); } },
    foodclear: () => ask('Clear food and body?', ['This removes ' + words(all()) + ', your targets, fasts and photos.' + linked(), 'Your training log stays. You can go back to this later under Programs and backups.'], 'Clear', {}, 'Food and body are cleared.'),
    foodbring: async () => { const p = picked; picked = null; close(); if (!p) return; try { await bring(p.x); toast(p.said); fill(); } catch (e) { toast(Food.owed ? 'The phone could not store this. Free up some space.' : 'The phone could not keep a copy of what you have, so nothing was changed.'); } }
  });

  // ------------------------------------------------------------ start, and other tabs of this app
  const waiting = one => ok && Object.keys(all()).some(n => (!one || n.startsWith(one)) && all()[n].t && (!R[n] || R[n].t !== all()[n].t));
  let busy = false, more = false;
  async function take() { let p; do { p = Food.saved(); await p; await Food.load(); } while (Food.saved() !== p); }
  // Another tab stored something: take it over at once, or the next change here would undo it.
  async function reread() {
    more = true; if (busy || Food.owed) return; busy = true;
    try { while (more) { more = false; await take(); } } catch (e) { /* next time */ } finally { busy = false; }
    const paint = () => { if (UI.busy()) setTimeout(paint, 700); else { UI.draw(); Sync.absorb().catch(() => {}); } }; paint();
  }
  async function start() {
    // A document that could not be read: from the last common copy, or from the copy of the day.
    for (const n of [...Food.lost]) {
      let x = null; const rec = await Store.meta('foodsync-' + n); try { x = JSON.parse(rec.text); } catch (e) { /* not linked */ }
      if (!x) { const ks = (await Store.keys()).filter(k => typeof k === 'string' && k.startsWith('old-doc-' + n + '|')).sort().reverse(); for (const k of ks) { try { x = JSON.parse(await Store.get(k)); break; } catch (e) { /* an earlier one */ } } }
      if (rec) await Store.putMany([['meta-foodsync-' + n, null]]);      // no common state any more: everything is put together, nothing removed
      if (isObj(x)) { Food.put(n, x); await Food.saved(); } Food.lost.delete(n);
    }
    if (Food.chan) Food.chan.onmessage = reread;
    Food.told = () => { if (Food.bad !== lastBad) { lastBad = Food.bad; UI.status(); } if (!Food.bad && waiting()) Sync.soon(); };
    ok = true; setTimeout(() => tidy().catch(() => {}), 45000);
  }
  return {round, fold, stow, waiting, start, photo, pack, unpack, bring, words, any, touched, fill, tidy, refs, get trouble() { return trouble; }, get ready() { return ok; }};
})();
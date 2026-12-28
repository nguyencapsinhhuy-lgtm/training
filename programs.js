'use strict';
// Several programs next to each other. The one you train with is UI.S; every other one is a document of its own ('prog-' + id), so that
// syncing sends only what changed. x: the program as text, as it was when you left it. gone: deleted at. drop: its sets do not count either.
// Your history is all of them together (History.together): a deleted program keeps counting unless you chose otherwise.
const Programs = (() => {
  const {esc, toast, acts} = UI, DOC = 'prog-', isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const cache = {};                       // id: {x, S, C, own}: a stored program worked out, as it stands
  let parking = null, look = '', back = '', offer = null, warmed = false;
  const me = () => Core.pid(UI.S), doc = i => Food.all()[DOC + i], many = (n, a, b) => n + ' ' + (n === 1 ? a : b);

  // ------------------------------------------------------------ what is stored
  const ids = () => { const l = Object.keys(Food.all()).filter(k => k.startsWith(DOC) && Food.all()[k].x).map(k => k.slice(DOC.length)); if (parking && !l.includes(parking.id)) l.push(parking.id); return l.filter(i => i !== me()); };
  const gone = i => { const d = doc(i); return !(parking && parking.id === i) && !!d && d.gone >= (d.at || 0); };
  const at = i => (parking && parking.id === i ? Date.now() : (doc(i) && doc(i).at) || 0);
  function work(S) { const C = Core.compute(S, Core.dayOf(S)); return {S: S, C: C, own: History.all(S, C)}; }
  // Your equipment, as text: a stored program is read again when it changed, because its exercises may follow.
  const gearNow = () => JSON.stringify([Core.editsOf(UI.S).map(e => e.id), UI.S.setup.equip]);
  // null when it cannot be read: then it is left as it is, and not shown.
  function get(i) {
    if (parking && parking.id === i) return parking;
    const d = doc(i), c = cache[i]; if (!d || !d.x) return null; const g = gearNow(), known = c && c.x === d.x; if (known && (!c.S || c.g === g)) return c.S ? c : null;
    try { const S = Core.normal(JSON.parse(d.x)); S.line = Object.assign({at: 1}, S.line, {id: i}); S.body = []; Core.gearTake(S, UI.S); cache[i] = known ? {S: S, C: Core.compute(S, Core.dayOf(S)), own: c.own, x: d.x, g: g} : Object.assign(work(S), {x: d.x, g: g}); } catch (e) { cache[i] = {x: d.x}; }
    return cache[i].S ? cache[i] : null;
  }
  const list = () => ids().filter(i => !gone(i) && get(i)).sort((a, b) => at(b) - at(a));
  const deleted = () => ids().filter(i => gone(i) && get(i)).sort((a, b) => doc(b).gone - doc(a).gone);

  // ------------------------------------------------------------ the history of the others, worked out one by one while nothing else happens
  const ready = () => ids().every(i => (parking && parking.id === i) || (doc(i) && doc(i).drop) || (cache[i] && cache[i].x === doc(i).x));
  // For the history a program counts as it is; its equipment does not matter there.
  const seen = i => (parking && parking.id === i ? parking : cache[i] && cache[i].S && cache[i].x === (doc(i) || {}).x ? cache[i] : get(i));
  const others = all => ids().filter(i => !(doc(i) && doc(i).drop)).map(i => (all || (parking && parking.id === i) || (cache[i] && cache[i].x === (doc(i) || {}).x) ? seen(i) : null)).filter(Boolean).map(c => ({id: Core.pid(c.S), name: c.S.name, S: c.S, own: c.own}));
  let timer = 0;
  function warm() {
    if (timer || !UI.S || ready()) return;
    const step = () => { timer = 0; const i = ids().find(q => !(parking && parking.id === q) && doc(q) && !(cache[q] && cache[q].x === doc(q).x)); if (!i || !UI.S) { gather(); UI.again(); return; } get(i); timer = setTimeout(step, 15); };
    timer = setTimeout(step, warmed ? 0 : 60); warmed = true;
  }
  // Equipment that only a stored program has, joins your list.
  function gather() { if (!UI.S || UI.S.sample) return; if (list().reduce((n, i) => n + Core.gearGather(UI.S, get(i).S), 0)) UI.keep(); }
  // Changes when a stored program does.
  const stamp = () => ids().map(i => i + ((doc(i) || {}).t || 0) + (parking && parking.id === i ? 'p' : '')).join() + ready();
  // Everything you did, in all programs. now: do not wait for the ones that are still to come.
  function hist(S, C, now) { if (!now && !ready()) warm(); return History.together(S, C, others(now)); }

  // ------------------------------------------------------------ storing one
  // Text of a program for its document. What is shared stays out.
  const textOf = S => { const o = Object.assign({}, S, {v: 3, body: []}); Core.SHARED.forEach(k => { delete o[k]; }); return JSON.stringify(o); };
  function write(w, i, S, x, when) { const d = w(DOC + i); d.y = 'p'; d.n = S.name; d.x = x; d.at = Math.max(when || Date.now(), (d.at || 0) + 1, (d.gone || 0) + 1); delete d.gone; delete d.drop; }
  function put(p) { const i = p.id, S = p.S; S.setup = Object.assign({}, S.setup); Core.gearTake(S, UI.S); let x = textOf(S); const d = doc(i), src = d && d.x ? JSON.parse(d.x).touched || 0 : 0;
    // Another window or device stored a newer version since this one went on from it: put together, never written over.
    if (d && d.x && src !== ((S.line && S.line.src) || 0)) x = Merge.program('', x, d.x, true); else cache[i] = {x: x, S: S, C: p.C, own: p.own, g: gearNow()};
    Food.change(w => write(w, i, S, x)); return i; }
  // The log says 3 from the first stored program on: version 2.0 then asks for an update instead of mixing programs.
  function mark() { UI.S.v = 3; if (!UI.S.line) UI.S.line = {id: 'first', at: 1}; }

  // ------------------------------------------------------------ switching. The screen first, storing right after.
  const next = {};                        // id: {x, day, S, C}: ready to go on with today
  function prepare(i) {
    const c = get(i); if (!c) return null; const day = Core.isoOf(new Date()), x = parking && parking.id === i ? parking : c.x, g = gearNow();
    if (next[i] && next[i].x === x && next[i].g === g && next[i].day === day) return next[i];
    const S = Core.resume(clone_(c.S), c.C, new Date()); return (next[i] = {x: x, g: g, day: day, S: S, C: Core.compute(S, new Date())});
  }
  function swapIn(S, C) {
    UI.flush();                          // the program left before this one is stored first
    const was = UI.S, wasC = UI.C, from = me();
    mark(); const P = Core.park(was, wasC, new Date()); let own = null; parking = {id: from, S: P, C: wasC, get own() { return own || (own = History.all(P, wasC)); }};
    Core.SHARED.forEach(k => { if (was[k] !== undefined) S[k] = was[k]; else delete S[k]; }); Core.gearTake(S, was);
    const src = S.touched || 0; S.body = was.body; S.v = 3; S.touched = was.touched; S.changed = Date.now(); S.line = {id: Core.pid(S), at: Math.max(Date.now(), ((was.line && was.line.at) || 0) + 1), src: src};      // src: the stored version it goes on from (sync.js)
    look = ''; back = from; weigh(from, S, C); delete next[Core.pid(S)];
    UI.become(S, C, () => { const p = parking; if (p) { put(p); parking = null; } setTimeout(() => { if (UI.S && back === from && from !== me()) prepare(from); }, 600); });
    return from;
  }
  function to(i, said) {
    if (i === me()) return true; UI.flush(); const p = prepare(i); if (!p) { toast('This program could not be opened. Nothing was changed.'); return false; }
    swapIn(p.S, p.C); toast(said || 'You are on ' + UI.S.name + ' now, ' + where(UI.S, UI.C).toLowerCase(), false, {act: 'p-back', t: 'Go back'}); return true;
  }
  // The most recent document is stored before the log itself, so a program is never in neither of them.
  async function safe() { await Food.saved(); if (Food.owed && Object.keys(Food.all()).some(k => k.startsWith(DOC))) { await Food.resave(); if (Food.owed) throw new Error('programs'); } }

  // ------------------------------------------------------------ the same exercise with another weight
  function weigh(from, S, C) {
    const c = get(from), l = Core.otherWeights(c, {S: S, C: C}), key = 'w|' + from + '|' + l.map(x => x.id + x.kg).join();
    offer = l.length && !(S.hush || {})[key] ? {from: from, name: c.S.name, l: l, key: key, me: Core.pid(S)} : null;
  }
  const kg = x => UI.n2(x) + ' kg';
  function offerHtml() {
    if (!offer || offer.me !== me() || look) return '';
    const l = offer.l, line = x => '<li><span>' + esc(x.name) + '</span><b>' + (x.now ? kg(x.now) : 'No weight') + ' → ' + kg(x.kg) + '</b></li>';
    return '<section class="card advice info" data-k="p-offer"><header><div><h2>Take over your weights?</h2></div><button class="menu" data-act="p-leave" aria-label="Close this question">✕</button></header><p>' + many(l.length, 'exercise is', 'exercises are') + ' in ' + esc(offer.name) + ' too, with another weight.' + (l.some(x => Math.abs(x.thereReps - x.reps) > 2) ? ' Where the reps differ, the weight is worked out for the reps here.' : '') + '</p><ul class="p-kg">' + l.slice(0, 5).map(line).join('') + '</ul>' + (l.length > 5 ? '<p>And ' + (l.length - 5) + ' more.</p>' : '') +
      '<div class="row"><button class="btn" data-act="p-leave">Keep these</button><button class="btn main" data-act="p-take">Take them over</button></div></section>';
  }

  // ------------------------------------------------------------ looking at another program without switching. Every form of the Program tab then works on that one.
  const lookC = () => { if (look && (look === me() || gone(look) || !get(look))) look = ''; return look ? get(look) : null; };
  function lookS() { const c = lookC(); if (c && c.S.prefs !== UI.S.prefs) c.S.prefs = UI.S.prefs; return c && c.S; }
  function change(fn, said) {
    if (look) UI.flush(); const c = lookC(); if (!c) return UI.change(fn, said);
    const i = look, was = clone_(c.S); was.prefs = UI.S.prefs; let r; const drop = () => { cache[i] = Object.assign(work(Core.normal(was)), {x: c.x, g: c.g}); };
    try { r = fn(); } catch (e) { drop(); throw e; }
    if (!r.ok) { drop(); toast(r.msg); return r; }
    c.S.touched = Math.max(Date.now(), (c.S.touched || 0) + 1); Object.assign(c, work(c.S)); const x = textOf(c.S); c.x = x;
    Kit.run(w => write(w, i, c.S, x), said); if (!said) toast(''); return r;
  }

  // ------------------------------------------------------------ making, copying, deleting, files
  const names = () => [UI.S.name].concat(list().map(i => get(i).S.name)).map(n => n.toLowerCase());
  function unused(n) { const l = names(); let x = n, k = 2; while (l.includes(x.toLowerCase())) x = n + ' ' + k++; return x; }
  const real = () => !!UI.S && !UI.S.sample;
  // A new program next to the others. go: train with it from now on.
  function add(st, go, said) {
    st = Core.normal(st); if (!st.line) st.line = Core.newLine();
    if (!real()) { return UI.replace(st); }
    Core.gearTake(st, UI.S);
    if (go) { swapIn(st, Core.compute(st, new Date())); toast(said || 'You are on ' + st.name + ' now', false, {act: 'p-back', t: 'Go back'}); return Promise.resolve(); }
    UI.flush(); mark(); st.v = 3; if (!st.paused) st.paused = {at: Core.isoOf(new Date())}; const C = Core.compute(st, Core.dayOf(st)), x = textOf(st); cache[Core.pid(st)] = {x: x, S: st, C: C, own: History.all(st, C), g: gearNow()}; if (Core.gearGather(UI.S, st)) cache[Core.pid(st)].g = gearNow();
    Kit.run(w => write(w, Core.pid(st), st, x), said || st.name + ' is in your programs'); UI.keep(); return Promise.resolve();
  }
  const one = i => (i === me() ? {S: UI.S, C: UI.C} : get(i));
  function draft(i) { UI.flush(); const c = one(i); if (!c) return null; const st = Core.copyOf(c.S, unused(c.S.name + ' copy')); st.body = []; Core.SHARED.forEach(k => { delete st[k]; }); return st; }
  function copy(i, go) { const st = draft(i); if (st) place(i, st, go); }
  // A copy of i that may have been changed since.
  function place(i, st, go) {
    const c = one(i); Core.SHARED.forEach(k => { delete st[k]; });
    if (go) { if (st.paused) Core.resume(st, c.C, new Date()); add(st, true, 'You are on a copy now. Change what you like'); } else { if (i === me()) st.paused = {at: Core.isoOf(new Date())}; add(st, false, st.name + ' made'); }
  }
  function remove(i, drop) {
    UI.flush(); if (!list().length) return; let undo = null; const name = one(i).S.name;
    if (i === me()) { const n = list()[0]; if (!to(n)) return; UI.flush(); undo = i; }
    offer = null; const c = Food.change(w => { const d = w(DOC + i); d.gone = Math.max(Date.now(), (d.at || 0)); if (drop) d.drop = 1; });
    back = ''; undel = {i: i, was: undo, c: c}; UI.again(); UI.draw(); toast(name + ' deleted' + (undo ? '. You are on ' + UI.S.name + ' now' : ''), false, {act: 'p-undel', t: 'Undo'});
  }
  let undel = null;
  function bringBack(i) { const c = get(i); if (!c) return; Kit.run(w => { const d = w(DOC + i); d.at = Math.max(Date.now(), (d.gone || 0) + 1); delete d.gone; delete d.drop; }, c.S.name + ' is back'); gather(); UI.again(); }
  function fileOf(i, plan) {
    const c = one(i), st = plan ? Core.planOf(c.S) : Object.assign({}, c.S, {body: [], v: Core.hasTwins(c.S) ? 3 : 2, sample: undefined}); if (!plan) { Core.SHARED.forEach(k => { delete st[k]; }); st.line = {id: Core.pid(c.S), at: 1}; if (!st.paused) st.paused = {at: Core.isoOf(new Date())}; } st.one = 1;
    return {name: 'training-program-' + (c.S.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'program') + '.txt', text: JSON.stringify(st)};
  }
  const same = (a, b) => { const f = s => { const o = JSON.parse(textOf(s)); ['touched', 'line', 'paused', 'v', 'hush', 'one'].forEach(k => { delete o[k]; }); delete o.setup.equip; delete o.setup.geared; return Merge.canon(o); }; return f(a) === f(b); };
  // Programs from a file or backup, next to yours. The first one can be the one to go on with. Gives back what happened to each: 'new', 'same' or 'version'.
  function bring(states, go) {
    const did = [], every = () => [{id: me(), S: UI.S, own: History.all(UI.S, UI.C)}].concat(others(true)); UI.flush();
    states.slice().reverse().forEach((st, k) => {
      const first = k === states.length - 1; st = Core.normal(st); delete st.one; delete st.sample; const had = st.line && st.line.id, i = had && (had === me() || doc(had)) ? had : '', mine = i && one(i);
      Core.gearTake(st, UI.S, !!mine);      // from somebody else: every exercise keeps its step
      if (!st.paused) st.paused = {at: Core.isoOf(st.touched ? new Date(st.touched) : new Date())}; if (Core.countSets(st) === 0 && !st.past.length && !had) { st.setup.first = Core.isoOf(new Date()); st.paused.at = st.setup.first; }
      if (mine && same(mine.S, st)) { if (gone(i)) bringBack(i); did.unshift('same'); if (first && go) to(i); return; }
      if (!had || mine) st.line = Core.newLine(); st.name = unused(st.name); const C = Core.compute(st, Core.dayOf(st)); Core.markKnown(st, C, Core.knownSets(every()));
      did.unshift(mine ? 'version' : 'new'); if (first && go) add(Core.resume(st, Core.compute(st, Core.dayOf(st)), new Date()), true); else add(st, false);
    });
    return did;
  }
  // The programs inside a backup: [state], without the one that is the log itself.
  const inside = (food, not) => Object.keys(food || {}).filter(k => k.startsWith(DOC) && isObj(food[k]) && food[k].x && !(food[k].gone >= (food[k].at || 0)) && k.slice(DOC.length) !== not).map(k => { const r = Core.readBackup(food[k].x); if (r.ok) r.state.line = Object.assign({at: 1}, r.state.line, {id: k.slice(DOC.length)}); return r.ok ? r.state : null; }).filter(Boolean);
  // A backup opened where there is nothing yet: its documents as they are, deleted ones with their history too.
  function takeDocs(food) { const ks = Object.keys(food || {}).filter(k => /^prog-[a-z0-9-]{1,36}$/.test(k) && isObj(food[k]) && typeof food[k].x === 'string' && !doc(k.slice(DOC.length))); if (ks.length) Food.change(w => ks.forEach(k => { Object.assign(w(k), food[k]); })); }

  // ------------------------------------------------------------ in words
  const days = S => S.setup.grid.filter(g => g.on || g.cardio).length;
  const where = (S, C) => (C.meta[C.meta.length - 1].finished ? 'All ' + C.cfg.weeks + ' weeks done' : 'Week ' + C.current + ' of ' + C.cfg.weeks);
  function lastDay(own) { let d = ''; own.forEach(s => { if (s.date > d && (s.cardio ? !s.c : s.sets.some(l => !l.c))) d = s.date; }); return d; }
  function sum(i) {
    const c = one(i), d = lastDay(i === me() ? History.all(UI.S, UI.C) : c.own), t = d ? Core.dateOf(d) : null;
    return [where(c.S, c.C), many(days(c.S), 'day', 'days') + ' a week', t ? 'last trained ' + (/day$/.test(UI.ago(t)) ? UI.ago(t) : t.getDate() + '\u00a0' + MON_[t.getMonth()] + (t.getFullYear() === new Date().getFullYear() ? '' : ' ' + t.getFullYear())) : 'not trained yet'];
  }

  Object.assign(acts, {
    'p-back': () => { const i = back; if (i && i !== me() && !gone(i) && get(i)) to(i, 'Back on ' + get(i).S.name); },
    'p-leave': () => { if (!offer) return; UI.S.hush = Object.assign({}, UI.S.hush, {[offer.key]: 1}); offer = null; UI.keep(); UI.draw(); },
    'p-take': () => { const o = offer; if (!o || o.me !== me()) return; offer = null; UI.change(() => { let r = {ok: true}; for (const x of o.l) { r = Core.target(UI.S, x.n, x.d, x.pos, x.set, 'kg', x.kg); if (!r.ok) break; } return r; }, many(o.l.length, 'weight', 'weights') + ' taken over'); },
    'p-undel': () => { const u = undel; undel = null; if (!u) return; u.c.back(); if (u.was) { to(u.was, 'Undone'); UI.flush(); } UI.again(); UI.draw(); toast('Undone'); }
  });
  return {gather, stamp, get count() { return ids().filter(i => !gone(i)).length + 1; }, get list() { return list(); }, get deleted() { return deleted(); }, get look() { return look; }, set look(i) { look = i && i !== me() ? i : ''; }, get: one, me, hist, ready, warm, prepare, to, safe, add, copy, draft, place, remove, bringBack, bring, bringable: inside, takeDocs, fileOf, change, lookS, lookC, offerHtml, sum, where, days, unused, real, gone, same, DOC};
})();
UI.offer = Programs.offerHtml;

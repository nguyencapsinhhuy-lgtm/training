'use strict';
// Puts together what two devices changed since they were last the same. base: that last common state.
const Merge = (() => {
  const canon = x => (Array.isArray(x) ? '[' + x.map(canon).join() + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().filter(k => x[k] !== undefined).map(k => JSON.stringify(k) + ':' + canon(x[k])).join() + '}' : JSON.stringify(x === undefined ? null : x));
  const eq = (a, b) => canon(a) === canon(b);
  const lo = s => str_(s).toLowerCase();
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);

  // One value: whoever changed it wins; when both did, the device used last.
  const pick = (b, m, t, mineLast) => (eq(m, t) || eq(m, b) ? t : eq(t, b) ? m : mineLast ? m : t);
  function obj(b, m, t, last, special) {
    b = b || {}; const out = {};
    new Set(Object.keys(t || {}).concat(Object.keys(m || {}))).forEach(k => {
      const f = special && special[k];
      const v = f ? f(b[k], m[k], t[k], last) : isObj(m[k]) && isObj(t[k]) ? obj(b[k], m[k], t[k], last) : pick(b[k], m[k], t[k], last);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  // A list of things that each have a name of their own.
  const rows = (id, one) => (b, m, t, last) => {
    b = b || []; m = m || []; t = t || [];
    const get = (l, k) => l.find(x => id(x) === k), keys = l => l.map(id);
    const order = eq(keys(m), keys(b)) ? t : eq(keys(t), keys(b)) ? m : last ? m : t, other = order === m ? t : m, out = [];
    keys(order).concat(keys(other).filter(k => !get(order, k))).forEach(k => {
      const x = get(b, k), y = get(m, k), z = get(t, k);
      if (y && z) { out.push(one ? one(x, y, z, last) : pick(x, y, z, last)); return; }
      const has = y || z;
      if (!x || !eq(x, has)) out.push(has);      // new, or changed on one side while the other removed it: it stays
    });
    return out;
  };
  // This week's changes, in the order they were made.
  function ops(b, m, t) {
    b = b || []; m = m || []; t = t || [];
    const starts = l => l.length >= b.length && eq(l.slice(0, b.length), b);
    if (eq(m, t) || eq(m, b)) return t;
    if (starts(m)) return t.concat(m.slice(b.length));
    if (starts(t)) return m.concat(t.slice(b.length));
    const has = (l, o) => l.some(x => eq(x, o));
    return t.filter(o => !has(b, o) || has(m, o)).concat(m.filter(o => !has(b, o) && !has(t, o)));
  }
  // The same set (or cardio) on both. loose: the common state is older than what both had, so an empty one without a time is no proof that it was cleared.
  let loose = false;
  function log(b, m, t, last) {
    if (eq(m, t)) return t; const x = m.at || 0, y = t.at || 0, has = l => isNum_(l.kg) || isNum_(l.reps) || str_(l.note) !== '';
    if (loose) { if (x && y) return x > y ? m : t; if (!has(m) && !x) return t; if (!has(t) && !y) return m; }
    return eq(m, b) ? t : eq(t, b) ? m : x && y ? (x > y ? m : t) : last ? m : t;
  }
  function slot(b, m, t, last) {
    if (!m || !t) { const x = m || t; return b && !x.logged ? undefined : x; }     // gone on one device: only logged sets keep it
    if (b && !loose && eq(m, b)) return t;
    if (b && !loose && eq(t, b)) return m;
    if (m.id !== t.id) return m.logged !== t.logged ? (m.logged ? m : t) : last ? m : t;     // logged sets always stay
    const out = Object.assign({}, last ? m : t), was = b && b.id === m.id ? b.logs : [], n = Math.max(m.logs.length, t.logs.length), none = {kg: '', reps: '', note: ''};
    out.logs = [];
    for (let i = 0; i < n; i++) out.logs.push(log(was[i] || none, m.logs[i] || none, t.logs[i] || none, last));
    out.logged = Core.hasLog(out.logs);
    return out;
  }
  const byKey = one => (b, m, t, last) => {
    const out = {}; b = b || {}; m = m || {}; t = t || {};
    new Set(Object.keys(t).concat(Object.keys(m))).forEach(k => {
      if (b[k] && (!m[k] || !t[k]) && eq(b[k], m[k] || t[k])) return;      // one device removed it, the other left it alone
      const v = one(b[k], m[k], t[k], last); if (v !== undefined) out[k] = v;
    });
    return out;
  };
  const cardio = (b, m, t, last) => (!m || !t ? m || t : log(b, m, t, last));
  const whole = (b, m, t, last) => (last ? (m === undefined ? t : m) : (t === undefined ? m : t));
  const week = (b, m, t, last) => (!m || !t ? m || t : obj(b, m, t, last, {ops: ops, slots: byKey(slot), cardio: byKey(cardio), dayShown: whole}));
  // The exercises of a day keep their places; what the other device added comes after them.
  function dayIds(b, m, t, last) {
    b = b || []; m = m || []; t = t || [];
    if (eq(m, t) || eq(m, b)) return t;
    if (eq(t, b)) return m;
    const a = (last ? m : t).slice(), o = last ? t : m;
    b.forEach(id => { if (id && !o.includes(id) && a.includes(id)) a[a.indexOf(id)] = ''; });
    o.forEach(id => { if (id && !b.includes(id) && !a.includes(id)) a.push(id); });
    while (a.length && !a[a.length - 1]) a.pop();
    return a;
  }
  const grid = (b, m, t, last) => m.map((g, i) => obj((b || [])[i], g, t[i], last, {ids: dayIds}));
  const name0 = rows(x => lo(x[0]));

  // Two devices can give a new exercise the same number, or add the same exercise twice.
  function newIds(b, m, t) {
    const had = {}; b.setup.lifts.forEach(l => { had[l.id] = 1; });
    let max = 0; const see = s => { (JSON.stringify(s).match(/"L\d+"/g) || []).forEach(x => { max = Math.max(max, Number(x.slice(2, -1))); }); };
    see(m); see(t);
    let text = JSON.stringify(m), next = max;
    // The same exercise can be in a program more than once. New on both sides is the same one when you did not have it before and it is on a
    // shared day or has the same sets, or when nothing about it differs. Otherwise you wanted both.
    const mapped = [], taken = {}, days = (s, id) => s.setup.grid.map((g, i) => (g.ids.includes(id) ? i : -1)).filter(i => i >= 0), plan = l => [l.scheme, l.prog, l.label];
    const one = (l, x) => { const a = days(m, l.id), z = days(t, x.id), known = b.setup.lifts.some(q => lo(q.name) === lo(l.name)); return known ? eq(plan(l), plan(x)) && eq(a, z) : !a.length || !z.length || a.some(i => z.includes(i)) || eq(plan(l), plan(x)); };
    m.setup.lifts.forEach(l => {
      if (had[l.id]) return;
      const l2 = t.setup.lifts.filter(x => !had[x.id] && !taken[x.id] && lo(x.name) === lo(l.name) && one(l, x)), same = l2.find(x => x.id === l.id) || l2[0], clash = t.setup.lifts.find(x => x.id === l.id);
      if (same) { taken[same.id] = 1; if (same.id !== l.id) mapped.push([l.id, same.id]); } else if (clash) mapped.push([l.id, 'L' + (++next)]);
    });
    mapped.forEach((x, i) => { text = text.split('"' + x[0] + '"').join('"\u0001' + i + '"'); });
    mapped.forEach((x, i) => { text = text.split('"\u0001' + i + '"').join('"' + x[1] + '"'); text = text.split('"\\u0001' + i + '"').join('"' + x[1] + '"'); });
    return JSON.parse(text);
  }
  // One device started something new while the other went on logging: those sets go into the history.
  function addSessions(win, lose, base) {
    const all = s => History.all(s, Core.compute(s, new Date())), key = s => [s.bloc, s.n, s.d, s.pos, s.id, !!s.cardio].join('|');
    const l = clone_(lose), old = {}; all(clone_(base)).forEach(s => { old[key(s)] = canon(s.sets || [s.min, s.km]); });
    all(l).forEach(s => {
      if (old[key(s)] === canon(s.sets || [s.min, s.km])) return;
      let p = win.past.find(x => x.bloc === s.bloc);
      if (!p) { if (win.setup.bloc === s.bloc) return; win.past.push(p = {bloc: s.bloc, name: l.name, program: l.setup.program, first: l.setup.first, weeks: l.setup.weeks, sessions: []}); win.past.sort((a, c) => a.bloc - c.bloc); }
      const i = p.sessions.findIndex(x => key(x) === key(s));
      if (i < 0) p.sessions.push(s); else p.sessions[i] = s;
    });
    return win;
  }
  // The first day and the weeks you were away belong together.
  function firsts(b, m, t, last, special) { const ks = ['first', 'gaps'], g = o => ks.map(k => (o && o[k] !== undefined ? o[k] : null)), v = pick(g(b), g(m), g(t), last), out = obj(b, m, t, last, special); ks.forEach((k, i) => { if (v[i] === null) delete out[k]; else out[k] = v[i]; }); return out; }
  // Changes to your equipment: every one of them, from both. A program that has a change on one side only, gets it again.
  const gear = rows(x => x.id), both = (b, m, t) => { const o = {}; Object.keys(m || {}).forEach(k => { if (t && t[k]) o[k] = 1; }); return Object.keys(o).length ? o : undefined; };
  const prefs = (b, m, t, last) => { const g = o => (o && o.gear) || [], out = obj(b, m, t, last), l = gear(g(b), g(m), g(t), last); if (l.length) out.gear = l; else delete out.gear; return out; };
  // Nothing may point at something the other device removed.
  function whole_(s, m, t) {
    const u = s.setup, back = (k, n) => { if (n && !u[k].some(x => lo(x[0]) === lo(n))) { const x = m.setup[k].concat(t.setup[k]).find(y => lo(y[0]) === lo(n)); if (x) u[k].push(x); } };
    back('programs', u.program);
    u.lifts.forEach(l => { back('equip', l.equip); if (lo(l.prog) !== 'program') back('styles', l.prog); });
    u.programs.forEach(p => { back('styles', p[1]); back('styles', p[2]); back('styles', p[3]); });
    Core.mark(s);
    u.grid.forEach(g => { g.ids = g.ids.map(id => (u.lifts.some(l => l.id === id) ? id : '')); if (g.order) g.order = g.order.filter(id => g.ids.includes(id)); if (g.pairs) g.pairs = g.pairs.filter(p => p.every(id => g.ids.includes(id))); });
    const last = Math.max(Core.lastLogged(m), Core.lastLogged(t));
    if (m.setup.bloc === t.setup.bloc && u.weeks < last) u.weeks = last;
    return s;
  }

  // Which program a log is: made in an early version it has no name of its own.
  const line = s => (s && s.line ? s.line.id : 'first');
  // The same log without what was logged: a common start for two copies that have none.
  function bare0(s) { s = clone_(s); Object.values(s.weeks).forEach(w => Object.values(w.slots).forEach(x => { x.logs = x.logs.map(() => ({kg: '', reps: '', note: ''})); x.logged = false; })); s.past = []; s.body = []; return s; }
  function merge(base, mine, theirs, old) { const was = loose; loose = !!old || (line(mine) === line(theirs) && line(base) !== line(mine)); try { return merge_(base, mine, theirs); } finally { loose = was; } }
  function merge_(base, mine, theirs) {
    const t = Core.normal(clone_(theirs));
    let m = Core.normal(clone_(mine));
    const last = (m.touched || 0) > (t.touched || 0), b = Core.normal(line(m) === line(t) && line(base) !== line(m) ? bare0(last ? t : m) : clone_(base));
    let win = null;
    if (line(m) !== line(t)) win = line(m) === line(b) ? t : line(t) === line(b) ? m : m.line && (!t.line || m.line.at > t.line.at) ? m : t;
    else if (m.setup.bloc !== t.setup.bloc) win = m.setup.bloc === b.setup.bloc ? t : t.setup.bloc === b.setup.bloc ? m : m.setup.bloc > t.setup.bloc ? m : t;
    if (win) {
      const lose = win === m ? t : m, body = rows(x => x.t)(b.body, m.body, t.body, last);
      win = clone_(win); win.body = body;
      if (line(m) !== line(t) && (m.v > 2 || t.v > 2)) { win.v = 3; win.prefs = Object.assign({}, win.prefs, {gear: gear((b.prefs || {}).gear, m.prefs.gear, t.prefs.gear, last)}); Core.settle(win); Core.gearGather(win, Core.gearTake(clone_(lose), win)); return win; }      // you keep several programs: sync.js puts the sets in the one they belong to
      return lose.started && lose.started === win.started && lose.setup.bloc < win.setup.bloc ? addSessions(win, lose, b) : win;
    }
    m = newIds(b, m, t);
    const out = obj(b, m, t, last, {
      setup: (x, y, z, l) => firsts(x, y, z, l, {lifts: rows(q => q.id, (p, q, r, k) => obj(p, q, r, k)), grid: grid, equip: name0, styles: name0, programs: name0, geared: both}),
      weeks: byKey(week), past: rows(x => x.bloc + '|' + x.name, (p, q, r, k) => obj(p, q, r, k, {sessions: rows(s => [s.bloc, s.n, s.d, s.pos, s.id, !!s.cardio].join('|'))})), body: rows(x => x.t),
      short: byKey((x, y, z, l) => pick(x, y, z, l)), prefs: prefs, times: (x, y, z, l) => obj(x, y, z, l), lastBackup: (x, y, z) => Math.max(y || 0, z || 0), changed: (x, y, z) => Math.max(y || 0, z || 0), line: whole
    });
    return Core.settle(whole_(out, m, t));
  }

  // ------------------------------------------------------------ food and body documents
  // Things inside things, each under its own name. What changed on one side counts; a removal wins from something left alone,
  // a change wins from a removal, and when both changed the same thing the device used last wins. `t` of a document is only its time.
  const same = (a, b) => a === b || (a !== undefined && b !== undefined && canon(a) === canon(b));
  // Something that only holds other things (the entries of a day), so it is never removed as one piece.
  const holder = x => isObj(x) && (isObj(x.e) || Object.values(x).every(isObj));
  // Values that only make sense together: 2 × cup of 240 g must never become 2 × 1 g.
  function units(o) {
    if (o.y === 'x') return [['n', 'kcal', 'min', 'met']];
    if ('by' in o) return [['by', 'p', 'c', 'f', 'keto', 'kgp', 'kgf', 'lead']];
    if (o.y === 'f' || ('a' in o && 'u' in o && 'w' in o)) return [['f', 'a', 'u', 'w']];
    if ('k' in o && 'd' in o && 'v' in o) return [['k', 'v', 'v2']];
    if ('pace' in o || 'own' in o && !isObj(o.own)) return [['pace', 'own']];
    const ks = Object.keys(o); if (ks.length && ks.every(k => k === 'min' || k === 'max')) return [['min', 'max']];
    return [];
  }
  const part = (o, ks) => { const x = {}; ks.forEach(k => { if (o[k] !== undefined) x[k] = o[k]; }); return x; };
  function node(b, m, t, last, k) {
    if (same(m, t) || same(m, b)) return t;
    if (same(t, b)) return m;
    if (m === undefined || t === undefined) { const x = m === undefined ? t : m; return holder(x) && holder(b) ? join(b, m || {}, t || {}, last) : x; }
    if (isObj(m) && isObj(t)) return join(isObj(b) ? b : {}, m, t, last);
    if (k === 'ph' && Array.isArray(m) && Array.isArray(t)) { const was = Array.isArray(b) ? b : []; return t.filter(x => m.includes(x) || !was.includes(x)).concat(m.filter(x => !t.includes(x) && !was.includes(x))); }
    return last ? m : t;
  }
  function join(b, m, t, last) {
    const out = {}, done = {}, put = (k, v) => { if (v !== undefined && k !== '__proto__') out[k] = v; };
    if (m.y === 'p' && t.y === 'p' && m.x !== t.x && m.x !== b.x && t.x !== b.x) { done.x = 1; put('x', program(b.x || '', m.x, t.x, last)); }
    units(Object.assign({}, m, t)).forEach(ks => {
      const x = part(m, ks), y = part(t, ks), z = part(b, ks), v = same(x, y) || same(x, z) ? y : same(y, z) ? x : last ? x : y;
      ks.forEach(k => { done[k] = 1; put(k, v[k]); });
    });
    Object.keys(t).concat(Object.keys(m).filter(k => !(k in t))).forEach(k => { if (!done[k]) put(k, node(b[k], m[k], t[k], last, k)); });
    return out;
  }
  // One of your stored programs, changed on two devices: put together set by set. b, m, t: texts, b may be ''.
  function program(b, m, t, last) {
    const x = JSON.parse(m), y = JSON.parse(t), k = Math.max(x.touched || 0, y.touched || 0); x.touched = last ? k + 1 : k; y.touched = last ? k : k + 1;
    try { const z = b ? JSON.parse(b) : null, out = merge(z && line(z) === line(x) ? z : {line: {id: ' none'}}, x, y, true); out.v = Math.max(x.v || 2, y.v || 2);
      // Body weight and settings are yours, not of one program: they live only in the log on screen.
      out.body = []; Core.SHARED.forEach(q => delete out[q]); Core.compute(Core.normal(clone_(out)), Core.dayOf(out)); return JSON.stringify(out); } catch (e) { return last ? m : t; }
  }
  const bare = x => { const o = Object.assign({}, x); delete o.t; return o; };
  function tree(base, mine, theirs, mineLast) { const out = join(bare(base), bare(mine), bare(theirs), !!mineLast); out.t = Math.max(mine.t || 0, theirs.t || 0) + 1; return out; }
  const like = (a, b) => same(bare(a), bare(b));
  // ------------------------------------------------------------ on the way in: opened, synced or from a backup
  // One value of the wrong kind never stops the rest: it is repaired when it is clear what was meant, else it goes. What this version does
  // not know stays: a newer one may have written it. Always gives the same result for the same document, so that devices agree.
  // Names and ids end up in the page: never with the signs of a web page in them.
  const MARK = /[<>"'&]/, DAY = /^\d{4}-\d\d-\d\d$/, okId = x => typeof x === 'string' && x !== '' && !MARK.test(x), wday = d => [0, 1, 2, 3, 4, 5, 6].includes(d);
  // d: what to put there when there is nothing usable; without it the value goes.
  const fix = (o, k, d) => { if (d === undefined) delete o[k]; else o[k] = d; };
  const num = (o, k, d) => { const v = o[k]; if (typeof v === 'number' && Number.isFinite(v)) return; if (v === undefined && d === undefined) return; if (typeof v === 'string' && /^\s*-?\d+([.,]\d+)?\s*$/.test(v)) o[k] = Number(v.replace(',', '.')); else fix(o, k, d); }, nums = (o, l) => l.forEach(k => num(o, k));
  const text = (o, k, d) => { const v = o[k]; if (typeof v === 'string') return; if (v === undefined && d === undefined) return; if (typeof v === 'number') o[k] = String(v); else fix(o, k, d); }, texts = (o, l) => l.forEach(k => text(o, k));
  const ids = (o, l) => l.forEach(k => { text(o, k); if (o[k] !== undefined && MARK.test(o[k])) o[k] = ''; }), list = (o, k, ok) => { if (o[k] === undefined) return; if (!Array.isArray(o[k])) delete o[k]; else if (!o[k].every(ok)) o[k] = o[k].filter(ok); };
  // Things under their own names. fn gives back false for one that cannot be used. need: it is always there.
  const each = (o, k, fn, need) => { if (!isObj(o[k])) { if (o[k] === undefined && !need) return; o[k] = {}; } Object.keys(o[k]).forEach(i => { if (!okId(i) || !isObj(o[k][i]) || fn(o[k][i], i) === false) delete o[k][i]; }); };
  const portion = e => { if (!okId(e.f)) return false; num(e, 'a', 0); num(e, 'w', 1); text(e, 'u', 'g'); num(e, 'o'); };
  const mix = m => { if (!['ratio', 'fixed', 'keto', 'kg'].includes(m.by)) m.by = 'ratio'; nums(m, ['p', 'c', 'f', 'kgp', 'kgf']); text(m, 'keto'); if (m.by === 'ratio' && [m.p, m.c, m.f].includes(undefined)) Object.assign(m, {p: 25, c: 45, f: 30}); if (m.by === 'fixed') ['p', 'c', 'f'].forEach(k => num(m, k, 0)); };
  const ENTRY = {
    f: e => { ids(e, ['m', 't']); return portion(e); }, w: e => { num(e, 'ml'); num(e, 'o'); ids(e, ['t']); return e.ml !== undefined; },
    x: e => { text(e, 'n', 'Exercise'); num(e, 'kcal', 0); nums(e, ['min', 'met', 'o']); ids(e, ['t']); }, n: e => { text(e, 'x'); num(e, 'o'); ids(e, ['t']); list(e, 'ph', okId); }
  };
  const blankSet = () => ({kg: '', reps: '', note: ''}), logged = l => { if (!isObj(l)) return blankSet(); ['kg', 'reps'].forEach(k => { if (l[k] !== '') num(l, k, ''); }); text(l, 'note', ''); num(l, 'at'); return l; };
  const TIDY = {
    set: x => {
      const p = x.profile, f = x.prefs; if (p.sex !== undefined && p.sex !== 'm' && p.sex !== 'f') delete p.sex; nums(p, ['born', 'cm', 'kg', 'bmr']); texts(p, ['act', 'bmrBy']); nums(x.goal, ['pace', 'kg', 'own']); mix(x.macros);
      each(x, 'temps', t => { text(t, 'n', 'Day plan'); mix(t); }); Object.keys(x.week).forEach(k => { if (!okId(x.week[k])) delete x.week[k]; }); each(x, 'own', t => nums(t, ['min', 'max'])); each(x, 'groups', g => { text(g, 'n', 'Meal'); num(g, 'o', 9); ids(g, ['t']); });
      Object.keys(x.favs).forEach(k => { if (!okId(k)) delete x.favs[k]; }); each(x, 'rep', r => { ids(r, ['m', 't', 'from']); list(r, 'days', wday); return portion(r); }); each(x, 'bio', (b, k) => { text(b, 'n', k); text(b, 'u', ''); });
      each(x, 'charts', c => { text(c, 'n', 'Chart'); num(c, 'o'); list(c, 's', okId); if (!c.s) c.s = []; }); each(x, 'bals', b => { text(b, 'n', 'Balance'); nums(b, ['min', 'max', 'best']); return okId(b.a) && okId(b.b); });
      nums(f, ['water', 'cup']); text(f, 'streakFrom'); ['hi', 'scores'].forEach(k => list(f, k, okId)); ['hide', 'diet'].forEach(k => { if (f[k] !== undefined && !isObj(f[k])) delete f[k]; });
    },
    foods: x => {
      each(x, 'f', f => { text(f, 'n', 'Food'); texts(f, ['b', 'c', 'p', 'q', 's', 'code']); text(f, 'v', ''); if (!/^[\d.,e-]*$/.test(f.v) || f.v.split(',').some(v => Number.isNaN(Number(v)))) f.v = f.v.split(',').map(v => (v.trim() !== '' && Number.isFinite(Number(v)) ? v.trim() : '')).join(','); });
      each(x, 'r', r => { text(r, 'n', 'Recipe'); nums(r, ['serv', 'cooked']); texts(r, ['note', 'url']); each(r, 'ing', portion, true); }); each(x, 'm', m => { text(m, 'n', 'Meal'); each(m, 'i', portion, true); });
    },
    m: x => each(x, 'd', (y, d) => { if (!DAY.test(d)) return false; ids(y, ['mac']); if (y.rp !== undefined && !isObj(y.rp)) delete y.rp; each(y, 'e', e => (typeof e.y !== 'string' ? false : ENTRY[e.y] ? ENTRY[e.y](e) : true), true); }),
    bio: x => each(x, 'e', e => { nums(e, ['v', 'v2']); ids(e, ['t']); text(e, 'x'); return okId(e.k) && DAY.test(e.d) && e.v !== undefined; }),
    fast: x => { each(x, 'f', f => { nums(f, ['a', 'b', 'goal']); text(f, 'x'); return f.a !== undefined; }); const p = x.plan; num(p, 'h'); list(p, 'days', wday); if (p.at !== undefined && !/^\d\d:\d\d$/.test(p.at)) delete p.at; },
    photos: x => each(x, 'p', p => { ids(p, ['t', 'k']); text(p, 'x'); return DAY.test(p.d); }),
    prog: x => { if (x.x !== undefined && typeof x.x !== 'string') delete x.x; text(x, 'n'); num(x, 'at'); },
    // The training log. The program in it (setup) is not guessed at: when that is broken, it is said so.
    log: x => {
      nums(x, ['touched', 'changed', 'lastBackup', 'started']); if (x.setup && Array.isArray(x.setup.lifts)) x.setup.lifts.forEach(l => { if (isObj(l) && l.inc !== undefined) num(l, 'inc', 0); });
      if (isObj(x.weeks)) Object.keys(x.weeks).forEach(n => {
        const w = x.weeks[n]; if (!/^\d+$/.test(n) || !isObj(w)) { delete x.weeks[n]; return; } num(w, 'n', Number(n)); if (!Array.isArray(w.ops)) w.ops = []; list(w, 'ops', isObj); ['dayShown', 'slots', 'cardio'].forEach(k => { if (!isObj(w[k])) w[k] = {}; });
        Object.keys(w.slots).forEach(k => { const s = w.slots[k], at = /^(\d+)\|(\d+)$/.exec(k); if (!at || !isObj(s) || typeof s.id !== 'string') { delete w.slots[k]; return; } num(s, 'd', Number(at[1])); num(s, 'pos', Number(at[2])); s.logs = (Array.isArray(s.logs) ? s.logs : []).map(logged); });
        Object.keys(w.cardio).forEach(k => { if (isObj(w.cardio[k])) logged(w.cardio[k]); else delete w.cardio[k]; });
      });
      if (Array.isArray(x.body)) x.body = x.body.filter(b => { if (!isObj(b)) return false; num(b, 'kg'); return DAY.test(b.t) && b.kg > 0; });
      if (Array.isArray(x.past)) x.past = x.past.filter(isObj).map(b => { b.sessions = (Array.isArray(b.sessions) ? b.sessions : []).filter(s => isObj(s) && (s.cardio || typeof s.id === 'string')); b.sessions.forEach(s => { if (s.sets === undefined && s.cardio) return; s.sets = (Array.isArray(s.sets) ? s.sets : []).filter(isObj); s.sets.forEach(l => ['kg', 'reps'].forEach(k => { if (l[k] !== '' && l[k] !== null) num(l, k); })); }); return b; });
      if (isObj(x.times)) Object.keys(x.times).forEach(k => { const t = x.times[k]; if (!isObj(t) || !Number.isFinite(t.a)) delete x.times[k]; }); if (isObj(x.prefs)) { nums(x.prefs, ['rest', 'bar']); list(x.prefs, 'plates', p => typeof p === 'number' && p > 0); }
    }
  };
  // n: the name of a food document, or 'log' for the training log. Changes x itself.
  function tidy(n, x) { const f = TIDY[n] || (/^m-/.test(n) ? TIDY.m : /^bio-/.test(n) ? TIDY.bio : /^prog-/.test(n) ? TIDY.prog : null); if (n !== 'log') num(x, 't'); if (f) f(x); return x; }
  return {merge, eq, canon, tree, like, line, program, tidy};
})();

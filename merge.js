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
  function slot(b, m, t, last) {
    if (!m || !t) { const x = m || t; return b && !x.logged ? undefined : x; }     // gone on one device: only logged sets keep it
    if (b && eq(m, b)) return t;
    if (b && eq(t, b)) return m;
    if (m.id !== t.id) return m.logged !== t.logged ? (m.logged ? m : t) : last ? m : t;     // logged sets always stay
    const out = Object.assign({}, last ? m : t), was = b && b.id === m.id ? b.logs : [], n = Math.max(m.logs.length, t.logs.length), none = {kg: '', reps: '', note: ''};
    out.logs = [];
    for (let i = 0; i < n; i++) out.logs.push(pick(was[i] || none, m.logs[i] || none, t.logs[i] || none, last));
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
  const cardio = (b, m, t, last) => (!m || !t ? m || t : pick(b, m, t, last));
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
    const mapped = [];
    m.setup.lifts.forEach(l => {
      if (had[l.id]) return;
      const same = t.setup.lifts.find(x => lo(x.name) === lo(l.name)), clash = t.setup.lifts.find(x => x.id === l.id);
      if (same && same.id === l.id) return;
      if (same && !had[same.id]) mapped.push([l.id, same.id]);
      else if (clash) mapped.push([l.id, 'L' + (++next)]);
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
  // Nothing may point at something the other device removed.
  function whole_(s, m, t) {
    const u = s.setup, back = (k, n) => { if (n && !u[k].some(x => lo(x[0]) === lo(n))) { const x = m.setup[k].concat(t.setup[k]).find(y => lo(y[0]) === lo(n)); if (x) u[k].push(x); } };
    back('programs', u.program);
    u.lifts.forEach(l => { back('equip', l.equip); if (lo(l.prog) !== 'program') back('styles', l.prog); });
    u.programs.forEach(p => { back('styles', p[1]); back('styles', p[2]); back('styles', p[3]); });
    const seen = {}; u.lifts = u.lifts.filter(l => { const k = lo(l.name); if (seen[k]) return false; return (seen[k] = true); });
    u.grid.forEach(g => { g.ids = g.ids.map(id => (u.lifts.some(l => l.id === id) ? id : '')); if (g.order) g.order = g.order.filter(id => g.ids.includes(id)); if (g.pairs) g.pairs = g.pairs.filter(p => p.every(id => g.ids.includes(id))); });
    const last = Math.max(Core.lastLogged(m), Core.lastLogged(t));
    if (m.setup.bloc === t.setup.bloc && u.weeks < last) u.weeks = last;
    return s;
  }

  function merge(base, mine, theirs) {
    const b = Core.normal(clone_(base)), t = Core.normal(clone_(theirs));
    let m = Core.normal(clone_(mine));
    const last = (m.touched || 0) > (t.touched || 0), line = s => (s.line ? s.line.id : '');
    let win = null;
    if (line(m) !== line(t)) win = line(m) === line(b) ? t : line(t) === line(b) ? m : m.line && (!t.line || m.line.at > t.line.at) ? m : t;
    else if (m.setup.bloc !== t.setup.bloc) win = m.setup.bloc === b.setup.bloc ? t : t.setup.bloc === b.setup.bloc ? m : m.setup.bloc > t.setup.bloc ? m : t;
    if (win) {
      const lose = win === m ? t : m, body = rows(x => x.t)(b.body, m.body, t.body, last);
      win = clone_(win); win.body = body;
      return lose.started && lose.started === win.started && lose.setup.bloc < win.setup.bloc ? addSessions(win, lose, b) : win;
    }
    m = newIds(b, m, t);
    const out = obj(b, m, t, last, {
      setup: (x, y, z, l) => obj(x, y, z, l, {lifts: rows(q => q.id, (p, q, r, k) => obj(p, q, r, k)), grid: grid, equip: name0, styles: name0, programs: name0}),
      weeks: byKey(week), past: rows(x => x.bloc + '|' + x.name, (p, q, r, k) => obj(p, q, r, k, {sessions: rows(s => [s.bloc, s.n, s.d, s.pos, s.id, !!s.cardio].join('|'))})), body: rows(x => x.t),
      short: byKey((x, y, z, l) => pick(x, y, z, l)), prefs: (x, y, z, l) => obj(x, y, z, l), times: (x, y, z, l) => obj(x, y, z, l), lastBackup: (x, y, z) => Math.max(y || 0, z || 0), changed: (x, y, z) => Math.max(y || 0, z || 0), line: whole
    });
    return whole_(out, m, t);
  }
  return {merge, eq, canon};
})();

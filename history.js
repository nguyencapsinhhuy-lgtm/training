'use strict';
// What you did, over all blocs: sessions, personal bests, sets per muscle, and the plate and warm-up calculators.
const History = (() => {
  const isIn = l => !!l && isNum_(l.reps) && l.reps > 0;
  const kgOf = l => (isNum_(l.kg) ? l.kg : 0);
  const e1 = l => (isIn(l) && isNum_(l.kg) && l.kg > 0 ? (l.reps === 1 ? l.kg : epley_(l.kg, l.reps)) : 0);

  // A set that came along in a copy of a program says where it was done: 'program|bloc|week|day|place|set|exercise>exercise here'.
  const own = (c, id) => typeof c === 'string' && c.endsWith('>' + id), origin = c => c.slice(0, c.lastIndexOf('>'));
  const claim = (pid, s, i) => [pid, s.bloc || 1, s.n, s.d, s.cardio ? 'cardio' : s.pos, i, s.cardio ? '' : s.id].join('|');
  const at = (l, k) => (isNum_(l.i) ? l.i : k);

  // The day something was logged; for logs without one, the likely day in that week.
  function dateFor(state, C, n, d) {
    const t = state.times[n + '|' + d];
    if (t) return Core.isoOf(new Date(t.a));
    const m = C.meta.find(x => x.n === n);
    if (!m || !m.start) return Core.isoOf(new Date());
    const x = new Date(m.start.getFullYear(), m.start.getMonth(), m.start.getDate() + d - 1);
    return Core.isoOf(x > m.end ? m.end : x);
  }
  // The sessions of the bloc you are in: one per exercise per day.
  function current(state, C) {
    const out = [];
    Object.values(state.weeks).forEach(w => {
      if (w.n > C.cfg.weeks) return;
      Object.values(w.slots).forEach(s => {
        const sets = [];
        s.logs.forEach((l, i) => {
          if (!isIn(l)) return;
          const x = {kg: l.kg, reps: l.reps, note: str_(l.note)};
          if (own(l.c, s.id)) x.c = l.c;
          if (i !== sets.length) x.i = i;          // which set it was, when one before it is empty
          sets.push(x);
        });
        if (sets.length) out.push({date: dateFor(state, C, w.n, s.d), bloc: state.setup.bloc, n: w.n, d: s.d, pos: s.pos, id: s.id, name: (s.p && s.p.name) || s.name, prog: s.p ? s.p.disp : '', sets: sets});
      });
      Object.keys(w.cardio).forEach(d => {
        const c = w.cardio[d];
        if (c.logged && (isNum_(c.kg) || isNum_(c.reps))) out.push({date: dateFor(state, C, w.n, Number(d)), bloc: state.setup.bloc, n: w.n, d: Number(d), cardio: true, min: c.kg, km: c.reps, ...(own(c.c, 'cardio') ? {c: c.c} : null)});
      });
    });
    return out;
  }
  const order = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.bloc - b.bloc) || (a.n - b.n) || (a.d - b.d) || ((a.pos || 0) - (b.pos || 0)));
  function all(state, C) { return state.past.reduce((x, b) => x.concat(b.sessions), []).concat(current(state, C)).sort(order); }
  // ---- all your programs together. others: [{id, name, S, own: its sessions}]. Every set counts once, on the day it was done.
  // What another program did gets p (its id) and pn (its name), and the number the exercise has in the program you are on.
  let kept = {key: null};
  const low = s => str_(s).toLowerCase();
  const nameIn = (S, s) => { const l = S.setup.lifts.find(x => x.id === s.id); return l ? l.name : s.id.charAt(0) === '~' ? s.id.slice(1) : s.name; };
  const marked = s => (s.cardio ? !!s.c : s.sets.some(l => l.c));
  function claimsOf(pid, list, to) { list.forEach(s => { if (s.cardio) { if (!s.c) to.add(claim(pid, s, 0)); } else s.sets.forEach((l, k) => { if (!l.c) to.add(claim(pid, s, at(l, k))); }); }); return to; }
  // Exercises of the same name are one: its sessions get the number of the first one, and keep their own as e. list.of: {number: that first one}.
  function together(state, C, others) {
    const names = {}, see = (n, id) => { const k = low(n); if (k && !(k in names)) names[k] = id; return names[k]; }, of = {};
    const whole = all(state, C); C.cfg.lifts.forEach(L => { of[L.id] = see(L.name, L.id); });
    whole.forEach(s => { if (!s.cardio && !(s.id in of)) of[s.id] = see(s.id.charAt(0) === '~' ? s.id.slice(1) : s.name, s.id) || s.id; });
    const twice = Object.keys(of).some(i => of[i] !== i), join = l => (twice ? l.map(s => (s.cardio || of[s.id] === s.id ? s : Object.assign({}, s, {id: of[s.id], e: s.id}))) : l), named = l => { if (twice) l.of = of; return l; };
    const mine = whole; if (!others.length && !mine.some(marked)) return named(join(mine));
    const key = JSON.stringify(names);
    if (kept.key !== key || kept.o.length !== others.length || kept.o.some((o, i) => o.own !== others[i].own || o.name !== others[i].name)) {
      const plain = [], some = [];
      others.forEach(o => { const by = {}; o.own.forEach(s => {
        const x = Object.assign({}, s, {p: o.id, pn: o.name});
        if (!s.cardio) { if (!by[s.id]) { const n = nameIn(o.S, s), k = low(n); if (!(k in names)) names[k] = '~' + n; by[s.id] = {id: names[k], name: n, m: musclesOf(o.S, s.id, s.name)}; } Object.assign(x, by[s.id]); }
        if (marked(s)) some.push(x); else plain.push(x);
      }); });
      kept = {key: key, o: others.slice(), plain: plain.sort(order), some: some, claims: null};
    }
    let list = kept.plain, me = null;
    if (kept.some.length || mine.some(marked)) {
      const had = kept.claims || (kept.claims = others.reduce((a, o) => claimsOf(o.id, o.own, a), new Set())), here = claimsOf(Core.pid(state), mine, new Set()), seen = new Set();
      const fresh = c => { const o = origin(c); if (had.has(o) || here.has(o) || seen.has(o)) return false; seen.add(o); return true; };
      const sift = l => l.map(s => { if (!marked(s)) return s; if (s.cardio) return fresh(s.c) ? s : null; const x = s.sets.filter(q => !q.c || fresh(q.c)); return x.length ? Object.assign({}, s, {sets: x}) : null; }).filter(Boolean);
      me = join(sift(mine)); const more = sift(kept.some); if (more.length) list = list.concat(more).sort(order);
    }
    if (!me) me = join(mine);
    const out = []; let i = 0, j = 0;
    while (i < me.length || j < list.length) out.push(j >= list.length || (i < me.length && order(me[i], list[j]) <= 0) ? me[i++] : list[j++]);
    return named(out);
  }
  // Is this session part of week n of the program you are on? What you did in another program counts by its date.
  const within = (state, C, n) => { const m = C.meta.find(x => x.n === n), a = m && m.start ? Core.isoOf(m.start) : '', z = m && m.end ? Core.isoOf(m.end) : ''; return s => (s.p ? s.date >= a && s.date <= z : s.bloc === state.setup.bloc && s.n === n); };
  // 'Bloc 1, week 3, day 2', with the name of the program when it is another one.
  const whereT = s => (s.p ? s.pn + ', week ' : 'Bloc ' + s.bloc + ', week ') + s.n + ', day ' + s.d;
  // Is this session one of that exercise? The number in your program is enough, also when the exercise is in it more than once.
  const numberIn = (list, id) => (list.of && list.of[id]) || id, same = (s, id) => !s.cardio && s.id === id;

  // Best so far before a session: heaviest weight, best estimated max, most reps without weight.
  function bestBefore(list, id, stop) {
    const b = {kg: 0, e1: 0, reps: 0, any: false}; id = numberIn(list, id);
    for (const s of list) {
      if (stop && (s.p || '') === (stop.p || '') && s.bloc === stop.bloc && s.n === stop.n && s.d === stop.d && s.pos === stop.pos) break;
      if (same(s, id)) s.sets.forEach(l => take(b, l));
    }
    return b;
  }
  function take(b, l) { b.any = true; b.kg = Math.max(b.kg, kgOf(l)); b.e1 = Math.max(b.e1, e1(l)); if (!kgOf(l)) b.reps = Math.max(b.reps, l.reps); }
  // Which sets of a session beat everything before it: [{i, what}]. The first time you do an exercise is not a record.
  function records(list, id, where, logs) {
    const b = bestBefore(list, id, where), out = [];
    if (!b.any) return out;
    logs.forEach((l, i) => {
      if (!isIn(l)) return;
      const what = kgOf(l) > b.kg ? 'Heaviest yet' : e1(l) > b.e1 + .05 ? 'Best estimated max' : !kgOf(l) && l.reps > b.reps && !b.kg ? 'Most reps yet' : '';
      if (what) out.push({i: i, what: what});
      take(b, l);
    });
    // One per kind: the last one is the best one.
    return out.filter((x, k) => !out.slice(k + 1).some(y => y.what === x.what));
  }

  const musclesOf = (state, id, name) => {
    const l = state.setup.lifts.find(x => x.id === id);
    if (l && l.muscle !== undefined) return [l.muscle, l.also || ''];
    return Lib.muscles(l ? l.name : name);
  };
  // Hard sets per muscle in a week: done and planned. The second muscle counts for half.
  // list: everything you did (UI.hist()), so that sets from other programs in the same week count too.
  function perMuscle(state, C, n, list) {
    const out = {};
    Lib.MUSCLES.forEach(m => { out[m] = {done: 0, plan: 0}; });
    C.sim.weeks[n].days.forEach(day => day.slots.forEach(s => {
      const m = musclesOf(state, s.id, s.name), w = state.weeks[n].slots[Core.key(day.d, s.pos)], here = w ? w.logs.filter(isIn) : [], came = list ? here.filter(l => own(l.c, s.id)).length : 0, done = here.length - came, plan = Math.max(here.length, s.p.sets.length) - came;
      [[m[0], 1], [m[1], .5]].forEach(x => { if (out[x[0]]) { out[x[0]].done += done * x[1]; out[x[0]].plan += plan * x[1]; } });
    }));
    if (list) { const is = within(state, C, n); list.forEach(s => { if (!s.p || s.cardio || !is(s)) return; [[s.m[0], 1], [s.m[1], .5]].forEach(x => { if (out[x[0]]) { out[x[0]].done += s.sets.length * x[1]; out[x[0]].plan += s.sets.length * x[1]; } }); }); }
    return out;
  }
  // Per exercise and day, for the charts.
  // only: just this one, when the exercise is in your program more than once.
  function series(list, id, only) {
    const by = {}, all = numberIn(list, id);
    list.filter(s => (only ? !s.cardio && !s.p && (s.e || s.id) === id : same(s, all))).forEach(s => {
      const p = by[s.date] = by[s.date] || {date: s.date, e1: 0, kg: 0, reps: 0, vol: 0, sets: []};
      s.sets.forEach(l => { p.e1 = Math.max(p.e1, e1(l)); if (kgOf(l) > p.kg) p.kg = kgOf(l); p.reps = Math.max(p.reps, l.reps); p.vol += kgOf(l) * l.reps; p.sets.push(l); });
    });
    return Object.values(by).sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  // Workouts: everything of one day of the program together.
  function workouts(list) {
    const by = {}, out = [];
    list.forEach(s => {
      const k = [s.p || '', s.bloc, s.n, s.d].join('|');
      if (!by[k]) out.push(by[k] = {date: s.date, bloc: s.bloc, n: s.n, d: s.d, p: s.p, pn: s.pn, items: [], sets: 0, vol: 0});
      by[k].items.push(s);
      if (!s.cardio) { by[k].sets += s.sets.length; by[k].vol += s.sets.reduce((a, l) => a + kgOf(l) * l.reps, 0); }
    });
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.bloc - a.bloc) || (b.n - a.n) || (b.d - a.d)));
  }
  function csv(state, C, list) {
    const q = v => { let s = String(v === undefined || v === null ? '' : v); if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [['Date', 'Bloc', 'Week', 'Day', 'Exercise', 'Set', 'Weight (kg)', 'Reps', 'Note', 'Minutes', 'Distance (km)', 'Program']], was = {}; state.past.forEach(b => { was[b.bloc] = b.name; });
    (list || all(state, C)).forEach(s => {
      const pn = s.pn || (s.bloc !== state.setup.bloc && was[s.bloc]) || state.name;
      if (s.cardio) rows.push([s.date, s.bloc, s.n, s.d, 'Cardio', '', '', '', '', s.min, s.km, pn]);
      else s.sets.forEach((l, i) => rows.push([s.date, s.bloc, s.n, s.d, s.name, i + 1, l.kg, l.reps, l.note, '', '', pn]));
    });
    return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n');
  }

  // Plates for each side. left: what the plates you have cannot make up.
  function plates(total, bar, have) {
    let side = r2_((total - bar) / 2);
    if (!(side >= 0)) return null;
    const out = [];
    have.slice().sort((a, b) => b - a).forEach(p => { while (side >= p - 1e-9) { out.push(p); side = r2_(side - p); } });
    return {side: out, left: r2_(side * 2)};
  }
  function warmup(work, bar, inc) {
    const out = [], step = bar !== null ? 2.5 : inc || 2.5, start = bar || 0;
    const add = (kg, reps) => { const x = Math.max(start, flr_(kg, step)); if (x > 0 && x < work - 1e-9 && !out.some(o => o.kg === x)) out.push({kg: x, reps: reps}); };
    if (bar) { add(bar, 10); add(work * .5, 5); add(work * .7, 3); add(work * .85, 2); } else { add(work * .5, 8); add(work * .75, 4); }
    return out;
  }
  return {numberIn, together, within, whereT, claim, nameIn, own, current, all, bestBefore, records, perMuscle, musclesOf, series, workouts, csv, plates, warmup, e1, isIn, dateFor};
})();

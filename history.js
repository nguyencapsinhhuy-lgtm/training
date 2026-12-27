'use strict';
// What you did, over all blocs: sessions, personal bests, sets per muscle, and the plate and warm-up calculators.
const History = (() => {
  const isIn = l => !!l && isNum_(l.reps) && l.reps > 0;
  const kgOf = l => (isNum_(l.kg) ? l.kg : 0);
  const e1 = l => (isIn(l) && isNum_(l.kg) && l.kg > 0 ? (l.reps === 1 ? l.kg : epley_(l.kg, l.reps)) : 0);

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
        const sets = s.logs.filter(isIn).map(l => ({kg: l.kg, reps: l.reps, note: str_(l.note)}));
        if (sets.length) out.push({date: dateFor(state, C, w.n, s.d), bloc: state.setup.bloc, n: w.n, d: s.d, pos: s.pos, id: s.id, name: (s.p && s.p.name) || s.name, prog: s.p ? s.p.disp : '', sets: sets});
      });
      Object.keys(w.cardio).forEach(d => {
        const c = w.cardio[d];
        if (c.logged && (isNum_(c.kg) || isNum_(c.reps))) out.push({date: dateFor(state, C, w.n, Number(d)), bloc: state.setup.bloc, n: w.n, d: Number(d), cardio: true, min: c.kg, km: c.reps});
      });
    });
    return out;
  }
  const order = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.bloc - b.bloc) || (a.n - b.n) || (a.d - b.d) || ((a.pos || 0) - (b.pos || 0)));
  function all(state, C) { return state.past.reduce((x, b) => x.concat(b.sessions), []).concat(current(state, C)).sort(order); }
  // Under its current name when it is still in the program.
  const same = (s, id) => !s.cardio && s.id === id;

  // Best so far before a session: heaviest weight, best estimated max, most reps without weight.
  function bestBefore(list, id, stop) {
    const b = {kg: 0, e1: 0, reps: 0, any: false};
    for (const s of list) {
      if (stop && s.bloc === stop.bloc && s.n === stop.n && s.d === stop.d && s.pos === stop.pos) break;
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
  function perMuscle(state, C, n) {
    const out = {};
    Lib.MUSCLES.forEach(m => { out[m] = {done: 0, plan: 0}; });
    C.sim.weeks[n].days.forEach(day => day.slots.forEach(s => {
      const m = musclesOf(state, s.id, s.name), w = state.weeks[n].slots[Core.key(day.d, s.pos)], done = w ? w.logs.filter(isIn).length : 0, plan = Math.max(done, s.p.sets.length);
      [[m[0], 1], [m[1], .5]].forEach(x => { if (out[x[0]]) { out[x[0]].done += done * x[1]; out[x[0]].plan += plan * x[1]; } });
    }));
    return out;
  }
  // Per exercise and day, for the charts.
  function series(list, id) {
    const by = {};
    list.filter(s => same(s, id)).forEach(s => {
      const p = by[s.date] = by[s.date] || {date: s.date, e1: 0, kg: 0, reps: 0, vol: 0, sets: []};
      s.sets.forEach(l => { p.e1 = Math.max(p.e1, e1(l)); if (kgOf(l) > p.kg) p.kg = kgOf(l); p.reps = Math.max(p.reps, l.reps); p.vol += kgOf(l) * l.reps; p.sets.push(l); });
    });
    return Object.values(by).sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  // Workouts: everything of one day of the program together.
  function workouts(list) {
    const by = {}, out = [];
    list.forEach(s => {
      const k = [s.bloc, s.n, s.d].join('|');
      if (!by[k]) out.push(by[k] = {date: s.date, bloc: s.bloc, n: s.n, d: s.d, items: [], sets: 0, vol: 0});
      by[k].items.push(s);
      if (!s.cardio) { by[k].sets += s.sets.length; by[k].vol += s.sets.reduce((a, l) => a + kgOf(l) * l.reps, 0); }
    });
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.bloc - a.bloc) || (b.n - a.n) || (b.d - a.d)));
  }
  function csv(state, C) {
    const q = v => { let s = String(v === undefined || v === null ? '' : v); if (/^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [['Date', 'Bloc', 'Week', 'Day', 'Exercise', 'Set', 'Weight (kg)', 'Reps', 'Note', 'Minutes', 'Distance (km)']];
    all(state, C).forEach(s => {
      if (s.cardio) rows.push([s.date, s.bloc, s.n, s.d, 'Cardio', '', '', '', '', s.min, s.km]);
      else s.sets.forEach((l, i) => rows.push([s.date, s.bloc, s.n, s.d, s.name, i + 1, l.kg, l.reps, l.note, '', '']));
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
  return {current, all, bestBefore, records, perMuscle, musclesOf, series, workouts, csv, plates, warmup, e1, isIn, dateFor};
})();

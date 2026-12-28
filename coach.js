'use strict';
// Advice worked out from your logs: rest times, how long a workout takes, a shorter one, and what deserves a look.
// Only reads. Nothing here changes a target; the buttons on the screens do that, when you tap them.
const Coach = (() => {
  const isIn = l => !!l && (isNum_(l.kg) || isNum_(l.reps)), LEGS = {Quads: 1, Hamstrings: 1, Glutes: 1}, SMALL = {Biceps: 1, Triceps: 1, Forearms: 1, Calves: 1, Abs: 1};
  // Progressions where a set you leave out only keeps the target where it is. In the others it would count as a miss.
  const TRIM = {adapt: 1, double: 1, triple: 1, pyramid: 1, rpedouble: 1, fixed: 1, '': 1};
  // Where every workout has about the same weight, so that comparing with last time makes sense.
  const STEADY = {adapt: 1, double: 1, triple: 1, pyramid: 1, rpedouble: 1, fixed: 1, stages: 1, linear: 1, amrap: 1}, SLOW = {double: 1, triple: 1, pyramid: 1, rpedouble: 1, amrap: 1};
  const rankOf = s => ({T1: 1, T2: 2, T3: 3}[(s.p && s.p.tier) || s.tier] || 3);
  const r1 = x => Math.round(x * 10) / 10;

  // ---- rest
  function suggested(state, id, tier, name) {
    const m = History.musclesOf(state, id, name), big = !!m[1] && !SMALL[m[0]];
    if (tier === 'T1') return 180;
    if (SMALL[m[0]] || !big) return 75;
    return tier === 'T2' ? (LEGS[m[0]] ? 150 : 120) : 90;
  }
  // Seconds after a set of this exercise: your own time, else the suggested one, else the one from Settings.
  function rest(state, id, tier, name) {
    const l = state.setup.lifts.find(x => x.id === id);
    if (l && isNum_(l.rest)) return l.rest;
    return state.prefs.autoRest === false ? state.prefs.rest : suggested(state, id, tier || (l && l.tier) || 'T3', name || (l && l.name));
  }

  // ---- a shorter workout. short: {'week|day': {min, sets: {'pos|id': how many}}}
  const cutKey = s => s.pos + '|' + s.id;
  function setsOf(state, n, s) {
    const c = state.short && state.short[n + '|' + s.d], k = c && c.sets[cutKey(s)];
    return isNum_(k) ? Math.min(k, s.p.sets.length) : s.p.sets.length;
  }
  // Seconds still to go. count(s): how many sets you plan; done(s): how many are logged.
  function seconds(state, slots, count, done, pairOf) {
    let t = 0;
    slots.forEach(s => {
      const left = Math.max(0, count(s) - done(s)); if (!left) return;
      const r = rest(state, s.id, (s.p && s.p.tier) || s.tier, s.name), two = pairOf && pairOf(s);
      t += left * 40 + (two ? r / 2 : r) * left + (done(s) ? 0 : 60) + (rankOf(s) === 1 && !done(s) ? 180 : 0);
    });
    return t;
  }
  const minutes = (...a) => Math.round(seconds(...a) / 60);
  function shorten(state, C, n, dd, slots, done, max, pairOf) {
    const cut = {}, elsewhere = {}, idx = {};
    C.sim.weeks[n].days.forEach(d => { if (d.d !== dd.d) d.slots.forEach(s => { if (!(s.j && s.j.logged)) elsewhere[History.musclesOf(state, s.id, s.name)[0]] = 1; }); });
    slots.forEach((s, i) => { cut[cutKey(s)] = s.p.sets.length; idx[cutKey(s)] = i; });
    const count = s => cut[cutKey(s)], time = () => seconds(state, slots, count, done, pairOf);
    // The least important first: accessories, and muscles that still get their turn on another day.
    const order = slots.slice().sort((a, b) => score(b) - score(a));
    function score(s) { return rankOf(s) * 10 + (elsewhere[History.musclesOf(state, s.id, s.name)[0]] ? 4 : 0) + idx[cutKey(s)] / 100; }
    for (const s of order) if (time() > max * 60 && TRIM[(s.p && s.p.eng) || ''] && count(s) > 2) cut[cutKey(s)] = Math.max(2, done(s));
    for (const s of order) if (time() > max * 60 && !done(s) && Object.values(cut).filter(x => x > 0).length > 1) cut[cutKey(s)] = 0;
    const sets = {}; slots.forEach(s => { if (count(s) < s.p.sets.length) sets[cutKey(s)] = count(s); });
    return {min: max, sets: sets, time: Math.round(time() / 60)};
  }

  // ---- what deserves a look
  // The first place this exercise comes up that is still open.
  function nextOpen(C, id) {
    for (let n = C.current; n <= C.cfg.weeks; n++) {
      const w = C.sim.weeks[n]; if (!w || w.locked) continue;
      for (const d of w.days) { const s = d.slots.find(x => x.id === id && !(x.j && x.j.logged) && !(x.p && x.p.temp)); if (s) return {n: n, d: d.d, pos: s.pos, s: s}; }
    }
    return null;
  }
  // kg a week, from the last four weeks of weighing; null when there is too little to go on.
  function trend(body, today) {
    const t0 = today.getTime(), p = body.map(b => ({x: (Core.dateOf(b.t).getTime() - t0) / 6048e5, y: b.kg})).filter(b => b.x > -4.2);
    if (p.length < 3) return null;
    const xs = p.map(b => b.x); if (Math.max(...xs) - Math.min(...xs) < 1.4) return null;
    const mx = xs.reduce((a, b) => a + b, 0) / p.length, my = p.reduce((a, b) => a + b.y, 0) / p.length;
    const k = p.reduce((a, b) => a + (b.x - mx) * (b.y - my), 0) / p.reduce((a, b) => a + (b.x - mx) * (b.x - mx), 0);
    return {rate: k, pct: k / my * 100};
  }
  function insights(state, C, list, today) {
    const out = [], goal = state.prefs.goal || '', hush = state.hush || {}, kg = x => Math.round(x * 100) / 100 + ' kg';
    C.cfg.lifts.forEach(L => {
      const p = History.series(list, L.id, !!C.cfg.twins[L.name.toLowerCase()]), z = p[p.length - 1], o = z && STEADY[L.engine] && nextOpen(C, L.id); if (!o || !z.kg) return;
      const top = Math.max(...o.s.p.sets.map(x => (isNum_(x.kg) ? x.kg : 0))), at = o.s.p.sets.findIndex(x => x.kg === top), t = o.s.p.sets[at], plan = t && t.kg; if (!isNum_(plan) || plan <= 0) return;
      const where = {n: o.n, d: o.d, pos: o.pos, set: at + 1}, hit = z.sets.find(x => x.kg === z.kg);
      if (Math.abs(z.kg - plan) / Math.max(z.kg, plan) > .3) {
        out.push({key: 'odd|' + L.id + '|' + z.kg + '|' + plan, id: L.id, kind: 'odd', t: L.name + ': is ' + kg(plan) + ' right?', s: 'You last did ' + kg(z.kg) + ' × ' + hit.reps + ', but ' + kg(plan) + ' × ' + t.reps + ' is planned next.', btn: 'Plan ' + kg(z.kg), to: Object.assign({kg: z.kg}, where)});
        return;
      }
      // Four workouts or more, over two weeks: nothing better in the last three than before them.
      if (p.length < 4 || !z.e1 || !SLOW[L.engine]) return;
      const late = p.slice(-3), before = p.slice(0, -3), best = a => Math.max(...a.map(x => x.e1)), days = (Core.dateOf(z.date) - Core.dateOf(p[p.length - 4].date)) / 864e5;
      if (days < 13 || best(late) > best(before) * 1.005 || plan < z.kg * .93) return;
      if (goal === 'cut') { out.push({key: 'hold|' + L.id + '|' + z.date, id: L.id, kind: 'info', t: L.name + ' is holding', s: 'No new best in three workouts. While you are losing weight, keeping your strength is the goal, so there is nothing to fix.'}); return; }
      const inc = L.inc > 0 ? L.inc : 2.5, to = rnd_(plan * .9, inc);
      if (to > 0 && to < plan) out.push({key: 'stall|' + L.id + '|' + z.date, id: L.id, kind: 'stall', t: L.name + ' has stalled', s: 'No new best in three workouts. A step back of about 10% and building up again often gets it moving.', btn: 'Go to ' + kg(to), to: Object.assign({kg: to}, where)});
    });
    const t = goal ? trend(state.body, today) : null;
    if (t) {
      const a = Math.abs(t.pct), say = (t.rate < 0 ? 'losing ' : 'gaining ') + Math.round(Math.abs(t.rate) * 100) / 100 + ' kg a week';
      const wk = Core.isoOf(today).slice(0, 7);
      if (goal === 'cut') out.push(t.pct < -1.05 ? {key: 'fast|' + wk, kind: 'body', t: 'Your weight is dropping fast', s: 'You are ' + say + ', about ' + r1(a) + '% of your weight. Up to 1% a week is easier on your strength.'}
        : t.pct > -.2 ? {key: 'slow|' + wk, kind: 'body', t: 'Your weight is barely moving', s: 'Over the last weeks you are ' + (Math.abs(t.rate) < .05 ? 'staying the same' : say) + '. If you want to lose weight, there is no deficit yet.'}
          : {key: 'good|' + wk, kind: 'info', t: 'Weight loss is on track', s: 'You are ' + say + ', a pace that is easy on your strength.'});
      if (goal === 'build') out.push(t.pct < 0.02 ? {key: 'nogain|' + wk, kind: 'body', t: 'You are not gaining weight', s: 'Over the last weeks you are ' + (Math.abs(t.rate) < .05 ? 'staying the same' : say) + '. Building muscle goes easier with a small surplus.'}
        : t.pct > .55 ? {key: 'gainfast|' + wk, kind: 'body', t: 'You are gaining quickly', s: 'You are ' + say + '. Slower usually means less of it is fat.'}
          : {key: 'gain|' + wk, kind: 'info', t: 'Weight gain is on track', s: 'You are ' + say + '.'});
    }
    const w = C.sim.weeks[C.current], left = w.days.filter(d => d.slots.length && !d.slots.some(s => s.j && s.j.logged)), dow = today.getDay() || 7, m = C.meta.find(x => x.n === C.current);
    if (m && m.current && left.length > 8 - dow) out.push({key: 'behind|' + state.setup.bloc + '|' + C.current, kind: 'info', t: left.length + ' workouts left, ' + (8 - dow) + (dow === 7 ? ' day' : ' days') + ' to go', s: 'You cannot fit them all in this week. Start with day ' + left.slice().sort((a, b) => Math.min(...a.slots.map(rankOf)) - Math.min(...b.slots.map(rankOf)) || a.d - b.d)[0].d + '; what you miss carries over at the same weights.'});
    const rank = {odd: 0, stall: 1, body: 2, info: 3};
    return out.filter(x => !hush[x.key]).sort((a, b) => rank[a.kind] - rank[b.kind]);
  }

  // ---- how regular you are
  const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() || 7) - 1)); return x; };
  function calendar(works, today, weeks) {
    const by = {}; works.forEach(w => { by[w.date] = (by[w.date] || 0) + w.sets + (w.sets ? 0 : 1); });
    const m = monday(today), rows = [], now = Core.isoOf(today);
    for (let i = weeks - 1; i >= 0; i--) { const row = []; for (let d = 0; d < 7; d++) { const x = new Date(m.getFullYear(), m.getMonth(), m.getDate() - i * 7 + d), k = Core.isoOf(x); row.push({t: k, sets: by[k] || 0, now: k === now, later: k > now}); } rows.push(row); }
    // Weeks in a row with a workout. A week that has only just begun does not break it.
    const has = {}; Object.keys(by).forEach(k => { has[Core.isoOf(monday(Core.dateOf(k)))] = 1; });
    let streak = 0; const x = monday(today); if (!has[Core.isoOf(x)]) x.setDate(x.getDate() - 7);
    while (has[Core.isoOf(x)]) { streak++; x.setDate(x.getDate() - 7); }
    return {rows: rows, streak: streak};
  }
  // The same day of the program, the time before.
  function compare(works, bloc, n, d) {
    const me = works.find(w => w.bloc === bloc && w.n === n && w.d === d), was = me && works.find(w => w !== me && w.d === d && w.vol > 0 && (w.bloc < bloc || (w.bloc === bloc && w.n < n)));
    return me && was ? {vol: me.vol - was.vol, pct: Math.round((me.vol / was.vol - 1) * 100), n: was.n, bloc: was.bloc} : null;
  }
  // What an estimated max is worth at other rep counts.
  const table = e1 => [1, 3, 5, 8, 10, 12].map(r => ({reps: r, kg: Math.floor((r === 1 ? e1 : e1 / (1 + r / 30)) * 2) / 2}));
  return {rest, suggested, setsOf, cutKey, minutes, shorten, insights, trend, calendar, compare, table, nextOpen, TRIM};
})();

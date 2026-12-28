'use strict';
// The progress screen: this week, every exercise with its chart and bests, all workouts, and the body (ui_body.js).
(() => {
  const {esc, n2, show, list, acts, change, draw, setT} = UI;
  const S = () => UI.S, C = () => UI.C;
  let part = 'week', shown = 15;
  const day = s => fmt_(Core.dateOf(s), 'EEE d MMM'), short = s => { const d = Core.dateOf(s); return d.getDate() + ' ' + MON_[d.getMonth()]; };
  const f1 = x => String(Math.round(x * 10) / 10);

  UI.progress = () => '<div class="page"><h1>Progress</h1><div class="seg" role="group" aria-label="Parts of your progress">' + [['week', 'This week'], ['lifts', 'Exercises'], ['log', 'Workouts'], ['body', 'Body']]
    .map(x => '<button data-act="ppart" data-v="' + x[0] + '" aria-pressed="' + (part === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' + ({week: weekPart, lifts: liftPart, log: logPart, body: () => FoodUI.bodyPart()})[part]() + '</div>';

  // points: [{x: 'yyyy-mm-dd', y}]. Two workouts on one day: the best one counts.
  function chart(points, unit, name) {
    const by = {}; points.forEach(p => { by[p.x] = Math.max(by[p.x] === undefined ? -1e9 : by[p.x], p.y); }); const p = Object.keys(by).sort().map(x => ({x: x, y: by[x]}));
    return p.length < 2 ? '<p class="sub">The chart starts after two workouts.</p>' : Kit.chart([{n: name, u: unit, p: p, tone: 't0'}], {key: 'lift'}).replace('<svg ', '<svg class="chart" ');
  }

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // The last 16 weeks, a column for each. Darker = more sets.
  function calendarCard(works) {
    const c = Coach.calendar(works, new Date(), 16), days = c.rows.reduce((a, r) => a + r.filter(x => x.sets).length, 0), top = Math.max(12, ...c.rows.map(r => Math.max(...r.map(x => x.sets))));
    let g = '', was = '';
    c.rows.forEach((r, x) => {
      const m = months[Core.dateOf(r[0].t).getMonth()]; if (m !== was && x < 15) g += '<text class="gt" x="' + (x * 20 + 1) + '" y="9">' + m + '</text>'; was = m;
      r.forEach((d, y) => { if (!d.later) g += '<rect class="day' + (d.sets ? ' on' : '') + (d.now ? ' now' : '') + '" x="' + (x * 20 + 1) + '" y="' + (y * 20 + 15) + '" width="17" height="17" rx="4"' + (d.sets ? ' fill-opacity="' + (.35 + .65 * Math.min(1, d.sets / top)).toFixed(2) + '"' : '') + '/>'; });
    });
    return '<section class="card"><h2>' + (c.streak > 1 ? c.streak + ' weeks in a row' : 'Your training days') + '</h2><p>' + days + (days === 1 ? ' training day' : ' training days') + ' in the last 16 weeks. Every column is a week from Monday to Sunday.</p><svg class="cal" viewBox="0 0 320 155" role="img" aria-label="' + days + ' training days in the last 16 weeks">' + g + '</svg><p class="b-key" aria-hidden="true">Fewer sets<svg viewBox="0 0 56 12">' + [0, .35, .6, .8, 1].map((o, i) => '<rect class="day' + (i ? ' on' : '') + '" x="' + i * 11 + '" width="9" height="12" rx="2.5"' + (i ? ' fill-opacity="' + o + '"' : '') + '/>').join('') + '</svg>More</p></section>';
  }
  function weekPart() {
    const n = C().current, w = History.workouts(UI.hist()), inWeek = History.within(S(), C(), n), now = w.filter(inWeek), days = C().sim.weeks[n].days.length;
    const sets = now.reduce((a, x) => a + x.sets, 0), vol = now.reduce((a, x) => a + x.vol, 0);
    const m = History.perMuscle(S(), C(), n, UI.hist()), top = Math.max(1, ...Object.values(m).map(x => x.plan)), some = Lib.MUSCLES.filter(k => m[k].plan > 0).sort((a, b) => m[b].plan - m[a].plan), none = Lib.MUSCLES.filter(k => !m[k].plan);
    // Personal bests of this week.
    const best = [];
    UI.hist().filter(s => !s.cardio && inWeek(s)).forEach(s => History.records(UI.hist(), s.id, s, s.sets).forEach(r => best.push({t: s.name, s: r.what + ': ' + setT(s.sets[r.i].kg, s.sets[r.i].reps), act: 'exhistory', v: s.id})));
    return '<section class="card b-week" data-k="wk">' + Kit.ring(days ? now.length / days : 0, {size: 92, w: 9, fine: 1, in: '<b>' + now.length + '</b>'}) + '<div><h2>Week ' + n + '</h2><p>' + now.length + ' of ' + days + ' workouts' + (days && now.length >= days ? ', all done' : '') + '</p><div class="facts"><div><b>' + sets + '</b>' + (sets === 1 ? 'set' : 'sets') + '</div><div><b>' + Math.round(vol).toLocaleString('en') + '</b>kg lifted</div></div></div></section>' +
      UI.tips().map(UI.tipHtml).join('') +
      (best.length ? '<section class="card"><h2>New bests this week</h2>' + list(best) + '</section>' : '') +
      calendarCard(w) + '<section class="card"><h2>Sets per muscle</h2><p>Done and planned this week. An exercise counts half for the second muscle it trains.</p>' + (some.length ? '<div class="bars">' + some.map(k => '<div><span>' + k + '</span><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="pl" width="' + (m[k].plan / top * 100).toFixed(1) + '" height="10"/><rect class="dn" width="' + (m[k].done / top * 100).toFixed(1) + '" height="10"/></svg><b>' + n2(m[k].done) + ' of ' + n2(m[k].plan) + '</b></div>').join('') + '</div>' : '<p>Nothing planned this week.</p>') +
      (some.length && none.length ? '<p class="gap">Not trained this week: ' + none.join(', ').toLowerCase() + '.</p>' : '') + '</section>';
  }

  function liftPart() {
    const h = UI.hist(), ids = {};
    C().cfg.lifts.forEach(L => { ids[History.numberIn(h, L.id)] = L.name; });
    h.forEach(s => { if (!s.cardio && !ids[s.id]) ids[s.id] = s.name; });
    const rows = Object.keys(ids).map(id => ({id: id, name: ids[id], p: History.series(h, id), L: C().cfg.byId[id]})).filter(x => x.p.length).sort((a, b) => a.name.localeCompare(b.name));
    if (!rows.length) return '<section class="card empty"><h2>Nothing logged yet</h2><p>After your first workout you see your bests and charts here.</p></section>';
    return '<section class="card"><p>Estimated max: the most you could probably lift once, worked out from your sets.</p><div class="list b-list">' + rows.map(x => {
      const e = Math.max(...x.p.map(q => q.e1)), a = x.p[0].e1, z = x.p[x.p.length - 1].e1, go = e && a && x.p.length > 1 && Math.abs(z - a) >= .5 ? (z > a ? '+' : '−') + f1(Math.abs(z - a)) + ' kg since the start' : '', ys = x.p.slice(-12).map(q => (e ? q.e1 : q.reps));
      return '<button data-act="exhistory" data-v="' + esc(x.id) + '"><span class="b-rn"><b>' + esc(x.name) + '</b><small>' + (go || (x.p.length === 1 ? 'One workout' : x.p.length + ' workouts')) + (x.L ? '' : ' · not in your program now') + '</small></span>' + Kit.spark(ys, 't0') + '<em>' + (e ? f1(z) + '<small>kg</small>' : Math.max(...x.p.map(q => q.reps)) + '<small>reps</small>') + '</em></button>';
    }).join('') + '</div></section>';
  }
  function exercise(id) {
    const h = UI.hist(), p = History.series(h, id), L = C().cfg.byId[id], name = L ? L.name : id.charAt(0) === '~' ? id.slice(1) : (h.find(s => s.id === id) || {}).name || '';
    let t = '<h2 id="sheet-title">' + esc(name) + '</h2>';
    const same = L ? Core.twinsOf(S(), id) : [];
    if (same.length > 1) t += '<p class="sub">In your program more than once. This is all of it together.</p>' + same.map(l => { const M = C().cfg.byId[l.id], st = C().sim.states[l.id], known = st && isNum_(st[WF[M.engine]]); return '<p class="sub"><b>' + esc(Core.apart(S(), l.id)) + '</b>: ' + esc(M.style + (known ? '. Now: ' + ENGINES[M.engine].status(st, M) : '')) + '</p>'; }).join('');
    else if (L) {
      const st = C().sim.states[id], E = ENGINES[L.engine], known = st && isNum_(st[WF[L.engine]]);
      t += '<p class="sub">' + esc(L.style + (known ? '. Now: ' + E.status(st, L) : '')) + '</p>';
      // Which progressions it went through this bloc.
      const u = C().sim.used[id] || {}, path = []; let prev = '';
      C().meta.forEach(m => { const w = u[m.n]; if (m.n <= C().current && w && w.main && w.main !== prev) { path.push(prev ? w.main + ' from week ' + m.n : w.main); prev = w.main; } });
      if (path.length > 1) t += '<p class="sub">This bloc: ' + esc(path.join(', then ')) + '</p>';
    }
    if (!p.length) t += '<p class="sub gap">Not logged yet.</p>';
    else {
      const w = p.some(x => x.e1 > 0), heavy = [].concat(...p.map(x => x.sets.map(s => ({s: s, d: x.date})))).sort((a, b) => (b.s.kg || 0) - (a.s.kg || 0) || b.s.reps - a.s.reps)[0], e = p.slice().sort((a, b) => b.e1 - a.e1)[0];
      t += '<div class="facts">' + (w ? '<div><b>' + f1(e.e1) + ' kg</b>best estimated max</div>' : '') + '<div><b>' + esc(setT(heavy.s.kg, heavy.s.reps)) + '</b>' + (w ? 'heaviest set' : 'most reps') + ', ' + short(heavy.d) + '</div></div>' +
        '<h3>' + (w ? 'Estimated max in kg' : 'Most reps in a set') + '</h3>' + chart(p.filter(x => !w || x.e1 > 0).map(x => ({x: x.date, y: w ? x.e1 : x.reps})), w ? 'kg' : 'reps', name) +
        (w ? '<h3>What that max is worth, in kg</h3><div class="worth">' + Coach.table(e.e1).map(x => '<div><b>' + n2(x.kg) + '</b>× ' + x.reps + '</div>').join('') + '</div>' : '') +
        '<h3>Workouts</h3><ul class="hist">' + p.slice().reverse().slice(0, 30).map(x => '<li><span>' + day(x.date) + '</span><b>' + esc(x.sets.map(UI.shortT).join('  ·  ')) + '</b></li>').join('') + '</ul>';
    }
    show(t + '<button class="btn main wide" data-act="close">Close</button>', {kind: 'history'});
  }

  function logPart() {
    const w = History.workouts(UI.hist());
    if (!w.length) return '<section class="card empty"><h2>No workouts yet</h2><p>Everything you log shows up here.</p></section>';
    const top = Math.max(1, ...w.map(x => x.vol)); let was = '', h = '';
    w.slice(0, shown).forEach((x, i) => {
      const k = History.whereT(x).replace(/, day \d+$/, ''); if (k !== was) { h += (was ? '</div></section>' : '') + '<section class="card b-log" data-k="log' + i + '"><h2>' + esc(k) + '</h2><div class="list b-list">'; was = k; }
      h += '<button data-act="workout" data-v="' + i + '"><span class="b-rn"><b>' + day(x.date) + '</b><small>' + esc(x.d && S().setup.bloc === x.bloc && !x.p ? Core.dayName(S(), x.d) : 'Day ' + x.d) + ' · ' + (x.sets ? x.sets + (x.sets === 1 ? ' set' : ' sets') : 'cardio') + '</small></span>' + (x.vol ? '<svg class="b-vol" viewBox="0 0 60 6" preserveAspectRatio="none" aria-hidden="true"><rect class="pl" width="60" height="6"/><rect class="dn" width="' + (x.vol / top * 60).toFixed(1) + '" height="6"/></svg><em>' + Math.round(x.vol).toLocaleString('en') + '<small>kg</small></em>' : '') + '</button>';
    });
    return h + '</div></section>' + (w.length > shown ? '<button class="btn wide" data-act="morelog">Show older workouts</button>' : '');
  }
  function workout(i) {
    const w = History.workouts(UI.hist())[i];
    show('<h2 id="sheet-title">' + day(w.date) + '</h2><p class="sub">' + esc(History.whereT(w)) + '</p><ul class="hist">' + w.items.map(s => '<li><span>' + esc(s.cardio ? 'Cardio' : s.name) + '</span><b>' + esc(s.cardio ? [isNum_(s.min) ? s.min + ' min' : '', isNum_(s.km) ? s.km + ' km' : ''].filter(Boolean).join(', ') : s.sets.map(UI.shortT).join('  ·  ')) + '</b></li>').join('') + '</ul><button class="btn main wide" data-act="close">Close</button>', {kind: 'workout'});
  }

  Object.assign(acts, {
    ppart: b => { window.scrollTo(0, 0); part = b.dataset.v; shown = 15; draw(); }, exhistory: b => { const p = UI.panel; exercise(b.dataset.v || (p && p.id)); }, workout: b => workout(Number(b.dataset.v)), morelog: () => { shown += 30; draw(); },
    // The goal for the training advice, and the pace of the food targets with it.
    goal: b => { const v = b.dataset.v; if (FoodUI.goal) FoodUI.goal(v); else change(() => { S().prefs.goal = v; return {ok: true}; }); }
  });
})();

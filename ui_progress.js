'use strict';
// The progress screen: this week, every exercise with its chart and bests, all workouts, and body weight.
(() => {
  const {esc, n2, show, close, toast, list, acts, change, draw, setT, readNum} = UI;
  const S = () => UI.S, C = () => UI.C;
  let part = 'week', shown = 15;
  const day = s => fmt_(Core.dateOf(s), 'EEE d MMM'), short = s => { const d = Core.dateOf(s); return d.getDate() + ' ' + MON_[d.getMonth()]; };
  const f1 = x => String(Math.round(x * 10) / 10);

  UI.progress = () => '<div class="page"><h1>Progress</h1><div class="seg" role="group" aria-label="Parts of your progress">' + [['week', 'This week'], ['lifts', 'Exercises'], ['log', 'Workouts'], ['body', 'Weight']]
    .map(x => '<button data-act="ppart" data-v="' + x[0] + '" aria-pressed="' + (part === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' + ({week: weekPart, lifts: liftPart, log: logPart, body: bodyPart})[part]() + '</div>';

  // points: [{x: 'yyyy-mm-dd', y}]. One line, its first and last date, and the lowest and highest value.
  function chart(points, unit, name) {
    if (points.length < 2) return '<p class="sub">The chart starts after two workouts.</p>';
    const W = 330, H = 150, L = 40, R = 14, T = 14, B = 24, ys = points.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo || hi * .1 || 1) * .15, a = lo - pad, b = hi + pad;
    const t0 = Core.dateOf(points[0].x).getTime(), t1 = Core.dateOf(points[points.length - 1].x).getTime();
    const X = p => L + (W - L - R) * (t1 > t0 ? (Core.dateOf(p.x).getTime() - t0) / (t1 - t0) : .5), Y = v => T + (H - T - B) * (1 - (v - a) / (b - a));
    const grid = (hi > lo ? [lo, hi] : [hi]).map(v => '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="gt" x="' + (L - 6) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + f1(v) + '</text>').join('');
    const dots = points.length <= 40 ? points : points.slice(-1);
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(name + ': from ' + f1(points[0].y) + ' to ' + f1(points[points.length - 1].y) + ' ' + unit) + '">' + grid +
      '<polyline class="ln" points="' + points.map(p => X(p).toFixed(1) + ',' + Y(p.y).toFixed(1)).join(' ') + '"/>' + dots.map(p => '<circle class="dt" cx="' + X(p).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="3.5"/>').join('') +
      '<text class="gt" x="' + L + '" y="' + (H - 6) + '">' + short(points[0].x) + '</text><text class="gt" x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + short(points[points.length - 1].x) + '</text></svg>';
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
    return '<section class="card"><h2>' + (c.streak > 1 ? c.streak + ' weeks in a row' : 'Your training days') + '</h2><p>' + days + (days === 1 ? ' training day' : ' training days') + ' in the last 16 weeks. Every column is a week from Monday to Sunday.</p><svg class="cal" viewBox="0 0 320 155" role="img" aria-label="' + days + ' training days in the last 16 weeks">' + g + '</svg></section>';
  }
  function weekPart() {
    const n = C().current, w = History.workouts(UI.hist()), bloc = S().setup.bloc, now = w.filter(x => x.bloc === bloc && x.n === n), days = C().sim.weeks[n].days.length;
    const sets = now.reduce((a, x) => a + x.sets, 0), vol = now.reduce((a, x) => a + x.vol, 0);
    const m = History.perMuscle(S(), C(), n), top = Math.max(1, ...Object.values(m).map(x => x.plan)), some = Lib.MUSCLES.filter(k => m[k].plan > 0).sort((a, b) => m[b].plan - m[a].plan), none = Lib.MUSCLES.filter(k => !m[k].plan);
    // Personal bests of this week.
    const best = [];
    UI.hist().filter(s => s.bloc === bloc && s.n === n && !s.cardio).forEach(s => History.records(UI.hist(), s.id, s, s.sets).forEach(r => best.push({t: s.name, s: r.what + ': ' + setT(s.sets[r.i].kg, s.sets[r.i].reps), act: 'exhistory', v: s.id})));
    return '<section class="card"><h2>Week ' + n + '</h2><div class="facts"><div><b>' + now.length + '</b>of ' + days + ' workouts</div><div><b>' + sets + '</b>sets</div><div><b>' + Math.round(vol).toLocaleString('en') + '</b>kg lifted</div></div></section>' +
      UI.tips().map(UI.tipHtml).join('') +
      (best.length ? '<section class="card"><h2>New bests this week</h2>' + list(best) + '</section>' : '') +
      calendarCard(w) + '<section class="card"><h2>Sets per muscle</h2><p>Done and planned this week. An exercise counts half for the second muscle it trains.</p>' + (some.length ? '<div class="bars">' + some.map(k => '<div><span>' + k + '</span><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="pl" width="' + (m[k].plan / top * 100).toFixed(1) + '" height="10"/><rect class="dn" width="' + (m[k].done / top * 100).toFixed(1) + '" height="10"/></svg><b>' + n2(m[k].done) + ' of ' + n2(m[k].plan) + '</b></div>').join('') + '</div>' : '<p>Nothing planned this week.</p>') +
      (some.length && none.length ? '<p class="gap">Not trained this week: ' + none.join(', ').toLowerCase() + '.</p>' : '') + '</section>';
  }

  function liftPart() {
    const h = UI.hist(), ids = {};
    C().cfg.lifts.forEach(L => { ids[L.id] = L.name; });
    h.forEach(s => { if (!s.cardio && !ids[s.id]) ids[s.id] = s.name; });
    const rows = Object.keys(ids).map(id => ({id: id, name: ids[id], p: History.series(h, id), L: C().cfg.byId[id]})).filter(x => x.p.length).sort((a, b) => a.name.localeCompare(b.name));
    if (!rows.length) return '<section class="card empty"><h2>Nothing logged yet</h2><p>After your first workout you see your bests and charts here.</p></section>';
    return '<section class="card"><p>Estimated max: the most you could probably lift once, worked out from your sets.</p>' + list(rows.map(x => {
      const e = Math.max(...x.p.map(q => q.e1)), a = x.p[0].e1, z = x.p[x.p.length - 1].e1;
      const go = e && a && x.p.length > 1 && Math.abs(z - a) >= .5 ? ' (' + (z > a ? '+' : '−') + f1(Math.abs(z - a)) + ' since the start)' : '';
      return {act: 'exhistory', v: x.id, t: x.name, s: (e ? 'Estimated max ' + f1(z) + ' kg' + go : 'Best ' + Math.max(...x.p.map(q => q.reps)) + ' reps') + (x.L ? '' : ' · not in your program now')};
    })) + '</section>';
  }
  function exercise(id) {
    const h = UI.hist(), p = History.series(h, id), L = C().cfg.byId[id], name = L ? L.name : id.charAt(0) === '~' ? id.slice(1) : (h.find(s => s.id === id) || {}).name || '';
    let t = '<h2 id="sheet-title">' + esc(name) + '</h2>';
    if (L) {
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
    return '<section class="card">' + list(w.slice(0, shown).map((x, i) => ({act: 'workout', v: i, t: day(x.date), s: 'Bloc ' + x.bloc + ', week ' + x.n + ', day ' + x.d + ' · ' + (x.sets ? x.sets + (x.sets === 1 ? ' set · ' : ' sets · ') + Math.round(x.vol).toLocaleString('en') + ' kg' : 'cardio')}))) + '</section>' + (w.length > shown ? '<button class="btn wide" data-act="morelog">Show older workouts</button>' : '');
  }
  function workout(i) {
    const w = History.workouts(UI.hist())[i];
    show('<h2 id="sheet-title">' + day(w.date) + '</h2><p class="sub">Bloc ' + w.bloc + ', week ' + w.n + ', day ' + w.d + '</p><ul class="hist">' + w.items.map(s => '<li><span>' + esc(s.cardio ? 'Cardio' : s.name) + '</span><b>' + esc(s.cardio ? [isNum_(s.min) ? s.min + ' min' : '', isNum_(s.km) ? s.km + ' km' : ''].filter(Boolean).join(', ') : s.sets.map(UI.shortT).join('  ·  ')) + '</b></li>').join('') + '</ul><button class="btn main wide" data-act="close">Close</button>', {kind: 'workout'});
  }

  function bodyPart() {
    const b = S().body.slice().sort((x, y) => (x.t < y.t ? -1 : 1)), z = b[b.length - 1];
    let ch = '';
    if (z) { const d = Core.dateOf(z.t); d.setDate(d.getDate() - 28); const from = b.find(x => x.t >= Core.isoOf(d)); if (from && from !== z) { const x = z.kg - from.kg; ch = Math.abs(x) < .05 ? 'The same as on ' + short(from.t) : (x > 0 ? '+' : '−') + f1(Math.abs(x)) + ' kg since ' + short(from.t); } }
    const goal = S().prefs.goal || '', t = z && Coach.trend(b, new Date());
    if (t) ch += (ch ? '. ' : '') + (Math.abs(t.rate) < .05 ? 'Steady over the last weeks' : (t.rate < 0 ? 'Losing ' : 'Gaining ') + Math.round(Math.abs(t.rate) * 100) / 100 + ' kg a week');
    return '<section class="card"><h2>Your goal</h2><p>The advice in the app takes it into account.</p><div class="chips">' + [['cut', 'Lose weight'], ['', 'Stay the same'], ['build', 'Build muscle']].map(x => '<button data-act="goal" data-v="' + x[0] + '" aria-pressed="' + (goal === x[0]) + '">' + x[1] + '</button>').join('') + '</div></section>' +
      '<section class="card"><h2>' + (z ? f1(z.kg) + ' kg' : 'Body weight') + '</h2><p>' + (z ? day(z.t) + (ch ? '. ' + ch : '') : 'Weigh yourself now and then and see it next to your training.') + '</p>' +
      '<div class="inline"><label for="bw">Today in kg<input class="field" id="bw" inputmode="decimal" autocomplete="off"></label><button class="btn main" data-act="bwsave">Save</button></div><p class="err" id="bwerr" role="alert"></p>' + (b.length ? chart(b.map(x => ({x: x.t, y: x.kg})), 'kg', 'Body weight') : '') + '</section>' +
      (b.length ? '<section class="card"><h2>All entries</h2><ul class="hist del">' + b.slice().reverse().slice(0, 60).map(x => '<li><span>' + day(x.t) + '</span><b>' + f1(x.kg) + ' kg</b><button data-act="bwdelete" data-v="' + x.t + '" aria-label="Remove ' + day(x.t) + '">✕</button></li>').join('') + '</ul></section>' : '');
  }

  Object.assign(acts, {
    ppart: b => { window.scrollTo(0, 0); part = b.dataset.v; shown = 15; draw(); }, exhistory: b => { const p = UI.panel; exercise(b.dataset.v || (p && p.id)); }, workout: b => workout(Number(b.dataset.v)), morelog: () => { shown += 30; draw(); },
    bwsave: () => {
      const v = readNum('bw');
      if (v === '' || Number.isNaN(v) || v < 25 || v > 350) { UI.$('bwerr').textContent = 'Type your weight in kg, such as 72.4.'; return; }
      const t = Core.isoOf(new Date());
      change(() => { S().body = S().body.filter(x => x.t !== t).concat([{t: t, kg: v}]); return {ok: true}; }, 'Body weight saved');
    },
    goal: b => change(() => { S().prefs.goal = b.dataset.v; return {ok: true}; }),
    bwdelete: b => change(() => { S().body = S().body.filter(x => x.t !== b.dataset.v); return {ok: true}; }, 'Entry removed')
  });
})();

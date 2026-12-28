'use strict';
// Trends: how you eat over time next to your weight and training, your own charts, the report and the exports.
// A day without food logged is not known. It never counts as 0.
window.FoodUI = window.FoodUI || {};
(() => {
  const {esc, $, acts} = UI, {ic, chips, seg, run, short} = Kit, U = FoodUI, AT = Nutri.AT;
  const shift = Food.shift, today = () => Food.today(), set = () => Food.set(), prefs = () => Food.prefs();
  const go = p => (Kit.top() ? Kit.push(p) : Kit.open(p));
  const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100, mean = l => l.reduce((a, b) => a + b, 0) / l.length, dnum = d => Math.round(Core.dateOf(d).getTime() / 864e5), gap = (a, b) => dnum(b) - dnum(a);
  const en = x => (prefs().kj ? Math.round(x * 4.184 / 10) * 10 : Math.round(x)).toLocaleString('en') + ' ' + eu(), eu = () => (prefs().kj ? 'kJ' : 'kcal'), ef = () => (prefs().kj ? 4.184 : 1), big = x => Math.round(x).toLocaleString('en');
  const long = d => { const x = typeof d === 'string' ? Core.dateOf(d) : d; return x.getDate() + ' ' + MON_[x.getMonth()] + ' ' + x.getFullYear(); };
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

  // ------------------------------------------------------------ days and periods
  const PER = [['14', '2 weeks'], ['28', '4 weeks'], ['91', '3 months'], ['365', '1 year'], ['all', 'All']];
  let per = '28', pick = '';
  function first() {
    const l = Food.range('2000-01-01', today()).slice(0, 1).concat(Food.bios('weight').slice(0, 1).map(x => x.d), Food.bios('').slice(0, 1).map(x => x.d)).sort(); return l[0] || today();
  }
  const from = p => (p === 'all' ? [first(), shift(today(), -13)].sort()[0] : shift(today(), 1 - Number(p)));
  // Days that count: with food, and today only once it is marked complete.
  const counted = (a, b) => Food.range(a, b).filter(d => d !== today() || Food.total(d).ok);
  // Scores of a day, kept as long as its targets are the same object: food.js makes a new one when that day, your weight or a setting changes.
  const memo = new WeakMap();
  function info(d) {
    const p = Food.plan(d); let x = memo.get(p); if (!x) memo.set(p, x = {plan: p, s: {}}); return x;
  }
  const planOf = d => info(d).plan;
  function scoreOf(d, k) {
    const x = info(d); if (k in x.s) return x.s[k];
    const s = Nutri.SCORES.find(q => q.k === k), r = s && Nutri.score(s.l, x.v = x.v || Nutri.known(Food.total(d).t, x.plan.need), x.plan.need, Food.netOpt()); return (x.s[k] = r ? r.s : null);
  }

  // ------------------------------------------------------------ series. Codes: n: nutrient, b: measurement, s: score, e:burned, w:water, x:gki, g:sets, f:hours
  const TONE = {kcal: 't0', prot: 't1', carb: 't2', net: 't2', fat: 't3'};
  const mondays = new Map(), monday = d => { let m = mondays.get(d); if (!m) mondays.set(d, m = shift(d, 1 - (Core.dateOf(d).getDay() || 7))); return m; };
  let trained = {of: null, l: []};
  function setsBy(a, b) { const by = {}; if (!UI.S || !UI.C) return by; const h = UI.hist(); if (trained.of !== h) trained = {of: h, l: History.workouts(h)}; trained.l.forEach(w => { if (w.sets && w.date >= a && w.date <= b) by[w.date] = (by[w.date] || 0) + w.sets; }); return by; }
  function nameOf(c) {
    const k = c.slice(2); switch (c.charAt(0)) {
      case 'n': return k === 'kcal' ? 'Energy eaten' : (Nutri.BY[k] || {n: k}).n; case 'b': return k === 'bp2' ? 'Lower blood pressure' : k === 'bp' ? 'Upper blood pressure' : Food.bioDef(k).n; case 's': return (Nutri.SCORES.find(x => x.k === k) || {n: k}).n + ' score'; case 'e': return 'Energy burned'; case 'w': return 'Water drunk'; case 'x': return 'Glucose ketone index'; case 'g': return 'Training sets'; default: return 'Fasting';
    }
  }
  const unitOf = c => { const k = c.slice(2); switch (c.charAt(0)) { case 'n': return k === 'kcal' ? eu() : (Nutri.BY[k] || {u: ''}).u; case 'b': return Food.bioDef(k === 'bp2' ? 'bp' : k).u; case 's': return 'of 100'; case 'e': return eu(); case 'w': return 'ml'; case 'g': return 'sets'; case 'f': return 'h'; default: return 'index'; } };
  function readings(k, a, b) {
    const by = {}, two = k === 'bp2'; Food.bios(two ? 'bp' : k).forEach(x => { const v = two ? x.v2 : x.v; if (x.d >= a && x.d <= b && v !== undefined && v !== null && v !== '') (by[x.d] = by[x.d] || []).push(Number(v)); });
    return Object.keys(by).sort().map(d => ({x: d, y: k === 'weight' ? by[d][by[d].length - 1] : mean(by[d])}));
  }
  function eatenOf(d, k, o) { const t = Food.total(d), i = AT[k === 'net' ? 'carb' : k]; if (k !== 'water' && !(t.t.g > 0 && t.t.w[i] / t.t.g >= .5)) return null; const v = Nutri.val(t.v, k, o); return v === undefined ? null : v; }
  // Is there anything to show? Looked for from today back, so that it is mostly known after one day.
  function filled(c, a, b) {
    const y = c.charAt(0), k = c.slice(2), o = Food.netOpt(); if (y === 'w') { for (let d = b; d >= a; d = shift(d, -1)) if (Food.total(d).water > 0) return true; return false; } if (!'nse'.includes(y)) return points(c, a, b).length > 0; if (y !== 'n' && !Food.ready()) return false;
    const l = counted(a, b); if (y === 'e') return l.length > 0; for (let i = l.length - 1; i >= 0; i--) if ((y === 'n' ? eatenOf(l[i], k, o) : scoreOf(l[i], k)) !== null) return true; return false;
  }
  function points(c, a, b) {
    const k = c.slice(2), o = Food.netOpt(), out = [];
    switch (c.charAt(0)) {
      // Left out when less than half of what you ate has a value for it.
      case 'n': counted(a, b).forEach(d => { const v = eatenOf(d, k, o); if (v !== null) out.push({x: d, y: k === 'kcal' ? v * ef() : v}); }); return out;
      case 'b': return readings(k, a, b);
      case 's': if (Food.ready()) counted(a, b).forEach(d => { const v = scoreOf(d, k); if (v !== null) out.push({x: d, y: v}); }); return out;
      case 'e': if (Food.ready()) counted(a, b).forEach(d => out.push({x: d, y: planOf(d).b.all * ef()})); return out;
      case 'w': for (let d = a; d <= b; d = shift(d, 1)) { const w = Food.total(d).water; if (w > 0) out.push({x: d, y: w}); } return out;
      case 'x': { const g = {}; readings('glu', a, b).forEach(p => { g[p.x] = p.y; }); return readings('ketb', a, b).filter(p => g[p.x] && p.y > 0).map(p => ({x: p.x, y: g[p.x] / p.y})); }
      case 'g': { const s = setsBy(a, b); return Object.keys(s).sort().map(d => ({x: d, y: s[d]})); }
      default: { const by = {}; Object.values(Food.doc('fast').f).forEach(f => { if (!f.b) return; const d = Core.isoOf(new Date(f.b)); if (d >= a && d <= b) by[d] = (by[d] || 0) + (f.b - f.a) / 36e5; }); return Object.keys(by).sort().map(d => ({x: d, y: by[d]})); }
    }
  }
  // Days together into weeks or months: the average of the days that are known (sets are added up).
  function pack(p, by, add) {
    if (by === 'day') return p; const g = {}; p.forEach(q => { const k = by === 'week' ? monday(q.x) : q.x.slice(0, 7) + '-01'; (g[k] = g[k] || []).push(q.y); });
    return Object.keys(g).sort().map(k => { const mid = shift(k, by === 'week' ? 3 : 14); return {x: mid > today() ? today() : mid, y: add ? g[k].reduce((a, b) => a + b, 0) : mean(g[k]), n: g[k].length, t: by === 'week' ? 'Week of ' + short(k) : MON_[Core.dateOf(k).getMonth()] + ' ' + k.slice(0, 4)}; });
  }
  const auto = n => (n <= 45 ? 'day' : n <= 400 ? 'week' : 'month'), STEP = {day: 1, week: 7, month: 30};
  function series(codes, a, b, by) {
    const used = {};
    return codes.map(c => {
      const k = c.slice(2), y = c.charAt(0), p = pack(points(c, a, b), by, y === 'g'), bar = c === 'n:kcal' || y === 'w' || y === 'g' || y === 'f' || (y === 'n' && codes.length === 1);
      let t = y === 'n' ? TONE[k] : c === 'e:burned' ? 'r-c3' : ''; if (!t || used[t]) t = ['t0', 'r-c2', 'r-c3', 't2'].find(q => !used[q]); used[t] = 1; return {c: c, n: nameOf(c), u: unitOf(c), p: p, kind: bar ? 'bar' : 'line', tone: t, step: STEP[by], span: y === 's' ? 25 : c === 'b:weight' || c === 'b:fat' ? 2 : 0, cap: y === 's'};
    });
  }
  const show = (x, u) => (u === 'kcal' || u === 'kJ' || u === 'ml' ? big(x) : Nutri.fmt(x, u));

  // ------------------------------------------------------------ the line through your weighings
  // Least squares over days. se: how sure the slope is; a scale and the water in your body move by a few hundred grams anyway.
  function fit(p) {
    if (p.length < 3) return null; const xs = p.map(q => dnum(q.x)), mx = mean(xs), my = mean(p.map(q => q.y)), sxx = xs.reduce((a, x) => a + (x - mx) * (x - mx), 0); if (!sxx) return null;
    const k = p.reduce((a, q, i) => a + (xs[i] - mx) * (q.y - my), 0) / sxx, v = p.reduce((a, q, i) => a + Math.pow(q.y - my - k * (xs[i] - mx), 2), 0) / (p.length - 2);
    return {k: k, se: Math.sqrt(Math.max(v, .35 * .35) / sxx), days: Math.max(...xs) - Math.min(...xs)};
  }
  function smooth(k) {
    if (U.bodyTrend) { const l = U.bodyTrend(k); if (l && l.length) return l; }
    let s = null, was = 0; return readings(k, '2000-01-01', '9999-12-31').map(q => { const d = dnum(q.x); s = s === null ? q.y : s + (1 - Math.exp(-(d - was) / 7)) * (q.y - s); was = d; return {x: q.x, y: s}; });
  }
  function line(kg, rate, goal, days) {
    const out = [], t = today(), stop = goal > 0 && (goal - kg) * rate > 0 ? (goal - kg) / rate * 7 : 1e9;
    for (let n = 7; n <= days; n += 7) { if (n >= stop) { out.push({x: shift(t, Math.max(1, Math.round(stop))), y: goal}); return out; } out.push({x: shift(t, n), y: kg + rate * n / 7}); } return out;
  }
  // Where your weight is going: by your weighings of the last four weeks, and by what you plan to eat. null: too little to go on.
  U.weightForecast = days => {
    const l = smooth('weight'), z = l[l.length - 1]; if (!z || gap(z.x, today()) > 28) return null;
    days = days || 56; const f = fit(readings('weight', shift(today(), -27), today())), ok = f && f.days >= 10, rate = ok ? f.k * 7 : 0, goal = set().goal.kg || 0, g = Food.ready() ? U.goalSums() : null, kg = z.y;
    const trend = ok ? {rate: rate, date: U.reach(kg, goal, rate)} : null, plan = g ? {rate: g.eff, date: U.reach(kg, goal, g.eff), ahead: line(kg, g.eff, goal, days)} : null; if (!trend && !plan) return null;
    let say; if (trend) {
      const still = Math.abs(rate) < .08; say = still ? 'Your weight is steady.' : 'You ' + (rate < 0 ? 'lose' : 'gain') + ' about ' + r2(Math.abs(rate)) + ' kg a week.';
      if (goal && Math.abs(goal - kg) < .3) say += ' You are at your goal weight.'; else if (goal && trend.date && !still) say += ' At this pace you reach ' + r1(goal) + ' kg around ' + long(trend.date) + '.'; else if (goal && plan && plan.date) say += ' With your plan you would reach ' + r1(goal) + ' kg around ' + long(plan.date) + '.'; else if (!still) say += ' In four weeks that is about ' + r1(kg + rate * 4) + ' kg.';
    } else say = 'Weigh yourself a few times over two weeks to see where you are going.' + (Math.abs(plan.rate) > .02 ? ' By your plan you ' + (plan.rate < 0 ? 'lose' : 'gain') + ' ' + r2(Math.abs(plan.rate)) + ' kg a week' + (plan.date ? ' and reach ' + r1(goal) + ' kg around ' + long(plan.date) : '') + '.' : '');
    return {kg: kg, goal: goal, ahead: trend ? line(kg, rate, goal, days) : [], say: say, trend: trend, plan: plan};
  };

  // ------------------------------------------------------------ what you really use in a day: what you ate, minus what went on (or plus what came off)
  function realNeed() {
    const end = Food.total(today()).ok ? today() : shift(today(), -1); let a = shift(end, -27), f = Food.range(a, end), w = readings('weight', a, end);
    if (!f.length || !w.length) return {ok: false, days: 0, n: f.length, w: w.length, need: 10};
    a = f[0] > w[0].x ? f[0] : w[0].x; f = f.filter(d => d >= a); w = w.filter(p => p.x >= a);
    const days = gap(a, end) + 1, n = f.length, need = Math.max(10, Math.ceil(days * .7)), out = {ok: false, days: days, n: n, w: w.length, need: need}, l = w.length >= 4 ? fit(w) : null;
    if (days < 14 || n < need || !l || l.days < 12) return out;
    const eat = f.map(d => Food.total(d).v[0]), m = mean(eat), sd = Math.sqrt(eat.reduce((q, x) => q + (x - m) * (x - m), 0) / Math.max(1, n - 1)), miss = sd / Math.sqrt(n) * Math.sqrt(Math.max(0, 1 - n / days));
    const kcal = m - l.k * Nutri.KG, pm = 1.96 * Math.sqrt(miss * miss + Math.pow(l.se * Nutri.KG, 2)), p = Food.ready() ? mean(f.map(d => planOf(d).b.all)) : null;
    Object.assign(out, {ok: true, kcal: kcal, pm: pm, eat: m, rate: l.k * 7, from: a, to: end, est: p});
    if (Food.ready()) {       // the energy at rest that makes the app's own sums come out at this need
      const me = Food.person(today()), act = (Nutri.ACTIVITY.find(x => x[0] === String(me.act)) || Nutri.ACTIVITY[1])[3], g = set().goal, t = f.map(d => Food.total(d)), adds = g.own > 0 ? !!g.addEx : g.addEx !== false, all = kcal - (me.tef ? m * .1 : 0);
      out.bmr = Math.round(adds ? (all - mean(t.map(x => x.ex))) / (1 + act * mean(t.map(x => 1 - Math.min(16, x.min / 60) / 16))) : all / (1 + act));
      out.can = pm <= 450 && out.bmr >= 800 && out.bmr <= 4500; out.used = me.bmrBy === 'own' && Math.abs(me.bmr - out.bmr) < 15;
    }
    return out;
  }
  U.realNeed = realNeed;
  acts['r-use'] = () => { const x = realNeed(); if (!x.can) return; const fixed = set().goal.own > 0; run(w => { Object.assign(w('set').profile, {bmrBy: 'own', bmr: x.bmr, bmrOn: today()}); }, fixed ? 'Saved. Your fixed target stays as it is.' : 'Your target now follows your real need'); };

  // ------------------------------------------------------------ cards
  const card = (k, t, inner, open) => '<section class="card r-card" data-k="r-' + k + '">' + (open ? '<button class="r-head" data-act="r-open" data-n="' + esc(t) + '" data-v="' + esc(open) + '" aria-label="' + esc(t) + ', open large"><h2>' + esc(t) + '</h2>' + ic('next', 't-go') + '</button>' : '<h2>' + esc(t) + '</h2>') + inner + '</section>';
  const lead = (v, u, sub) => '<p class="r-big"><b class="num">' + v + '</b> ' + esc(u) + '</p>' + (sub ? '<p>' + sub + '</p>' : '');
  function energyCard(c) {
    const m = mean(c.days.map(d => Food.total(d).v[0])), g = c.ready ? mean(c.days.map(d => planOf(d).kcal)) : 0, off = m - g;
    const sub = c.days.length + ' of ' + c.n + ' days counted' + (g ? '. ' + (Math.abs(off) < g * .03 ? 'Right on your target.' : en(Math.abs(off)) + (off < 0 ? ' under' : ' over') + ' your target.') : '.');
    const s = series(['n:kcal'], c.a, c.b, c.by); if (g) { s[0].goal = g * ef(); s[0].gn = 'Target ' + big(g * ef()); } return card('energy', 'Energy eaten', lead(big(m * ef()), eu() + ' a day', sub) + Kit.chart(s, {key: 'r1', from: c.a, to: c.b}), c.ready ? 'n:kcal,e:burned' : 'n:kcal');
  }
  function weightCard(c) {
    const add = '<button class="btn wide" data-act="r-weigh">Add your weight</button>', all = Food.bios('weight'); if (!all.length) return card('weight', 'Weight', '<p>Weigh yourself now and then to see what your food does.</p>' + add);
    const l = smooth('weight').filter(p => p.x >= c.a), raw = readings('weight', c.a, c.b), fat = readings('fat', c.a, c.b), was = all[all.length - 1];
    if (!raw.length || !l.length) return card('weight', 'Weight', '<p>Not weighed in this period. The last time was ' + r1(was.v) + ' kg on ' + long(was.d) + '.</p>' + add);
    const f = U.weightForecast(Math.max(28, Math.min(91, Math.round(c.n / 2)))), z = l[l.length - 1], ch = l.length > 1 ? z.y - l[0].y : 0, tail = z.x < today() ? [{x: today(), y: z.y}] : [], gk = set().goal.kg;
    const s = [{n: 'Weighed', u: 'kg', kind: 'dot', tone: 'r-c3', p: raw}, {n: 'Trend', u: 'kg', tone: 't0', p: l, ahead: f && f.trend && Math.abs(f.trend.rate) >= .02 ? tail.concat(f.ahead) : []}]; if (f && f.plan && Math.abs(f.plan.rate) >= .02) s.push({n: 'By your plan', u: 'kg', tone: 'r-c2', p: [z], ahead: tail.concat(f.plan.ahead)});
    if (fat.length) s.push({n: 'Body fat', u: '%', tone: 't2', p: fat, span: 2});
    return card('weight', 'Weight', lead(r1(z.y), 'kg', (l.length > 1 && gap(l[0].x, z.x) > 6 ? (Math.abs(ch) < .1 ? 'The same as at the start of this period. ' : r1(Math.abs(ch)) + ' kg ' + (ch < 0 ? 'down' : 'up') + ' since ' + short(l[0].x) + '. ') : '') + (f ? esc(f.say) : '')) + Kit.chart(s, {key: 'r2', from: c.a, few: true}) + (gk || (f && f.ahead.length) ? '<p class="r-note">The dashed lines look ahead' + (gk ? ', until your goal of ' + r1(gk) + ' kg' : '') + '.</p>' : ''), 'b:weight,b:fat');
  }
  function needCard() {
    const x = realNeed();
    if (!x.ok) { const miss = []; if (x.n < x.need) miss.push('food on ' + plural(x.need - x.n, 'more day')); else if (x.days < 14) miss.push(plural(14 - x.days, 'more day')); if (x.w < 4) miss.push(plural(4 - x.w, 'more weighing')); const part = Math.min(1, Math.min(x.days / 14, x.n / x.need, x.w / 4)); return card('need', 'What you really use', '<p>Worked out from what you eat and what your weight does. More exact than any formula.</p><p class="r-prog">' + Kit.meter(part, {min: 1}) + '</p><p class="strong">Still needed: ' + (miss.length ? miss.join(' and ') : 'weighings spread over two weeks') + '</p>'); }
    const ten = v => big(Math.round(v * ef() / 10) * 10), d = x.est ? x.kcal - x.est : 0, ch = x.rate, moved = Math.abs(ch) < .05 ? 'your weight stayed the same' : 'you ' + (ch < 0 ? 'lost' : 'gained') + ' ' + r2(Math.abs(ch)) + ' kg a week';
    return card('need', 'What you really use', lead(ten(x.kcal), eu() + ' a day', 'Most likely between ' + ten(x.kcal - x.pm) + ' and ' + ten(x.kcal + x.pm) + '. From ' + short(x.from) + ' to ' + short(x.to) + ' you ate ' + en(x.eat) + ' a day and ' + moved + '.') +
      (x.est ? '<p>' + (Math.abs(d) <= x.pm ? 'The app expected ' + en(x.est) + ', which fits.' : 'The app expected ' + en(x.est) + (d > 0 ? ', so you use more than most people like you.' : ', so you use less than most people like you, or some food is not logged.')) + '</p>' : '') +
      (x.used ? '<p class="strong r-ok">' + ic('check') + 'Your target uses this</p>' : x.can ? '<button class="btn wide" data-act="r-use">Use it for my target</button>' : x.est ? '<p>Too rough to use for your target yet. Weighing yourself more often helps most.</p>' : ''));
  }
  function proteinCard(c) {
    const l = c.days.map(d => Food.total(d).v[AT.prot]), m = mean(l), g = c.ready ? mean(c.days.map(d => planOf(d).mac.prot)) : 0, hit = g ? c.days.filter((d, i) => l[i] >= planOf(d).mac.prot * .97).length : 0, kg = mean(c.days.map(d => Food.weightOn(d)));
    const s = series(['n:prot'], c.a, c.b, c.by); if (g) { s[0].goal = g; s[0].gn = 'Target ' + Math.round(g); } return card('prot', 'Protein', lead(Math.round(m), 'g a day', r1(m / kg) + ' g per kg of your weight' + (g ? '. Target reached on ' + hit + ' of ' + plural(c.days.length, 'day') : '') + '.') + Kit.chart(s, {key: 'r3', from: c.a, to: c.b}), 'n:prot');
  }
  function macroCard(c) {
    const o = Food.netOpt(), net = c.ready && planOf(c.days[c.days.length - 1]).carb === 'net', t = c.days.map(d => Food.total(d)), P = mean(t.map(x => x.v[AT.prot])), C = mean(t.map(x => (net ? Nutri.net(x.v, o) || 0 : x.v[AT.carb]))), F = mean(t.map(x => x.v[AT.fat])), alc = mean(t.map(x => x.v[AT.alc] || 0)), all = 4 * P + 4 * C + 9 * F + 7 * alc || 1, tg = k => (c.ready && k ? mean(c.days.map(d => planOf(d).mac[k])) : 0);
    const rows = [['Protein', 't1', P, 4, 'prot'], [net ? 'Net carbs' : 'Carbs', 't2', C, 4, 'carb'], ['Fat', 't3', F, 9, 'fat']].concat(alc >= 1 ? [['Alcohol', 'r-c3', alc, 7, '']] : []);
    let x = 0; const bar = '<svg class="r-stack" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">' + rows.map(r => { const w = r[2] * r[3] / all * 100, q = '<rect class="br ' + r[1] + '" x="' + x.toFixed(2) + '" width="' + Math.max(0, w - .6).toFixed(2) + '" height="10"/>'; x += w; return q; }).join('') + '</svg>';
    return card('macros', 'Where your energy comes from', bar + '<div class="r-macs">' + rows.map(r => '<div class="' + r[1] + '"><i></i><span>' + r[0] + '</span><small class="num">' + Math.round(r[2]) + ' g' + (tg(r[4]) ? ', target ' + Math.round(tg(r[4])) : '') + '</small><b class="num">' + Math.round(r[2] * r[3] / all * 100) + '%</b></div>').join('') + '</div>');
  }
  function scoreCard(c) {
    if (!c.ready) return ''; const mineL = prefs().scores, l = (mineL && mineL.length ? mineL : ['all', 'vit', 'min']).filter(k => Nutri.SCORES.some(s => s.k === k)).slice(0, 5); if (!l.length) return ''; if (!l.includes(pick)) pick = l[0];
    const p = points('s:' + pick, c.a, c.b), s = series(['s:' + pick], c.a, c.b, c.by); if (!p.length && l.length < 2) return '';
    const h = Math.floor(p.length / 2), d = h >= 3 ? mean(p.slice(-h).map(x => x.y)) - mean(p.slice(0, h).map(x => x.y)) : 0;
    return card('score', 'Scores', (p.length ? lead(Math.round(mean(p.map(x => x.y))), 'of 100 on average', h < 3 ? '' : Math.abs(d) < 2 ? 'About the same all through this period.' : (d > 0 ? 'Going up: ' : 'Going down: ') + Math.round(Math.abs(d)) + ' points between the first and the second half.') : '<p>Too little is known about what you ate for this score.</p>') + (l.length > 1 ? chips(l.map(k => [k, Nutri.SCORES.find(x => x.k === k).n]), 'r-score', pick) : '') + (p.length ? Kit.chart(s, {key: 'r4', from: c.a, to: c.b}) : ''), 's:' + pick);
  }
  acts['r-score'] = b => { pick = b.dataset.v; UI.draw(); };
  function trainCard(c) {
    const a = monday(shift(today(), -Math.max(55, c.n - 1))), sets = setsBy(a, c.b), ds = Object.keys(sets).sort(); if (!ds.length) return '';
    const days = counted(a, c.b), on = days.filter(d => sets[d]), off = days.filter(d => !sets[d]), avg = (l, k) => mean(l.map(d => Food.total(d).v[AT[k]])), wk = Math.max(1, Math.ceil((gap(ds[0], c.b) + 1) / 7)), n = Object.values(sets).reduce((x, y) => x + y, 0);
    let say = ''; if (on.length > 2 && off.length > 2) { const dk = avg(on, 'kcal') - avg(off, 'kcal'), dp = avg(on, 'prot') - avg(off, 'prot'); say = 'On training days you eat ' + (Math.abs(dk) < 40 ? 'about as much as' : en(Math.abs(dk)) + (dk > 0 ? ' more' : ' less') + ' than') + ' on other days' + (Math.abs(dp) >= 5 ? ', with ' + Math.round(Math.abs(dp)) + ' g ' + (dp > 0 ? 'more' : 'less') + ' protein' : '') + '.'; }
    const by = gap(a, c.b) > 400 ? 'month' : 'week', s = series(['g:sets', 'n:kcal'], a, c.b, by); s[0].tone = 'r-c2'; s[0].n = by === 'week' ? 'Sets a week' : 'Sets a month'; s[1].tone = 't0'; s[1].n = 'Energy a day'; return card('train', 'Food and training', lead(Math.round(n / wk), 'sets a week', say) + Kit.chart(s, {key: 'r5', from: a, to: c.b}), 'g:sets,n:kcal,b:weight');
  }
  function streakCard() {
    const s = Food.streak(); if (!s.all && !prefs().streakFrom) return ''; const f = prefs().streakFrom;
    return card('streak', 'Days logged', '<div class="facts"><div><b>' + s.now + '</b>' + 'in a row now</div><div><b>' + s.best + '</b>longest</div><div><b>' + s.all + '</b>in all</div></div><div class="r-foot">' + (f ? '<span>Counted since ' + long(f) + '</span>' : '') + (f ? '<button class="link" data-act="r-sback">Count all days again</button>' : '<button class="link" data-act="r-sreset">Start again from 0</button>') + '</div>');
  }
  acts['r-sreset'] = () => run(w => { w('set').prefs.streakFrom = today(); }, 'Your count starts again today'); acts['r-sback'] = () => run(w => { w('set').prefs.streakFrom = ''; }, 'All your days count again');
  acts['r-weigh'] = () => { if (U.measure) U.measure({k: 'weight', day: today()}); else U.setting('who'); };
  acts['r-per'] = b => { per = b.dataset.v; UI.draw(); };

  const mine = () => Object.entries(set().charts).map(([k, x]) => Object.assign({id: k}, x)).sort((a, b) => (a.o || 0) - (b.o || 0));
  let known = null;       // which ready-made charts have something in them
  function chartsCard() {
    const stamp = Object.values(Food.all()).reduce((a, x) => a + (x.t || 0), 0) + '|' + ((UI.S && UI.S.body.length) || 0); if (!known || known.t !== stamp) { const a = first(), z = today(); known = {t: stamp, l: Nutri.CHARTS.map(x => x.s.some(c => filled(c, a, z)))}; }
    const a = from('91'), row = (x, i) => { const p = points(x.s[0], a, today()), z = p[p.length - 1], jump = Math.ceil(p.length / 30), q = p.filter((y, j) => (p.length - 1 - j) % jump === 0); return '<button class="r-row" data-k="c' + (x.id || i) + '" data-act="' + (x.id ? 'r-mine' : 'r-open') + '" data-n="' + esc(x.n) + '" data-v="' + esc(x.id || x.s.join(',')) + '"><span class="t-tx"><b>' + esc(x.n) + '</b><small class="num">' + (z ? show(z.y, unitOf(x.s[0])) + ' ' + esc(unitOf(x.s[0])) + ', ' + short(z.x) : 'Nothing in the last three months') + '</small></span>' + Kit.spark(q.map(y => y.y), (x.s[0].charAt(0) === 'n' && TONE[x.s[0].slice(2)]) || 't0') + ic('next', 't-go') + '</button>'; };
    const own = mine(), rest = Nutri.CHARTS.filter((x, i) => !known.l[i]).map(x => x.n);
    return card('charts', 'More charts', '<div class="r-rows">' + own.map(row).join('') + Nutri.CHARTS.map((x, i) => (known.l[i] ? row(x, i) : '')).join('') + '</div><button class="btn wide t-add" data-act="r-new">' + ic('plus') + 'Make your own chart</button>' + (rest.length ? '<p class="r-note">You get these once you add the measurements: ' + esc(rest.map((x, i) => (i ? x.replace(/^[A-Z](?=[a-z])/, y => y.toLowerCase()) : x.toLowerCase())).join(' · ')) + '.</p>' : ''));
  }
  const reportCard = () => card('report', 'Report', '<p>A period on paper, as a PDF or as a spreadsheet, for yourself, a doctor or a dietitian.</p><button class="btn wide t-add" data-act="r-report">' + ic('text') + 'Make a report</button>');

  // Drawn again only when something it shows has changed. UI.C is a new object after every change in the training log.
  let drawn = {k: '', c: null, h: ''}, charts = {k: '', c: null, h: '', low: ''}, rest = 0;
  // After opening the app nothing is worked out yet. With a lot of days that is done a little at a time: at a quiet moment, or behind a first sketch of this part.
  const cold = () => { let n = 0; Food.range('2000-01-01', today()).forEach(d => { if (!Food.kept(d)) n++; }); return n; };
  let warming = 0;
  function warm(fast, then) {
    const my = ++warming, l = Food.range('2000-01-01', today()).reverse(), ks = [...new Set([].concat(prefs().scores || ['all', 'vit', 'min'], ...Nutri.CHARTS.map(x => x.s.filter(c => c.charAt(0) === 's').map(c => c.slice(2)))))].filter(k => Nutri.SCORES.some(s => s.k === k)), a = shift(today(), -91); let i = 0;
    const next = window.requestIdleCallback && !fast ? f => requestIdleCallback(f, {timeout: 2000}) : f => setTimeout(f, 0);
    const step = () => { if (my !== warming) return; const t = performance.now(); while (i < l.length && performance.now() - t < (fast ? 12 : 4)) { const d = l[i++]; info(d); if (d >= a && Food.ready()) ks.forEach(k => scoreOf(d, k)); } if (i < l.length) next(step); else if (then) then(); }; next(step);
  }
  U.warm = () => { if (cold()) warm(false); };
  U.trendsPart = () => {
    if (cold() > 40) { warm(true, () => { if (UI.tab === 'food' && document.querySelector('.r-part [data-wait]')) UI.draw(); }); return '<div class="r-part">' + periods() + '<div class="r-grid" data-wait role="status" aria-label="Adding up your days">' + '<section class="card r-wait"></section>'.repeat(4) + '</div></div>'; }
    const k = [per, pick, today(), UI.S && UI.S.body.length].concat(Object.entries(Food.all()).map(x => x[0] + (x[1].t || 0))).join('|');
    if (drawn.k === k && drawn.c === UI.C && drawn.b === (UI.S && UI.S.body) && !(drawn.late && drawn.go)) return drawn.h;
    // What is lower down follows one step later, so that the top is there at once. Until then it stays as it was.
    const now = [today(), UI.S && UI.S.body.length, ...Object.entries(Food.all()).map(x => x[0] + (x[1].t || 0))].join('|'), late = !(drawn.late && drawn.go) && !(charts.k === now && charts.c === UI.C);
    if (drawn.late && drawn.go && drawn.k === k && drawn.c === UI.C) { drawn.late = false; drawn.h = drawn.h.split(low.gap).join(lateBox(lower(now, low.c), '')); return drawn.h; }
    drawn = {k: k, c: UI.C, b: UI.S && UI.S.body, late: late, go: false, h: part(now, late)}; clearTimeout(rest); if (late) { const d = drawn; rest = setTimeout(() => { if (drawn !== d) return; d.go = true; if (UI.tab === 'food' && document.querySelector('.r-part')) UI.draw(); }, 40); } return drawn.h;
  };
  let low = null; const lateBox = (x, a) => '<div class="r-late" data-k="r-late"' + a + '>' + x + '</div>';
  const lower = (now, c) => { if (charts.k !== now || charts.c !== UI.C) charts = {k: now, c: UI.C, h: chartsCard()}; charts.low = trainCard(c) + streakCard() + charts.h; return charts.low; };
  const periods = () => '<div class="r-per" role="group" aria-label="Period">' + PER.map(x => '<button data-act="r-per" data-v="' + x[0] + '" aria-pressed="' + (per === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
  const part = (now, late) => {
    const b = today(), a = from(per), n = gap(a, b) + 1, days = counted(a, b), c = {a: a, b: b, n: n, days: days, by: auto(n), ready: Food.ready()}, any = days.length > 0;
    const none = !Food.range('2000-01-01', b).length ? 'Log what you eat for a few days. Here you see what it comes to, and what it does to your weight.' : !Food.range('2000-01-01', shift(b, -1)).length ? 'Today is your first day. It counts here once it is over, or when you mark it as complete.' : 'No food logged in this period. Try a longer one.';
    return '<div class="r-part">' + periods() + (c.ready ? '' : '<section class="card" data-k="r-setup"><h2>What do you need in a day?</h2><p>Fill in a few details to see your targets next to what you eat.</p><button class="btn main wide" data-act="t-setup">Fill in your details</button></section>') +
      '<div class="r-grid">' + (any ? energyCard(c) : '<section class="card empty" data-k="r-none"><h2>Nothing to count yet</h2><p>' + none + '</p></section>') + weightCard(c) + (any ? needCard() + proteinCard(c) + macroCard(c) + scoreCard(c) : '') + (late ? (low = {c: c, gap: lateBox(charts.low || '<section class="card r-wait"></section>', ' data-wait')}).gap : lateBox(lower(now, c), '')) + reportCard() + '</div></div>';
  };

  // ------------------------------------------------------------ one chart, large, with its numbers
  let G = null;
  const fasts = (a, b) => Object.values(Food.doc('fast').f).filter(f => f.a && Core.isoOf(new Date(f.b || Date.now())) >= a && Core.isoOf(new Date(f.a)) <= b).map(f => ({a: f.a, b: f.b || Date.now()}));
  const large = {
    id: 'r-large', wide: true, get title() { return G.n; }, get side() { return G.id ? '<button class="pb" data-act="r-edit" aria-label="Change this chart">' + ic('edit') + '</button>' : ''; },
    html: () => {
      const b = today(), a = from(G.per), n = gap(a, b) + 1, by = G.by || auto(n), s = series(G.s, a, b, by), some = s.filter(x => x.p.length), f = Object.keys(Food.doc('fast').f).length, sp = G.fast ? fasts(a, b) : [];
      let h = '<div class="r-per" role="group" aria-label="Period">' + PER.map(x => '<button data-act="r-gper" data-v="' + x[0] + '" aria-pressed="' + (G.per === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' + seg([['day', 'Days'], ['week', 'Weeks'], ['month', 'Months']], 'r-by', by, 'A point for every');
      if (!some.length) return h + '<p class="sub gap">Nothing in this period. Try a longer one' + (G.s.some(c => c.charAt(0) === 'b') ? ', or add a measurement.</p><button class="btn wide" data-act="r-add">Add a measurement</button>' : '.</p>');
      h += '<div class="r-lg">' + Kit.chart(s, {key: 'rG', from: a, to: b, spans: sp}) + '</div>' + (sp.length ? '<p class="r-note"><i class="r-sn"></i>You were fasting</p>' : '') + (f ? '<div class="t-rows"><button class="t-tog" role="switch" data-act="r-fast" aria-checked="' + !!G.fast + '"><span><b>Show when you were fasting</b></span><i></i></button></div>' : '');
      h += '<table class="r-tab r-sum"><thead><tr><th><span class="r-hid">What</span></th><th>Average</th><th>Lowest</th><th>Highest</th><th>Change</th></tr></thead><tbody>' + some.map(x => { const y = x.p.map(p => p.y), d = y[y.length - 1] - y[0]; return '<tr><th scope="row"><i class="' + x.tone + '"></i>' + esc(x.n) + '<small>' + esc(x.u) + '</small></th><td>' + show(mean(y), x.u) + '</td><td>' + show(Math.min(...y), x.u) + '</td><td>' + show(Math.max(...y), x.u) + '</td><td>' + (y.length < 2 ? '–' : (d > 0 ? '+' : d < 0 ? '−' : '') + show(Math.abs(d), x.u)) + '</td></tr>'; }).join('') + '</tbody></table>';
      const xs = [...new Set([].concat(...some.map(x => x.p.map(p => p.x))))].sort().reverse(), cut = xs.slice(0, G.rows), label = x => { for (const q of some) { const p = q.p.find(y => y.x === x); if (p && p.t) return p.t; } return fmt_(Core.dateOf(x), 'EEE d MMM') + (n > 300 ? ' ' + x.slice(0, 4) : ''); }, maps = some.map(x => new Map(x.p.map(p => [p.x, p.y])));
      return h + '<h3>All values</h3><table class="r-tab"><thead><tr><th>' + ({day: 'Day', week: 'Week', month: 'Month'})[by] + '</th>' + some.map(x => '<th>' + esc(x.n) + '<small>' + esc(x.u) + '</small></th>').join('') + '</tr></thead><tbody>' + cut.map(x => '<tr data-k="' + x + '"><th scope="row">' + label(x) + '</th>' + maps.map((m, i) => '<td>' + (m.has(x) ? show(m.get(x), some[i].u) : '–') + '</td>').join('') + '</tr>').join('') + '</tbody></table>' + (xs.length > G.rows ? '<button class="btn wide" data-act="r-more">Show older values</button>' : '');
    }
  };
  const openChart = (n, s, id, fast) => { G = {n: n, s: s, per: per, by: '', rows: 31, id: id || '', fast: !!fast}; if (!s.some(c => points(c, from(per), today()).length)) G.per = 'all'; go(large); };
  // For other parts: FoodUI.chart('Weight', ['b:weight'])
  U.chart = (n, s) => openChart(n, s);
  acts['r-open'] = b => openChart(b.dataset.n, b.dataset.v.split(',')); acts['r-mine'] = b => { const x = set().charts[b.dataset.v]; if (x) openChart(x.n, x.s, b.dataset.v, x.f); };
  acts['r-gper'] = b => { G.per = b.dataset.v; G.by = ''; G.rows = 31; Kit.swap(); }; acts['r-by'] = b => { G.by = b.dataset.v; G.rows = 31; Kit.swap(); }; acts['r-more'] = () => { G.rows += 60; Kit.swap(); };
  acts['r-fast'] = () => { G.fast = !G.fast; if (G.id) run(w => { w('set').charts[G.id].f = G.fast ? 1 : 0; }); Kit.swap(); };
  acts['r-add'] = () => { const c = G.s.find(x => x.charAt(0) === 'b'); if (U.measure) U.measure({k: c.slice(2).replace('bp2', 'bp'), day: today()}); };

  // ------------------------------------------------------------ your own charts
  let E = null, cq = '';
  function choices() {
    const l = [['Food', ['n:kcal', 'e:burned', 'w:water', 'n:net'].map(c => [c, nameOf(c)])], ['Training and fasting', ['g:sets', 'f:hours'].map(c => [c, nameOf(c)])], ['Measurements', [].concat(...Food.bioDefs().map(x => (x.k === 'bp' ? [['b:bp', nameOf('b:bp')], ['b:bp2', nameOf('b:bp2')]] : [['b:' + x.k, x.n]])), [['x:gki', nameOf('x:gki')]])], ['Scores', Nutri.SCORES.map(x => ['s:' + x.k, x.n + ' score'])]];
    Nutri.PARTS.forEach(g => l.push([g === 'General' ? 'Other nutrients' : g, Nutri.LIST.filter(x => x.g === g && x.k !== 'kcal').map(x => ['n:' + x.k, x.n])])); return l;
  }
  const editor = {
    id: 'r-ed', wide: true, get title() { return E.id ? 'Change this chart' : 'Your own chart'; },
    html: () => {
      const q = cq.trim().toLowerCase(), full = E.s.length >= 3, l = choices().map(g => [g[0], g[1].filter(x => !q || x[1].toLowerCase().includes(q))]).filter(g => g[1].length), own = mine(), i = own.findIndex(x => x.id === E.id);
      return '<label class="lab" for="r-name">Name<input class="field" id="r-name" maxlength="40" autocomplete="off" placeholder="' + esc(E.s.map(nameOf).join(' and ') || 'Such as weight and protein') + '" value="' + esc(E.n) + '"></label><h3>What it shows, up to three</h3>' + (E.s.length ? '<div class="chips r-sel">' + E.s.map(c => '<button data-act="r-tog" data-v="' + c + '" aria-label="Take off ' + esc(nameOf(c)) + '">' + esc(nameOf(c)) + ic('close') + '</button>').join('') + '</div><div class="row"><button class="btn main" data-act="r-save">Save chart</button></div>' : '<p class="sub">Choose from the list below.</p>') +
        (i >= 0 ? '<div class="row">' + (own.length > 1 ? '<button class="btn" data-act="r-move" data-v="-1"' + (i ? '' : ' disabled') + '>Move up</button><button class="btn" data-act="r-move" data-v="1"' + (i < own.length - 1 ? '' : ' disabled') + '>Move down</button>' : '') + '<button class="btn bad" data-act="r-del">Remove</button></div>' : '') +
        '<label class="t-find">' + ic('search') + '<input id="r-q" type="search" placeholder="Search" aria-label="Search what to show" autocomplete="off" value="' + esc(cq) + '"></label>' + l.map(g => '<h3 data-k="h' + g[0] + '">' + g[0] + '</h3><div class="t-rows" data-k="g' + g[0] + '">' + g[1].map(x => { const on = E.s.includes(x[0]); return '<button class="t-row slim r-opt" data-k="' + esc(x[0]) + '" data-act="r-tog" data-v="' + esc(x[0]) + '" aria-pressed="' + on + '"' + (!on && full ? ' disabled' : '') + '><span class="t-tx"><b>' + esc(x[1]) + '</b></span>' + (on ? ic('check') : '') + '</button>'; }).join('') + '</div>').join('') + (l.length ? '' : '<p class="t-note">Nothing with that name.</p>');
    }
  };
  Kit.typing('r-q', v => { cq = v; Kit.swap(); }); Kit.typing('r-name', v => { E.n = v; });
  acts['r-new'] = () => { E = {id: '', n: '', s: []}; cq = ''; go(editor); }; acts['r-edit'] = () => { const x = set().charts[G.id]; E = {id: G.id, n: x.n, s: x.s.slice()}; cq = ''; go(editor); };
  acts['r-tog'] = b => { const c = b.dataset.v; E.s = E.s.includes(c) ? E.s.filter(x => x !== c) : E.s.concat([c]).slice(0, 3); Kit.swap(); };
  acts['r-save'] = () => {
    if (!E.s.length) return; const was = E.id, k = was || Food.id('c'), n = E.n.trim() || E.s.map(nameOf).join(' and ').slice(0, 40);
    run(w => { const c = w('set').charts; c[k] = Object.assign({o: Math.max(0, ...Object.values(c).map(x => x.o || 0)) + 1}, c[k], {n: n, s: E.s}); }, was ? '' : 'Chart saved');
    if (was) { G.n = n; G.s = E.s; Kit.pop(); } else { G = {n: n, s: E.s, per: per, by: '', rows: 31, id: k, fast: false}; Kit.open(large); }
  };
  acts['r-move'] = b => { const l = mine(), i = l.findIndex(x => x.id === E.id), j = i + Number(b.dataset.v); if (!l[j]) return; [l[i], l[j]] = [l[j], l[i]]; run(w => l.forEach((x, k) => { w('set').charts[x.id].o = k + 1; })); Kit.swap(); };
  acts['r-del'] = () => { const k = E.id; UI.close(); run(w => { delete w('set').charts[k]; }, 'Chart removed'); };

  // ------------------------------------------------------------ the report
  const SEC = [['details', 'Your details and goal'], ['charts', 'Charts'], ['averages', 'Averages against your targets'], ['body', 'Measurements'], ['diary', 'The diary, day by day']];
  let R = null;
  const RANGE = [['7', '1 week'], ['14', '2 weeks'], ['28', '4 weeks'], ['91', '3 months'], ['m', 'This month'], ['l', 'Last month'], ['x', 'Other dates']];
  function setRange(k) {
    const t = today(), d = Core.dateOf(t); R.k = k; if (k === 'x') return; R.b = t; if (k === 'm') R.a = t.slice(0, 8) + '01'; else if (k === 'l') { R.a = Core.isoOf(new Date(d.getFullYear(), d.getMonth() - 1, 1)); R.b = Core.isoOf(new Date(d.getFullYear(), d.getMonth(), 0)); } else R.a = shift(t, 1 - Number(k));
  }
  const isSupp = e => { const f = Food.food(e.f); return !!f && /^(supp|dietary supp)/i.test(f.c || ''); };
  function dayTotal(d) {
    const x = Food.total(d); if (R.supp) return x; const l = Food.entries(d); if (!l.some(e => e.y === 'f' && isSupp(e))) return x;
    const t = Food.sum(l.filter(e => e.y === 'f' && !isSupp(e))); t.v[AT.water] += x.water; return Object.assign({}, x, {t: t, v: t.v});
  }
  const inScope = d => (R.now || d !== today()) && (R.which !== 'done' || Food.total(d).ok);
  const repDays = () => Food.range(R.a, R.b).filter(inScope);
  const dates = () => { const l = []; for (let d = R.a; d <= R.b && d <= today(); d = shift(d, 1)) if (inScope(d)) l.push(d); return l; };
  const amt = e => (e.u === 'g' || e.u === 'ml' ? r1(e.a * e.w) + ' ' + e.u : FoodUI.portion(e.a, e.u) + ', ' + Math.round(e.a * e.w) + ' g');
  function paper(key) {
    const ds = repDays(), T = ds.map(dayTotal), n = ds.length, ready = Food.ready(), p = Food.person(R.b), g = set().goal; let h = '<article class="r-paper"><header><h1>Nutrition report</h1><p>' + long(R.a) + ' to ' + long(!R.now && R.b >= today() ? shift(today(), -1) : R.b) + '. ' + (n ? plural(n, R.which === 'done' ? 'completed day' : 'day') + ' with food' : 'No days with food') + (R.supp ? '' : ', without supplements') + '.</p></header>';
    if (R.sec.details && ready) { const pl = Food.plan(R.b <= today() ? R.b : today()), a = Nutri.ACTIVITY.find(x => x[0] === String(p.act)) || Nutri.ACTIVITY[1]; h += '<section><h2>Details</h2><dl>' + [['Sex and age', (p.sex === 'f' ? 'Woman' : 'Man') + ', ' + p.age], ['Height', r1(p.cm) + ' cm'], ['Weight', r1(p.kg) + ' kg'], ['Body fat', p.fat ? r1(p.fat) + '%' : ''], ['Usual day', a[1]], ['Goal', g.own > 0 ? 'A fixed target' : g.pace ? (g.pace < 0 ? 'Lose ' : 'Gain ') + r2(Math.abs(g.pace)) + ' kg a week' : 'Keep weight'], ['Energy at rest', en(pl.b.bmr)], ['Goal weight', g.kg ? r1(g.kg) + ' kg' : '']].filter(x => x[1]).map(x => '<div><dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd></div>').join('') + '</dl></section>'; }
    const avg = Nutri.blank(); T.forEach(x => { for (let i = 0; i < Nutri.N; i++) { avg.v[i] += x.t.v[i] / n; avg.w[i] += x.t.w[i]; } avg.g += x.t.g; });
    const plans = ready ? ds.map(planOf) : [], tk = plans.length ? mean(plans.map(x => x.kcal)) : 0, tm = k => (plans.length ? mean(plans.map(x => x.mac[k])) : 0), aim = x => (tk ? '<small>target ' + x + '</small>' : '');
    if (n) h += '<section><h2>An average day</h2><div class="r-facts">' + [['Energy', en(avg.v[0]), aim(big(tk * ef())), 't0'], ['Protein', Math.round(avg.v[AT.prot]) + ' g', aim(Math.round(tm('prot'))), 't1'], ['Carbs', Math.round(avg.v[AT.carb]) + ' g', plans.length && plans[0].carb === 'net' ? '' : aim(Math.round(tm('carb'))), 't2'], ['Fat', Math.round(avg.v[AT.fat]) + ' g', aim(Math.round(tm('fat'))), 't3'], ['Exercise', en(mean(T.map(x => x.ex))), '', 'r-c3']].map(x => '<div class="' + x[3] + '"><span><i></i>' + x[0] + '</span><b>' + x[1] + '</b>' + x[2] + '</div>').join('') + '</div></section>';
    if (R.sec.charts) {
      const by = auto(gap(R.a, R.b) + 1), o = k => ({key: key + k, from: R.a, to: R.b}), P = (f, u, t, name, goal) => { const s = {n: name, u: u, tone: t, kind: 'bar', step: STEP[by], p: pack(ds.map((d, i) => ({x: d, y: f(T[i])})), by)}; if (goal) { s.goal = goal; s.gn = 'Target ' + big(goal); } return [s]; }, w = readings('weight', R.a, R.b), fat = readings('fat', R.a, R.b), c = [];
      if (n > 1) c.push(Kit.chart(P(x => x.v[0] * ef(), eu(), 't0', 'Energy', tk * ef()), o('1')), Kit.chart(P(x => x.v[AT.prot], 'g', 't1', 'Protein', tm('prot')), o('2')), Kit.chart(P(x => x.v[AT.carb], 'g', 't2', 'Carbs'), o('3')), Kit.chart(P(x => x.v[AT.fat], 'g', 't3', 'Fat'), o('4')));
      if (w.length > 1) c.push(Kit.chart([{n: 'Weight', u: 'kg', tone: 't0', p: w, span: 2}], o('5'))); if (fat.length > 1) c.push(Kit.chart([{n: 'Body fat', u: '%', tone: 't2', p: fat, span: 2}], o('6'))); if (c.length) h += '<section><h2>Charts</h2><div class="r-charts">' + c.join('') + '</div></section>';
    }
    if (R.sec.averages && n) {
      const need = ready ? plans[plans.length - 1].need : {}, row = x => {
        const net = x.k === 'net', cover = net ? 1 : avg.g ? avg.w[AT[x.k]] / avg.g : 0; if (!cover && !(net ? 1 : avg.v[AT[x.k]])) return '';
        const v = Nutri.val(avg.v, x.k, Food.netOpt()), e = x.k === 'kcal', t = e ? (tk ? {min: tk} : null) : need[x.k], full = t && (t.min || t.max), f = q => show(e ? q * ef() : q, x.u), lim = !full ? '' : e ? f(t.min) : t.min && t.max ? f(t.min) + ' to ' + f(t.max) : t.min ? 'at least ' + f(t.min) : 'at most ' + f(t.max), part = cover < .7 && x.k !== 'water', word = !full || e ? '' : t.max && v > t.max ? ' high' : t.min && v < t.min * .9 && !part ? ' low' : '';
        return '<tr' + (x.in ? ' class="in"' : '') + '><th scope="row">' + esc(x.n) + (part ? '<sup>*</sup>' : '') + '</th><td>' + f(v) + ' ' + esc(e ? eu() : x.u) + '</td><td>' + lim + '</td><td>' + (full ? Math.round(v / (t.max && v > t.max && !e ? t.max : full) * 100) + '%' : '') + (word ? '<em>' + word + '</em>' : '') + '</td></tr>';
      };
      h += '<section><h2>Averages against the targets</h2><p class="r-small">* Known for only a part of the food, so the real amount is higher.</p><div class="r-avgs">' + Nutri.PARTS.map(q => { const l = Nutri.LIST.filter(x => x.g === q).reduce((a, x) => a.concat(x.k === 'carb' ? [x, Nutri.BY.net] : [x]), []).map(row).join(''); return l ? '<table class="r-tab"><thead><tr><th>' + q + '</th><th>Average</th><th>Target</th><th>Reached</th></tr></thead><tbody>' + l + '</tbody></table>' : ''; }).join('') + '</div></section>';
    }
    if (R.sec.body) {
      const by = {}; Food.bios('').concat(Food.bios('weight')).forEach(x => { if (x.d >= R.a && x.d <= R.b) (by[x.k] = by[x.k] || []).push(x); }); const ks = Food.bioDefs().map(x => x.k).filter(k => by[k]);
      const s = (x, k) => (k === 'bp' ? Math.round(x.v) + '/' + Math.round(x.v2) : Nutri.fmt(x.v)); h += '<section><h2>Measurements</h2>' + (ks.length ? '<table class="r-tab"><thead><tr><th><span class="r-hid">What</span></th><th>First</th><th>Last</th><th>Lowest</th><th>Highest</th><th>Times</th></tr></thead><tbody>' + ks.map(k => { const l = by[k].slice().sort((a, b) => (a.d + (a.t || '') < b.d + (b.t || '') ? -1 : 1)), v = l.slice().sort((a, b) => a.v - b.v), d = Food.bioDef(k); return '<tr><th scope="row">' + esc(d.n) + '<small>' + esc(d.u) + '</small></th><td>' + s(l[0], k) + '</td><td>' + s(l[l.length - 1], k) + '</td><td>' + s(v[0], k) + '</td><td>' + s(v[v.length - 1], k) + '</td><td>' + l.length + '</td></tr>'; }).join('') + '</tbody></table>' : '<p>None in this period.</p>') + '</section>';
    }
    if (R.sec.diary) {
      const groups = Object.entries(set().groups).map(([k, x]) => Object.assign({id: k}, x)).sort((a, b) => a.o - b.o), kn = groups.map(x => x.id), list = R.which === 'all' ? dates() : ds, num = v => [v[0] === null ? null : v[0] * ef(), v[AT.prot], v[AT.carb], v[AT.fat]].map((x, i) => '<td>' + (x === null || Number.isNaN(x) ? '–' : i ? Math.round(x) : big(x)) + '</td>').join('');
      h += '<section class="r-diary"><h2>Diary</h2>' + list.map(d => {
        const l = Food.entries(d), t = dayTotal(d), food = l.filter(e => e.y === 'f' && (R.supp || !isSupp(e))), ex = l.filter(e => e.y === 'x').concat(Food.worked(d)), notes = l.filter(e => e.y === 'n' && e.x), title = '<h3>' + fmt_(Core.dateOf(d), 'EEE d MMM') + (t.ok ? '<small>complete</small>' : '') + '</h3>';
        if (!food.length && !ex.length && !notes.length && !t.water) return '<div class="r-day none">' + title + '<p>Nothing logged</p></div>';
        const rows = groups.concat([{id: '', n: 'Other'}]).map(q => { const m = food.filter(e => (q.id ? e.m === q.id : !kn.includes(e.m))); return m.length ? '<tr class="r-meal"><th colspan="5">' + esc(q.n) + '</th></tr>' + m.map(e => '<tr><th scope="row">' + esc(Food.nameOf(e.f)) + '<small>' + esc(amt(e)) + '</small></th>' + num(Food.vec(e.f).map(x => (x === null ? null : x * Food.grams(e) / 100))) + '</tr>').join('') : ''; }).join('');
        return '<div class="r-day">' + title + (food.length ? '<table class="r-tab"><thead><tr><th><span class="r-hid">Food</span></th><th>' + eu() + '</th><th>Protein</th><th>Carbs</th><th>Fat</th></tr></thead><tbody>' + rows + '<tr class="r-total"><th scope="row">Total</th>' + num(t.v) + '</tr></tbody></table>' : '<p>No food logged</p>') + (t.water ? '<p>Water: ' + big(t.water) + ' ml</p>' : '') + ex.map(e => '<p>Exercise: ' + esc(e.n) + (e.min ? ', ' + Math.round(e.min) + ' min' : '') + ', ' + en(e.kcal || 0) + '</p>').join('') + notes.map(e => '<p>Note: ' + esc(e.x) + '</p>').join('') + '</div>';
      }).join('') + '</section>';
    }
    return h + '<footer>Energy and nutrients come from food tables and labels, so they are estimates. Averages count only days with food logged.</footer></article>';
  }
  const tog = (v, on, t) => '<button class="t-tog" role="switch" data-act="r-rt" data-v="' + v + '" aria-checked="' + !!on + '"><span><b>' + esc(t) + '</b></span><i></i></button>';
  const options = {
    id: 'r-rep', wide: true, title: 'Report',
    html: () => {
      const n = R.a <= R.b ? repDays().length : 0;
      return '<h3>Period</h3>' + chips(RANGE, 'r-rk', R.k) + (R.k === 'x' ? '<div class="pair"><label for="r-a">From<input class="field" type="date" id="r-a" max="' + today() + '" value="' + R.a + '"></label><label for="r-b">Up to and including<input class="field" type="date" id="r-b" max="' + today() + '" value="' + R.b + '"></label></div>' : '') + '<h3>Days</h3>' + seg([['food', 'With food'], ['done', 'Completed'], ['all', 'All']], 'r-which', R.which, 'Which days') + '<p class="t-note">' + (R.which === 'all' ? 'Empty days are listed in the diary, but never count in an average.' : R.which === 'done' ? 'Only days you marked as complete.' : 'Every day with food logged.') + '</p>' +
        '<div class="t-rows">' + tog('now', R.now, 'Include today') + tog('supp', R.supp, 'Include supplements') + '</div><h3>What is in it</h3><div class="t-rows">' + SEC.map(x => tog('s-' + x[0], R.sec[x[0]], x[1])).join('') + '</div>' +
        '<h3>As a spreadsheet</h3><p class="t-note">The same days, for Google Sheets or Excel.</p><div class="r-csv">' + [['daily', 'Nutrients per day'], ['entries', 'Everything you ate'], ['body', 'Measurements'], ['ex', 'Exercise'], ['notes', 'Notes']].map(x => '<button class="btn" data-act="r-csv" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
        '<div class="t-dock"><p class="t-sum">' + (R.a > R.b ? 'The first date is after the last one' : '<b class="num">' + n + '</b> ' + (n === 1 ? 'day' : 'days') + ' with food, ' + short(R.a) + ' to ' + short(R.b)) + '</p><button class="btn main wide" data-act="r-see"' + (R.a > R.b ? ' disabled' : '') + '>Show the report</button></div>';
    }
  };
  const clean = () => { const p = $('r-print'); if (p) p.remove(); document.body.classList.remove('r-printing'); };
  const view = {id: 'r-view', wide: true, title: 'Your report', off: clean, html: () => paper('rv') + '<div class="t-dock"><button class="btn main wide" data-act="r-print">Print or save as PDF</button></div>'};
  const DEF = () => ({which: 'food', now: false, supp: true, k: 'x', sec: {details: 1, charts: 1, averages: 1, body: 1, diary: 1}});
  U.report = () => { if (!R) { R = DEF(); setRange('28'); } else setRange(R.k); go(options); };
  acts['r-report'] = () => U.report(); acts['r-rk'] = b => { setRange(b.dataset.v); Kit.swap(); }; acts['r-which'] = b => { R.which = b.dataset.v; Kit.swap(); };
  acts['r-rt'] = b => { const v = b.dataset.v; if (v.slice(0, 2) === 's-') R.sec[v.slice(2)] = R.sec[v.slice(2)] ? 0 : 1; else R[v] = !R[v]; Kit.swap(); }; acts['r-see'] = () => Kit.push(view);
  document.addEventListener('change', e => { if ((e.target.id === 'r-a' || e.target.id === 'r-b') && e.target.value) { R[e.target.id.slice(2)] = e.target.value; Kit.swap(); } });
  // The browser prints only this copy. The title of the page becomes the name of the PDF.
  acts['r-print'] = () => {
    clean(); const d = document.createElement('div'), was = document.title; d.id = 'r-print'; d.innerHTML = paper('rp'); document.body.appendChild(d); document.body.classList.add('r-printing'); document.title = 'Nutrition report ' + R.a + ' to ' + R.b;
    window.addEventListener('afterprint', () => { document.title = was; }, {once: true}); if (typeof window.print === 'function') window.print(); else UI.toast('This browser cannot print. Use the spreadsheets instead.');
  };
  // For the tests: the report or a spreadsheet of a period. o: {a, b, which, now, supp}
  U.paper = o => { R = Object.assign(DEF(), o); return paper('rx'); };
  U.csv = (k, o) => { R = Object.assign(DEF(), o); return sheet(CSV[k]()); };

  // ------------------------------------------------------------ spreadsheets
  // A text that starts like a formula gets a mark in front, so that a spreadsheet does not run it.
  const cell = v => { let s = String(v === undefined || v === null || Number.isNaN(v) ? '' : v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const sheet = rows => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'), r3 = x => (x === null || x === undefined ? '' : Math.round(x * 1000) / 1000);
  const heads = () => Nutri.LIST.map(x => x.n + ' (' + x.u + ')');
  const CSV = {
    daily: () => [['Date', 'Complete'].concat(heads(), ['Net carbs (g)', 'Water drunk (ml)', 'Exercise (kcal)', 'Energy target (kcal)'])].concat(repDays().map(d => { const t = dayTotal(d); return [d, t.ok ? 'yes' : ''].concat(Nutri.LIST.map((x, i) => (t.t.w[i] || t.v[i] ? r3(t.v[i]) : '')), [r3(Nutri.net(t.v, Food.netOpt())), t.water || '', Math.round(t.ex), Food.ready() ? planOf(d).kcal : '']); })),
    entries: () => [['Date', 'Time', 'Meal', 'Food', 'Amount', 'Unit', 'Grams'].concat(heads())].concat(...repDays().map(d => Food.entries(d).filter(e => e.y === 'f' && (R.supp || !isSupp(e))).map(e => [d, e.t || '', (set().groups[e.m] || {}).n || '', Food.nameOf(e.f), r3(e.a), e.u, r3(Food.grams(e))].concat(Food.vec(e.f).map(x => (x === null ? '' : r3(x * Food.grams(e) / 100))))))),
    body: () => [['Date', 'Time', 'Measurement', 'Value', 'Second value', 'Unit', 'Note']].concat(Food.bios('').concat(Food.bios('weight')).filter(x => x.d >= R.a && x.d <= R.b).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)).map(x => { const f = Food.bioDef(x.k); return [x.d, x.t || '', f.n, r3(x.v), x.v2 === undefined ? '' : r3(x.v2), f.u, x.x || '']; })),
    ex: () => [['Date', 'Time', 'Exercise', 'Minutes', 'Energy (kcal)', 'From']].concat(...dates().map(d => Food.entries(d).filter(e => e.y === 'x').map(e => [d, e.t || '', e.n, r3(e.min), Math.round(e.kcal || 0), 'Diary']).concat(Food.worked(d).map(e => [d, '', e.n, e.min, e.kcal, 'Training'])))),
    notes: () => [['Date', 'Time', 'Note', 'Photos']].concat(...dates().map(d => Food.entries(d).filter(e => e.y === 'n').map(e => [d, e.t || '', e.x || '', (e.ph || []).length || ''])))
  };
  acts['r-csv'] = async b => { const k = b.dataset.v, l = CSV[k](); if (l.length < 2) { UI.toast('There is nothing of that in this period.'); return; } const r = await UI.pass(sheet(l), 'food-' + ({daily: 'per-day', entries: 'diary', body: 'measurements', ex: 'exercise', notes: 'notes'})[k] + '-' + R.a + '-to-' + R.b + '.csv', 'text/csv'); if (r === 'saved') UI.toast('Saved in your Downloads.'); };
})();

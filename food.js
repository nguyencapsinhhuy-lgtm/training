'use strict';
// The food diary and body log without a screen: what is kept, how it adds up, and the targets of a day.
// Kept in small documents (settings, own foods, one per month, measurements per year, fasts), so that syncing stays light.
const Food = (() => {
  const D = {}, AT = Nutri.AT, id = p => (p || '') + Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 6);
  const month = d => 'm-' + d.slice(0, 7), year = d => 'bio-' + d.slice(0, 4);
  const BLANK = {
    set: () => ({profile: {}, goal: {pace: 0}, macros: {by: 'ratio', p: 25, c: 45, f: 30}, week: {}, temps: {}, own: {}, groups: {g1: {n: 'Breakfast', o: 1}, g2: {n: 'Lunch', o: 2}, g3: {n: 'Dinner', o: 3}, g4: {n: 'Snacks', o: 4}}, prefs: {}, rep: {}, favs: {}, bio: {}, charts: {}, bals: {}}),
    foods: () => ({f: {}, r: {}, m: {}}), fast: () => ({f: {}, plan: {}}), photos: () => ({p: {}})
  };
  const blank = n => (BLANK[n] ? BLANK[n]() : n.startsWith('prog-') ? {y: 'p'} : n.charAt(0) === 'm' ? {d: {}} : {e: {}});
  function doc(n) { if (!D[n]) D[n] = blank(n); return D[n]; }
  const set = () => doc('set'), foods = () => doc('foods'), prefs = () => set().prefs;
  // Missing parts are filled in, so that an older or half-empty document never breaks a screen.
  // What is of the wrong kind is repaired or left out (merge.js).
  const whole = (n, x) => { const b = blank(n), o = Object.assign({}, b, x); Object.keys(b).forEach(k => { if (typeof b[k] === 'object' && (!o[k] || typeof o[k] !== 'object' || Array.isArray(o[k]))) o[k] = b[k]; }); return Merge.tidy(n, o); };

  // known: per document the text that what is in memory here comes from, and that is part of what is stored.
  const lost = new Set(), known = new Map(); let rev;
  async function load() {
    const p = saving; await p; const at = await Store.get('food-rev');
    const ks = (await Store.keys()).filter(k => typeof k === 'string' && k.startsWith('doc-')), all = await Promise.all(ks.map(k => Store.get(k)));
    if (saving !== p) return;      // something changed here meanwhile: take() in foodsync.js looks again
    Object.keys(D).forEach(k => delete D[k]); lost.clear(); rev = at; known.clear(); ks.forEach((k, i) => known.set(k.slice(4), all[i]));
    // Unreadable: set aside, and FoodSync brings back the last good copy.
    ks.forEach((k, i) => { const n = k.slice(4); try { const x = JSON.parse(all[i]); if (!x || typeof x !== 'object' || Array.isArray(x)) throw new Error('not a document'); D[n] = whole(n, x); } catch (e) { delete D[n]; lost.add(n); Store.put('bad-' + k, all[i]).catch(() => {}); } });
    fresh();
  }
  let saving = Promise.resolve(), bad = '', told = () => {};
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('training-food') : null;
  // owed: what is not on the device yet. When storage refuses, it stays here and goes along with the next try.
  const owed = new Map();
  function both(n, x, now) {
    const was = known.get(n); if (!now || now === was || now === x) return x;
    try { const m = JSON.parse(x), t = JSON.parse(now); return JSON.stringify(Merge.tree(was ? JSON.parse(was) : {}, m, t, (m.t || 0) > (t.t || 0))); } catch (e) { return x; }
  }
  function save(names, texts) {
    (names || []).forEach((n, i) => owed.set(n, texts ? texts[i] : JSON.stringify(D[n])));
    saving = saving.then(async () => {
      const l = [...owed]; if (!l.length) return;
      // Another window stored in between: what it has is put together with this, and then taken over here.
      let out = l, at = rev, was;
      for (;;) { const next = id(); was = await Store.putAll(out.map(([n, x]) => ['doc-' + n, x]), Core.isoOf(new Date()), next, [at]); if (was === at) { rev = at === rev ? next : 'behind'; break; } at = was; out = await Promise.all(l.map(async ([n, x]) => [n, both(n, x, await Store.get('doc-' + n))])); }
      l.forEach(([n, x]) => known.set(n, x)); if (rev === 'behind') setTimeout(() => { if (chan && chan.onmessage) chan.onmessage(); }, 0);
      l.forEach(([n, x]) => { if (owed.get(n) === x) owed.delete(n); });
      bad = ''; if (chan) chan.postMessage('saved'); told();
    }).catch(e => { bad = (e && e.message) || 'unknown'; told(); });
    return saving;
  }
  // Every change: fn gets w(name), the document to change. Gives back what is needed to undo it.
  function change(fn) {
    const was = {}, only = {}, w = (n, d) => { if (!(n in was)) { was[n] = D[n] ? JSON.stringify(D[n]) : ''; only[n] = new Set(); if (!sigs && (n === 'set' || n === 'foods')) sigs = sigOf(); } if (!d) only[n] = null; else if (only[n]) only[n].add(d); return doc(n); };      // only: the days that can have changed, null: any day
    const r = fn(w), names = Object.keys(was); names.forEach(n => { D[n].t = Math.max(Date.now(), (D[n].t || 0) + 1); }); stale(names, only); const texts = names.map(n => JSON.stringify(D[n])); save(names, texts);
    // Undo takes back only this change: what another device brought in meanwhile stays.
    return {r: r, back: () => { names.forEach((n, i) => { const t = D[n].t, w0 = was[n] ? JSON.parse(was[n]) : blank(n), x = JSON.parse(texts[i]); D[n] = t === x.t ? w0 : whole(n, Merge.tree(x, D[n], w0, false)); D[n].t = Math.max(Date.now(), t + 1); }); stale(names, only); save(names); }};
  }

  // ------------------------------------------------------------ foods
  // Worked out once and kept: numbers per food (with the text they came from), totals, targets and whether food was logged per day. A change drops only what it can have changed.
  let vecs = {}, days = {}, plans = {}, eaten = {}, ranges = {}, works = null, lists = {}, absent = new Set(), sigs = null;
  function fresh() { vecs = {}; days = {}; plans = {}; eaten = {}; ranges = {}; works = null; lists = {}; absent = new Set(); sigs = null; }
  const allDays = () => { days = {}; plans = {}; };
  // What of the settings and the foods reaches the totals (tot, rec) and the targets (aim).
  const sigOf = () => { const s = set(), p = s.prefs; return {tot: !!p.noWork + '|' + s.profile.kg, aim: JSON.stringify([s.profile, s.goal, s.macros, s.temps, s.week, s.own, p.net, p.water, p.polyIn, p.alluIn, p.frucOut]), rec: JSON.stringify(foods().r)}; };
  function stale(names, only) {
    const was = sigs || {}; if (names.includes('set') || names.includes('foods')) sigs = sigOf();
    names.forEach(n => {
      if (/^m-/.test(n)) { const z = n.slice(2), l = only[n] ? [...only[n]] : Object.keys(Object.assign({}, days, plans, eaten)).filter(d => d.slice(0, 7) === z); ranges = {}; l.forEach(d => { delete days[d]; delete plans[d]; delete eaten[d]; }); }
      else if (n === 'set') { lists = {}; if (was.tot !== sigs.tot) { works = null; allDays(); } else if (was.aim !== sigs.aim) plans = {}; }
      else if (n === 'foods') { const f = foods().f; if (was.rec !== sigs.rec || [...absent].some(i => food(i)) || Object.keys(vecs).some(i => !isRecipe(i) && (!f[i] || f[i].v !== vecs[i].of))) { vecs = {}; absent = new Set(); allDays(); } }
      else if (/^bio-/.test(n)) { lists = {}; plans = {}; }
    });
  }
  // A set logged in training changes the exercise of that day; another body weight changes the targets.
  let logC = null, logS = null, logT = 0, logB = '';
  function relog() {
    const S = UI.S, t = (S && S.touched) || 0; if (logC === UI.C && logS === S && logT === t) return;
    const b = JSON.stringify((S && S.body) || []); logC = UI.C; logS = S; logT = t; if (b !== logB) { logB = b; wcache = null; works = null; allDays(); return; }
    if (works) { const old = works; works = null; worksAll(); new Set(Object.keys(old).concat(Object.keys(works))).forEach(d => { if (JSON.stringify(old[d]) !== JSON.stringify(works[d])) { delete days[d]; delete plans[d]; } }); }
  }
  const isRecipe = i => i.charAt(0) === 'R';
  const food = i => foods().f[i] || foods().r[i] || null;
  function parts(r) { return Object.entries(r.ing || {}).map(([k, x]) => Object.assign({id: k}, x)).sort((a, b) => a.o - b.o); }
  const rawWeight = r => parts(r).reduce((a, x) => a + x.a * x.w, 0);
  const fullWeight = r => r.cooked > 0 ? r.cooked : rawWeight(r);
  // Nutrients per 100 g. A recipe is worked out from what is in it.
  function vec(i, deep) {
    if (vecs[i]) return vecs[i].v;
    const x = food(i); if (!x) { absent.add(i); return Nutri.parse(''); }
    if (!isRecipe(i)) return (vecs[i] = {of: x.v, v: Nutri.parse(x.v)}).v;
    if ((deep || 0) > 5) return Nutri.parse('');
    const t = Nutri.blank(); parts(x).forEach(p => Nutri.add(t, vec(p.f, (deep || 0) + 1), p.a * p.w));
    const w = fullWeight(x) || 1, dry = rawWeight(x) - w, v = t.v.map((n, k) => (t.g > 0 && t.w[k] / t.g >= .5 ? n / w * 100 : null)); v[0] = t.v[0] / w * 100;
    if (v[AT.water] !== null) v[AT.water] = Math.max(0, (t.v[AT.water] - dry) / w * 100);
    return (vecs[i] = {of: '', v: v}).v;
  }
  // Portions to choose from: [name, grams]
  function units(i) {
    const x = food(i), out = [];
    if (!x) return [['g', 1]];
    if (isRecipe(i)) out.push(['serving', fullWeight(x) / (x.serv || 1)], ['whole recipe', fullWeight(x)]);
    else String(x.p || '').split(';').filter(Boolean).forEach(q => { const at = q.lastIndexOf('='), g = Number(q.slice(at + 1)); if (g > 0) out.push([q.slice(0, at).replace(/^1 (?=\D)/, ''), g]); });
    out.push(['g', 1]); if (vec(i)[AT.water] > 80 || /drink/.test(x.c || '')) out.push(['ml', 1]);
    return out;
  }
  const nameOf = i => { const x = food(i); return x ? x.n + (x.b ? ', ' + x.b : '') : 'A food that is gone'; };

  // ------------------------------------------------------------ days
  const day = d => (D[month(d)] && D[month(d)].d[d]) || {e: {}};
  const wday = (w, d) => { const m = w(month(d), d); return m.d[d] || (m.d[d] = {e: {}}); };
  const entries = d => Object.entries(day(d).e || {}).map(([k, x]) => Object.assign({id: k}, x)).sort((a, b) => (a.o || 0) - (b.o || 0));
  const groups = () => Object.entries(set().groups).map(([k, g]) => Object.assign({id: k}, g)).filter(g => !g.off).sort((a, b) => a.o - b.o);
  const nextO = d => entries(d).reduce((a, x) => Math.max(a, x.o || 0), 0) + 1;
  const grams = e => e.a * e.w;
  function sum(list) { const t = Nutri.blank(); list.forEach(e => { if (e.y === 'f') Nutri.add(t, vec(e.f), grams(e)); }); return t; }
  // Workouts from the training part, by date: [{kcal, min, name}]
  function worked(d) {
    relog(); return prefs().noWork ? [] : worksAll()[d] || [];
  }
  function worksAll() {
    if (!works) {
      works = {}; const S = UI.S; if (S && UI.C) History.workouts(UI.hist()).forEach(x => {
        const kg = weightOn(x.date), c = x.items.filter(s => s.cardio), cm = c.reduce((a, s) => a + (Number(s.min) || 0), 0), min = Math.min(150, x.sets * 2.7), l = works[x.date] = works[x.date] || [];
        if (x.sets) l.push({n: 'Workout, ' + x.sets + (x.sets === 1 ? ' set' : ' sets'), min: Math.round(min), kcal: Math.round(Nutri.moveKcal(5, kg, min))}); if (cm) l.push({n: 'Cardio', min: cm, kcal: Math.round(Nutri.moveKcal(7, kg, cm))});
      });
    }
    return works;
  }
  function total(d) {
    relog(); if (days[d]) return days[d];
    const l = entries(d), t = sum(l), x = l.filter(e => e.y === 'x').concat(worked(d)), water = l.reduce((a, e) => a + (e.y === 'w' ? e.ml : 0), 0);
    // Water you drink counts as water too.
    if (water) { t.v[AT.water] += water; }
    return (days[d] = {t: t, v: t.v, n: l.filter(e => e.y === 'f').length, ex: x.reduce((a, e) => a + (e.kcal || 0), 0), min: x.reduce((a, e) => a + (e.min || 0), 0), water: water, ok: !!day(d).ok});
  }
  const kept = d => { relog(); return !!plans[d]; };      // its totals and targets are worked out already
  // All days with something eaten between two dates.
  function range(a, b) { const id = a + b; if (ranges[id]) return ranges[id].slice(); const out = []; Object.keys(D).filter(k => /^m-/.test(k) && k >= month(a) && k <= month(b)).sort().forEach(k => Object.keys(D[k].d).sort().forEach(d => { if (d >= a && d <= b && (d in eaten ? eaten[d] : (eaten[d] = Object.values(D[k].d[d].e || {}).some(e => e.y === 'f')))) out.push(d); })); ranges[id] = out; return out.slice(); }
  const shift = (d, n) => { const x = Core.dateOf(d); x.setDate(x.getDate() + n); return Core.isoOf(x); }, today = () => Core.isoOf(new Date());

  // ------------------------------------------------------------ measurements. Body weight lives in the training log, for one truth.
  const bioDefs = () => Nutri.BIO.concat(Object.entries(set().bio).map(([k, x]) => ({k: k, n: x.n, u: x.u, g: 'Your own', own: true})));
  const bioDef = k => bioDefs().find(x => x.k === k) || {k: k, n: k, u: ''};
  function bios(k) {
    const out = []; if (k === 'weight') { ((UI.S && UI.S.body) || []).forEach(x => out.push({id: 'w' + x.t, k: 'weight', d: x.t, v: x.kg, main: true})); }
    Object.keys(D).filter(n => /^bio-/.test(n)).forEach(n => Object.entries(D[n].e).forEach(([i, x]) => { if (!k || x.k === k) out.push(Object.assign({id: i}, x)); }));
    return out.sort((a, b) => ((a.d + (a.t || '')) < (b.d + (b.t || '')) ? -1 : 1));
  }
  const onDay = d => bios('').concat(bios('weight')).filter(x => x.d === d);
  const lastOf = (k, d) => { const l = k === 'weight' ? bios(k) : lists[k] = lists[k] || bios(k), z = l.filter(x => x.d <= (d || '9')); return z[z.length - 1] || l[0] || null; };
  let wcache = null;
  function weightOn(d) { const b = (UI.S && UI.S.body) || []; if (!wcache || wcache.b !== b || wcache.n !== b.length) wcache = {b: b, n: b.length, l: b.slice().sort((x, y) => (x.t < y.t ? -1 : 1))}; let kg = 0; for (const x of wcache.l) if (x.t <= d || !kg) kg = x.kg; return kg || set().profile.kg || 75; }

  // ------------------------------------------------------------ targets
  function person(d) { const p = set().profile, fat = lastOf('fat', d); return Object.assign({sex: 'm', cm: 175, act: '1'}, p, {age: p.born ? Core.dateOf(d).getFullYear() - p.born : 25, kg: weightOn(d), fat: fat ? fat.v : 0}); }
  const ready = () => !!(set().profile.sex && set().profile.born && set().profile.cm);
  const macroOf = d => { const s = set(), k = day(d).mac || s.week[Core.dateOf(d).getDay()]; return (k && s.temps[k]) || s.macros; };
  const netOpt = () => ({poly: !prefs().polyIn, allu: !prefs().alluIn, fruc: !!prefs().frucOut});
  function plan(d) {
    relog(); if (plans[d]) return plans[d];
    const s = set(), p = person(d), t = total(d), b = Nutri.burned(p, t.ex, t.min, t.v[0]), g = s.goal, m = macroOf(d);
    let kcal, low = false; if (g.own > 0) kcal = g.own + (g.addEx ? b.ex : 0); else { const x = Nutri.goalKcal(p, b, g.pace || 0, g.addEx !== false); kcal = x.kcal; low = x.low; }
    if (m.by === 'fixed' && m.lead) kcal = Math.round(4 * m.p + 4 * m.c + 9 * m.f);
    const mac = Nutri.macros(m, kcal, p), n = Nutri.needs(Object.assign({}, p, {kcal: kcal})), carbKey = m.by === 'keto' || prefs().net ? 'net' : 'carb';
    n.kcal = {min: kcal * .95, max: kcal * 1.05}; n.prot = {min: mac.prot}; n[carbKey] = m.by === 'keto' ? {max: mac.carb} : {min: mac.carb * .85, max: mac.carb * 1.15}; n.fat = {min: mac.fat * .85, max: mac.fat * 1.15};
    if (prefs().water > 0) n.water = {min: Math.max(prefs().water, n.water.min)};
    Object.entries(s.own).forEach(([k, o]) => { n[k] = {}; if (o.min > 0) n[k].min = o.min; if (o.max > 0) n[k].max = o.max; });
    return plans[d] = {kcal: kcal, low: low, b: b, mac: mac, need: n, carb: carbKey, p: p, left: Math.round(kcal - t.v[0])};
  }

  // ------------------------------------------------------------ streak: days in a row with food logged
  function streak() {
    const from = prefs().streakFrom || '', all = range(from || '2000-01-01', today()); if (!all.length) return {now: 0, best: 0, all: 0};
    const no = d => Date.UTC(+d.slice(0, 4), d.slice(5, 7) - 1, +d.slice(8)) / 864e5; let best = 1, run = 1; for (let i = 1, z = no(all[0]); i < all.length; i++) { const y = no(all[i]); run = y === z + 1 ? run + 1 : 1; z = y; best = Math.max(best, run); }
    const z = all[all.length - 1]; return {now: z >= shift(today(), -1) ? run : 0, best: best, all: all.length};
  }
  // What you eat most, newest first when even. [{f, a, u, w, n}]
  function often(limit, group) {
    const by = {}, a = shift(today(), -75);
    range(a, today()).forEach(d => Object.values(day(d).e).forEach(e => { if (e.y !== 'f') return; const x = by[e.f] = by[e.f] || {f: e.f, n: 0, d: ''}; x.n += (group && e.m === group ? 3 : 1); if (d >= x.d) { x.d = d; x.a = e.a; x.u = e.u; x.w = e.w; } }));
    return Object.values(by).filter(x => food(x.f) && !food(x.f).gone).sort((x, y) => y.n - x.n || (x.d < y.d ? 1 : -1)).slice(0, limit || 40);
  }
  const lastUse = i => { for (let k = 0, d = today(); k < 120; k++, d = shift(d, -1)) { const e = Object.values(day(d).e || {}).filter(x => x.f === i).pop(); if (e) return e; } return null; };
  // Who brought the most of a nutrient: [{f, v, part}]
  function sources(ds, k) { const by = {}; let all = 0; ds.forEach(d => entries(d).forEach(e => { if (e.y !== 'f') return; const x = Nutri.val(vec(e.f), k, netOpt()); if (x) { by[e.f] = (by[e.f] || 0) + x * grams(e) / 100; all += x * grams(e) / 100; } })); return Object.entries(by).map(([f, v]) => ({f: f, v: v / Math.max(1, ds.length), part: v / all})).sort((a, b) => b.v - a.v).slice(0, 10); }
  function average(ds) { const t = Nutri.blank(); if (!ds.length) return t; ds.forEach(d => { const x = total(d).t; for (let i = 0; i < Nutri.N; i++) { t.v[i] += x.v[i]; t.w[i] += x.w[i]; } t.g += x.g; }); t.v = t.v.map(x => x / ds.length); return t; }

  // Things that repeat: put in once per day, on the days chosen, unless they were taken out again.
  function repeats(d) {
    const wd = Core.dateOf(d).getDay(), l = Object.entries(set().rep).filter(([k, r]) => r.on !== false && (r.days || []).includes(wd) && food(r.f) && d >= (r.from || '') && !((day(d).rp || {})[k]));
    if (!l.length || day(d).ok) return 0;
    change(w => { const x = wday(w, d); x.rp = x.rp || {}; l.forEach(([k, r]) => { x.rp[k] = 1; x.e['rep' + k] = {y: 'f', f: r.f, a: r.a, u: r.u, w: r.w, m: r.m, t: r.t || '', o: nextO(d)}; }); }); return l.length;
  }

  const all = () => D;
  // Everything for a backup, and back again.
  const backup = () => JSON.parse(JSON.stringify(D));
  function restore(x) { const names = Object.keys(x).filter(n => /^(set|foods|fast|photos|m-\d{4}-\d\d|bio-\d{4})$/.test(n) && x[n] && typeof x[n] === 'object'); return change(w => names.forEach(n => { w(n); D[n] = whole(n, x[n]); D[n].t = Date.now(); })); }
  // What syncing brought in.
  function put(n, x) { D[n] = whole(n, x); fresh(); return save([n]); }

  return {id, load, change, doc, set, foods, prefs, all, food, isRecipe, parts, rawWeight, fullWeight, vec, units, nameOf, day, wday, entries, groups, nextO, grams, sum, worked, total, kept, range, shift, today, bioDefs, bioDef, bios, onDay, lastOf, weightOn, person, ready, macroOf, netOpt, plan, streak, often, lastUse, sources, average, repeats, month, year, backup, restore, put, fresh, blank, whole,
    get bad() { return bad; }, set told(f) { told = f; }, saved: () => saving, resave: () => save(), lost, get owed() { return owed.size; }, get rev() { return rev; }, chan};
})();

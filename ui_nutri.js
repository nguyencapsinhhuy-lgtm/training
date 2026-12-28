'use strict';
// Nutrients, scores, balances, one nutrient in detail, and what to eat for what is short.
(() => {
  const F = window.FoodUI = window.FoodUI || {}, {esc, $} = UI, acts = UI.acts, K = Kit, AT = Nutri.AT, BY = Nutri.BY, SURE = .85, ALMOST = .995;
  const S = {span: 1, view: 'all', open: {}, facts: false};
  const HI = ['fib', 'vitc', 'vitd', 'fe', 'ca', 'b12', 'fol', 'mg'], SC = ['all', 'vit', 'min', 'elec'], MACRO = {kcal: 1, prot: 1, carb: 1, net: 1, fat: 1}, TONE = {kcal: 't0', prot: 't1', carb: 't2', net: 't2', fat: 't3'};
  const prefs = () => Food.prefs(), today = () => F.day || Food.today(), pick = (l, d, ok) => (Array.isArray(l) ? l.filter(ok).slice(0, 8) : d);
  const highlights = () => pick(prefs().hi, HI, k => BY[k]), tiles = () => pick(prefs().scores, SC, k => Nutri.SCORES.some(x => x.k === k));
  const nameOf = k => { const w = Nutri.WITH[k]; return BY[k].n + (w ? ' + ' + BY[w].n.toLowerCase() : ''); }, brief = k => BY[k].n.replace(/ \(.*\)$/, ''), short = k => brief(k).replace(/^Vitamin /, 'Vit. '), low = k => { const n = BY[k].n; return /^(B\d|ALA|LA|DHA|EPA|AA)/.test(n) ? n : n.charAt(0).toLowerCase() + n.slice(1); };
  const num = (x, k) => (k === 'kcal' ? Math.round(x).toLocaleString('en') : Nutri.fmt(x, BY[k].u));
  const pc = x => (x >= 9.995 ? '>999' : Math.round(x * 100)) + '%', amount = (x, k) => num(x, k) + ' ' + BY[k].u;
  const energy = x => Math.round((x || 0) * (prefs().kj ? 4.184 : 1)).toLocaleString('en'), eu = () => (prefs().kj ? 'kJ' : 'kcal');
  const join = l => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);

  // ------------------------------------------------------------ the numbers of one day or the average of more
  // Days with food up to the day shown. Today only counts in an average once it is complete, so half a day never pulls it down.
  function daysOf(n) {
    if (Array.isArray(n)) return n; const d = today(); if (!(n > 1)) return [d];
    const l = Food.range(Food.shift(d, 1 - n), d), z = l.filter(x => x !== Food.today() || Food.day(x).ok); return z.length ? z : l;
  }
  let kept = new Map();      // good as long as the targets of its days are the same objects: food.js makes new ones when anything in them changes
  function stats(days) {
    const ds = daysOf(days), key = ds.join(), ps = (ds.length ? ds : [today()]).map(d => Food.plan(d)), n = ps.length, was = kept.get(key); if (was && was.ps.length === n && was.ps.every((p, i) => p === ps[i])) return was; if (kept.size > 20) kept.clear();
    const t = ds.length === 1 ? Food.total(ds[0]).t : Food.average(ds), need = {}, mean = f => ps.reduce((a, p) => a + f(p), 0) / n;
    // The targets of an average are averages as well: the target of a training day is not that of a rest day.
    [...new Set([].concat(...ps.map(p => Object.keys(p.need))))].forEach(k => { const o = need[k] = {}; ['min', 'max'].forEach(q => { const l = ps.map(p => (p.need[k] || {})[q]).filter(x => x !== undefined); if (l.length) o[q] = l.reduce((a, x) => a + x, 0) / l.length; }); });
    // What to aim for when the target is a range around it.
    const own = Food.set().own, carb = ps[0].carb, aim = (k, f) => { if (!own[k] && need[k]) need[k].aim = mean(f); }; aim('kcal', p => p.kcal); if (need[carb] && need[carb].min) aim(carb, p => p.mac.carb); aim('fat', p => p.mac.fat);
    const s = {ps, ds, t, need, carb, opt: Food.netOpt(), kcal: mean(p => p.kcal), eaten: t.g > 0, b: {}}; ['bmr', 'base', 'ex', 'tef', 'all'].forEach(q => { s.b[q] = mean(p => p.b[q]); });
    s.v = Nutri.known(t, need); kept.set(key, s); return s;
  }
  // How much of the calories come from foods whose value is known.
  const share = (t, k) => { if (!t.g) return 0; const w = Nutri.WITH[k], at = q => t.w[AT[q]] / t.g; return w ? Math.min(at(k), at(w)) : at(k === 'net' ? 'carb' : k); };
  // One nutrient, judged: x the amount (null: not enough data), part of the target, st '' under / ok / hi over the most.
  function look(s, k) {
    const t = s.need[k], has = !!t && (t.min > 0 || t.max > 0), full = has ? t.aim || t.min || t.max : 0, raw = Nutri.counted(s.t.v, k, s.opt), x = s.eaten ? Nutri.counted(s.v, k, s.opt) : raw, sh = share(s.t, k);
    return {k, t: has ? t : null, full, x, raw, share: sh, more: s.eaten && x > 0 && sh < SURE && !(k === 'water' && x > 0), part: full && x !== null ? x / full : null, st: x === null ? 'no' : has ? (t.min > 0 && x >= t.min * ALMOST && x < t.min ? 'ok' : K.state(x, t)) : ''};
  }
  const score = (s, k) => (s.eaten ? Nutri.score(Nutri.SCORES.find(x => x.k === k).l, s.v, s.need, s.opt) : null);
  const isShort = q => q.t && q.t.min > 0 && q.x !== null && q.x < q.t.min * ALMOST;

  // ------------------------------------------------------------ pieces
  const bar = (p, st, tone) => '<span class="mt ' + (st === 'no' ? 'n-none' : st) + (tone ? ' ' + tone : '') + '"><svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="mf" width="' + (st === 'no' || !p ? 0 : Math.max(1, Math.min(1, p) * 100)).toFixed(1) + '" height="8"/></svg></span>';
  const tog = (act, v, on, text) => '<button data-act="' + act + '" data-v="' + esc(v) + '" aria-pressed="' + !!on + '">' + esc(text) + '</button>';
  const range = (t, k) => { const u = ' ' + BY[k].u, f = x => num(x, k); return !t ? '' : t.min > 0 && t.max > 0 ? f(t.min) + ' to ' + f(t.max) + u : t.min > 0 ? 'at least ' + f(t.min) + u : 'at most ' + f(t.max) + u; };
  const words = q => (q.x === null ? 'not enough data' : (q.more ? 'at least ' : '') + amount(q.x, q.k) + (q.t ? ', ' + Math.round(q.part * 100) + ' percent, target ' + range(q.t, q.k) + (q.st === 'hi' ? ', over the most' : q.st === 'ok' ? ', reached' : '') : ''));
  function leftText(q) { const f = x => amount(x, q.k); if (q.st === 'hi') return f(q.x - q.t.max) + ' over'; const to = q.t.aim || q.t.min; return to ? (q.x >= to || q.st === 'ok' ? 'Reached' : f(to - q.x) + ' left') : f(q.t.max - q.x) + ' left'; }
  function row(s, k, o) {
    o = o || {}; const q = look(s, k), left = prefs().nleft && q.t, kids = o.kids || 0, isOpen = !!S.open[k], u = BY[k].u;
    const val = q.x === null ? '<em>Not enough data</em>' : left ? '<b>' + esc(leftText(q)) + '</b>' : '<b>' + (q.more ? '≥ ' : '') + num(q.x, k) + '</b>' + (q.t ? ' / ' + num(q.full, k) + (!q.t.aim && q.x > q.t.min && q.t.max < q.t.min * 2 ? '–' + num(q.t.max, k) : '') : '') + ' ' + u;
    return '<div class="n-r' + (o.in ? ' n-in' + o.in : '') + (q.t ? '' : ' n-free') + '" data-k="r-' + k + '"><button class="n-o" data-act="n-nut" data-v="' + k + '" aria-label="' + esc(nameOf(k) + ', ' + words(q)) + '"></button>' +
      '<span class="n-n" aria-hidden="true">' + esc(o.long ? nameOf(k) : BY[k].n) + '</span>' + (kids ? '<button class="n-x" data-act="n-open" data-v="' + k + '" aria-expanded="' + isOpen + '" aria-label="' + (isOpen ? 'Hide' : 'Show') + ' the ' + kids + ' kinds of ' + esc(low(k)) + '">' + kids + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' : '') +
      '<span class="n-a" aria-hidden="true">' + val + '</span>' + (q.t ? '<span class="n-p ' + q.st + '" aria-hidden="true">' + (q.part === null ? '–' : (q.st === 'hi' ? '! ' : '') + pc(q.part)) + '</span>' + bar(q.part, q.st, TONE[k]) : '') + '</div>';
  }
  // The list as a tree: a row and what belongs under it.
  const TREE = (() => { const out = {}; Nutri.PARTS.forEach(p => { out[p] = []; }); let a = null, b = null; Nutri.LIST.forEach(x => { const n = {k: x.k, l: []}; if (!x.in) { out[x.g].push(n); a = n; if (x.k === 'carb') out[x.g].push({k: 'net', l: []}); } else if (x.in === 1) { a.l.push(n); b = n; } else b.l.push(n); }); return out; })();
  const flat = l => [].concat(...l.map(n => [n.k].concat(flat(n.l)))), ALL = [].concat(...Nutri.PARTS.map(p => flat(TREE[p])));

  // ------------------------------------------------------------ the part "Nutrients"
  function stack(l, all) { let x = 0; return '<svg class="n-st" width="100%" height="14" aria-hidden="true">' + l.filter(p => p[1] > 0).map(p => { const w = p[1] / all * 100, r = '<rect class="' + p[2] + '" x="' + x.toFixed(2) + '%" width="' + w.toFixed(2) + '%" height="14"/>' + (x ? '<rect class="n-cut" x="' + x.toFixed(2) + '%" width="2" height="14"/>' : ''); x += w; return r; }).join('') + '</svg>'; }
  function energyCard(s) {
    const v = s.t.v, eat = v[0], b = s.b, all = Math.max(eat, b.all, 1), d = Math.round(b.all - eat), many = S.span > 1;
    const from = [['Protein', 4 * v[AT.prot], 't1'], ['Carbs', 4 * v[AT.carb], 't2'], ['Fat', 9 * v[AT.fat], 't3'], ['Alcohol', 7 * v[AT.alc], 'n-alc']], sum = from.reduce((a, x) => a + x[1], 0) || 1, eaten = from.map(x => [x[0], x[1] / sum * eat, x[2]]);
    const burn = [['Rest', b.bmr, 'n-b1'], ['Activity', b.base, 'n-b2'], ['Exercise', b.ex, 'n-b3'], ['Digestion', b.tef, 'n-b4']], key = l => '<ul class="n-key">' + l.filter(x => x[1] >= .5).map(x => '<li><i class="' + x[2] + '"></i>' + x[0] + ' <b>' + energy(x[1]) + '</b></li>').join('') + '</ul>';
    return '<section class="card n-en" data-k="n-en"><div class="n-h"><h2>Energy</h2><span>Goal ' + energy(s.kcal) + ' ' + eu() + '</span></div>' +
      '<button class="n-line" data-act="n-nut" data-v="kcal"><span>Eaten' + (many ? ' per day' : '') + '</span><b>' + energy(eat) + ' <small>' + eu() + '</small></b></button>' + stack(eaten, all) + (eat > 0 ? key(eaten) : '') +
      '<div class="n-line"><span>Burned' + (many ? ' per day' : ', whole day') + '</span><b>' + energy(b.all) + ' <small>' + eu() + '</small></b></div>' + stack(burn, all) + key(burn) +
      (Food.ready() ? (s.eaten ? '<p class="n-say">' + (Math.abs(d) < 50 ? 'About as much eaten as burned.' : '<b>' + energy(Math.abs(d)) + ' ' + eu() + '</b> ' + (d > 0 ? 'less' : 'more') + ' eaten than burned.') + '</p>' : '') : '<p class="n-say">Burned is a guess until your details are filled in.</p>' + (F.setup ? '<button class="btn wide" data-act="n-setup">Fill in your details</button>' : '')) + '</section>';
  }
  const round = t => { const o = {}; ['aim', 'min', 'max'].forEach(q => { if (t[q] !== undefined) o[q] = Math.round(t[q]); }); return o; };
  function macroCard(s) {
    const v = s.t.v, e = {prot: 4, carb: 4, net: 4, fat: 9}, all = 4 * v[AT.prot] + 4 * v[AT.carb] + 9 * v[AT.fat] + 7 * v[AT.alc] || 1;
    return '<section class="card" data-k="n-mac"><h2>Macros</h2><div class="n-mac">' + ['prot', s.carb, 'fat'].map(k => {
      const q = look(s, k), of = !q.t ? 'No target' : prefs().nleft && q.x !== null ? leftText({k, x: Math.round(q.x), st: q.st, t: round(q.t)}) : (q.t.min ? 'of ' : 'at most ') + Math.round(q.full) + ' g';
      return '<button data-k="m-' + k + '" data-act="n-nut" data-v="' + k + '" aria-label="' + esc(BY[k].n + ', ' + words(q)) + '"><span>' + BY[k].n + '</span><b>' + (q.x === null ? '–' : Math.round(q.x)) + '<small> g</small></b><span class="n-of">' + esc(of) + '</span>' + bar(q.part, q.st, TONE[k]) + '<span class="n-of">' + (s.eaten ? Math.round((q.x || 0) * e[k] / all * 100) : 0) + '% of energy</span></button>';
    }).join('') + '</div></section>';
  }
  function partCard(s, g) {
    const rows = [], none = [], go = (l, d) => l.forEach(n => { const q = look(s, n.k), kids = n.l.length; if (q.x === null && !q.t && !d && !kids) { none.push(low(n.k)); return; } rows.push(row(s, n.k, {in: d, kids: kids})); if (kids && S.open[n.k]) go(n.l, d + 1); }); go(TREE[g], 0);
    return '<section class="card n-part" data-k="p-' + g + '"><h2>' + g + '</h2>' + rows.join('') + (none.length ? '<p class="n-note">Not enough data: ' + esc(none.join(', ')) + '.</p>' : '') + '</section>';
  }
  const targetCards = s => Nutri.PARTS.map(g => { const l = ALL.filter(k => BY[k].g === g && look(s, k).t); return l.length ? '<section class="card n-part" data-k="p-' + g + '"><h2>' + g + '</h2>' + l.map(k => row(s, k, {long: true})).join('') + '</section>' : ''; }).join('');
  function shortCard(s) {
    if (!s.eaten) return '<section class="card empty" data-k="p-short"><h2>Nothing to compare yet</h2><p>Log what you eat, and what is short shows here.</p></section>';
    const all = ALL.map(k => look(s, k)).filter(q => q.t && q.t.min > 0), l = all.filter(isShort).sort((a, b) => a.part - b.part), none = all.filter(q => q.x === null);
    return '<section class="card n-part" data-k="p-short"><h2>' + (l.length ? l.length + ' short of the target' : 'Nothing is short') + '</h2>' + (l.length ? l.map(q => row(s, q.k, {long: true})).join('') + '<button class="btn main wide" data-act="n-ideas" data-v="">Foods that fill the gaps</button>' : '<p class="sub">Every target with enough data is reached.</p>') + (none.length ? '<p class="n-note">Not enough data for ' + esc(join(none.map(q => low(q.k)))) + '.</p>' : '') + '</section>';
  }
  const ringOf = (r, size, w) => K.ring(r ? r.s / 100 : 0, {size: size, w: w, tone: r && r.s ? 't0' : 'n-zero', in: '<b class="n-sc">' + (r ? r.s : '–') + '</b>'});
  const tile = (s, k) => { const c = Nutri.SCORES.find(x => x.k === k), r = score(s, k); return '<button class="n-tile" data-k="s-' + k + '" data-act="n-score" data-v="' + k + '" aria-label="' + esc(c.n + ' score, ' + (r ? r.s + ' of 100' : 'not enough data')) + '">' + ringOf(r, 60, 6) + '<span>' + esc(c.n) + '</span></button>'; };
  const scoreCard = s => '<section class="card" data-k="n-scores"><div class="n-h"><h2>Scores</h2><button class="link" data-act="n-scores">All scores</button></div><div class="n-tiles">' + tiles().map(k => tile(s, k)).join('') + '</div></section>';

  let later = 0;
  F.nutrientsPart = () => {
    // Coming from somewhere else: the top first, the long list one step later.
    const soon = !document.querySelector('.n-page'); clearTimeout(later); if (soon) later = setTimeout(() => { if (UI.tab === 'food' && document.querySelector('.n-page [data-wait]')) UI.draw(); }, 40);
    const s = stats(S.span), n = s.ds.length, many = S.span > 1, day = today(), skip = many && n && day === Food.today() && !s.ds.includes(day) && Food.total(day).n;
    const say = many ? (n ? 'Average of ' + n + (n === 1 ? ' day' : ' days') + ' with food.' + (skip ? ' Today counts once it is marked complete.' : '') : 'No food logged in these days.') : s.eaten ? '' : 'Nothing logged on this day.';
    return '<div class="n-page">' + K.seg([[1, K.dayName(day)], [7, '7 days'], [14, '14 days'], [30, '30 days']], 'n-span', S.span, 'Which days') + (say ? '<p class="foot n-info" data-k="n-info">' + say + '</p>' : '') +
      '<div class="n-cols" data-k="n-one">' + energyCard(s) + macroCard(s) + scoreCard(s) + '</div>' +
      '<div class="n-bar" data-k="n-bar">' + K.seg([['all', 'Everything'], ['targets', 'Targets'], ['short', 'Short']], 'n-view', S.view, 'Which nutrients') + '<button class="n-lt" data-act="n-left" aria-pressed="' + !!prefs().nleft + '" aria-label="Show what is left">Left</button>' + '</div>' +
      (soon ? '<div class="n-cols" data-k="n-soon" data-wait><section class="card r-wait"></section></div></div>' : '<div class="n-cols" data-k="n-list">' + (S.view === 'all' ? Nutri.PARTS.map(g => partCard(s, g)).join('') : S.view === 'targets' ? targetCards(s) : shortCard(s)) +
      balanceCard(s) + '<section class="card" data-k="n-id"><h2>What could you eat?</h2><p>Foods that bring what you are short of today, within the calories you have left.</p><button class="btn wide" data-act="n-ideas" data-v="">Show ideas</button></section></div></div>');
  };
  // From the diary it is about the day shown, from the part Nutrients about the days chosen there, from a panel about the days of that panel.
  let P = {span: 1}; const span0 = b => (b.closest('#sheet') ? P.span : b.closest('.n-page') ? S.span : 1), show = p => (K.depth ? K.push(p) : K.open(p));
  Object.assign(acts, {
    'n-span': b => { S.span = Number(b.dataset.v); UI.draw(); }, 'n-view': b => { S.view = b.dataset.v; UI.draw(); }, 'n-left': b => K.run(w => { const p = w('set').prefs; if (p.nleft) delete p.nleft; else p.nleft = 1; }),
    'n-open': b => { const k = b.dataset.v; S.open[k] = !S.open[k]; UI.draw(); }, 'n-setup': () => F.setup && F.setup(), 'n-nut': b => F.nutrient(b.dataset.v, span0(b)), 'n-ideas': b => F.ideas(b.dataset.v || undefined)
  });

  // ------------------------------------------------------------ for the diary: rings and bars you choose yourself
  F.strip = (v, plan, days) => {
    const s = stats(days || 1), hi = highlights(), t = tiles();
    return '<section class="card n-strip" data-k="n-strip"><div class="n-h"><h2>Highlights</h2><button class="pb" data-act="n-choose" aria-label="Choose what shows here">' + K.ic('gear') + '</button></div>' + (t.length ? '<div class="n-tiles">' + t.map(k => tile(s, k)).join('') + '</div>' : '') +
      (hi.length ? '<div class="n-his">' + hi.map(k => { const q = look(s, k); return '<button class="n-hi" data-k="h-' + k + '" data-act="n-nut" data-v="' + k + '" aria-label="' + esc(nameOf(k) + ', ' + words(q)) + '"><span>' + esc(short(k)) + '</span><b class="' + q.st + '">' + (q.x === null ? 'No data' : q.t ? (q.st === 'hi' ? '! ' : '') + pc(q.part) : amount(q.x, k)) + '</b>' + bar(q.part, q.st, TONE[k]) + '</button>'; }).join('') + '</div>' : '') +
      (t.length || hi.length ? '' : '<p class="sub">Choose the nutrients and scores you want to see here.</p>') + '</section>';
  };
  const choices = () => { const need = stats(1).need, h = highlights(); return Nutri.PARTS.map(g => [g, ALL.filter(k => BY[k].g === g && k !== 'kcal' && (need[k] || HI.includes(k) || h.includes(k) || ['net', 'sugar', 'o3', 'epa', 'dha', 'alc'].includes(k)))]).filter(x => x[1].length); };
  const choosePanel = () => ({id: 'n-choose', title: 'Highlights', wide: true, html: () => { const t = tiles(), h = highlights(); return '<p class="sub">Up to 8 scores and 8 nutrients, in the order you choose them.</p><h3>Scores, ' + t.length + ' of 8</h3><div class="chips">' + Nutri.SCORES.map(c => tog('n-hs', c.k, t.includes(c.k), c.n)).join('') + '</div><h3>Nutrients, ' + h.length + ' of 8</h3>' + choices().map(x => '<p class="n-sub">' + x[0] + '</p><div class="chips">' + x[1].map(k => tog('n-hn', k, h.includes(k), BY[k].n)).join('') + '</div>').join('') + '<button class="btn wide" data-act="n-hreset">Back to the usual choice</button>'; }});
  const flip = (key, list, v) => { const l = list.includes(v) ? list.filter(x => x !== v) : list.concat([v]); if (l.length > 8) { UI.toast('Eight fit. Take one away first.'); return; } K.run(w => { w('set').prefs[key] = l; }); K.swap(); };
  Object.assign(acts, {'n-choose': () => show(choosePanel()), 'n-hs': b => flip('scores', tiles(), b.dataset.v), 'n-hn': b => flip('hi', highlights(), b.dataset.v), 'n-hreset': () => { K.run(w => { const p = w('set').prefs; delete p.hi; delete p.scores; }, 'Highlights are back to the usual choice'); K.swap(); }});

  // ------------------------------------------------------------ scores
  // Every food gets its share of the points of each nutrient, so that together they make the score.
  function behind(s, r) {
    const g = {}, out = {}, n = r.l.length; s.ds.forEach(d => Food.entries(d).forEach(e => { if (e.y === 'f') g[e.f] = (g[e.f] || 0) + Food.grams(e) / 100; }));
    const vs = Object.keys(g).map(f => [f, Food.vec(f), g[f]]); r.l.forEach(q => { if (!(s.need[q.k].min > 0)) return; const a = vs.map(x => (Nutri.counted(x[1], q.k, s.opt) || 0) * x[2]), all = a.reduce((x, y) => x + y, 0); if (all > 0) vs.forEach((x, i) => { out[x[0]] = (out[x[0]] || 0) + a[i] / all * q.s / n; }); });
    return Object.entries(out).sort((a, b) => b[1] - a[1]).filter(x => x[1] >= .5).slice(0, 8);
  }
  const foodsHtml = (title, l) => (l.length ? '<h3>' + title + '</h3><div class="n-foods">' + l.map(x => '<div class="n-food"><span>' + esc(Food.nameOf(x[0])) + '</span><b>' + esc(x[2]) + '</b>' + bar(x[1], '', 't0') + '</div>').join('') + '</div>' : '');
  const spanSeg = () => { const l = [[1, K.dayName(today())], [7, '7 days'], [30, '30 days']]; if (P.span === 14) l.splice(2, 0, [14, '14 days']); return K.seg(l, 'n-pspan', Array.isArray(P.span) ? '' : P.span, 'Which days'); };
  function scoreHtml(k) {
    const c = Nutri.SCORES.find(x => x.k === k), s = stats(P.span), r = score(s, k), n = r ? r.l.length : 0, one = x => (Math.round(x * 10) / 10).toFixed(1), off = r ? r.l.filter(q => q.s < 100).sort((a, b) => a.s - b.s) : [], good = r ? r.l.filter(q => q.s >= 100) : [];
    const miss = r ? c.l.map(x => (x === 'carb' && s.need.net && !s.need.carb ? 'net' : x)).filter(x => !r.l.some(q => q.k === x)) : [];
    return spanSeg() + '<div class="n-top">' + ringOf(r, 108, 10) + '<div><p>' + esc(c.d || ABOUT[k] || '') + '</p><p class="sub">' + (r ? '100 means every one of them is on target.' : s.eaten ? 'Not enough data for a score.' : 'Nothing logged yet.') + '</p></div></div>' +
      (r ? '<h3>What makes the score</h3>' + off.map(q => { const l = look(s, q.k); return '<button class="n-item" data-k="i-' + q.k + '" data-act="n-nut" data-v="' + q.k + '"><span>' + esc(nameOf(q.k)) + '<small>' + (l.st === 'hi' ? 'Over the most: ' : '') + esc(amount(l.x, q.k)) + ', target ' + esc(range(l.t, q.k)) + '</small></span><b>' + one(q.s / n) + '<small> of ' + one(100 / n) + '</small></b>' + bar(q.s / 100, l.st) + '</button>'; }).join('') +
        (good.length ? '<p class="n-text n-good">' + K.ic('check') + '<span>' + (off.length ? 'On target, ' + one(100 / n) + ' points each: ' : 'All on target: ') + esc(join(good.map(q => low(q.k)))) + '.</span></p>' : '') +
        (miss.length ? '<p class="n-note">Left out, for lack of data or a target: ' + esc(join(miss.map(low))) + '.</p>' : '') + foodsHtml('Foods behind it', behind(s, r).map(x => [x[0], x[1] / r.s, one(x[1]) + ' points'])) : '');
  }
  const ABOUT = {vit: 'The vitamins that food lists know well enough to judge.', min: 'The minerals that food lists know well enough to judge.', bone: 'What bones are made of and what builds them.', blood: 'What your body needs to make blood.', women: 'Nutrients that women often get too little of.', men: 'Nutrients that men often get too little of.', peri: 'Nutrients that matter more around the menopause.'};
  F.score = (k, days) => { const c = Nutri.SCORES.find(x => x.k === k); if (!c) return; P = {span: days || 1}; show({id: 'n-s-' + k, title: c.n, wide: true, html: () => scoreHtml(k)}); };
  Object.assign(acts, {
    'n-score': b => F.score(b.dataset.v, span0(b)), 'n-pspan': b => { P.span = Number(b.dataset.v); K.swap(); },
    'n-scores': b => { P = {span: span0(b)}; show({id: 'n-scores', title: 'Scores', wide: true, html: () => { const s = stats(P.span); return '<p class="sub">100 means every nutrient in it is on target.</p>' + Nutri.SCORES.map(c => { const r = score(s, c.k); return '<button class="n-srow" data-act="n-score" data-v="' + c.k + '">' + ringOf(r, 46, 5) + '<span><b>' + esc(c.n) + '</b><small>' + esc(c.d || ABOUT[c.k] || (x => x.charAt(0).toUpperCase() + x.slice(1))(c.l.slice(0, 4).map(low).join(', ')) + (c.l.length > 4 ? ' and more' : '')) + '</small></span>' + K.ic('next') + '</button>'; }).join(''); }}); }
  });

  // ------------------------------------------------------------ balances
  const BSAY = {'Calcium : magnesium': 'Your body handles these two together. A lot more of one can get in the way of the other.', 'Potassium : sodium': 'Potassium works against the effect of salt on blood pressure. Vegetables, fruit and beans raise it.', 'Zinc : copper': 'A lot of zinc lowers how much copper you take up.', 'Omega-6 : omega-3': 'Both are needed, and they share the same enzymes. Oily fish, flax and walnuts bring it down.', 'Calcium : oxalate': 'Oxalate binds calcium. Few food lists know it, so this one is often empty.'};
  const PRAL = {id: 'pral', n: 'Acid load', min: -50, max: 0, pral: true, say: 'An estimate of the acid your kidneys clear, from protein, phosphorus, potassium, magnesium and calcium. Meat, cheese and grains raise it, vegetables and fruit lower it. Healthy kidneys handle both.'}, PK = ['prot', 'p', 'k', 'mg', 'ca'];
  const bals = () => Nutri.BAL.map((x, i) => Object.assign({id: 'b' + i, say: BSAY[x.n]}, x)).concat([PRAL], Object.entries(Food.set().bals).map(([k, x]) => Object.assign({say: 'Your own balance.'}, x, {id: k, own: true})));
  const sure = (t, k) => (share(t, k) >= .5 ? Nutri.val(t.v, k, Food.netOpt()) : null);
  // null: one of the two is not known well enough, or the second is 0.
  function balance(b, t) {
    if (b.pral) return PK.every(k => sure(t, k) !== null) ? Nutri.pral(t.v) : null;
    if (!BY[b.a] || !BY[b.b]) return null; const x = sure(t, b.a), y = sure(t, b.b); return x === null || !(y > 0) ? null : x / y;
  }
  const btext = (b, x) => (x === null ? 'No data' : b.pral ? (x > 0 ? '+' : x < 0 ? '−' : '') + Nutri.fmt(Math.round(Math.abs(x) * 10) / 10) + ' mEq' : Nutri.fmt(x < 1 ? x : Math.round(x * 10) / 10) + ' : 1');
  const bstate = (b, x) => (x === null ? '' : b.min && x < b.min ? (b.pral ? 'Very alkaline' : 'Low') : b.pral ? (x > 0 ? 'Acid' : 'In range') : b.max && x > b.max ? 'High' : 'In range');
  function scale(b, x) {
    // On a scale of ratios doubling is the same step everywhere; the acid load goes both ways from zero.
    const lo = b.pral ? -60 : (b.min || b.max / 8) / 3, hi = b.pral ? 60 : (b.max || b.min * 8) * 3, at = v => Math.max(0, Math.min(1, b.pral ? (v - lo) / (hi - lo) : Math.log(Math.max(v, lo) / lo) / Math.log(hi / lo))) * 94 + 3, a = b.min ? at(b.min) : 0, z = b.max || b.pral ? at(b.max) : 100;
    return '<svg class="n-sca" width="100%" height="22" aria-hidden="true"><rect class="n-tr" x="0" y="7" width="100%" height="8" rx="4"/><rect class="n-gr" x="' + a.toFixed(1) + '%" y="7" width="' + (z - a).toFixed(1) + '%" height="8" rx="4"/>' + (b.best ? '<rect class="n-be" x="' + at(b.best).toFixed(1) + '%" y="5" width="2" height="12"/>' : '') + (x === null ? '' : '<circle class="' + (bstate(b, x) === 'In range' ? 'on' : 'off') + '" cx="' + at(x).toFixed(1) + '%" cy="11" r="8"/>') + '</svg>';
  }
  const goodText = b => (b.pral ? 'Best at 0 or below' : (b.min && b.max ? 'Good from ' + Nutri.fmt(b.min) + ' to ' + Nutri.fmt(b.max) : b.min ? 'Good from ' + Nutri.fmt(b.min) : 'Good up to ' + Nutri.fmt(b.max)) + (b.best ? ', best ' + Nutri.fmt(b.best) : ''));
  const balanceCard = s => '<section class="card" data-k="n-bal"><div class="n-h"><h2>Balances</h2><button class="link" data-act="n-balnew">Add your own</button></div>' + bals().map(b => { const x = balance(b, s.t), st = bstate(b, x); return '<button class="n-ba" data-k="b-' + b.id + '" data-act="n-bal" data-v="' + b.id + '"><span class="n-bn">' + esc(b.n) + '</span><b' + (x === null ? ' class="no"' : '') + '>' + btext(b, x) + '</b>' + scale(b, x) + '<small>' + (st ? '<i class="' + (st === 'In range' ? 'ok' : 'hi') + '">' + st + '</i>' : '') + '<span>' + goodText(b) + '</span></small></button>'; }).join('') + '</section>';
  function balHtml(id) {
    const b = bals().find(x => x.id === id); if (!b) return '<p class="sub">This balance is gone.</p>'; const s = stats(P.span), x = balance(b, s.t), end = today(), from = Food.shift(end, -29);
    const pts = Food.range(from, end).map(d => ({x: d, y: balance(b, Food.total(d).t)})).filter(p => p.y !== null).map(p => ({x: p.x, y: Math.round(p.y * 100) / 100})), band = b.pral ? [Math.min(-10, ...pts.map(p => p.y)), 0] : b.max ? [b.min || 0, b.max] : undefined;
    return spanSeg() + '<p class="n-fig"><b>' + btext(b, x) + '</b> <span>' + (bstate(b, x) || 'One of the two is not known or 0') + '</span></p>' + scale(b, x) + '<p class="sub">' + goodText(b) + '.</p><p class="n-text">' + esc(b.say) + '</p>' + (b.pral ? PK : [b.a, b.b]).filter(k => BY[k]).map(k => row(s, k, {long: true})).join('') +
      '<h3>Last 30 days</h3>' + K.chart([{n: b.n, u: b.pral ? 'mEq' : ': 1', p: pts, tone: 't0', band}], {from, to: end, key: 'nbal', empty: 'Not enough data yet.'}) + (b.own ? '<div class="row"><button class="btn bad" data-act="n-baldel" data-v="' + id + '">Remove</button><button class="btn" data-act="n-baledit" data-v="' + id + '">Change</button></div>' : '');
  }
  function balForm(id) {
    const o = (id && Food.set().bals[id]) || {}, sel = (i, label, v) => '<label class="lab" for="' + i + '">' + label + '<select class="field" id="' + i + '">' + Nutri.PARTS.map(g => '<optgroup label="' + g + '">' + ALL.filter(k => BY[k].g === g).map(k => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + esc(BY[k].n) + '</option>').join('') + '</optgroup>').join('') + '</select></label>';
    show({id: 'n-balform', title: id ? 'Change balance' : 'Your own balance', bal: id, html: () => '<p class="sub">How much of the first there is for 1 of the second.</p>' + K.box('n-bname', 'Name', o.n, {hint: 'Protein : fibre'}) + '<div class="pair">' + sel('n-ba', 'First nutrient', o.a || 'prot') + sel('n-bb', 'Second nutrient', o.b || 'fib') + '</div><div class="n-three">' + K.box('n-bmin', 'From', o.min, {mode: 'decimal'}) + K.box('n-bmax', 'To', o.max, {mode: 'decimal'}) + K.box('n-bbest', 'Best', o.best, {mode: 'decimal'}) + '</div><p class="err" id="n-err" role="alert"></p><button class="btn main wide" data-act="n-balsave">Save</button>'});
  }
  const no = t => { $('n-err').textContent = t; };
  Object.assign(acts, {
    'n-bal': b => { P = {span: span0(b)}; const x = bals().find(q => q.id === b.dataset.v); if (x) show({id: 'n-b-' + x.id, title: x.n, wide: true, html: () => balHtml(x.id)}); }, 'n-balnew': () => balForm(), 'n-baledit': b => balForm(b.dataset.v),
    'n-baldel': b => { K.run(w => { delete w('set').bals[b.dataset.v]; }, 'Balance removed'); K.pop(); },
    'n-balsave': () => {
      const a = $('n-ba').value, b = $('n-bb').value, min = UI.readNum('n-bmin'), max = UI.readNum('n-bmax'), best = UI.readNum('n-bbest'), id = (K.top() || {}).bal;
      if ([min, max, best].some(Number.isNaN)) return no('Use numbers, such as 1.5.'); if (a === b) return no('Choose two different nutrients.'); if (!(min > 0) && !(max > 0)) return no('Fill in from, to, or both.'); if (min > 0 && max > 0 && min >= max) return no('To must be more than from.');
      if (best > 0 && ((min > 0 && best < min) || (max > 0 && best > max))) return no('Best must lie between from and to.');
      const o = {n: $('n-bname').value.trim().slice(0, 40) || brief(a) + ' : ' + low(b), a, b}; if (min > 0) o.min = min; if (max > 0) o.max = max; if (best > 0) o.best = best;
      K.run(w => { w('set').bals[id || Food.id('q')] = o; }, 'Balance saved'); K.pop();
    }
  });

  // ------------------------------------------------------------ one nutrient
  const SAY = {
    kcal: 'The fuel for everything your body does. Over weeks, eating more than you burn adds weight and eating less takes it off.', prot: 'Building material for muscle, skin, enzymes and hormones. After training your muscles use it to repair and grow.', carb: 'The quickest fuel for hard training and for your brain. A part is stored in muscle and liver for later.', net: 'Carbs without fibre and other parts you hardly digest. This is the part that raises blood sugar.', fat: 'Fuel for rest and easy effort, a part of every cell, and needed to take up vitamins A, D, E and K.',
    fib: 'The part of plants you do not digest. It keeps your gut moving, feeds its bacteria and helps you feel full.', fibs: 'Fibre that dissolves in water. It slows digestion down.', fibi: 'Fibre that does not dissolve. It adds bulk.', water: 'Carries nutrients and heat around your body. Food counts too: often about a fifth comes from what you eat.', alc: 'Gives 7 kcal per gram and nothing your body needs.', caff: 'Makes you more alert for a few hours. For most adults up to 400 mg a day is seen as safe, and up to 200 mg when pregnant.',
    starch: 'Long chains of glucose, from grains, potatoes and beans.', sugar: 'All sugars together: those in fruit and milk, and those that were added.', adds: 'Sugar put in by the maker or the cook. The advice is to keep it under a tenth of your calories.',
    ala: 'An omega-3 fat your body cannot make itself. A small part is turned into EPA and DHA.', la: 'An omega-6 fat your body cannot make itself. It is a part of your skin and cells.', o3: 'A family of fats: ALA from plants, EPA and DHA from fish and algae.', epa: 'An omega-3 fat, mostly from oily fish.', dha: 'An omega-3 fat that is a large part of the brain and the eyes. Mostly from oily fish.', o6: 'A family of fats found in most plant oils, nuts and seeds.', mono: 'The main fat of olive oil, avocado and many nuts.', pufa: 'Mostly omega-3 and omega-6 together.', sat: 'Mostly from butter, cheese, fatty meat, coconut and palm oil. A lot of it raises LDL cholesterol, so the advice is to stay under a tenth of your calories.', trans: 'Fats that raise LDL and lower HDL cholesterol. The less, the better.', chol: 'Your body makes all it needs. For most people saturated fat matters more for blood cholesterol than this does.',
    b1: 'Helps to turn carbs into energy and keeps nerves working.', b2: 'Helps to release energy from food and keeps skin and eyes in shape.', b3: 'Helps cells to make energy and to repair DNA. Your body also makes some from tryptophan.', b5: 'A part of coenzyme A, which you need to use fat, carbs and protein.', b6: 'Helps to use protein and to make blood and messengers for the brain.', b12: 'Needed for blood cells, nerves and DNA. It comes almost only from animal foods and foods with it added.', biot: 'Helps to make and break down fats, sugars and amino acids. Few food lists have numbers for it.', chol4: 'A part of cell walls and of a messenger between nerves and muscles. Eggs, meat and soy bring the most.', fol: 'Needed to make DNA and new cells, blood included. Extra important before and early in pregnancy.',
    vita: 'For seeing in the dark, skin and defences. It comes ready-made from animal foods and as carotenes from orange and green plants.', retn: 'The ready-made form of vitamin A, from animal foods. Too much over a long time is harmful, above all in pregnancy.', vitc: 'Builds collagen for skin and tendons, protects cells and helps you take up iron from plants.', vitd: 'Helps you take up calcium for bones and muscles. Your skin makes it in the sun, so food is only a part of the story.', vite: 'Protects the fats in your cells. Oils, nuts and seeds bring the most.', vitk: 'Lets blood clot and helps to build bone. Leafy greens bring the most. With some blood thinners the amount should stay steady: ask your doctor.', lutz: 'Yellow plant colours that collect in the eye.', lyco: 'The red colour of tomatoes.', bcar: 'An orange plant colour that your body can turn into vitamin A.',
    ca: 'The main mineral of bones and teeth. Muscles and nerves use a little of it all the time.', cr: 'May help insulin to work. Few food lists have numbers for it.', cu: 'Helps to make energy, to use iron and to build connective tissue.', fl: 'Makes tooth enamel stronger. Most comes from water, tea and toothpaste, which food lists hardly know.', io: 'Needed for thyroid hormones, which set the pace of your body. Fish, dairy, eggs and iodised salt bring it.', fe: 'Carries oxygen in blood and muscle. Iron from meat is taken up best; vitamin C helps with iron from plants.', mg: 'Takes part in hundreds of reactions, among them those for energy, muscles and nerves.', mn: 'Helps to build bone and to use carbs, fat and protein.', mo: 'A part of a few enzymes that break down amino acids. Shortage is very rare.', p: 'Builds bone together with calcium, and is a part of the energy store of every cell.', k: 'Keeps fluid, nerves, muscles and heartbeat in order, and works against the effect of salt on blood pressure.', se: 'A part of enzymes that protect cells and of those that switch on thyroid hormones.', na: 'Keeps fluid and nerves in order. Most people eat more than they need, mainly from salt in ready-made food. When you sweat a lot you lose more.', zn: 'Needed for growth, wound healing, defences and taste.',
    His: 'An amino acid you need from food. It is a part of haemoglobin and becomes histamine.', Ile: 'One of the three branched amino acids, used in muscle for repair and energy.', Leu: 'The branched amino acid that starts the building of muscle after a meal.', Lys: 'Needed for collagen and to use calcium. Grains have little, beans and animal foods have plenty.', Met: 'Two amino acids with sulphur. They are counted together, because cystine can do a part of the work of methionine.', Phe: 'Your body makes tyrosine from phenylalanine, so they are counted together. Both lead to dopamine and adrenaline.', Thr: 'An amino acid for collagen, elastin and the lining of the gut.', Trp: 'Your body makes serotonin, melatonin and a part of vitamin B3 from this amino acid.', Val: 'One of the three branched amino acids, used in muscle for repair and energy.', Arg: 'Your body usually makes enough itself. It becomes nitric oxide, which widens blood vessels.', Gly: 'The smallest amino acid, and a third of all collagen.', Glu: 'The most common amino acid in food.'
  };
  const rich = {}, dietKey = () => JSON.stringify(prefs().diet || {});
  function loadRich(k) {
    const id = k + dietKey(); if (rich[id]) return; rich[id] = 'wait'; delete rich[id + '!'];
    find({keys: [k], per: 'por', no: prefs().diet || {}, limit: 6}).then(l => { rich[id] = l; }, () => { delete rich[id]; rich[id + '!'] = 1; }).then(() => { const p = K.top(); if (p && p.id === 'n-n-' + k && UI.panel) K.swap(); });
  }
  const canRich = k => { const t = stats(1).need[k]; return k !== 'kcal' && k !== 'net' && !(t && !t.min) && k !== 'alc'; };
  function sureText(q) {
    const sh = Math.round(q.share * 100), part = 'foods with ' + (sh < 50 && sh > 0 ? 'only ' : '') + sh + '% of your calories';
    return q.k === 'kcal' ? 'Every food has its calories.' : sh >= 99 ? 'Sure: every food you ate has a number for this.' : sh >= SURE * 100 ? 'Quite sure: known for ' + part + '.' : sh >= 50 ? 'A low estimate: known for ' + part + '. The real amount is the same or higher.' : sh < 1 && !(q.raw > 0) ? 'None of the foods you ate has a number for this.' : 'Known for ' + part + (q.x === null ? ', so it is not judged.' + (q.raw > 0 ? ' Those bring ' + amount(q.raw, q.k) + '.' : '') : ', but those alone already settle it.');
  }
  function nutrientHtml(k) {
    const s = stats(P.span), q = look(s, k), src = s.ds.length ? Food.sources(s.ds, k) : [], end = today(), from = Food.shift(end, -29), own = Food.set().own[k], u = BY[k].u, t = q.t, plain = x => (x ? String(Number(x.toPrecision(4))) : '');
    const pts = Food.range(from, end).map(d => ({x: d, t: Food.total(d).t})).filter(p => share(p.t, k) >= .5 || (k === 'water' && p.t.v[AT.water] > 0)).map(p => ({x: p.x, y: Number(Nutri.counted(p.t.v, k, s.opt).toPrecision(3))}));
    // A zone only when it fits next to the numbers; else one line for the target.
    const top = Math.max(0, ...pts.map(p => p.y)), band = t && t.min > 0 && t.max > 0 && t.max < Math.max(top, t.min) * 2.2 ? [t.min, t.max] : undefined, goal = t && !band ? t.min || t.max : undefined, r = rich[k + dietKey()];
    return spanSeg() + '<p class="n-fig"><b>' + (q.x === null ? 'Not enough data' : (q.more ? '≥ ' : '') + Nutri.fmt(q.x, u)) + '</b>' + (q.x === null ? '' : ' <span>' + u + (P.span > 1 ? ' a day' : '') + '</span>') + (q.part !== null ? '<em class="' + q.st + '">' + pc(q.part) + '</em>' : '') + '</p>' +
      (t ? bar(q.part, q.st, TONE[k]) + '<p class="sub">Target: ' + esc(range(t, k)) + (own ? ', set by you' : '') + '. ' + (q.x === null || !s.eaten ? '' : q.st === 'hi' ? esc(amount(q.x - t.max, k)) + ' over the most.' : isShort(q) ? esc(amount(t.min - q.x, k)) + ' to go.' : t.min > 0 ? 'Reached.' : 'Below the most.') + '</p>' : '<p class="sub">There is no target for this one.</p>') +
      (SAY[k] ? '<p class="n-text">' + SAY[k] + '</p>' : '') + (s.eaten ? '<p class="n-sure">' + K.ic('info') + '<span>' + esc(sureText(q)) + '</span></p>' : '') +
      foodsHtml('Where it came from', src.map(x => [x.f, x.part, amount(x.v, k) + ' · ' + pc(x.part)])) +
      '<h3>Last 30 days</h3>' + K.chart([{n: BY[k].n, u: u, p: pts, kind: 'bar', tone: TONE[k] || 't0', band, goal}], {from, to: end, key: 'nnut', empty: 'No days with enough data yet.'}) + (pts.length && t ? '<p class="n-note">' + (band ? 'Green zone: ' + esc(range(t, k)) : 'Dashed line: ' + (t.min ? 'at least ' : 'at most ') + esc(amount(goal, k))) + '.</p>' : '') +
      (canRich(k) ? '<h3>Foods rich in it</h3><div class="n-rich">' + (Array.isArray(r) ? (r.length ? r.map(x => '<div class="n-food" data-k="' + esc(x.id) + '"><span>' + esc(x.sn) + '<small>' + esc(sayPortion(x)) + '</small></span><b>' + esc(amount(x.x[0] * x.g / 100, k)) + '</b>' + bar(x.x[0] * x.g / r[0].x[0] / r[0].g, '', 't0') + '</div>').join('') : '<p class="sub">No foods found.</p>') : rich[k + dietKey() + '!'] ? '<p class="sub">The food list could not be opened.</p>' : '<p class="sub n-wait">Looking in the food list…</p>') + '</div>' + (able(stats(1)).includes(k) ? '<button class="btn wide" data-act="n-ideas" data-v="' + k + '">Find foods for today</button>' : '') : '') +
      '<label class="check" for="n-hi"><input type="checkbox" id="n-hi" data-act="n-hi" data-v="' + k + '"' + (highlights().includes(k) ? ' checked' : '') + '>Show among the highlights</label>' +
      (MACRO[k] ? '<p class="sub">This target follows from your goal and macros.</p>' + (F.settings ? '<button class="btn wide" data-act="n-goal">Change goal or macros</button>' : '') :
        '<h3>Your own target</h3><div class="pair n-own">' + K.box('n-min', 'At least, in ' + u, own ? own.min : plain(t && t.min), {mode: 'decimal', hint: 'None'}) + K.box('n-max', 'At most, in ' + u, own ? own.max : plain(t && t.max), {mode: 'decimal', hint: 'None'}) + '</div><p class="err" id="n-err" role="alert"></p><div class="row">' + (own ? '<button class="btn" data-act="n-unown" data-v="' + k + '">Back to the usual</button>' : '') + '<button class="btn main" data-act="n-own" data-v="' + k + '">Save target</button></div>');
  }
  F.nutrient = (k, days) => { if (k === 'kj') k = 'kcal'; if (!BY[k]) return; P = {span: days || 1}; show({id: 'n-n-' + k, title: nameOf(k), wide: true, html: () => nutrientHtml(k), on: () => { if (canRich(k)) loadRich(k); }}); };
  Object.assign(acts, {
    'n-hi': b => { const k = b.dataset.v, h = highlights(), on = h.includes(k); if (!on && h.length >= 8) { b.checked = false; UI.toast('Eight highlights fit. Take one away first.', false, {act: 'n-choose', t: 'Choose'}); return; } K.run(w => { w('set').prefs.hi = on ? h.filter(x => x !== k) : h.concat([k]); }, on ? 'No longer a highlight' : 'Added to the highlights'); K.swap(); },
    'n-own': b => { const k = b.dataset.v, min = UI.readNum('n-min'), max = UI.readNum('n-max'); if (Number.isNaN(min) || Number.isNaN(max)) return no('Use numbers, such as 30 or 4.5.'); if (min > 0 && max > 0 && min > max) return no('At most must be more than at least.'); if (document.activeElement) document.activeElement.blur(); no(''); K.run(w => { const o = {}; if (min > 0) o.min = min; if (max > 0) o.max = max; w('set').own[k] = o; }, min > 0 || max > 0 ? 'Target saved' : 'No target any more'); K.swap(); },
    'n-unown': b => { K.run(w => { delete w('set').own[b.dataset.v]; }, 'Back to the usual target'); K.swap(); }, 'n-goal': () => F.settings && F.settings()
  });

  // ------------------------------------------------------------ a full table for a panel. v: numbers (null = not known), for example of one portion. The order of a European label first.
  F.facts = v => {
    const need = stats(1).need, get = k => Nutri.val(v, k, Food.netOpt()), unknown = '<span class="no">Not known</span>';
    const line = (n, x, u, k, d) => { const t = (k && need[k]) || {}, full = t.aim || t.min || t.max, y = k && Nutri.WITH[k] ? Nutri.counted(v, k) : x; return '<tr' + (d ? ' class="n-in' + d + '"' : '') + '><th scope="row">' + esc(n) + '</th><td>' + (x === null ? unknown : Nutri.fmt(x, u) + ' ' + u) + '</td><td>' + (full && y !== null ? pc(y / full) : '') + '</td></tr>'; };
    const L = [['fat', 'Fat'], ['sat', 'Saturated', 1], ['mono', 'Monounsaturated', 1], ['pufa', 'Polyunsaturated', 1], ['carb', 'Carbs, with fibre'], ['sugar', 'Sugars', 1], ['poly', 'Sugar alcohols', 1], ['starch', 'Starch', 1], ['fib', 'Fibre'], ['prot', 'Protein']], always = ['fat', 'sat', 'carb', 'sugar', 'fib', 'prot'], done = L.map(x => x[0]).concat(['kcal', 'net']), na = get('na');
    const main = '<tr><th scope="row">Energy</th><td>' + (v[0] === null ? unknown : Math.round(v[0]).toLocaleString('en') + ' kcal<small>' + Math.round(v[0] * 4.184).toLocaleString('en') + ' kJ</small>') + '</td><td>' + (v[0] !== null ? pc(v[0] / stats(1).kcal) : '') + '</td></tr>' + L.filter(x => always.includes(x[0]) || get(x[0]) !== null).map(x => line(x[1], get(x[0]), 'g', x[0], x[2])).join('') +
      '<tr><th scope="row">Salt</th><td>' + (na === null ? unknown : Nutri.fmt(na * 2.5 / 1000) + ' g') + '</td><td>' + (na !== null && need.na && (need.na.max || need.na.min) ? pc(na / (need.na.max || need.na.min)) : '') + '</td></tr>';
    const rest = Nutri.PARTS.map(g => [g, ALL.filter(k => BY[k].g === g && !done.includes(k) && get(k) !== null)]).filter(x => x[1].length), miss = ALL.filter(k => !done.includes(k) && !BY[k].in && get(k) === null);
    return '<table class="n-facts"><thead><tr><th scope="col">Nutrient</th><th scope="col">Amount</th><th scope="col">Of your day</th></tr></thead><tbody>' + main + '</tbody>' + (S.facts ? rest.map(x => '<tbody><tr class="n-fh"><th colspan="3" scope="rowgroup">' + x[0] + '</th></tr>' + x[1].map(k => line(BY[k].n, get(k), BY[k].u, k, BY[k].in)).join('') + '</tbody>').join('') : '') + '</table>' +
      (rest.length ? '<button class="btn wide" data-act="n-facts" aria-expanded="' + S.facts + '">' + (S.facts ? 'Show less' : 'Show ' + rest.reduce((a, x) => a + x[1].length, 0) + ' more') + '</button>' : '') + ((S.facts || !rest.length) && miss.length ? '<p class="n-note">Not known: ' + esc(miss.map(low).join(', ')) + '.</p>' : '');
  };
  acts['n-facts'] = () => { S.facts = !S.facts; if (K.depth) K.swap(); else UI.draw(); };

  // ------------------------------------------------------------ what to eat for what is short
  const GROUPS = [['', 'All foods'], ['veg', 'Vegetables'], ['fruit', 'Fruit'], ['nut', 'Beans and nuts'], ['grain', 'Grains'], ['milk', 'Dairy and eggs'], ['fish', 'Fish'], ['meat', 'Meat'], ['own', 'Your own']], DIET = [['veg', 'Vegetarian'], ['vegan', 'Vegan'], ['fish', 'No fish'], ['nut', 'No nuts'], ['milk', 'No dairy'], ['pork', 'No pork']];
  const I = {keys: [], per: 'best', c: '', all: false, list: null, busy: false, bad: false, seq: 0};
  const able = s => ALL.filter(k => s.need[k] && s.need[k].min > 0 && !['kcal', 'carb', 'net', 'fat', 'na', 'water', 'fl', 'cr'].includes(k));
  const ownList = () => { const f = Food.foods(), out = []; [f.f, f.r].forEach(o => Object.entries(o).forEach(([id, x]) => { if (!x.gone) out.push({id, n: Food.nameOf(id), c: x.c || '', p: Food.units(id).filter(q => !['g', 'ml', 'whole recipe'].includes(q[0])).map(q => q[0] + '=' + q[1]).join(';'), v: Nutri.pack(Food.vec(id)), own: 1}); })); return out; };
  // o.keys: which nutrients. Gives back foods with k: kcal and x: the amounts, both per 100 g; g: a sensible portion, pn: its name.
  function find(o) {
    const s = stats([today()]), d = s.t.v, l = o.keys.map(k => { const min = (s.need[k] || {}).min || 0, w = Nutri.WITH[k]; return {i: AT[k], j: w ? AT[w] : -1, min: min, gap: Math.max(0, min - (Nutri.counted(d, k, s.opt) || 0)) || min}; });
    // Nothing that would take the day over the most that is safe.
    const lim = Object.entries(s.need).filter(([k, t]) => t.max > 0 && AT[k] !== undefined && !MACRO[k] && !['sat', 'chol', 'adds', 'trans'].includes(k)).map(([k, t]) => [AT[k], Math.max(t.max - d[AT[k]], t.max * .15)]);
    return K.ask({do: 'ideas', l, per: o.per, no: o.no || {}, c: o.c || '', left: Math.max(0, s.kcal - d[0]), lim: o.per === 'best' ? lim : [], own: ownList(), limit: o.limit || 30}).then(r => (r || []).map(x => { x.ks = o.keys; return x; }));
  }
  function look2() {
    const n = ++I.seq; I.bad = false; if (!I.keys.length) { I.list = []; I.busy = false; return; } I.busy = true;
    find({keys: I.keys, per: I.per, c: I.c, no: prefs().diet || {}, limit: 30}).then(l => { if (n === I.seq) { I.list = l; I.busy = false; } }, () => { if (n === I.seq) { I.bad = true; I.busy = false; } }).then(() => { const p = K.top(); if (n === I.seq && p && p.id === 'n-ideas' && UI.panel) K.swap(); });
  }
  const named = x => x.pn && !/^[\d.]* ?g$/.test(x.pn), portionOf = x => (named(x) ? {a: 1, u: x.pn, w: x.g} : {a: Math.round(x.g), u: 'g', w: 1}), sayPortion = x => (named(x) ? x.pn + ', ' : '') + Nutri.fmt(x.g < 10 ? x.g : Math.round(x.g)) + ' g';
  function idea(s, x, i) {
    const f = x.g / 100, best = I.per === 'best', per = best ? f : I.per === 'kcal' ? 100 / Math.max(1, x.k) : 1, many = I.keys.length > 1;
    const c = x.x.map((v, j) => ({k: x.ks[j], v: v * per, t: (s.need[x.ks[j]] || {}).min || 1})).sort((a, b) => b.v / b.t - a.v / a.t).slice(0, 4).filter(q => q.v / q.t >= .01);
    return '<div class="n-idea" data-k="' + esc(x.id) + '"><button class="n-go" data-act="n-open1" data-i="' + i + '"><b>' + esc(x.sn) + '</b><small>' + esc(best ? sayPortion(x) + ' · ' + energy(x.k * f) + ' ' + eu() : I.per === 'kcal' ? 'Per 100 kcal, ' + Nutri.fmt(Math.round(10000 / Math.max(1, x.k))) + ' g' : 'Per 100 g, ' + energy(x.k) + ' ' + eu()) + '</small><span class="n-gets">' + c.map(q => '<span>' + esc(short(q.k)) + ' <b>' + (many || best ? pc(q.v / q.t) : esc(amount(q.v, q.k))) + '</b></span>').join('') + '</span></button><button class="n-add" data-act="n-log" data-i="' + i + '" aria-label="Log ' + esc(sayPortion(x) + ' of ' + x.sn) + '">' + K.ic('plus') + '</button></div>';
  }
  function ideasHtml() {
    const s = stats([today()]), l = able(s).map(k => look(s, k)), sho = l.filter(isShort).sort((a, b) => a.part - b.part), first = s.eaten ? sho.slice(0, 8).map(q => q.k) : HI, set = I.all ? l.map(q => q.k) : [...new Set(I.start.concat(first, I.keys))], diet = prefs().diet || {}, left = Math.round(s.kcal - s.t.v[0]);
    return '<p class="sub">' + (!s.eaten ? 'Nothing logged yet, so everything is still open.' : sho.length ? 'Choose what you want more of. The percentages show how far you are.' : 'Nothing is short. Choose what you want more of.') + '</p>' +
      '<div class="chips n-ch">' + set.map(k => { const q = l.find(x => x.k === k); return q ? '<button data-act="n-key" data-v="' + k + '" data-k="k-' + k + '" aria-pressed="' + I.keys.includes(k) + '">' + esc(brief(k)) + (q.x !== null && s.eaten ? ' <small>' + pc(q.part) + '</small>' : '') + '</button>' : ''; }).join('') + '<button class="n-allk" data-k="k-all" data-act="n-allkeys" aria-expanded="' + I.all + '">' + (I.all ? 'Fewer' : 'More') + '</button></div>' +
      K.seg([['best', 'Best for today'], ['g', 'Per 100 g'], ['kcal', 'Per 100 kcal']], 'n-per', I.per, 'Ranked by') +
      '<div class="n-scroll" data-k="grp" role="group" aria-label="Food group">' + GROUPS.map(g => tog('n-grp', g[0], I.c === g[0], g[1])).join('') + '</div><div class="n-scroll" data-k="diet" role="group" aria-label="Leave out">' + DIET.map(g => tog('n-diet', g[0], diet[g[0]], g[1])).join('') + '</div>' +
      (I.per === 'best' ? '<p class="n-note">' + (left > 0 ? energy(left) + ' ' + eu() + ' left today.' : 'No calories left today, so light foods come first.') + ' The percentages are parts of your daily target.</p>' : '') +
      '<div class="n-ideas' + (I.busy && I.list ? ' n-busy' : '') + '" data-k="list" aria-busy="' + I.busy + '">' + (I.bad ? '<p class="sub">The food list could not be opened. Connect to the internet once, then it stays on this device.</p>' : !I.keys.length ? '<p class="sub">Choose at least one nutrient.</p>' : !I.list ? '<p class="sub n-wait">Looking in the food list…</p>' : I.list.length ? I.list.map((x, i) => idea(s, x, i)).join('') : '<p class="sub">No foods found. Take a filter away.</p>') + '</div>' +
      '<p class="n-note">' + (I.per === 'best' ? 'Foods that would take you over a safe limit are left out. ' : '') + 'For your own foods the filters go by the name. With an allergy, always check the label.</p>';
  }
  F.ideas = key => {
    const s = stats([today()]), can = able(s), sho = can.map(k => look(s, k)).filter(isShort).sort((a, b) => a.part - b.part).map(q => q.k);
    I.keys = key && can.includes(key) ? [key] : (s.eaten && sho.length ? sho : HI.filter(k => can.includes(k))).slice(0, 3); I.start = I.keys.slice(); I.all = false; I.c = ''; I.list = null; I.per = 'best'; look2(); show({id: 'n-ideas', title: 'What to eat', wide: true, html: ideasHtml});
  };
  const again = () => { look2(); K.swap(); }, at = b => I.list && I.list[Number(b.dataset.i)];
  // The food as the list gives it, without what was worked out here.
  const clean = x => { if (x.own) return x.id; const o = Object.assign({}, x); ['x', 'ks', 'g', 'pn', 'k', 'sn'].forEach(q => delete o[q]); return o; };
  Object.assign(acts, {
    'n-key': b => { const k = b.dataset.v; I.keys = I.keys.includes(k) ? I.keys.filter(x => x !== k) : I.keys.concat([k]); again(); }, 'n-allkeys': () => { I.all = !I.all; K.swap(); }, 'n-per': b => { I.per = b.dataset.v; again(); }, 'n-grp': b => { I.c = b.dataset.v; again(); },
    'n-diet': b => { K.run(w => { const p = w('set').prefs, d = p.diet = Object.assign({}, p.diet); if (d[b.dataset.v]) delete d[b.dataset.v]; else d[b.dataset.v] = 1; }); again(); },
    'n-open1': b => { const x = at(b); if (x && F.amount) F.amount(Object.assign({f: clean(x), title: x.sn}, portionOf(x))); },
    'n-log': b => { const x = at(b); if (!x || !F.log) return; const e = portionOf(x); if (F.log([Object.assign({f: clean(x)}, e)], F.groupNow ? F.groupNow() : (Food.groups()[0] || {}).id, 'Logged ' + (e.u === 'g' ? e.a + ' g' : e.u) + ' of ' + x.sn) === false) return; Motion.buzz(10); if (K.top() && K.top().id === 'n-ideas') again(); }
  });
})();

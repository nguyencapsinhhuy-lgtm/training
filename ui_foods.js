'use strict';
// Your own foods, recipes and meals, and getting recipes in from a link or from text.
(() => {
  const FoodUI = window.FoodUI = window.FoodUI || {}, {esc, $, acts} = UI, ic = Kit.ic, AT = Nutri.AT;
  const show = p => (Kit.top() ? Kit.push(p) : Kit.open(p)), docs = () => Food.foods(), top = id => { const p = Kit.top(); return p && p.id === id ? p.s : null; };
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), first = s => String(s).split(/[,(]/)[0].trim() || String(s), low = s => String(s).toLowerCase();
  const kj = () => !!Food.prefs().kj, E = x => Math.round((x || 0) * (kj() ? 4.184 : 1)).toLocaleString('en'), eu = () => (kj() ? 'kJ' : 'kcal');
  const nice = a => String(Math.round(a * (Math.abs(a) < 10 ? 100 : 10)) / (Math.abs(a) < 10 ? 100 : 10)), g0 = g => (g < 10 ? nice(g) : Math.round(g).toLocaleString('en'));
  const plain = u => u === 'g' || u === 'ml', gof = x => (Number.isNaN(x.a) ? 0 : x.a) * x.w, amt = e => (plain(e.u) ? nice(e.a) + ' ' + e.u : (FoodUI.portion ? FoodUI.portion(e.a, e.u) : nice(e.a) + ' ' + e.u) + ' · ' + g0(e.a * e.w) + ' g');
  const kcalOf = e => (Food.vec(e.f)[0] || 0) * gof(e) / 100, sum = l => { const t = Nutri.blank(); l.forEach(e => Nutri.add(t, e.vec || Food.vec(e.f), gof(e))); return t; };
  const groupName = g => (Food.set().groups[g] || {n: 'Other'}).n, now = () => FoodUI.groupNow(), where = g => low(groupName(g)) + (FoodUI.day === Food.today() ? '' : ', ' + Kit.dayName(FoodUI.day).replace(/^(Yesterday|Tomorrow)$/, low));
  const usualOf = i => { const e = Food.lastUse(i); if (e && e.a > 0) return {f: i, a: e.a, u: e.u, w: e.w}; const u = Food.units(i)[0] || ['g', 1]; return {f: i, a: plain(u[0]) ? 100 : 1, u: u[0], w: u[1]}; };
  const err = (id, t) => { const e = $(id); if (e) { e.textContent = t; e.scrollIntoView({block: 'nearest'}); } };
  const macros = (v, k) => '<div class="d-three">' + [['t1', 'Protein', 'prot'], ['t2', 'Carbs', 'carb'], ['t3', 'Fat', 'fat']].map(x => { const n = v[AT[x[2]]]; return '<span class="' + x[0] + '"><i></i><b class="num">' + (n === null || n === undefined ? '–' : n * k >= 10 ? Math.round(n * k) : Math.round(n * k * 10) / 10) + '<small> g</small></b>' + x[1] + '</span>'; }).join('') + '</div>';
  // What was typed is not thrown away when a panel closes by accident.
  let draft = null; const lost = (what, again) => { draft = again; setTimeout(() => UI.toast(what + ' is not saved.', false, {act: 'f-again', t: 'Continue'}), 0); };
  acts['f-again'] = () => { const d = draft; draft = null; UI.toast(''); if (d) d(); };

  // ------------------------------------------------------------ the part Foods
  let q = '', more = {};
  const has = (n, ws) => { const t = ' ' + Words.fold(n); return ws.every(w => t.includes(' ' + w) || (w.length > 3 && t.includes(w))); };
  const line = (k, n, sub, kc, act, star) => '<li data-k="r' + esc(k) + '"><button class="d-hit" data-act="' + act + '" data-v="' + esc(k) + '"><span class="d-n"><b>' + (star ? ic('star', 'd-star') : '') + esc(n) + '</b><small>' + esc(sub) + '</small></span><span class="d-kc num">' + (kc === null ? '' : E(kc)) + '</span></button><button class="d-plus" data-act="f-log" data-v="' + esc(k) + '" aria-label="Add ' + esc(n) + ' to ' + esc(low(groupName(now()))) + '">' + ic('plus') + '</button></li>';
  const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function sections() {
    const D = docs(), S = Food.set(), byName = (a, b) => (Words.fold(a[1].n) < Words.fold(b[1].n) ? -1 : 1), alive = o => Object.entries(o).filter(x => !x[1].gone).sort(byName);
    const food = i => { const x = Food.food(i), u = usualOf(i); return [i, x.n + (x.b ? ', ' + x.b : ''), amt(u), kcalOf(u)]; }, seen = {}, recent = [];
    for (let k = 0, d = Food.shift(Food.today(), 1); k < 60 && recent.length < 40; k++, d = Food.shift(d, -1)) Food.entries(d).reverse().forEach(e => { if (e.y === 'f' && !seen[e.f] && Food.food(e.f) && !Food.food(e.f).gone) { seen[e.f] = 1; recent.push(e.f); } });
    const reps = Object.entries(S.rep).filter(([, r]) => r.on !== false && Food.food(r.f));
    return [
      ['r', 'My recipes', alive(D.r).map(([i, r]) => { const w = Food.fullWeight(r) / (r.serv || 1); return [i, r.n, plural(r.serv || 1, 'serving') + ' · ' + plural(Object.keys(r.ing || {}).length, 'ingredient'), (Food.vec(i)[0] || 0) * w / 100, 'f-recipe']; }), 'Put a recipe in once, then log a serving with one tap.', ['f-newr', 'New recipe']],
      ['m', 'My meals', alive(D.m).map(([i, m]) => { const l = Object.values(m.i || {}).filter(e => Food.food(e.f)); return ['M' + i, m.n, l.sort((a, b) => a.o - b.o).map(e => first(Food.food(e.f).n)).join(', '), l.reduce((a, e) => a + kcalOf(e), 0), 'f-meal']; }), 'Foods you eat together, such as your usual breakfast.', ['f-newm', 'New meal']],
      ['f', 'My foods', alive(D.f).filter(x => x[0].charAt(0) === 'O').map(([i]) => food(i).concat('f-edit')), 'For what the lists do not have. You can also scan the label of a pack.', ['f-newf', 'New food']],
      ['s', 'Favourites', Object.keys(S.favs).filter(i => Food.food(i) && !Food.food(i).gone).map(i => food(i).concat('f-amount')).sort((a, b) => (a[1] < b[1] ? -1 : 1)), 'Open a food and tap the star to keep it here.'],
      ['p', 'Repeating foods', reps.map(([, r]) => [r.f, Food.food(r.f).n, amt(r) + ' · ' + ((r.days || []).length === 7 ? 'every day' : [1, 2, 3, 4, 5, 6, 0].filter(d => (r.days || []).includes(d)).map(d => DN[d]).join(', ')), kcalOf(r), 'd-reps']), 'Something you take every day can go into the diary by itself: open a food and choose Repeat.'],
      ['u', 'Recently used', recent.map(i => food(i).concat('f-amount')), 'What you log shows up here.']
    ];
  }
  function lists() {
    const ws = Words.fold(q).split(/[^a-z0-9]+/).filter(Boolean), en = q.trim() && Words.english(q), alt = en ? Words.fold(en).split(/[^a-z0-9]+/).filter(Boolean) : null, on = ws.length > 0; let n = 0;
    const html = sections().map(([k, t, l, none, add]) => {
      const m = on ? l.filter(x => has(x[1], ws) || (alt && has(x[1], alt))) : l, lim = on ? 12 : more[k] ? 999 : k === 'u' ? 8 : 5; if (on && !m.length) return ''; n += m.length;
      return '<section class="card f-sec" data-k="s' + k + '"><header><h2>' + t + '</h2>' + (l.length > lim && !on ? '<button class="link" data-act="f-more" data-v="' + k + '">All ' + l.length + '</button>' : more[k] && l.length > 5 && !on ? '<button class="link" data-act="f-more" data-v="' + k + '">Fewer</button>' : '') + '</header>' +
        (m.length ? '<ul class="d-hits">' + m.slice(0, lim).map(x => line(x[0], x[1], x[2], x[3], x[4], k !== 's' && Food.set().favs[x[0]])).join('') + '</ul>' : '<p class="f-none">' + none + '</p>' + (add ? '<button class="btn wide" data-act="' + add[0] + '">' + ic('plus') + add[1] + '</button>' : '')) + '</section>';
    }).join('');
    return on && !n ? '<section class="card f-sec" data-k="none"><p class="f-none">Nothing of your own is called “' + esc(q.trim()) + '”.</p><button class="btn wide" data-act="f-find">' + ic('search') + 'Search all foods</button><button class="btn wide" data-act="f-newf">' + ic('plus') + 'New food</button></section>' : html;
  }
  FoodUI.foodsPart = () => '<div class="f-page"><div class="d-q f-q">' + ic('search') + '<input id="f-q" type="text" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Search your foods and recipes" aria-label="Search your foods and recipes" value="' + esc(q) + '"><button data-act="f-clear" aria-label="Clear"' + (q ? '' : ' hidden') + '>' + ic('close') + '</button></div>' +
    '<div class="d-tiles f-tiles" data-k="tiles">' + [['text', 'f-newr', 'New recipe'], ['link', 'f-import', 'From a link'], ['edit', 'f-newf', 'New food'], ['bowl', 'f-newm', 'New meal']].map(x => '<button data-act="' + x[1] + '">' + ic(x[0]) + '<span>' + x[2] + '</span></button>').join('') + '</div>' +
    '<div class="f-secs" data-k="secs">' + lists() + '</div><button class="d-same f-cred" data-act="f-credits" data-k="cred">' + ic('info') + '<span><b>Lists and credits</b><small>Where the numbers come from</small></span></button></div>';
  Kit.typing('f-q', v => { q = v; UI.draw(); });
  const CREDITS = [
    ['Basic foods', [['United States', 'USDA FoodData Central, U.S. Department of Agriculture. Public domain.', 'https://fdc.nal.usda.gov'], ['Germany', 'Bundeslebensmittelschlüssel (BLS) 4.0, Max Rubner-Institut, 2025. CC BY 4.0. doi 10.25826/Data20251217-134202-0', 'https://doi.org/10.25826/Data20251217-134202-0'], ['France', 'Anses, 2025. Ciqual table of the nutritional composition of foods. Open Licence. doi 10.5281/zenodo.17550133', 'https://doi.org/10.5281/zenodo.17550133'], ['United Kingdom', 'McCance and Widdowson’s Composition of Foods Integrated Dataset (CoFID), 2021. Open Government Licence v3.0.', 'https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid'], ['Switzerland', 'Swiss Food Composition Database v7.1, Federal Food Safety and Veterinary Office (FSVO).', 'https://naehrwertdaten.ch'], ['Norway', 'Matvaretabellen, Norwegian Food Safety Authority. CC BY 4.0.', 'https://www.matvaretabellen.no'], ['Sweden', 'Swedish Food Agency food database. CC BY 4.0.', 'https://www.livsmedelsverket.se']]],
    ['Products in shops', [['Open Food Facts', 'Made by volunteers: the Open Food Facts contributors. Open Database Licence (ODbL).', 'https://world.openfoodfacts.org']]],
    ['Vietnamese and Belgian dishes', [['Worked out for this app', 'Added up from typical home recipes. They are estimates: your own bowl can differ.', '']]]];
  function credits() {
    show({id: 'f-cred', wide: true, title: 'Lists and credits', html: () => '<p class="sub">The numbers come from public food tables and from people who share them. Names were shortened, portions added and units made the same. A dash means a value was not measured.</p>' +
      CREDITS.map(([t, l]) => '<h3 class="f-h">' + t + '</h3><ul class="f-credit">' + l.map(x => '<li><b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + '</span>' + (x[2] ? '<a class="link" href="' + esc(x[2]) + '" target="_blank" rel="noopener noreferrer">' + esc(x[2].replace(/^https:\/\/(www\.)?/, '').split('/')[0]) + '</a>' : '') + '</li>').join('') + '</ul>').join('')});
  }
  const itemsOf = k => { if (k.charAt(0) === 'M') { const m = docs().m[k.slice(1)]; return m ? mealItems(m) : []; } return [usualOf(k)]; }, mealItems = m => Object.values(m.i || {}).filter(e => Food.food(e.f)).sort((a, b) => a.o - b.o).map(e => ({f: e.f, a: e.a, u: e.u, w: e.w}));
  function logNow(k, b) {
    const l = itemsOf(k), g = now(), n = k.charAt(0) === 'M' ? docs().m[k.slice(1)].n : first(Food.food(k).n); if (!l.length) return UI.toast('This meal has no foods yet.');
    if (FoodUI.log(l, g, 'Added ' + n + ' to ' + where(g))) { Motion.buzz(8); if (b) Motion.pop(b); }
  }

  // ------------------------------------------------------------ a food of your own
  const EU = [['fat', 'Fat', 'g'], ['sat', 'of which saturated', 'g', 1], ['carb', 'Carbs, with fibre', 'g'], ['sugar', 'of which sugars', 'g', 1], ['fib', 'Fibre', 'g'], ['prot', 'Protein', 'g'], ['salt', 'Salt', 'g']], INEU = {kcal: 1, na: 1}; EU.forEach(x => { INEU[x[0]] = 1; });
  const num = t => { t = String(t).trim(); return t === '' ? null : Parse.number(t); };
  // s.v: numbers per 100, s.t: what stands in the boxes
  const per = s => (s.by === 'por' ? (s.ports[0] && s.ports[0].g > 0 ? s.ports[0].g : 100) / 100 : 1), short = x => String(Number(Number(x).toPrecision(4)));
  const texts = s => { s.t = {}; Object.keys(s.v).forEach(k => { if (s.v[k] !== null && !Number.isNaN(s.v[k])) s.t[k] = k === 'kcal' ? String(Math.round(s.v[k] * per(s) * 10) / 10) : short(s.v[k] * per(s)); }); };
  function read(s, k, t) { s.t[k] = t; let x = num(t); if (k === 'kcal') { const m = /^\s*([\d.,]+)\s*kj\s*$/i.exec(t); if (m) x = Parse.number(m[1]) / 4.184; } s.v[k] = x === null ? null : x / per(s); }
  const made = v => 4 * (v.prot || 0) + 4 * (v.carb || 0) + 9 * (v.fat || 0) - 2 * (v.fib || 0) + 7 * (v.alc || 0), some = v => v.prot > 0 || v.carb > 0 || v.fat > 0;
  function hint(s) {
    const v = s.v, bad = Object.keys(s.t).find(k => Number.isNaN(s.v[k])); if (bad) return ['', 'Type a number, such as 12.5'];
    if ((v.fat || 0) + (v.carb || 0) + (v.prot || 0) > 102) return ['', 'Fat, carbs and protein come to more than 100 g in 100 g.']; if (v.sat > v.fat + .05) return ['', 'Saturated fat is more than all fat.']; if (v.sugar > v.carb + .05) return ['', 'Sugars are more than all carbs.']; if (v.fib > (v.carb || 0) + .05) return ['', 'Fibre is more than all carbs. Many labels leave it out of the carbs: add it there.'];
    if (!some(v)) return null; const m = made(v), k = per(s); if (v.kcal === null || v.kcal === undefined) return ['use', 'Fat, carbs and protein make about ' + Math.round(m * k) + ' kcal.'];
    return Math.abs(m - v.kcal) > Math.max(25, v.kcal * .18) + 2.4 * (v.poly || 0) ? ['use', 'Fat, carbs and protein make about ' + Math.round(m * k) + ' kcal. Is ' + Math.round(v.kcal * k) + ' right?'] : ['ok', 'Energy fits the fat, carbs and protein.'];
  }
  const valueRow = (s, k, n, u, sub) => '<label class="f-v' + (sub ? ' of' + sub : '') + '" data-k="v' + k + '"><span>' + esc(n) + '</span><input class="field" id="f-v-' + k + '" data-f="v" data-v="' + k + '" inputmode="' + (k === 'kcal' ? 'text' : 'decimal') + '" autocomplete="off" value="' + esc(s.t[k] === undefined ? '' : s.t[k]) + '"><em>' + esc(u) + '</em></label>';
  function formHtml(s) {
    const h = hint(s), used = s.id && Food.lastUse(s.id), other = Nutri.PARTS.map(p => [p, Nutri.LIST.filter(x => x.g === p && !INEU[x.k])]);
    return (s.copy ? '<p class="explain">You change a copy of your own. The food in the list stays as it is.</p>' : used ? '<p class="explain">Days on which you ate this change along with it.</p>' : '') +
      '<div data-k="names">' + Kit.box('f-n', 'Name', s.n, {hint: 'Such as grandma’s granola'}) + '<div class="pair">' + Kit.box('f-b', 'Brand', s.b, {hint: 'Optional'}) + Kit.box('f-c', 'Barcode', s.code, {mode: 'numeric', hint: 'Optional'}) + '</div></div>' +
      '<h3 class="f-h" data-k="h1">Nutrition</h3><div data-k="by">' + Kit.seg([['100', 'Per 100 g'], ['ml', 'Per 100 ml'], ['por', 'Per portion']], 'f-by', s.by, 'Values are') + '</div>' +
      (s.by === 'por' ? '<label class="f-v f-pw" data-k="pw"><span>One portion weighs</span><input class="field" id="f-pg-0" data-f="pg" data-v="0" inputmode="decimal" autocomplete="off" value="' + (s.ports[0] && s.ports[0].g ? nice(s.ports[0].g) : '') + '"><em>g</em></label>' : '') +
      '<div class="f-vals" data-k="vals">' + valueRow(s, 'kcal', 'Energy', 'kcal') + EU.map(x => valueRow(s, x[0], x[1], x[2], x[3])).join('') + '</div>' +
      '<div class="f-fit' + (h && h[0] === 'ok' ? ' ok' : '') + '" data-k="fit" aria-live="polite">' + (h ? (h[0] === 'ok' ? ic('check') : ic('info')) + '<span>' + esc(h[1]) + '</span>' + (h[0] === 'use' ? '<button class="link" data-act="f-use">Use it</button>' : '') : '') + '</div>' +
      '<h3 class="f-h" data-k="h2">Portions</h3><div class="f-ports" data-k="ports">' + s.ports.map((p, i) => '<div class="f-port" data-k="p' + p.k + '"><input class="field" data-f="pn" data-v="' + i + '" id="f-pn-' + i + '" autocomplete="off" aria-label="Name of the portion" placeholder="slice, bowl, pack" value="' + esc(p.n) + '"><input class="field num" data-f="pg" data-v="' + i + '" id="f-pw-' + i + '" inputmode="decimal" autocomplete="off" aria-label="Grams of the portion" placeholder="0" value="' + (p.g ? nice(p.g) : '') + '"><em>g</em><button class="sq" data-act="f-pdel" data-v="' + i + '" aria-label="Remove this portion">' + ic('close') + '</button></div>').join('') + '<button class="btn wide" data-act="f-padd" data-k="add">' + ic('plus') + 'Add a portion</button></div>' +
      '<h3 class="f-h" data-k="h3">Everything else</h3><p class="sub" data-k="h3s">Only what the label says. Leave the rest empty: empty means not known.</p><div class="f-parts" data-k="parts">' + other.map(([p, l]) => { const n = l.filter(x => s.v[x.k] !== null && s.v[x.k] !== undefined).length; return '<div data-k="o' + p + '"><button class="f-part" data-act="f-part" data-v="' + p + '" aria-expanded="' + !!s.open[p] + '"><span>' + p + '</span><small>' + (n ? n + ' filled in' : '') + '</small>' + ic('down') + '</button>' + (s.open[p] ? l.map(x => valueRow(s, x.k, x.n, x.u, x.in)).join('') : '') + '</div>'; }).join('') + '</div>' +
      (s.id && !s.copy ? '<div class="d-menu" data-k="menu"><button data-act="f-fkill" class="bad">' + ic('trash') + '<span>Delete this food<small>Days on which you ate it stay as they are</small></span></button></div>' : '') +
      '<div class="d-go" data-k="go"><p class="err" id="f-err" role="alert"></p><button class="btn main wide" data-act="f-fsave">Save</button></div>';
  }
  function form(s) { show({id: 'f-food', wide: true, s: s, title: s.id && !s.copy ? 'Edit food' : s.copy ? 'Your own copy' : 'New food', html: () => formHtml(s), focus: s.n ? '' : 'f-n', off: () => { if (s.dirty && !s.done) lost(s.n.trim() ? '“' + s.n.trim() + '”' : 'The new food', () => form(s)); }}); }
  let seq = 0; const port = (n, g) => ({n: n, g: g, k: ++seq});
  FoodUI.newFood = o => {
    o = o || {}; const s = {id: '', n: o.name || '', b: o.brand || '', code: String(o.code || '').replace(/\D/g, '').replace(/^0+/, ''), c: '', by: o.ml ? 'ml' : '100', v: {}, t: {}, ports: o.portion > 0 ? [port('portion', Number(o.portion))] : [], open: {}, on: o.on, dirty: !!(o.values && Object.keys(o.values).length)};
    Object.entries(o.values || {}).forEach(([k, x]) => { if (x === null || x === undefined || x === '' || Number.isNaN(Number(x))) return; if (k === 'na') s.v.salt = x * 2.5 / 1000; else if (k === 'salt' || AT[k] !== undefined) s.v[k] = Number(x); }); texts(s); form(s);
  };
  FoodUI.editFood = (id, o) => {
    if (Food.isRecipe(id)) return FoodUI.recipe(id); const x = Food.food(id); if (!x) return UI.toast('This food is gone.'); const v = Food.vec(id), s = {id: id, copy: id.charAt(0) !== 'O', n: x.n, b: x.b || '', code: x.code || '', c: x.c || '', by: /drink/.test(x.c || '') ? 'ml' : '100', v: {}, t: {}, ports: String(x.p || '').split(';').filter(Boolean).map(p => { const i = p.lastIndexOf('='); return port(p.slice(0, i).replace(/^1 (?=\D)/, ''), Number(p.slice(i + 1))); }), open: {}, on: o && o.on};
    Nutri.LIST.forEach(y => { if (v[y.i] !== null) s.v[y.k] = v[y.i]; }); if (s.v.na !== undefined) { s.v.salt = s.v.na * 2.5 / 1000; delete s.v.na; } texts(s); form(s);
  };
  function saveFood() {
    const s = top('f-food'); if (!s) return; if (!s.n.trim()) { err('f-err', 'Give it a name.'); $('f-n').focus(); return; }
    if (Object.keys(s.v).some(k => Number.isNaN(s.v[k]) || s.v[k] < 0)) return err('f-err', 'One of the values is not a number.'); if (s.by === 'por' && !(s.ports[0] && s.ports[0].g > 0)) { err('f-err', 'Fill in what one portion weighs.'); $('f-pg-0').focus(); return; }
    const v = Object.assign({}, s.v); if (v.kcal === null || v.kcal === undefined) { if (!some(v) && !(v.alc > 0)) { err('f-err', 'Fill in at least the energy.'); $('f-v-kcal').focus(); return; } v.kcal = Math.round(made(v)); }
    if (v.kcal > 905) return err('f-err', 'That is more energy than pure fat has. Is it per 100 ' + (s.by === 'ml' ? 'ml' : 'g') + '?');
    if (v.salt !== null && v.salt !== undefined) v.na = v.salt * 400; delete v.salt; const a = new Array(Nutri.N).fill(null); Object.keys(v).forEach(k => { if (AT[k] !== undefined && v[k] !== null) a[AT[k]] = v[k]; });
    const isNew = !s.id || s.copy, id = isNew ? Food.id('O') : s.id, x = {n: s.n.trim(), b: s.b.trim(), c: s.by === 'ml' ? s.c && /drink/.test(s.c) ? s.c : 'drink' : /drink/.test(s.c) && s.by === '100' ? '' : s.c, p: s.ports.filter(p => p.g > 0).map(p => (p.n.trim().replace(/[=;]/g, ' ') || 'portion') + '=' + p.g).join(';'), v: Nutri.pack(a), s: 'O'}, code = s.code.replace(/\D/g, '').replace(/^0+/, ''); if (code) x.code = code;
    s.done = true; Kit.run(w => { w('foods').f[id] = x; }, ''); const on = s.on; Kit.pop(); if (on) on(id); else UI.toast(isNew ? '“' + x.n + '” is saved under My foods.' : '“' + x.n + '” is changed.');
  }

  // ------------------------------------------------------------ recipes and meals: one editor
  // s: {kind: 'R' or 'M', id, r: {n, serv, cooked, note, url}, l: [{k, f, a, t, u, w}], dirty, sort, by}
  const editing = () => top('f-edit'), dirty = s => { s.dirty = true; }, rowOf = e => ({k: e.k || Food.id('i'), f: e.f, a: e.a, t: nice(e.a), u: e.u, w: e.w});
  const raw = s => s.l.reduce((a, x) => a + gof(x), 0);
  function totals(s) {
    const t = sum(s.l), g = raw(s), full = s.r.cooked > 0 ? s.r.cooked : g, by = s.kind === 'M' ? 'all' : s.by, k = by === 'all' ? 1 : by === '100' ? (full ? 100 / full : 0) : 1 / (s.r.serv || 1);
    return '<div class="d-hero f-hero" data-k="hero"><span class="d-big"><b class="num">' + E(t.v[0] * k) + '</b> ' + eu() + '</span>' + macros(t.v, k) + '</div>' + (s.kind === 'M' ? '' : Kit.seg([['serv', 'Per serving'], ['100', 'Per 100 g'], ['all', 'All of it']], 'f-eby', s.by, 'Show'));
  }
  const ingRow = (s, x, i) => {
    const f = Food.food(x.f) || {n: 'A food that is gone'}, bad = Number.isNaN(x.a);
    return '<li data-k="i' + x.k + '"><button class="f-in" data-act="f-iamt" data-v="' + x.k + '"><b>' + esc(f.n) + '</b><small class="num">' + (plain(x.u) ? '' : g0(gof(x)) + ' g · ') + E(kcalOf(x)) + ' ' + eu() + '</small></button>' + (s.sort ?
      '<button class="sq" data-act="f-iup" data-v="' + x.k + '" aria-label="Move up"' + (i ? '' : ' disabled') + '>' + ic('up') + '</button><button class="sq" data-act="f-idown" data-v="' + x.k + '" aria-label="Move down"' + (i < s.l.length - 1 ? '' : ' disabled') + '>' + ic('down') + '</button><button class="sq f-del" data-act="f-idel" data-v="' + x.k + '" aria-label="Remove ' + esc(f.n) + '">' + ic('trash') + '</button>' :
      '<label class="f-am"><input class="field num" id="f-a-' + x.k + '" data-f="a" data-v="' + x.k + '" inputmode="decimal" autocomplete="off" aria-label="Amount of ' + esc(f.n) + ' in ' + esc(x.u) + '"' + (bad ? ' aria-invalid="true"' : '') + ' value="' + esc(x.t) + '"><em>' + esc(x.u.replace(/^tablespoons?\b/, 'tbsp').replace(/^teaspoons?\b/, 'tsp')) + '</em></label>') + '</li>';
  };
  function editHtml(s) {
    const R = s.kind === 'R', g = raw(s), used = s.id && R && Food.lastUse(s.id), url = /^https?:\/\//i.test(s.r.url || '') ? s.r.url : '';
    return '<label class="lab f-name" data-k="name" for="f-en">Name<input class="field" id="f-en" autocomplete="off" placeholder="' + (R ? 'Such as spaghetti bolognese' : 'Such as my usual breakfast') + '" value="' + esc(s.r.n) + '"></label>' + (s.l.length ? totals(s) : '') +
      (R ? '<div class="f-serv" data-k="serv"><span id="f-sl">Servings</span><div class="step"><button data-act="f-serv" data-v="-1" aria-label="Fewer servings">−</button><input id="f-s" inputmode="decimal" autocomplete="off" aria-labelledby="f-sl" value="' + esc(s.r.st === undefined ? s.r.serv : s.r.st) + '"><button data-act="f-serv" data-v="1" aria-label="More servings">+</button></div></div>' : '') +
      '<div class="f-hd" data-k="ih"><h3>' + (R ? 'Ingredients' : 'Foods') + '</h3>' + (s.l.length ? '<button class="link" data-act="f-sort">' + (s.sort ? 'Done' : 'Arrange') + '</button>' : '') + '</div>' +
      (s.l.length ? '<ul class="f-ings" data-k="ings">' + s.l.map((x, i) => ingRow(s, x, i)).join('') + '</ul>' : '<p class="f-none" data-k="none">' + (R ? 'Add what goes in. Raw weights are best.' : 'Add the foods you eat together.') + '</p>') +
      '<div class="row f-adds" data-k="adds"><button class="btn" data-act="f-iadd">' + ic('plus') + (R ? 'Add ingredient' : 'Add food') + '</button><button class="btn" data-act="f-itext">' + ic('text') + 'From text</button></div>' +
      (R ? (s.l.length ? '<label class="f-v f-cook" data-k="cook"><span>Weight when cooked<small>' + (g ? 'Raw it is ' + g0(g) + ' g. Weigh the pot if you log by weight.' : 'Optional') + '</small></span><input class="field" id="f-w" inputmode="decimal" autocomplete="off" value="' + (s.r.cooked || '') + '"><em>g</em></label>' : '') +
        '<label class="lab" data-k="note" for="f-note">Notes<textarea class="field d-ta" id="f-note" data-keep rows="3" placeholder="Steps, oven time, what to change next time">' + esc(s.r.note || '') + '</textarea></label>' + (url ? '<a class="link f-url" data-k="url" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + ic('link') + 'Open the recipe on ' + esc(host(url)) + '</a>' : '') : '') +
      (s.id ? '<div class="d-menu" data-k="menu">' + (FoodUI.facts && s.l.length ? '<button data-act="f-facts">' + ic('info') + '<span>Nutrition facts</span></button>' : '') + (R ? '<button data-act="f-split">' + ic('bowl') + '<span>Log a serving as separate foods</span></button>' : '') + '<button data-act="f-dup">' + ic('copy') + '<span>Duplicate</span></button><button data-act="f-ekill" class="bad">' + ic('trash') + '<span>Delete' + (used ? '<small>Days on which you ate it stay as they are</small>' : '') + '</span></button></div>' : '') +
      (R || !s.id ? '' : '<div class="d-meals" data-k="meals" role="group" aria-label="Meal">' + mealChips(s.g) + '</div>') +
      '<div class="d-go" data-k="go"><p class="err" id="f-err" role="alert"></p>' + (s.dirty && used ? '<p class="f-cap">Days on which you ate it change too.</p>' : '') + '<button class="btn main wide" data-act="' + (s.dirty || !s.id ? 'f-esave' : 'f-elog') + '">' + (s.dirty || !s.id ? 'Save ' + (R ? 'recipe' : 'meal') : R ? 'Add to diary' : 'Add to ' + esc(low(groupName(s.g)))) + '</button></div>';
  }
  const mealChips = g => Food.groups().map(x => '<button data-act="f-g" data-v="' + x.id + '" aria-pressed="' + (x.id === g) + '">' + esc(x.n) + '</button>').join(''), host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return 'the web'; } };
  const editor = s => ({id: 'f-edit', wide: true, s: s, get title() { return s.id ? (s.kind === 'R' ? 'Recipe' : 'Meal') : s.kind === 'R' ? 'New recipe' : 'New meal'; }, html: () => editHtml(s), focus: s.r.n || s.l.length ? '' : 'f-en', off: () => { if (s.dirty && !s.done && (s.l.length || s.r.n.trim())) lost(s.r.n.trim() ? '“' + s.r.n.trim() + '”' : s.kind === 'R' ? 'The new recipe' : 'The new meal', () => show(editor(s))); }});
  function edit(kind, id, o) {
    o = o || {}; const x = id ? docs()[kind === 'R' ? 'r' : 'm'][id] : null; if (id && !x) return UI.toast('This is gone.');
    const l = x ? (kind === 'R' ? Food.parts(x) : Object.entries(x.i || {}).map(([k, e]) => Object.assign({id: k}, e)).sort((a, b) => a.o - b.o)).map(e => rowOf(Object.assign({}, e, {k: e.id}))) : (o.from || []).filter(e => e && e.f && Food.food(e.f)).map(e => rowOf({f: e.f, a: e.a, u: e.u, w: e.w}));
    show(editor({kind: kind, id: id || '', r: x ? {n: x.n, serv: x.serv || 1, cooked: x.cooked || 0, note: x.note || '', url: x.url || ''} : {n: o.name || '', serv: 1, cooked: 0, note: '', url: ''}, l: l, by: 'serv', sort: false, dirty: !x && l.length > 0, g: o.g || now(), on: o.on}));
  }
  FoodUI.recipe = (id, o) => edit('R', id, o); FoodUI.meal = (id, o) => edit('M', id, o); FoodUI.saveMeal = l => { l = (l || []).filter(e => !e.y || e.y === 'f'); if (!l.length) return UI.toast('There are no foods to save.'); edit('M', null, {from: l, name: 'My ' + low(groupName(l[0].m || now())), g: l[0].m}); };
  // Does recipe i hold recipe x somewhere inside?
  const holds = (i, x, n) => i === x || (Food.isRecipe(i) && (n || 0) < 6 && !!Food.food(i) && Food.parts(Food.food(i)).some(p => holds(p.f, x, (n || 0) + 1)));
  function put(s, x) { if (s.id && s.kind === 'R' && holds(x.f, s.id)) return UI.toast('A recipe cannot be an ingredient of itself.'); s.l.push(rowOf(x)); dirty(s); }
  function saveEdit() {
    const s = editing(); if (!s) return; if (!s.r.n.trim()) { err('f-err', 'Give it a name.'); $('f-en').focus(); return; } if (!s.l.length) return err('f-err', s.kind === 'R' ? 'Add at least one ingredient.' : 'Add at least one food.');
    if (s.l.some(x => Number.isNaN(x.a) || x.a < 0)) return err('f-err', 'One of the amounts is not a number.'); if (!(s.r.serv > 0)) return err('f-err', 'For how many servings is it?');
    const isNew = !s.id, id = s.id || Food.id(s.kind === 'R' ? 'R' : 'm'), l = {}; s.l.forEach((x, i) => { l[x.k] = {f: x.f, a: x.a, u: x.u, w: x.w, o: i + 1}; });
    Kit.run(w => { const d = w('foods'); if (s.kind === 'R') { const x = Object.assign({}, d.r[id], {n: s.r.n.trim(), ing: l, serv: s.r.serv, cooked: s.r.cooked || 0, note: s.r.note || ''}); if (s.r.url) x.url = s.r.url; d.r[id] = x; } else d.m[id] = Object.assign({}, d.m[id], {n: s.r.n.trim(), i: l}); }, '');
    s.id = id; s.dirty = s.sort = false; if (s.on) { s.done = true; const on = s.on; Kit.pop(); on(id); return; } Kit.swap(); UI.toast(isNew ? 'Saved. You find it under Foods, and when you search.' : 'Saved.');
  }

  // ------------------------------------------------------------ from words to foods
  // Which food a line is about. Gives {it: list item or id of your own, sure, why}
  const cacheId = {}, byId = async i => cacheId[i] || (cacheId[i] = await Kit.ask({do: 'id', q: i})), keyOf = o => Words.fold(o.say || o.q).slice(0, 40);
  async function match(o, eaten) {
    const key = keyOf(o), learned = (Food.prefs().fm || {})[key], D = docs(); if (learned && Food.food(learned) && !Food.food(learned).gone) return {it: learned, sure: true};
    if (key.length > 2) { const own = Object.entries(D.r).concat(Object.entries(D.f).filter(x => x[0].charAt(0) === 'O')).find(([, x]) => !x.gone && Words.fold(x.n) === key); if (own) return {it: own[0], sure: true}; }
    const id = (eaten && o.eat) || o.id; let base = null; if (id) base = await byId(id); if (base && o.sure) return {it: base, sure: true};
    // Words were left over ('chicken sausage with cheese'), or it is not in the dictionary: ask the lists.
    const ws = Words.fold(o.say).split(/[^a-z0-9]+/).filter(w => w.length > 2), r = await Kit.ask({do: 'search', q: o.say, tab: eaten ? 'all' : 'common', limit: 12}) || [], full = r.find(x => ws.length && ws.every(w => Words.fold(x.n + ' ' + (x.alt || '') + ' ' + (x.b || '')).includes(w.slice(0, Math.max(3, w.length - 2)))));
    if (base) return full && ws.length > 1 && full.s > 95 && full.id.charAt(0) !== 'P' ? {it: full, sure: false} : {it: base, sure: false};
    if (full) return {it: full, sure: full.s > 120 && full.id.charAt(0) !== 'P'}; if (o.en) { const z = await Kit.ask({do: 'search', q: o.en, tab: 'common', limit: 5}); if (z && z[0]) return {it: z[0], sure: o.sure}; } if (r[0] && r[0].s > 70) return {it: r[0], sure: false};
    if (!eaten) { const z = await Kit.ask({do: 'search', q: o.say, tab: 'all', limit: 6}); if (z && z[0] && z[0].s > 70) return {it: z[0], sure: false}; } return {it: null, sure: false};
  }
  const unitsOf = it => (typeof it === 'string' ? Food.units(it) : String(it.p || '').split(';').filter(Boolean).map(p => { const i = p.lastIndexOf('='); return [p.slice(0, i).replace(/^1 (?=\D)/, ''), Number(p.slice(i + 1))]; }).filter(p => p[1] > 0));
  function settle(x, m, eaten) {
    x.st = m.it ? 'ok' : 'none'; if (!m.it) { x.it = null; x.n = ''; x.a = NaN; x.w = 1; x.u = 'g'; x.t = ''; x.vec = null; return; }
    const own = typeof m.it === 'string', f = own ? Food.food(m.it) : m.it, g = Parse.weigh(x.o, f.n, unitsOf(m.it), eaten); x.it = m.it; x.f = own ? m.it : f.id; x.n = f.n + (f.b ? ', ' + f.b : ''); x.vec = own ? Food.vec(m.it) : Nutri.parse(Kit.snap(m.it).v);
    x.a = g.a; x.u = g.u; x.w = g.w; x.t = nice(g.g); x.food = m.sure; x.sure = g.sure; if (!eaten && g.g < 3) x.sure = true;
  }
  let paintT = 0; const repaint = s => { if (paintT) return; paintT = requestAnimationFrame(() => { paintT = 0; const p = Kit.top(); if (p && p.s === s) Kit.swap(); }); };
  // Works through the lines, a few at a time, and shows each as soon as it is known.
  async function work(s, eaten) {
    const l = s.l.filter(x => x.st === 'wait'); let bad = null; s.bad = ''; const one = async () => { for (let x = l.shift(); x && !s.gone; x = l.shift()) { try { settle(x, await match(x.o, eaten), eaten); } catch (e) { bad = e; settle(x, {it: null}); x.st = 'wait'; l.length = 0; } repaint(s); } };
    await Promise.all([one(), one(), one(), one()]); if (bad) { s.bad = 'lists'; repaint(s); }
  }
  const lineOf = o => ({t: o.text, o: o, st: 'wait', k: ++seq, a: NaN, w: 1, u: 'g', t_: ''}), live = s => s.l.filter(x => !x.skip && x.st === 'ok' && x.a > 0), open = x => !x.skip && (x.st === 'none' || (x.st === 'ok' && (!x.food || !x.sure)));
  const lineHtml = (s, x) => {
    const none = x.st === 'none', wait = x.st === 'wait', why = none ? 'Not found. Choose a food, or leave it out.' : !x.food && !x.sure ? 'Check the food and the weight' : !x.food ? 'Is this the right food?' : !x.sure ? 'The weight is a guess' : '';
    return '<li class="' + (x.skip ? 'off' : open(x) && !(s.eaten && x.st === 'ok' && x.food) ? 'doubt' : '') + '" data-k="l' + x.k + '"><p class="f-said">' + esc(x.t_ || x.o.text) + '</p><div class="f-got">' + (wait ? '<span class="f-m"><b class="f-wait">Looking</b></span>' :
      '<button class="f-m" data-act="f-rpick" data-v="' + x.k + '"' + (x.skip ? ' disabled' : '') + '><b>' + (none ? 'Choose a food' : esc(x.n)) + '</b><small>' + (x.skip ? 'Left out' : why && s.eaten && !none && x.food ? 'Usual portion · ' + E((x.vec[0] || 0) * gof(x) / 100) + ' ' + eu() : why ? '<span class="f-why">' + why + '</span>' : (typeof x.it === 'string' ? '' : esc(Kit.from(x.it)) + ' · ') + E((x.vec[0] || 0) * gof(x) / 100) + ' ' + eu()) + '</small></button>' + (none || x.skip ? '' : '<label class="f-am"><input class="field num" id="f-r-' + x.k + '" data-f="r" data-v="' + x.k + '" inputmode="decimal" autocomplete="off" aria-label="Grams of ' + esc(x.n) + '" value="' + esc(x.t) + '"><em>g</em></label>')) +
      (wait ? '' : '<button class="sq" data-act="f-rskip" data-v="' + x.k + '" aria-label="' + (x.skip ? 'Put back: ' : 'Leave out: ') + esc(x.o.text) + '">' + ic(x.skip ? 'undo' : 'close') + '</button>') + '</div></li>';
  };
  const found = s => (s.bad ? '<div class="d-load" data-k="bad"><p><b>The food lists are not on this device yet.</b> They need internet once.</p><button class="btn" data-act="f-rtry">Try again</button></div>' : '') + '<ul class="f-lines" data-k="lines">' + s.l.map(x => lineHtml(s, x)).join('') + '</ul>';
  function pick(s, x) {
    const nx = {it: null}; FoodUI.add({ctx: 'recipe', q: x.st === 'none' ? x.o.say : x.o.en || x.o.say, on: e => {
      settle(x, {it: e.f, sure: true}, s.eaten); if (Number.isNaN(x.a) || x.st !== 'ok') { x.a = e.a; x.u = e.u; x.w = e.w; } x.t = nice(gof(x)); x.food = true; x.st = 'ok'; (s.learn = s.learn || {})[keyOf(x.o)] = e.f; Kit.swap(); return nx;
    }});
  }
  // Puts the foods in your own copies and remembers what you chose yourself.
  function keepAll(w, s) { live(s).forEach(x => { if (typeof x.it === 'object') Kit.keep(w, x.it); }); const l = Object.entries(s.learn || {}); if (l.length) { const p = w('set').prefs, m = p.fm = Object.assign({}, p.fm); l.forEach(([k, v]) => { delete m[k]; m[k] = v; }); Object.keys(m).slice(0, -300).forEach(k => delete m[k]); } }
  const rows = s => live(s).map(x => ({f: x.f, a: x.a, u: x.u, w: x.w}));

  // ------------------------------------------------------------ a recipe from a link or from text
  // s.at: 'in' (typing), 'load', 'look' (checking). s.into: a recipe being edited that gets the ingredients.
  const linkIn = t => { const m = /https?:\/\/[^\s<>"']+|(?:^|\s)((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/[^\s<>"']+)/i.exec(String(t).trim()); if (!m || String(t).trim().split('\n').filter(x => x.trim()).length > 3) return ''; const u = m[1] ? 'https://' + m[1].trim() : m[0]; try { const x = new URL(u.replace(/[).,]+$/, '')); x.hash = ''; [...x.searchParams.keys()].forEach(k => { if (/^(utm_|fbclid|gclid|mc_|igsh|ref$|source$)/i.test(k)) x.searchParams.delete(k); }); return x.href; } catch (e) { return ''; } };
  const WHY = {off: ['No internet', 'Copy the ingredients and paste them in the box above: that works without internet once the food lists are on this device.'], shut: ['This site does not let itself be read', 'Open the recipe, copy the ingredients and paste them in the box above.'], none: ['No recipe found on that page', 'Is it the page of one recipe? If so, copy the ingredients and paste them in the box above.'], busy: ['The reader has no time right now', 'Try again in a minute, or paste the ingredients in the box above.'], slow: ['That page takes too long', 'Try again, or paste the ingredients in the box above.'], text: ['No ingredients found in this text', 'Put each ingredient on a line of its own, such as 200 g flour.']};
  function inHtml(s) {
    const url = linkIn(s.t), w = WHY[s.why];
    if (s.at === 'load') return '<div class="f-load" data-k="load" role="status"><span class="s-spin"></span><p><b>Reading ' + esc(host(s.url)) + '</b></p><p class="sub">This takes a few seconds.</p><button class="btn" data-act="f-stop">Stop</button></div>';
    if (s.at === 'look') return lookHtml(s);
    return '<label class="lab" data-k="box" for="f-src">' + (s.into ? 'Paste or type the ingredients' : 'Paste a link, or the ingredients') + '<textarea class="field d-ta f-src" id="f-src" data-keep rows="' + (s.into ? 7 : 5) + '" autocapitalize="off" spellcheck="false" placeholder="' + (s.into ? '200 g flour&#10;2 eggs' : 'https://…&#10;or&#10;200 g flour&#10;2 eggs') + '">' + esc(s.t) + '</textarea></label>' +
      (navigator.clipboard && navigator.clipboard.readText ? '<button class="btn wide f-ib" data-act="f-paste" data-k="paste">' + ic('paste') + 'Paste</button>' : '') +
      (w ? '<div class="explain f-bad" data-k="why" role="alert"><b>' + w[0] + '</b>' + w[1] + (s.url && s.why !== 'text' ? ' <a class="link" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">Open the page</a>' : '') + '</div>' : '') +
      (s.into ? '' : '<p class="f-cap" data-k="cap">' + ic('lock') + '<span>With a link, only the link itself is sent, to the reader service r.jina.ai. Text you paste stays on this device.</span></p>') +
      '<div class="d-go" data-k="go"><button class="btn main wide" data-act="f-read"' + (s.t.trim() ? '' : ' disabled') + '>' + (url && !s.into ? 'Get the recipe' : 'Find the foods') + '</button></div>';
  }
  function lookHtml(s) {
    const l = live(s), t = sum(l), n = s.l.filter(open).length, wait = s.l.filter(x => x.st === 'wait').length, k = s.into ? 1 : 1 / (s.serv || 1), kc = t.v[0] * k, off = s.kcal && !wait ? Math.abs(kc - s.kcal) / s.kcal : 0;
    return (s.into ? '' : '<label class="lab f-name" data-k="name" for="f-ln">Name<input class="field" id="f-ln" autocomplete="off" placeholder="Name of the recipe" value="' + esc(s.n) + '"></label>') +
      '<div class="d-hero f-hero" data-k="hero"><span class="d-big"><b class="num">' + E(kc) + '</b> ' + eu() + '</span>' + macros(t.v, k) + '</div>' +
      (s.into ? '' : '<div class="f-serv" data-k="serv"><span id="f-sl">Servings' + (s.noServ ? '<small class="f-why">Not on the page: check this</small>' : '') + '</span><div class="step"><button data-act="f-serv" data-v="-1" aria-label="Fewer servings">−</button><input id="f-s" inputmode="decimal" autocomplete="off" aria-labelledby="f-sl" value="' + esc(s.st === undefined ? s.serv : s.st) + '"><button data-act="f-serv" data-v="1" aria-label="More servings">+</button></div></div>') +
      (s.kcal && !wait ? '<p class="sub f-says" data-k="says">The page says ' + E(s.kcal) + ' ' + eu() + ' per serving' + (off < .15 ? ', which fits.' : '. A difference is normal: tables and portions differ.') + '</p>' : '') +
      '<p class="f-state' + (n || wait ? '' : ' ok') + '" data-k="state" role="status">' + (wait ? 'Finding the foods: ' + (s.l.length - wait) + ' of ' + s.l.length : n ? '<span><b>' + n + ' to check</b>, ' + (s.l.length - n) + ' done</span>' : ic('check') + 'All ' + s.l.length + ' found') + '</p>' + (wait ? '<div data-k="bar">' + Kit.meter(s.l.length - wait, {min: s.l.length}, 't0') + '</div>' : '') + found(s) +
      '<div class="d-go" data-k="go"><p class="err" id="f-err" role="alert"></p><button class="btn main wide" data-act="f-rsave"' + (l.length && !wait ? '' : ' disabled') + '>' + (s.into ? 'Add ' + plural(l.length, 'ingredient') : 'Save recipe') + '</button></div>';
  }
  const importing = () => top('f-imp');
  FoodUI.importRecipe = o => {
    o = typeof o === 'string' ? {t: o} : o || {}; const s = {at: 'in', t: o.t || '', into: o.into || null, l: [], serv: 4, n: '', url: '', why: ''};
    show({id: 'f-imp', wide: true, s: s, get title() { return s.at === 'look' ? (s.into ? 'Check the ingredients' : 'Check the recipe') : s.into ? 'Ingredients from text' : 'Recipe from a link'; }, get side() { return s.at === 'look' ? '<button class="link" data-act="f-back">Start over</button>' : ''; }, html: () => inHtml(s), focus: o.t ? '' : 'f-src',
      off: () => { s.gone = true; if (s.stop) s.stop.abort(); if (s.at === 'look' && !s.done && !s.into) lost(s.n ? '“' + s.n + '”' : 'The recipe', () => { s.gone = false; show(p); work(s, false); }); }}); const p = Kit.top(); if (o.t && linkIn(o.t)) go(s);
  };
  const step = (s, at) => { s.at = at; const p = Kit.top(); if (p && p.s === s) { Kit.swap(); $('sheet').scrollTop = 0; } };
  function start(s, r) { s.n = r.n || ''; s.noServ = !r.serv; s.serv = r.serv || 4; s.st = undefined; s.kcal = r.kcal || 0; s.l = r.l.map(t => lineOf(Parse.line(t))); s.why = ''; step(s, 'look'); work(s, false); }
  async function go(s) {
    const url = s.into ? '' : linkIn(s.t), fail = w => { s.why = w; step(s, 'in'); }; s.url = url;
    if (!url) { const r = Parse.list(s.t); return r.l.length ? start(s, r) : fail('text'); }
    if (navigator.onLine === false) return fail('off'); step(s, 'load'); const c = s.stop = new AbortController(), t = setTimeout(() => c.abort('slow'), 30000); Kit.ask({do: 'load'}).catch(() => {});
    try {
      const a = await fetch('https://r.jina.ai/' + url, {headers: {'X-Return-Format': 'html'}, signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer'}); if (a.status === 429 || a.status === 402) return fail('busy'); if (!a.ok) return fail(a.status === 404 || a.status === 422 ? 'none' : 'shut');
      const html = await a.text(); clearTimeout(t); if (s.at !== 'load') return; const r = Parse.page(html, url); if (r.l.length > 1) return start(s, r); fail(html.length < 2500 || /just a moment|captcha|access denied|are you a robot|enable javascript and cookies/i.test(html.slice(0, 6000)) ? 'shut' : 'none');
    } catch (e) { clearTimeout(t); if (s.at !== 'load' || s.gone) return; fail(c.signal.aborted ? 'slow' : navigator.onLine === false ? 'off' : 'shut'); }
  }
  function saveLook() {
    const s = importing(), l = s && rows(s); if (!s || !l.length) return;
    if (s.into) { const into = s.into; s.done = true; Kit.run(w => keepAll(w, s), ''); l.forEach(x => put(into, x)); if (!s.noServ && !into.id && into.r.serv === 1) { into.r.serv = s.serv; into.r.st = undefined; } Kit.pop(); return; }
    if (!s.n.trim()) { err('f-err', 'Give it a name.'); $('f-ln').focus(); return; } if (!(s.serv > 0)) return err('f-err', 'For how many servings is it?');
    const id = Food.id('R'), ing = {}; l.forEach((x, i) => { ing[Food.id('i')] = Object.assign({}, x, {o: i + 1}); }); s.done = true;
    Kit.run(w => { keepAll(w, s); w('foods').r[id] = Object.assign({n: s.n.trim(), ing: ing, serv: s.serv, cooked: 0, note: ''}, s.url ? {url: s.url} : {}); }, ''); UI.toast('Recipe saved.'); const p = Kit.top(); p.off = null; Kit.pop(); FoodUI.recipe(id);
  }

  // ------------------------------------------------------------ describing what you ate
  const EX = ['2 eggs, slice of bread and 200 ml milk', 'boterham met kaas en een appel', '1 bát cơm và 2 quả trứng'], telling = () => top('f-tell');
  FoodUI.describe = o => {
    const a = Kit.top(), s = {q: (o && o.q) || '', l: [], g: (o && o.group) || (a && a.id === 'd-addp' && a.s.g) || now(), eaten: true};
    show({id: 'f-tell', wide: true, title: 'Describe a meal', s: s, focus: 'f-say', html: () => tellHtml(s), off: () => { s.gone = true; clearTimeout(s.tm); }}); Kit.ask({do: 'load'}).catch(() => {}); if (s.q) understand(s);
  };
  function tellHtml(s) {
    const l = live(s), t = sum(l), wait = s.l.some(x => x.st === 'wait'), n = s.l.filter(open).length;
    return '<label class="lab" data-k="say" for="f-say">What did you eat?<textarea class="field d-ta f-say" id="f-say" data-keep rows="3" autocapitalize="off" placeholder="Type it the way you would say it">' + esc(s.q) + '</textarea></label>' +
      (s.l.length ? '<div class="d-hero f-hero" data-k="hero"><span class="d-big"><b class="num">' + E(t.v[0]) + '</b> ' + eu() + '</span>' + macros(t.v, 1) + '</div>' + found(s) + (n && !wait ? '<p class="f-cap" data-k="tip">' + ic('info') + '<span>Where you gave no amount, a usual portion is filled in. Tap a food to change it, or type the grams.</span></p>' : '') :
        '<div class="f-ex" data-k="ex"><p class="sub">In English, Dutch, French, German or Vietnamese. Such as:</p>' + EX.map(x => '<button data-act="f-ex" data-v="' + esc(x) + '">' + esc(x) + '</button>').join('') + '</div>') +
      '<div class="d-meals" data-k="meals" role="group" aria-label="Meal">' + mealChips(s.g) + '</div><div class="d-go" data-k="go"><button class="btn main wide" data-act="f-tlog"' + (l.length && !wait ? '' : ' disabled') + '>' + (l.length ? 'Add ' + plural(l.length, 'food') + ' to ' + esc(low(groupName(s.g))) : 'Add to ' + esc(low(groupName(s.g)))) + '</button></div>';
  }
  // Lines that did not change keep what was found and changed by hand.
  function understand(s) { const was = s.l.slice(); s.l = Parse.meal(s.q).map(o => { const i = was.findIndex(x => x.o.text === o.text); return i >= 0 ? was.splice(i, 1)[0] : lineOf(o); }); repaint(s); work(s, true); }
  Kit.typing('f-say', v => { const s = telling(); if (!s) return; s.q = v; clearTimeout(s.tm); s.tm = setTimeout(() => { if (!s.gone) understand(s); }, 260); });
  Kit.typing('f-src', v => { const s = importing(); if (s) { const was = !!s.t.trim() + '|' + !!linkIn(s.t); s.t = v; if (was !== !!v.trim() + '|' + !!linkIn(v)) Kit.swap(); } });

  // ------------------------------------------------------------ typing in the panels
  Kit.typing('f-n', v => { const s = top('f-food'); if (s) { s.n = v; dirty(s); if (v.trim()) err('f-err', ''); } }); Kit.typing('f-b', v => { const s = top('f-food'); if (s) { s.b = v; dirty(s); } }); Kit.typing('f-c', v => { const s = top('f-food'); if (s) { s.code = v; dirty(s); } });
  Kit.typing('f-en', v => { const s = editing(); if (s) { s.r.n = v; dirty(s); Kit.swap(); } }); Kit.typing('f-note', v => { const s = editing(); if (s) { s.r.note = v; if (!s.dirty) { dirty(s); Kit.swap(); } } }); Kit.typing('f-ln', v => { const s = importing(); if (s) s.n = v; });
  Kit.typing('f-w', v => { const s = editing(); if (s) { const x = num(v); s.r.cooked = x > 0 ? x : 0; dirty(s); Kit.swap(); } });
  Kit.typing('f-s', v => { const s = editing(), z = importing(), x = num(v), n = x > 0 ? x : NaN; if (s) { s.r.st = v; s.r.serv = n; dirty(s); Kit.swap(); } else if (z) { z.st = v; z.serv = n; z.noServ = false; Kit.swap(); } });
  document.addEventListener('input', e => {
    const k = e.target.dataset && e.target.dataset.f; if (!k) return; const v = e.target.value, i = e.target.dataset.v;
    if (k === 'a') { const s = editing(), x = s && s.l.find(y => y.k === i); if (x) { x.t = v; x.a = num(v) === null ? NaN : num(v); dirty(s); Kit.swap(); } }
    else if (k === 'r') { const p = Kit.top(), s = p && p.s, x = s && s.l && s.l.find(y => String(y.k) === i); if (x) { x.t = v; const g = num(v); x.a = g === null ? NaN : g; x.u = 'g'; x.w = 1; x.sure = true; Kit.swap(); } }
    else {
      const s = top('f-food'); if (!s) return; dirty(s);
      if (k === 'v') read(s, i, v); else if (k === 'pn') s.ports[i].n = v; else if (k === 'pg') { const g = num(v); if (!s.ports[i]) s.ports[i] = port('portion', 0); s.ports[i].g = g > 0 ? g : 0; if (s.by === 'por' && Number(i) === 0) Object.keys(s.t).forEach(q => read(s, q, s.t[q])); }
      Kit.swap();
    }
  });
  // A tap in an amount selects it, so that typing replaces it.
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('.f-am input, .f-serv input')) setTimeout(() => { if (document.activeElement === e.target) e.target.select(); }, 0); });

  // ------------------------------------------------------------ taps
  const withRow = fn => b => { const s = editing(), i = s ? s.l.findIndex(x => x.k === b.dataset.v) : -1; if (i >= 0) fn(s, i, b); }, moveRow = d => withRow((s, i) => { const [x] = s.l.splice(i, 1); s.l.splice(i + d, 0, x); dirty(s); Kit.swap(); });
  const kill = (doc, id, said) => { const f = doc === 'm' ? '' : id; Kit.run(w => { w('foods')[doc][id].gone = 1; const S = Food.set(); if (f && (S.favs[f] || Object.values(S.rep).some(r => r.f === f))) { const x = w('set'); delete x.favs[f]; Object.values(x.rep).forEach(r => { if (r.f === f) r.on = false; }); } }, said); };
  Object.assign(acts, {
    'f-clear': () => { q = ''; const i = $('f-q'); if (i) { i.value = ''; i.focus(); } UI.draw(); }, 'f-more': b => { more[b.dataset.v] = !more[b.dataset.v]; UI.draw(); }, 'f-credits': credits, 'f-find': () => { const t = q.trim(); FoodUI.add({q: t}); },
    'f-newr': () => FoodUI.recipe(null), 'f-newm': () => FoodUI.meal(null), 'f-newf': () => FoodUI.newFood({name: q.trim()}), 'f-import': () => FoodUI.importRecipe(), 'f-recipe': b => FoodUI.recipe(b.dataset.v), 'f-meal': b => FoodUI.meal(b.dataset.v.slice(1)), 'f-edit': b => FoodUI.editFood(b.dataset.v), 'f-amount': b => FoodUI.amount(Object.assign(usualOf(b.dataset.v), {})), 'f-log': b => logNow(b.dataset.v, b),
    'f-by': b => { const s = top('f-food'); if (s.by === b.dataset.v) return; s.by = b.dataset.v; if (s.by === 'por' && !s.ports.length) s.ports.push(port('portion', 0)); texts(s); Kit.swap(); }, 'f-use': () => { const s = top('f-food'); s.v.kcal = Math.round(made(s.v)); s.t.kcal = String(Math.round(s.v.kcal * per(s))); $('f-v-kcal').value = s.t.kcal; dirty(s); Kit.swap(); }, 'f-part': b => { const s = top('f-food'); s.open[b.dataset.v] = !s.open[b.dataset.v]; Kit.swap(); },
    'f-padd': () => { const s = top('f-food'); s.ports.push(port('', 0)); dirty(s); Kit.swap(); const i = $('f-pn-' + (s.ports.length - 1)); if (i) i.focus(); }, 'f-pdel': b => { const s = top('f-food'); s.ports.splice(Number(b.dataset.v), 1); if (s.by === 'por') texts(s); dirty(s); Kit.swap(); }, 'f-fsave': saveFood, 'f-fkill': () => { const s = top('f-food'); s.done = true; Kit.pop(); kill('f', s.id, '“' + s.n + '” deleted'); },
    'f-eby': b => { editing().by = b.dataset.v; Kit.swap(); }, 'f-sort': () => { const s = editing(); s.sort = !s.sort; Kit.swap(); }, 'f-iup': moveRow(-1), 'f-idown': moveRow(1), 'f-idel': withRow((s, i) => { s.l.splice(i, 1); dirty(s); if (!s.l.length) s.sort = false; Kit.swap(); }),
    'f-serv': b => { const s = editing(), z = importing(), n = x => Math.max(1, Math.round((x > 0 ? x : 1) + Number(b.dataset.v))); if (s) { s.r.serv = n(s.r.serv); s.r.st = undefined; dirty(s); } else if (z) { z.serv = n(z.serv); z.st = undefined; z.noServ = false; } const i = $('f-s'); if (i) i.value = s ? s.r.serv : z.serv; Kit.swap(); },
    'f-iadd': () => { const s = editing(); FoodUI.add({ctx: 'recipe', many: true, on: x => put(s, x)}); }, 'f-itext': () => { const s = editing(); FoodUI.importRecipe({into: s}); }, 'f-iamt': withRow((s, i) => { const x = s.l[i]; if (!Food.food(x.f)) return; FoodUI.amount({f: x.f, a: Number.isNaN(x.a) ? 1 : x.a, u: x.u, w: x.w, on: y => { Object.assign(x, {a: y.a, u: y.u, w: y.w, t: nice(y.a)}); dirty(s); Kit.swap(); }}); }),
    'f-esave': saveEdit, 'f-g': b => { const p = Kit.top(); p.s.g = b.dataset.v; Kit.swap(); }, 'f-elog': () => { const s = editing(); if (s.kind === 'R') return FoodUI.amount({f: s.id}); const l = s.l.map(x => ({f: x.f, a: x.a, u: x.u, w: x.w})); if (FoodUI.log(l, s.g, 'Added ' + s.r.n + ' to ' + where(s.g))) { Motion.buzz(8); UI.close(); } },
    'f-facts': () => { const s = editing(), t = sum(s.l), g = raw(s), k = s.kind === 'R' ? 1 / (s.r.serv || 1) : 1; Kit.push({id: 'f-factp', wide: true, title: s.r.n, html: () => '<p class="sub">' + (s.kind === 'R' ? 'One serving, ' + g0((s.r.cooked || g) * k) + ' g' : 'All of it, ' + g0(g) + ' g') + '</p>' + FoodUI.facts(t.v.map((x, i) => (t.g > 0 && t.w[i] / t.g >= .5 ? x * k : null)))}); },
    'f-split': () => { const s = editing(), k = 1 / (s.r.serv || 1), g = now(); if (FoodUI.log(s.l.map(x => ({f: x.f, a: Math.round(x.a * k * 1000) / 1000, u: x.u, w: x.w})), g, 'Added ' + plural(s.l.length, 'food') + ' to ' + where(g))) { s.done = true; UI.close(); } },
    'f-dup': () => { const s = editing(), n = Object.assign({}, s, {id: '', done: false, dirty: true, r: Object.assign({}, s.r, {n: s.r.n + ' (copy)'}), l: s.l.map(x => rowOf({f: x.f, a: x.a, u: x.u, w: x.w}))}); s.done = true; Kit.pop(); show(editor(n)); UI.toast('This is a copy. Change it, then save.'); }, 'f-ekill': () => { const s = editing(); s.done = true; Kit.pop(); kill(s.kind === 'R' ? 'r' : 'm', s.id, '“' + s.r.n + '” deleted'); },
    'f-read': () => { const s = importing(); if (s) go(s); }, 'f-stop': () => { const s = importing(); s.at = 'in'; if (s.stop) s.stop.abort(); step(s, 'in'); }, 'f-back': () => { const s = importing(); s.l = []; step(s, 'in'); }, 'f-paste': async () => { const s = importing(); try { const t = await navigator.clipboard.readText(); if (!t.trim()) return UI.toast('There is nothing to paste.'); s.t = t; $('f-src').value = t; s.why = ''; Kit.swap(); if (linkIn(t) && !s.into) go(s); } catch (e) { $('f-src').focus(); UI.toast('Hold your finger in the box and choose Paste.'); } },
    'f-rpick': b => { const s = Kit.top().s, x = s.l.find(y => String(y.k) === b.dataset.v); if (x) pick(s, x); }, 'f-rskip': b => { const s = Kit.top().s, x = s.l.find(y => String(y.k) === b.dataset.v); if (x) { x.skip = !x.skip; Kit.swap(); } }, 'f-rtry': () => { const s = Kit.top().s; work(s, s.eaten); Kit.swap(); }, 'f-rsave': saveLook,
    'f-ex': b => { const s = telling(); s.q = b.dataset.v; $('f-say').value = s.q; understand(s); }, 'f-tlog': () => { const s = telling(), l = rows(s); if (!l.length || !FoodUI.guard(() => {})) return; Kit.run(w => keepAll(w, s), ''); if (FoodUI.log(l, s.g, 'Added ' + plural(l.length, 'food') + ' to ' + where(s.g))) { Motion.buzz(8); UI.close(); } }
  });

  // A page shared to the app, or opened with ?url= or ?text=
  const Q = new URLSearchParams(location.search), given = [Q.get('url'), Q.get('text')].filter(Boolean).join('\n').slice(0, 20000);
  if (given) { let n = 0; const t = setInterval(() => { if (++n > 100) clearInterval(t); if (!UI.S || !$('tabs') || $('tabs').hidden) return; clearInterval(t); history.replaceState(null, '', location.pathname); const b = document.querySelector('[data-tab=food]'); if (b && UI.tab !== 'food') b.click(); FoodUI.importRecipe({t: linkIn(given) || given}); }, 100); }
  FoodUI.recipeMatch = match;
})();

'use strict';
// Body: weight and body fat, every other measurement, reading them from files, and progress photos.
(() => {
  const F = window.FoodUI = window.FoodUI || {}, {esc, n2, readNum, acts} = UI, {ic} = Kit;
  const S = () => UI.S, today = () => Food.today(), shift = Food.shift;
  const f1 = x => String(Math.round(x * 10) / 10), num = x => (Math.abs(x) < 10 ? n2(x) : f1(x)), sign = (x, u) => (x > 0 ? '+' : x < 0 ? '−' : '') + num(Math.abs(x)) + (u || '');
  const dn = s => Date.UTC(+s.slice(0, 4), s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;      // the number of a day
  const date = d => { const x = Core.dateOf(d); return x.getDate() + ' ' + MON_[x.getMonth()] + (x.getFullYear() === new Date().getFullYear() ? '' : ' ' + x.getFullYear()); };
  const ago = d => { const k = dn(today()) - dn(d); return k === 0 ? 'Today' : k === 1 ? 'Yesterday' : k > 1 && k < 14 ? k + ' days ago' : date(d); };
  const toNum = t => { t = String(t === undefined || t === null ? '' : t).trim().replace(',', '.').replace('−', '-'); return t === '' ? '' : /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };

  // ------------------------------------------------------------ one change that can touch the weights (training log) and the other measurements, with one Undo
  let undo = null;
  function commit(body, fn, said) {
    const by = l => { const o = {}; l.forEach(x => { o[x.t] = x.kg; }); return o; }, was = body ? by(S().body) : {}, now = body ? by(body) : {}, days = Object.keys(Object.assign({}, was, now)).filter(d => was[d] !== now[d]), back = fn ? Food.change(fn).back : null;
    const put = b => { if (b) UI.change(() => { S().body = b; return {ok: true}; }); Food.fresh(); if (!b) UI.draw(); };
    put(body); 
    // Only the days this changed go back, and only when they are still as it left them: what syncing brought in meanwhile stays.
    undo = () => { if (back) back(); if (!body) { put(null); return; } const at = by(S().body), l = days.filter(d => at[d] === now[d]); put(S().body.filter(x => !l.includes(x.t)).concat(l.filter(d => was[d] !== undefined).map(d => ({t: d, kg: was[d]})))); };
    UI.toast(said, false, {act: 'b-undo', t: 'Undo'});
  }
  acts['b-undo'] = () => { if (!undo) return; const u = undo; undo = null; draft = {}; u(); if (Kit.depth) Kit.swap(); UI.toast('Undone'); };
  const withKg = (d, kg) => S().body.filter(x => x.t !== d).concat(kg === null ? [] : [{t: d, kg: kg}]);

  // ------------------------------------------------------------ readings per day, and the line through them
  const SUM = {sleep: 1, deep: 1, rem: 1, light: 1, awake: 1};      // several in a day add up
  let memo = {sig: null};
  // Kept until a weight or a measurement changes.
  function cache() {
    const b = (S() && S().body) || [], D = Food.all(), sig = Object.keys(D).filter(n => /^bio-/.test(n)).map(n => n + (D[n].t || 0) + '/' + Object.keys(D[n].e).length).join();
    if (memo.sig !== sig || memo.b !== b || memo.n !== b.length) memo = {sig: sig, b: b, n: b.length, s: {}, last: null};
    return memo;
  }
  function series(k) {
    const m = cache(); if (m.s[k]) return m.s[k];
    const by = {}; Food.bios(k).forEach(e => { if (typeof e.v !== 'number') return; const x = by[e.d] = by[e.d] || {x: e.d, y: 0, z: 0, n: 0}; x.y += e.v; x.z += e.v2 || 0; x.n++; });
    const p = Object.keys(by).sort().map(d => { const x = by[d], q = SUM[k] ? 1 : x.n; return {x: d, y: Math.round(x.y / q * 100) / 100, z: x.z / q}; });
    return (m.s[k] = {p: p, t: smooth(p)});
  }
  // A line that follows the readings of the days around it, so that one odd day hardly moves it.
  function smooth(p) {
    if (p.length < 3) return p.map(q => ({x: q.x, y: q.y}));
    const xs = p.map(q => dn(q.x)), gaps = xs.slice(1).map((x, i) => x - xs[i]).sort((a, b) => a - b), h = Math.min(21, Math.max(5, 1.5 * gaps[gaps.length >> 1])), far = h * 3; let a = 0;
    return p.map((q, i) => {
      while (xs[i] - xs[a] > far) a++;
      let w = 0, sx = 0, sy = 0; const l = []; for (let j = a; j < p.length && xs[j] - xs[i] <= far; j++) { const d = xs[j] - xs[i], g = Math.exp(-d * d / (2 * h * h)); l.push([d, p[j].y, g]); w += g; sx += g * d; sy += g * p[j].y; }
      const mx = sx / w, my = sy / w; let xx = w * h * h * .2, xy = 0; l.forEach(([d, y, g]) => { xx += g * (d - mx) * (d - mx); xy += g * (d - mx) * (y - my); });
      return {x: q.x, y: Math.round((my - mx * xy / xx) * 100) / 100};
    });
  }
  // The line on a day, between two readings when needed. null outside of it.
  function at(t, d) { if (!t.length || d < t[0].x || d > t[t.length - 1].x) return null; let i = 0, j = t.length - 1; while (i < j) { const m = (i + j) >> 1; if (t[m].x < d) i = m + 1; else j = m; } if (t[i].x === d) return t[i].y; const a = t[i - 1], b = t[i]; return a.y + (b.y - a.y) * (dn(d) - dn(a.x)) / (dn(b.x) - dn(a.x)); }
  function moved(k, days) { const t = series(k).t, z = t[t.length - 1]; if (!z || t.length < 2) return null; let d = shift(z.x, -days); const full = d >= t[0].x; if (!full) d = t[0].x; return dn(z.x) - dn(d) < 6 ? null : {by: z.y - at(t, d), from: d, full: full}; }
  F.bodyTrend = k => series(k).t;
  // The newest reading of every measurement: {k: {d, t, v, v2, n}}
  function newest() {
    const m = cache(); if (m.last) return m.last; const out = {}, D = Food.all(), add = (k, e) => { const x = out[k]; if (!x) out[k] = Object.assign({}, e, {n: 1}); else { const n = x.n + 1; if (e.d + (e.t || '') >= x.d + (x.t || '')) out[k] = Object.assign({}, e); out[k].n = n; } };
    ((S() && S().body) || []).forEach(x => add('weight', {d: x.t, v: x.kg})); Object.keys(D).filter(n => /^bio-/.test(n)).forEach(n => Object.values(D[n].e).forEach(e => add(e.k, e)));
    return (m.last = out);
  }

  // ------------------------------------------------------------ words for a value
  const SCALE = {mood: ['Very low', 'Low', 'Okay', 'Good', 'Very good'], energy: ['Very low', 'Low', 'Okay', 'High', 'Very high'], stress: ['None', 'A little', 'Some', 'A lot', 'Very high'], stool: ['Separate hard lumps', 'Lumpy sausage', 'Sausage with cracks', 'Smooth and soft', 'Soft blobs', 'Mushy', 'Watery']};
  const scaleOf = d => SCALE[d.k] || (/^1\s*[–-]\s*5$/.test(d.u || '') ? ['1', '2', '3', '4', '5'] : null);
  const hm = h => { const m = Math.round(h * 60); return (m >= 60 ? Math.floor(m / 60) + ' h' : '') + (m % 60 || !m ? (m >= 60 ? ' ' : '') + m % 60 + ' min' : ''); };
  function say(d, e) {
    const s = scaleOf(d), u = d.u || ''; if (d.k === 'bp') return num(e.v) + '/' + (e.v2 ? num(e.v2) : '–') + ' mmHg';
    if (s) return d.k === 'stool' ? 'Type ' + num(e.v) : SCALE[d.k] ? s[Math.round(e.v) - 1] || num(e.v) : num(e.v) + ' of 5';
    if (u === 'h') return hm(e.v); return num(e.v) + (u === '%' || u.charAt(0) === '/' ? u : u ? ' ' + u : '');
  }
  const icon = d => ({fat: 'drop', weight: 'scale', bp: 'heart', sleep: 'moon', mood: 'star', energy: 'fire'})[d.k] || ({Heart: 'heart', 'Blood tests': 'drop', Mind: 'star', Sleep: 'moon'})[d.g] || 'chart';

  // ------------------------------------------------------------ the part "Body" of Progress
  let period = '90', rows = 8, draft = {}, sure = '';
  const PER = [['30', '1 month'], ['90', '3 months'], ['365', '1 year'], ['0', 'All']], IN = {30: 'the last month', 90: 'the last 3 months', 365: 'the last year', 0: 'all this time'};
  const nowOf = k => { if (k === 'weight') { const b = S().body.find(x => x.t === today()); return b ? b.kg : ''; } const e = (Food.all()[Food.year(today())] || {e: {}}).e, l = Object.values(e).filter(x => x.k === k && x.d === today()); return l.length ? l[l.length - 1].v : ''; };

  function tile(k, name, unit, tone) {
    const s = series(k), z = s.p[s.p.length - 1], m = moved(k, 28), flat = m && Math.abs(m.by) < .05, cut = z ? s.t.filter(q => q.x >= shift(z.x, -90)) : [];
    return '<button class="b-tile ' + tone + '" data-act="b-open" data-v="' + k + '"><span class="b-tn">' + ic(k === 'fat' ? 'drop' : 'scale') + name + '</span>' + (z ? '<b>' + f1(z.y) + ' <small>' + unit + '</small></b><span class="b-tm">' + (m ? (flat ? 'Steady' : ic(m.by > 0 ? 'up' : 'down') + num(Math.abs(Math.round(m.by * 10) / 10)) + (unit === '%' ? ' points' : ' ' + unit)) + (m.full ? ' in 4 weeks' : ' since ' + date(m.from)) : 'Trend after a week') + '</span>' + (cut.length > 1 ? Kit.spark(cut.map(q => q.y), tone).replace('<svg ', '<svg preserveAspectRatio="none" ') : '<span class="b-nosp"></span>') + '<span class="b-tw">' + ago(z.x) + '</span>'
      : '<b class="b-no">–</b><span class="b-tm">No readings yet</span><span class="b-nosp"></span><span class="b-tw">Type the first one below</span>') + '</button>';
  }
  // What the body is made of on the newest day with both.
  function made() { const w = series('weight').p, f = series('fat').p, a = f[f.length - 1]; if (!a || !w.length) return null; const b = w.filter(x => x.x <= shift(a.x, 3)).pop() || w[0]; if (Math.abs(dn(a.x) - dn(b.x)) > 21) return null; return {fat: b.y * a.y / 100, lean: b.y * (1 - a.y / 100), p: a.y, d: a.x}; }
  const madeText = (kg, p) => 'Lean ' + f1(kg * (1 - p / 100)) + ' kg, fat ' + f1(kg * p / 100) + ' kg';
  function formCard() {
    const a = nowOf('weight'), b = nowOf('fat'), w = series('weight').p, f = series('fat').p, lw = w.length ? f1(w[w.length - 1].y) : '72.4', lf = f.length ? f1(f[f.length - 1].y) : '18.5', v = (x, y) => (x !== undefined ? x : y === '' ? '' : n2(y));
    return '<section class="card b-today" data-k="b-today"><div class="b-h"><h2>Today</h2><button class="link" data-act="b-day" data-v="">Another day</button></div><div class="b-form"><label for="bw">Weight in kg<input class="field" id="bw" inputmode="decimal" autocomplete="off" enterkeyhint="next" placeholder="' + lw + '" value="' + esc(v(draft.bw, a)) + '"></label><label for="bf">Body fat in %<input class="field" id="bf" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="' + lf + '" value="' + esc(v(draft.bf, b)) + '"></label><button class="btn main" data-act="bwsave">' + (sure ? 'Save anyway' : a !== '' || b !== '' ? 'Update' : 'Save') + '</button></div><p class="err" id="bwerr" role="alert"></p><p class="b-live" id="b-live">' + (live(v(draft.bw, a), v(draft.bf, b)) || HINT) + '</p></section>';
  }
  function live(a, b) { a = toNum(a); b = toNum(b); return a > 25 && a < 350 && b >= 2 && b <= 70 ? madeText(a, b) : ''; }
  ['bw', 'bf'].forEach(i => Kit.typing(i, v => { draft[i] = v; if (sure) { sure = ''; const b = document.querySelector('[data-act=bwsave]'); if (b) b.textContent = 'Save'; } const e = UI.$('bwerr'), l = UI.$('b-live'); if (e) e.textContent = ''; if (l) l.textContent = live(UI.$('bw').value, UI.$('bf').value) || HINT; }));

  // How much of the change was fat. Only said when there is enough to go on.
  function story(from) {
    const w = series('weight'), f = series('fat'), t = f.t.filter(q => q.x >= from && at(w.t, q.x) !== null); if (t.length < 4 || dn(t[t.length - 1].x) - dn(t[0].x) < 13) return null;
    const a = t[0], z = t[t.length - 1], wa = at(w.t, a.x), wz = at(w.t, z.x), dw = wz - wa, df = wz * z.y / 100 - wa * a.y / 100, dl = dw - df, k = x => f1(Math.abs(x)) + ' kg'; let s;
    if (Math.abs(dw) < .5) s = Math.abs(df) < .5 ? 'Your weight and your body fat stayed about the same.' : df < 0 ? 'Your weight barely changed, but about ' + k(df) + ' of fat seems to have made place for lean mass.' : 'Your weight barely changed, but you seem to carry about ' + k(df) + ' more fat and less lean mass.';
    else {
      const lost = dw < 0, part = df / dw, word = lost ? 'lost' : 'gained';
      s = 'You ' + word + ' about ' + k(dw) + '. ' + (part <= .1 ? (lost ? 'The readings do not show that it was fat.' : 'Hardly any of it looks like fat.') : part >= .95 ? 'It looks like nearly all of it was fat' + (lost ? ', and your lean mass held up.' : '.') : part >= .7 ? 'Most of it looks like fat.' : part >= .4 ? 'It looks like a mix of fat and lean mass.' : 'Most of it looks like lean mass.');
    }
    return {say: s, w: dw, fat: df, lean: dl, from: a.x, to: z.x};
  }
  const near = (g, p) => { const l = p.map(q => q.y); return l.length && g > Math.min(...l) - 6 && g < Math.max(...l) + 6 ? {goal: g, gn: 'Goal ' + f1(g) + ' kg'} : {}; };
  function mainCard() {
    const w = series('weight'), f = series('fat'), all = w.p.length + f.p.length; if (!all) return '';
    const from = period === '0' ? '' : shift(today(), -Number(period)), cut = l => l.filter(q => q.x >= from), wp = cut(w.p), fp = cut(f.p), first = [w.p[0], f.p[0]].filter(Boolean).map(q => q.x).sort()[0];
    let ahead = null; try { ahead = F.weightForecast ? F.weightForecast() : null; } catch (e) { ahead = null; }
    const goalKg = Food.set().goal.kg, line = (name, u, tone, p, s, more) => (p.length > 3 ? [{n: 'Readings', u: u, p: p, kind: 'dot', tone: 'r-c3'}, Object.assign({n: name + ', trend', u: u, p: cut(s.t), tone: tone, plain: 1}, more)] : p.length ? [Object.assign({n: name, u: u, p: p, tone: tone}, more)] : []);
    const list = ahead && Array.isArray(ahead.ahead) ? ahead.ahead.filter(q => dn(q.x) - dn(today()) <= (period === '30' ? 14 : period === '90' ? 35 : 90)) : [];
    const chart = wp.length + fp.length > 1 ? Kit.chart(line('Weight', 'kg', 't0', wp, w, Object.assign(goalKg ? near(goalKg, wp) : {}, list.length ? {ahead: list} : {})).concat(line('Body fat', '%', 't3', fp, f)), {key: 'body', from: from && first < from ? from : undefined, to: list.length && wp.length ? list[list.length - 1].x : undefined}) : '<p class="b-none">' + (all > 1 ? 'No readings in this period. Choose a longer one.' : 'The chart starts after your second reading.') + '</p>';
    const m = made(), st = story(from), t = Coach.trend(S().body, new Date()), pace = t ? (Math.abs(t.rate) < .05 ? 'Your weight is steady over the last weeks.' : (t.rate < 0 ? 'Losing ' : 'Gaining ') + n2(Math.abs(t.rate)) + ' kg a week over the last 4 weeks.') : '', what = ahead ? (typeof ahead === 'string' ? ahead : ahead.say || pace) : pace;
    return '<section class="card" data-k="b-main"><h2>Weight and body fat</h2>' + Kit.chips(PER, 'b-per', period) + chart + (what ? '<p class="b-say">' + esc(what) + '</p>' : '') + '</section>' +
      (m ? '<section class="card" data-k="b-made"><h2>What you are made of</h2><svg class="b-split" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="t1" width="' + (100 - m.p - .8).toFixed(1) + '" height="10"/><rect class="t3" x="' + (100 - m.p).toFixed(1) + '" width="' + m.p.toFixed(1) + '" height="10"/></svg><div class="b-legend"><div><i class="t1"></i><span>Lean mass<b>' + f1(m.lean) + ' kg</b></span></div><div><i class="t3"></i><span>Fat mass<b>' + f1(m.fat) + ' kg</b></span></div></div>' +
        (st ? '<h3 class="b-h3">Change over ' + IN[period] + '</h3><div class="b-three"><div>Weight<b>' + sign(Math.round(st.w * 10) / 10, ' kg') + '</b></div><div>Fat<b>' + sign(Math.round(st.fat * 10) / 10, ' kg') + '</b></div><div>Lean<b>' + sign(Math.round(st.lean * 10) / 10, ' kg') + '</b></div></div><p class="b-say">' + st.say + '</p><p class="b-fine">An estimate. Lean mass is muscle, but also water and organs, and a watch can be a few % off. Trust the direction over weeks, not one day.</p>' : '<p class="b-fine">After two weeks with a few body fat readings, this also shows whether a change was mostly fat or not.</p>') + '</section>' : '');
  }
  const HINT = 'Fill in one or both.';
  const goalCard = () => { const g = S().prefs.goal || '', kg = Food.set().goal.kg; return '<section class="card" data-k="b-goal"><div class="b-h"><h2>Your goal</h2>' + (F.setting ? '<button class="link" data-act="b-pace">' + (kg ? 'Goal ' + f1(kg) + ' kg' : 'Pace and weight') + '</button>' : '') + '</div><p>The advice in the app takes it into account.</p><div class="chips b-goal">' + [['cut', 'Lose weight'], ['', 'Stay the same'], ['build', 'Build muscle']].map(x => '<button data-act="goal" data-v="' + x[0] + '" aria-pressed="' + (g === x[0]) + '">' + x[1] + '</button>').join('') + '</div></section>'; };
  acts['b-pace'] = () => F.setting('goal');
  const mrow = (d, e, act) => '<button class="b-row" data-act="' + act + '" data-v="' + esc(d.k) + '"><span class="b-ri">' + ic(icon(d)) + '</span><span class="b-rn"><b>' + esc(d.n) + '</b>' + (e ? '<small>' + ago(e.d) + (e.n > 1 ? ' · ' + e.n.toLocaleString('en') + ' readings' : '') + '</small>' : '') + '</span>' + (e ? '<em>' + esc(say(d, e)) + '</em>' : ic('next', 'b-go')) + '</button>';
  function otherCard() {
    const l = newest(), have = Object.keys(l).filter(k => k !== 'weight' && k !== 'fat').sort((a, b) => (l[a].d < l[b].d ? 1 : -1)).slice(0, 6);
    return '<section class="card" data-k="b-other"><h2>Other measurements</h2>' + (have.length ? '<div class="b-rows">' + have.map(k => mrow(Food.bioDef(k), l[k], 'b-open')).join('') + '</div>' : '<p>Waist, blood pressure, sleep, blood tests, mood and more. Each gets its own chart.</p>') + '<div class="row"><button class="btn" data-act="b-add">Add or see all</button><button class="btn" data-act="b-import">Read from a file</button></div></section>';
  }
  function entriesCard() {
    const by = {}; series('weight').p.forEach(q => { by[q.x] = {kg: q.y}; }); series('fat').p.forEach(q => { (by[q.x] = by[q.x] || {}).fat = q.y; }); const l = Object.keys(by).sort().reverse(); if (!l.length) return '';
    return '<section class="card" data-k="b-all"><h2>All entries</h2><ul class="b-ent">' + l.slice(0, rows).map(d => '<li data-k="' + d + '"><button class="b-er" data-act="b-day" data-v="' + d + '" aria-label="Change ' + date(d) + '"><span>' + Kit.dayName(d) + '</span><b>' + (by[d].kg ? f1(by[d].kg) + ' kg' : '–') + '</b><b>' + (by[d].fat ? f1(by[d].fat) + '%' : '–') + '</b></button><button class="b-x" data-act="bwdelete" data-v="' + d + '" aria-label="Remove ' + date(d) + '">' + ic('close') + '</button></li>').join('') + '</ul>' + (l.length > rows ? '<button class="btn wide" data-act="b-older">Show older</button>' : '') + '</section>';
  }
  F.bodyPart = () => { requestAnimationFrame(() => fill(UI.$('view'))); return '<div class="b-root"><div class="b-cols"><div class="b-l"><div class="b-tiles">' + tile('weight', 'Weight', 'kg', 't0') + tile('fat', 'Body fat', '%', 't3') + '</div>' + formCard() + mainCard() + '</div><div class="b-r">' + goalCard() + (F.fastRow ? F.fastRow() : '') + photoCard() + otherCard() + entriesCard() + '</div></div></div>'; };

  // ------------------------------------------------------------ saving weight and body fat together
  // The entries of body fat on a day: one stays, the last.
  function putFat(w, d, v) { const doc = w(Food.year(d)), l = Object.keys(doc.e).filter(i => doc.e[i].k === 'fat' && doc.e[i].d === d); if (v === null) { l.forEach(i => delete doc.e[i]); return; } l.slice(0, -1).forEach(i => delete doc.e[i]); const i = l[l.length - 1]; if (i) doc.e[i] = Object.assign({}, doc.e[i], {v: v}); else doc.e[Food.id('b')] = {k: 'fat', d: d, t: d === today() ? Kit.now() : '', v: v}; }
  const badKg = 'Type your weight in kg, such as 72.4.', badFat = 'Type your body fat in %, such as 18.5.';
  // A jump that is hard to believe is asked about once, never refused.
  function odd(k, v, d) { const p = series(k).p.filter(q => q.x !== d && Math.abs(dn(q.x) - dn(d)) <= 30), z = p.sort((a, b) => Math.abs(dn(a.x) - dn(d)) - Math.abs(dn(b.x) - dn(d)))[0]; if (!z || Math.abs(v - z.y) <= (k === 'weight' ? Math.max(4, z.y * .06) : 7)) return ''; return 'That is ' + num(Math.round(Math.abs(v - z.y) * 10) / 10) + (k === 'weight' ? ' kg ' : ' points ') + (v > z.y ? 'more' : 'less') + ' than on ' + date(z.x) + '. Is it right?'; }
  // Reads both boxes. Gives {kg, fat, ask}, or {bad} with what to say.
  function both(iw, ib, d) {
    const a = readNum(iw), b = readNum(ib);
    if (Number.isNaN(a) || (a !== '' && (a < 25 || a > 350)) || (a === '' && b === '')) return {bad: badKg}; if (Number.isNaN(b) || (b !== '' && (b < 2 || b > 75))) return {bad: badFat};
    const ask = [a === '' ? '' : odd('weight', a, d), b === '' ? '' : odd('fat', b, d)].filter(Boolean).join(' '); return {kg: a, fat: b, ask: ask};
  }
  function saveBoth(r, d) { const old = S().body.find(x => x.t === d), same = r.kg === '' || (old && old.kg === r.kg); commit(same ? null : withKg(d, r.kg), r.fat === '' ? null : w => putFat(w, d, r.fat), (r.kg !== '' && r.fat !== '' ? 'Weight and body fat' : r.kg !== '' ? 'Body weight' : 'Body fat') + ' saved'); }

  // Any day: change or add both.
  let dd = null;
  function dayPanel(d) {
    const z = d || shift(today(), -1), get = x => ({kg: (S().body.find(q => q.t === x) || {kg: ''}).kg, fat: (series('fat').p.find(q => q.x === x) || {y: ''}).y});
    dd = Object.assign({d: z, was: d, sure: 0}, get(z));
    Kit.open({id: 'b-day', title: d ? Kit.dayName(d) : 'Another day', focus: d ? '' : 'b-kg', html: () => '<label class="lab" for="b-on">Day<input class="field" type="date" id="b-on" max="' + today() + '" value="' + dd.d + '"></label><div class="pair">' + Kit.box('b-kg', 'Weight in kg', dd.kg, {mode: 'decimal'}) + Kit.box('b-pf', 'Body fat in %', dd.fat, {mode: 'decimal'}) + '</div><p class="err" id="b-err" role="alert">' + (dd.err || '') + '</p><div class="row">' + (dd.was ? '<button class="btn bad" data-act="b-daydel">Remove</button>' : '') + '<button class="btn main" data-act="b-daysave">' + (dd.sure ? 'Save anyway' : 'Save') + '</button></div>'});
  }
  const quiet = () => { if (dd && (dd.sure || dd.err)) { dd.sure = 0; dd.err = ''; Kit.swap(); } };
  Kit.typing('b-kg', v => { dd.kg = v; quiet(); }); Kit.typing('b-pf', v => { dd.fat = v; quiet(); });
  Kit.typing('b-on', v => { if (!dd || !v) return; dd.d = v; dd.sure = 0; dd.err = ''; if (!dd.was) { const k = S().body.find(q => q.t === v), f = series('fat').p.find(q => q.x === v); if (k) dd.kg = k.kg; if (f) dd.fat = f.y; } Kit.swap(); });

  Object.assign(acts, {
    bwsave: () => {
      const r = both('bw', 'bf', today()), key = r.kg + '|' + r.fat, b = document.querySelector('[data-act=bwsave]'); if (r.bad || (r.ask && sure !== key)) { sure = r.bad ? '' : key; UI.$('bwerr').textContent = r.bad || r.ask; if (sure) b.textContent = 'Save anyway'; return; }
      sure = ''; draft = {}; const f = document.activeElement; if (f && /^b[wf]$/.test(f.id)) f.blur(); saveBoth(r, today()); UI.$('bwerr').textContent = ''; Motion.buzz(10);
      document.querySelectorAll('.b-tile > b').forEach((x, i) => { if ([r.kg, r.fat][i] !== '') Motion.pop(x); });
    },
    bwdelete: b => { const d = b.dataset.v, f = series('fat').p.some(q => q.x === d), k = S().body.some(x => x.t === d); if (d === today()) draft = {}; commit(k ? withKg(d, null) : null, f ? w => putFat(w, d, null) : null, 'Entry removed'); },
    'b-day': b => dayPanel(b.dataset.v),
    'b-daysave': () => {
      if (!dd.d || dd.d > today()) { dd.err = 'Choose a day that has been.'; return Kit.swap(); } const r = both('b-kg', 'b-pf', dd.d); if (r.bad || (r.ask && !dd.sure)) { dd.err = r.bad || r.ask; if (!r.bad) dd.sure = 1; return Kit.swap(); }
      const from = dd.was, d = dd.d; draft = {}; UI.close();
      // Moved to another day: it leaves the old one.
      if (from && from !== d) commit((r.kg === '' ? S().body : withKg(d, r.kg)).filter(x => x.t !== from), w => { putFat(w, from, null); if (r.fat !== '') putFat(w, d, r.fat); }, 'Moved to ' + date(d)); else if (from) commit(withKg(d, r.kg === '' ? null : r.kg), w => putFat(w, d, r.fat === '' ? null : r.fat), 'Saved'); else saveBoth(r, d);
    },
    'b-daydel': () => { const d = dd.was; UI.close(); acts.bwdelete({dataset: {v: d}}); },
    'b-per': b => { period = b.dataset.v; UI.draw(); }, 'b-older': () => { rows += 30; UI.draw(); }, 'b-open': b => F.measure({k: b.dataset.v, look: true, day: b.dataset.day}), 'b-add': () => F.measure({}), 'b-import': () => F.importBody()
  });
  document.addEventListener('keydown', e => { if (e.key !== 'Enter' || UI.panel) return; if (e.target.id === 'bw' && UI.$('bf')) { e.preventDefault(); UI.$('bf').focus(); } else if (e.target.id === 'bf') { e.preventDefault(); acts.bwsave(); } });
  document.addEventListener('focusin', e => { if (/^(bw|bf|b-v2?|b-kg|b-pf)$/.test(e.target.id) && e.target.value) e.target.select(); });

  // ------------------------------------------------------------ one measurement: add, chart, all readings
  // Between these it is saved without a question.
  const USUAL = {weight: [30, 250], fat: [4, 55], waist: [50, 160], muscle: [10, 70], ffm: [25, 120], tbw: [35, 75], height: [120, 220], chest: [60, 160], bust: [60, 160], hip: [60, 170], neck: [25, 60], bicep: [18, 60], uarm: [18, 60], forearm: [15, 45], wrist: [12, 25], thigh: [30, 95], calf: [22, 60], temp: [35, 41], tempv: [-3, 3], skin: [25, 40], ready: [0, 100], recov: [0, 100], bp: [80, 200], bp2: [45, 125], hr: [35, 210], rhr: [32, 110], hrv: [5, 250], spo2: [85, 100], vo2: [15, 90], resp: [6, 40], pwv: [3, 20],
    glu: [2.5, 20], ketb: [0, 8], ketr: [0, 100], ketu: [0, 16], hba: [3.5, 14], insulin: [1, 60], tc: [2, 10], ldl: [.5, 8], hdl: [.4, 4], tg: [.2, 8], ferr: [5, 700], hb: [7, 20], vd: [10, 250], crp: [0, 100], sleep: [2, 14], sscore: [0, 100], deep: [0, 5], rem: [0, 5], light: [0, 9], awake: [0, 5]};
  let m = null, ownD = null, q = '', per2 = '90';
  const freshM = (k, day) => ({k: k, d: day || today(), t: !day || day === today() ? Kit.now() : '', v: '', v2: '', x: '', id: null, sure: 0, err: '', n: 20});
  // k: which one, or nothing to choose. day: on which day. look: to look at it, so the keyboard stays away.
  F.measure = o => { o = o || {}; q = ''; if (o.k) { m = freshM(o.k, o.day); Kit.open(panelOf(o.look ? '' : 'close', o.day)); return; } Kit.open({id: 'b-pick', title: 'Measurements', wide: true, day: o.day, html: pickHtml}); };
  function pickHtml() {
    const l = newest(), t = q.trim().toLowerCase(), defs = Food.bioDefs(), row = d => mrow(d, l[d.k], 'b-m'), have = Object.keys(l).sort((a, b) => (l[a].d < l[b].d ? 1 : l[a].d > l[b].d ? -1 : 0)).slice(0, 6).map(Food.bioDef);
    let h = '<label class="b-find">' + ic('search') + '<input class="field" id="b-q" type="search" placeholder="Search" aria-label="Search measurements" autocomplete="off" value="' + esc(q) + '"></label>';
    if (t) { const r = defs.filter(d => (d.n + ' ' + d.g + ' ' + (ALSO[d.k] || '')).toLowerCase().includes(t)); h += r.length ? '<div class="b-rows">' + r.map(row).join('') + '</div>' : '<p class="b-none">Nothing called that. You can make your own.</p>'; }
    else { if (have.length) h += '<h3>Recent</h3><div class="b-rows">' + have.map(row).join('') + '</div>'; ['Your own', 'Body', 'Heart', 'Sleep', 'Mind', 'Blood tests'].forEach(g => { const r = defs.filter(d => d.g === g && !have.some(x => x.k === d.k)); if (r.length) h += '<h3>' + g + '</h3><div class="b-rows">' + r.map(row).join('') + '</div>'; }); }
    return h + '<button class="btn wide" data-act="b-own" data-v="">Make your own measurement</button><button class="btn wide" data-act="b-import">Read from a file</button>';
  }
  const ALSO = {fat: 'percentage', muscle: 'mass', ffm: 'lean', tbw: 'water', bp: 'pressure systolic diastolic', hr: 'pulse', rhr: 'pulse', spo2: 'saturation spo2', glu: 'sugar', hba: 'sugar', tc: 'lipids', ldl: 'lipids', hdl: 'lipids', tg: 'lipids', ferr: 'iron', vd: 'vitamin', bicep: 'arm', stool: 'poop bristol toilet', temp: 'fever'};
  Kit.typing('b-q', v => { q = v; Kit.swap(); });
  // then: '' stays, 'close' closes after saving, 'pop' goes back to the list.
  function panelOf(then, day) { const d = Food.bioDef(m.k); return {id: 'b-m', wide: !then, then: then, day: day, title: d.n, side: d.own ? '<button class="pb" data-act="b-own" data-v="' + esc(d.k) + '" aria-label="Rename or remove this measurement">' + ic('edit') + '</button>' : '', focus: then && !scaleOf(d) ? 'b-v' : '', html: () => measureHtml(d)}; }
  function fields(d) {
    const s = scaleOf(d), kg = d.k === 'weight', unit = d.u && !s ? (d.u === '/100' ? ', 0 to 100' : d.u === 'h' ? ' in hours' : d.u === '/min' ? ', times a minute' : ' in ' + d.u) : '', z = newest()[d.k];
    return (s ? '<div class="b-scale' + (s.length > 5 ? ' long' : '') + '" role="group" aria-label="' + esc(d.n) + '">' + s.map((w, i) => '<button data-act="b-s" data-v="' + (i + 1) + '" aria-pressed="' + (Number(m.v) === i + 1) + '"><b>' + (i + 1) + '</b>' + (w === String(i + 1) ? '' : '<span>' + w + '</span>') + '</button>').join('') + '</div>'
      : d.k === 'bp' ? '<div class="pair">' + Kit.box('b-v', 'Upper, in mmHg', m.v, {mode: 'decimal', hint: z ? num(z.v) : '120'}) + Kit.box('b-v2', 'Lower, in mmHg', m.v2, {mode: 'decimal', hint: z && z.v2 ? num(z.v2) : '80'}) + '</div>'
        : Kit.box('b-v', d.n + unit, m.v, {mode: d.k === 'tempv' || d.u === 'h' ? 'text' : 'decimal', hint: d.u === 'h' ? '7.5 or 7:30' : z ? num(z.v) : ''})) +
      '<div class="pair">' + Kit.box('b-d', 'Day', m.d, {type: 'date'}) + (kg ? '' : Kit.box('b-t', 'Time', m.t, {type: 'time'})) + '</div>' + (kg ? '' : Kit.box('b-x', 'Note', m.x, {hint: 'If you like'})) + '<p class="err" id="b-err" role="alert">' + esc(m.err) + '</p>';
  }
  function measureHtml(d) {
    const l = Food.bios(d.k).reverse(), s = series(d.k), z = l[0], mv = moved(d.k, 28), scale = scaleOf(d), from = per2 === '0' ? '' : shift(today(), -Number(per2)), p = s.p.filter(x => x.x >= from), many = p.length > 14 && !scale && d.k !== 'bp', unit = d.u || ' ', tone = d.k === 'fat' ? 't3' : 't0';
    const lines = d.k === 'bp' ? [{n: 'Upper', u: unit, p: p, tone: 't0'}, {n: 'Lower', u: unit, p: p.filter(x => x.z).map(x => ({x: x.x, y: Math.round(x.z)})), tone: 't1'}] : many ? [{n: 'Readings', u: unit, p: p, kind: 'dot', tone: 'r-c3'}, {n: 'Trend', u: unit, p: s.t.filter(x => x.x >= from), tone: tone, plain: 1}] : [{n: d.n, u: unit, p: p, tone: tone}];
    const top = z ? '<div class="b-now"><b>' + esc(say(d, z)) + '</b><span>' + ago(z.d) + (mv && !scale && Math.abs(mv.by) >= .05 && d.u !== 'h' ? ' · ' + sign(Math.round(mv.by * 10) / 10) + (mv.full ? ' in 4 weeks' : ' since ' + date(mv.from)) : '') + '</span></div>' : '';
    return top + '<div class="b-new">' + fields(d) + '<button class="btn main wide" data-act="b-save">' + (m.sure ? 'Save anyway' : 'Save') + '</button></div>' + (l.length > 1 ? '<div class="b-ch">' + Kit.chips(PER, 'b-per2', per2) + (p.length > 1 ? Kit.chart(lines, {key: 'm'}) : '<p class="b-none">Fewer than two days in this period. Choose a longer one.</p>') + '</div>' : '') +
      (l.length ? '<h3>All readings</h3><div class="b-rows">' + l.slice(0, m.n).map(e => '<button class="b-row" data-k="' + esc(e.id) + '" data-act="b-edit" data-v="' + esc(e.id) + '"><span class="b-rn"><b>' + esc(say(d, e)) + '</b><small>' + Kit.dayName(e.d) + esc((e.t ? ', ' + e.t : '') + (e.x ? ' · ' + e.x : '')) + '</small></span>' + ic('edit', 'b-go') + '</button>').join('') + '</div>' + (l.length > m.n ? '<button class="btn wide" data-act="b-more">Show older</button>' : '') : '');
  }
  const off = f => v => { if (!m) return; m[f] = v; if (m.sure || m.err) { m.sure = 0; m.err = ''; Kit.swap(); } };
  [['b-v', 'v'], ['b-v2', 'v2'], ['b-d', 'd'], ['b-t', 't'], ['b-x', 'x']].forEach(([i, f]) => Kit.typing(i, off(f)));
  // The value typed: a number, or hours and minutes.
  const read = (d, t) => { const h = d.u === 'h' && /^\s*(\d{1,2})\s*[:h]\s*(\d{0,2})\s*(m(in)?)?\s*$/i.exec(String(t)); return h ? Math.round((Number(h[1]) + Number(h[2] || 0) / 60) * 100) / 100 : toNum(t); };
  function check(d) {
    const v = read(d, m.v), v2 = d.k === 'bp' ? toNum(m.v2) : ''; if (v === '' || Number.isNaN(v)) return {bad: scaleOf(d) ? 'Choose one first.' : d.u === 'h' ? 'Type hours, such as 7.5 or 7:30.' : 'Type a number.'};
    if (d.k === 'bp' && (v2 === '' || Number.isNaN(v2))) return {bad: 'Type both numbers, such as 120 and 80.'}; if (v2 !== '' && v2 >= v) return {bad: 'The upper number is the higher one.'}; if (d.k === 'weight' && (v < 25 || v > 350)) return {bad: badKg}; if (d.k !== 'tempv' && !d.own && v < 0) return {bad: 'This cannot be below zero.'};
    if (!m.d || m.d > today()) return {bad: 'Choose a day that has been.'};
    const out = (x, k) => USUAL[k] && (x < USUAL[k][0] || x > USUAL[k][1]) ? num(x) + ' is outside the usual ' + num(USUAL[k][0]) + ' to ' + num(USUAL[k][1]) + '. Is it right?' : ''; return {v: v, v2: v2, ask: out(v, d.k) || (v2 !== '' ? out(v2, 'bp2') : '') || (d.k === 'weight' || d.k === 'fat' ? odd(d.k, v, m.d) : '')};
  }
  // e: the reading that is being changed, or nothing for a new one.
  function store(d, r, e) {
    draft = {}; if (d.k === 'weight') { commit(withKg(m.d, r.v).filter(x => !e || x.t === m.d || x.t !== e.d), null, 'Body weight saved'); return; }
    const x = {k: d.k, d: m.d, t: m.t || '', v: r.v}; if (r.v2 !== '') x.v2 = r.v2; if (m.x.trim()) x.x = m.x.trim().slice(0, 300);
    commit(null, w => { if (e) delete w(Food.year(e.d)).e[e.id]; w(Food.year(m.d)).e[e ? e.id : Food.id('b')] = x; }, d.n + ' saved');
  }
  Object.assign(acts, {
    'b-m': b => { const day = Kit.top() && Kit.top().day; m = freshM(b.dataset.v, day); Kit.push(panelOf('pop', day)); }, 'b-per2': b => { per2 = b.dataset.v; Kit.swap(); }, 'b-more': () => { m.n += 50; Kit.swap(); }, 'b-s': b => { m.v = b.dataset.v; m.err = ''; Kit.swap(); },
    'b-save': () => {
      const p = Kit.top(), d = Food.bioDef(m.k), r = check(d); if (r.bad || (r.ask && !m.sure)) { m.err = r.bad || r.ask; m.sure = r.bad ? 0 : 1; Kit.swap(); return; }
      store(d, r, m.id ? m.old : null); Motion.buzz(10); const f = document.activeElement; if (f) f.blur(); if (p.then === 'close') UI.close(); else if (p.then === 'pop') Kit.pop(); else { m = freshM(m.k, p.day); Kit.swap(); }
    },
    'b-edit': b => { const e = Food.bios(m.k).find(x => x.id === b.dataset.v); if (e) editPanel(e, m.k); },
    'b-del': () => { const e = m.old, d = Food.bioDef(m.k), p = Kit.top(); draft = {}; if (p.solo) UI.close(); else Kit.pop(); if (d.k === 'weight') commit(withKg(e.d, null), null, 'Entry removed'); else commit(null, w => { delete w(Food.year(e.d)).e[e.id]; }, d.n + ' removed'); if (Kit.depth) Kit.swap(); }
  });
  function editPanel(e, k, solo) {
    const d = Food.bioDef(k), before = m; m = Object.assign(freshM(k), {d: e.d, t: e.t || '', v: n2(e.v), v2: e.v2 ? n2(e.v2) : '', x: e.x || '', id: e.id, old: e});
    const p = {id: 'b-edit', title: d.n, solo: solo, then: solo ? 'close' : 'pop', off: () => { m = before || m; }, html: () => fields(d) + '<div class="row"><button class="btn bad" data-act="b-del">Remove</button><button class="btn main" data-act="b-save">' + (m.sure ? 'Save anyway' : 'Save') + '</button></div>'}; if (solo) Kit.open(p); else Kit.push(p);
  }

  // ---- your own measurements
  function ownPanel(k) {
    const d = k ? Food.bioDef(k) : {n: q.trim(), u: ''}; ownD = {k: k, n: d.n, u: d.u || '', err: '', ask: 0};
    Kit.push({id: 'b-own', title: k ? 'Change measurement' : 'Your own measurement', focus: 'b-on-n', html: () => Kit.box('b-on-n', 'Name', ownD.n, {hint: 'Left thigh, pain, steps'}) + Kit.box('b-on-u', 'Unit', ownD.u, {hint: 'cm, minutes, 1–5'}) + Kit.chips(['kg', 'cm', '%', 'h', 'min', '1–5'].map(x => [x, x]), 'b-unit', ownD.u) + '<p class="err" role="alert">' + esc(ownD.err) + '</p>' + (ownD.ask ? '<p class="sub gap">This also removes its ' + (ownD.ask === 1 ? 'one reading' : ownD.ask + ' readings') + '.</p>' : '') + '<div class="row">' + (k ? '<button class="btn bad" data-act="b-owndel">' + (ownD.ask ? 'Remove all' : 'Remove') + '</button>' : '') + '<button class="btn main" data-act="b-ownsave">Save</button></div>'});
  }
  Kit.typing('b-on-n', v => { ownD.n = v; }); Kit.typing('b-on-u', v => { ownD.u = v; });
  Object.assign(acts, {
    'b-own': b => ownPanel(b.dataset.v), 'b-unit': b => { ownD.u = b.dataset.v; Kit.swap(); },
    'b-ownsave': () => {
      const n = ownD.n.trim().slice(0, 60), u = ownD.u.trim().slice(0, 16), k = ownD.k || Food.id('u'); if (!n) { ownD.err = 'Give it a name.'; return Kit.swap(); } if (Food.bioDefs().some(d => d.k !== k && d.n.toLowerCase() === n.toLowerCase())) { ownD.err = 'There is already one called that.'; return Kit.swap(); }
      const old = !!ownD.k; Kit.run(w => { w('set').bio[k] = {n: n, u: u}; }, n + ' saved'); q = ''; if (old) { Kit.pop(); const t = Kit.top(); if (t && t.id === 'b-m') { Object.assign(t, panelOf(t.then, t.day)); Kit.swap(); } } else { m = freshM(k); Kit.pop(); Kit.push(panelOf('pop')); }
    },
    'b-owndel': () => { const k = ownD.k, n = Food.bios(k).length; if (n && !ownD.ask) { ownD.ask = n; return Kit.swap(); } const nm = Food.bioDef(k).n; Kit.run(w => { delete w('set').bio[k]; Object.keys(Food.all()).filter(x => /^bio-/.test(x)).forEach(x => { if (Object.values(Food.all()[x].e).some(e => e.k === k)) { const e = w(x).e; Object.keys(e).forEach(i => { if (e[i].k === k) delete e[i]; }); } }); }, nm + ' removed'); if (Kit.depth > 2) Kit.pop(2); else UI.close(); }
  });

  // ---- the rows of one day, for the diary
  F.dayBody = day => {
    const l = Object.entries((Food.all()[Food.year(day)] || {e: {}}).e).filter(([, e]) => e.d === day && e.k !== 'weight').map(([i, e]) => Object.assign({id: i}, e)).sort((a, b) => ((a.t || '') < (b.t || '') ? -1 : 1)), w = S() && S().body.find(x => x.t === day), ph = photos().filter(p => p.d === day);
    if (w) l.unshift({id: 'w' + day, k: 'weight', d: day, v: w.kg}); if (!l.length && !ph.length) return '';
    return '<ul class="rows b-day">' + l.map(e => { const d = Food.bioDef(e.k); return '<li data-k="' + esc(e.id) + '"><button class="b-row" data-act="b-dayedit" data-v="' + esc(e.id) + '" data-day="' + day + '"><span class="b-ri">' + ic(icon(d)) + '</span><span class="b-rn"><b>' + esc(d.n) + '</b>' + (e.t || e.x ? '<small>' + esc([e.t, e.x].filter(Boolean).join(' · ')) + '</small>' : '') + '</span><em>' + esc(say(d, e)) + '</em></button></li>'; }).join('') +
      (ph.length ? '<li data-k="ph"><button class="b-row" data-act="b-photos"><span class="b-ri">' + ic('camera') + '</span><span class="b-rn"><b>' + (ph.length === 1 ? 'Progress photo' : ph.length + ' progress photos') + '</b></span>' + ic('next', 'b-go') + '</button></li>' : '') + '</ul>';
  };
  acts['b-dayedit'] = b => { const day = b.dataset.day, e = Food.onDay(day).find(x => x.id === b.dataset.v); if (e) editPanel(e, e.k, true); };

  // ------------------------------------------------------------ reading files
  // Commas, semicolons or tabs; text in quotes may hold them too.
  function table(text) {
    const t = text.replace(/^\uFEFF/, ''), head = t.slice(0, 4000).split(/\r?\n/).slice(0, 6), count = c => Math.max(...head.map(l => l.split(c).length)), sep = count('\t') > 1 ? '\t' : count(';') > 1 && count(';') >= count(',') / 2 ? ';' : ',';
    if (!t.includes('"')) return t.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(sep).map(x => x.trim()));
    const out = []; let row = [], cur = '', inq = false;
    for (let i = 0; i < t.length; i++) { const c = t[i]; if (inq) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else inq = false; } else cur += c; } else if (c === '"') inq = true; else if (c === sep) { row.push(cur.trim()); cur = ''; } else if (c === '\n') { row.push(cur.trim()); if (row.some(Boolean)) out.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c; }
    row.push(cur.trim()); if (row.some(Boolean)) out.push(row); return out;
  }
  const p2 = x => String(x).padStart(2, '0'), stamp = ms => { const d = new Date(ms); return {d: d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()), t: p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()), ms: ms}; }, local = ms => stamp(ms - new Date(ms).getTimezoneOffset() * 6e4);
  const shiftOf = z => { const k = /([+-])\s*(\d\d?):?(\d\d)?/.exec(z || ''); return k ? (k[1] === '-' ? -1 : 1) * (Number(k[2]) * 60 + Number(k[3] || 0)) * 6e4 : /utc|gmt|^z$/i.test(z || '') ? 0 : null; };
  // o: {utc: written in world time, off: '+0100' of that moment, us: month first}. Gives {d, t} on the clock of that place.
  function when(s, o) {
    s = String(s || '').trim(); o = o || {}; let k;
    if (/^\d{10}(\d{3})?$/.test(s)) { const ms = Number(s) * (s.length === 10 ? 1000 : 1), off = shiftOf(o.off); return off === null ? local(ms) : stamp(ms + off); }
    if ((k = /^(\d{4})[-/.](\d\d?)[-/.](\d\d?)(?:[T ,]+(\d\d?):(\d\d)(?::(\d\d)(?:[.,]\d+)?)?\s*(Z|UTC)?)?/.exec(s))) {
      const ms = Date.UTC(+k[1], k[2] - 1, +k[3], +(k[4] || 0), +(k[5] || 0), +(k[6] || 0)); if (+k[2] > 12 || +k[3] > 31) return null; if (k[4] && (o.utc || k[7])) { const off = shiftOf(o.off); return off === null ? local(ms) : stamp(ms + off); } const r = stamp(ms); if (!k[4]) r.t = ''; return r;
    }
    if ((k = /^(\d\d?)[-/. ](\d\d?)[-/. ](\d{4}|\d\d)(?:[T ,]+(\d\d?):(\d\d)(?::\d\d)?\s*([ap]m)?)?$/i.exec(s))) { const a = +k[1], b = +k[2], day = o.us ? b : a, mon = o.us ? a : b; if (mon > 12 && !o.any || day > 31 || !mon || !day) return null; let h = +(k[4] || 0); if (k[6]) h = h % 12 + (/p/i.test(k[6]) ? 12 : 0); const r = stamp(Date.UTC(k[3].length === 2 ? 2000 + +k[3] : +k[3], mon - 1, day, h, +(k[5] || 0))); if (!k[4]) r.t = ''; return r; }
    if (/[a-z]{3}/i.test(s) && /\d{4}/.test(s) && s.length < 40) { const d = new Date(s); if (!Number.isNaN(d.getTime())) return Object.assign(local(d.getTime()), /\d:\d/.test(s) ? {} : {t: ''}); }
    return null;
  }
  const RULES = [['fat', /^(body )?fat( (percentage|percent|rate|ratio))?$|body ?fat(?! mass)|^bf$/], ['muscle', /skeletal muscle mass/], ['muscle', /muscle mass/], ['ffm', /fat free mass|lean (body )?mass|^lean$/], ['tbw', /(total )?body water/], ['weight', /^(body ?)?(weight|mass|gewicht|poids)( .*)?$|(average|body) weight/], ['waist', /waist/], ['hip', /^hips?( |$)/], ['neck', /^neck/], ['bpS', /systolic/], ['bpD', /diastolic/], ['rhr', /resting (heart|hr|pulse)|^rhr$/], ['hrv', /hrv|variability|rmssd/], ['hr', /heart ?rate|pulse|^bpm$/], ['spo2', /spo ?2|oxygen/], ['glu', /glucose|blood sugar/], ['hba', /hba1c/], ['skin', /skin temp/], ['temp', /temperature/], ['resp', /respirat|breathing/], ['vo2', /vo2/], ['sscore', /sleep score/], ['deep', /deep/], ['rem', /\brem\b/], ['light', /light sleep/], ['awake', /awake/], ['sleep', /sleep (duration|time|hours)|time asleep|hours slept|^sleep$|total sleep/], ['chest', /^chest/], ['thigh', /^thigh/], ['calf', /^calf/], ['bicep', /bicep/], ['mood', /^mood$/]];
  const clean = h => String(h || '').split('.').pop().toLowerCase().replace(/\(.*?\)|\[.*?\]|[_%-]+/g, ' ').replace(/\b(in )?(kg|lbs?|pounds|bpm|mmhg|cm|mmol\/l|mg\/dl)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const keyOf = (h, names) => { const c = clean(h); if (!c || /goal|target/.test(c)) return ''; const r = RULES.find(x => x[1].test(c)); if (r) return r[0]; const d = names && Food.bioDefs().find(x => x.n.toLowerCase() === c); return d ? d.k : ''; };
  // Every unit becomes the one the app uses. all: the values of the column, to recognise what the file does not say.
  function unitOf(k, head, all) {
    const h = String(head || '').toLowerCase(), big = Math.max(...all.slice(0, 5000)), id = x => x;
    if ((k === 'weight' || k === 'muscle' || k === 'ffm') && /\blbs?\b|pound/.test(h)) return x => x * .45359237; if (k === 'fat' && big <= 1) return x => x * 100; if (k === 'glu' && (/mg/.test(h) || big > 40)) return x => x / 18.016; if ((k === 'temp' || k === 'skin') && (/°f|\(f\)|fahr/.test(h) || big > 60)) return x => (x - 32) / 1.8;
    if (['waist', 'hip', 'neck', 'chest', 'thigh', 'calf', 'bicep'].includes(k) && /\binch|\(in\)|\bin\b/.test(h)) return x => x * 2.54; if (SUM[k]) return big > 2e4 ? x => x / 36e5 : /sec/.test(h) || big > 1500 ? x => x / 3600 : /min/.test(h) || big > 24 ? x => x / 60 : id; return id;
  }
  const HARD = {weight: [25, 350], fat: [2, 75], bp: [50, 280], hr: [25, 250], rhr: [25, 150], spo2: [50, 100], glu: [1, 40], temp: [30, 45], sleep: [.25, 20], tbw: [20, 90], muscle: [5, 120], ffm: [15, 200], sscore: [1, 100]};
  const val = t => { const s = String(t || '').replace(/\s|%/g, ''), h = /^(\d{1,2}):(\d\d)(?::(\d\d))?$/.exec(s); if (h) return +h[1] + h[2] / 60 + (h[3] || 0) / 3600; return /^-?\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? Number(s.replace(/,/g, '')) : null; };
  const SAM = /(weight|blood_pressure|heart_rate|blood_glucose|oxygen_saturation|body_temperature|skin_temperature|hba1c|respiratory_rate|sleep|sleep_stage|waist_circumference)$/;
  // One file → {rows: [{k, d, t, v, v2}], ask: [{col, rows}] (columns the app cannot name), why}
  function readFile(name, text) {
    let t = table(text), sam = ''; const out = {name: name, rows: [], ask: [], why: ''}; if (!t.length) { out.why = 'empty'; return out; }
    if (/^com\.(samsung|sec)/.test(t[0][0]) && !/start_time|create_time/.test(t[0].join())) { sam = t[0][0]; t = t.slice(1); if (!SAM.test(sam)) { out.why = 'nothing the app can use'; return out; } }
    if (!t.length) { out.why = 'empty'; return out; }
    // The line with the names: the first one without a date in it.
    const dated = r => r.findIndex(c => !/^\d+$/.test(c) && when(c, {any: 1}) !== null); let hi = t.slice(0, 8).findIndex(r => r.length > 1 && dated(r) < 0 && r.filter(c => /[a-z]/i.test(c)).length > 1); if (dated(t[0]) >= 0) hi = -1;
    const head = hi >= 0 ? t[hi] : t[0].map(() => ''), data = t.slice(hi + 1), low = head.map(h => h.split('.').pop().toLowerCase().trim().replace(/[ -]/g, '_')), col = n => low.indexOf(n);
    if (!data.length) { out.why = 'empty'; return out; }
    const sleepy = /sleep/.test(sam) || (/sleep/i.test(name) && col('end_time') >= 0 && col('start_time') >= 0);
    let dc = sleepy && col('end_time') >= 0 ? col('end_time') : col('start_time') >= 0 ? col('start_time') : low.findIndex(h => /^(date.*|timestamp|start(_?date)?|datum|day|day_time|measured_at|recorded_at|logged_at)$/.test(h)); if (dc < 0) dc = col('time'); if (dc < 0) dc = dated(data[0]); if (dc < 0) { out.why = 'no dates found'; return out; }
    const tc = low.findIndex((h, i) => i !== dc && /^(time|tijd|uhrzeit)$/.test(h)), oc = low.findIndex(h => /^(time_offset|zone_?offset|offset|utc_offset)$/.test(h)), part = i => data.slice(0, 5000).some(r => { const k = /^(\d\d?)[/.-](\d\d?)[/.-]\d/.exec(r[dc] || ''); return k && +k[i] > 12; }), us = part(2) && !part(1);
    const opt = r => ({utc: !!sam, off: oc >= 0 ? r[oc] : '', us: us}), moment = r => { const x = when(r[dc], opt(r)); if (x && tc >= 0 && !x.t) { const h = /^(\d\d?):(\d\d)(?::\d\d)?\s*([ap]m)?/i.exec(r[tc] || ''); if (h) x.t = p2(h[3] ? +h[1] % 12 + (/p/i.test(h[3]) ? 12 : 0) : +h[1]) + ':' + h[2]; } return x; }, put = (k, x, v, v2) => { const e = {k: k, d: x.d, t: x.t, v: v}; if (v2) e.v2 = v2; out.rows.push(e); };

    if (/sleep_stage$/.test(sam)) {      // stages in pieces: added up per night
      const s = col('start_time'), g = col('stage'), i = col('sleep_id'), n = {}; data.forEach(r => { const a = when(r[s], opt(r)), b = moment(r), k = {40001: 'awake', 40002: 'light', 40003: 'deep', 40004: 'rem'}[r[g]]; if (!a || !b || !k) return; const x = n[r[i] || b.d] = n[r[i] || b.d] || {z: b, l: {}}; if (b.ms > x.z.ms) x.z = b; x.l[k] = (x.l[k] || 0) + (b.ms - a.ms) / 36e5; }); Object.values(n).forEach(x => Object.entries(x.l).forEach(([k, v]) => put(k, x.z, v))); return done();
    }
    // One reading per line with its kind in a column.
    const kc = low.findIndex(h => /^(type|metric|measurement|data_type|kind|name)$/.test(h)), vc = low.findIndex(h => /^(value|amount|result|waarde|wert)$/.test(h)), uc = col('unit');
    if (!sam && kc >= 0 && vc >= 0) {
      const by = {}, lower = {}; data.forEach(r => { const k = keyOf(String(r[kc]).replace(/^HK\w+?Identifier/, '').replace(/([a-z])([A-Z])/g, '$1 $2'), true), x = moment(r), v = val(r[vc]); if (!k || !x || v === null) return; const u = k + '\n' + (uc >= 0 ? r[uc] : ''); (by[u] = by[u] || []).push([x, v]); });
      Object.keys(by).forEach(ku => { const [k, u] = ku.split('\n'); if (k === 'bpD') { by[ku].forEach(([x, v]) => { lower[x.ms] = v; }); return; } if (k === 'bpS') return; const f = unitOf(k, u, by[ku].map(x => x[1])); by[ku].forEach(([x, v]) => put(k, x, f(v))); });
      Object.keys(by).filter(x => /^bpS/.test(x)).forEach(ku => by[ku].forEach(([x, v]) => { if (lower[x.ms]) put('bp', x, v, lower[x.ms]); })); return done();
    }

    const use = {}, start = col('start_time'), vals = i => { const l = []; for (const r of data) { const v = val(r[i]); if (v !== null) l.push(v); } return l; };
    RULES.forEach(([k, re]) => { if (use[k] !== undefined) return; const i = head.findIndex((h, j) => { const c = clean(h); return j !== dc && j !== tc && !/^(min|max|minimum|maximum)\b|goal|target/.test(c) && !Object.values(use).includes(j) && re.test(c); }); if (i >= 0 && vals(i).length) use[k] = i; });
    if (!sam) head.forEach((h, i) => { if (i === dc || i === tc || Object.values(use).includes(i)) return; const d = Food.bioDefs().find(x => x.n.toLowerCase() === clean(h)); if (d && use[d.k] === undefined && vals(i).length) use[d.k] = i; });
    if (sleepy && use.sleep === undefined && start >= 0 && col('end_time') >= 0) data.forEach(r => { const a = when(r[start], opt(r)), b = moment(r); if (a && b && b.ms > a.ms) put('sleep', b, (b.ms - a.ms) / 36e5); });
    if (!Object.keys(use).length && !out.rows.length) {
      const g = keyOf(sam || name.replace(/\.[a-z]+$/i, '').replace(/[\d_.-]+/g, ' ')), nums = head.map((h, i) => i).filter(i => i !== dc && i !== tc && i !== oc && vals(i).length > data.length * .3).slice(0, 4), pick = nums.find(i => /value|average|avg|mean|waarde/.test(low[i]));
      if (g && !/^bp/.test(g) && nums.length) use[g] = pick === undefined ? nums[0] : pick;
      else nums.forEach(i => { const l = []; data.forEach(r => { const x = moment(r), v = val(r[i]); if (x && v !== null) l.push({d: x.d, t: x.t, v: v}); }); if (l.length) out.ask.push({col: head[i] || 'Column ' + (i + 1), rows: l, k: ''}); });
    }
    const fn = {}; Object.keys(use).forEach(k => { fn[k] = unitOf(k, k === 'sleep' && sam ? 'min' : head[use[k]], vals(use[k])); });
    data.forEach(r => { const x = moment(r); if (x) Object.keys(use).forEach(k => {
      let v = val(r[use[k]]); if (v === null || (v === 0 && !['awake', 'deep', 'rem'].includes(k)) || k === 'bpD') return; v = fn[k](v);
      if (k === 'bpS') { const y = use.bpD === undefined ? null : val(r[use.bpD]); if (y) put('bp', x, v, y); return; }
      // Water is written in kg by some: the app keeps the part of the weight.
      if (k === 'tbw' && (sam || /kg|\(l\)|lit/i.test(head[use[k]]))) { const kg = use.weight === undefined ? null : val(r[use.weight]); if (!kg) return; v = v / fn.weight(kg) * 100; }
      put(k, x, v);
    }); });
    return done();
    function done() { if (!out.rows.length && !out.ask.length) out.why = 'nothing the app can use'; return out; }
  }
  // All files together → what is new. {k: {k, add: [{id, …}], here, kept, bad, from, to}}
  function weigh(rowsIn) {
    const by = {}, now = today(); rowsIn.forEach(e => { const x = by[e.k] = by[e.k] || {k: e.k, l: [], bad: 0}, h = HARD[e.k] || [e.k === 'tempv' ? -50 : 0, 1e6]; if (!(e.v >= h[0] && e.v <= h[1]) || e.d > now || e.d < '1980') { x.bad++; return; } x.l.push(Object.assign({}, e, {v: Math.round(e.v * 100) / 100})); });
    const out = {}, had = {}, kg = {}; Object.keys(Food.all()).filter(n => /^bio-/.test(n)).forEach(n => Object.entries(Food.all()[n].e).forEach(([i, e]) => { had['#' + i] = e; (had[e.k + e.d] = had[e.k + e.d] || []).push(e); })); S().body.forEach(b => { kg[b.t] = b.kg; });
    Object.values(by).forEach(x => {
      const days = {}; x.l.sort((a, b) => (a.d + a.t < b.d + b.t ? -1 : 1)).forEach(e => { (days[e.d] = days[e.d] || []).push(e); }); const ds = Object.keys(days).sort(); if (!ds.length) return;
      const many = x.k !== 'weight' && ds.some(d => days[d].length > 4), o = out[x.k] = {k: x.k, add: [], here: 0, kept: 0, bad: x.bad, from: ds[0], to: ds[ds.length - 1], mean: many}, seen = {};
      const avg = l => { const n = SUM[x.k] ? 1 : l.length, r = {k: x.k, d: l[0].d, t: '', v: Math.round(l.reduce((a, e) => a + e.v, 0) / n * 100) / 100}; if (l[0].v2) r.v2 = Math.round(l.reduce((a, e) => a + (e.v2 || 0), 0) / n); return r; };
      ds.forEach(d => {
        if (x.k === 'weight') { const e = days[d][0]; if (kg[d] === undefined) o.add.push(e); else if (Math.abs(kg[d] - e.v) < .051) o.here++; else o.kept++; return; }
        // The name comes from the moment, so the same reading always lands in the same place.
        (many ? [avg(days[d])] : days[d]).forEach(e => { const id = 'i' + x.k + d.replace(/-/g, '') + (many ? 'a' : (e.t || '').replace(':', '')), h = had['#' + id], two = q => (q.v2 || 0) === (e.v2 || 0); if (h ? Math.abs(h.v - e.v) < .006 && two(h) : (had[x.k + d] || []).some(q => Math.abs(q.v - e.v) < .051 && two(q) && (!q.t || !e.t || q.t === e.t || x.k === 'fat'))) { if (!seen[id]) o.here++; seen[id] = 1; return; } const y = Object.assign({id: id}, e); if (typeof seen[id] === 'object') Object.assign(seen[id], y); else { seen[id] = y; o.add.push(y); } });
      });
    }); return out;
  }
  let im = null;
  const input = document.createElement('input'); input.type = 'file'; input.id = 'b-file'; input.multiple = true; input.hidden = true; input.accept = '.csv,.txt,.tsv,text/csv,text/plain,text/comma-separated-values'; document.body.append(input);
  input.addEventListener('change', () => { const l = [...input.files]; input.value = ''; if (l.length) F.importFiles(l); });
  F.importBody = () => { const p = {id: 'b-imp', title: 'Read from a file', html: () => '<p class="sub">Choose one or more CSV files, for example from Samsung Health, Google Fit or a spreadsheet with a date and a value. You see what is in them before anything is saved, and nothing leaves this device.</p><div class="explain"><b>From Samsung Health</b><ol class="b-steps"><li>Open Samsung Health, then the menu, Settings, Download personal data.</li><li>It puts a folder in Downloads, under Samsung Health.</li><li>Choose the files with weight, sleep, blood_pressure or heart_rate in their name.</li></ol></div><button class="btn main wide" data-act="b-file">Choose files</button>'}; if (Kit.depth) Kit.push(p); else Kit.open(p); };
  acts['b-file'] = () => input.click();
  async function textOf(f) { const b = await f.arrayBuffer(), u = new Uint8Array(b, 0, Math.min(2, b.byteLength)); return new TextDecoder(u[0] === 255 && u[1] === 254 ? 'utf-16le' : 'utf-8').decode(b); }
  F.importFiles = async files => {
    const me = im = {busy: true, files: [], got: {}, ask: [], off: {}}, p = {id: 'b-imp2', title: 'Found in your files', wide: true, html: foundHtml}; if (Kit.top() && Kit.top().id === 'b-imp2') Kit.swap(); else if (Kit.depth) Kit.push(p); else Kit.open(p);
    for (const f of files) { let r; try { r = f.size > 8e7 ? {name: f.name, rows: [], ask: [], why: 'too large'} : readFile(f.name, await textOf(f)); } catch (e) { r = {name: f.name, rows: [], ask: [], why: 'could not be read'}; } me.files.push(r); await new Promise(z => setTimeout(z)); }
    if (im !== me || !Kit.top() || Kit.top().id !== 'b-imp2') return; im.ask = [].concat(...im.files.map(f => f.ask)); im.busy = false; sums(); Kit.swap();
  };
  function sums() { const l = []; im.files.forEach(f => f.rows.forEach(e => l.push(e))); im.ask.forEach(a => { if (a.k) { const f = unitOf(a.k, a.col, a.rows.map(e => e.v)); a.rows.forEach(e => l.push(Object.assign({}, e, {k: a.k, v: f(e.v)}))); } }); im.got = weigh(l); }
  const total = () => Object.values(im.got).reduce((a, x) => a + (im.off[x.k] ? 0 : x.add.length), 0);
  function foundHtml() {
    if (!im) return ''; if (im.busy) return '<p class="b-none">Reading…</p>'; const rank = x => ({weight: -2, fat: -1})[x.k] || 0;
    const l = Object.values(im.got).sort((a, b) => rank(a) - rank(b) || b.add.length - a.add.length), no = im.files.filter(f => f.why), n = total();
    return (l.length ? '<div class="b-found">' + l.map(x => { const d = Food.bioDef(x.k), z = x.add[x.add.length - 1]; return '<label class="check" data-k="' + x.k + '"><input type="checkbox" data-found="' + esc(x.k) + '"' + (x.add.length && !im.off[x.k] ? ' checked' : '') + (x.add.length ? '' : ' disabled') + '><span><b>' + esc(d.n) + '</b><small>' + (x.add.length ? x.add.length.toLocaleString('en') + ' new' + (z ? ', newest ' + esc(say(d, z)) : '') : 'Nothing new') + (x.here ? ' · ' + x.here.toLocaleString('en') + ' already here' : '') + '</small><small>' + date(x.from) + (x.to !== x.from ? ' to ' + date(x.to) : '') + (x.mean ? ' · one ' + (SUM[x.k] ? 'total' : 'average') + ' a day' : '') + '</small>' + (x.kept ? '<small>' + x.kept + (x.kept === 1 ? ' day already has' : ' days already have') + ' another weight. Yours stays.</small>' : '') + (x.bad ? '<small>' + x.bad + ' left out, not a possible value</small>' : '') + '</span></label>'; }).join('') + '</div>' : im.ask.length ? '' : '<p class="b-none">No measurements found.</p>') +
      im.ask.map((a, i) => '<label class="lab">What is “' + esc(a.col) + '”? ' + a.rows.length + (a.rows.length === 1 ? ' value' : ' values') + ', such as ' + num(a.rows[0].v) + '<select class="field" data-ask="' + i + '"><option value="">Leave out</option>' + Food.bioDefs().filter(d => d.k !== 'bp').map(d => '<option value="' + esc(d.k) + '"' + (a.k === d.k ? ' selected' : '') + '>' + esc(d.n) + '</option>').join('') + '</select></label>').join('') +
      (no.length ? '<p class="b-fine">Not used: ' + no.map(f => esc(f.name) + ' (' + f.why + ')').join(', ') + '.</p>' : '') + '<div class="b-stick">' + (n ? '<button class="btn main wide" data-act="b-take">Save ' + n.toLocaleString('en') + (n === 1 ? ' measurement' : ' measurements') + '</button>' : '<button class="btn wide" data-act="b-file">Choose other files</button>') + '</div>';
  }
  document.addEventListener('change', e => { const f = e.target.dataset || {}; if (f.found && im) { im.off[f.found] = !e.target.checked; Kit.swap(); } if (f.ask !== undefined && im) { im.ask[f.ask].k = e.target.value; sums(); Kit.swap(); } });
  acts['b-take'] = () => {
    const l = Object.values(im.got).filter(x => !im.off[x.k] && x.add.length), n = total(); if (!n) return; const kg = l.find(x => x.k === 'weight'), rest = l.filter(x => x.k !== 'weight'); im = null; draft = {}; UI.close();
    commit(kg ? S().body.concat(kg.add.map(e => ({t: e.d, kg: e.v}))).sort((a, b) => (a.t < b.t ? -1 : 1)) : null, rest.length ? w => rest.forEach(x => x.add.forEach(e => { const y = {k: e.k, d: e.d, t: e.t || '', v: e.v}; if (e.v2) y.v2 = e.v2; w(Food.year(e.d)).e[e.id] = y; })) : null, n.toLocaleString('en') + (n === 1 ? ' measurement saved' : ' measurements saved'));
  };
  F.readBodyFile = readFile;

  // ------------------------------------------------------------ progress photos. A note is kept as one text: its first line is the title.
  const KIND = [['front', 'Front'], ['side', 'Side'], ['back', 'Back'], ['', 'Other']], kindOf = k => (KIND.find(x => x[0] === (k || '')) || KIND[3])[1];
  const photos = () => Object.entries(Food.doc('photos').p).map(([i, p]) => Object.assign({id: i}, p)).sort((a, b) => (a.d + (a.t || '') < b.d + (b.t || '') ? 1 : -1));
  const split = x => { const i = (x || '').indexOf('\n'); return i < 0 ? {n: x || '', x: ''} : {n: x.slice(0, i), x: x.slice(i + 1)}; };
  const urls = {}, url = id => (urls[id] ? Promise.resolve(urls[id]) : Promise.resolve((F.photoUrl || (async () => ''))(id)).then(u => (urls[id] = u || '')).catch(() => ''));
  const img = p => '<img data-photo="' + esc(p.id) + '" alt="' + esc(kindOf(p.k) + ', ' + date(p.d)) + '"' + (urls[p.id] ? ' src="' + esc(urls[p.id]) + '"' : '') + ' decoding="async" draggable="false">';
  const fill = el => el && el.querySelectorAll('img[data-photo]:not([src])').forEach(async i => { const id = i.dataset.photo, u = await url(id); if (u && i.dataset.photo === id) i.src = u; else if (!u && i.parentNode) i.parentNode.classList.add('b-gone'); });
  // Weight and body fat around a day.
  const bodyOn = d => { const f = (k, u) => { const p = series(k).p.filter(q => Math.abs(dn(q.x) - dn(d)) <= 7).sort((a, b) => Math.abs(dn(a.x) - dn(d)) - Math.abs(dn(b.x) - dn(d)))[0]; return p ? {y: p.y, t: f1(p.y) + u, x: p.x} : null; }; return {kg: f('weight', ' kg'), fat: f('fat', '%')}; }, bodyLine = d => { const b = bodyOn(d); return [b.kg && b.kg.t, b.fat && b.fat.t + ' fat'].filter(Boolean).join(' · '); };

  function photoCard() {
    const l = photos(); return '<section class="card" data-k="b-photos"><div class="b-h"><h2>Progress photos</h2>' + (l.length ? '<button class="link" data-act="b-photos">See all' + (l.length > 1 ? ' ' + l.length : '') + '</button>' : '') + '</div>' + (l.length ? '<div class="b-strip">' + l.slice(0, 4).map(p => '<button data-k="' + esc(p.id) + '" data-act="b-photo" data-v="' + esc(p.id) + '">' + img(p) + '<span>' + date(p.d) + '</span></button>').join('') + '</div>' : '<p>One every few weeks, in the same light and the same place, shows what the scale does not. They stay on your own devices.</p>') +
      '<div class="row">' + (l.length > 1 ? '<button class="btn" data-act="b-cmp">Compare</button>' : '') + '<button class="btn" data-act="b-shoot">Add a photo</button></div></section>';
  }
  let kind = 'all', ph = null, cmp = null;
  const show = p => { if (Kit.depth) Kit.push(p); else Kit.open(p); }, kindsIn = all => [['all', 'All']].concat(KIND.filter(k => all.some(p => (p.k || '') === k[0])));
  const gridPanel = () => ({id: 'b-photos', title: 'Progress photos', wide: true, on: fill, html: () => {
    const all = photos(), l = kind === 'all' ? all : all.filter(p => (p.k || '') === kind), by = {}; l.forEach(p => { (by[p.d] = by[p.d] || []).push(p); }); if (!all.length) return '<p class="b-none">No photos yet.</p><button class="btn main wide" data-act="b-shoot">Add a photo</button>';
    return (kindsIn(all).length > 2 ? Kit.chips(kindsIn(all), 'b-kind', kind) : '') + Object.keys(by).map(d => '<section class="b-pd" data-k="' + d + '"><h3>' + Kit.dayName(d) + '<small>' + bodyLine(d) + '</small></h3><div class="b-grid">' + by[d].map(p => '<button data-k="' + esc(p.id) + '" data-act="b-photo" data-v="' + esc(p.id) + '">' + img(p) + '<span>' + esc(split(p.x).n || kindOf(p.k)) + '</span></button>').join('') + '</div></section>').join('') + '<div class="b-stick"><div class="row">' + (all.length > 1 ? '<button class="btn" data-act="b-cmp">Compare</button>' : '') + '<button class="btn main" data-act="b-shoot">Add a photo</button></div></div>';
  }});
  function photoForm(o) {
    ph = o; show({id: 'b-pform', title: o.id ? 'Change photo' : 'New photo', html: () => '<div class="b-shot"><img alt="Your photo" src="' + esc(o.url) + '"></div>' + Kit.chips(KIND, 'b-pk', ph.k) + '<div class="pair">' + Kit.box('b-pd', 'Day', ph.d, {type: 'date'}) + Kit.box('b-pt', 'Time', ph.t, {type: 'time'}) + '</div>' + Kit.box('b-pn', 'Title', ph.n, {hint: 'If you like'}) + Kit.box('b-px', 'Note', ph.x, {hint: 'If you like'}) + '<p class="err" role="alert">' + esc(ph.err || '') + '</p><div class="row"><button class="btn main" data-act="b-psave">Save</button></div>', off: () => { if (!o.id) URL.revokeObjectURL(o.url); }});
  }
  [['b-pd', 'd'], ['b-pt', 't'], ['b-pn', 'n'], ['b-px', 'x']].forEach(([i, f]) => Kit.typing(i, v => { ph[f] = v; }));
  function photoPanel(id) {
    const get = () => Food.doc('photos').p[id]; if (!get()) return; show({id: 'b-one', get title() { return kindOf((get() || {}).k); }, wide: true, on: fill, pid: id, html: () => {
      const x = get(); if (!x) return ''; const s = split(x.x), b = bodyOn(x.d); return '<div class="b-big">' + img(Object.assign({id: id}, x)) + '</div><h3>' + esc(s.n || Kit.dayName(x.d)) + '</h3>' + (s.n || x.t ? '<p class="sub">' + esc([s.n ? Kit.dayName(x.d) : '', x.t].filter(Boolean).join(', ')) + '</p>' : '') + (s.x ? '<p class="b-note">' + esc(s.x) + '</p>' : '') +
        (b.kg || b.fat ? '<div class="b-three">' + (b.kg ? '<div>Weight<b>' + b.kg.t + '</b></div>' : '') + (b.fat ? '<div>Body fat<b>' + b.fat.t + '</b></div>' : '') + '</div>' + ([b.kg, b.fat].some(q => q && q.x !== x.d) ? '<p class="b-fine">From the reading closest to that day.</p>' : '') : '') + '<div class="row"><button class="btn bad" data-act="b-pdel">Remove</button><button class="btn" data-act="b-pedit">Change</button>' + (photos().length > 1 ? '<button class="btn main" data-act="b-cmp" data-v="' + esc(id) + '">Compare</button>' : '') + '</div>';
    }});
  }
  // ---- two next to each other
  function compare(id) {
    const all = photos(), one = id && all.find(p => p.id === id), k = one ? one.k || '' : KIND.map(x => [x[0], all.filter(p => (p.k || '') === x[0]).length]).sort((a, b) => b[1] - a[1])[0][0], l = all.filter(p => (p.k || '') === k), use = l.length > 1 ? l : all, z = one && one.id !== use[use.length - 1].id ? one : use[0];
    cmp = {a: use[use.length - 1].id, b: z.id, k: l.length > 1 ? k : 'all', mode: 'wipe', x: 50}; show({id: 'b-cmp', title: 'Compare', wide: true, html: cmpHtml, on: el => { fill(el); wipe(); }});
  }
  function cmpHtml() {
    const all = photos(), get = i => all.find(p => p.id === i) || all[0], a = get(cmp.a), b = get(cmp.b), l = (cmp.k === 'all' ? all : all.filter(p => (p.k || '') === cmp.k)).slice().reverse(), A = bodyOn(a.d), B = bodyOn(b.d), days = Math.abs(dn(b.d) - dn(a.d)), gap = days < 14 ? days + (days === 1 ? ' day' : ' days') : days < 100 ? Math.round(days / 7) + ' weeks' : Math.round(days / 30.4) + ' months';
    const cap = (p, q) => '<div><b>' + date(p.d) + '</b><span>' + ([q.kg && q.kg.t, q.fat && q.fat.t].filter(Boolean).join(' · ') || '&nbsp;') + '</span></div>', strip = (side, on) => '<div class="b-pickrow" role="group" aria-label="' + side + '">' + l.map(p => '<button data-act="b-cset" data-side="' + (side === 'Left' ? 'a' : 'b') + '" data-v="' + esc(p.id) + '" aria-pressed="' + (p.id === on) + '" aria-label="' + side + ': ' + date(p.d) + '">' + img(p) + '</button>').join('') + '</div>';
    const ch = [A.kg && B.kg && sign(Math.round((B.kg.y - A.kg.y) * 10) / 10, ' kg'), A.fat && B.fat && sign(Math.round((B.fat.y - A.fat.y) * 10) / 10, ' points of body fat')].filter(Boolean).join(', ');
    return Kit.seg([['wipe', 'Slider'], ['two', 'Side by side']], 'b-cmode', cmp.mode, 'How to compare') + (cmp.mode === 'wipe' ? '<div class="b-wipe" id="b-wipe" data-k="wipe"><div class="b-wi">' + img(a) + '</div><div class="b-wi b-over">' + img(b) + '</div><i aria-hidden="true"><span>' + ic('back') + ic('next') + '</span></i><input type="range" id="b-range" min="0" max="100" value="' + cmp.x + '" aria-label="Move between the two photos"></div>' : '<div class="b-two" data-k="two"><div class="b-wi">' + img(a) + '</div><div class="b-wi">' + img(b) + '</div></div>') +
      '<div class="b-caps">' + cap(a, A) + cap(b, B) + '</div><p class="b-say">' + (a.id === b.id ? 'Choose two different photos.' : gap + ' apart' + (ch ? ': ' + ch : '') + '.') + '</p>' + (kindsIn(all).length > 2 ? Kit.chips(kindsIn(all), 'b-ck', cmp.k) : '') + '<h3>Left</h3>' + strip('Left', a.id) + '<h3>Right</h3>' + strip('Right', b.id);
  }
  // Left of the line you see the first, right of it the second.
  function wipe() { const w = UI.$('b-wipe'); if (!w || !cmp) return; w.querySelector('.b-over').style.clipPath = 'inset(0 0 0 ' + cmp.x + '%)'; w.querySelector('i').style.left = cmp.x + '%'; }
  Kit.typing('b-range', v => { cmp.x = Number(v); wipe(); });
  Object.assign(acts, {
    'b-photos': () => { kind = 'all'; Kit.open(gridPanel()); }, 'b-kind': b => { kind = b.dataset.v; Kit.swap(); }, 'b-photo': b => photoPanel(b.dataset.v), 'b-cmp': b => compare(b.dataset.v), 'b-pk': b => { ph.k = b.dataset.v; Kit.swap(); },
    'b-cset': b => { cmp[b.dataset.side] = b.dataset.v; Kit.swap(); }, 'b-cmode': b => { cmp.mode = b.dataset.v; Kit.swap(); }, 'b-ck': b => { cmp.k = b.dataset.v; const l = photos().filter(p => cmp.k === 'all' || (p.k || '') === cmp.k); if (l.length) { cmp.b = l[0].id; cmp.a = l[l.length - 1].id; } Kit.swap(); },
    'b-shoot': () => { const last = photos()[0]; F.shoot({max: 1600, on: blob => { if (blob) photoForm({blob: blob, url: URL.createObjectURL(blob), k: last ? nextKind(last) : 'front', d: today(), t: Kit.now(), n: '', x: ''}); }}); },
    'b-pedit': async () => { const id = Kit.top().pid, x = Food.doc('photos').p[id], s = split(x.x); photoForm({id: id, url: await url(id), k: x.k || '', d: x.d, t: x.t || '', n: s.n, x: s.x}); },
    'b-psave': async b => {
      const o = ph; if (!o.d || o.d > today()) { o.err = 'Choose a day that has been.'; return Kit.swap(); } b.disabled = true; let id = o.id; try { if (!id) id = await F.savePhoto(o.blob); } catch (e) { o.err = 'The photo could not be saved. Is there enough space?'; b.disabled = false; return Kit.swap(); }
      const n = o.n.trim().slice(0, 80), x = o.x.trim().slice(0, 1000), e = {d: o.d, t: o.t || '', k: o.k}; if (n || x) e.x = n + (x ? '\n' + x : ''); Kit.run(w => { w('photos').p[id] = e; }, 'Photo saved'); if (Kit.depth > 1) Kit.pop(); else UI.close();
    },
    // Only the entry goes: the picture itself is cleared away later by the syncing part, so that Undo still works.
    'b-pdel': () => { const id = Kit.top().pid; if (Kit.depth > 1) Kit.pop(); else UI.close(); Kit.run(w => { delete w('photos').p[id]; }, 'Photo removed'); if (Kit.depth) Kit.swap(); }
  });
  // Front, then side, then back, when they are taken one after the other.
  const nextKind = p => (p.d !== today() ? 'front' : {front: 'side', side: 'back', back: 'front'}[p.k] || 'front');
})();

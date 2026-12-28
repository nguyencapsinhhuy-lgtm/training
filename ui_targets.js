'use strict';
// Your details, goal, macros, targets, meals, and what the diary shows.
window.FoodUI = window.FoodUI || {};
(() => {
  const {esc, $, acts} = UI, {ic, run, chips, seg} = Kit, U = FoodUI;
  const set = () => Food.set(), prefs = () => Food.prefs(), today = () => Food.today();
  const go = p => (Kit.top() ? Kit.push(p) : Kit.open(p));
  const put = (fn, said) => { run(w => fn(w('set')), said); Kit.swap(); };
  const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // Typed numbers, with a comma or a point. '' = left empty, NaN = not a number.
  const read = t => { const s = String(t === undefined || t === null ? '' : t).trim().replace(',', '.'); return s === '' ? '' : /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
  const long = d => d.getDate() + ' ' + MON_[d.getMonth()] + ' ' + d.getFullYear();
  // Energy in the unit you chose.
  const en = x => (prefs().kj ? Math.round(x * 4.184 / 10) * 10 : Math.round(x)).toLocaleString('en') + (prefs().kj ? ' kJ' : ' kcal');
  U.energy = U.energy || en;

  // ------------------------------------------------------------ the sums behind it
  const usualOf = p => Nutri.burned(p, 0, 0, 0).usual / (p.tef ? .9 : 1);
  // What a goal comes to on a day without exercise. eff: the kg a week it really gives (the lower limit can make it slower).
  function calc(p, g) {
    const usual = usualOf(p), x = g.own > 0 ? {kcal: g.own, low: false} : Nutri.goalKcal(p, Nutri.burned(p, 0, 0, 0), g.pace || 0, g.addEx !== false);
    return {usual: usual, kcal: x.kcal, low: x.low, eff: (x.kcal - usual) * (p.tef ? .9 : 1) * 7 / Nutri.KG};
  }
  U.goalSums = d => { const p = Food.person(d || today()); return Object.assign(calc(p, set().goal), {p: p, goal: set().goal}); };
  const kindOf = g => (g.pace < 0 ? 'cut' : g.pace > 0 ? 'build' : '');
  // Sane steps: losing up to 1% of your weight a week, gaining up to half a percent.
  const span = (kind, kg) => (kind === 'cut' ? [.1, Math.max(.2, Math.floor(kg * .01 * 20) / 20)] : [.05, Math.max(.1, Math.floor(kg * .005 * 20) / 20)]);
  const usualPace = (kind, kg) => (kind === 'cut' ? -clamp(Math.round(kg * .006 * 20) / 20, ...span('cut', kg)) : kind === 'build' ? clamp(Math.round(kg * .0025 * 20) / 20, ...span('build', kg)) : 0);
  function reach(kg, goal, rate) { if (!(goal > 0) || Math.abs(goal - kg) < .05 || Math.abs(rate) < .01 || (goal - kg) * rate < 0) return null; const n = (goal - kg) / rate; if (n > 260) return null; return new Date(Date.now() + n * 6048e5); }
  U.reach = reach;

  const MACROS = {
    bal: ['Balanced', 'A bit of everything: 25% protein, 45% carbs, 30% fat', {by: 'ratio', p: 25, c: 45, f: 30}], kg: ['High protein', 'For training: 2 g of protein per kg of your weight, the rest mostly carbs', {by: 'kg', kgp: 2, kgf: .9}],
    keto: ['Keto', 'Very few carbs, mostly fat', {by: 'keto', keto: 'moderate'}], own: ['Your own mix', 'You choose the share of each', null]
  };
  const isBal = m => m.by === 'ratio' && m.p === 25 && m.c === 45 && m.f === 30;
  const WHO = {by: 'ratio', p: 30, c: 40, f: 30};
  function macroWords(m) {
    if (m.by === 'keto') return 'Keto, ' + (Nutri.KETO[m.keto] || Nutri.KETO.moderate)[0].toLowerCase(); if (m.by === 'fixed') return m.p + ' g protein, ' + m.c + ' g carbs, ' + m.f + ' g fat';
    if (m.by === 'kg') return r1(m.kgp || 2) + ' g protein and ' + r1(m.kgf || .9) + ' g fat per kg'; return m.p + '% protein, ' + m.c + '% carbs, ' + m.f + '% fat';
  }
  // One slider moves, the other two share what is left in the same proportion.
  function linked(m, k, v) {
    const o = ['p', 'c', 'f'].filter(x => x !== k), was = (m[o[0]] || 0) + (m[o[1]] || 0), left = 100 - v, a = Math.round(was ? left * m[o[0]] / was : left / 2);
    return Object.assign({}, m, {[k]: v, [o[0]]: a, [o[1]]: left - a});
  }
  U.linked = linked;

  // ------------------------------------------------------------ pieces
  const mac3 = (m, keto) => '<div class="t-mac num">' + [['t1', 'Protein', m.prot], ['t2', keto ? 'Net carbs' : 'Carbs', m.carb], ['t3', 'Fat', m.fat]].map(x => '<span class="' + x[0] + '"><i></i>' + x[1] + ' <b>' + x[2] + ' g</b></span>').join('') + '</div>';
  const pick = (act, v, on, t, s) => '<button class="t-pick" role="radio" data-act="' + act + '" data-v="' + esc(v) + '" aria-checked="' + !!on + '"><span class="t-dot"></span><span><b>' + esc(t) + '</b>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</span></button>';
  const picks = (label, l) => '<div class="t-picks" role="radiogroup" aria-label="' + esc(label) + '">' + l + '</div>';
  const tog = (act, v, on, t, s) => '<button class="t-tog" role="switch" data-act="' + act + '" data-v="' + esc(v) + '" aria-checked="' + !!on + '"><span><b>' + esc(t) + '</b>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</span><i></i></button>';
  const slide = (id, o) => '<input type="range" class="t-sl ' + (o.tone || '') + '" id="' + id + '" min="' + o.min + '" max="' + o.max + '" step="' + o.step + '" value="' + o.v + '" aria-label="' + esc(o.n) + '" aria-valuetext="' + esc(o.say || o.v) + '">';
  // A slider fills up to its thumb. The fill is set from script, because the page allows no style attributes.
  const fill = () => $('sheet').querySelectorAll('.t-sl').forEach(e => { e.style.setProperty('--p', ((e.value - e.min) / (e.max - e.min || 1) * 100).toFixed(1) + '%'); });
  const nbox = (id, label, v, unit, hint) => '<label class="t-box" for="' + id + '"><span>' + esc(label) + '</span><span class="t-in"><input id="' + id + '" inputmode="decimal" autocomplete="off" value="' + esc(v === undefined || v === null ? '' : v) + '"' + (hint ? ' placeholder="' + esc(hint) + '"' : '') + '>' + (unit ? '<em>' + esc(unit) + '</em>' : '') + '</span></label>';
  const note = t => '<p class="t-note">' + t + '</p>', warn = t => '<p class="t-warn">' + ic('info') + '<span>' + t + '</span></p>';
  // What happens when a box or slider is let go of, by its id.
  const kept = {}; document.addEventListener('change', e => { const f = kept[e.target.id]; if (f) f(e.target.value, e.target); });
  const bad = (id, t) => { const e = $(id), b = e && e.closest('.t-box'); if (b) b.classList.toggle('bad', !!t); const m = $('t-err'); if (m) m.textContent = t || ''; return false; };
  const err = '<p class="err" id="t-err" role="alert" data-keep></p>';

  // ------------------------------------------------------------ first time
  let D = null;
  function start() {
    const p = set().profile, g = set().goal, m = set().macros, S = UI.S, has = ((S && S.body) || []).length, kg = has ? Food.weightOn(today()) : p.kg || '', first = !Food.ready(), kind = first ? (S && S.prefs.goal) || '' : kindOf(g);
    D = {sex: p.sex || '', born: p.born || '', cm: p.cm || '', kg: kg, was: kg, act: p.act || '1', kind: kind, pace: first ? null : g.pace, to: g.kg || '', mac: first ? 'bal' : m.by === 'kg' ? 'kg' : m.by === 'keto' ? 'keto' : isBal(m) ? 'bal' : 'own', m: first ? WHO : m.by === 'ratio' ? m : WHO, first: first};
  }
  const okBorn = v => v >= new Date().getFullYear() - 100 && v <= new Date().getFullYear() - 14 && v === Math.round(v), okCm = v => v >= 120 && v <= 230, okKg = v => v >= 30 && v <= 300;
  const full = () => !!D.sex && okBorn(read(D.born)) && okCm(read(D.cm)) && okKg(read(D.kg));
  const who = () => Object.assign({}, Food.person(today()), {sex: D.sex, born: read(D.born), age: new Date().getFullYear() - read(D.born), cm: read(D.cm), kg: read(D.kg), act: D.act});
  const paceNow = () => { if (!D.kind) return 0; const kg = read(D.kg), s = span(D.kind, kg), x = D.pace && (D.pace < 0) === (D.kind === 'cut') ? Math.abs(D.pace) : Math.abs(usualPace(D.kind, kg)); return (D.kind === 'cut' ? -1 : 1) * clamp(x, s[0], s[1]); };
  const mixNow = () => (D.mac === 'own' ? D.m : MACROS[D.mac][2]);
  const goalNow = () => Object.assign({}, set().goal, {own: D.first ? 0 : set().goal.own, pace: paceNow(), kg: D.kind && okKg(read(D.to)) ? read(D.to) : 0});
  const paceText = x => (x ? r2(Math.abs(x)) + ' kg a week' : 'Stay the same');
  function whenText(kg, to, c, kind) {
    if (to === '' || !kind) return ''; if (!okKg(to)) return 'Type your goal weight in kg, such as 70.';
    if ((to - kg) * (kind === 'cut' ? -1 : 1) <= 0) return kind === 'cut' ? 'That is not below your weight now.' : 'That is not above your weight now.';
    const d = reach(kg, to, c.eff); return d ? 'You get there around ' + long(d) + '.' : 'At this pace that takes more than five years.';
  }
  const bmiLow = (kg, cm) => kg > 0 && cm > 0 && kg / Math.pow(cm / 100, 2) < 18.5;
  function careful(p, to, c, kind) {
    let t = ''; if (c.low) t += warn('Held at ' + en(c.kcal) + '. Below that it is hard to get all your nutrients. ' + (c.eff < -.02 ? 'You lose about ' + r2(-c.eff) + ' kg a week.' : 'Your weight would stay about the same.'));
    if (kind === 'cut' && (bmiLow(p.kg, p.cm) || (okKg(to) && bmiLow(to, p.cm)))) t += warn((bmiLow(p.kg, p.cm) ? 'Your weight is already low for your height.' : 'That goal weight is low for your height.') + ' Talk to a doctor before you go there.'); return t;
  }
  const dots = n => '<span class="t-steps" role="img" aria-label="Step ' + n + ' of 2"><i class="on"></i><i' + (n > 1 ? ' class="on"' : '') + '></i></span>';
  const mixSliders = (m, sums, pre) => '<div class="t-mix">' + [['p', 'Protein', 't1', 'prot'], ['c', 'Carbs', 't2', 'carb'], ['f', 'Fat', 't3', 'fat']].map(x => '<div class="' + x[2] + '"><div class="t-mh"><span><i></i>' + x[1] + '</span><em class="num">' + sums[x[3]] + ' g</em><b class="num">' + m[x[0]] + '%</b></div>' + slide(pre + x[0], {n: x[1] + ' in percent', min: 0, max: 100, step: 1, v: m[x[0]], say: m[x[0]] + ' percent, ' + sums[x[3]] + ' g', tone: x[2]}) + '</div>').join('') + '</div>';
  const paceBox = (id, kind, pace, kg) => { const s = span(kind, kg); return '<div class="t-pace"><div class="t-mh"><span>' + (kind === 'cut' ? 'Lose' : 'Gain') + '</span><b class="num">' + paceText(pace) + '</b></div>' + slide(id, {n: 'Pace in kg a week', min: s[0], max: s[1], step: .05, v: Math.abs(pace), say: paceText(pace)}) + '<div class="t-ends"><span>Gentle</span><span>' + (kind === 'cut' ? 'Fast, 1% of your weight' : 'Fast, more of it is fat') + '</span></div></div>'; };
  const GOALS = [['cut', 'Lose weight'], ['', 'Keep my weight'], ['build', 'Build muscle']], KEEP = note('You eat what you use, so your weight stays about where it is.');

  const one = {
    id: 't-setup1', wide: true, title: 'About you', side: dots(1), on: fill,
    html: () => {
      const c = full() ? calc(who(), {pace: 0}) : null;
      return '<p class="sub">To work out how much you need in a day. It stays on your own devices.</p>' + seg([['m', 'Man'], ['f', 'Woman']], 't-sex', D.sex, 'Sex, for the formula') +
        '<div class="t-grid">' + nbox('t-born', 'Birth year', D.born, '', '1995') + nbox('t-cm', 'Height', D.cm, 'cm', '175') + nbox('t-kg', 'Weight', D.kg, 'kg', '72.5') + '</div>' + err +
        '<h3>Your usual day, without training</h3>' + picks('Your usual day', Nutri.ACTIVITY.slice(1).map(a => pick('t-act', a[0], D.act === a[0], a[1], a[2])).join('')) +
        '<div class="t-dock"><p class="t-sum" aria-live="polite">' + (c ? 'You use about <b class="num">' + en(c.usual) + '</b> a day' : 'Fill in the boxes to see what you use in a day') + '</p><button class="btn main wide" data-act="t-next">Next</button></div>';
    }
  };
  const two = {
    id: 't-setup2', wide: true, title: 'Your goal', side: dots(2), on: fill,
    html: () => {
      const p = who(), g = goalNow(), c = calc(p, g), m = Nutri.macros(mixNow(), c.kcal, p), to = read(D.to);
      return '<div class="t-goal">' + chips(GOALS, 't-kind', D.kind) + '</div>' +
        (D.kind ? paceBox('t-pace', D.kind, g.pace, p.kg) + '<div class="t-grid two">' + nbox('t-to', 'Goal weight, if you have one', D.to, 'kg') + '<p class="t-when" aria-live="polite">' + esc(whenText(p.kg, to, c, D.kind)) + '</p></div>' + careful(p, to, c, D.kind) : KEEP) +
        '<h3>What you eat</h3>' + picks('Macros', Object.entries(MACROS).map(([k, x]) => pick('t-mac', k, D.mac === k, x[0], x[1])).join('')) + (D.mac === 'own' ? mixSliders(D.m, m, 't-d') : '') +
        '<div class="t-dock"><div class="t-res" aria-live="polite"><p><b class="num">' + en(c.kcal) + '</b> a day</p>' + mac3(m, D.mac === 'keto') + '</div><button class="btn main wide" data-act="t-done">' + (D.first ? 'Start' : 'Save') + '</button></div>';
    }
  };
  U.setup = () => { start(); go(one); };
  Object.assign(acts, {
    't-setup': () => U.setup(),
    't-sex': b => { D.sex = b.dataset.v; bad('', ''); Kit.swap(); }, 't-act': b => { D.act = b.dataset.v; Kit.swap(); },
    't-next': () => {
      const y = read(D.born), checks = [[!D.sex, '', 'Choose man or woman: the formula differs.'], [!okBorn(y), 't-born', 'Type your birth year, such as 1995.'], [!okCm(read(D.cm)), 't-cm', 'Type your height in cm, such as 175.'], [!okKg(read(D.kg)), 't-kg', 'Type your weight in kg, such as 72.5.']];
      ['t-born', 't-cm', 't-kg'].forEach(i => bad(i, '')); const x = checks.find(q => q[0]); if (x) { bad(x[1], x[2]); if (x[1]) $(x[1]).focus(); else $('t-err').scrollIntoView({block: 'center'}); return; } Kit.push(two);
    },
    't-kind': b => { D.kind = b.dataset.v; D.pace = null; Kit.swap(); }, 't-mac': b => { D.mac = b.dataset.v; Kit.swap(); },
    't-done': () => {
      const kg = read(D.kg), g = goalNow(), d = D, S = UI.S; UI.close();
      if (S) UI.change(() => { if (kg !== d.was) UI.S.body = UI.S.body.filter(x => x.t !== today()).concat([{t: today(), kg: kg}]); UI.S.prefs.goal = d.kind; return {ok: true}; });
      run(w => { const s = w('set'); Object.assign(s.profile, {sex: d.sex, born: read(d.born), cm: read(d.cm), act: d.act, kg: kg}); s.goal = Object.assign({}, s.goal, {pace: g.pace, kg: g.kg}); s.macros = Object.assign({}, d.mac === 'own' ? d.m : MACROS[d.mac][2]); }, d.first ? 'Your targets are ready' : 'Your targets are changed');
    }
  });
  [['t-born', 'born'], ['t-cm', 'cm'], ['t-kg', 'kg'], ['t-to', 'to']].forEach(x => Kit.typing(x[0], v => { D[x[1]] = v; bad(x[0], ''); Kit.swap(); }));
  Kit.typing('t-pace', v => { D.pace = (D.kind === 'cut' ? -1 : 1) * Number(v); Kit.swap(); });
  ['p', 'c', 'f'].forEach(k => Kit.typing('t-d' + k, v => { D.m = linked(D.m, k, Number(v)); Kit.swap(); }));

  // ------------------------------------------------------------ settings: the overview
  const row = (act, icon, t, s, v) => '<button class="t-row" data-act="' + act + '"' + (v !== undefined ? ' data-v="' + esc(v) + '"' : '') + '><span class="t-ico">' + ic(icon) + '</span><span class="t-tx"><b>' + esc(t) + '</b><small>' + esc(s) + '</small></span>' + ic('next', 't-go') + '</button>';
  const wdays = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
  const sets = {
    id: 't-set', wide: true, title: 'Food settings',
    html: () => {
      if (!Food.ready()) return '<p class="sub">First a few details, so that the app knows what you need in a day.</p><button class="btn main wide" data-act="t-setup">Fill in your details</button>' + diaryRows();
      const d = today(), s = set(), pl = Food.plan(d), p = pl.p, keto = Food.macroOf(d).by === 'keto', act = Nutri.ACTIVITY.find(a => a[0] === String(p.act)) || Nutri.ACTIVITY[1], own = Object.keys(s.own).length, tp = Object.keys(s.temps).length, g = s.goal;
      return '<div class="t-now"><p><b class="num">' + en(pl.kcal) + '</b> today</p>' + mac3(pl.mac, keto) + '</div>' +
        '<h3>You</h3><div class="t-rows">' + row('t-open', 'scale', 'Your details', (p.sex === 'f' ? 'Woman' : 'Man') + ', ' + p.age + ', ' + r1(p.cm) + ' cm, ' + r1(p.kg) + ' kg', 'who') + row('t-open', g.pace < 0 ? 'down' : g.pace > 0 ? 'up' : 'scale', 'Goal', (g.pace ? (g.pace < 0 ? 'Lose ' : 'Gain ') + paceText(g.pace) : 'Keep your weight') + (g.kg ? ', to ' + r1(g.kg) + ' kg' : ''), 'goal') +
        row('t-open', 'fire', 'Energy', g.own > 0 ? 'Your own target, ' + en(g.own) : (p.bmrBy === 'own' ? 'Your own number' : p.bmrBy === 'fat' ? 'By body fat' : 'By height and weight') + ', ' + act[1].toLowerCase(), 'energy') + '</div>' +
        '<h3>Targets</h3><div class="t-rows">' + row('t-open', 'chart', 'Macros', macroWords(s.macros), 'macros') + row('t-open', 'cal', 'Different days', tp ? tp + (tp === 1 ? ' plan' : ' plans') + ', on ' + Object.values(s.week).filter(k => s.temps[k]).length + ' of 7 days' : 'Every day the same', 'days') +
        row('t-open', 'leaf', 'Net carbs', prefs().net ? 'Used for your carbs target' : 'Not used', 'net') + row('t-open', 'pill', 'Nutrient targets', own ? own + ' of your own' : 'The standard ones for you', 'nutr') + '</div>' + diaryRows();
    }
  };
  function diaryRows() {
    const p = prefs(), h = Object.keys(p.hide || {}).filter(k => p.hide[k]).length, rep = Object.values(set().rep).filter(x => x.on !== false).length;
    return '<h3>Diary</h3><div class="t-rows">' + row('t-open', 'bowl', 'Meals', Food.groups().map(g => g.n).join(', '), 'meals') + row('t-open', 'text', 'What the diary shows', (h ? h + (h === 1 ? ' part hidden' : ' parts hidden') : 'Everything') + ', in ' + (p.kj ? 'kJ' : 'kcal'), 'show') +
      row('t-open', 'drop', 'Water', p.water > 0 ? r2(p.water / 1000) + ' L a day, cup of ' + (p.cup || 250) + ' ml' : 'No goal, cup of ' + (p.cup || 250) + ' ml', 'water') + row('t-open', 'cal', 'Repeating foods', rep ? rep + (rep === 1 ? ' food goes' : ' foods go') + ' in by itself' : 'None yet', 'reps') + '</div>';
  }
  const pages = {};
  let live = null;            // what a slider is at while you drag it
  U.settings = () => go(sets);
  acts['t-settings'] = () => U.settings();
  acts['t-open'] = b => { live = null; go(pages[b.dataset.v]); };
  // Straight to one part: 'goal', 'macros', 'energy', 'meals'…
  U.setting = k => { live = null; go(pages[k] || sets); };

  // ------------------------------------------------------------ details, goal, energy
  const actPicks = p => picks('Your usual day', Nutri.ACTIVITY.map(a => pick('t-pact', a[0], String(p.act) === a[0], a[1], a[2])).join(''));
  pages.who = {
    id: 't-who', title: 'Your details', wide: true,
    html: () => { const p = Food.person(today()); return seg([['m', 'Man'], ['f', 'Woman']], 't-psex', p.sex, 'Sex, for the formula') + '<div class="t-grid">' + nbox('t-pborn', 'Birth year', set().profile.born) + nbox('t-pcm', 'Height', set().profile.cm, 'cm') + nbox('t-pkg', 'Weight today', r1(p.kg), 'kg') + '</div>' + err + '<h3>Your usual day, without training</h3>' + actPicks(p) + note('Workouts and other exercise come on top of this when you log them.'); }
  };
  const prof = o => put(s => Object.assign(s.profile, o));
  acts['t-psex'] = b => prof({sex: b.dataset.v}); acts['t-pact'] = b => prof({act: b.dataset.v});
  kept['t-pborn'] = v => (okBorn(read(v)) ? (bad('t-pborn', ''), prof({born: read(v)})) : bad('t-pborn', 'Type your birth year, such as 1995.'));
  kept['t-pcm'] = v => (okCm(read(v)) ? (bad('t-pcm', ''), prof({cm: read(v)})) : bad('t-pcm', 'Type your height in cm, such as 175.'));
  const weigh = kg => { if (UI.S) UI.change(() => { UI.S.body = UI.S.body.filter(x => x.t !== today()).concat([{t: today(), kg: kg}]); return {ok: true}; }); prof({kg: kg}); };
  kept['t-pkg'] = v => (okKg(read(v)) ? (bad('t-pkg', ''), weigh(read(v))) : bad('t-pkg', 'Type your weight in kg, such as 72.5.'));

  pages.goal = {
    id: 't-goal', title: 'Goal', wide: true, on: fill,
    html: () => {
      const p = Food.person(today()), g = set().goal, kind = kindOf(g), pace = live && live.pace !== undefined ? live.pace : g.pace, c = calc(p, Object.assign({}, g, {pace: pace}));
      return '<div class="t-goal">' + chips(GOALS, 't-gkind', kind) + '</div>' +
        (g.own > 0 ? warn('You use a fixed target of ' + en(g.own) + ', so the pace does not change it.') + '<button class="btn wide" data-act="t-gfree">Work it out from my goal</button>' : '') +
        (kind ? paceBox('t-gpace', kind, pace, p.kg) + '<div class="t-grid two">' + nbox('t-gkg', 'Goal weight, if you have one', g.kg || '', 'kg') + '<p class="t-when">' + esc(whenText(p.kg, g.kg || '', c, kind)) + '</p></div>' + err + careful(p, g.kg, c, kind) : KEEP) +
        '<div class="t-now"><p><b class="num">' + en(c.kcal) + '</b> on a day without exercise</p><small>You use about ' + en(c.usual) + '. 1 kg of body weight is about ' + (prefs().kj ? '32,200 kJ' : '7,700 kcal') + '.</small></div>' + note('The advice in your training uses the same goal.');
    }
  };
  const setKind = k => { if (UI.S && (UI.S.prefs.goal || '') !== k) UI.change(() => { UI.S.prefs.goal = k; return {ok: true}; }); put(s => { s.goal.pace = usualPace(k, Food.weightOn(today())); s.goal.kg = 0; }); };
  // For the body screen: 'cut', '' or 'build', the same goal for training and food.
  U.goal = setKind;
  acts['t-gkind'] = b => { live = null; if (b.dataset.v !== kindOf(set().goal)) setKind(b.dataset.v); }; acts['t-gfree'] = () => put(s => { s.goal.own = 0; });
  Kit.typing('t-gpace', v => { live = {pace: (kindOf(set().goal) === 'cut' ? -1 : 1) * Number(v)}; Kit.swap(); }); kept['t-gpace'] = () => { const x = live; live = null; if (x) put(s => { s.goal.pace = x.pace; }); };
  kept['t-gkg'] = v => { const x = read(v); if (x !== '' && !okKg(x)) return bad('t-gkg', 'Type your goal weight in kg, such as 70.'); bad('t-gkg', ''); put(s => { s.goal.kg = x || 0; }); };

  pages.energy = {
    id: 't-energy', title: 'Energy', wide: true,
    html: () => {
      const p = Food.person(today()), g = set().goal, by = p.bmrBy || '', c = calc(p, g), b = Nutri.burned(p, 0, 0, 0), fat = Food.lastOf('fat');
      return '<div class="t-now"><p><b class="num">' + en(c.usual) + '</b> used on a day without exercise</p><small>' + en(b.bmr) + ' at rest, ' + en(b.base) + ' for your usual day' + (p.tef ? ', and a tenth of what you eat to digest it' : '') + '</small></div>' +
        '<h3>Energy at rest</h3>' + picks('Energy at rest', pick('t-by', '', by === '', 'By height and weight', 'Mifflin-St Jeor: the best choice for most people') + pick('t-by', 'fat', by === 'fat', 'By body fat', 'Katch-McArdle: better if you are lean and know your body fat') + pick('t-by', 'own', by === 'own', 'Your own number', p.bmrOn ? 'Worked out from your logs on ' + Kit.short(p.bmrOn) : 'From a test, or worked out from your logs')) +
        (by === 'fat' ? '<div class="t-grid two">' + nbox('t-fat', 'Body fat', fat ? r1(fat.v) : '', '%') + '<p class="t-when">' + (fat ? 'Measured on ' + Kit.short(fat.d) + '.' : 'Until you fill this in, height and weight are used.') + '</p></div>' : by === 'own' ? '<div class="t-grid two">' + nbox('t-bmr', 'Energy at rest', p.bmr ? Math.round(p.bmr) : '', 'kcal') + '<p class="t-when">' + (p.bmr ? '' : 'Until you fill this in, height and weight are used.') + '</p></div>' : '') +
        '<h3>Your target</h3>' + picks('Your target', pick('t-own', '', !(g.own > 0), 'Worked out from your goal', en(calc(p, Object.assign({}, g, {own: 0})).kcal) + ' without exercise') + pick('t-own', '1', g.own > 0, 'A fixed number', 'The same every day' + (g.addEx && g.own > 0 ? ', plus exercise' : ''))) + (g.own > 0 ? '<div class="t-grid two">' + nbox('t-okcal', 'Target a day', g.own, 'kcal') + '<p class="t-when">' + (Math.abs(c.eff) < .03 ? 'Your weight would stay the same.' : 'About ' + r2(Math.abs(c.eff)) + ' kg a week ' + (c.eff < 0 ? 'down.' : 'up.')) + '</p></div>' : '') + err +
        '<h3>Exercise and digestion</h3><div class="t-rows">' + tog('t-addex', '', g.own > 0 ? g.addEx : g.addEx !== false, 'Exercise adds to your target', 'You may eat back what you burn') + tog('t-nowork', '', !prefs().noWork, 'Count your workouts', 'The sets and cardio you log in this app') + tog('t-tef', '', p.tef, 'Add digestion on top', 'Your usual day already includes it, so most people leave this off') + '</div><h3>Your usual day, without training</h3>' + actPicks(p);
    }
  };
  acts['t-by'] = b => prof({bmrBy: b.dataset.v}); acts['t-tef'] = () => prof({tef: !set().profile.tef});
  acts['t-addex'] = () => put(s => { const g = s.goal, on = g.own > 0 ? !!g.addEx : g.addEx !== false; g.addEx = !on; }); acts['t-nowork'] = () => put(s => { s.prefs.noWork = !s.prefs.noWork; });
  acts['t-own'] = b => put(s => { s.goal.own = b.dataset.v ? s.goal.own || calc(Food.person(today()), Object.assign({}, s.goal, {own: 0})).kcal : 0; });
  kept['t-fat'] = v => { const x = read(v); if (!(x >= 3 && x <= 60)) return bad('t-fat', 'Type your body fat in percent, such as 18.'); bad('t-fat', ''); const d = today(); run(w => { const e = w(Food.year(d)).e, old = Object.keys(e).find(i => e[i].k === 'fat' && e[i].d === d); e[old || Food.id('b')] = {k: 'fat', d: d, t: Kit.now(), v: x}; }, 'Body fat saved'); Kit.swap(); };
  kept['t-bmr'] = v => { const x = read(v); if (!(x >= 700 && x <= 4500)) return bad('t-bmr', 'Type a number of kcal between 700 and 4,500.'); bad('t-bmr', ''); prof({bmr: x, bmrOn: ''}); };
  kept['t-okcal'] = v => { const x = read(v); if (!(x >= 800 && x <= 8000)) return bad('t-okcal', 'Type a number of kcal between 800 and 8,000.'); bad('t-okcal', ''); put(s => { s.goal.own = Math.round(x); }); };

  // ------------------------------------------------------------ macros, also of one day plan
  let tid = '';               // '' = the usual macros, else the id of a day plan
  const mixOf = () => (tid ? set().temps[tid] || set().macros : set().macros);
  const saveMix = (o, whole) => { live = null; put(s => { if (tid) s.temps[tid] = whole ? Object.assign({n: s.temps[tid].n}, o) : Object.assign(s.temps[tid], o); else s.macros = whole ? o : Object.assign(s.macros, o); }); };
  const PRE = [['25-45-30', 'Balanced'], ['35-40-25', 'High protein'], ['30-20-50', 'Low carb'], ['20-55-25', 'Endurance']];
  function editor() {
    const p = Food.person(today()), m = Object.assign({}, mixOf(), live && live.m), base = calc(p, set().goal).kcal, kc = m.by === 'fixed' && m.lead ? Math.round(4 * m.p + 4 * m.c + 9 * m.f) : base, x = Nutri.macros(m, kc, p), sum = 4 * x.prot + 4 * x.carb + 9 * x.fat;
    let h = seg([['ratio', 'Percent'], ['kg', 'Per kg'], ['fixed', 'Grams'], ['keto', 'Keto']], 't-mby', m.by, 'How you set your macros');
    if (m.by === 'ratio') h += chips(PRE, 't-mpre', m.p + '-' + m.c + '-' + m.f) + mixSliders(m, x, 't-m') + note('Move one and the other two make room, so it is always 100%.');
    else if (m.by === 'kg') h += '<div class="t-mix">' + [['kgp', 'Protein', 't1', 1, 3.2, m.kgp || 2, x.prot], ['kgf', 'Fat', 't3', .5, 2, m.kgf || .9, x.fat]].map(q => '<div class="' + q[2] + '"><div class="t-mh"><span><i></i>' + q[1] + '</span><em class="num">' + q[6] + ' g</em><b class="num">' + r1(q[5]) + ' g per kg</b></div>' + slide('t-m' + q[0], {n: q[1] + ' in g per kg of body weight', min: q[3], max: q[4], step: .1, v: r1(q[5]), say: r1(q[5]) + ' g per kg', tone: q[2]}) + '</div>').join('') + '</div>' + note('Carbs get what is left. For building muscle, 1.6 to 2.2 g of protein per kg is enough for nearly everyone.');
    else if (m.by === 'fixed') h += '<div class="t-grid">' + nbox('t-mxp', 'Protein', m.p, 'g') + nbox('t-mxc', 'Carbs', m.c, 'g') + nbox('t-mxf', 'Fat', m.f, 'g') + '</div>' + err + '<div class="t-rows">' + tog('t-mlead', '', m.lead, 'These grams set your energy target', 'Together they are ' + en(4 * m.p + 4 * m.c + 9 * m.f)) + '</div>' + (!m.lead && Math.abs(sum - base) > 60 ? note('That is ' + en(Math.abs(sum - base)) + (sum > base ? ' more' : ' less') + ' than your target of ' + en(base) + '.') : '');
    else h += picks('Keto', Object.entries(Nutri.KETO).map(([k, q]) => pick('t-mketo', k, (m.keto || 'moderate') === k, q[0], 'Up to ' + q[2] + ' g net carbs, ' + q[1] + ' g protein per kg without fat')).join('')) + note('Fat gets what is left. ' + (p.fat ? 'Your weight without fat is worked out with your body fat of ' + r1(p.fat) + '%.' : 'Your body fat is not known, so an average is used for your weight without fat.'));
    return h + '<div class="t-now"><p><b class="num">' + en(kc) + '</b> on a day without exercise</p>' + mac3(x, m.by === 'keto') + '</div>';
  }
  pages.macros = {id: 't-macros', title: 'Macros', wide: true, on: fill, html: () => { tid = ''; return editor(); }};
  const was = {};
  acts['t-mby'] = b => {
    const v = b.dataset.v, m = mixOf(); if (v === m.by) return; const p = Food.person(today()), x = Nutri.macros(m, calc(p, set().goal).kcal, p), e = 4 * x.prot + 4 * x.carb + 9 * x.fat || 1;
    // Back to what it was before keto; else the new way starts at about the same amounts, and after keto at ordinary ones.
    if (v === 'keto') was[tid] = Object.assign({}, m); else if (m.by === 'keto' && v !== 'fixed') return saveMix(was[tid] && was[tid].by === v ? Object.assign({}, was[tid]) : v === 'kg' ? {by: v, kgp: 2, kgf: .9} : {by: v, p: 25, c: 45, f: 30}, true);
    if (v === 'ratio') { const a = Math.round(400 * x.prot / e), c = Math.round(400 * x.carb / e); saveMix({by: v, p: a, c: c, f: 100 - a - c}, true); } else if (v === 'fixed') saveMix({by: v, p: x.prot, c: x.carb, f: x.fat}, true);
    else if (v === 'kg') saveMix({by: v, kgp: clamp(r1(x.prot / p.kg), 1, 3.2), kgf: clamp(r1(x.fat / p.kg), .5, 2)}, true); else saveMix({by: v, keto: 'moderate'}, true);
  };
  acts['t-mpre'] = b => { const a = b.dataset.v.split('-').map(Number); saveMix({by: 'ratio', p: a[0], c: a[1], f: a[2]}, true); };
  ['p', 'c', 'f'].forEach(k => {
    Kit.typing('t-m' + k, v => { live = {m: linked(Object.assign({}, mixOf(), live && live.m), k, Number(v))}; Kit.swap(); }); kept['t-m' + k] = () => { if (live && live.m) saveMix({p: live.m.p, c: live.m.c, f: live.m.f}); };
    kept['t-mx' + k] = v => { const x = read(v); if (!(x >= 0 && x <= 1500)) return bad('t-mx' + k, 'Type a number of grams, such as 150.'); bad('t-mx' + k, ''); saveMix({[k]: Math.round(x)}); };
  });
  ['kgp', 'kgf'].forEach(k => { Kit.typing('t-m' + k, v => { live = {m: {[k]: Number(v)}}; Kit.swap(); }); kept['t-m' + k] = () => { if (live && live.m) saveMix(live.m); }; });
  acts['t-mketo'] = b => saveMix({keto: b.dataset.v}); acts['t-mlead'] = () => saveMix({lead: !mixOf().lead});

  // ------------------------------------------------------------ day plans
  const temps = () => Object.entries(set().temps).map(([k, x]) => Object.assign({id: k}, x)).sort((a, b) => (a.n || '').localeCompare(b.n || ''));
  const usualDays = () => wdays.filter(w => !set().temps[set().week[w[0]]]);
  function todayPick(d) {
    const on = Food.day(d).mac || '', wid = set().week[Core.dateOf(d).getDay()], wk = set().temps[wid];
    return '<div class="chips" role="group">' + [['', (wk ? wk.n : 'Usual') + ', as planned']].concat(wk ? [['-', 'Usual']] : [], temps().filter(x => !wk || x.id !== wid).map(x => [x.id, x.n])).map(x => '<button data-act="t-dmac" data-d="' + d + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (on === x[0]) + '">' + esc(x[1]) + '</button>').join('') + '</div>';
  }
  const onlyDay = d => { const n = Kit.dayName(d); return n === 'Today' || n === 'Yesterday' || n === 'Tomorrow' ? n.toLowerCase() : n; };
  pages.days = {
    id: 't-days', title: 'Different days', wide: true,
    html: () => {
      const l = temps(), d = U.day || today(), u = usualDays();
      return '<p class="sub">Eat differently on some days, such as more carbs on training days.</p><div class="t-plan"><button class="t-row" data-act="t-open" data-v="macros"><span class="t-tx"><b>Usual</b><small>' + esc(macroWords(set().macros)) + '</small></span>' + ic('next', 't-go') + '</button><p class="t-days">' + (u.length === 7 ? 'Every day' : u.length ? u.map(x => x[1]).join(', ') : 'On no day') + '</p></div>' +
        l.map(x => '<div class="t-plan" data-k="' + x.id + '"><button class="t-row" data-act="t-plan" data-v="' + x.id + '"><span class="t-tx"><b>' + esc(x.n) + '</b><small>' + esc(macroWords(x)) + '</small></span>' + ic('next', 't-go') + '</button><div class="t-wd" role="group" aria-label="Days of ' + esc(x.n) + '">' + wdays.map(w => '<button data-act="t-wd" data-i="' + x.id + '" data-v="' + w[0] + '" aria-pressed="' + (set().week[w[0]] === x.id) + '">' + w[1] + '</button>').join('') + '</div></div>').join('') +
        '<button class="btn wide t-add" data-act="t-newplan">' + ic('plus') + 'Add a day plan</button>' + (l.length ? '<h3>Only ' + esc(onlyDay(d)) + '</h3>' + todayPick(d) : '');
    }
  };
  pages.plan = {
    id: 't-planed', title: 'Day plan', wide: true, on: fill,
    html: () => { const x = set().temps[tid]; if (!x) return ''; return '<label class="lab" for="t-pn">Name<input class="field" id="t-pn" maxlength="24" autocomplete="off" value="' + esc(x.n) + '"></label>' + editor() + '<button class="btn bad wide" data-act="t-delplan">Remove this plan</button>'; }
  };
  acts['t-plan'] = b => { live = null; tid = b.dataset.v; go(pages.plan); };
  acts['t-newplan'] = () => { const k = Food.id('t'), n = Object.keys(set().temps).length, m = JSON.parse(JSON.stringify(set().macros)); run(w => { w('set').temps[k] = Object.assign(m.by === 'ratio' ? linked(m, 'c', Math.min(70, m.c + 10)) : m, {n: ['Training day', 'Rest day', 'Weekend'][n] || 'Day plan ' + (n + 1)}); }); live = null; tid = k; go(pages.plan); };
  acts['t-delplan'] = () => { const k = tid; Kit.pop(); run(w => { const s = w('set'); delete s.temps[k]; Object.keys(s.week).forEach(d => { if (s.week[d] === k) delete s.week[d]; }); }, 'Day plan removed'); Kit.swap(); };
  kept['t-pn'] = v => { const n = v.trim(); if (n) put(s => { if (s.temps[tid]) s.temps[tid].n = n; }); };
  acts['t-wd'] = b => put(s => { const d = b.dataset.v, k = b.dataset.i; if (s.week[d] === k) delete s.week[d]; else s.week[d] = k; });
  acts['t-dmac'] = b => { run(w => { const x = Food.wday(w, b.dataset.d); if (b.dataset.v) x.mac = b.dataset.v; else delete x.mac; }); Kit.swap(); };
  U.dayTargets = d => go({id: 't-day', title: 'Targets for ' + onlyDay(d), html: () => { const p = Food.plan(d); return '<div class="t-now"><p><b class="num">' + en(p.kcal) + '</b></p>' + mac3(p.mac, Food.macroOf(d).by === 'keto') + '</div>' + (temps().length ? '<h3>This day only</h3>' + todayPick(d) : '') + '<div class="t-rows t-gap">' + row('t-open', 'cal', 'Different days', 'Plans for training days, rest days or weekends', 'days') + row('t-open', 'chart', 'Macros', macroWords(set().macros), 'macros') + '</div>'; }});

  // ------------------------------------------------------------ net carbs
  pages.net = {
    id: 't-net', title: 'Net carbs', wide: true,
    html: () => { const p = prefs(); return '<p class="sub">Carbs that your body can use: all carbs minus fibre, and minus what you choose below.</p><div class="t-rows">' + tog('t-pref', 'net', p.net, 'Use net carbs for my carbs target', 'Keto always does') + '</div><h3>Subtract from the carbs</h3><div class="t-rows"><div class="t-tog"><span><b>Fibre</b><small>Always</small></span></div>' + tog('t-pref', 'polyIn', !p.polyIn, 'Sugar alcohols', 'Such as erythritol and maltitol') + tog('t-pref', 'alluIn', !p.alluIn, 'Allulose', 'A sugar your body hardly uses') + tog('t-pref', 'frucOut', p.frucOut, 'Fructose', 'Only for special diets') + '</div>'; }
  };
  acts['t-pref'] = b => put(s => { s.prefs[b.dataset.v] = !s.prefs[b.dataset.v]; });

  // ------------------------------------------------------------ nutrient targets
  let nq = '', nk = '', nOwn = false;
  const FIXED = {kcal: 'energy', prot: 'macros', carb: 'macros', fat: 'macros', net: 'macros'};
  const std = () => { const p = Food.person(today()); return Nutri.needs(Object.assign({}, p, {kcal: calc(p, set().goal).kcal})); };
  const lim = (t, u) => { if (!t || (!(t.min > 0) && !(t.max > 0))) return 'No target'; const f = x => Nutri.fmt(x, u); return (t.min > 0 && t.max > 0 ? f(t.min) + ' to ' + f(t.max) : t.min > 0 ? 'At least ' + f(t.min) : 'At most ' + f(t.max)) + ' ' + u; };
  pages.nutr = {
    id: 't-nutr', title: 'Nutrient targets', wide: true,
    html: () => {
      const s = std(), own = set().own, q = nq.trim().toLowerCase(), n = Object.keys(own).length, l = Nutri.LIST.filter(x => (!nOwn || own[x.k]) && (!q || x.n.toLowerCase().includes(q) || x.g.toLowerCase().includes(q)));
      return '<p class="sub">Standard: the American and Canadian daily amounts for your age and sex.</p><label class="t-find">' + ic('search') + '<input id="t-nq" type="search" placeholder="Search nutrients" aria-label="Search nutrients" autocomplete="off" value="' + esc(nq) + '"></label>' + (n ? chips([['', 'All'], ['1', 'Your own, ' + n]], 't-nown', nOwn ? '1' : '') : '') +
        Nutri.PARTS.map(g => { const a = l.filter(x => x.g === g); return a.length ? '<h3 data-k="h' + g + '">' + g + '</h3><div class="t-rows" data-k="g' + g + '">' + a.map(x => '<button class="t-row slim" data-k="n' + x.k + '" data-act="' + (FIXED[x.k] ? 't-open' : 't-nut') + '" data-v="' + (FIXED[x.k] || x.k) + '"><span class="t-tx' + (x.in ? ' in' : '') + '"><b>' + esc(x.n) + '</b></span><span class="t-val num' + (own[x.k] ? ' own' : '') + '">' + (FIXED[x.k] ? 'From your ' + (x.k === 'kcal' ? 'goal' : 'macros') : esc(lim(own[x.k] || s[x.k], x.u))) + (own[x.k] ? '<small>Your own</small>' : '') + '</span></button>').join('') + '</div>' : ''; }).join('') +
        (l.length ? '' : '<p class="t-note">No nutrient with that name.</p>') + (n ? '<button class="btn wide" data-act="t-nall">All back to standard</button>' : '');
    }
  };
  Kit.typing('t-nq', v => { nq = v; Kit.swap(); }); acts['t-nown'] = b => { nOwn = !!b.dataset.v; Kit.swap(); };
  acts['t-nall'] = () => { nOwn = false; put(s => { s.own = {}; }, 'All targets are back to standard'); };
  pages.nut = {
    id: 't-nut', get title() { return Nutri.BY[nk].n; },
    html: () => { const x = Nutri.BY[nk], s = std()[nk], o = set().own[nk], t = o || s || {}; return '<p class="sub">Standard for you: ' + esc(lim(s, x.u).replace(/^./, c => c.toLowerCase())) + '.</p><div class="t-grid two">' + nbox('t-nmin', 'At least', t.min > 0 ? t.min : '', x.u) + nbox('t-nmax', 'At most', t.max > 0 ? t.max : '', x.u) + '</div>' + err + note('Leave both empty for no target. The nutrient is then only counted.') + '<div class="row">' + (o ? '<button class="btn" data-act="t-nstd">Back to standard</button>' : '') + '<button class="btn main" data-act="t-nsave">Save</button></div>'; }
  };
  acts['t-nut'] = b => { nk = b.dataset.v; go(pages.nut); };
  // For the nutrient screens: change the target of one nutrient.
  U.target = k => { if (FIXED[k]) { live = null; go(pages[FIXED[k]]); } else { nk = k; go(pages.nut); } };
  const back = () => { if (Kit.depth > 1) Kit.pop(); else UI.close(); };
  acts['t-nstd'] = () => { const k = nk; back(); put(s => { delete s.own[k]; }, Nutri.BY[k].n + ' is back to standard'); };
  acts['t-nsave'] = () => {
    const a = read($('t-nmin').value), z = read($('t-nmax').value); bad('t-nmin', ''); bad('t-nmax', '');
    if (Number.isNaN(a)) return bad('t-nmin', 'Type a number, or leave it empty.'); if (Number.isNaN(z)) return bad('t-nmax', 'Type a number, or leave it empty.'); if (a && z && a >= z) return bad('t-nmax', 'The most must be higher than the least.');
    const k = nk, s = std()[k] || {}, o = {}; if (a) o.min = a; if (z) o.max = z; back(); put(w => { if ((o.min || 0) === (s.min || 0) && (o.max || 0) === (s.max || 0)) delete w.own[k]; else w.own[k] = o; }, Nutri.BY[k].n + ' target saved');
  };

  // ------------------------------------------------------------ meals
  const allMeals = () => Object.entries(set().groups).map(([k, g]) => Object.assign({id: k}, g)).sort((a, b) => a.o - b.o);
  pages.meals = {
    id: 't-meals', title: 'Meals', wide: true,
    html: () => {
      const l = allMeals(), many = l.filter(g => !g.off).length;
      return '<p class="sub">The parts of your day, in your order. Hiding one keeps what is in it.</p>' + l.map((g, i) => '<div class="t-meal' + (g.off ? ' off' : '') + '" data-k="' + g.id + '"><input id="t-g' + g.id + '" data-meal="' + g.id + '" maxlength="24" autocomplete="off" aria-label="Name of meal ' + (i + 1) + '" value="' + esc(g.n) + '"><button class="sq" data-act="t-gmove" data-i="' + g.id + '" data-v="-1" aria-label="Move ' + esc(g.n) + ' up"' + (i ? '' : ' disabled') + '>' + ic('up') + '</button><button class="sq" data-act="t-gmove" data-i="' + g.id + '" data-v="1" aria-label="Move ' + esc(g.n) + ' down"' + (i < l.length - 1 ? '' : ' disabled') + '>' + ic('down') + '</button>' +
        '<label class="t-time">Usual time<input type="time" data-mealt="' + g.id + '" value="' + esc(g.t || '') + '"></label><button class="t-tog" role="switch" data-act="t-goff" data-v="' + g.id + '" aria-checked="' + !g.off + '"' + (!g.off && many < 2 ? ' disabled' : '') + ' aria-label="Show ' + esc(g.n) + '"><span>' + (g.off ? 'Hidden' : 'Shown') + '</span><i></i></button></div>').join('') +
        (l.length < 8 ? '<button class="btn wide t-add" data-act="t-gadd">' + ic('plus') + 'Add a meal</button>' : note('Eight is the most.'));
    }
  };
  document.addEventListener('change', e => {
    const t = e.target, d = t.dataset; if (!d) return;
    if (d.meal) { const n = t.value.trim(); if (n) put(s => { s.groups[d.meal].n = n; }); else t.value = set().groups[d.meal].n; } if (d.mealt) put(s => { s.groups[d.mealt].t = t.value; });
  });
  acts['t-gmove'] = b => { const l = allMeals(), i = l.findIndex(g => g.id === b.dataset.i), j = i + Number(b.dataset.v); if (!l[j]) return; [l[i], l[j]] = [l[j], l[i]]; put(s => l.forEach((g, k) => { s.groups[g.id].o = k + 1; })); };
  acts['t-goff'] = b => put(s => { const g = s.groups[b.dataset.v]; if (g.off) delete g.off; else g.off = 1; });
  acts['t-gadd'] = () => { const k = Food.id('g'); put(s => { s.groups[k] = {n: ['Before training', 'After training', 'Late snack', 'Second breakfast'].find(n => !Object.values(s.groups).some(g => g.n === n)) || 'Meal', o: Math.max(0, ...Object.values(s.groups).map(g => g.o)) + 1}; }); const e = $('t-g' + k); if (e) { e.focus(); e.select(); } };

  // ------------------------------------------------------------ what the diary shows, water
  const HIDE = [['week', 'The days of the week'], ['streak', 'Days in a row'], ['ring', 'Energy at the top'], ['macros', 'Macros'], ['strip', 'Nutrients and scores'], ['usual', 'What you often eat'], ['water', 'Water'], ['ex', 'Exercise'], ['fast', 'Fasting'], ['body', 'Measurements'], ['notes', 'Notes']];
  pages.show = {
    id: 't-show', title: 'What the diary shows', wide: true,
    html: () => { const p = prefs(), h = p.hide || {}; return '<h3>Energy in</h3>' + seg([['', 'kcal'], ['1', 'kJ']], 't-kj', p.kj ? '1' : '', 'Unit of energy') + '<h3>The number at the top</h3>' + seg([['1', 'What is left'], ['', 'What you ate']], 't-left', p.left !== 0 ? '1' : '', 'The number at the top') + '<h3>Your food as</h3>' + seg([['', 'Meals'], ['1', 'One list by time']], 't-flat', p.flat ? '1' : '', 'How your food is ordered') + '<h3>Shown</h3><div class="t-rows">' + HIDE.map(x => tog('t-hide', x[0], !h[x[0]], x[1])).join('') + tog('t-pref', 'times', p.times, 'Times', 'When you ate something') + '</div>'; }
  };
  acts['t-kj'] = b => put(s => { s.prefs.kj = b.dataset.v ? 1 : 0; }); acts['t-left'] = b => put(s => { s.prefs.left = b.dataset.v ? 1 : 0; }); acts['t-flat'] = b => put(s => { s.prefs.flat = b.dataset.v ? 1 : 0; });
  acts['t-hide'] = b => put(s => { const h = Object.assign({}, s.prefs.hide), k = b.dataset.v; if (h[k]) delete h[k]; else h[k] = 1; s.prefs.hide = h; });
  const opts = (l, v, f) => l.map(x => [x, f(x)]).concat(v && !l.includes(v) ? [[v, f(v)]] : []);
  pages.water = {
    id: 't-water', title: 'Water',
    html: () => { const p = prefs(), w = p.water || 0, c = p.cup || 250; return '<h3>Goal for a day</h3>' + chips(opts([0, 1500, 2000, 2500, 3000], w, x => (x ? r2(x / 1000) + ' L' : 'None')), 't-water', w) + '<h3>One tap adds</h3>' + chips(opts([150, 200, 250, 330, 500], c, x => x + ' ml'), 't-cup', c) + '<div class="t-grid two">' + nbox('t-waterx', 'Another goal', '', 'ml') + nbox('t-cupx', 'Another cup', '', 'ml') + '</div>' + err; }
  };
  acts['t-water'] = b => put(s => { s.prefs.water = Number(b.dataset.v); }); acts['t-cup'] = b => put(s => { s.prefs.cup = Number(b.dataset.v); });
  kept['t-waterx'] = (v, e) => { const x = read(v); if (x === '') return; if (!(x >= 250 && x <= 10000)) return bad('t-waterx', 'Type a number of ml, such as 2250.'); bad('t-waterx', ''); e.value = ''; put(s => { s.prefs.water = Math.round(x); }); };
  kept['t-cupx'] = (v, e) => { const x = read(v); if (x === '') return; if (!(x >= 20 && x <= 2000)) return bad('t-cupx', 'Type a number of ml, such as 300.'); bad('t-cupx', ''); e.value = ''; put(s => { s.prefs.cup = Math.round(x); }); };

  // ------------------------------------------------------------ repeating foods
  let rk = '';
  const amountText = r => (r.u === 'g' || r.u === 'ml' ? r1(r.a * r.w) + ' ' + r.u : FoodUI.portion(r.a, r.u));
  const dayText = l => { l = l || []; if (l.length === 7) return 'Every day'; if (l.length === 5 && !l.includes(0) && !l.includes(6)) return 'Monday to Friday'; if (l.length === 2 && l.includes(0) && l.includes(6)) return 'At the weekend'; return wdays.filter(w => l.includes(w[0])).map(w => w[1]).join(', ') || 'On no day'; };
  pages.reps = {
    id: 't-reps', title: 'Repeating foods', wide: true,
    html: () => { const l = Object.entries(set().rep), g = set().groups; return '<p class="sub">These go into your diary by themselves, such as your morning coffee or a supplement. You can still take one out on a day.</p>' + (l.length ? '<div class="t-rows">' + l.map(([k, r]) => '<button class="t-row" data-k="' + k + '" data-act="t-rep" data-v="' + k + '"><span class="t-tx"><b>' + esc(Food.nameOf(r.f)) + '</b><small>' + esc([amountText(r), (g[r.m] || {}).n, r.on === false ? 'Paused' : dayText(r.days)].filter(Boolean).join(' · ')) + '</small></span>' + ic('next', 't-go') + '</button>').join('') + '</div>' : '') + '<button class="btn ' + (l.length ? '' : 'main ') + 'wide t-add" data-act="t-repadd">' + ic('plus') + 'Add a food</button>'; }
  };
  pages.rep = {
    id: 't-rep', get title() { return Food.nameOf((set().rep[rk] || {}).f || ''); }, wide: true,
    html: () => { const r = set().rep[rk]; if (!r) return ''; return '<div class="t-rows">' + row('t-repam', 'scale', 'Amount', amountText(r)) + tog('t-repon', '', r.on !== false, 'Goes in by itself', r.on === false ? 'Paused' : 'On the days below') + '</div><h3>Meal</h3>' + chips(Food.groups().map(g => [g.id, g.n]), 't-repm', r.m) + '<h3>Days</h3><div class="t-wd" role="group" aria-label="Days">' + wdays.map(w => '<button data-act="t-repd" data-v="' + w[0] + '" aria-pressed="' + (r.days || []).includes(w[0]) + '">' + w[1] + '</button>').join('') + '</div><button class="btn bad wide" data-act="t-repdel">Remove</button>'; }
  };
  const rep = fn => put(s => { if (s.rep[rk]) fn(s.rep[rk]); });
  // After choosing a food or an amount: back at the panel it was for.
  const backTo = () => setTimeout(() => { const t = Kit.top(); if (t && t.id === 't-rep') Kit.swap(); else if (t && t.id === 't-reps') Kit.push(pages.rep); else { Kit.open(pages.reps); Kit.push(pages.rep); } }, 0);
  acts['t-rep'] = b => { rk = b.dataset.v; go(pages.rep); };
  acts['t-repadd'] = () => {
    if (!U.add) { UI.toast('Adding food is not ready yet.'); return; }
    U.add({ctx: 'rep', on: x => { const k = Food.id('p'); run(w => { w('set').rep[k] = {f: x.f, a: x.a, u: x.u, w: x.w, m: Food.groups()[0].id, t: '', days: [0, 1, 2, 3, 4, 5, 6], on: true, from: today()}; }); rk = k; backTo(); }});
  };
  acts['t-repam'] = () => { const r = set().rep[rk]; if (U.amount && r) U.amount({f: r.f, a: r.a, u: r.u, w: r.w, title: 'Amount', on: x => { rep(q => { q.a = x.a; q.u = x.u; q.w = x.w; }); backTo(); }}); };
  acts['t-repon'] = () => rep(r => { r.on = r.on === false; }); acts['t-repm'] = b => rep(r => { r.m = b.dataset.v; });
  acts['t-repd'] = b => rep(r => { const d = Number(b.dataset.v), l = r.days || []; r.days = l.includes(d) ? l.filter(x => x !== d) : l.concat([d]); });
  acts['t-repdel'] = () => { const k = rk; back(); put(s => { delete s.rep[k]; }, 'Taken off the list'); };
})();

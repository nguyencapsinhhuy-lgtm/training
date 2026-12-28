'use strict';
// The diary and adding food.
(() => {
  const FoodUI = window.FoodUI = window.FoodUI || {}, {esc, $} = UI, ic = Kit.ic, AT = Nutri.AT;
  const has = k => typeof FoodUI[k] === 'function', call = (k, ...a) => (has(k) ? FoodUI[k](...a) : UI.toast('This part is not ready yet.')), html = (k, ...a) => (has(k) ? FoodUI[k](...a) || '' : '');
  const call_ = k => { if (has(k)) FoodUI[k](); };
  const hide = () => Food.prefs().hide || {}, fine = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const kj = () => !!Food.prefs().kj, E = x => Math.round((x || 0) * (kj() ? 4.184 : 1)).toLocaleString('en'), eu = () => (kj() ? 'kJ' : 'kcal');
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), first = s => String(s).split(/[,(]/)[0].trim();

  let part = 'diary', day = Food.today(), at = day, ran = '', stuck = false;
  let sel = null;                                // the ids that are selected, or null when not selecting
  let clip = null;                               // what was copied: {l: [entries], t: 'text'}
  try { clip = JSON.parse(localStorage.getItem('d-clip') || 'null'); } catch (e) { /* none */ }
  const live = () => UI.S && UI.tab === 'food' && part === 'diary' && !UI.panel;

  // Things worked out from all days are kept until something changes.
  let stamp = '', kept = {}, touched = 0;
  // While one screen is being made nothing can change, so then it is checked only at the start.
  let still = false; const calmly = fn => { once('', () => 0); still = true; try { return fn(); } finally { still = false; } };
  function once(k, fn) {
    if (still) return k in kept ? kept[k] : (kept[k] = fn());
    if (UI.S) touched = UI.S.touched;
    const D = Food.all(); let v = String(touched) + at; for (const n in D) v += '|' + D[n].t; if (v !== stamp) { stamp = v; kept = {}; } return k in kept ? kept[k] : (kept[k] = fn());
  }
  const plan = d => once('p' + d, () => Food.plan(d));
  // How often each food was eaten lately, in which meal, and with what amount: {id: {n, d, e, m: {group: weight}, l: {group: entry}}}
  let months = {}, monthsOn = '';                 // worked out per month, so that a change only does its own month again
  const uses = () => once('uses', () => {
    const o = {}, D = Food.all(), t = Food.today(), a = Food.shift(t, -14), b = Food.shift(t, -45); if (monthsOn !== t) { months = {}; monthsOn = t; }
    Object.keys(D).filter(k => k.startsWith('m-')).sort().slice(-6).forEach(k => {
      let c = months[k]; if (!c || c.of !== D[k] || c.t !== D[k].t) {
        c = months[k] = {of: D[k], t: D[k].t, o: {}}; Object.keys(D[k].d).sort().forEach(d => {
          if (d > t) return; const w = d >= a ? 3 : d >= b ? 2 : 1;
          Object.values(D[k].d[d].e || {}).forEach(e => { if (e.y !== 'f' || !(e.a > 0)) return; const x = c.o[e.f] = c.o[e.f] || {n: 0, m: {}, l: {}}; x.n += w; x.d = d; x.e = e; x.m[e.m] = (x.m[e.m] || 0) + w; x.l[e.m] = e; });
        });
      }
      for (const f in c.o) { const y = c.o[f], x = o[f] = o[f] || {n: 0, m: {}, l: {}}; x.n += y.n; x.d = y.d; x.e = y.e; for (const g in y.m) { x.m[g] = (x.m[g] || 0) + y.m[g]; x.l[g] = y.l[g]; } }
    }); return o;
  });
  const alive = i => { const x = Food.food(i); return !!x && !x.gone; };
  const usual = g => { const u = uses(), now = new Set(Food.entries(day).filter(e => e.y === 'f' && e.m === g).map(e => e.f)); return Object.keys(u).filter(i => u[i].m[g] && !now.has(i) && alive(i)).sort((x, y) => u[y].m[g] - u[x].m[g] || u[y].n - u[x].n).slice(0, 10).map(i => ({f: i, a: u[i].l[g].a, u: u[i].l[g].u, w: u[i].l[g].w})); };

  // The meal that belongs to this moment: the usual times when they are set, else the name, else the order.
  function groupNow() {
    const l = Food.groups(), n = new Date(), h = n.getHours() + n.getMinutes() / 60; if (!l.length) return 'g1';
    const timed = l.filter(g => /^\d/.test(g.t || '')); if (timed.length === l.length) { const off = g => { const p = g.t.split(':'), x = Math.abs(Number(p[0]) + Number(p[1] || 0) / 60 - h); return Math.min(x, 24 - x); }; return timed.sort((x, y) => off(x) - off(y))[0].id; }
    const find = re => l.find(g => re.test(g.n)), snack = find(/snack|between|tussen/i), x = h >= 4 && h < 10.5 ? find(/break|ontbijt|morning/i) : h >= 11 && h < 15 ? find(/lunch|noon|middag/i) : h >= 17.5 && h < 21.5 ? find(/dinner|supper|evening|avond/i) : snack;
    return (x || snack || l[Math.min(l.length - 1, Math.max(0, Math.floor((h - 4) / 6)))]).id;
  }
  // While food is being added: the meal chosen there, also behind a scan, a description or a new food.
  let adds = []; const mealNow = () => { const l = adds.filter(s => !s.on); return l.length ? l[l.length - 1].g : groupNow(); };
  // The meal of this moment; when its usual foods are all logged, the next meal that is still empty.
  function offer(foods) {
    const g = groupNow(), l = Food.groups().map(x => x.id); for (const k of l.slice(Math.max(0, l.indexOf(g)))) { if (k !== g && foods.some(e => e.m === k)) continue; const u = usual(k); if (u.length) return [k, u]; } return [g, []];
  }
  setInterval(() => { if (UI.S && UI.tab === 'food' && !UI.panel && !sel && at !== Food.today()) UI.draw(); }, 15000);
  const groupName = g => { const x = Food.set().groups[g]; return x ? x.n : 'Other'; };

  // ------------------------------------------------------------ amounts in words
  const FR = [[.25, '¼'], [.33, '⅓'], [.333, '⅓'], [.5, '½'], [.67, '⅔'], [.667, '⅔'], [.75, '¾']];
  const nice = a => { const s = a < 0 ? '−' : '', x = Math.abs(a), i = Math.floor(x), f = FR.find(q => Math.abs(x - i - q[0]) < .002); return s + (f ? (i || '') + f[1] : String(Math.round(x * 100) / 100)); };
  FoodUI.frac = nice; FoodUI.portion = (a, u) => portion(a, u);
  const plain = u => u === 'g' || u === 'ml', many = (u, a) => (a > 1 ? u.replace(/^((?:fluid )?(?:slice|cup|glass|piece|egg|serving|portion|tablespoon|teaspoon|bottle|can|bowl|clove|biscuit|scoop|bar|handful|fillet|pot|cookie|cracker|steak|packet|jar|roll))(?=$|,| \(| of )/, x => x + (x === 'glass' ? 'es' : 's')) : u);
  // An amount in words. Some portions hold a number themselves: two times "2 tablespoon" is 4 tablespoons.
  const counted = u => { const x = /^(\d+(?:\.\d+)?) (?!calorie|inch|cm|mm|kcal|x )(\D.*)$/.exec(u); return x ? [Number(x[1]), x[2]] : null; };
  const portion = (a, u) => { const c = counted(u); return c ? nice(a * c[0]) + ' ' + many(c[1], a * c[0]) : nice(a) + (/^\d/.test(u) ? ' × ' : ' ') + many(u, a); };
  const amt = e => (e.a === 0 ? 'Set the amount' : plain(e.u) ? (Math.round(e.a * 10) / 10) + ' ' + e.u : portion(e.a, e.u) + ' · ' + Math.round(e.a * e.w) + ' g');
  const kcalOf = e => (Food.vec(e.f)[0] || 0) * e.a * e.w / 100;
  const mac3 = (v, net) => [['t1', 'P', v[AT.prot]], ['t2', 'C', net ? Nutri.net(v, Food.netOpt()) : v[AT.carb]], ['t3', 'F', v[AT.fat]]];
  const pcf = v => { const net = plan(day).carb === 'net'; return '<span class="d-pcf">' + mac3(v, net).map(x => '<span class="' + x[0] + '"><i></i>' + x[1] + ' ' + Math.round(x[2] || 0) + '</span>').join('') + '</span>'; };

  // ------------------------------------------------------------ changing the diary
  // Calls again() after reopening, when the day was locked.
  let again = null;
  FoodUI.guard = fn => { if (!Food.day(day).ok) return true; again = fn || null; UI.toast('This day is marked complete.', false, {act: 'd-reopen', t: 'Reopen'}); return false; };
  const guard = FoodUI.guard;
  const stampNow = () => (day === Food.today() ? Kit.now() : '');
  // items: [{f: id or list item, a, u, w}]. Gives the ids of the new entries, or false when the day is locked.
  // Past midnight with the app still open: today is the new day, also before the next drawing.
  const roll = () => { const t = Food.today(); if (at !== t) { if (day === at) day = t; at = t; } };
  FoodUI.log = (items, group, said) => {
    roll(); if (!guard(() => FoodUI.log(items, group, said))) return false; let kc = 0;
    const ids = Kit.run(w => { const x = Food.wday(w, day); let o = Food.nextO(day); return items.map(i => { const id = Food.id('e'), f = typeof i.f === 'object' ? Kit.keep(w, i.f) : i.f; x.e[id] = {y: 'f', f: f, a: i.a, u: i.u, w: i.w, m: i.m || group || mealNow(), t: i.t === undefined ? stampNow() : i.t, o: o++}; return id; }); }, said || '');
    items.forEach(i => { kc += kcalOf({f: typeof i.f === 'object' ? i.f.id : i.f, a: i.a, w: i.w}); }); if (has('fastAsk')) FoodUI.fastAsk({day: day, t: Kit.now(), kcal: kc}); return ids;
  };
  const edit = (fn, said) => Kit.run(w => fn(Food.wday(w, day).e, w), said);
  const byId = i => Food.entries(day).find(e => e.id === i);
  const kill = (ids, said) => edit(e => ids.forEach(i => delete e[i]), said);
  // Puts entries into a group, before another entry or at the end, and numbers the day again.
  function place(ids, g, before, said) {
    const l = Food.entries(day), mv = ids.map(i => l.find(e => e.id === i)).filter(Boolean), rest = l.filter(e => !ids.includes(e.id)); let i = before ? rest.findIndex(e => e.id === before) : -1; if (i < 0) i = rest.length; rest.splice(i, 0, ...mv);
    edit(e => { rest.forEach((x, k) => { if (e[x.id].o !== k + 1) e[x.id].o = k + 1; }); if (g) ids.forEach(k => { if (e[k] && e[k].y === 'f') e[k].m = g; }); }, said);
  }
  function nudge(i, dir) {
    const e = byId(i), gs = Food.groups().map(g => g.id), l = Food.entries(day).filter(x => x.y === 'f' && x.m === e.m), k = l.findIndex(x => x.id === i), z = l[k + dir];
    if (z) place([i], '', dir < 0 ? z.id : l[k + 2] ? l[k + 2].id : null, ''); else { const g = gs[gs.indexOf(e.m) + dir]; if (!g) return; const f = Food.entries(day).filter(x => x.y === 'f' && x.m === g); place([i], g, dir > 0 && f[0] ? f[0].id : null, ''); }
  }
  const bare = e => { const x = Object.assign({}, e); delete x.id; delete x.o; return x; };
  function copy(l, what) { clip = {l: l.map(bare), t: what}; try { localStorage.setItem('d-clip', JSON.stringify(clip)); } catch (e) { /* full */ } sel = null; UI.draw(); UI.toast('Copied ' + what + '. Paste it into any meal or day.'); }
  function paste(l, g, said, to) {
    const d = to || day; if (!to && !guard(() => paste(l, g, said))) return;
    Kit.run(w => { const x = Food.wday(w, d); let o = Food.nextO(d); l.forEach(e => { if (e.y === 'f' && !Food.food(e.f)) return; const n = bare(e); if (g && n.y === 'f') n.m = g; n.o = o++; x.e[Food.id('e')] = n; }); }, said);
  }
  const foodsOf = d => Food.entries(d).filter(e => e.y === 'f');
  // The last day before this one on which this meal was eaten, at most a week back.
  const before = g => { for (let k = 1; k <= 7; k++) { const d = Food.shift(day, -k), l = foodsOf(d).filter(e => !g || e.m === g); if (l.length) return {d: d, l: l, n: k === 1 && day === Food.today() ? 'yesterday' : k === 1 ? 'the day before' : Core.dateOf(d).toLocaleString('en', {weekday: 'long'})}; } return null; };

  // ------------------------------------------------------------ the screen
  Object.defineProperty(FoodUI, 'day', {get: () => day, set: d => { day = d; }, configurable: true});
  FoodUI.groupNow = mealNow;
  FoodUI.go = d => { if (d === day && part === 'diary') return; const dir = d > day ? 1 : -1; day = d; sel = null; part = 'diary'; UI.draw(); Motion.enter($('day'), dir); };
  FoodUI.show = p => { part = p; sel = null; UI.draw(); window.scrollTo(0, 0); };

  UI.food = () => {
    const t = Food.today(); if (at !== t) { if (day === at) day = t; at = t; } once('', () => 0);
    if (day === t && part === 'diary' && ran !== t) { ran = t; const n = Food.repeats(t); if (n) setTimeout(() => UI.toast('Added ' + plural(n, 'repeating food') + '.'), 300); }
    setTimeout(after, 0);
    return '<div class="page d-food' + (sel ? ' d-seling' : '') + '"><h1 class="d-vh">Food</h1>' + (sel ? '' : Kit.seg([['diary', 'Diary'], ['nutrients', 'Nutrients'], ['trends', 'Trends'], ['foods', 'Foods']], 'd-part', part, 'Parts of Food')) +
      (part === 'diary' ? diary(t) : '<div class="d-part" data-k="part-' + part + '">' + html(part + 'Part') + '</div>') + '</div>';
  };

  function diary(t) {
    return calmly(() => { const all = Food.entries(day), foods = all.filter(e => e.y === 'f'), tot = Food.total(day), p = plan(day), ok = tot.ok, h = hide(), gs = Food.groups(), known = new Set(gs.map(g => g.id));
    const lost = foods.filter(e => !known.has(e.m)), [k, us] = ok || sel || h.usual ? [groupNow(), []] : once('us' + groupNow() + day, () => offer(foods)), fresh = !ok && !foods.length && !Object.keys(uses()).length;
    let meals = '';
    if (Food.prefs().flat) meals = flat(foods, ok);
    else { meals = gs.map(g => { const l = foods.filter(e => e.m === g.id), f = () => group(g, l, ok); return sel ? f() : once('g' + g.id + day, f); }).join(''); if (lost.length) meals += group({id: lost[0].m, n: 'Other', lost: 1}, lost, ok); }
    return top(t, p, tot) + (h.week || sel ? '' : week(t)) +
      '<div id="day" class="d-day" data-k="day">' +
      '<div class="d-sum" data-k="sum">' + (Food.ready() ? '' : '<section class="card d-hello" data-k="setup"><h2>How much should you eat?</h2><p>Answer a few short questions, and the diary shows what is left for your goal.</p><button class="btn main wide" data-act="d-setup">Set your targets</button></section>') +
      (ok ? '<div class="d-locked" data-k="locked">' + ic('lock') + '<span><b>Day complete</b>Nothing changes unless you reopen it.</span><button class="btn" data-act="d-reopen">Reopen</button></div>' : '') +
      (h.ring && h.macros ? '' : summary(tot, p, h)) + '<i id="d-mark" data-k="mark"></i></div>' +
      '<div class="d-main" data-k="main">' + (us.length ? '<section class="d-usual" data-k="usual"><h2>Usual for ' + esc(groupName(k).toLowerCase()) + '</h2><div class="d-chips" tabindex="-1">' + us.map(x => '<button data-k="u' + x.f + '" data-act="d-usual" data-v="' + x.f + '" data-g="' + k + '" aria-label="Log ' + esc(Food.nameOf(x.f)) + ', ' + esc(amt(x)) + '"><span><b>' + esc(first(Food.food(x.f).n)) + '</b><small>' + esc(amt(x).split(' · ')[0]) + ' · ' + E(kcalOf(x)) + '</small></span>' + ic('plus') + '</button>').join('') + '</div></section>' : '') +
      (fresh ? '<p class="d-first" data-k="first">Tap ' + ic('plus') + ' next to a meal to log what you eat. What you eat often shows up here later, one tap each.</p>' : '') + meals + '</div>' +
      '<div class="d-rest" data-k="rest">' + (h.strip || (!foods.length && !tot.water) ? '' : slot('strip', html('strip', tot.v, p, [day]))) + (h.water ? '' : water(all, tot, p, ok)) + (h.ex ? '' : moves(all, ok)) + (h.fast ? '' : slot('fast', html('fastCard'))) + (h.body ? '' : bodyCard()) + (h.notes ? '' : notes(all, ok)) +
      (ok || sel || !foods.length ? '' : '<button class="btn wide d-finish" data-k="finish" data-act="d-finish">' + ic('check') + 'Mark day complete</button>') + (h.streak ? '' : streak()) + '</div></div>' + (sel ? selbar(foods) : ''); });
  }
  const slot = (k, x) => (x ? '<div data-k="s-' + k + '">' + x + '</div>' : '');
  const streak = () => { const s = once('streak', Food.streak); return s.now > 1 ? '<p class="d-streak" data-k="streak">' + ic('fire') + '<span><b>' + s.now + ' days in a row</b> · longest ' + s.best + '</span></p>' : ''; };

  function top(t, p, tot) {
    if (sel) return '<div class="d-top" data-k="top"><button class="d-ib" data-act="d-selend" aria-label="Stop selecting">' + ic('close') + '</button><div class="d-date"><b>' + sel.size + ' selected</b><span>Tap foods to add or take away</span></div><button class="link" data-act="d-selall">All</button></div>';
    const x = Core.dateOf(day), off = Math.round((x - Core.dateOf(t)) / 864e5), left = p.kcal - tot.v[0];
    return '<div class="d-top' + (stuck ? ' stuck' : '') + '" data-k="top">' + (day === t ? '<button class="d-ib" data-act="d-cal" aria-label="Choose a day">' + ic('cal') + '</button>' : '<button class="d-now" data-act="d-go" data-v="' + t + '">Today</button>') + '<button class="d-ib" data-act="d-by" data-v="-1" aria-label="Day before">' + ic('back') + '</button>' +
      '<button class="d-date" data-act="d-cal" aria-label="' + esc(Kit.dayName(day)) + '. Choose a day"><b>' + esc(Kit.dayName(day)) + '</b><span class="d-long">' + (x.getFullYear() !== new Date().getFullYear() ? x.getFullYear() + ' · ' : '') + (Math.abs(off) < 2 ? esc(fmt_(x, 'EEE d MMM')) : off < 0 ? -off + ' days ago' : 'in ' + off + ' days') + '</span><span class="d-mini">' + (left < 0 ? E(-left) + ' ' + eu() + ' over' : E(left) + ' ' + eu() + ' left') + '</span></button>' +
      '<button class="d-ib" data-act="d-by" data-v="1" aria-label="Day after">' + ic('next') + '</button><button class="d-ib d-dots" data-act="d-menu" aria-label="More for this day">' + ic('more') + '</button></div>';
  }
  const monday = d => Food.shift(d, -((Core.dateOf(d).getDay() + 6) % 7));
  function week(t) {
    const off = Math.round((Core.dateOf(day) - Core.dateOf(t)) / 864e5), a = Food.shift(t, 7 * Math.ceil(off / 7) - 6); let h = '';
    for (let i = 0; i < 7; i++) { const d = Food.shift(a, i), x = Food.total(d), k = x.n ? plan(d).kcal : 0, r = k ? Math.max(.02, x.v[0] / k) : 0; h += '<button data-act="d-go" data-v="' + d + '" aria-pressed="' + (d === day) + '"' + (d === t ? ' class="now"' : '') + ' aria-label="' + esc(fmt_(Core.dateOf(d), 'EEE d MMM')) + (k ? ', ' + E(x.v[0]) + ' of ' + E(k) + ' ' + eu() : ', nothing logged') + (x.ok ? ', complete' : '') + '"><small>' + 'SMTWTFS'[Core.dateOf(d).getDay()] + '</small>' + Kit.ring(r, {size: 38, w: 4, in: Number(d.slice(8))}) + (x.ok ? '<i>' + ic('check') + '</i>' : '') + '</button>'; }
    return '<div class="d-week" data-k="week" role="group" aria-label="Seven days">' + h + '</div>';
  }

  function summary(tot, p, h) {
    const eaten = tot.v[0], know = Food.ready() || Food.set().goal.own > 0, showLeft = know && Food.prefs().left !== 0, left = Math.round(p.kcal - eaten), net = p.carb === 'net';
    const inner = showLeft ? '<b class="num">' + E(Math.abs(left)) + '</b><small>' + eu() + (left < 0 ? ' over' : ' left') + '</small>' : '<b class="num">' + E(eaten) + '</b><small>' + eu() + ' eaten</small>', m = p.mac, v = tot.v;
    const bad = (x, t) => know && t.max !== undefined && x > t.max, bar = (c, n, x, y, t) => '<div class="d-mac ' + c + '"><span>' + n + '</span><span class="num' + (bad(x, t) ? ' d-hiq' : '') + '"><b>' + Math.round(x || 0) + '</b>' + (know ? ' of ' + Math.round(y) + ' g' : ' g') + '</span>' + Kit.meter(x || 0, know ? t : null, c) + '</div>';
    return '<section class="card d-card d-energy" data-k="energy" aria-label="Energy and macros"><div class="d-two">' +
      (h.ring ? '' : '<button class="d-ring" data-act="d-left" aria-label="' + (showLeft ? E(Math.abs(left)) + ' ' + eu() + (left < 0 ? ' over' : ' left') + '. Show eaten' : E(eaten) + ' ' + eu() + ' eaten. Show left') + '">' + Kit.ring(know ? eaten / p.kcal : 0, {size: 132, w: 12, in: inner}) + '</button>') +
      (h.macros ? '' : '<div class="d-macs">' + bar('t1', 'Protein', v[AT.prot], m.prot, {min: m.prot}) + bar('t2', net ? 'Net carbs' : 'Carbs', net ? Nutri.net(v, Food.netOpt()) : v[AT.carb], m.carb, {min: m.carb, max: m.carb * 1.15}) + bar('t3', 'Fat', v[AT.fat], m.fat, {min: m.fat, max: m.fat * 1.15}) + '</div>') + '</div>' +
      '<div class="d-line"><span><b class="num">' + E(eaten) + '</b> eaten</span>' + (know ? '<span><b class="num">' + E(p.kcal) + '</b> target</span>' : '') + '<span><b class="num">' + E(tot.ex) + '</b> exercise</span></div></section>';
  }

  function row(e, ok, sub) {
    const on = sel && sel.has(e.id), t = Food.prefs().times && e.t ? e.t + ' · ' : '', f = Food.food(e.f);
    return '<li class="d-row' + (on ? ' on' : '') + '" data-k="' + e.id + '" data-id="' + e.id + '"' + (!ok && !sel && fine() ? ' draggable="true"' : '') + '><button data-act="d-row" data-v="' + e.id + '"' + (sel ? ' aria-pressed="' + on + '"' : '') + '>' + (sel ? '<i class="d-pick">' + (on ? ic('check') : '') + '</i>' : '') + '<span class="d-n"><b>' + esc(f ? f.n : 'A food that is gone') + '</b><small' + (e.a === 0 ? ' class="d-todo"' : '') + '>' + esc((sub ? sub + ' · ' : '') + t + amt(e) + (f && f.b ? ' · ' + f.b : '')) + '</small></span><span class="d-kc num">' + (Food.vec(e.f)[0] === null ? '–' : E(kcalOf(e))) + '</span></button></li>';
  }
  function group(g, l, ok) {
    const v = l.length ? Food.sum(l).v : null, was = l.length || ok || sel || g.lost ? null : before(g.id), n = esc(g.n);
    return '<section class="card d-card d-group' + (l.length ? '' : ' d-none') + '" data-k="g-' + g.id + '" data-g="' + g.id + '"><header class="d-gh"><button class="d-gn" data-act="d-gmenu" data-v="' + g.id + '" aria-label="' + n + (v ? ', ' + E(v[0]) + ' ' + eu() : '') + '. More"><h2>' + n + '</h2>' + (v ? pcf(v) : '') + '</button>' +
      (v ? '<span class="d-gk num"><b>' + E(v[0]) + '</b> ' + eu() + '</span>' : '') + (sel ? '<button class="link" data-act="d-selgroup" data-v="' + g.id + '"' + (l.length ? '' : ' disabled') + '>All</button>' : ok ? '' : '<button class="d-add" data-act="d-add" data-v="' + g.id + '" aria-label="Add to ' + n + '">' + ic('plus') + '</button>') + '</header>' +
      (l.length ? '<ul class="d-rows">' + l.map(e => row(e, ok)).join('') + '</ul>' : '') +
      (was ? '<button class="d-same" data-act="d-same" data-v="' + g.id + '">' + ic('copy') + '<span><b>Same as ' + was.n + '</b><small>' + esc(was.l.map(e => first(Food.nameOf(e.f))).join(', ')) + '</small></span><span class="num">' + E(was.l.reduce((a, e) => a + kcalOf(e), 0)) + '</span></button>' : '') + '</section>';
  }
  const timed = l => l.slice().sort((a, b) => ((a.t || '99') < (b.t || '99') ? -1 : (a.t || '99') > (b.t || '99') ? 1 : a.o - b.o));
  function flat(l, ok) { return '<section class="card d-card d-group" data-k="flat"><header class="d-gh"><button class="d-gn" data-act="d-menu"><h2>All food by time</h2>' + (l.length ? pcf(Food.sum(l).v) : '') + '</button>' + (ok || sel ? '' : '<button class="d-add" data-act="d-add" data-v="" aria-label="Add food">' + ic('plus') + '</button>') + '</header>' + (l.length ? '<ul class="d-rows">' + timed(l).map(e => row(e, ok, (e.t && !Food.prefs().times ? e.t + ' · ' : '') + groupName(e.m))).join('') + '</ul>' : '<p class="d-empty">Nothing logged yet.</p>') + '</section>'; }

  const head = (i, t, v, act, label, c) => '<header class="d-gh"><span class="d-hi ' + (c || '') + '">' + ic(i) + '</span><h2>' + t + '</h2>' + (v ? '<span class="d-gk num">' + v + '</span>' : '') + (act ? '<button class="d-add" data-act="' + act + '" aria-label="' + label + '">' + ic('plus') + '</button>' : '') + '</header>';
  const cup = () => Food.prefs().cup || 250, aim = () => Food.prefs().water || 2000;
  function water(all, tot, p, ok) {
    const x = tot.water, l = all.some(e => e.y === 'w');
    return '<section class="card d-card d-water" data-k="water">' + head('drop', 'Water', '<b>' + x.toLocaleString('en') + '</b> of ' + aim().toLocaleString('en') + ' ml', '', '', 'd-blue') + Kit.meter(x, {min: aim()}, 'd-wt') + (ok || sel ? '' : '<div class="d-btns"><button class="btn d-cup" data-act="d-cup">' + ic('plus') + cup() + ' ml</button><button class="btn" data-act="d-wother">Other</button>' + (l ? '<button class="btn d-sq" data-act="d-wundo" aria-label="Take the last water away">' + ic('undo') + '</button>' : '') + '</div>') + '</section>';
  }
  function moves(all, ok) {
    const own = all.filter(e => e.y === 'x'), auto = Food.worked(day), sum = own.concat(auto).reduce((a, e) => a + (e.kcal || 0), 0), one = (e, a) => '<span class="d-n"><b>' + esc(e.n) + '</b><small>' + [e.min ? Math.round(e.min) + ' min' : '', a ? 'from your workout log' : e.t && Food.prefs().times ? e.t : ''].filter(Boolean).join(' · ') + '</small></span><span class="d-kc num">' + E(e.kcal) + '</span>';
    return '<section class="card d-card" data-k="ex">' + head('run', 'Exercise', sum ? '<b>' + E(sum) + '</b> ' + eu() : '', ok || sel ? '' : 'd-move', 'Add exercise', 'd-green') + (own.length || auto.length ? '<ul class="d-rows">' + auto.map((e, i) => '<li data-k="a' + i + '" class="d-auto">' + one(e, 1) + '</li>').join('') + own.map(e => '<li class="d-row" data-k="' + e.id + '" data-id="' + e.id + '"><button data-act="d-xedit" data-v="' + e.id + '">' + one(e) + '</button></li>').join('') + '</ul>' : '') + '</section>';
  }
  function bodyCard() { const x = html('dayBody', day); return '<section class="card d-card" data-k="body">' + head('scale', 'Body', '', sel || !has('measure') ? '' : 'd-measure', 'Add a measurement') + x + '</section>'; }
  const pics = {};
  function notes(all, ok) {
    const l = all.filter(e => e.y === 'n');
    return '<section class="card d-card" data-k="notes">' + head('note', 'Notes', '', ok || sel ? '' : 'd-note', 'Add a note') + (l.length ? '<ul class="d-rows">' + l.map(e => '<li data-k="' + e.id + '"><button class="d-noteb" data-act="d-nedit" data-v="' + e.id + '">' + (e.x ? '<span class="d-nx">' + esc(e.x) + '</span>' : '') + (e.ph && e.ph.length ? '<span class="d-ph">' + e.ph.map(photo).join('') + '</span>' : '') + '</button></li>').join('') + '</ul>' : '') + '</section>';
  }
  const photo = i => '<img alt="Photo" data-photo="' + esc(i) + '"' + (pics[i] ? ' src="' + pics[i] + '"' : '') + '>';
  function fill() { document.querySelectorAll('img[data-photo]:not([src])').forEach(m => { const i = m.dataset.photo; if (has('photoUrl')) Promise.resolve(FoodUI.photoUrl(i)).then(u => { if (u) { pics[i] = u; m.src = u; } }).catch(() => {}); }); }

  function selbar(foods) {
    const l = foods.filter(e => sel.has(e.id)), v = Food.sum(l).v, no = l.length ? '' : ' disabled', b = (a, i, t) => '<button data-act="' + a + '"' + no + '>' + ic(i) + '<span>' + t + '</span></button>';
    return '<div class="d-bar" data-k="bar" role="region" aria-label="Selection"><p><b class="num">' + E(v[0]) + ' ' + eu() + '</b>' + pcf(v) + '</p><div>' + b('d-scopy', 'copy', 'Copy') + b('d-smove', 'next', 'Move') + b('d-smeal', 'bowl', 'Save meal') + b('d-skill', 'trash', 'Delete') + b('d-smore', 'more', 'More') + '</div></div>';
  }

  // ------------------------------------------------------------ after drawing: photos, and the short date bar while scrolling
  let eye = null, seen = null;
  let ahead = 0;
  function after() {
    clearTimeout(ahead); ahead = setTimeout(() => call_('warm'), 1500);      // the days for Trends and Nutrients, at a quiet moment
    fill(); const m = $('d-mark'); if (m === seen) return; if (eye) eye.disconnect(); seen = m; if (!m) return;
    eye = new IntersectionObserver(l => { const e = l[l.length - 1], s = !e.isIntersecting && e.boundingClientRect.top < 80; if (s === stuck) return; stuck = s; const t = document.querySelector('.d-top'); if (t && !sel) t.classList.toggle('stuck', s); }, {rootMargin: '-56px 0px 0px 0px'}); eye.observe(m);
  }

  // ------------------------------------------------------------ menus
  const menu = (title, l, sub) => ({id: 'd-m' + title, title: title, html: () => (sub ? '<p class="sub">' + esc(sub) + '</p>' : '') + '<div class="d-menu">' + l.filter(Boolean).map(x => '<button data-act="' + x[1] + '"' + (x[3] !== undefined ? ' data-v="' + esc(x[3]) + '"' : '') + (x[5] ? ' aria-current="true"' : '') + ' class="' + (x[4] || '') + '">' + (x[0] ? ic(x[0]) : '') + '<span>' + esc(x[2]) + (x[6] ? '<small>' + esc(x[6]) + '</small>' : '') + '</span>' + (x[5] ? ic('check') : '') + '</button>').join('') + '</div>'});
  const show = p => (Kit.top() ? Kit.push(p) : Kit.open(p));
  // Closes the panel first, then does it.
  const shut = fn => (...a) => { UI.close(); fn(...a); };
  const clipText = () => (clip && clip.l.length ? clip.t : '');

  function dayMenu() {
    const l = foodsOf(day), t = Food.today(), was = before(''), ok = Food.day(day).ok, tp = Object.keys(Food.set().temps).length;
    Kit.open(menu(Kit.dayName(day), [
      !ok && was && ['copy', 'd-dprev', 'Copy all food from ' + was.n, undefined, '', 0, plural(was.l.length, 'food')], l.length && day !== t && ['copy', 'd-dto', 'Copy this day to today', t], l.length && ['cal', 'd-dpick', 'Copy this day to another day'], l.length && ['copy', 'd-dcopy', 'Copy the food of this day'], !ok && clipText() && ['paste', 'd-dpaste', 'Paste ' + clipText()],
      l.length && !ok && ['check', 'd-select', 'Select foods'], l.length > 1 && !ok && ['clock', 'd-dsort', 'Sort each meal by time'], ['filter', 'd-flat', Food.prefs().flat ? 'Show the meals' : 'Show one list by time'], l.length && !ok && ['edit', 'd-dzero', 'Clear the amounts', undefined, '', 0, 'The foods stay, to fill in again'],
      has('fasting') && ['moon', 'd-fasting', 'Fasting'], (tp || has('dayTargets')) && ['leaf', 'd-dtemp', 'Targets for this day'], ['cal', 'd-reps', 'Repeating foods'], has('report') && ['share', 'd-report', 'Report'], has('settings') && ['gear', 'd-settings', 'Food settings'],
      l.length && (ok ? ['lock', 'd-reopen2', 'Reopen this day'] : ['lock', 'd-finish2', 'Mark day complete']), Food.entries(day).length && !ok && ['trash', 'd-dclear', 'Clear this day', undefined, 'bad']]));
  }
  function groupMenu(g) {
    const l = foodsOf(day).filter(e => e.m === g), was = before(g), ok = Food.day(day).ok;
    Kit.open(menu(groupName(g), [!ok && ['plus', 'd-gadd', 'Add food', g], l.length && ['copy', 'd-gcopy', 'Copy this meal', g], !ok && clipText() && ['paste', 'd-gpaste', 'Paste ' + clipText(), g], !ok && was && ['copy', 'd-gsame', 'Copy from ' + was.n, g], l.length && has('saveMeal') && ['bowl', 'd-gmeal', 'Save as a meal', g, '', 0, 'To log it again with one tap'], l.length && has('recipe') && ['text', 'd-grecipe', 'Make a recipe of it', g],
      l.length && !ok && ['check', 'd-gsel', 'Select these foods', g], l.length && !ok && ['clock', 'd-gtime', 'Set the time', g], ['edit', 'd-gname', 'Rename', g], l.length && !ok && ['trash', 'd-gclear', 'Delete all of it', g, 'bad']]));
  }

  // ------------------------------------------------------------ choosing a day
  function calendar(title, fn) { const s = {m: day.slice(0, 7), fn: fn}; show({id: 'd-cal', title: title, s: s, html: () => month(s)}); }
  function month(s) {
    const a = s.m + '-01', t = Food.today(), z = Food.shift(monday(a), 0), doc = Food.all()['m-' + s.m]; let h = '';
    for (let i = 0; i < 42; i++) { const d = Food.shift(z, i); if (i % 7 === 0 && i > 27 && d.slice(0, 7) !== s.m) break; if (d.slice(0, 7) !== s.m) { h += '<span></span>'; continue; } const x = doc && doc.d[d], n = x && Object.values(x.e || {}).some(e => e.y === 'f'); h += '<button data-act="d-cday" data-v="' + d + '"' + (d === t ? ' class="now"' : '') + ' aria-pressed="' + (d === day) + '" aria-label="' + esc(fmt_(Core.dateOf(d), 'EEE d MMM')) + (n ? ', logged' : '') + (x && x.ok ? ', complete' : '') + '">' + Number(d.slice(8)) + '<i class="' + (x && x.ok ? 'ok' : n ? 'n' : '') + '"></i></button>'; }
    const f = Core.dateOf(a); return '<div class="d-cm"><button class="d-ib" data-act="d-cm" data-v="-1" aria-label="Month before">' + ic('back') + '</button><b>' + f.toLocaleString('en', {month: 'long'}) + ' ' + f.getFullYear() + '</b><button class="d-ib" data-act="d-cm" data-v="1" aria-label="Month after">' + ic('next') + '</button></div><div class="d-cal"><small>M</small><small>T</small><small>W</small><small>T</small><small>F</small><small>S</small><small>S</small>' + h + '</div><p class="d-key"><i class="n"></i> logged <i class="ok"></i> complete</p><button class="btn wide" data-act="d-cday" data-v="' + t + '">Today</button>';
  }

  // ------------------------------------------------------------ one food, wherever it comes from
  // x: an id, or an item of the food list that may not be kept yet
  const wet = x => /drink|milk|soup|sauce/.test(x.c || '') || /milk|drink|juice|soup|water|beer|wine|coffee|tea|cola|sauce|broth|stock|yog|smoothie/i.test(x.n);
  function thing(x) {
    const id = typeof x === 'string' ? x : x.id, y = Food.food(id);
    if (y) return {id: id, it: id, n: y.n, b: y.b || '', v: Food.vec(id), units: Food.units(id).filter(u => u[0] !== 'ml' || wet(y)), from: Kit.from({id: id, b: y.b, q: y.q})};
    if (typeof x === 'string') return null;
    const s = Kit.snap(x), v = Nutri.parse(s.v), u = String(s.p || '').split(';').filter(Boolean).map(q => { const k = q.lastIndexOf('='); return [q.slice(0, k).replace(/^1 (?=\D)/, ''), Number(q.slice(k + 1))]; }).filter(q => q[1] > 0);
    u.push(['g', 1]); if (wet(s) && (v[AT.water] > 80 || /drink/.test(s.c))) u.push(['ml', 1]); return {id: id, it: x, n: s.n, b: s.b || '', v: v, units: u, from: Kit.from(x)};
  }
  // What a tap on + logs: the last amount, else the first portion, else 100 g.
  function start(id, units, g) { const u = uses()[id], e = u && ((g && u.l[g]) || u.e); if (e) return {a: e.a, u: e.u, w: e.w}; const f = units.find(x => !plain(x[0])); return f ? {a: 1, u: f[0], w: f[1]} : {a: 100, u: 'g', w: 1}; }

  // ------------------------------------------------------------ adding food
  const TABS = [['all', 'All'], ['fav', 'Favourites'], ['common', 'Common'], ['brand', 'Brands'], ['supp', 'Supplements'], ['rest', 'Restaurants'], ['mine', 'My foods']];
  let since = 0, lists = '';                                // '' not asked, 'busy', 'ready', 'bad'
  function open_() {
    if (lists === 'busy' || lists === 'ready') return; lists = 'busy'; since = Date.now(); setTimeout(() => { const s = adding(); if (s) repaint(s); }, 1300);
    Kit.list.on = () => { const s = adding(); if (!s) return; if (s.q.trim()) find(s, 0); else repaint(s); };
    Kit.ask({do: 'load'}).then(() => { lists = 'ready'; }).catch(() => { lists = 'bad'; }).then(() => { const s = adding(); if (s) { if (s.q.trim()) find(s, 0); else repaint(s); } });
  }
  // At a quiet moment, but only when the lists are on this device already.
  setTimeout(() => { if (window.caches) caches.open('foodlist-1').then(c => c.keys()).then(k => { if (k.length > 2 && !lists) open_(); }).catch(() => {}); }, 2500);
  const adding = () => { const p = Kit.top(); return p && p.id === 'd-addp' ? p.s : null; }, repaint = s => { if (adding() === s) Kit.swap(); };

  FoodUI.add = o => {
    o = o || {}; if (!o.on && !guard(() => FoodUI.add(o))) return;
    const s = {g: o.group || groupNow(), on: o.on || null, many: !!o.many, q: o.q || '', tab: 'all', res: [], mine: [], done: '', n: 0, more: 40, log: [], in: {}, kc: 0, map: {}};
    open_();
    show({id: 'd-addp', wide: true, s: s, focus: 'd-q', get title() { return s.log.length ? plural(s.log.length, 'food') + ' added · ' + E(s.kc) + ' ' + eu() : s.on ? 'Choose a food' : 'Add food'; }, get side() { return s.log.length && !s.on ? '<button class="link" data-act="d-aundo">Undo</button>' : ''; }, html: () => addHtml(s), off: () => { adds = adds.filter(x => x !== s); clearTimeout(s.tm); clearTimeout(s.tr); s.n = -1; }, on: (el, f) => { if (f && s.back) { const q = $('d-q'); if (q && fine()) { q.focus({preventScroll: true}); q.select(); } } } });
    adds.push(s); if (s.q) find(s, 0);
  };
  Kit.typing('d-q', v => { const s = adding(); if (!s) return; s.q = v; s.more = 40; const c = document.querySelector('.d-clear'); if (c) c.hidden = !v; find(s, 0); });
  const words = q => Words.fold(q).split(/[^a-z0-9']+/).filter(Boolean);
  const mineAll = () => once('mine', () => { const F = Food.foods(), l = []; ['f', 'r'].forEach(k => Object.keys(F[k]).forEach(i => { const x = F[k][i]; if (!x.gone) l.push({id: i, c: x.c || '', s: Words.fold(x.n + ' ' + (x.b || '')), h: ' ' + Words.fold(String(x.n).split(/[,(]/)[0])}); })); Object.keys(F.m).forEach(i => { if (!F.m[i].gone) l.push({meal: i, id: 'M' + i, c: '', s: Words.fold(F.m[i].n), h: ' ' + Words.fold(F.m[i].n)}); }); return l; });
  const inTab = (x, t) => { const k = x.meal ? 'M' : x.id.charAt(0); return t === 'all' ? true : t === 'fav' ? !!Food.set().favs[x.id] : t === 'mine' ? 'ORM'.includes(k) : t === 'brand' ? k === 'P' : t === 'supp' ? x.c === 'supp' : t === 'common' ? !'PORM'.includes(k) : false; };
  // Your own foods, recipes and meals, and everything you used before.
  function mine(q, tab) {
    const u = uses(), fav = Food.set().favs, en = q ? Words.english(q) : '', sets = q ? [words(q)].concat(en ? [words(en)] : []) : null, out = [];
    mineAll().forEach(x => {
      if (!inTab(x, tab)) return; let sc = Math.min(12, (u[x.id] ? u[x.id].n : 0) / 2) + (fav[x.id] ? 6 : 0) + ('ORM'.includes(x.meal ? 'M' : x.id.charAt(0)) ? 4 : 0);
      if (sets) { let best = 0; sets.forEach((ws, k) => { let t = 0, lead = !k; for (const w of ws) { const i = (' ' + x.s).indexOf(' ' + w); if (i < 0 && (w.length < 4 || !x.s.includes(w))) return; if (i === 0) lead = true; t += i === 0 ? 18 : i > 0 ? 6 : 1; } if (lead || ws.every(w => x.h.includes(' ' + w))) best = Math.max(best, t); });      // translated words must be the food itself: stoofvlees is not a noodle soup with beef
      if (!best) return; sc += best; } out.push([sc, x]);
    });
    return out.sort((a, b) => b[0] - a[0] || (a[1].s < b[1].s ? -1 : 1)).map(x => x[1]);
  }
  const local = t => t === 'fav' || t === 'mine';
  function find(s, wait) { clearTimeout(s.tm); s.tm = setTimeout(() => look(s), wait); }
  async function look(s) {
    const q = s.q.trim(), my = ++s.n, put = (r, m) => { const moved = s.done !== q + s.tab; s.cut = moved ? 8 : 0; clearTimeout(s.tr); if (s.cut) s.tr = setTimeout(() => { s.cut = 0; repaint(s); }, 350);      // not while the next letter is coming
      s.res = r; s.mine = m; s.done = q + s.tab; if (adding() !== s) return; Kit.swap(); if (moved) $('sheet').scrollTop = 0; };
    if (!q) return put([], []); if (local(s.tab)) return put([], mine(q, s.tab));
    // The lists are searched in the background while your own foods are looked through here.
    const ask = lists === 'bad' ? null : Kit.ask({do: 'search', q: q, tab: s.tab, limit: s.more, live: true}); if (ask) ask.catch(() => {}); const m = mine(q, s.tab);
    if (!Object.keys(Kit.list.parts).length) put([], m); if (!ask) return;
    try { const r = await ask; if (my !== s.n || !r) return; put(r, m); } catch (e) { if (my === s.n) { lists = 'bad'; put([], m); } }
  }
  // One line of the list.
  function hit(s, x) {
    let o; const k = x.id;
    if (x.meal) { const m = Food.foods().m[x.meal], l = Object.values(m.i || {}).filter(e => Food.food(e.f)); o = {meal: l, n: m.n, sub: 'Meal · ' + plural(l.length, 'food'), kc: l.reduce((a, e) => a + kcalOf(e), 0)}; }
    else {
      const own = Food.food(k), un = own ? Food.units(k) : String(x.p || '').split(';').filter(Boolean).map(q => { const i = q.lastIndexOf('='); return [q.slice(0, i).replace(/^1 (?=\D)/, ''), Number(q.slice(i + 1))]; }).filter(q => q[1] > 0), e = x.a ? x : start(k, un, s.g), per = own ? Food.vec(k)[0] : parseFloat(String(x.v || x.l || '').split(',', 1)[0]);
      o = {it: own ? k : x, n: own ? own.n : x.n, sub: amt(e) + ' · ' + (x.d ? x.d + ' · ' : '') + Kit.from(own ? {id: k, b: own.b, q: own.q} : x), a: e.a, u: e.u, w: e.w, kc: Number.isNaN(per) || per === null ? null : per * e.a * e.w / 100};
    }
    s.map[k] = o; const c = s.in[k] || 0, star = Food.set().favs[k];
    return '<li data-k="h' + esc(k) + '"><button class="d-hit" data-act="d-hit" data-v="' + esc(k) + '"><span class="d-n"><b>' + (star ? ic('star', 'd-star') : '') + esc(o.n) + '</b><small>' + esc(o.sub) + '</small></span><span class="d-kc num">' + (o.kc === null ? '–' : E(o.kc)) + '</span></button><button class="d-plus' + (c ? ' in' : '') + '" data-act="d-plus" data-v="' + esc(k) + '" aria-label="' + (c ? 'Added ' + c + ' times. Add again: ' : s.on ? 'Choose ' : 'Add ') + esc(o.n) + '">' + (c > 1 ? '<b>' + c + '×</b>' : ic(c ? 'check' : 'plus')) + '</button></li>';
  }
  const listOf = (s, t, l) => (l.length ? '<section data-k="l' + t + '">' + (t ? '<h3>' + esc(t) + '</h3>' : '') + '<ul class="d-hits">' + l.map(x => hit(s, x)).join('') + '</ul></section>' : '');
  const addHtml = s => calmly(() => addHtml_(s));
  function addHtml_(s) {
    const q = s.q.trim(), dl = !Kit.list.parts.g && lists !== 'ready'; let body = ''; s.map = {};
    if (q) {
      const own = new Set(s.mine.map(x => x.id)), m = s.on && !s.many ? s.mine.filter(x => !x.meal) : s.mine, top = s.tab === 'all' ? m.slice(0, 5) : m, res = s.res.filter(x => !own.has(x.id) || !top.some(y => y.id === x.id)).slice(0, s.cut || 999);
      body = listOf(s, 'Used before and your own', top) + listOf(s, top.length ? 'Food lists' : '', res) + (s.res.length >= s.more && s.more < 200 ? '<button class="btn wide" data-act="d-more" data-k="more">Show more</button>' : '');
      if (!body && s.done === q + s.tab && !(lists === 'busy' && Object.keys(Kit.list.parts).length < 3)) body = '<div class="d-nohit" data-k="no"><p>Nothing found for “' + esc(q) + '”' + (s.tab === 'all' ? '' : ' under ' + TABS.find(x => x[0] === s.tab)[1]) + '.</p>' + (s.tab === 'all' ? '' : '<button class="btn wide" data-act="d-tab" data-v="all">Search everywhere</button>') + '<button class="btn wide" data-act="d-anew">' + ic('plus') + 'Make “' + esc(q) + '” yourself</button>' + (s.on ? '' : '<button class="btn wide" data-act="d-quick">' + ic('fire') + 'Only log calories</button>') + '</div>';
    } else if (s.tab === 'all') {
      const u = uses(), g = usual(s.g).slice(0, 8), has_ = new Set(g.map(x => x.f)), rec = Object.keys(u).filter(i => !has_.has(i) && alive(i)).sort((a, b) => (u[a].d < u[b].d ? 1 : u[a].d > u[b].d ? -1 : u[b].n - u[a].n)).slice(0, 30), ms = s.on && !s.many ? [] : mine('', 'mine').filter(x => x.meal).slice(0, 4);
      body = (s.on ? '' : '<div class="d-tiles" data-k="tiles">' + [['text', 'd-describe', 'Describe'], ['fire', 'd-quick', 'Calories'], ['edit', 'd-anew', 'New food'], ['more', 'd-ways', 'More']].map(x => '<button data-act="' + x[1] + '">' + ic(x[0]) + '<span>' + x[2] + '</span></button>').join('') + '</div>') +
        listOf(s, 'Usual for ' + groupName(s.g).toLowerCase(), g.map(x => Object.assign({id: x.f}, x))) + listOf(s, 'Saved meals', ms) + listOf(s, 'Recent', rec.map(i => ({id: i})));
      if (!g.length && !rec.length) body += '<p class="d-empty" data-k="hint">Type a food in English, Dutch, French, German or Vietnamese, or scan a barcode.</p>';
    } else { const l = mine('', s.tab).slice(0, 80); body = listOf(s, local(s.tab) ? '' : 'Used before', l) || '<p class="d-empty" data-k="hint">' + (s.tab === 'fav' ? 'No favourites yet. Open a food and tap the star.' : s.tab === 'mine' ? 'You have no foods, recipes or meals of your own yet.' : 'Type to search.') + '</p>'; if (s.tab === 'mine') body += '<button class="btn wide" data-act="d-anew" data-k="mk">' + ic('plus') + 'New food</button>'; }
    const n = Object.keys(Kit.list.parts).length, wait = local(s.tab) ? '' : lists === 'bad' ? '<div class="d-load" data-k="load"><p><b>The food lists are not on this device yet.</b> They need internet once. Your own foods work already.</p><button class="btn" data-act="d-lists">Try again</button></div>' : dl && Date.now() - since > 1200 ? '<div class="d-load" data-k="load" role="status"><p>Getting the food lists ready. The first time this takes a moment (about 8 MB).</p>' + Kit.meter(n + .5, {min: 4}, 't0') + '</div>' : '';
    return '<div class="d-find" data-k="find"><div class="d-q">' + ic('search') + '<input id="d-q" type="text" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Search food" aria-label="Search food" value="' + esc(s.q) + '"><button class="d-clear" data-act="d-clear" aria-label="Clear"' + (s.q ? '' : ' hidden') + '>' + ic('close') + '</button><button data-act="d-scan" aria-label="Scan a barcode">' + ic('scan') + '</button></div>' +
      '<div class="d-tabs" role="group" aria-label="Where to search">' + TABS.map(x => '<button data-act="d-tab" data-v="' + x[0] + '" aria-pressed="' + (s.tab === x[0]) + '">' + x[1] + '</button>').join('') + '</div></div>' +
      (s.on ? '' : '<div class="d-meals" data-k="meals" role="group" aria-label="Meal">' + mealChips(s.g, 'd-ag') + '</div>') + '<div class="d-list" data-k="list">' + wait + body + '</div>';
  }
  const mealChips = (g, act) => Food.groups().map(x => '<button data-act="' + act + '" data-v="' + x.id + '" aria-pressed="' + (x.id === g) + '">' + esc(x.n) + '</button>').join('');
  const picked = (s, o, x) => { Kit.run(w => { if (typeof o.it === 'object') Kit.keep(w, o.it); }, ''); if (!s.many) Kit.pop(); s.on(x); };
  function plus(b) {
    const s = adding(), k = b.dataset.v, o = s && s.map[k]; if (!o) return;
    if (s.on) { if (o.meal) { o.meal.forEach(e => s.on({f: e.f, a: e.a, u: e.u, w: e.w})); s.in[k] = (s.in[k] || 0) + 1; repaint(s); return; } if (s.many) { s.in[k] = (s.in[k] || 0) + 1; b.classList.add('in'); } return picked(s, o, {f: k, a: o.a, u: o.u, w: o.w}); }
    // The check is on the screen first; saving and the diary behind it follow right after.
    s.in[k] = (s.in[k] || 0) + 1; b.classList.add('in'); b.innerHTML = s.in[k] > 1 ? '<b>' + s.in[k] + '×</b>' : ic('check'); Motion.pop(b); Motion.buzz(8);
    setTimeout(() => { const ids = FoodUI.log(o.meal || [{f: o.it, a: o.a, u: o.u, w: o.w}], s.g); if (!ids) return; s.log.push({ids: ids, k: k, kc: o.kc || 0}); s.kc += o.kc || 0; repaint(s); }, 20);
  }

  // ------------------------------------------------------------ the amount panel. x: {f: id or list item, a, u, w, on, title, group, id: an entry to change}
  const amounting = () => { const p = Kit.top(); return p && p.id === 'd-amount' ? p.s : null; };
  FoodUI.amount = x => {
    const th = thing(x.f); if (!th) return UI.toast('This food is gone.'); const e = x.id ? byId(x.id) : null, g = x.group || (e && e.m) || mealNow(), d = x.w ? {a: x.a, u: x.u, w: x.w} : start(th.id, th.units, g);
    if (!th.units.some(q => q[0] === d.u && Math.abs(q[1] - d.w) < .01)) th.units.unshift([d.u, d.w]);
    const s = {x: th, a: d.a, t: d.a === 0 ? '' : nice0(d.a), u: d.u, w: d.w, base: d.a || 1, m: g, time: e ? e.t || '' : stampNow(), id: x.id || '', on: x.on || null, was: e ? kcalOf(e) : 0, add: x.add || null, all: false};
    show({id: 'd-amount', s: s, title: x.title || th.n, get side() { const f = Food.set().favs[th.id]; return '<button class="pb d-fav" data-act="d-fav" aria-pressed="' + !!f + '" aria-label="Favourite">' + ic('star') + '</button>'; }, html: () => amountHtml(s), focus: fine() || x.type ? 'd-a' : '', on: (el, f) => { if (f && document.activeElement === $('d-a')) $('d-a').select(); }});
  };
  const nice0 = a => String(Math.round(a * 1000) / 1000);
  const setA = (s, a) => { s.a = a; s.t = nice0(a); const i = $('d-a'); if (i) i.value = s.t; };
  Kit.typing('d-a', v => { const s = amounting(); if (!s) return; s.t = v; s.a = v.trim() ? Parse.number(v) : NaN; if (!Number.isNaN(s.a)) s.base = s.a; Kit.swap(); });
  function repText(f) { const r = Object.values(Food.set().rep).find(q => q.f === f && q.on !== false); return r ? days7(r.days || []) : ''; }
  const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], days7 = l => (l.length === 7 ? 'Every day' : [1, 2, 3, 4, 5, 6, 0].filter(d => l.includes(d)).map(d => DN[d]).join(', '));
  const tooMuch = s => Math.abs(s.a * s.w) > 2e4;
  function amountHtml(s) {
    const x = s.x, big = tooMuch(s), bad = big || Number.isNaN(s.a), g = bad ? 0 : s.a * s.w, p = plan(day), net = p.carb === 'net', v = k => { const n = k === 'net' ? Nutri.net(x.v, Food.netOpt()) : x.v[AT[k]]; return n === null ? null : n * g / 100; }, kc = v('kcal'), left = Math.round(p.kcal - Food.total(day).v[0] + s.was - (kc || 0));
    const m = (c, n, q) => '<span class="' + c + '"><i></i><b class="num">' + (q === null ? '–' : Math.abs(q) >= 10 ? Math.round(q) : Math.round(q * 10) / 10) + '<small> g</small></b>' + n + '</span>', un = s.all ? x.units : x.units.slice(0, 7), us = un.some(q => q[0] === s.u && q[1] === s.w) ? un : un.concat([[s.u, s.w]]), k = x.id.charAt(0), rt = repText(x.id);
    const act = (i, a, t, sub, c) => '<button data-act="' + a + '" class="' + (c || '') + '">' + ic(i) + '<span>' + t + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></button>';
    return '<p class="sub">' + esc(x.from) + '</p>' +
      '<div class="d-hero" data-k="hero"><span class="d-big"><b class="num">' + (bad || kc === null ? '–' : E(kc)) + '</b> ' + eu() + '</span><div class="d-three">' + m('t1', 'Protein', v('prot')) + m('t2', net ? 'Net carbs' : 'Carbs', v(p.carb)) + m('t3', 'Fat', v('fat')) + '</div></div>' +
      '<div class="step d-step" data-k="step"><button data-act="d-step" data-v="-1" aria-label="Less">−</button><input id="d-a" inputmode="decimal" enterkeyhint="done" autocomplete="off" aria-label="Amount in ' + esc(s.u) + '" placeholder="0" value="' + esc(s.t) + '"><button data-act="d-step" data-v="1" aria-label="More">+</button></div>' +
      '<p class="d-eq" data-k="eq" aria-live="polite">' + (bad ? (big ? 'That is over 20 kg. Check the amount.' : s.t.trim() ? 'Type a number, such as 1/2, 2,5 or 120+30' : 'How much?') : (plain(s.u) ? '' : '= ' + (counted(s.u) ? esc(portion(s.a, s.u)) + ' · ' : '') + Math.round(g * 10) / 10 + ' g') + (s.on || !Food.ready() ? '' : (plain(s.u) ? '' : ' · ') + (left < 0 ? E(-left) + ' ' + eu() + ' over' : 'leaves ' + E(left) + ' ' + eu()))) + '</p>' +
      '<div class="d-units" data-k="units" role="group" aria-label="Unit">' + us.map(q => '<button data-act="d-unit" data-v="' + esc(q[0]) + '" data-w="' + q[1] + '" aria-pressed="' + (q[0] === s.u && Math.abs(q[1] - s.w) < .01) + '">' + esc(counted(q[0]) ? portion(1, q[0]) : q[0]) + (plain(q[0]) ? '' : '<small>' + Math.round(q[1] * 10) / 10 + ' g</small>') + '</button>').join('') + (x.units.length > un.length ? '<button data-act="d-uall">More</button>' : '') + '</div>' +
      '<div class="d-times" data-k="times" role="group" aria-label="Quick amounts">' + [[.5, '×½', 'Half'], [1, '×1', 'As it was'], [2, '×2', 'Double']].map(q => '<button data-act="d-x" data-v="' + q[0] + '" aria-label="' + q[2] + '" aria-pressed="' + (!bad && Math.abs(s.base * q[0] - s.a) < 1e-6) + '">' + q[1] + '</button>').join('') + '<button data-act="d-key" data-v="+" aria-label="Type a plus">+</button><button data-act="d-key" data-v="/" aria-label="Type a fraction line">/</button></div>' +
      '<div class="d-go" data-k="go"><button class="btn main wide" data-act="d-save"' + (bad ? ' disabled' : '') + '>' + (s.on ? 'Choose' : s.id ? 'Save' : 'Add to ' + esc(groupName(s.m).toLowerCase())) + '</button></div>' +
      (s.on ? '' : '<div class="d-meals" data-k="meals" role="group" aria-label="Meal">' + mealChips(s.m, 'd-mg') + '</div><label class="d-time" data-k="time">' + ic('clock') + '<span>Time</span><input id="d-t" type="time" value="' + esc(s.time) + '"></label>') +
      '<div class="d-menu" data-k="menu">' + (has('facts') ? act('info', 'd-facts', 'Nutrition facts') : '') + (s.on ? '' : act('cal', 'd-rep', 'Repeat on chosen days', rt)) + (k === 'O' ? (has('editFood') ? act('edit', 'd-efood', 'Edit this food') : '') : k === 'R' ? (has('recipe') ? act('text', 'd-efood', 'Open the recipe') : '') : s.on ? '' : act('edit', 'd-own', 'Make your own copy', 'To change its name, portions or numbers')) +
      (s.id ? (k === 'R' ? act('bowl', 'd-explode', 'Split into its ingredients') : '') + act('copy', 'd-ecopy', 'Copy') + act('up', 'd-eup', 'Move up') + act('down', 'd-edown', 'Move down') + act('trash', 'd-ekill', 'Delete', '', 'bad') : '') + '</div>';
  }
  function save() {
    const s = amounting(); if (!s || Number.isNaN(s.a) || tooMuch(s)) return; const v = {f: s.x.it, a: s.a, u: s.u, w: s.w}, kc = (s.x.v[0] || 0) * s.a * s.w / 100;
    if (s.on) { Kit.run(w => { if (typeof v.f === 'object') Kit.keep(w, v.f); }, ''); const x = Object.assign(v, {f: s.x.id}); Kit.pop(); s.on(x); return; }
    if (s.id) { if (!guard()) return; const e = byId(s.id); Kit.pop(); if (!e) return; if (e.a === s.a && e.u === s.u && e.w === s.w && e.m === s.m && (e.t || '') === s.time && e.f === s.x.id) return; edit(l => Object.assign(l[s.id], {f: s.x.id, a: s.a, u: s.u, w: s.w, m: s.m, t: s.time}, e.m === s.m ? {} : {o: Food.nextO(day)}), first(s.x.n) + ' changed'); return; }
    const a = s.add; if (a) a.back = 1; const ids = FoodUI.log([Object.assign(v, {t: s.time, m: s.m})], s.m, a ? '' : 'Added ' + first(s.x.n)); if (!ids) return;
    if (a) { a.log.push({ids: ids, k: s.x.id, kc: kc}); a.kc += kc; a.in[s.x.id] = (a.in[s.x.id] || 0) + 1; a.g = s.m; } Kit.pop(); Motion.buzz(8);
  }
  // Before going deeper: what was typed stays.
  document.addEventListener('change', e => { const s = amounting(); if (s && e.target.id === 'd-t') s.time = e.target.value; });

  function repeat(s) {
    const old = Object.entries(Food.set().rep).find(([, r]) => r.f === s.x.id && r.on !== false), r = {id: old ? old[0] : '', days: old ? old[1].days.slice() : []};
    Kit.push({id: 'd-repp', title: 'Repeat', s: r, html: () => '<p class="sub">' + esc(first(s.x.n)) + ', ' + esc(amt({a: s.a, u: s.u, w: s.w})) + ', is put in ' + esc(groupName(s.m).toLowerCase()) + ' by itself on these days.</p><div class="d-wd">' + [1, 2, 3, 4, 5, 6, 0].map(d => '<button data-act="d-rday" data-v="' + d + '" aria-pressed="' + r.days.includes(d) + '">' + DN[d] + '</button>').join('') + '</div><button class="btn wide" data-act="d-rall">' + (r.days.length === 7 ? 'No day' : 'Every day') + '</button><button class="btn main wide" data-act="d-rsave">Save</button>'});
    r.keep = () => { Kit.run(w => { const p = w('set').rep; if (typeof s.x.it === 'object') Kit.keep(w, s.x.it); if (!r.days.length) { if (r.id) delete p[r.id]; return; } p[r.id || Food.id('p')] = {f: s.x.id, a: s.a, u: s.u, w: s.w, m: s.m, t: s.time, days: r.days, from: Food.shift(Food.today(), 1), on: true}; }, ''); Kit.pop(); UI.toast(r.days.length ? 'Repeats from tomorrow: ' + days7(r.days) : 'Does not repeat any more'); };
  }
  function reps() {
    show({id: 'd-reps', title: 'Repeating foods', html: () => { const l = Object.entries(Food.set().rep).filter(([, r]) => Food.food(r.f)); return l.length ? '<p class="sub">These are put in the diary by themselves.</p><ul class="d-rows">' + l.map(([k, r]) => '<li class="d-li" data-k="' + k + '"><span class="d-n"><b>' + esc(Food.nameOf(r.f)) + '</b><small>' + esc(amt(r) + ' · ' + groupName(r.m) + ' · ' + days7(r.days || [])) + '</small></span><button class="d-ib" data-act="d-rkill" data-v="' + k + '" aria-label="Stop repeating">' + ic('trash') + '</button></li>').join('') + '</ul>' : '<p class="d-empty">Nothing repeats yet. Open a food in the diary and choose “Repeat on chosen days”.</p>'; }});
  }

  // ------------------------------------------------------------ quick calories
  const N = id => { const v = $(id) ? $(id).value.trim() : ''; return v === '' ? null : Parse.number(v); };
  function quick() { const s = adding(), g = s ? s.g : mealNow(); show({id: 'd-quickp', title: 'Quick calories', s: {g: g, add: s}, focus: 'd-qk', html: () => '<p class="sub">For when you only know the number.</p>' + Kit.box('d-qk', 'Energy in kcal', '', {mode: 'decimal'}) + '<div class="d-in3">' + Kit.box('d-qp', 'Protein in g', '', {mode: 'decimal'}) + Kit.box('d-qc', 'Carbs in g', '', {mode: 'decimal'}) + Kit.box('d-qf', 'Fat in g', '', {mode: 'decimal'}) + '</div>' + Kit.box('d-qn', 'Name, if you like', s ? s.q : '') + '<p class="err" id="d-err" role="alert"></p><button class="btn main wide" data-act="d-qsave">Add to ' + esc(groupName(g).toLowerCase()) + '</button>'}); }
  function quickSave() {
    const s = Kit.top().s, p = N('d-qp'), c = N('d-qc'), f = N('d-qf'); let k = N('d-qk'); if ([k, p, c, f].some(x => Number.isNaN(x))) { $('d-err').textContent = 'Use numbers only.'; return; } if (k === null) { if (p === null && c === null && f === null) { $('d-err').textContent = 'Fill in the energy.'; return; } k = 4 * (p || 0) + 4 * (c || 0) + 9 * (f || 0); }
    roll(); if (!guard()) return; const v = new Array(Nutri.N).fill(null), n = $('d-qn').value.trim() || 'Quick calories', i = Food.id('O'); v[0] = k; v[AT.prot] = p; v[AT.carb] = c; v[AT.fat] = f;
    const ids = Kit.run(w => { w('foods').f[i] = {n: n, c: '', p: 'entry=100', v: Nutri.pack(v), s: 'O', gone: 1}; const e = Food.id('e'); Food.wday(w, day).e[e] = {y: 'f', f: i, a: 1, u: 'entry', w: 100, m: s.g, t: stampNow(), o: Food.nextO(day)}; return [e]; }, s.add ? '' : 'Added ' + n);
    if (has('fastAsk')) FoodUI.fastAsk({day: day, t: Kit.now(), kcal: k}); if (s.add) { s.add.log.push({ids: ids, k: i, kc: k}); s.add.kc += k; } Kit.pop();
  }

  // ------------------------------------------------------------ exercise
  const recentMoves = () => once('moves', () => { const o = {}, D = Food.all(); Object.keys(D).filter(k => k.startsWith('m-')).sort().forEach(k => Object.keys(D[k].d).sort().forEach(d => Object.values(D[k].d[d].e || {}).forEach(e => { if (e.y === 'x') { delete o[e.n]; o[e.n] = e; } }))); return Object.values(o).reverse().slice(0, 8); });
  function move() { const s = {q: ''}; show({id: 'd-movep', wide: true, title: 'Add exercise', s: s, focus: fine() ? 'd-mq' : '', html: () => moveHtml(s)}); }
  Kit.typing('d-mq', v => { const p = Kit.top(); if (p && p.id === 'd-movep') { p.s.q = v; Kit.swap(); } });
  // Other words people type for the same thing.
  const ALSO = [[/cycl|bik|spinning/i, 'bike cycling bicycle fietsen fiets velo'], [/runn|jogg/i, 'running run jogging hardlopen lopen courir'], [/walk|hik/i, 'walking wandelen stappen marcher'], [/swim/i, 'zwemmen nager'], [/weight|circuit|kettle|crossfit/i, 'gym fitness strength lifting krachttraining musculation'], [/^football|futsal/i, 'soccer voetbal'], [/rowing/i, 'roeien'], [/skat/i, 'schaatsen'], [/ski/i, 'skien'], [/danc|zumba|ballet/i, 'dansen'], [/climb|bould/i, 'klimmen'], [/clean/i, 'poetsen housework'], [/elliptical/i, 'cross trainer crosstrainer']], also = n => ' ' + ALSO.filter(x => x[0].test(n)).map(x => x[1]).join(' ');
  function moveHtml(s) {
    const q = words(s.q), kg = Food.weightOn(day), rec = recentMoves().filter(x => q.every(w => Words.fold(x.n).includes(w))), l = Nutri.MOVES.map((m, i) => [m, i, q.every(w => Words.fold(m.n).includes(w)) ? 0 : 1]).filter(x => !x[2] || q.every(w => Words.fold(x[0].n + also(x[0].n)).includes(w))).sort((x, y) => x[2] - y[2]);
    s.rec = rec; return '<div class="d-find" data-k="find"><div class="d-q">' + ic('search') + '<input id="d-mq" type="text" autocomplete="off" placeholder="Search exercise" aria-label="Search exercise" value="' + esc(s.q) + '"></div></div><p class="d-empty" data-k="i">Workouts you log in this app are counted by themselves.</p>' +
      (rec.length ? '<h3>Recent</h3><ul class="d-hits">' + rec.map((x, i) => '<li data-k="r' + esc(x.n) + '"><button class="d-hit" data-act="d-mrec" data-v="' + i + '"><span class="d-n"><b>' + esc(x.n) + '</b><small>' + (x.min ? Math.round(x.min) + ' min' : 'typed calories') + '</small></span><span class="d-kc num">' + E(x.kcal) + '</span></button><button class="d-plus" data-act="d-mplus" data-v="' + i + '" aria-label="Add ' + esc(x.n) + '">' + ic('plus') + '</button></li>').join('') + '</ul>' : '') +
      '<h3>All exercise</h3><ul class="d-hits">' + l.map(x => '<li data-k="m' + x[1] + '"><button class="d-hit" data-act="d-mpick" data-v="' + x[1] + '"><span class="d-n"><b>' + esc(x[0].n) + '</b></span><span class="d-kc num">' + E(Nutri.moveKcal(x[0].m, kg, 30)) + '<small> / 30 min</small></span></button></li>').join('') + '</ul><button class="btn wide" data-k="own" data-act="d-mown">' + ic('plus') + (s.q.trim() ? 'Add “' + esc(s.q.trim()) + '”' : 'Something else') + '</button>';
  }
  // e: {n, met, min, kcal}, and id when it is already in the diary
  function moveOne(e) {
    const s = Object.assign({min: 30, met: 0, n: ''}, e), kg = Food.weightOn(day), calc = () => Math.round(Nutri.moveKcal(s.met, kg, s.min || 0)); s.own = s.kcal !== undefined && (!s.met || Math.abs(calc() - s.kcal) > 1); if (s.kcal === undefined) s.kcal = s.met ? calc() : ''; s.calc = calc;
    show({id: 'd-mone', title: s.n || 'Exercise', s: s, html: () => (s.met ? '' : Kit.box('d-mn', 'Name', s.n)) + '<label class="lab" for="d-mm">Minutes</label><div class="step"><button data-act="d-mstep" data-v="-5" aria-label="Less">−</button><input id="d-mm" inputmode="decimal" autocomplete="off" value="' + esc(s.min || '') + '"><button data-act="d-mstep" data-v="5" aria-label="More">+</button></div>' + Kit.box('d-mk', 'Energy in kcal', s.kcal, {mode: 'decimal'}) + '<p class="help" data-k="help">' + (s.met ? (s.own ? 'Your own number.' : 'Worked out from your weight, on top of what you burn at rest.') : 'Fill in the number your watch or machine shows.') + '</p><button class="btn main wide" data-act="d-msave">' + (s.id ? 'Save' : 'Add exercise') + '</button>' + (s.id ? '<button class="btn bad wide" data-act="d-mkill">Delete</button>' : '')});
  }
  const moving = () => { const p = Kit.top(); return p && p.id === 'd-mone' ? p.s : null; }, remin = (s, m) => { s.min = m; if (s.met && !s.own) { s.kcal = s.calc(); const k = $('d-mk'); if (k) k.value = s.kcal; } Kit.swap(); };
  Kit.typing('d-mm', v => { const s = moving(), x = Parse.number(v); if (s) remin(s, Number.isNaN(x) ? 0 : x); }); Kit.typing('d-mk', v => { const s = moving(); if (s) { s.own = v.trim() !== ''; const x = Parse.number(v); s.kcal = Number.isNaN(x) ? '' : x; if (!s.own && s.met) s.kcal = s.calc(); Kit.swap(); } }); Kit.typing('d-mn', v => { const s = moving(); if (s) s.n = v; });
  const putMove = (s, said) => { if (!s.id) roll(); if (!guard(() => putMove(s, said))) return; const v = {y: 'x', n: s.n.trim() || 'Exercise', kcal: Math.round(s.kcal || 0), min: s.min || 0, met: s.met || 0}; edit(e => { if (s.id && e[s.id]) Object.assign(e[s.id], v); else e[Food.id('e')] = Object.assign(v, {t: stampNow(), o: Food.nextO(day)}); }, said); };

  // ------------------------------------------------------------ notes
  function note(e) { const s = {id: e ? e.id : '', x: e ? e.x || '' : '', ph: e && e.ph ? e.ph.slice() : []}; show({id: 'd-notep', title: e ? 'Note' : 'New note', s: s, focus: e ? '' : 'd-nt', on: fill, html: () => '<textarea id="d-nt" class="field d-ta" rows="5" data-keep aria-label="Note" placeholder="How did you feel, where did you eat?">' + esc(s.x) + '</textarea>' + (s.ph.length ? '<div class="d-ph" data-k="ph">' + s.ph.map(p => '<span data-k="' + esc(p) + '"><button data-act="d-nview" data-v="' + esc(p) + '" aria-label="See the photo">' + photo(p) + '</button><button class="d-px" data-act="d-npx" data-v="' + esc(p) + '" aria-label="Take the photo away">' + ic('close') + '</button></span>').join('') + '</div>' : '') + (has('shoot') ? '<button class="btn wide" data-act="d-nph">' + ic('camera') + 'Add a photo</button>' : '') + '<button class="btn main wide" data-act="d-nsave">Save</button>' + (s.id ? '<button class="btn bad wide" data-act="d-nkill">Delete</button>' : '')}); }
  Kit.typing('d-nt', v => { const p = Kit.top(); if (p && p.id === 'd-notep') p.s.x = v; });
  function putWater(ml, said) { roll(); if (!guard(() => putWater(ml, said))) return; edit(e => { e[Food.id('e')] = {y: 'w', ml: ml, t: stampNow(), o: Food.nextO(day)}; }, said); }

  // ------------------------------------------------------------ selecting
  const chosen = () => foodsOf(day).filter(e => sel && sel.has(e.id)), select = l => { if (!guard(() => select(l))) return; UI.toast(''); sel = new Set(l); UI.draw(); };
  const pickGroup = (title, fn) => { show(Object.assign(menu(title, Food.groups().map(g => ['bowl', 'd-pg', g.n, g.id])), {fn: fn})); };
  const setTime = (ids, title) => show({id: 'd-timep', title: title, html: () => Kit.box('d-gt', 'Time', (byId(ids[0]) || {}).t || Kit.now(), {type: 'time'}) + '<button class="btn main wide" data-act="d-gtsave">Save</button>', s: {ids: ids}});
  const inGroup = g => foodsOf(day).filter(e => e.m === g);
  const finish = () => { if (!foodsOf(day).length) return; const s = Food.streak(); Kit.run(w => { Food.wday(w, day).ok = 1; }, 'Day complete' + (s.now > 2 && !hide().streak ? '. ' + s.now + ' days in a row' : '')); window.scrollTo({top: 0, behavior: Motion.calm() ? 'auto' : 'smooth'}); Motion.pop(document.querySelector('.d-ring')); Motion.buzz(12); };
  const reopen = () => { const f = again; again = null; Kit.run(w => { delete Food.wday(w, day).ok; }, ''); UI.toast(''); if (f) f(); };
  const from = fn => b => { const s = adding(); fn(b, s); };

  Object.assign(UI.acts, {
    'd-part': b => { if (b.dataset.v !== part) FoodUI.show(b.dataset.v); }, 'd-setup': () => call('setup'), 'd-by': b => FoodUI.go(Food.shift(day, Number(b.dataset.v))), 'd-go': b => FoodUI.go(b.dataset.v), 'd-cal': () => calendar('Go to a day', d => FoodUI.go(d)), 'd-menu': dayMenu, 'd-reopen': reopen, 'd-reopen2': shut(reopen), 'd-finish': finish, 'd-finish2': shut(finish),
    'd-cm': b => { const s = Kit.top().s, d = Core.dateOf(s.m + '-01'); d.setMonth(d.getMonth() + Number(b.dataset.v)); s.m = Core.isoOf(d).slice(0, 7); Kit.swap(); }, 'd-cday': b => { const f = Kit.top().s.fn; UI.close(); f(b.dataset.v); },
    'd-left': b => { Kit.run(w => { const p = w('set').prefs; p.left = p.left === 0 ? 1 : 0; }, ''); Motion.pop(b); },
    'd-usual': b => { const x = usual(b.dataset.g).find(q => q.f === b.dataset.v); if (!x) return; Motion.buzz(8); FoodUI.log([x], b.dataset.g, 'Added ' + first(Food.nameOf(x.f))); },
    'd-row': b => { const i = b.dataset.v; if (!sel) return guard(() => FoodUI.amount(Object.assign({}, byId(i), {id: i}))) && FoodUI.amount(Object.assign({}, byId(i), {id: i})); if (sel.has(i)) sel.delete(i); else sel.add(i); UI.draw(); },
    'd-add': b => FoodUI.add({group: b.dataset.v || ''}), 'd-gmenu': b => { if (sel) return UI.acts['d-selgroup'](b); groupMenu(b.dataset.v); },
    'd-same': b => { const g = b.dataset.v, x = before(g); if (x) paste(x.l.map(e => Object.assign({}, e, {t: ''})), g, plural(x.l.length, 'food') + ' copied from ' + x.n); },
    // a meal
    'd-gadd': b => { UI.close(); FoodUI.add({group: b.dataset.v}); }, 'd-gsame': b => { UI.close(); UI.acts['d-same'](b); }, 'd-gcopy': b => { UI.close(); copy(inGroup(b.dataset.v), groupName(b.dataset.v).toLowerCase()); }, 'd-gpaste': b => { UI.close(); paste(clip.l, b.dataset.v, 'Pasted ' + clip.t); }, 'd-gmeal': b => { UI.close(); call('saveMeal', inGroup(b.dataset.v)); }, 'd-grecipe': b => { UI.close(); call('recipe', null, {from: inGroup(b.dataset.v)}); },
    'd-gsel': b => { UI.close(); select(inGroup(b.dataset.v).map(e => e.id)); }, 'd-gtime': b => setTime(inGroup(b.dataset.v).map(e => e.id), 'Time of ' + groupName(b.dataset.v).toLowerCase()), 'd-gtsave': () => { const t = $('d-gt').value, ids = Kit.top().s.ids; UI.close(); sel = null; edit(e => ids.forEach(i => { if (e[i]) e[i].t = t; }), t ? 'Time set to ' + t : 'Time taken away'); },
    'd-gname': b => { const g = b.dataset.v; show({id: 'd-gnp', title: 'Rename', s: {g: g}, focus: 'd-gn', html: () => Kit.box('d-gn', 'Name of this meal', groupName(g)) + '<button class="btn main wide" data-act="d-gnsave">Save</button>'}); }, 'd-gnsave': () => { const g = Kit.top().s.g, n = $('d-gn').value.trim(); if (!n) return; UI.close(); Kit.run(w => { const x = w('set').groups; x[g] = Object.assign({o: 9}, x[g], {n: n}); }, 'Renamed to ' + n); },
    'd-gclear': b => { const l = inGroup(b.dataset.v); UI.close(); kill(l.map(e => e.id), plural(l.length, 'food') + ' deleted'); },
    // a day
    'd-dprev': () => { const x = before(''); UI.close(); paste(x.l, '', plural(x.l.length, 'food') + ' copied from ' + x.n); }, 'd-dto': b => { const l = foodsOf(day), t = b.dataset.v; UI.close(); if (Food.day(t).ok) { FoodUI.go(t); guard(() => paste(l, '', 'Copied')); return; } FoodUI.go(t); paste(l, '', plural(l.length, 'food') + ' copied to today'); }, 'd-dpick': () => { const l = foodsOf(day); calendar('Copy to', d => { FoodUI.go(d); paste(l, '', plural(l.length, 'food') + ' copied'); }); },
    'd-dcopy': shut(() => { const l = foodsOf(day); copy(l, plural(l.length, 'food')); }), 'd-dpaste': shut(() => paste(clip.l, '', 'Pasted ' + clip.t)), 'd-select': shut(() => select([])), 'd-dsort': shut(() => { const l = foodsOf(day); place(Food.groups().flatMap(g => timed(l.filter(e => e.m === g.id)).map(e => e.id)), '', null, 'Sorted by time'); }), 'd-flat': shut(() => Kit.run(w => { const p = w('set').prefs; if (p.flat) delete p.flat; else p.flat = 1; }, '')),
    'd-dzero': shut(() => edit(e => Object.values(e).forEach(x => { if (x.y === 'f') x.a = 0; }), 'Amounts cleared')), 'd-dclear': shut(() => edit(e => Object.keys(e).forEach(k => delete e[k]), 'Day cleared')), 'd-fasting': shut(() => call('fasting')), 'd-dtemp': () => { if (has('dayTargets')) { UI.close(); FoodUI.dayTargets(day); return; } const s = Food.set(), c = Food.day(day).mac || ''; Kit.push(menu('Targets for this day', [['', 'd-temp', 'As usual', '', '', !c]].concat(Object.keys(s.temps).map(k => ['', 'd-temp', s.temps[k].n, k, '', c === k])))); }, 'd-temp': b => { UI.close(); Kit.run(w => { const x = Food.wday(w, day); if (b.dataset.v) x.mac = b.dataset.v; else delete x.mac; }, 'Targets changed'); },
    'd-reps': reps, 'd-rkill': b => { Kit.run(w => { delete w('set').rep[b.dataset.v]; }, ''); Kit.swap(); }, 'd-report': shut(() => call('report')), 'd-settings': shut(() => call('settings')),
    // selecting
    'd-selend': () => { sel = null; UI.draw(); }, 'd-selall': () => { const l = foodsOf(day); sel = new Set(sel.size === l.length ? [] : l.map(e => e.id)); UI.draw(); }, 'd-selgroup': b => { const l = inGroup(b.dataset.v), all = l.every(e => sel.has(e.id)); l.forEach(e => (all ? sel.delete(e.id) : sel.add(e.id))); UI.draw(); },
    'd-scopy': () => { const l = chosen(); copy(l, plural(l.length, 'food')); }, 'd-smove': () => pickGroup('Move to', g => { const l = chosen().map(e => e.id); sel = null; place(l, g, null, 'Moved to ' + groupName(g).toLowerCase()); }), 'd-pg': b => { const f = Kit.top().fn; UI.close(); f(b.dataset.v); }, 'd-smeal': () => { const l = chosen(); sel = null; UI.draw(); call('saveMeal', l); }, 'd-skill': () => { const l = chosen().map(e => e.id); sel = null; kill(l, plural(l.length, 'food') + ' deleted'); },
    'd-smore': () => Kit.open(menu(plural(sel.size, 'food') + ' selected', [has('recipe') && ['text', 'd-srecipe', 'Make a recipe'], ['cal', 'd-sday', 'Copy to another day'], ['clock', 'd-stime', 'Set the time'], sel.size === 1 && ['up', 'd-sup', 'Move up'], sel.size === 1 && ['down', 'd-sdown', 'Move down'], ['edit', 'd-szero', 'Clear the amounts']])),
    'd-srecipe': shut(() => { const l = chosen(); sel = null; UI.draw(); call('recipe', null, {from: l}); }), 'd-sday': () => { const l = chosen(); calendar('Copy to', d => { sel = null; FoodUI.go(d); paste(l, '', plural(l.length, 'food') + ' copied'); }); }, 'd-stime': () => setTime(chosen().map(e => e.id), 'Set the time'), 'd-sup': shut(() => nudge([...sel][0], -1)), 'd-sdown': shut(() => nudge([...sel][0], 1)), 'd-szero': shut(() => { const l = chosen(); sel = null; edit(e => l.forEach(x => { e[x.id].a = 0; }), 'Amounts cleared'); }),
    // the add panel
    'd-tab': from((b, s) => { if (!s) return; s.tab = b.dataset.v; s.more = 40; if (s.q.trim()) look(s); else { Kit.swap(); $('sheet').scrollTop = 0; } b.scrollIntoView({inline: 'center', block: 'nearest'}); }), 'd-ag': from((b, s) => { s.g = b.dataset.v; Kit.swap(); }), 'd-clear': from((b, s) => { s.q = ''; const q = $('d-q'); q.value = ''; q.focus(); s.n++; s.res = s.mine = []; s.done = ''; Kit.swap(); }), 'd-more': from((b, s) => { s.more += 60; look(s); }), 'd-lists': () => { lists = ''; open_(); Kit.swap(); },
    'd-plus': plus, 'd-hit': from((b, s) => { const o = s.map[b.dataset.v]; if (!o) return; if (o.meal) return plus(b.nextElementSibling); const type = document.activeElement && document.activeElement.id === 'd-q'; if (s.on) return FoodUI.amount({f: o.it, a: o.a, u: o.u, w: o.w, type: type, on: x => { if (!s.many) Kit.pop(); s.on(x); }}); FoodUI.amount({f: o.it, a: o.a, u: o.u, w: o.w, group: s.g, add: s, type: type}); }),
    'd-aundo': from((b, s) => { const x = s.log.pop(); if (!x) return; s.kc -= x.kc; if (s.in[x.k]) s.in[x.k]--; kill(x.ids, ''); Kit.swap(); }), 'd-quick': quick, 'd-qsave': quickSave,
    'd-scan': from((b, s) => { if (s && s.on) return call('scan', {on: it => { FoodUI.amount({f: it, on: x => { if (!s.many) Kit.pop(); s.on(x); }}); }}); call('scan'); }), 'd-describe': () => call('describe'),
    'd-anew': from((b, s) => call('newFood', {name: s ? s.q.trim() : '', on: x => { const id = x && x.id ? x.id : x; if (id && Food.food(id)) FoodUI.amount(s && s.on ? {f: id, on: y => { if (!s.many) Kit.pop(); s.on(y); }} : {f: id, group: s ? s.g : '', add: s}); }})),
    'd-ways': () => Kit.push(menu('More ways to add', [['scan', 'd-scan', 'Scan a barcode'], ['camera', 'd-label', 'Read a nutrition label'], ['text', 'd-describe', 'Describe a meal', undefined, '', 0, 'Two eggs, a slice of bread and an apple'], ['fire', 'd-quick', 'Quick calories'], ['edit', 'd-anew', 'New food'], ['bowl', 'd-newrec', 'New recipe'], ['link', 'd-import', 'Recipe from a link'], ['run', 'd-move', 'Exercise'], ['drop', 'd-wother', 'Water'], ['scale', 'd-measure', 'Measurement'], ['note', 'd-note', 'Note']])),
    'd-label': () => call('label', {on: r => call('newFood', {values: r && r.values, portion: r && r.portion, ml: r && r.ml, label: r, on: x => { const id = x && x.id ? x.id : x; if (id && Food.food(id)) FoodUI.amount({f: id}); }})}), 'd-newrec': () => call('recipe', null, {}), 'd-import': () => call('importRecipe'), 'd-measure': () => call('measure', {day: day}),
    // the amount panel
    'd-step': b => { const s = amounting(), dir = Number(b.dataset.v), a = Number.isNaN(s.a) ? 0 : s.a, by = plain(s.u) ? (a < 10 || (a === 10 && dir < 0) ? 1 : a < 100 || (a === 100 && dir < 0) ? 5 : 10) : a < 1 || (a === 1 && dir < 0) ? .25 : .5; let x = plain(s.u) ? (dir > 0 ? Math.floor(a / by + 1e-9) + 1 : Math.ceil(a / by - 1e-9) - 1) * by : a + dir * by; if (a >= 0) x = Math.max(0, x); setA(s, x); s.base = x || 1; Kit.swap(); },
    'd-unit': b => { const s = amounting(), w = Number(b.dataset.w), u = b.dataset.v, g = (Number.isNaN(s.a) ? 0 : s.a) * s.w, a = g / w; s.u = u; s.w = w; setA(s, plain(u) ? Math.round(g) || 100 : a > 0 && Math.abs(a * 4 - Math.round(a * 4)) < .08 && a >= .24 ? Math.round(a * 4) / 4 : 1); s.base = s.a; Kit.swap(); }, 'd-uall': () => { amounting().all = true; Kit.swap(); },
    'd-x': b => { const s = amounting(); setA(s, s.base * Number(b.dataset.v)); Kit.swap(); }, 'd-key': b => { const i = $('d-a'); i.focus(); const e = i.value.length; i.setSelectionRange(e, e); i.setRangeText(b.dataset.v, e, e, 'end'); i.dispatchEvent(new Event('input', {bubbles: true})); }, 'd-mg': b => { amounting().m = b.dataset.v; Kit.swap(); }, 'd-save': save,
    'd-fav': b => { const s = amounting(), i = s.x.id; Kit.run(w => { const f = w('set').favs; if (f[i]) delete f[i]; else { f[i] = 1; if (typeof s.x.it === 'object') { Kit.keep(w, s.x.it); s.x.it = i; } } }, ''); Kit.swap(); Motion.pop(b); }, 'd-facts': () => { const s = amounting(), g = (Number.isNaN(s.a) ? 0 : s.a) * s.w; Kit.push({id: 'd-factp', wide: true, title: s.x.n, html: () => '<p class="sub">' + esc(amt({a: s.a, u: s.u, w: s.w})) + '</p>' + FoodUI.facts(s.x.v.map(x => (x === null ? null : x * g / 100)))}); }, 'd-rep': () => { const s = amounting(); if (!Number.isNaN(s.a)) repeat(s); },
    'd-rday': b => { const r = Kit.top().s, d = Number(b.dataset.v); r.days = r.days.includes(d) ? r.days.filter(x => x !== d) : r.days.concat([d]); Kit.swap(); }, 'd-rall': () => { const r = Kit.top().s; r.days = r.days.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6]; Kit.swap(); }, 'd-rsave': () => Kit.top().s.keep(),
    'd-efood': () => { const s = amounting(); if (s.x.id.charAt(0) === 'R') FoodUI.recipe(s.x.id); else FoodUI.editFood(s.x.id); }, 'd-own': () => { const s = amounting(), id = Food.id('O'); Kit.run(w => { Kit.keep(w, typeof s.x.it === 'object' ? s.x.it : {id: s.x.id}); const f = w('foods').f; f[id] = Object.assign({}, f[s.x.id], {s: 'O'}); if (s.id && !Food.day(day).ok) { const e = Food.wday(w, day).e[s.id]; if (e) e.f = id; } }, ''); s.x = thing(id); Kit.top().title = s.x.n; if (has('editFood')) FoodUI.editFood(id); else { Kit.swap(); UI.toast('Copied to your foods'); } },
    'd-ecopy': shut2(s => copy([byId(s.id)], first(s.x.n))), 'd-eup': shut2(s => nudge(s.id, -1)), 'd-edown': shut2(s => nudge(s.id, 1)), 'd-ekill': shut2(s => kill([s.id], first(s.x.n) + ' deleted')),
    'd-explode': shut2(s => { const e = byId(s.id), r = Food.food(e.f), k = e.a * e.w / (Food.fullWeight(r) || 1), l = Food.parts(r); edit(x => { delete x[e.id]; l.forEach((p, i) => { x[Food.id('e')] = {y: 'f', f: p.f, a: Math.round(p.a * k * 1000) / 1000, u: p.u, w: p.w, m: e.m, t: e.t || '', o: e.o + (i + 1) / (l.length + 1)}; }); }, first(r.n) + ' split into ' + plural(l.length, 'ingredient')); }),
    // exercise, water, notes
    'd-move': () => { if (guard(move)) move(); }, 'd-mpick': b => { const m = Nutri.MOVES[Number(b.dataset.v)]; moveOne({n: m.n, met: m.m}); }, 'd-mrec': b => { const e = Kit.top().s.rec[Number(b.dataset.v)]; moveOne({n: e.n, met: e.met, min: e.min, kcal: e.kcal}); }, 'd-mplus': b => { const e = Kit.top().s.rec[Number(b.dataset.v)]; UI.close(); putMove({n: e.n, met: e.met, min: e.min, kcal: e.kcal}, 'Added ' + e.n); }, 'd-mown': () => moveOne({n: Kit.top().s.q.trim(), min: 30}), 'd-mstep': b => { const s = moving(), m = Math.max(0, (s.min || 0) + Number(b.dataset.v)); $('d-mm').value = m; remin(s, m); },
    'd-msave': () => { const s = moving(); UI.close(); putMove(s, s.id ? s.n + ' changed' : 'Added ' + (s.n || 'exercise')); }, 'd-mkill': () => { const s = moving(); UI.close(); kill([s.id], s.n + ' deleted'); }, 'd-xedit': b => { const e = byId(b.dataset.v); if (guard(() => moveOne(e))) moveOne(e); },
    'd-cup': b => { Motion.pop(b); Motion.buzz(8); putWater(cup(), ''); }, 'd-wundo': () => { const l = Food.entries(day).filter(e => e.y === 'w'); if (l.length) kill([l[l.length - 1].id], ''); }, 'd-wother': () => { if (!guard()) return; show({id: 'd-wp', title: 'Water', html: () => '<div class="step d-gap"><button data-act="d-wstep" data-v="-50" aria-label="Less">−</button><input id="d-wm" inputmode="decimal" autocomplete="off" aria-label="Millilitres" value="' + cup() + '"><button data-act="d-wstep" data-v="50" aria-label="More">+</button></div><p class="d-eq">ml</p>' + Kit.chips([200, 250, 330, 500, 750].map(x => [x, x]), 'd-wset', '') + '<label class="check"><input type="checkbox" id="d-wu">Make this my usual cup</label><button class="btn main wide" data-act="d-wsave">Add</button>'}); },
    'd-wset': b => { $('d-wm').value = b.dataset.v; }, 'd-wstep': b => { const x = Parse.number($('d-wm').value); $('d-wm').value = Math.max(0, (Number.isNaN(x) ? 0 : x) + Number(b.dataset.v)); }, 'd-wsave': () => { const x = Math.round(Parse.number($('d-wm').value)), u = $('d-wu').checked; if (!(x > 0)) return UI.toast('Type how many ml.'); UI.close(); if (u) Kit.run(w => { w('set').prefs.cup = x; }, ''); putWater(x, 'Added ' + x + ' ml'); },
    'd-note': () => { if (guard(() => note())) note(); }, 'd-nedit': b => { const e = byId(b.dataset.v); note(e); }, 'd-nph': () => { const p = Kit.top(), s = p.s; FoodUI.shoot({max: 1280, on: async blob => { let id; try { id = await FoodUI.savePhoto(blob); } catch (e) { UI.toast('The photo could not be saved. Is there enough space?'); return; } s.ph.push(id); if (Kit.top() === p) Kit.swap(); }}); }, 'd-npx': b => { const s = Kit.top().s; s.ph = s.ph.filter(x => x !== b.dataset.v); Kit.swap(); }, 'd-nview': b => { const i = b.dataset.v; Kit.push({id: 'd-nv', title: 'Photo', on: fill, html: () => '<div class="d-view">' + photo(i) + '</div>'}); },
    'd-nsave': () => { const s = Kit.top().s; if (!s.id) roll(); if (!guard()) return; UI.close(); const x = s.x.trim(); if (!x && !s.ph.length) { if (s.id) kill([s.id], 'Note deleted'); return; } edit(e => { if (s.id && e[s.id]) Object.assign(e[s.id], {x: x, ph: s.ph}); else e[Food.id('e')] = {y: 'n', x: x, ph: s.ph, t: stampNow(), o: Food.nextO(day)}; }, 'Note saved'); }, 'd-nkill': () => { const s = Kit.top().s; if (!guard()) return; UI.close(); kill([s.id], 'Note deleted'); }
  });
  function shut2(fn) { return () => { const s = amounting(); if (!guard()) return; UI.close(); fn(s); }; }

  // ------------------------------------------------------------ touch: swipe a row away, hold to select, swipe to another day
  let hold = 0, eat = false, sw = null, start0 = null;
  const rowOf = t => (t.closest ? t.closest('.d-row') : null), stopHold = () => { clearTimeout(hold); hold = 0; };
  document.addEventListener('pointerdown', e => {
    eat = false; const r = rowOf(e.target); if (!r || !live() || sel || e.pointerType === 'mouse' || !byId(r.dataset.id) || byId(r.dataset.id).y !== 'f') return;
    const x = e.clientX, y = e.clientY; stopHold(); start0 = [x, y]; hold = setTimeout(() => { hold = 0; if (sw && sw.on) return; sw = null; eat = true; Motion.buzz(15); select([r.dataset.id]); }, 450);
  });
  document.addEventListener('pointermove', e => { if (hold && start0 && Math.hypot(e.clientX - start0[0], e.clientY - start0[1]) > 8) stopHold(); }, {passive: true});
  ['pointerup', 'pointercancel'].forEach(x => document.addEventListener(x, stopHold, {passive: true})); document.addEventListener('scroll', stopHold, {passive: true, capture: true});
  document.addEventListener('click', e => { if (eat && rowOf(e.target)) { eat = false; e.stopPropagation(); e.preventDefault(); return; } const r = rowOf(e.target); if (r && !sel && live() && (e.ctrlKey || e.metaKey) && byId(r.dataset.id).y === 'f') { e.stopPropagation(); select([r.dataset.id]); } }, true);
  document.addEventListener('contextmenu', e => { const r = rowOf(e.target); if (!r || !live()) return; e.preventDefault(); if (fine() && !sel && byId(r.dataset.id).y === 'f') select([r.dataset.id]); });
  document.addEventListener('touchstart', e => { const r = rowOf(e.target); start0 = [e.touches[0].clientX, e.touches[0].clientY]; from0 = e.target; sw = r && live() && !sel && e.touches.length === 1 && !Food.day(day).ok ? {r: r, b: r.firstElementChild, x: start0[0], y: start0[1], dx: 0, on: false} : null; }, {passive: true, capture: true});
  let from0 = null;
  document.addEventListener('touchmove', e => { if (!sw) return; const x = e.touches[0].clientX - sw.x, y = e.touches[0].clientY - sw.y; if (!sw.on) { if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) { sw = null; return; } if (x > -10) return; sw.on = true; sw.r.classList.add('sw'); } sw.dx = Math.min(0, x + 10); sw.b.style.transform = 'translateX(' + sw.dx + 'px)'; const far = sw.dx < -110; if (far !== sw.far) { sw.far = far; sw.r.classList.toggle('far', far); if (far) Motion.buzz(6); } }, {passive: true});
  const lift = e => {
    const s = sw; sw = null; if (!s || !s.on) return; eat = true; setTimeout(() => { eat = false; }, 350); const id = s.r.dataset.id, x = byId(id);
    if (e.type === 'touchend' && s.dx < -110 && x) { s.b.style.transition = 'transform .16s ease-in'; s.b.style.transform = 'translateX(-100%)'; setTimeout(() => kill([id], (x.y === 'f' ? first(Food.nameOf(x.f)) : x.n) + ' deleted'), Motion.calm() ? 0 : 150); }
    else { s.b.style.transition = 'transform .2s var(--ease)'; s.b.style.transform = ''; setTimeout(() => { s.b.style.transition = ''; s.r.classList.remove('sw', 'far'); }, 210); }
  };
  document.addEventListener('touchend', lift, {passive: true}); document.addEventListener('touchcancel', lift, {passive: true});
  Motion.swipe($('view'), () => live() && !sel && !(from0 && from0.closest && from0.closest('.d-row, .d-chips, .d-week, .ch, .n-strip')), dir => FoodUI.go(Food.shift(day, dir)));
  // The week strip: a swipe goes a week further.
  Motion.swipe($('view'), () => live() && !sel && !!(from0 && from0.closest && from0.closest('.d-week')), dir => FoodUI.go(Food.shift(day, 7 * dir)));
  // Scrolling through the results puts the keyboard away.
  document.addEventListener('touchmove', e => { const a = document.activeElement; if (a && (a.id === 'd-q' || a.id === 'd-mq') && e.target.closest && e.target.closest('.d-list, .d-hits') && start0 && Math.abs(e.touches[0].clientY - start0[1]) > 24) a.blur(); }, {passive: true});

  // ------------------------------------------------------------ on a computer: dragging and keys
  let drag = null; const clearDrop = () => document.querySelectorAll('.d-drop, .d-into').forEach(x => x.classList.remove('d-drop', 'd-into'));
  document.addEventListener('dragstart', e => { const r = rowOf(e.target); if (!r || !live()) return; drag = r.dataset.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); r.classList.add('d-drag'); });
  document.addEventListener('dragover', e => { if (!drag) return; const g = e.target.closest('[data-g]'); clearDrop(); if (!g || !g.classList.contains('d-group')) return; e.preventDefault(); const r = rowOf(e.target); if (r) { const b = r.getBoundingClientRect(), n = e.clientY > b.top + b.height / 2 ? r.nextElementSibling : r; if (n) n.classList.add('d-drop'); else g.classList.add('d-into'); } else g.classList.add('d-into'); });
  document.addEventListener('drop', e => { if (!drag) return; const g = e.target.closest('.d-group[data-g]'), n = document.querySelector('.d-drop'), id = drag; drag = null; clearDrop(); document.querySelectorAll('.d-drag').forEach(x => x.classList.remove('d-drag')); if (!g) return; e.preventDefault(); if (n && n.dataset.id === id) return; const was = byId(id); place([id], g.dataset.g, n ? n.dataset.id : null, was && was.m !== g.dataset.g ? 'Moved to ' + groupName(g.dataset.g).toLowerCase() : 'Order changed'); });
  document.addEventListener('dragend', () => { drag = null; clearDrop(); document.querySelectorAll('.d-drag').forEach(x => x.classList.remove('d-drag')); });
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const t = e.target, typing = t.matches && t.matches('input, textarea, select'), s = adding();
    if (s) {
      if (e.key === 'Enter' && t.id === 'd-q') { e.preventDefault(); e.stopPropagation(); const b = document.querySelector('#sheet .d-hit'); if (b && s.done === s.q.trim() + s.tab || (b && !s.q.trim())) b.click(); }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const l = [...document.querySelectorAll('#sheet .d-hit')], i = l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1); if (t.id === 'd-q' && e.key === 'ArrowUp') return; e.preventDefault(); if (i < 0) $('d-q').focus(); else if (l[i]) { l[i].focus(); l[i].scrollIntoView({block: 'center'}); } } return;
    }
    if (typing || !live()) return;
    if (e.key === 'Escape' && sel) { sel = null; UI.draw(); } else if (e.key === 'a' || e.key === '/') { e.preventDefault(); FoodUI.add(); } else if (e.key === 'ArrowLeft') FoodUI.go(Food.shift(day, -1)); else if (e.key === 'ArrowRight') FoodUI.go(Food.shift(day, 1)); else if (e.key === 't') FoodUI.go(Food.today());
  }, true);
})();

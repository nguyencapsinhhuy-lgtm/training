'use strict';
// Fasting: a running clock, what has been, and a weekly plan that starts by itself.
(() => {
  const F = window.FoodUI = window.FoodUI || {}, {esc, acts} = UI, {ic} = Kit, H = 36e5;
  const GOALS = [[12, '12 h'], [14, '14 h'], [16, '16 h'], [18, '18 h'], [20, '20 h'], [24, '24 h'], [0, 'Open']], DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
  // From how many hours on, in general.
  const STAGES = [[0, 'Digesting', 'Your body runs on your last meal.'], [4, 'Between meals', 'Insulin goes down, and sugar stored in the liver takes over.'], [12, 'Switching', 'The store in the liver runs low, so more of your energy comes from fat.'], [18, 'Mostly fat', 'Fat covers most of your energy, and ketones slowly rise.'], [24, 'A long fast', 'Drink enough and stop when you feel unwell. Ask a doctor before you make a habit of this.']];
  const doc = () => Food.doc('fast'), p2 = x => String(x).padStart(2, '0');
  // One that begins and ends at the same moment is a planned fast you did not want: it only stays so that it does not start again.
  const list = () => Object.entries(doc().f).map(([i, x]) => Object.assign({id: i}, x)).filter(x => x.b !== x.a).sort((a, b) => b.a - a.a), done = () => list().filter(x => x.b), running = () => { let r = null; const f = doc().f; for (const i in f) if (!f[i].b && (!r || f[i].a > r.a)) r = Object.assign({id: i}, f[i]); return r; };
  const plan = () => Object.assign({on: false, days: [1, 2, 3, 4, 5], at: '20:00', h: 16}, doc().plan);
  const time = ms => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }, iso = ms => Core.isoOf(new Date(ms)), day = ms => Kit.dayName(iso(ms)), when = ms => (iso(ms) === Food.today() ? '' : day(ms) + ' ') + time(ms);
  const long = ms => { const m = Math.max(0, Math.floor(ms / 6e4)), h = Math.floor(m / 60); return (h ? h + ' h' : '') + (m % 60 || !h ? (h ? ' ' : '') + m % 60 + ' min' : ''); }, clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 3600) + ':' + p2(Math.floor(s / 60) % 60) + ':' + p2(s % 60); };
  const box = ms => iso(ms) + 'T' + time(ms), unbox = t => { const x = new Date(t).getTime(); return Number.isNaN(x) ? 0 : x; };
  const stage = h => { let i = 0; STAGES.forEach((s, k) => { if (h >= s[0]) i = k; }); return i; };
  const toGo = r => { if (!r.goal) return 'Since ' + when(r.a); const left = r.a + r.goal * H - Date.now(); return left > 0 ? long(left + 59999) + ' to go' : left > -6e4 ? 'Goal reached' : long(-left) + ' past your goal'; };
  const reached = x => (x.b - x.a) / H >= (x.goal || 12) - .02, part = r => (r.goal ? (Date.now() - r.a) / (r.goal * H) : Math.min(1, (Date.now() - r.a) / (24 * H)));

  // ------------------------------------------------------------ the clock: only the numbers move, the screen is not drawn again
  let shownStage = -1, lastMin = 0;
  function tick() {
    if (document.hidden) return; const now = Date.now(), min = Math.floor(now / 6e4); if (min !== lastMin) { lastMin = min; auto(); }
    const els = document.querySelectorAll('[data-h]'); if (!els.length) return; const r = running(); if (!r) return;
    els.forEach(e => { const k = e.dataset.h; if (k === 'ring') { const c = e.querySelector('.r1'); if (c) c.setAttribute('stroke-dashoffset', (parseFloat(c.getAttribute('stroke-dasharray')) * (1 - Math.min(1, part(r)))).toFixed(1)); return; } const t = k === 'clock' ? clock(now - r.a) : k === 'left' ? toGo(r) : long(now - r.a); if (e.textContent !== t) e.textContent = t; });
    const s = stage((now - r.a) / H), p = Kit.top(); if (p && p.id === 'h-fast') { if (shownStage >= 0 && s !== shownStage) Kit.swap(); shownStage = s; }
  }
  setInterval(tick, 1000); document.addEventListener('visibilitychange', () => { lastMin = 0; tick(); });

  // ------------------------------------------------------------ the plan: starts at its time as soon as the app is open
  // The newest moment the plan should have started, not longer than a day ago.
  function due(p) { for (const k of [0, -1]) { const d = Food.shift(Food.today(), k), a = unbox(d + 'T' + p.at); if (a && a <= Date.now() && Date.now() - a < 24 * H && p.days.includes(Core.dateOf(d).getDay())) return {a: a, d: d, id: 'w' + d.replace(/-/g, '') + p.at.replace(':', '')}; } return null; }
  const ate = x => [x.d, Food.shift(x.d, 1)].some(d => Food.entries(d).some(e => e.y === 'f' && e.t && unbox(d + 'T' + e.t) > x.a + 6e4 && (Food.vec(e.f)[0] || 0) * Food.grams(e) / 100 >= 5));
  function auto() {
    const p = plan(); if (!p.on || !UI.S || UI.panel || running()) return; const x = due(p); if (!x || doc().f[x.id] || list().some(q => q.b > x.a) || ate(x)) return;
    Kit.run(w => { w('fast').f[x.id] = {a: x.a, goal: p.h}; }); UI.toast('Your planned fast started at ' + time(x.a), false, {act: 'h-not', t: 'Not today'});
  }
  acts['h-not'] = () => { const r = running(); if (r && r.id.charAt(0) === 'w') Kit.run(w => { w('fast').f[r.id] = {a: r.a, b: r.a, goal: r.goal}; }, 'No fast today'); };

  // ------------------------------------------------------------ cards
  const start = '<button class="btn main" data-act="h-now">Start</button>';
  // For the diary: nothing until fasting is used.
  F.fastCard = () => {
    const r = running(), l = r ? null : done()[0]; if (!r && !plan().on && !(l && Date.now() - l.b < 21 * 24 * H)) return '';
    if (r) return '<section class="card h-card" data-k="fast"><button class="h-open" data-act="h-open" aria-label="Fasting"><span data-h="ring">' + Kit.ring(part(r), {size: 52, w: 6, fine: 1, in: ic('clock')}) + '</span><span class="h-t"><small>Fasting' + (r.goal ? ', ' + r.goal + ' h' : '') + '</small><b data-h="clock">' + clock(Date.now() - r.a) + '</b><small data-h="left">' + toGo(r) + '</small></span></button><button class="btn" data-act="h-stop">Stop</button></section>';
    const p = plan(), n = p.on && next(p); return '<section class="card h-card" data-k="fast"><button class="h-open" data-act="h-open" aria-label="Fasting"><span class="h-ico">' + ic('clock') + '</span><span class="h-t"><b class="h-n">Fasting</b><small>' + (n ? 'Next ' + n : l ? 'Last one ' + long(l.b - l.a) : 'Not started') + '</small></span></button>' + start + '</section>';
  };
  // For the part Body of Progress: always there.
  F.fastRow = () => F.fastCard() || '<section class="card h-card" data-k="fast"><button class="h-open" data-act="h-open" aria-label="Fasting"><span class="h-ico">' + ic('clock') + '</span><span class="h-t"><b class="h-n">Fasting</b><small>A clock, a weekly plan and your history</small></span></button>' + start + '</section>';
  function next(p) { for (let k = 0; k < 8; k++) { const d = Food.shift(Food.today(), k), a = unbox(d + 'T' + p.at); if (a > Date.now() && p.days.includes(Core.dateOf(d).getDay())) return (k ? Kit.dayName(d).toLowerCase().replace(/^(mon|tue|wed|thu|fri|sat|sun)/, c => c.charAt(0).toUpperCase() + c.slice(1, 3)).replace(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)$/, c => c.charAt(0).toUpperCase() + c.slice(1)) : 'today') + ' at ' + p.at; } return ''; }

  // ------------------------------------------------------------ the panel
  let goal = null, early = null, more = 10, per = '30', ed = null;
  const goalNow = () => { if (goal !== null) return goal; const l = list()[0]; return plan().on ? plan().h : l ? l.goal || 0 : 16; };
  F.fasting = () => { goal = null; early = null; more = 10; shownStage = -1; Kit.open({id: 'h-fast', title: 'Fasting', wide: true, html: panel}); };
  function panel() {
    const r = running(), l = done(), now = Date.now(), g = r ? r.goal || 0 : goalNow(), h = r ? (now - r.a) / H : 0, s = stage(h);
    let t = '<div class="h-top" data-k="top' + (r ? 1 : 0) + '">';
    if (r) t += '<span data-h="ring">' + Kit.ring(part(r), {size: 216, w: 14, fine: 1, in: '<small>Fasting for</small><b class="h-big" role="timer" aria-live="off" data-h="clock">' + clock(now - r.a) + '</b><small data-h="left">' + toGo(r) + '</small>'}) + '</span><div class="h-se"><button data-act="h-edit" data-v="' + r.id + '"><small>Started</small><b>' + when(r.a) + '</b><span>Change</span></button>' + (g ? '<div><small>Goal</small><b>' + when(r.a + g * H) + '</b><span>' + g + ' hours</span></div>' : '<div><small>Goal</small><b>Open</b><span>No end set</span></div>') + '</div>';
    else t += Kit.ring(0, {size: 216, w: 14, in: '<small>' + (g ? 'Goal' : 'No goal') + '</small><b class="h-big">' + (g ? g + ' h' : 'Open') + '</b><small>' + (g ? 'Until ' + when((early || now) + g * H).replace(/^Tomorrow/, 'tomorrow') : 'Stop when you like') + '</small>'});
    t += '</div>' + Kit.chips(GOALS, 'h-goal', g);
    if (r) t += '<div class="row"><button class="btn" data-act="h-stopat">Stopped earlier</button><button class="btn main" data-act="h-stop">Stop the fast</button></div>';
    else if (early !== null) t += '<label class="lab" for="h-from">Started at<input class="field" type="datetime-local" id="h-from" max="' + box(now) + '" value="' + box(early) + '"></label><p class="err" id="h-err" role="alert"></p><div class="row"><button class="btn" data-act="h-early">Cancel</button><button class="btn main" data-act="h-begin">Start from then</button></div>';
    else t += '<div class="row"><button class="btn" data-act="h-early">Started earlier</button><button class="btn main" data-act="h-now">Start now</button></div>';
    if (r) t += '<h3>What happens meanwhile</h3><ol class="h-stages">' + STAGES.map((x, i) => '<li class="' + (i < s ? 'was' : i === s ? 'is' : '') + '"' + (i === s ? ' aria-current="step"' : '') + '><i>' + (i < s ? ic('check') : '') + '</i><div><b>' + x[1] + '</b><small>' + (i ? 'After about ' + x[0] + ' h' : 'The first hours') + '</small>' + (i === s ? '<p>' + x[2] + '</p>' : '') + '</div></li>').join('') + '</ol><p class="b-fine">Averages. It depends on your last meal and how much you move.</p>';
    t += planHtml();
    if (l.length) {
      const m = l.slice(0, 30), avg = m.reduce((a, x) => a + x.b - x.a, 0) / m.length, from = per === '0' ? '' : Food.shift(Food.today(), -Number(per)), by = {}; l.forEach(x => { const d = iso(x.b); if (d >= from) by[d] = Math.max(by[d] || 0, Math.round((x.b - x.a) / H * 10) / 10); }); const st = streak(l);
      t += '<h3>Your fasts</h3><div class="b-three"><div>Average<b>' + long(avg) + '</b></div><div>In a row<b>' + st + (st === 1 ? ' day' : ' days') + '</b></div><div>Longest<b>' + long(Math.max(...l.map(x => x.b - x.a))) + '</b></div></div>' +
        (l.length > 1 ? Kit.chips([['30', '1 month'], ['90', '3 months'], ['0', 'All']], 'h-per', per) + Kit.chart([{n: 'Hours fasted', u: 'h', kind: 'bar', tone: 't0', p: Object.keys(by).sort().map(d => ({x: d, y: by[d]})), goal: g || undefined, gn: g ? 'Goal ' + g + ' h' : undefined}], {key: 'fast', empty: 'No fasts in this period.'}) : '') +
        '<div class="b-rows">' + l.slice(0, more).map(x => '<button class="b-row" data-k="' + x.id + '" data-act="h-edit" data-v="' + x.id + '"><span class="h-ok' + (x.goal && !reached(x) ? ' no' : '') + '">' + ic(x.goal && !reached(x) ? 'minus' : 'check') + '</span><span class="b-rn"><b>' + long(x.b - x.a) + (x.goal ? ' <span class="h-of">of ' + x.goal + ' h</span>' : '') + '</b><small>' + day(x.a) + ' ' + time(x.a) + ' to ' + (iso(x.a) === iso(x.b) ? '' : day(x.b).replace(/ \d.*$/, '') + ' ') + time(x.b) + (x.x ? ' · ' + esc(x.x) : '') + '</small></span>' + ic('edit', 'b-go') + '</button>').join('') + '</div>' + (l.length > more ? '<button class="btn wide" data-act="h-more">Show older</button>' : '');
    }
    return t + '<p class="b-fine h-last">Fasting is not for everyone. Ask a doctor first when you are pregnant, take medicine for diabetes, or have had an eating disorder.</p>';
  }
  function planHtml() {
    const p = plan(); return '<h3>Weekly plan</h3><label class="check h-on"><input type="checkbox" data-hplan' + (p.on ? ' checked' : '') + '><span><b>Start by itself</b><small>' + (p.on && next(p) ? 'Next ' + next(p) : 'At the same time on the days you choose, once you open the app') + '</small></span></label>' + (p.on ? '<div class="h-days" role="group" aria-label="Days">' + DAYS.map(d => '<button data-act="h-day" data-v="' + d[0] + '" aria-pressed="' + p.days.includes(d[0]) + '">' + d[1] + '</button>').join('') + '</div><label class="lab" for="h-at">Starts at<input class="field" type="time" id="h-at" value="' + p.at + '"></label><p class="lab h-lab">For</p>' + Kit.chips(GOALS.slice(0, 6), 'h-hours', p.h) : '');
  }
  // Days in a row with a fast that reached its goal. Days the plan leaves out do not break it.
  function streak(l) {
    const ok = {}, p = plan(); l.forEach(x => { if (reached(x)) ok[iso(x.b)] = 1; }); const free = d => { if (!p.on) return false; const from = p.at >= '12:00' || Number(p.at.slice(0, 2)) + p.h >= 24 ? Food.shift(d, -1) : d; return !p.days.includes(Core.dateOf(from).getDay()); };
    let n = 0, d = Food.today(); if (!ok[d]) d = Food.shift(d, -1); for (let k = 0; k < 1000; k++, d = Food.shift(d, -1)) { if (ok[d]) n++; else if (!free(d)) break; } return n;
  }
  // The plan changed: what should have started before this moment is left alone.
  function setPlan(x) { Kit.run(w => { const f = w('fast'); f.plan = Object.assign(plan(), x); const q = f.plan.on && due(f.plan); if (q && !f.f[q.id] && !running()) f.f[q.id] = {a: q.a, b: q.a, goal: f.plan.h}; }); Kit.swap(); }
  const redo = () => { if (Kit.top() && Kit.top().id === 'h-fast') Kit.swap(); };
  function begin(a, g) { const id = Food.id('h'); early = null; shownStage = -1; Kit.run(w => { w('fast').f[id] = {a: a, goal: g}; }, 'Fast started' + (Date.now() - a > 6e4 ? ' ' + (iso(a) === Food.today() ? '' : day(a).replace(/^Yesterday/, 'yesterday') + ' ') + 'at ' + time(a) : '')); redo(); Motion.buzz(10); }
  function stop(b) {
    const r = running(); if (!r) return; b = Math.max(r.a + 6e4, Math.min(b || Date.now(), Date.now())); shownStage = -1;
    if (b - r.a < 5 * 6e4) Kit.run(w => { delete w('fast').f[r.id]; if (r.id.charAt(0) === 'w') w('fast').f[r.id] = {a: r.a, b: r.a, goal: r.goal}; }, 'Fast cancelled'); else Kit.run(w => { w('fast').f[r.id].b = b; }, 'Fasted for ' + long(b - r.a)); redo(); Motion.buzz(10);
  }
  Object.assign(acts, {
    'h-open': () => F.fasting(), 'h-now': () => { if (!running()) begin(Date.now(), goalNow()); }, 'h-stop': () => stop(), 'h-more': () => { more += 30; Kit.swap(); }, 'h-per': b => { per = b.dataset.v; Kit.swap(); },
    'h-goal': b => { const g = Number(b.dataset.v), r = running(); if (r) { Kit.run(w => { w('fast').f[r.id].goal = g; }); } else goal = g; Kit.swap(); },
    'h-early': () => { const l = done()[0]; early = early === null ? Math.max(Date.now() - 2 * H, l ? l.b + 6e4 : 0) : null; Kit.swap(); },
    'h-begin': () => { const a = unbox(UI.$('h-from').value), bad = wrong(a, 0, ''); if (bad) { UI.$('h-err').textContent = bad; return; } begin(a, goalNow()); },
    'h-stopat': () => { const r = running(); if (r) edit(Object.assign({}, r, {b: Date.now(), stop: true})); }, 'h-edit': b => { const x = list().find(q => q.id === b.dataset.v); if (x) edit(x); },
    'h-day': b => { const v = Number(b.dataset.v), p = plan(), d = p.days.includes(v) ? p.days.filter(x => x !== v) : p.days.concat([v]); setPlan({days: d}); }, 'h-hours': b => setPlan({h: Number(b.dataset.v)}),
    'h-egoal': b => { ed.goal = Number(b.dataset.v); Kit.swap(); },
    'h-esave': () => { const bad = ed.a === ed.a0 && (ed.live || ed.b === ed.b0) ? '' : wrong(ed.a, ed.live ? 0 : ed.b, ed.id); if (bad) { ed.err = bad; return Kit.swap(); } if (!ed.live && ed.b - ed.a > 72 * H && !ed.sure) { ed.err = 'That is ' + long(ed.b - ed.a) + '. Is it right?'; ed.sure = 1; return Kit.swap(); } const e = ed; Kit.run(w => { const x = {a: e.a, goal: e.goal || 0}; if (!e.live) x.b = e.b; if (e.x.trim()) x.x = e.x.trim().slice(0, 300); w('fast').f[e.id] = x; }, 'Fast saved'); Kit.pop(); },
    'h-edel': () => { const e = ed; Kit.run(w => { const f = w('fast').f; if (e.id.charAt(0) === 'w') f[e.id] = {a: e.a0, b: e.a0, goal: e.goal || 0}; else delete f[e.id]; }, 'Fast removed'); Kit.pop(); }
  });
  // What is wrong with these times, in words. '' when nothing is.
  function wrong(a, b, id) { if (!a || (b !== 0 && !b)) return 'Fill in the day and the time.'; if (a > Date.now() || b > Date.now() + 6e4) return 'That is still to come.'; if (b && b - a < 6e4) return 'The end has to be after the start.'; const z = b || Date.now(), o = list().find(x => x.id !== id && a < (x.b || Date.now()) && z > x.a); return o ? 'That overlaps with the fast of ' + day(o.a) + ' ' + time(o.a) + '.' : ''; }
  function edit(x) {
    ed = {id: x.id, a: x.a, a0: x.a, b: x.b || 0, b0: x.stop ? -1 : x.b || 0, goal: x.goal || 0, x: x.x || '', live: !x.b, err: '', sure: 0}; const p = {id: 'h-edit', title: x.stop ? 'When did it end?' : x.b ? 'Change fast' : 'Running fast', html: () => '<label class="lab" for="h-ea">Start<input class="field" type="datetime-local" id="h-ea" max="' + box(Date.now()) + '" value="' + (ed.a ? box(ed.a) : '') + '"></label>' + (ed.live ? '' : '<label class="lab" for="h-eb">End<input class="field" type="datetime-local" id="h-eb" max="' + box(Date.now()) + '" value="' + (ed.b ? box(ed.b) : '') + '"></label><p class="b-live" id="h-elen">' + (ed.b > ed.a ? long(ed.b - ed.a) : '') + '</p>') + '<p class="lab h-lab">Goal</p>' + Kit.chips(GOALS, 'h-egoal', ed.goal) + Kit.box('h-ex', 'Note', ed.x, {hint: 'How it went, if you like'}) + '<p class="err" role="alert">' + esc(ed.err) + '</p><div class="row"><button class="btn bad" data-act="h-edel">Remove</button><button class="btn main" data-act="h-esave">' + (ed.sure ? 'Save anyway' : 'Save') + '</button></div>'}; if (Kit.depth) Kit.push(p); else Kit.open(p);
  }
  // The boxes have no seconds: a time that was not touched keeps its own.
  const same = (v, ms) => { const x = unbox(v); return ms > 0 && box(ms) === v ? ms : x; }, len = () => { const e = UI.$('h-elen'); if (e) e.textContent = ed.b > ed.a ? long(ed.b - ed.a) : ''; if (ed.err) { ed.err = ''; ed.sure = 0; Kit.swap(); } };
  Kit.typing('h-ea', v => { ed.a = same(v, ed.a0); len(); }); Kit.typing('h-eb', v => { ed.b = same(v, ed.b0); len(); }); Kit.typing('h-ex', v => { ed.x = v; }); Kit.typing('h-from', v => { const x = unbox(v); if (x) { early = x; UI.$('h-err').textContent = ''; } });
  document.addEventListener('change', e => { if (e.target.matches('[data-hplan]')) setPlan({on: e.target.checked}); else if (e.target.id === 'h-at' && e.target.value) setPlan({at: e.target.value}); });

  // ------------------------------------------------------------ food was added: the question comes once per fast, after your own panel is closed
  let asked = '', wait = 0;
  F.fastAsk = o => {
    o = o || {}; const r = running(); if (!r || asked === r.id || (o.day && o.day !== Food.today()) || (o.kcal !== undefined && !(o.kcal >= 5))) return false; asked = r.id;
    const at = Math.min(Date.now(), Math.max(r.a + 6e4, (o.t && unbox(Food.today() + 'T' + o.t)) || Date.now())); clearInterval(wait);
    wait = setInterval(() => { const q = running(); if (!q || q.id !== r.id) { clearInterval(wait); return; } if (UI.panel) return; clearInterval(wait); Kit.open({id: 'h-ask', title: 'Stop your fast?', at: at, html: () => '<p class="sub">You added food after fasting for ' + long(at - q.a) + '.</p><div class="row"><button class="btn" data-act="close">Keep going</button><button class="btn main" data-act="h-askyes">Stop at ' + time(at) + '</button></div>'}); }, 350); return true;
  };
  acts['h-askyes'] = () => { const at = Kit.top().at; UI.close(); stop(at); };
})();

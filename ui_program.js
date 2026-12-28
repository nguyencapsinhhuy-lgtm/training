'use strict';
// The program screen: the days of your week, your exercises and progressions, making a program step by step, and your equipment (shown in Settings).
(() => {
  const {$, esc, n2, show, close, toast, list, acts, draw} = UI;
  // D: the program you are making (the steps further down). Otherwise the one you train with, or the one you are only looking at.
  let D = null;
  const S = () => (D ? D.st : Programs.lookS() || UI.S), C = () => (D ? D.C : (Programs.lookC() || UI).C), lo = s => str_(s).toLowerCase();
  function change(fn, said) {
    if (!D) return Programs.change(fn, said);
    const was = clone_(D.st), r = fn(); if (!r.ok) { D.st = was; toast(r.msg); } D.C = Core.compute(D.st, Core.dayOf(D.st)); return r;
  }
  let part = 'days', find = null;
  const many = (n, a, b) => n + ' ' + (n === 1 ? a : b || a + 's'), svg = p => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + p + '"/></svg>';
  const DOWN = svg('M6 9l6 6 6-6'), GRIP = svg('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01');
  const bar = p => '<svg class="p-bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect class="pl" width="100" height="4"/><rect class="dn" width="' + (100 * Math.max(0, Math.min(1, p))).toFixed(1) + '" height="4"/></svg>';

  // ------------------------------------------------------------ forms
  // fields: {id, label, type: text|num|int|date|select|check|html, value, options: [[value, text]], help, hide, more: folded away under More}
  function field(x) {
    const id = 'f-' + x.id, help = x.help ? '<small class="help" id="h-' + x.id + '">' + esc(x.help) + '</small>' : '';
    if (x.type === 'html') return x.html;
    if (x.type === 'check') return '<label class="check"><input type="checkbox" id="' + id + '"' + (x.value ? ' checked' : '') + '><span>' + esc(x.label) + help + '</span></label>';
    const v = x.value === null || x.value === undefined ? '' : x.value;
    const el = x.type === 'select' ? '<select class="field" id="' + id + '">' + x.options.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>'
      : '<input class="field" id="' + id + '" autocomplete="off"' + (x.type === 'date' ? ' type="date"' : x.type === 'num' ? ' inputmode="decimal"' : x.type === 'int' ? ' inputmode="numeric"' : ' maxlength="200"') + ' value="' + esc(v) + '">';
    return '<label class="lab" id="w-' + x.id + '"' + (x.hide ? ' hidden' : '') + '><span class="lt">' + esc(x.label) + '</span>' + el + help + '</label>';
  }
  const fields = l => { const m = l.filter(x => x.more); return '<div class="form">' + l.filter(x => !x.more).map(field).join('') + (m.length ? '<details class="more"><summary>More' + '<small>' + esc(l.moreText || '') + '</small></summary><div>' + m.map(field).join('') + '</div></details>' : '') + '</div>'; };
  function form(title, sub, fs, buttons, p) {
    p = p || {};
    show('<h2 id="sheet-title">' + esc(title) + '</h2>' + (sub ? '<p class="sub">' + esc(sub) + '</p>' : '') + fields(fs) + (p.mine ? '' : '<p class="explain" id="explain"></p>') + '<div class="p-foot"><p class="err" id="err" role="alert"></p>' + (p.mine ? '<p class="p-will" id="will"></p>' : '') + '<div class="row">' +
      buttons.map(b => '<button class="btn' + (b.main ? ' main' : '') + (b.bad ? ' bad' : '') + '" data-act="' + b.act + '">' + esc(b.t) + '</button>').join('') + '</div></div>', Object.assign({kind: 'form'}, p));
  }
  const val = id => $('f-' + id).value.trim();
  // A number, null when empty, NaN when it is not a number.
  const num = id => { const t = val(id).replace(',', '.'); return t === '' ? null : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
  const err = m => { $('err').textContent = m; const d = document.querySelector('#sheet .more'); if (d && /step|equipment|stage|training max|weeks|first day/i.test(m)) d.open = true; };
  // Try a change; a refusal is shown in the form, which stays open.
  function attempt(fn, said) {
    const test = fn(clone_(S()));
    if (!test.ok) { err(test.msg); return false; }
    close(); change(() => fn(S()), said);
    return true;
  }

  // ------------------------------------------------------------ in words
  const nm = id => Core.liftOf(S(), id).name, dn = d => Core.dayName(S(), d), st = t => Core.setsT(t), styleL = L => (L.style === ADAPT ? 'Adaptive' : L.style);
  const slotIn = (d, id) => { const w = Core.plainWeek(S(), C()), x = w && w.days.find(q => q.d === d); return x && x.slots.find(s => s.id === id); };
  // Its sets, short: 3×8–12, or how many when they are not all the same.
  function setsS(id, d) {
    const L = C().cfg.byId[id], p = partsOf(L.engine, L.schemeText); if (p) return st(L.schemeText);
    const s = slotIn(d || Core.daysOf(S(), id)[0], id), l = s ? s.p.sets.filter(x => !x.supp) : []; if (!l.length) return 'Sets';
    return l.every(x => x.reps === l[0].reps) ? l.length + '×' + l[0].reps + (l[l.length - 1].amrap ? '+' : '') : l.length + ' sets';
  }
  const label = id => { const l = Core.liftOf(S(), id); return l.label || ''; };
  const kgNow = id => { const L = id && C().cfg.byId[id], s = L && C().sim.states[id], w = s && s[WF[L.engine]]; return isNum_(w) && w > 0 ? w : null; };

  // ------------------------------------------------------------ the screen
  UI.program = () => {
    const keep = D; D = null; try {
      const s = S(), c = C(), away = !!Programs.look, over = c.meta[c.meta.length - 1].finished, from = !away && s.try && s.try.of !== Programs.me() && !Programs.gone(s.try.of) && Programs.get(s.try.of), n = Programs.days(s);
      hear(part === 'days'); ahead();
      return '<div class="page p-page">' + (away ? '<div class="p-look"><p>You are looking at this program. You still train with <b>' + esc(UI.S.name) + '</b>.</p><div class="row"><button class="btn" data-act="p-done">Done</button><button class="btn main" data-act="p-go" data-v="' + esc(Programs.look) + '">Train with it</button></div></div>' : '') +
        '<div class="p-top" data-k="p-top"><h1><button class="p-nm" data-act="p-list" aria-label="' + esc(s.name) + '. My programs"><span>' + esc(s.name) + '</span>' + DOWN + '</button></h1><button class="menu" data-act="p-menu" aria-label="Name, dates, next bloc, copy and more">⋯</button><p>' + ((s.setup.bloc || 1) > 1 ? 'Bloc ' + s.setup.bloc + ' · ' : '') + esc(Programs.where(s, c)) + ' · ' + many(n, 'day') + ' a week</p>' + bar(over ? 1 : c.current / c.cfg.weeks) + '</div>' +
        (over && !away ? '<button class="btn main wide" data-act="nextform">Start the next bloc</button>' : '') + (from ? '<button class="btn wide" data-act="p-go" data-v="' + esc(s.try.of) + '">Go back to ' + esc(from.S.name) + '</button>' : '') + (away ? '' : Programs.offerHtml()) +
        '<div class="seg p-seg" role="group" aria-label="Parts of the program">' + [['days', 'Days'], ['lifts', 'Exercises'], ['rules', 'Progressions']].map(x => '<button data-act="part" data-v="' + x[0] + '" aria-pressed="' + (part === x[0]) + '">' + x[1] + '</button>').join('') + '</div>' + (part === 'days' ? days() : part === 'lifts' ? lifts() : rules()) + '</div>';
    } finally { D = keep; }
  };
  function menu() {
    const i = Programs.look || Programs.me(), away = !!Programs.look, s = S();
    Kit.open({id: 'p-menu', title: s.name, html: () => list([{act: 'blocform', t: 'Name, length and dates', s: C().cfg.weeks + ' weeks, from ' + fmt_(C().meta[0].start || new Date(), 'EEE d MMM')}, ...(away ? [] : [{act: 'nextform', t: 'Start the next bloc', s: 'Your weights carry on'}]),
      ...(s.sample ? [{act: 'newprogram', t: 'Make a program of your own'}] : [{act: 'p-try', v: i, t: 'Try changes on a copy', s: 'This one stays as it is'}, {act: 'p-copy', v: i, t: 'Copy'}, {act: 'p-file', v: i, t: 'Save to a file'}, {act: 'newprogram', t: 'New program'}, {act: 'p-list', t: 'My programs', s: many(Programs.count, 'program')}])])});
  }

  // ---- which days are open. Kept on this device.
  let open0 = null; const pid = () => Programs.look || Programs.me(), folds = () => { if (!open0) try { open0 = JSON.parse(localStorage.getItem('p-open') || '{}'); } catch (e) { open0 = {}; } return open0; };
  const on = g => g.on || g.cardio, shownDays = () => S().setup.grid.map((g, i) => (on(g) ? i + 1 : 0)).filter(Boolean);
  function openOnes() { const o = folds()[pid()], l = shownDays(); return o || (l.length < 3 || innerWidth >= 1000 ? l : l.slice(0, 1)); }
  const setOpen = l => { const o = folds(); o[pid()] = l; try { localStorage.setItem('p-open', JSON.stringify(o)); } catch (e) { /* not kept */ } };
  const isOpen = v => openOnes().includes(v);
  function fold(v, on2) {
    const o = openOnes(), is = o.includes(v), to = on2 === undefined ? !is : on2; if (to === is) return;
    const el = document.querySelector('[data-f="' + v + '"]'), ul = el && el.querySelector('.p-in'), done = () => { setOpen(to ? openOnes().concat([v]) : openOnes().filter(x => x !== v)); draw(); };
    if (!to && ul && ul.animate && !Motion.calm()) { el.classList.add('p-shut'); ul.animate([{height: ul.offsetHeight + 'px', opacity: 1}, {height: '0px', opacity: 0}], {duration: 150, easing: 'ease-out'}).onfinish = done; return; }
    done(); const z = to && document.querySelector('[data-f="' + v + '"] .p-in'); if (z && z.animate && !Motion.calm()) z.animate([{height: '0px', opacity: 0}, {height: z.offsetHeight + 'px', opacity: 1}], {duration: 190, easing: 'cubic-bezier(.2,.8,.2,1)'});
  }
  const foldHead = (v, t, sub, side) => '<header class="p-fh"><div><h2><button data-act="fold" data-v="' + v + '" aria-expanded="' + isOpen(v) + '">' + esc(t) + '</button></h2><p class="how">' + esc(sub) + '</p></div><i class="p-chev" aria-hidden="true">' + DOWN + '</i>' + (side || '') + '</header>';

  function days() {
    const s = S(), u = s.setup, by = C().cfg.byId, l = shownDays(), w = Core.plainWeek(s, C());
    if (!l.length) return '<section class="card empty"><h2>No training days yet</h2><p>Add your first day, then put exercises on it.</p><button class="btn main wide" data-act="addday">Add a training day</button></section>';
    const info = {}; l.forEach(d => { const ids = u.grid[d - 1].on ? Core.dayOrder(s, C(), d) : [], m = {}; let n = 0; ids.forEach(id => { const k = Core.plannedSets(s, C(), d, id), x = History.musclesOf(s, id)[0]; n += k; if (x) m[x] = (m[x] || 0) + k; }); const x = w && w.days.find(q => q.d === d), sl = x ? x.slots.filter(q => ids.includes(q.id)) : [];
      info[d] = {ids: ids, n: n, m: Object.keys(m).sort((a, b) => m[b] - m[a]).slice(0, 3), min: sl.length ? Coach.minutes(s, sl, q => q.p.sets.length, () => 0, q => (u.grid[d - 1].pairs || []).some(p => p.includes(q.id))) : 0}; });
    const all = l.every(isOpen);
    return '<div class="p-week" role="group" aria-label="Your week">' + l.map(d => '<button data-act="jump" data-v="' + d + '"><b>' + esc(dn(d)) + '</b><small>' + (u.grid[d - 1].on ? many(info[d].n, 'set') : 'Cardio') + '</small></button>').join('') + '</div>' + balance() +
      (l.length > 1 ? '<div class="p-tools"><span>Hold and drag an exercise to move it</span><button class="link" data-act="foldall" data-v="' + (all ? '' : 1) + '">' + (all ? 'Fold all' : 'Open all') + '</button></div>' : '') +
      '<div class="p-days">' + l.map(d => {
        const g = u.grid[d - 1], x = info[d], open = isOpen(d), sub = g.on ? [x.m.map((q, i) => (i ? q.toLowerCase() : q)).join(', '), many(x.n, 'set'), x.min ? 'about ' + x.min + ' min' : '', g.cardio ? 'cardio' : ''].filter(Boolean).join(' · ') : 'Cardio only';
        return '<section class="card p-day" data-k="pd' + d + '" data-day="' + d + '" data-f="' + d + '">' + foldHead(d, dn(d), sub, '<button class="menu" data-act="dayform" data-v="' + d + '" aria-label="Change ' + esc(dn(d)) + '">⋯</button>') +
          (!open ? (x.ids.length ? '<p class="p-peek">' + x.ids.map(id => esc(by[id].name)).join(', ') + '</p>' : '') : g.on ? '<div class="p-in"><ul class="rows p-ex">' + x.ids.map(id => {
            const L = by[id], p = (g.pairs || []).find(q => q.includes(id)), o = p && p.find(q => q !== id), t = esc(L.name);
            return '<li data-k="e' + id + '" data-id="' + id + '"><button class="grow" data-act="liftform" data-v="' + id + '" data-d="' + d + '"><b>' + t + (label(id) ? ' <i>' + esc(label(id)) + '</i>' : '') + '</b><small>' + esc(styleL(L)) + (o && by[o] ? ' · superset with ' + esc(by[o].name) : '') + '</small></button>' +
              '<button class="p-sr" data-act="p-sets" data-d="' + d + '" data-v="' + id + '" aria-label="' + t + ': ' + esc(setsS(id, d)) + '. Change sets and reps">' + esc(setsS(id, d)) + '</button><button class="p-h" data-act="dayitem" data-d="' + d + '" data-v="' + id + '" aria-label="Move ' + t + ' and more">' + GRIP + '</button></li>';
          }).join('') + '</ul><button class="btn dash wide" data-act="picker" data-d="' + d + '">Add exercises</button></div>' : '') + '</section>';
      }).join('') + '</div>' + (u.grid.some(g => !on(g)) ? '<button class="btn dash wide" data-act="addday">Add a training day</button>' : '') + '<p class="foot">Changes count from this week on. Finished weeks and logged sets stay as they are.</p>';
  }
  // Sets per muscle in a week, so that the effect of a change is visible at once.
  const LOW = 8, HIGH = 20, word = n => (!n ? 'none' : n < LOW ? 'low' : n > HIGH ? 'high' : '');
  function balance() {
    const w = Core.weekMuscles(S(), C()), top = Math.max(HIGH, ...Object.values(w)), pickW = k => Lib.MUSCLES.filter(m => word(w[m]) === k).map(m => m.toLowerCase()), low = pickW('none').concat(pickW('low')), hi = pickW('high'), cut = l => l.slice(0, 3).join(', ') + (l.length > 3 ? ' and ' + (l.length - 3) + ' more' : '');
    const say = (low.length ? 'Few or none: ' + cut(low) + '. ' : '') + (hi.length ? 'A lot: ' + cut(hi) + '.' : '') || 'Every muscle gets a fair share.';
    return '<section class="card p-bal" data-k="bal" data-f="bal">' + foldHead('bal', 'Sets per muscle', say) + (isOpen('bal') ? '<div class="p-in"><div class="bars">' + Lib.MUSCLES.map(m => '<div><span>' + m + '</span><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="pl" width="100" height="10"/><rect class="dn" width="' + (w[m] / top * 100).toFixed(1) + '" height="10"/></svg><b>' + n2(w[m]) + (word(w[m]) && w[m] ? ' ' + word(w[m]) : '') + '</b></div>').join('') +
      '</div><p class="help">In a normal week. A second muscle counts half. ' + LOW + ' to ' + HIGH + ' sets a week suits most people.</p></div>' : '') + '</section>';
  }

  // ------------------------------------------------------------ all your exercises
  let q = {t: '', m: ''};
  const abc = new Intl.Collator('en', {sensitivity: 'base', numeric: true}).compare;
  const plain = t => str_(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), hit = (words, t) => { const x = plain(t); return words.every(w => x.includes(w)); }, wordsOf = t => plain(t).split(/\s+/).filter(Boolean);
  const chips = (l, cur, act, name) => '<div class="chips p-chips" role="group" aria-label="' + name + '">' + l.map(x => '<button data-act="' + act + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (cur === x[0]) + '">' + esc(x[1]) + '</button>').join('') + '</div>';
  // Rows under headers that stay in sight. groups: [[title, [html]]]
  const grouped = l => l.filter(g => g[1].length).map(g => '<section class="p-g"><h3><span>' + esc(g[0]) + '</span><em>' + g[1].length + '</em></h3><ul class="rows">' + g[1].join('') + '</ul></section>').join('');
  UI.grouped = grouped; UI.chips = chips; UI.hit = (t, x) => hit(wordsOf(t), x);
  function liftRows() {
    const s = S(), by = UI.S.prefs.exBy || 'muscle', words = wordsOf(q.t), rows = C().cfg.lifts.map(L => ({L: L, m: History.musclesOf(s, L.id), d: Core.daysOf(s, L.id)})).filter(x => (!q.m || (q.m === '-' ? !x.d.length : x.m.includes(q.m))) && hit(words, x.L.name + ' ' + label(x.L.id) + ' ' + x.m.join(' ') + ' ' + x.L.style + ' ' + x.d.map(dn).join(' '))).sort((a, b) => abc(a.L.name, b.L.name) || (a.d[0] || 9) - (b.d[0] || 9));
    if (!rows.length) return '<p class="sub p-none">' + (C().cfg.lifts.length ? 'Nothing here matches.' : 'No exercises yet.') + '</p>';
    const li = x => '<li><button class="grow" data-act="liftform" data-v="' + x.L.id + '"><b>' + esc(x.L.name) + (label(x.L.id) ? ' <i>' + esc(label(x.L.id)) + '</i>' : '') + '</b><small>' + esc(styleL(x.L)) + ' · ' + (x.d.length ? x.d.map(d => esc(dn(d))).join(', ') : '<strong>on no day</strong>') + '</small></button><button class="p-sr" data-act="p-sets" data-v="' + x.L.id + '" aria-label="' + esc(x.L.name) + ': ' + esc(setsS(x.L.id)) + '. Change sets and reps">' + esc(setsS(x.L.id)) + '</button></li>';
    if (by === 'az') { const o = {}; rows.forEach(x => { const k = x.L.name.charAt(0).toUpperCase(); (o[k] = o[k] || []).push(li(x)); }); return grouped(Object.entries(o)); }
    if (by === 'day') return grouped(shownDays().map(d => [dn(d), Core.dayOrder(s, C(), d).map(id => rows.find(x => x.L.id === id)).filter(Boolean).map(li)]).concat([['On no day', rows.filter(x => !x.d.length).map(li)]]));
    return grouped(Lib.MUSCLES.map(m => [m, rows.filter(x => x.m[0] === m).map(li)]).concat([['No muscle filled in', rows.filter(x => !Lib.MUSCLES.includes(x.m[0])).map(li)]]));
  }
  function lifts() {
    const s = S(), ls = C().cfg.lifts, has = Lib.MUSCLES.filter(m => ls.some(L => History.musclesOf(s, L.id).includes(m))), off = ls.some(L => !Core.daysOf(s, L.id).length); if (q.m && (q.m === '-' ? !off : !has.includes(q.m))) q.m = '';
    return '<section class="card p-ls"><div class="p-find"><input class="field" id="p-q" type="search" placeholder="Search your exercises" aria-label="Search your exercises" autocomplete="off" maxlength="60" value="' + esc(q.t) + '"></div>' + chips([['', 'All ' + ls.length]].concat(off ? [['-', 'On no day']] : [], has.map(m => [m, m])), q.m, 'p-m', 'Only this muscle') +
      '<div class="p-by" role="group" aria-label="Group by"><span>Group by</span>' + [['muscle', 'Muscle'], ['day', 'Day'], ['az', 'A to Z']].map(x => '<button data-act="p-by" data-v="' + x[0] + '" aria-pressed="' + ((UI.S.prefs.exBy || 'muscle') === x[0]) + '">' + x[1] + '</button>').join('') + '</div><div id="p-rows">' + liftRows() + '</div></section><button class="btn dash wide" data-act="picker" data-d="0">Add an exercise</button>';
  }

  // ------------------------------------------------------------ progressions
  const PURPOSE = [['Simple', 'Easy to follow, for any exercise', ['adapt', 'linear', 'fixed']], ['For strength', 'Heavy sets on your big lifts', ['stages', 'wave531', 'nsuns', 'smolov', 'block', 'texas', 'madcow', 'hlm']], ['For muscle', 'More reps first, then more weight', ['double', 'triple', 'pyramid', 'amrap']], ['By feel', 'You say how hard a set was', ['rpe', 'rpedouble']]];
  const rowOf = s => ({name: s[0], engine: s[1], scheme: s[2], opt: s[3], desc: s[4]});
  // Worked out once, and a little ahead of time, while nothing else happens.
  const known = {}; let early = false;
  const exampleOf = (f, inc, kg) => { const k = JSON.stringify([f.name, f.engine, f.scheme, f.opt, inc, kg]); if (!(k in known)) known[k] = Core.example(f, inc, kg); return known[k]; };
  function ahead() { if (early) return; early = true; const l = S().setup.styles.map(rowOf), go = window.requestIdleCallback || (f => setTimeout(f, 40)), step = () => { const f = l.shift(); if (!f) return; exampleOf(f); go(step); }; setTimeout(() => go(step), 500); }
  const example = (f, inc, kg) => { const x = exampleOf(f, inc, kg); return !x || !x.now ? '' : x.next ? 'Done ' + x.now + (x.n > 1 ? ', ' + x.n + ' times' : '') + '? Next: ' + x.next + '.' : 'Always ' + x.now + ', until you change it.'; };
  const usersOf = name => C().cfg.lifts.filter(L => lo(L.style) === lo(name));
  const someOf = l => { const n = [...new Set(l)]; return n.length > 5 ? n.slice(0, 4).join(', ') + ' and ' + (n.length - 4) + ' more' : n.join(', '); };
  function rules() {
    const u = S().setup, used = u.styles.map((s, i) => [s, i, usersOf(s[0])]), row = x => ({act: 'styleform', v: x[1], t: x[0][0], s: x[0][4] + ' ' + example(rowOf(x[0]))}), p = u.programs.find(x => lo(x[0]) === lo(u.program));
    return '<section class="card"><h2>In use</h2>' + (used.some(x => x[2].length) ? list(used.filter(x => x[2].length).map(x => ({act: 'styleform', v: x[1], t: x[0][0], s: someOf(x[2].map(L => L.name)) + '. ' + example(rowOf(x[0]))}))) : '<p>None yet. Add exercises first.</p>') + '</section>' +
      '<section class="card"><h2>For the whole program</h2><p>Exercises without a choice of their own follow <b>' + esc(u.program) + '</b>.' + (p && p[4] ? ' ' + esc(p[4]) : '') + '</p><button class="btn wide" data-act="p-sets-all">Choose another</button></section>' +
      PURPOSE.map(g => { const l = used.filter(x => g[2].includes(x[0][1]) && !x[2].length); return l.length ? '<section class="card"><h2>' + g[0] + '</h2><p>' + g[1] + '</p>' + list(l.map(row)) + '</section>' : ''; }).join('') + '<button class="btn dash wide" data-act="styleform" data-v="new">Make your own progression</button>';
  }
  const programList = () => Kit.open({id: 'p-all', title: 'For the whole program', html: () => { const u = S().setup; return '<p class="sub">Tap one to see it, change it or switch to it.</p>' + list(u.programs.map((p, i) => ({act: 'programform', v: i, t: p[0], s: lo(p[0]) === lo(u.program) ? 'You are on this one' : p[4], on: lo(p[0]) === lo(u.program)}))) + '<button class="btn dash wide" data-act="programform" data-v="new">Make your own set</button>'; }});

  // ------------------------------------------------------------ equipment, for the Settings screen
  // What your exercises use comes first; the rest opens with a tap.
  let gearAll = false;
  UI.gearHtml = () => {
    const used = new Set([].concat(...[UI.S].concat(Programs.list.map(i => Programs.get(i).S)).map(s => s.setup.lifts.map(l => lo(l.equip))))), l = UI.S.setup.equip.map((e, i) => { const b = Core.barOf(UI.S, {equip: e[0]}); return {act: 'gearform', v: i, t: e[0], u: used.has(lo(e[0])), s: e[1] ? 'Goes up by ' + n2(e[1]) + ' kg' + (b ? ' · bar ' + n2(b) + ' kg' : '') : 'No weight'}; }), some = l.filter(x => x.u), rest = l.filter(x => !x.u), split = some.length && rest.length;
    return list(split ? some : l) + (split ? '<button class="p-pick p-rest" data-act="gearall" aria-expanded="' + gearAll + '"><span><b>Not in use</b><small>' + rest.length + ' more, ready-made or your own</small></span>' + DOWN + '</button>' + (gearAll ? list(rest) : '') : '') + '<button class="btn dash wide" data-act="gearform" data-v="new">New equipment</button>';
  };

  // ------------------------------------------------------------ the bloc, the next bloc, a new program
  function blocForm() {
    const u = S().setup;
    form('Change this bloc', '', [
      {id: 'name', label: 'Name', type: 'text', value: S().name},
      {id: 'program', label: 'Progressions', type: 'select', value: u.program, options: u.programs.map(p => [p[0], p[0]]), help: 'Exercises that follow the program change with it. One with its own progression keeps it. A new progression starts without a weight until you log.'},
      {id: 'weeks', label: 'Weeks', type: 'int', value: u.weeks}, {id: 'first', label: 'First day', type: 'date', value: Core.realFirst(S()), help: 'Week 1 runs to the Sunday after it.'},
      {id: 'lock', label: 'Lock finished weeks', type: 'check', value: u.lock !== false, help: 'You can still unlock one to correct a set.'}],
    [{act: 'close', t: 'Cancel'}, {act: 'blocsave', t: 'Save', main: true}]);
  }
  const nextMonday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + (8 - (x.getDay() || 7)) % 7); return x; };
  function nextForm() {
    const last = C().meta[C().meta.length - 1], after = new Date(last.end.getFullYear(), last.end.getMonth(), last.end.getDate() + 1), now = new Date();
    form('Start bloc ' + ((S().setup.bloc || 1) + 1), last.finished ? 'Your weights carry on where they are now. This bloc moves to your history.' : 'This bloc is not over yet. It stops at what you logged so far, and your weights carry on from there.', [
      {id: 'first', label: 'First day', type: 'date', value: Core.isoOf(last.finished ? (after >= now ? after : nextMonday(now)) : nextMonday(now))}, {id: 'weeks', label: 'Weeks', type: 'int', value: S().setup.weeks}],
    [{act: 'close', t: 'Not yet'}, {act: 'nextsave', t: 'Start the bloc', main: true}]);
  }
  // ------------------------------------------------------------ a new program, step by step. D holds it until you tap Make it; nothing is stored before that.
  const STEPS = ['days', 'exercises', 'progression', 'Check it, and change what you like'];
  function newProgram() {
    const mine = Programs.real() ? [Programs.me()].concat(Programs.list) : [];
    Kit.open({id: 'new', title: 'New program', wide: true, html: () => '<button class="btn main wide" data-act="nw-own">Build it in three steps</button><h3>Or start from a ready-made week</h3>' + list(Lib.TEMPLATES.filter(t => t.id !== 'none').map(t => ({act: 'template', v: t.id, t: t.name, s: t.sub}))) +
      (mine.length ? '<h3>Or from one of yours</h3>' + list(mine.map(i => ({act: 'nw-mine', v: i, t: Programs.get(i).S.name, s: Programs.sum(i)[0] + '. The copy goes on from there'}))) : '') + '<button class="btn plain wide" data-act="pickfile">Open one from a file</button>'});
  }
  function begin(st, step, x) { const d = Object.assign({st: st, C: null, step: step, go: true, each: false}, x); st.prefs = st.prefs || UI.S.prefs; Kit.open({id: 'nw', title: 'New program', wide: true, html: wizard, off: () => { D = null; }}); D = d; D.C = Core.compute(st, Core.dayOf(st)); Kit.swap(); }
  const fromT = t => Core.fromTemplate(t, {name: Programs.real() ? Programs.unused(t.id === 'none' ? 'My program' : t.name) : t.id === 'none' ? 'My program' : t.name, program: t.program, weeks: 8, first: Core.isoOf(new Date())}, Programs.real() ? UI.S : null);
  function wizard() {
    if (!D) return ''; const s = D.st, u = s.setup, l = shownDays(), i = D.step, by = D.C.cfg.byId; let h = '<div class="p-steps"><p class="sub">' + (i < 3 ? 'Step ' + (i + 1) + ' of 3: ' + STEPS[i] : STEPS[i]) + '</p>' + bar((i + 1) / 4) + '</div>';
    const foot = (a, b) => '<div class="p-foot"><p class="err" id="err" role="alert"></p><div class="row">' + (a ? '<button class="btn" data-act="nw-step" data-v="' + (i - 1) + '">Back</button>' : '<button class="btn" data-act="newprogram">Back</button>') + b + '</div></div>', next = '<button class="btn main" data-act="nw-step" data-v="' + (i + 1) + '">Next</button>';
    if (i === 0) h += '<h3>How many days a week do you train?</h3><div class="p-num" role="group" aria-label="Days a week">' + [1, 2, 3, 4, 5, 6, 7].map(n => '<button data-act="nw-days" data-v="' + n + '" aria-pressed="' + (l.length === n) + '">' + n + '</button>').join('') + '</div>' + (l.length ? '<h3>Give them a name, if you like</h3><div class="form">' + l.map((d, k) => '<label class="p-dayn"><span>Day ' + (k + 1) + '</span><input class="field" data-day="' + d + '" id="nw-n' + d + '" maxlength="30" autocomplete="off" placeholder="' + ['Such as Upper', 'Such as Lower'][k % 2] + '" value="' + esc(u.grid[d - 1].name || '') + '"></label>').join('') + '</div>' : '') + foot(false, next);
    if (i === 1) h += l.map(d => { const ids = Core.dayOrder(s, D.C, d); return '<section class="p-wd" data-k="wd' + d + '"><h3>' + esc(dn(d)) + '</h3>' + (ids.length ? '<ul class="rows">' + ids.map(id => '<li data-k="' + id + '"><span class="grow mid"><b>' + esc(by[id].name) + '</b></span><button class="p-sr" data-act="p-sets" data-d="' + d + '" data-v="' + id + '" aria-label="' + esc(by[id].name) + ': ' + esc(setsS(id, d)) + '. Change">' + esc(setsS(id, d)) + '</button><button class="p-h" data-act="nw-out" data-d="' + d + '" data-v="' + id + '" aria-label="Take off ' + esc(by[id].name) + '">' + Kit.ic('close') + '</button></li>').join('') + '</ul>' : '<p class="sub">Nothing yet.</p>') + '<button class="btn dash wide" data-act="picker" data-d="' + d + '">Add exercises</button></section>'; }).join('') + foot(true, next);
    if (i === 2) h += '<h3>How do your exercises get heavier?</h3><div class="chips two"><button data-act="nw-each" data-v="" aria-pressed="' + !D.each + '">One for all</button><button data-act="nw-each" data-v="1" aria-pressed="' + D.each + '">Per exercise</button></div>' + (D.each ? (u.lifts.length ? list(D.C.cfg.lifts.map(L => ({act: 'p-sets', v: L.id, t: L.name, s: st(L.schemeText) + ' · ' + L.style}))) : '<p class="sub gap">Add exercises first.</p>') :
      list(u.programs.filter(p => p[0] !== MY_PROGRAM).map(p => ({act: 'nw-prog', v: p[0], t: p[0], s: p[4], on: lo(p[0]) === lo(u.program)})))) + foot(true, next);
    if (i === 3) h += '<label class="lab"><span class="lt">Name</span><input class="field" id="nw-name" maxlength="60" autocomplete="off" value="' + esc(s.name) + '"></label><div class="p-sum"><div><h3>' + many(l.length, 'day') + ' a week</h3><button class="link" data-act="nw-step" data-v="0">Change days</button></div><dl>' + l.map(d => '<dt>' + esc(dn(d)) + '</dt><dd>' + (Core.dayOrder(s, D.C, d).map(id => esc(by[id].name) + ' <span>' + esc(setsS(id, d)) + '</span>').join(', ') || (u.grid[d - 1].cardio ? 'Cardio' : 'No exercises yet')) + '</dd>').join('') + '</dl><button class="link" data-act="nw-step" data-v="1">Change exercises</button>' +
      '<div><h3>Progression</h3><button class="link" data-act="nw-step" data-v="2">Change progression</button></div><p class="sub">' + esc(u.program) + (u.lifts.some(x => x.prog && lo(x.prog) !== 'program') ? ', and some exercises have their own' : '') + '</p></div>' +
      (D.from ? '<p class="sub gap">It goes on where ' + esc(Programs.get(D.from).S.name) + ' is, with the same weights.</p>' : '<details class="more" data-keep><summary>More<small>length, first day</small></summary><div>' + field({id: 'weeks', label: 'Weeks', type: 'int', value: D.weeks || 8}) + field({id: 'first', label: 'First day', type: 'date', value: D.first || Core.isoOf(new Date())}) + '</div></details>') +
      (Programs.real() ? '<label class="check"><input type="checkbox" id="nw-go"' + (D.go ? ' checked' : '') + '><span>Train with it from now on<small class="help">Your other programs stay. You can switch back at any time.</small></span></label>' : '') + foot(true, '<button class="btn main" data-act="templatesave">Make it</button>');
    return h;
  }
  function setDays(n) { change(() => { const g = D.st.setup.grid; let l = shownDays(); for (let i = 0; i < 7 && l.length < n; i++) if (!on(g[i])) { g[i].on = true; l = shownDays(); } while (l.length > n) { g[l.pop() - 1] = {on: false, cardio: false, ids: []}; } const ids = new Set([].concat(...g.map(x => x.ids))); if (!D.from) D.st.setup.lifts = D.st.setup.lifts.filter(x => ids.has(x.id)); return {ok: true}; }); Kit.swap(); }
  function make() {
    const s = D.st, w = $('f-weeks'), f = {name: str_($('nw-name').value)}; if (w) { f.weeks = num('weeks'); f.first = val('first'); } const r = Core.setBloc(s, f); if (!r.ok) return err(r.msg);
    const from = D.from, had = Programs.real(), go = !had || $('nw-go').checked, some = s.setup.lifts.length, first = some ? 'Tap a set to fill in your first weights.' : 'Add your exercises.';
    if (!from) { delete s.prefs.gear; s.weeks = {}; } s.setup.lifts.forEach(l => { if (!l.id) l.id = 'L1'; });
    Programs.look = ''; close(); part = 'days'; if (from) { Programs.place(from, s, go); if (go && UI.tab !== 'program') acts.tab({dataset: {tab: 'program'}}); return; }
    if (!go) { Programs.add(s, false); return; }
    Programs.add(s, true, 'You are on ' + s.name + ' now. ' + first).then(() => { const to = some ? 'workout' : 'program'; if (UI.tab !== to) acts.tab({dataset: {tab: to}}); else draw(); if (!had) toast(first); });
  }

  // ------------------------------------------------------------ all your programs
  const P = i => Programs.get(i), me = i => i === Programs.me();
  const row = i => '<li><button class="grow" data-act="p-one" data-v="' + esc(i) + '"><b>' + esc(P(i).S.name) + '</b><small>' + Programs.sum(i).map(esc).join(' · ') + '</small></button>' + (me(i) ? '<span class="p-now">In use</span>' : '<button class="btn p-sw" data-act="p-go" data-v="' + esc(i) + '" aria-label="Switch to ' + esc(P(i).S.name) + '">Switch</button>') + '</li>';
  function programs() {
    if (!Programs.real()) return newProgram();
    toast('');
    Kit.open({id: 'p-list', title: 'My programs', html: () => { const l = Programs.list, g = Programs.deleted; return '<p class="sub">Each one keeps its own days, weeks and weights, and goes on where it stopped. Your history counts them all.</p><ul class="rows p-rows">' + row(Programs.me()) + l.map(row).join('') + '</ul>' +
      '<button class="btn main wide" data-act="newprogram">New program</button><button class="btn wide" data-act="p-try" data-v="' + esc(Programs.me()) + '">Try changes on a copy</button><button class="btn wide" data-act="pickfile">Add one from a file</button>' + (g.length ? '<button class="btn plain wide" data-act="p-gone">Deleted programs (' + g.length + ')</button>' : ''); }});
    // While you read the list, the others are made ready, so that switching is instant.
    Programs.list.slice(0, 12).forEach((i, k) => setTimeout(() => { if (!me(i)) Programs.prepare(i); }, 300 + 60 * k));
  }
  function program(b) {
    const i = b.dataset.v, n = P(i).S.name, l = Programs.list.length;
    Kit.push({id: 'p-one', title: n, html: () => '<p class="sub">' + Programs.sum(i).map(esc).join(' · ') + '</p>' + list([
      ...(me(i) ? [] : [{act: 'p-go', v: i, t: 'Switch to it', s: 'Goes on where it stopped: ' + Programs.sum(i)[0].toLowerCase()}, {act: 'p-look', v: i, t: 'Open it without switching', s: 'Look at its days and exercises, and change them'}]),
      {act: 'p-try', v: i, t: 'Try changes on a copy', s: 'You train with the copy. This one stays as it is, two taps away'}, {act: 'p-copy', v: i, t: 'Copy', s: 'Makes a copy, without switching'}, {act: 'p-name', v: i, t: 'Rename'}, {act: 'p-file', v: i, t: 'Save to a file', s: 'To keep, or to give to someone'},
      ...(l ? [{act: 'p-del', v: i, t: 'Delete'}] : [])])});
  }
  const pass = async (i, plan) => { const f = Programs.fileOf(i, plan); close(); const r = await UI.pass(f.text, f.name, 'text/plain'); toast(r === 'sent' ? 'Sent' : r ? 'Saved in your Downloads' : 'Nothing was saved'); };
  const tab0 = acts.tab; acts.tab = b => { if (b.dataset.tab !== 'program' || UI.tab !== 'program') Programs.look = ''; tab0(b); };
  Object.assign(acts, {
    'p-list': () => programs(), 'p-one': program,
    'p-go': b => { const i = b.dataset.v; if (UI.panel) close(); part = 'days'; Programs.to(i, P(i) && UI.S.try && UI.S.try.of === i ? 'Back on ' + P(i).S.name + '. The copy stays in My programs' : ''); },
    'p-look': b => { const i = b.dataset.v; close(); part = 'days'; if (UI.tab !== 'program') acts.tab({dataset: {tab: 'program'}}); Programs.look = i; draw(); window.scrollTo(0, 0); }, 'p-done': () => { Programs.look = ''; part = 'days'; draw(); window.scrollTo(0, 0); },
    'p-try': b => { const i = b.dataset.v; close(); Programs.look = ''; part = 'days'; Programs.copy(i, true); if (UI.tab !== 'program') tab0({dataset: {tab: 'program'}}); },
    'p-copy': b => { const i = b.dataset.v; close(); Programs.copy(i, false); },
    'p-name': b => { const i = b.dataset.v; form('Rename', '', [{id: 'name', label: 'Name', type: 'text', value: P(i).S.name}], [{act: 'close', t: 'Cancel'}, {act: 'p-named', t: 'Save', main: true}], {i: i}); },
    'p-named': () => { const i = UI.panel.i, f = {name: val('name')}, t = Core.setBloc(clone_(P(i).S), f); if (!t.ok) return err(t.msg); close(); const was = Programs.look; Programs.look = i; Programs.change(() => Core.setBloc(P(i).S, f), 'Name saved'); Programs.look = was; draw(); },
    'p-file': b => { const i = b.dataset.v; Kit.push({id: 'p-file', title: 'Save to a file', html: () => list([{act: 'p-full', v: i, t: 'With everything logged', s: 'To keep, or to open on another device'}, {act: 'p-plan', v: i, t: 'Only the plan', s: 'Days, exercises and progressions, without your weights and sets. To give to someone'}])}); },
    'p-full': b => pass(b.dataset.v, false), 'p-plan': b => pass(b.dataset.v, true),
    'p-del': b => { const i = b.dataset.v, n = P(i).S.name, k = Core.countSets(P(i).S) + P(i).S.past.reduce((a, x) => a + x.sessions.length, 0), go = me(i) && P(Programs.list[0]).S.name; if (!k) { close(); Programs.remove(i, false); return; }
      Kit.push({id: 'p-del', title: 'Delete ' + n, html: () => '<p class="sub">' + (go ? 'You train with it now, so you switch to ' + esc(go) + '. ' : '') + 'You can bring it back later under Deleted programs.</p>' + list([{act: 'p-delnow', v: i, t: 'Delete, keep what I logged', s: 'Your history, bests and charts stay as they are'}, {act: 'p-delall', v: i, t: 'Delete with everything logged in it', s: 'Its sets no longer count in your history'}])}); },
    'p-delnow': b => { const i = b.dataset.v; close(); Programs.look = ''; Programs.remove(i, false); }, 'p-delall': b => { const i = b.dataset.v; close(); Programs.look = ''; Programs.remove(i, true); },
    'p-gone': () => Kit.push({id: 'p-gone', title: 'Deleted programs', html: () => '<p class="sub">Tap one to bring it back.</p>' + list(Programs.deleted.map(i => ({act: 'p-bring', v: i, t: P(i).S.name, s: Programs.sum(i).join(' · ')})))}), 'p-bring': b => { close(); Programs.bringBack(b.dataset.v); }
  });

  // ------------------------------------------------------------ days
  function dayForm(b) {
    const d = Number(b.dataset.v), g = S().setup.grid[d - 1], n = g.ids.filter(Boolean).length, l = shownDays(), i = l.indexOf(d);
    show('<h2 id="sheet-title">' + esc(dn(d)) + '</h2>' + list([{act: 'dayname', v: d, t: 'Rename'}, ...(i > 0 ? [{act: 'dayshift', v: -d, t: 'Move earlier', s: 'Changes places with ' + dn(l[i - 1])}] : []), ...(i < l.length - 1 ? [{act: 'dayshift', v: d, t: 'Move later', s: 'Changes places with ' + dn(l[i + 1])}] : []),
      ...(l.length < 7 ? [{act: 'daycopy', v: d, t: 'Copy this day', s: 'The same exercises on another day'}] : []), {act: 'daycardio', v: d, t: g.cardio ? 'Take cardio off this day' : 'Add cardio to this day'}, {act: 'dayoff', v: d, t: 'Remove this day', s: n ? 'Its ' + (n === 1 ? 'exercise stays' : n + ' exercises stay') + ' in your list' : ''}]), {kind: 'dayform'});
  }
  function dayItem(b) {
    const d = Number(b.dataset.d), id = b.dataset.v, o = Core.dayOrder(S(), C(), d), i = o.indexOf(id), g = S().setup.grid[d - 1], p = (g.pairs || []).some(x => x.includes(id));
    show('<h2 id="sheet-title">' + esc(nm(id)) + '</h2><p class="sub">' + esc(dn(d)) + '. You can also drag it by its dots.</p>' + list([...(i > 0 ? [{act: 'up', v: id, t: 'Move up'}] : []), ...(i < o.length - 1 ? [{act: 'down', v: id, t: 'Move down'}] : []), {act: 'todaylist', v: id, t: 'Move to another day'}, {act: 'p-again', v: id, t: 'Duplicate', s: 'Another one with its own sets and weight'},
      ...(p ? [{act: 'itemunpair', v: id, t: 'Stop the superset'}] : o.length > 1 ? [{act: 'p-pair', v: id, t: 'Make a superset', s: 'Do it in turns with another exercise'}] : []), {act: 'exhistory', v: id, t: 'History and bests'}, {act: 'offday', v: id, t: 'Take it off ' + dn(d)}]), {kind: 'item', d: d, id: id});
  }
  function toDayList() {
    const p = UI.panel, g = S().setup.grid;
    show('<h2 id="sheet-title">Move ' + esc(nm(p.id)) + ' to</h2>' + list(g.map((x, i) => ({x: x, d: i + 1})).filter(o => !o.x.ids.includes(p.id)).map(o => ({act: 'todayto', v: o.d, t: dn(o.d), s: o.x.on ? o.x.ids.filter(Boolean).map(nm).join(', ') || 'Empty' : 'No training day yet'}))), {kind: 'today', d: p.d, id: p.id});
  }
  function pairList() { const p = UI.panel; show('<h2 id="sheet-title">Superset with</h2><p class="sub">You do the two in turns and rest after both.</p>' + list(Core.dayOrder(S(), C(), p.d).filter(x => x !== p.id).map(x => ({act: 'p-pairto', v: x, t: nm(x)}))), {kind: 'pair', d: p.d, id: p.id}); }

  // ------------------------------------------------------------ dragging an exercise: by its dots, or by holding the row. A line shows where it goes.
  let g0 = null, eat = 0, hears = false;
  const stopScroll = e => { if (g0 && g0.on && e.cancelable) e.preventDefault(); };
  function hear(yes) { if (yes === hears) return; hears = yes; $('view')[yes ? 'addEventListener' : 'removeEventListener']('touchmove', stopScroll, {passive: false}); }
  document.addEventListener('pointerdown', e => {
    const li = e.target.closest && e.target.closest('.p-ex > li'); if (!li || e.button || g0 || UI.tab !== 'program' || UI.panel || e.target.closest('.p-sr')) return;
    const h = !!e.target.closest('.p-h') || e.pointerType === 'mouse', g = g0 = {p: e.pointerId, li: li, id: li.dataset.id, from: Number(li.closest('.p-day').dataset.day), x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, h: h}; g.t = setTimeout(() => lift(g), h ? 260 : 380);
  });
  function lift(g) {
    if (g0 !== g || g.on || !g.li.isConnected) return; clearTimeout(g.t); g.on = true; const r = g.li.getBoundingClientRect(); g.dy = g.y0 - r.top; g.dx = g.x0 - r.left;
    g.ghost = g.li.cloneNode(true); g.ghost.className = 'p-ghost'; g.ghost.style.width = r.width + 'px'; g.line = document.createElement('i'); g.line.className = 'p-line'; document.body.append(g.ghost, g.line); g.li.classList.add('p-gone'); document.body.classList.add('p-drag');
    try { g.li.setPointerCapture(g.p); } catch (e) { /* let go already */ } Motion.buzz(18); step(); const run = () => { if (g0 !== g) return; const top = 110, low = innerHeight - 110, by = g.y < top ? g.y - top : g.y > low ? g.y - low : 0; if (by) { window.scrollBy(0, Math.max(-16, Math.min(16, by / 5))); step(); } requestAnimationFrame(run); }; requestAnimationFrame(run);
  }
  function step() {
    const g = g0; g.ghost.style.transform = 'translate(' + (g.x - g.dx) + 'px,' + (g.y - g.dy) + 'px)';
    let card = null, near = 1e9; document.querySelectorAll('.p-day').forEach(c => { const r = c.getBoundingClientRect(), a = Math.max(r.left - g.x, 0, g.x - r.right), b = Math.max(r.top - g.y, 0, g.y - r.bottom), z = a * a + b * b; if (z < near) { near = z; card = c; } }); if (!card) return;
    const ul = card.querySelector('.p-ex'), l = ul ? [...ul.children].filter(x => x !== g.li) : [], at = ul ? l.filter(x => { const r = x.getBoundingClientRect(); return r.top + r.height / 2 < g.y; }).length : 99, r = card.getBoundingClientRect(), d = Number(card.dataset.day), y = !ul ? r.bottom - 6 : l[at] ? l[at].getBoundingClientRect().top : l.length ? l[l.length - 1].getBoundingClientRect().bottom : ul.getBoundingClientRect().top;
    g.line.style.width = r.width - 16 + 'px'; g.line.style.transform = 'translate(' + (r.left + 8) + 'px,' + (y - 2) + 'px)'; if (g.k !== d + '|' + at) { if (g.k) Motion.buzz(7); g.k = d + '|' + at; g.to = d; g.at = at; document.querySelectorAll('.p-over').forEach(x => x.classList.remove('p-over')); card.classList.add('p-over'); }
  }
  function drop(yes) {
    const g = g0; g0 = null; if (!g) return; clearTimeout(g.t); if (!g.on) return; eat = performance.now(); document.body.classList.remove('p-drag'); document.querySelectorAll('.p-over').forEach(x => x.classList.remove('p-over')); g.line.remove(); g.li.classList.remove('p-gone');
    const home = () => { const li = document.querySelector('.p-day[data-day="' + (yes ? g.to : g.from) + '"] [data-id="' + g.id + '"]'), r = li && li.getBoundingClientRect(); if (!r || !g.ghost.animate || Motion.calm()) { g.ghost.remove(); return; } g.ghost.animate([{transform: g.ghost.style.transform, opacity: 1}, {transform: 'translate(' + r.left + 'px,' + r.top + 'px)', opacity: .6}], {duration: 130, easing: 'ease-out'}).onfinish = () => g.ghost.remove(); };
    if (yes && g.to && !(g.to === g.from && Core.dayOrder(S(), C(), g.from).indexOf(g.id) === g.at)) { const n = nm(g.id), r = change(() => Core.placeLift(S(), C(), g.from, g.id, g.to, g.at), n + (g.to === g.from ? ' moved' : ' moved to ' + dn(g.to))); if (r.ok) Motion.buzz(12); else yes = false; } home();
  }
  document.addEventListener('pointermove', e => { const g = g0; if (!g || e.pointerId !== g.p) return; g.x = e.clientX; g.y = e.clientY; if (!g.on) { const far = Math.hypot(g.x - g.x0, g.y - g.y0); if (g.h ? far > 6 : false) lift(g); else if (far > 10) { clearTimeout(g.t); g0 = null; } return; } step(); });
  document.addEventListener('pointerup', e => { if (g0 && e.pointerId === g0.p) drop(true); }); document.addEventListener('pointercancel', e => { if (g0 && e.pointerId === g0.p) drop(false); });
  document.addEventListener('keydown', e => { if (g0 && g0.on && e.key === 'Escape') drop(false); }); document.addEventListener('contextmenu', e => { if (g0) e.preventDefault(); });
  document.addEventListener('click', e => { if (eat && performance.now() - eat < 350) { e.stopPropagation(); e.preventDefault(); } eat = 0; }, true);

  // ------------------------------------------------------------ picking exercises. It stays open, so that you can add several in a row.
  function picker(d) {
    find = {d: d, q: '', m: '', ask: '', added: {}, now: d ? new Set(S().setup.grid[d - 1].ids) : new Set()};
    const p = {id: 'pick', title: d ? 'Add to ' + dn(d) : 'Add an exercise', wide: true, html: () => '<div class="p-find"><input class="field" id="find" type="search" placeholder="Search, or type a new name" aria-label="Search, or type a new name" maxlength="60" autocomplete="off" value="' + esc(find.q) + '"></div>' + chips([['', 'All']].concat(Lib.MUSCLES.map(m => [m, m])), find.m, 'pk-m', 'Only this muscle') + '<div id="found">' + found() + '</div>' + (d ? '<div class="p-foot"><button class="btn main wide" data-act="' + (D ? 'k-pop' : 'close') + '" id="pk-done">' + doneT() + '</button></div>' : '')};
    if (D) Kit.push(p); else Kit.open(p);
  }
  const doneT = () => { const n = Object.keys(find.added).length; return n ? 'Done, ' + many(n, 'exercise') + ' added' : 'Done'; };
  // What fits: muscles that get little so far, and what the name of the day says.
  function suggest() {
    const w = Core.weekMuscles(S(), C()), had = new Set(S().setup.lifts.map(l => lo(l.name))), t = lo(find.d && S().setup.grid[find.d - 1].name), A = {upper: ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps'], push: ['Chest', 'Shoulders', 'Triceps'], pull: ['Back', 'Biceps', 'Forearms'], leg: ['Quads', 'Hamstrings', 'Glutes', 'Calves'], lower: ['Quads', 'Hamstrings', 'Glutes', 'Calves', 'Abs'], arm: ['Biceps', 'Triceps', 'Forearms']}, k = Object.keys(A).find(x => t.includes(x)), named = Lib.MUSCLES.filter(m => t.includes(lo(m)));
    const order = (k ? A[k] : named.length ? named : ['Quads', 'Chest', 'Back', 'Hamstrings', 'Shoulders', 'Glutes', 'Biceps', 'Triceps', 'Calves', 'Abs']).slice().sort((a, b) => w[a] - w[b]), out = [];
    for (let i = 0; out.length < 5 && i < 3; i++) order.forEach(m => { const x = Lib.EX.find(e => e.muscle === m && !had.has(lo(e.name)) && !out.includes(e.name)); if (x && out.length < 5) out.push(x.name); }); return out;
  }
  function found() {
    const s = S(), raw = str_(find.q).replace(/\s+/g, ' '), words = wordsOf(raw), all = {}, d = find.d, here = d ? s.setup.grid[d - 1].ids : [];
    Lib.EX.forEach(x => { all[lo(x.name)] = {n: x.name, m: x.muscle, also: x.also, e: x.equip.replace(/ \(.*/, ''), own: []}; });
    s.setup.lifts.forEach(l => { const k = lo(l.name), m = History.musclesOf(s, l.id); (all[k] = all[k] || {n: l.name, m: m[0], also: m[1], e: l.equip.replace(/ \(.*/, ''), own: []}).own.push(l.id); if (m[0]) { all[k].m = m[0]; all[k].also = m[1]; } });
    const ok = Object.values(all).filter(x => (!find.m || x.m === find.m) && hit(words, [x.n, x.m, x.also, x.e].join(' '))).sort((a, b) => abc(a.n, b.n));
    const li = x => {
      const k = lo(x.n), add = find.added[k], on2 = x.own.filter(i => here.includes(i)), els = x.own.filter(i => !here.includes(i)), sub = add ? 'Added. Tap to take it off again' : on2.length ? 'On this day already' : x.own.length ? 'In your program: ' + x.own.map(i => setsS(i) + ' ' + (Core.daysOf(s, i).map(dn).join(', ') || 'on no day')).join(' and ') : [x.m, x.e].filter(Boolean).join(' · ');
      return '<li' + (add ? ' class="p-in-day"' : '') + '><button class="grow" data-act="pk" data-v="' + esc(x.n) + '"' + (find.ask === k ? ' aria-expanded="true"' : '') + '><b>' + esc(x.n) + '</b><small>' + esc(sub) + '</small></button><i class="p-mark" aria-hidden="true">' + Kit.ic(add ? 'check' : 'plus') + '</i>' + (find.ask === k ? '<div class="p-ask">' + els.map(i => '<button class="btn" data-act="pk-share" data-v="' + i + '">Use the ' + esc(setsS(i)) + ' of ' + esc(Core.daysOf(s, i).map(dn).join(', ') || 'your list') + ' here too<small>One weight for both</small></button>').join('') + '<button class="btn" data-act="pk-more" data-v="' + x.own[0] + '">Add another one<small>With its own sets and weight</small></button></div>' : '') + '</li>';
    };
    const known = raw && all[lo(raw)], sg = !raw && !find.m ? suggest() : [];
    const odd = find.odd && s.setup.lifts.find(l => l.id === find.odd);
    return (odd && !odd.muscle ? '<div class="p-train"><b>What does ' + esc(odd.name) + ' train most?</b><div class="chips">' + Lib.MUSCLES.map(m => '<button data-act="pk-train" data-v="' + m + '">' + m + '</button>').join('') + '</div></div>' : '') + (raw && !known ? '<button class="btn dash wide" data-act="picknew">Add “' + esc(raw) + '”</button>' : '') + grouped((sg.length ? [['Suggestions', sg.map(n => li(all[lo(n)]))]] : []).concat(words.length ? [['Results', ok.map(li)]] : Lib.MUSCLES.map(m => [m, ok.filter(x => x.m === m).map(li)]).concat([['Other', ok.filter(x => !Lib.MUSCLES.includes(x.m)).map(li)]]))) + (ok.length ? '' : '<p class="sub p-none">Nothing in the list matches.</p>');
  }
  const again = () => { const el = $('found'); if (!el) return; Motion.morph(el, found()); const b = $('pk-done'); if (b) b.textContent = doneT(); };
  function added(name, r) { if (r.ok) { find.added[lo(name)] = r.id; Motion.buzz(10); } find.ask = ''; again(); }
  const startOf = (name, S1, scheme, inc) => Core.startFrom(UI.S ? UI.hist(true) : [], name, S1, scheme, inc);
  // Another one of an exercise you have. It starts from what you lifted last.
  function more(s, id, d, f) { const l = Core.liftOf(s, id), S1 = Core.styleOf(s, l.tier, l.prog), w = S1 && startOf(l.name, S1, Core.shownScheme(l, S1), l.inc), r = Core.another(s, id, Object.assign(w ? {startKg: w.kg} : {}, f)); if (r.ok && d) { const x = Core.dayAdd(s, d, r.id); if (!x.ok) return x; } return r; }
  function pickNew(name) {
    const f = Core.freshLift(S(), name), S1 = Core.styleOf(S(), f.tier, 'Program'), w = S1 && startOf(f.name, S1, S1.scheme, f.inc); if (w) f.startKg = w.kg; if (!find.d) { liftForm(null, f, {days: []}); return; }
    let r; change(() => { r = Core.saveLift(S(), null, f); const x = r.ok ? Core.dayAdd(S(), find.d, r.id) : r; return x; }); if (r.ok && !f.muscle) find.odd = r.id; added(f.name, r);
  }
  function pk(b) {
    const n = b.dataset.v, k = lo(n), own = S().setup.lifts.filter(l => lo(l.name) === k), id = find.added[k];
    if (id) { change(() => { Core.dayRemove(S(), find.d, id); if (!find.old || !find.old[id]) if (!Core.daysOf(S(), id).length) S().setup.lifts = S().setup.lifts.filter(l => l.id !== id); return {ok: true}; }); delete find.added[k]; again(); return; }
    if (!own.length) { pickNew(n); return; } if (!find.d) { again1(own[0].id, 0); return; }
    find.ask = find.ask === k ? '' : k; again();
  }
  UI.oninput = e => {
    const i = e.target.id; if (i === 'find') { find.q = e.target.value; find.ask = ''; again(); } if (i === 'p-q') { q.t = e.target.value; $('p-rows').innerHTML = liftRows(); }
    if (D && i === 'nw-name') D.st.name = e.target.value; if (D && i === 'nw-go') D.go = e.target.checked; if (D && i === 'f-weeks') D.weeks = e.target.value; if (D && i === 'f-first') D.first = e.target.value; if (D && e.target.dataset.day && i.startsWith('nw-n')) Core.setDay(D.st, Number(e.target.dataset.day), {name: e.target.value});
    if (UI.panel && UI.panel.live) UI.panel.live(i);
  };
  document.addEventListener('change', e => { if (UI.panel && UI.panel.live && e.target.id.startsWith('f-')) UI.panel.live(e.target.id); });

  // ------------------------------------------------------------ sets and reps with buttons. null: this progression has a plan that is typed, or one of its own.
  function partsOf(engine, t) {
    const r = range_(t); if (!r || !fits_(engine, t) || srList_(t).length > 1 || r.at !== null) return null; const s = {k: 'sets', t: 'Sets', v: r.smin};
    if (['adapt', 'double', 'pyramid'].includes(engine)) return [s, {k: 'lo', t: 'Reps, from', v: r.lo}, {k: 'hi', t: 'to', v: r.hi}];
    if (engine === 'triple') return [Object.assign(s, {t: 'Sets, from'}), {k: 'smax', t: 'to', v: r.smax}, {k: 'lo', t: 'Reps, from', v: r.lo}, {k: 'hi', t: 'to', v: r.hi}];
    return ['amrap', 'linear', 'fixed'].includes(engine) ? [s, {k: 'lo', t: r.amrap ? 'Reps, or more on the last set' : 'Reps', v: r.lo, plus: r.amrap ? '+' : ''}] : null;
  }
  const stepsHtml = p => '<div class="p-sts">' + p.map(x => '<div class="p-st"><span>' + x.t + '</span><button data-act="sr" data-k2="' + x.k + '" data-by="-1" aria-label="' + x.t + ': fewer">−</button><b aria-live="polite">' + x.v + (x.plus || '') + '</b><button data-act="sr" data-k2="' + x.k + '" data-by="1" aria-label="' + x.t + ': more">+</button></div>').join('') + '</div>';
  function stepped(engine, t, k, by) {
    const v = {}; partsOf(engine, t).forEach(x => { v[x.k] = x.v; }); const plus = /\+/.test(t) ? '+' : '', top = k === 'sets' || k === 'smax' ? 12 : 100; v[k] = Math.max(1, Math.min(top, v[k] + by));
    if ('hi' in v && v.hi <= v.lo) { if (k === 'lo') v.hi = v.lo + 1; else v.lo = Math.max(1, v.hi - 1); if (v.hi <= v.lo) v.hi = v.lo + 1; } if ('smax' in v && v.smax <= v.sets) { if (k === 'sets') v.smax = v.sets + 1; else v.sets = Math.max(1, v.smax - 1); if (v.smax <= v.sets) v.smax = v.sets + 1; }
    return v.sets + ('smax' in v ? '-' + v.smax : '') + 'x' + v.lo + ('hi' in v ? '-' + v.hi : '') + plus;
  }
  Motion.hold('.p-st button', b => { acts.sr(b); Motion.buzz(6); });
  const styleAt = n => S().setup.styles.map(rowOf).find(s => lo(s.name) === lo(n)), progName = (tier, prog) => { const s = Core.styleOf(S(), tier, prog); return s ? s.name : ''; };
  // What a progression does for these sets, and what comes next.
  function tells(S1, scheme, inc, kg) { const sc = RECIPES.includes(S1.engine) ? '' : scheme || S1.scheme; if (sc && !fits_(S1.engine, sc)) return ['These sets × reps do not fit ' + S1.name + '. An example that does: ' + st(exampleScheme_(S1.engine)) + '.', '']; try { return [st(Core.explain({engine: S1.engine, scheme: sc, opt: S1.opt}, inc)), example({name: S1.name, engine: S1.engine, scheme: sc, opt: S1.opt}, inc, kg)]; } catch (e) { return ['', '']; } }
  const progItems = (cur, act) => [{act: act, v: 'Program', t: 'Follow the program', s: S().setup.program, on: lo(cur) === 'program' || !cur}].concat(...PURPOSE.map(g => S().setup.styles.filter(s => g[2].includes(s[1])).map((s, i) => ({act: act, v: s[0], t: s[0], s: s[4], on: lo(s[0]) === lo(cur), h: i ? '' : g[0]}))));
  const progHtml = (cur, act) => { const l = progItems(cur, act); let h = '', part2 = []; const out = () => { if (part2.length) h += list(part2); part2 = []; }; l.forEach(x => { if (x.h) { out(); h += '<h3>' + x.h + '</h3>'; } part2.push(x); }); out(); return h; };

  // ---- the quick way: only sets, reps and progression, straight from the row.
  let Q = null;
  function quick(b) {
    const id = b.dataset.v, d = Number(b.dataset.d || 0), l = Core.liftOf(S(), id), S1 = Core.styleOf(S(), l.tier, l.prog), ds = Core.daysOf(S(), id); Q = {id: id, d: d, prog: l.prog && lo(l.prog) !== 'program' ? l.prog : 'Program', scheme: Core.shownScheme(l, S1), only: false}; Q.was = JSON.stringify([Q.prog, Q.scheme]);
    const p = {id: 'p-sets', title: l.name, html: () => {
      const S2 = Core.styleOf(S(), l.tier, Q.prog), ps = partsOf(S2.engine, Q.scheme), t = tells(S2, Q.scheme, l.inc, kgNow(id)), rec = RECIPES.includes(S2.engine);
      return (ps ? stepsHtml(ps) : rec ? '<p class="sub">' + esc(S2.name) + ' has sets and reps of its own.</p>' : '<label class="lab"><span class="lt">Sets × reps</span><input class="field" id="q-sc" autocomplete="off" value="' + esc(Q.scheme) + '"></label>') +
        '<button class="p-pick" data-act="q-list"><span><small>Progression</small><b>' + esc(S2.name) + '</b></span>' + Kit.ic('next') + '</button><p class="p-tell">' + esc(t[0]) + '</p>' + (t[1] ? '<p class="p-ex1">' + esc(t[1]) + '</p>' : '') +
        (d && ds.length > 1 ? '<h3>Change it on</h3><div class="chips two"><button data-act="q-only" data-v="" aria-pressed="' + !Q.only + '">' + esc(ds.map(dn).join(' and ')) + '</button><button data-act="q-only" data-v="1" aria-pressed="' + Q.only + '">Only ' + esc(dn(d)) + '</button></div>' + (Q.only ? '<p class="help">It then has its own sets and weight on ' + esc(dn(d)) + '. Your history still counts it as one exercise.</p>' : '') : '') +
        '<div class="p-foot"><p class="err" id="err" role="alert"></p><div class="row">' + (D ? '' : '<button class="btn" data-act="liftform" data-v="' + id + '" data-d="' + d + '">All settings</button>') + '<button class="btn main" data-act="q-save">Save</button></div></div>';
    }};
    if (D) Kit.push(p); else Kit.open(p);
  }
  function quickSave() {
    if ($('q-sc')) Q.scheme = $('q-sc').value.trim().replace(/×/g, 'x'); const x = Q, l = Core.liftOf(S(), x.id), go = s => { let id = x.id; const cc = s === S() ? C() : Core.compute(s, D ? Core.dayOf(s) : new Date()); if (x.only) id = Core.splitOff(s, cc, x.d, id).id; const o = Core.liftOf(s, id), S2 = Core.styleOf(s, o.tier, x.prog); return Core.saveLift(s, id, {name: o.name, tier: o.tier, prog: x.prog, equip: o.equip, inc: o.inc, scheme: RECIPES.includes(S2.engine) ? undefined : x.scheme}); };
    const t = go(clone_(S())); if (!t.ok) return err(t.msg); if (D) { change(() => go(S())); Kit.pop(); return; } close(); if (x.only || JSON.stringify([x.prog, x.scheme]) !== x.was) change(() => go(S()), l.name + ' changed');
  }

  // ------------------------------------------------------------ one exercise
  // x: {days: on which days a new one goes}. base: what a new one starts with.
  function liftForm(id, base, x) {
    const s = S(), u = s.setup, l = id ? Core.liftOf(s, id) : base, m = id ? History.musclesOf(s, id) : [l.muscle || '', l.also || ''], S1 = Core.styleOf(s, l.tier, l.prog), prog = l.prog && lo(l.prog) !== 'program' ? (u.styles.find(q2 => lo(q2[0]) === lo(l.prog)) || ['Program'])[0] : 'Program';
    const none = [['', 'Not filled in']].concat(Lib.MUSCLES.map(q2 => [q2, q2])), twin = u.lifts.some(q2 => q2.id !== id && lo(q2.name) === lo(l.name)), dayL = id ? Core.daysOf(s, id) : (x && x.days) || [], used = id && kgNow(id) !== null;
    const fs = [{id: 'name', label: 'Name', type: 'text', value: l.name}, {id: 'label', label: 'Label', type: 'text', value: l.label || '', help: 'To tell two of the same apart, such as "Heavy".', more: !twin},
      {type: 'html', html: '<div class="p-block"><span class="lt" id="sr-t">Sets and reps</span><div id="sr"></div><label id="w-scheme"><input class="field" id="f-scheme" autocomplete="off" aria-labelledby="sr-t" value="' + esc(Core.shownScheme(l, S1)) + '"></label></div>'},
      {type: 'html', html: '<div class="p-block"><button class="p-pick" data-act="p-plist" aria-expanded="false" aria-controls="plist"><span><small>Progression</small><b id="prog-t"></b></span>' + DOWN + '</button><input type="hidden" id="f-prog" value="' + esc(prog) + '"><div id="plist" hidden></div><p class="p-tell" id="explain"></p><p class="p-ex1" id="example"></p></div>'},
      {id: 'startKg', label: 'Start weight in kg', type: 'num', value: l.startKg, help: 'Leave it empty to find your weight in the first workout.', more: used},
      {type: 'html', html: '<div class="p-block" id="w-days"><span class="lt">Days</span>' + dayChips(dayL) + '</div>'}, {id: 'muscle', label: 'Main muscle', type: 'select', value: m[0], options: none, more: !!m[0]},
      {id: 'inc', label: 'Step in kg', type: 'num', value: l.inc, help: 'How much it goes up at a time.', more: true}, {id: 'equip', label: 'Equipment', type: 'select', value: l.equip, options: [['', 'Not filled in']].concat(u.equip.map(e => [e[0], e[0]])), more: true},
      {id: 'also', label: 'Also trains (counts half)', type: 'select', value: m[1], options: none, more: true}, {id: 'tier', label: 'How important', type: 'select', value: l.tier, options: [['T1', 'Main lift'], ['T2', 'Second lift'], ['T3', 'Small exercise']], help: 'Decides the suggested rest, and what stays when you are short on time.', more: true},
      {id: 'startTm', label: 'Training max or 1RM in kg', type: 'num', value: l.startTm, more: true}, {id: 'startStage', label: 'Start at stage', type: 'int', value: l.startStage, more: true},
      {id: 'rest', label: 'Rest after a set', type: 'select', more: true, value: isNum_(l.rest) ? l.rest : '', options: [['', UI.S && UI.S.prefs.autoRest === false ? 'As in settings' : 'Suggested (' + UI.clockT(Coach.suggested(s, id, l.tier, l.name)) + ')'], [0, 'No timer']].concat([...new Set([30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300, 360].concat(l.rest > 0 ? [l.rest] : []))].sort((a, b) => a - b).map(q2 => [q2, UI.clockT(q2)]))},
      {id: 'tip', label: 'Reminder', type: 'text', value: l.tip || '', help: 'Always shown with the exercise, such as "Seat 4, narrow grip".', more: true}];
    fs.moreText = used ? 'step, equipment, muscles, rest, start weight' : 'step, equipment, muscles, rest, reminder';
    form(id ? l.name : twin ? 'Another ' + l.name : 'New exercise', id && dayL.length > 1 ? 'The same sets and weight on all its days.' : '', fs, (id ? [{act: 'liftdelete', t: 'Remove', bad: true}, {act: 'p-again', t: 'Duplicate'}] : [{act: 'close', t: 'Cancel'}]).concat([{act: 'liftsave', t: 'Save', main: true}]),
      {id: id, l: l, days: dayL.slice(), was: {days: dayL.slice(), scheme: Core.shownScheme(l, S1), style: S1 ? S1.name : ''}, auto: !id && !isNum_(l.startKg) || !id && !!(x && x.auto), mine: true, live: liftLive});
    liftLive('');
  }
  const dayChips = l => { const g = S().setup.grid, a = g.map((q2, i) => (on(q2) || l.includes(i + 1) ? i + 1 : 0)).filter(Boolean), free = g.findIndex((q2, i) => !on(q2) && !l.includes(i + 1)); return '<div class="chips" id="f-days">' + a.concat(!a.length || free >= 0 && a.length < 7 && l.length === a.length ? [free + 1] : []).filter(Boolean).map(d => '<button type="button" data-act="p-dayc" data-v="' + d + '" aria-pressed="' + l.includes(d) + '">' + esc(dn(d)) + (on(g[d - 1]) ? '' : ' (new)') + '</button>').join('') + '</div>'; };
  // Fields that do not matter for the chosen progression are hidden, the rule is spelled out, and what changes is said before you save.
  function liftLive(from) {
    const p = UI.panel, prog = val('prog'), S1 = Core.styleOf(S(), val('tier'), prog); if (!S1) return; const recipe = RECIPES.includes(S1.engine), wf = WF[S1.engine];
    if (from === 'f-prog' || from === 'f-tier') $('f-scheme').value = Core.shownScheme(p.l, S1);
    if (from === 'f-equip') { const e = S().setup.equip.find(x => x[0] === val('equip')); if (e) $('f-inc').value = n2(e[1]); }
    if (from === 'f-name' && !p.id) { const m = Lib.muscles(val('name')); if (m[0]) { $('f-muscle').value = m[0]; $('f-also').value = m[1]; } }
    if (from === 'f-startKg') p.auto = false;
    const sc = recipe ? '' : val('scheme').replace(/×/g, 'x') || S1.scheme, i0 = num('inc'), inc = isNum_(i0) && !Number.isNaN(i0) ? i0 : 2.5, ps = !recipe && partsOf(S1.engine, sc), box = $('sr');
    if (ps) { const h = stepsHtml(ps); if (box.firstChild) Motion.morph(box, h); else box.innerHTML = h; } else box.innerHTML = recipe ? '<p class="help">This progression has sets and reps of its own.</p>' : '';
    $('w-scheme').hidden = recipe || !!ps && from !== 'f-scheme'; $('w-startTm').hidden = !['tm', 'max', 'e1rm'].includes(wf); $('w-startStage').hidden = S1.engine !== 'stages'; $('prog-t').textContent = S1.name + (lo(prog) === 'program' ? ', like the program' : '');
    if (p.auto) { const w = startOf(val('name'), S1, sc, inc); $('f-startKg').value = w ? n2(w.kg) : ''; const h = $('h-startKg'); if (h) h.textContent = w ? 'Worked out from the ' + n2(w.did.kg) + ' kg × ' + w.did.reps + ' you did last.' : 'Leave it empty to find your weight in the first workout.'; }
    const k = num('startKg'), t = tells(S1, sc, inc, kgNow(p.id) || (isNum_(k) && k > 0 ? k : null)); $('explain').textContent = t[0]; $('example').textContent = t[1]; $('example').hidden = !t[1];
    const a = []; if (p.id) { if (sc !== (p.was.scheme || '') && !recipe) a.push(st(sc) + ' instead of ' + (st(p.was.scheme) || 'its own')); if (S1.name !== p.was.style) a.push(S1.name + ' instead of ' + p.was.style); const n = p.days.filter(d => !p.was.days.includes(d)), z = p.was.days.filter(d => !p.days.includes(d)); if (n.length) a.push('also on ' + n.map(dn).join(' and ')); if (z.length) a.push('no longer on ' + z.map(dn).join(' and ')); }
    $('will').textContent = !p.id ? (p.days.length ? 'Goes on ' + p.days.map(dn).join(' and ') + ', from this week on.' : 'Goes in your list, on no day yet.') : a.length ? 'From this week on: ' + a.join(', ') + '.' : 'Changes count from this week on.';
  }
  function liftRead() {
    const f = {name: val('name'), prog: val('prog'), tier: val('tier'), scheme: val('scheme').replace(/×/g, 'x'), equip: val('equip'), inc: num('inc'), startKg: num('startKg'), startTm: num('startTm'), startStage: num('startStage'), muscle: val('muscle'), also: val('also'), rest: val('rest') === '' ? null : Number(val('rest')), tip: val('tip'), label: Core.clean(val('label')).slice(0, 30)};
    if (['startKg', 'startTm', 'startStage'].some(k => Number.isNaN(f[k]))) { err('A start value must be a number, or empty.'); return null; } if (!f.label && !(UI.panel.l && UI.panel.l.label)) delete f.label; return f;
  }
  // The exercise itself, and the days it is on.
  function store(s, id, f, days, C1, fresh) {
    const r = fresh ? Core.replaceLift(s, C1, id, f) : Core.saveLift(s, id, f); if (!r.ok) return r; const had = Core.daysOf(s, r.id); had.filter(d => !days.includes(d)).forEach(d => Core.dayRemove(s, d, r.id));
    for (const d of days) if (!had.includes(d)) { const x = Core.dayAdd(s, d, r.id); if (!x.ok) return x; } return r;
  }
  function liftSave() {
    const p = UI.panel, f = liftRead(); if (!f) return;
    if (p.id && !sameLift_(p.l.name, f.name)) {
      const t = Core.saveLift(clone_(S()), p.id, f); if (!t.ok) return err(t.msg);
      show('<h2 id="sheet-title">Is it still the same exercise?</h2><p class="sub">You changed ' + esc(p.l.name) + ' to ' + esc(f.name) + '.</p>' + list([{act: 'liftsame', t: 'Same exercise, new name', s: 'Keeps its weights and history'}, {act: 'liftother', t: 'A different exercise', s: 'Starts fresh in the same places. Finished weeks keep showing ' + p.l.name}]), {kind: 'same', id: p.id, f: f, days: p.days}); return;
    }
    attempt(s => store(s, p.id, f, p.days, C()), p.id ? f.name + ' saved' : f.name + (p.days.length ? ' added to ' + p.days.map(dn).join(' and ') : ' added'));
  }
  // Duplicate: the form for another one, filled in like this one.
  function again1(id, d) { const l = clone_(Core.liftOf(S(), id)), m = History.musclesOf(S(), id), S1 = Core.styleOf(S(), l.tier, l.prog); l.muscle = m[0]; l.also = m[1]; l.scheme = Core.shownScheme(l, S1); ['id', 'carry', 'startTm', 'startStage', 'label'].forEach(k => { delete l[k]; }); l.startKg = l.inc === 0 ? 0 : null; liftForm(null, l, {days: d ? [d] : [], auto: l.inc > 0}); }

  // ------------------------------------------------------------ equipment, programs, progressions
  function gearForm(b) {
    const i = b.dataset.v === 'new' ? null : Number(b.dataset.v), e = i === null ? ['', 2.5] : S().setup.equip[i];
    const bar = i === null ? null : Core.barOf(S(), {equip: e[0]});
    form(i === null ? 'New equipment' : e[0], '', [{id: 'name', label: 'Name', type: 'text', value: e[0]}, {id: 'inc', label: 'Step in kg', type: 'num', value: e[1], help: 'Exercises that use this step follow, in all your programs. One with its own step keeps it.'},
      {id: 'bar', label: 'Weight of the bar in kg', type: 'num', value: bar, help: 'For the plate calculator. 0 = plates without a bar. Empty = no plates.'}],
    (i === null ? [{act: 'close', t: 'Cancel'}] : [{act: 'geardelete', t: 'Remove', bad: true}]).concat([{act: 'gearsave', t: 'Save', main: true}]), {i: i});
  }
  function programForm(b) {
    const i = b.dataset.v === 'new' ? null : Number(b.dataset.v), u = S().setup, p = i === null ? ['', u.styles[0][0], u.styles[0][0], u.styles[0][0], ''] : u.programs[i], o = u.styles.map(s => [s[0], s[0]]), fix = v => (u.styles.find(s => lo(s[0]) === lo(v)) || [''])[0];
    const cur = i !== null && lo(p[0]) === lo(u.program);
    form(i === null ? 'New set' : p[0], cur ? 'You are on this one, so changes count from this week on.' : '', [{id: 'name', label: 'Name', type: 'text', value: p[0]}, {id: 'T1', label: 'Main lifts', type: 'select', value: fix(p[1]), options: o}, {id: 'T2', label: 'Second lifts', type: 'select', value: fix(p[2]), options: o},
      {id: 'T3', label: 'Small exercises', type: 'select', value: fix(p[3]), options: o}, {id: 'desc', label: 'What it is', type: 'text', value: p[4]}],
    (i === null ? [{act: 'close', t: 'Cancel'}] : cur ? [{act: 'close', t: 'Cancel'}] : [{act: 'programdelete', t: 'Remove', bad: true}, {act: 'programuse', t: 'Switch to it'}]).concat([{act: 'programsave', t: 'Save', main: true}]), {i: i});
  }
  // The numbers inside a progression, as fields instead of a line of code.
  const KNOBS = {reset: ['After a stall, restart at (%)', 'reset'], ramp: ['First target after ramping up (%)', 'ramp'], tm: ['Training max, of your estimated max (%)', 'TM'], drop: ['Each next set lighter by (%)', 'drop'], goal: ['Reps on the last set to go up', ''], fails: ['Missed sessions before a restart', '']};
  function knobsOf(engine) {
    const k = Object.keys(FACTORS[engine] || {});
    if (engine === 'pyramid') k.push('drop');
    if (engine === 'amrap') k.push('goal');
    if (['linear', 'texas', 'madcow'].includes(engine)) k.push('fails');
    return k;
  }
  function knobValue(engine, opt, k) {
    if (k === 'goal') return optNum_(opt, /goal\s*(\d+)/i, null);
    if (k === 'fails') return optNum_(opt, /(\d+)\s*fail/i, engine === 'madcow' ? 2 : 3);
    if (k === 'drop') { const d = optPct_(opt, 'drop'); return Math.round((d === null ? .1 : d) * 1000) / 10; }
    return Math.round(factorsOf_(engine, opt)[k] * 1000) / 10;
  }
  const supOf = o => (/bbb/i.test(o) ? 'BBB' : /fsl/i.test(o) ? 'FSL' : '');
  function styleForm(b) {
    const u = S().setup, i = b.dataset.v === 'new' ? null : Number(b.dataset.v), s = i === null ? ['', 'double', '3x8-12', 'ramp 90%', ''] : u.styles[i];
    const used = i === null ? [] : C().cfg.lifts.filter(L => L.style === s[0]).map(L => L.name);
    form(i === null ? 'New progression' : s[0], used.length ? 'Used by ' + used.join(', ') + '.' : '', [{id: 'name', label: 'Name', type: 'text', value: s[0]}, {id: 'engine', label: 'How it works', type: 'select', value: s[1], options: ENGINE_KEYS.map(k => [k, ENGINE_LABEL_[k]])},
      {id: 'scheme', label: 'Sets × reps', type: 'text', value: s[2], help: 'Exercises on this progression use it, unless you gave them their own.'}]
      .concat(Object.keys(KNOBS).map(k => ({id: k, label: KNOBS[k][0], type: 'num', value: knobsOf(s[1]).includes(k) ? knobValue(s[1], s[3], k) : ''})))
      .concat([{id: 'sup', label: 'Extra sets after the main ones', type: 'select', value: supOf(s[3]), options: [['', 'None'], ['BBB', 'Boring But Big: 5×10 at 50%'], ['FSL', 'First set last: 5×5']]}, {id: 'desc', label: 'What it is', type: 'text', value: s[4]}]),
    (i === null ? [{act: 'close', t: 'Cancel'}] : [{act: 'styledelete', t: 'Remove', bad: true}, {act: 'stylecopy', t: 'Copy'}]).concat([{act: 'stylesave', t: 'Save', main: true}]), {i: i, opt: s[3], live: styleLive});
    styleLive('');
  }
  function styleRead() {
    const engine = val('engine'), p = UI.panel; let opt = p.opt || '';
    // The text the rules read is put together from the fields.
    for (const k of knobsOf(engine)) {
      const v = num(k);
      if (Number.isNaN(v)) return {bad: KNOBS[k][0] + ': type a number.'};
      if (k === 'goal') { opt = opt.replace(/,?\s*\bgoal\s*\d+/i, '').replace(/^\s*,\s*/, ''); if (v) opt = (opt ? opt + ', ' : '') + 'goal ' + Math.round(v); continue; }
      if (k === 'fails') { const n = v === null ? (engine === 'madcow' ? 2 : 3) : Math.round(v); if (n < 1 || n > 20) return {bad: KNOBS[k][0] + ': 1 to 20.'}; opt = opt.replace(/,?\s*\d+\s*fails?/i, '').replace(/^\s*,\s*/, ''); opt = n + ' fails' + (opt ? ', ' + opt : ''); continue; }
      const x = v === null ? null : v;
      if (x === null || (k === 'drop' ? x < 0.5 || x > 50 : x < 50 || x > 100)) return {bad: KNOBS[k][0] + ': ' + (k === 'drop' ? '1 to 50.' : '50 to 100.')};
      if (k === 'reset' && engine === 'linear') opt = opt.replace(/,?\s*\bdrop\s*\d+(?:\.\d+)?\s*%?/i, '').replace(/^\s*,\s*/, '');
      opt = setOptKey_(opt, KNOBS[k][1], x / 100);
    }
    if (engine === 'wave531' && val('sup') !== supOf(opt)) { opt = opt.replace(/,?\s*\b(bbb|fsl)\b[^,]*/i, '').replace(/^\s*,\s*/, ''); const w = {BBB: 'BBB 5x10 50%', FSL: 'FSL 5x5'}[val('sup')]; if (w) opt = w + (opt ? ', ' + opt : ''); }
    return {name: val('name'), engine: engine, scheme: val('scheme').replace(/×/g, 'x'), opt: opt, desc: val('desc')};
  }
  function styleLive(from) {
    const e = val('engine'), k = knobsOf(e), recipe = RECIPES.includes(e);
    Object.keys(KNOBS).forEach(x => { $('w-' + x).hidden = !k.includes(x); if (from === 'f-engine' && k.includes(x)) $('f-' + x).value = nz_(knobValue(e, UI.panel.opt || '', x)); });
    $('w-scheme').hidden = recipe; $('w-sup').hidden = e !== 'wave531';
    if (from === 'f-engine' && !recipe && !fits_(e, val('scheme'))) $('f-scheme').value = exampleScheme_(e);
    const f = styleRead();
    $('explain').textContent = f.bad ? f.bad : !recipe && !fits_(e, f.scheme) ? 'These sets × reps do not fit. An example that does: ' + exampleScheme_(e) + '.' : Core.explain(f, 2.5) + ' (Shown with a step of 2.5 kg.)';
  }
  const ENGINE_LABEL_ = {adapt: 'Adaptive: follows what you lift', stages: 'Stages: fail and move to the next stage', amrap: 'Last set as many reps as you can', linear: 'Add weight every time you pass', double: 'Add reps, then weight', triple: 'Add reps, then a set, then weight', pyramid: 'Heaviest set first, then lighter',
    fixed: 'Never changes by itself', wave531: '5/3/1 waves of 4 weeks', nsuns: 'nSuns: nine sets, fast jumps', smolov: 'Smolov Jr: 3 hard weeks and a test', block: 'Phases of several weeks', texas: 'Texas Method: volume, light, intensity', madcow: 'Madcow: heavy, light, medium',
    hlm: 'Heavy, light and medium days', rpe: 'By effort: a top set and lighter sets', rpedouble: 'Add reps, then weight, with an effort limit'};

  const said = m => m + ' saved';
  Object.assign(acts, {
    gearall: () => { gearAll = !gearAll; draw(); },
    part: b => { part = b.dataset.v; draw(); },
    blocform: blocForm, blocsave: () => { const f = {name: val('name'), program: val('program'), weeks: num('weeks'), first: val('first'), lock: $('f-lock').checked}; if (attempt(s => Core.setBloc(s, f), 'Bloc saved') && !Programs.look) { UI.goToday(); draw(); } },
    nextform: nextForm, nextsave: () => { const f = {first: val('first'), weeks: num('weeks')}; if (attempt(s => Core.nextBloc(s, Core.compute(clone_(s), new Date()), f), 'New bloc started')) { UI.goToday(); acts.tab({dataset: {tab: 'workout'}}); } },
    newprogram: newProgram, template: b => begin(fromT(Lib.TEMPLATES.find(x => x.id === b.dataset.v)), 3), templatesave: make, 'nw-own': () => begin(fromT(Lib.TEMPLATES.find(x => x.id === 'none')), 0),
    'nw-mine': b => { const i = b.dataset.v, s = Programs.draft(i); begin(s, 3, {from: i}); }, 'nw-step': b => { const to = Number(b.dataset.v); if (to > 0 && !shownDays().length) { err('Pick how many days first.'); return; } D.step = to; Kit.swap(); $('sheet').scrollTop = 0; Motion.enter(document.querySelector('#sheet .pc'), to > 0 ? 1 : -1); }, 'nw-days': b => setDays(Number(b.dataset.v)), 'nw-each': b => { D.each = !!b.dataset.v; Kit.swap(); }, 'nw-prog': b => { change(() => Core.setBloc(D.st, {program: b.dataset.v})); Kit.swap(); }, 'nw-out': b => { change(() => { const id = b.dataset.v; Core.dayRemove(S(), Number(b.dataset.d), id); if (!Core.daysOf(S(), id).length) S().setup.lifts = S().setup.lifts.filter(l => l.id !== id); return {ok: true}; }); Kit.swap(); },
    'p-menu': menu, 'p-sets-all': programList, fold: b => fold(b.dataset.v === 'bal' ? 'bal' : Number(b.dataset.v)), foldall: b => { const o = openOnes().filter(x => x === 'bal'); setOpen(b.dataset.v ? o.concat(shownDays()) : o); draw(); },
    jump: b => { const d = Number(b.dataset.v); fold(d, true); const el = document.querySelector('.p-day[data-day="' + d + '"]'), y = el.getBoundingClientRect().top + scrollY - document.querySelector('.p-seg').offsetHeight - 8; window.scrollTo({top: y, behavior: Motion.calm() ? 'auto' : 'smooth'}); },
    'p-m': b => { q.m = q.m === b.dataset.v ? '' : b.dataset.v; draw(); }, 'p-by': b => { UI.S.prefs.exBy = b.dataset.v; UI.keep(); draw(); },
    'p-sets': quick, 'q-list': () => { if ($('q-sc')) Q.scheme = $('q-sc').value.trim(); Kit.push({id: 'q-list', title: 'Progression', html: () => progHtml(Q.prog, 'q-prog')}); }, 'q-prog': b => { Q.prog = b.dataset.v; const l = Core.liftOf(S(), Q.id); Q.scheme = Core.shownScheme(l, Core.styleOf(S(), l.tier, Q.prog)); Kit.pop(); }, 'q-only': b => { Q.only = !!b.dataset.v; Kit.swap(); }, 'q-save': quickSave,
    sr: b => { const k = b.dataset.k2, by = Number(b.dataset.by), top = Kit.top(); if (top && top.id === 'p-sets') { const l = Core.liftOf(S(), Q.id); Q.scheme = stepped(Core.styleOf(S(), l.tier, Q.prog).engine, Q.scheme, k, by); Kit.swap(); return; } const S1 = Core.styleOf(S(), val('tier'), val('prog')); $('f-scheme').value = stepped(S1.engine, val('scheme').replace(/×/g, 'x') || S1.scheme, k, by); liftLive('sr'); },
    'p-plist': b => { const el = $('plist'), o = el.hidden; el.hidden = !o; b.setAttribute('aria-expanded', o); if (o) { el.innerHTML = progHtml(val('prog'), 'p-prog'); if (el.animate && !Motion.calm()) el.animate([{opacity: 0}, {opacity: 1}], 140); } }, 'p-prog': b => { $('f-prog').value = b.dataset.v; $('plist').hidden = true; const h = document.querySelector('[data-act=p-plist]'); h.setAttribute('aria-expanded', false); h.focus({preventScroll: true}); liftLive('f-prog'); h.scrollIntoView({block: 'nearest'}); },
    'p-dayc': b => { const p = UI.panel, d = Number(b.dataset.v); p.days = p.days.includes(d) ? p.days.filter(x => x !== d) : p.days.concat([d]).sort(); Motion.morph($('f-days').parentNode, '<span class="lt">Days</span>' + dayChips(p.days)); liftLive(''); }, 'p-again': b => { const p = UI.panel; again1(b.dataset.v || p.id, 0); },
    'pk-train': b => { change(() => { Core.liftOf(S(), find.odd).muscle = b.dataset.v; return {ok: true}; }); find.odd = ''; again(); },
    'pk-m': b => { find.m = find.m === b.dataset.v ? '' : b.dataset.v; find.ask = ''; Kit.swap(); }, pk: pk, 'pk-share': b => { const id = b.dataset.v, n = nm(id); (find.old = find.old || {})[id] = 1; const r = change(() => Core.dayAdd(S(), find.d, id)); added(n, r.ok ? {ok: true, id: id} : r); }, 'pk-more': b => { const n = nm(b.dataset.v); let r; change(() => (r = more(S(), b.dataset.v, find.d))); added(n, r); },
    dayname: b => { const d = Number(b.dataset.v); form('Name of this day', '', [{id: 'name', label: 'Name', type: 'text', value: S().setup.grid[d - 1].name || '', help: 'Such as Upper, Legs or Push. Empty = Day ' + d + '.'}], [{act: 'close', t: 'Cancel'}, {act: 'daynamed', t: 'Save', main: true}], {d: d}); }, daynamed: () => { const d = UI.panel.d, n = val('name'); attempt(s => Core.setDay(s, d, {name: n}), 'Name saved'); },
    dayshift: b => { const v = Number(b.dataset.v), d = Math.abs(v), n = dn(d); close(); change(() => Core.dayShift(S(), C(), d, v < 0 ? -1 : 1), n + ' moved'); }, daycopy: b => { const d = Number(b.dataset.v), n = dn(d); close(); let r; change(() => (r = Core.dayCopy(S(), d)), n + ' copied'); if (r.ok) acts.jump({dataset: {v: r.d}}); },
    'p-pair': pairList, 'p-pairto': b => { const p = UI.panel; close(); change(() => Core.pair(S(), p.d, p.id, b.dataset.v), 'Superset made'); },
    addday: () => { const i = S().setup.grid.findIndex(g => !on(g)); change(() => Core.setDay(S(), i + 1, {on: true}), 'Day ' + (i + 1) + ' added'); fold(i + 1, true); },
    dayform: dayForm, daycardio: b => { const d = Number(b.dataset.v); close(); change(() => Core.setDay(S(), d, {cardio: !S().setup.grid[d - 1].cardio}), dn(d) + ' changed'); },
    dayoff: b => { const d = Number(b.dataset.v), n = dn(d); close(); change(() => { S().setup.grid[d - 1] = {on: false, cardio: false, ids: []}; return {ok: true}; }, n + ' removed'); },
    dayitem: dayItem, up: b => { const p = UI.panel; close(); change(() => Core.dayMove(S(), C(), p.d, b.dataset.v, -1), nm(b.dataset.v) + ' moved up'); }, down: b => { const p = UI.panel; close(); change(() => Core.dayMove(S(), C(), p.d, b.dataset.v, 1), nm(b.dataset.v) + ' moved down'); },
    todaylist: toDayList, todayto: b => { const p = UI.panel, d = Number(b.dataset.v); close(); change(() => Core.placeLift(S(), C(), p.d, p.id, d, 99), nm(p.id) + ' moved to ' + dn(d)); },
    offday: () => { const p = UI.panel; close(); change(() => Core.dayRemove(S(), p.d, p.id), nm(p.id) + ' taken off ' + dn(p.d)); }, itemunpair: () => { const p = UI.panel; close(); change(() => Core.pair(S(), p.d, p.id, ''), 'No longer a superset'); },
    picker: b => picker(Number(b.dataset.d)), picknew: () => pickNew(str_(find.q).replace(/\s+/g, ' ')),
    liftform: b => liftForm(b.dataset.v), liftsave: liftSave,
    liftsame: () => { const p = UI.panel; close(); change(() => store(S(), p.id, p.f, p.days, C()), said(p.f.name)); }, liftother: () => { const p = UI.panel; close(); change(() => store(S(), p.id, p.f, p.days, C(), true), p.f.name + ' takes its place'); },
    liftdelete: () => { const p = UI.panel; close(); change(() => Core.removeLift(S(), C(), p.id), p.l.name + ' removed. Its history stays'); },
    gearform: gearForm, gearsave: () => { const p = UI.panel, f = {name: val('name'), inc: num('inc'), bar: num('bar')}; attempt(s => Core.saveEquip(s, p.i, f), said(f.name)); }, geardelete: () => { const p = UI.panel; attempt(s => Core.removeEquip(s, p.i, Programs.list.map(i => Programs.get(i).S)), 'Equipment removed'); },
    programform: programForm, programsave: () => { const p = UI.panel, f = {name: val('name'), T1: val('T1'), T2: val('T2'), T3: val('T3'), desc: val('desc')}; attempt(s => Core.saveProgram(s, p.i, f), said(f.name)); }, programdelete: () => { const p = UI.panel; attempt(s => Core.removeProgram(s, p.i), 'Program removed'); },
    programuse: () => { const n = S().setup.programs[UI.panel.i][0]; attempt(s => Core.setBloc(s, {program: n}), 'You are on ' + n + ' now'); },
    styleform: styleForm, stylesave: () => { const p = UI.panel, f = styleRead(); if (f.bad) return err(f.bad); attempt(s => Core.saveStyle(s, p.i, f), said(f.name)); }, styledelete: () => { const p = UI.panel; attempt(s => Core.removeStyle(s, p.i), 'Progression removed'); },
    stylecopy: () => { const f = styleRead(); if (f.bad) return err(f.bad); let n = f.name + ' copy', k = 2; while (S().setup.styles.some(s => lo(s[0]) === lo(n))) n = f.name + ' copy ' + k++; f.name = n; attempt(s => Core.saveStyle(s, null, f), n + ' made'); }
  });
})();

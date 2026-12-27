'use strict';
// The program screen: days, exercises, progressions, equipment, and starting something new.
(() => {
  const {$, esc, n2, show, close, toast, list, acts, change, draw} = UI;
  const S = () => UI.S, C = () => UI.C, lo = s => str_(s).toLowerCase();
  let part = 'days', find = null;

  // ------------------------------------------------------------ forms
  // fields: {id, label, type: text|num|int|date|select|check, value, options: [[value, text]], help, hide}
  function form(title, sub, fields, buttons, p) {
    const f = x => {
      const id = 'f-' + x.id, help = x.help ? '<small class="help">' + esc(x.help) + '</small>' : '';
      if (x.type === 'check') return '<label class="check"><input type="checkbox" id="' + id + '"' + (x.value ? ' checked' : '') + '><span>' + esc(x.label) + help + '</span></label>';
      const v = x.value === null || x.value === undefined ? '' : x.value;
      const el = x.type === 'select' ? '<select class="field" id="' + id + '">' + x.options.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>'
        : '<input class="field" id="' + id + '" autocomplete="off"' + (x.type === 'date' ? ' type="date"' : x.type === 'num' ? ' inputmode="decimal"' : x.type === 'int' ? ' inputmode="numeric"' : ' maxlength="200"') + ' value="' + esc(v) + '">';
      return '<label class="lab" id="w-' + x.id + '"' + (x.hide ? ' hidden' : '') + '><span class="lt">' + esc(x.label) + '</span>' + el + help + '</label>';
    };
    show('<h2 id="sheet-title">' + esc(title) + '</h2>' + (sub ? '<p class="sub">' + esc(sub) + '</p>' : '') + '<div class="form">' + fields.map(f).join('') + '</div><p class="explain" id="explain"></p><p class="err" id="err" role="alert"></p><div class="row">' +
      buttons.map(b => '<button class="btn' + (b.main ? ' main' : '') + (b.bad ? ' bad' : '') + '" data-act="' + b.act + '">' + esc(b.t) + '</button>').join('') + '</div>', Object.assign({kind: 'form', fields: fields}, p));
  }
  const val = id => $('f-' + id).value.trim();
  // A number, null when empty, NaN when it is not a number.
  const num = id => { const t = val(id).replace(',', '.'); return t === '' ? null : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
  const err = m => { $('err').textContent = m; $('err').scrollIntoView({block: 'nearest'}); };
  // Try a change; a refusal is shown in the form, which stays open.
  function attempt(fn, said) {
    const test = fn(clone_(S()));
    if (!test.ok) { err(test.msg); return false; }
    close(); change(() => fn(S()), said);
    return true;
  }

  // ------------------------------------------------------------ the screen
  UI.program = () => {
    const s = S(), c = C(), u = s.setup, first = Core.dateOf(u.first), last = c.meta[c.meta.length - 1], over = last.finished;
    let h = '<div class="page"><h1>Program</h1><section class="card"><h2>' + esc(s.name) + '</h2><p class="strong">' + esc(u.program) + '</p><p>Bloc ' + (u.bloc || 1) + ': ' + c.cfg.weeks + ' weeks, ' + fmt_(first, 'EEE d MMM') + ' to ' + fmt_(last.end, 'EEE d MMM yyyy') + '</p>' +
      '<div class="row"><button class="btn" data-act="blocform">Change</button><button class="btn' + (over ? ' main' : '') + '" data-act="nextform">Start next bloc</button></div></section>' +
      '<div class="seg" role="group" aria-label="Parts of the program">' + [['days', 'Days'], ['lifts', 'Exercises'], ['rules', 'Progressions'], ['gear', 'Equipment']].map(x => '<button data-act="part" data-v="' + x[0] + '" aria-pressed="' + (part === x[0]) + '">' + x[1] + '</button>').join('') + '</div>';
    if (part === 'days') h += days();
    if (part === 'lifts') h += lifts();
    if (part === 'rules') h += rules();
    if (part === 'gear') h += gear();
    return h + '</div>';
  };
  const line = L => [L.schemeText ? L.schemeText.replace(/x/g, '×') : '', L.style].filter(Boolean).join(' · ');

  function days() {
    const u = S().setup, by = C().cfg.byId;
    let h = '';
    u.grid.forEach((g, i) => {
      const d = i + 1;
      if (!g.on && !g.cardio) return;
      const o = Core.dayOrder(S(), C(), d);
      h += '<section class="card"><header><div><h2>Day ' + d + '</h2><p class="how">' + (g.on ? o.length + (o.length === 1 ? ' exercise' : ' exercises') : 'Cardio only') + (g.on && g.cardio ? ' and cardio' : '') + '</p></div><button class="menu" data-act="dayform" data-v="' + d + '" aria-label="Change day ' + d + '">⋯</button></header>';
      if (g.on) {
        h += '<ul class="rows">' + o.map((id, k) => {
          const L = by[id], p = (g.pairs || []).find(x => x.includes(id));
          return '<li><button class="grow" data-act="dayitem" data-d="' + d + '" data-v="' + id + '"><b>' + esc(L.name) + '</b><small>' + esc(line(L)) + (p ? ' · superset' : '') + '</small></button>' +
            '<button class="sq" data-act="up" data-d="' + d + '" data-v="' + id + '" aria-label="Move ' + esc(L.name) + ' up"' + (k ? '' : ' disabled') + '>↑</button><button class="sq" data-act="down" data-d="' + d + '" data-v="' + id + '" aria-label="Move ' + esc(L.name) + ' down"' + (k < o.length - 1 ? '' : ' disabled') + '>↓</button></li>';
        }).join('') + '</ul><button class="btn dash wide" data-act="picker" data-d="' + d + '">Add an exercise</button>';
      }
      h += '</section>';
    });
    if (!h) h = '<section class="card empty"><h2>No training days yet</h2><p>Add your first day, then put exercises on it.</p></section>';
    const free = u.grid.findIndex(g => !g.on && !g.cardio);
    return h + (free >= 0 ? '<button class="btn dash wide" data-act="addday">Add a training day</button>' : '') + '<p class="foot">Changes count from this week on. Finished weeks and logged sets stay as they are.</p>';
  }
  function lifts() {
    const ls = C().cfg.lifts.slice().sort((a, b) => a.name.localeCompare(b.name)), where = {};
    S().setup.grid.forEach((g, i) => g.ids.forEach(id => { if (id && g.on) (where[id] = where[id] || []).push(i + 1); }));
    return '<section class="card">' + (ls.length ? list(ls.map(L => ({act: 'liftform', v: L.id, t: L.name, s: line(L) + ' · ' + (where[L.id] ? (where[L.id].length > 1 ? 'days ' : 'day ') + where[L.id].join(', ') : 'on no day')}))) : '<p>No exercises yet.</p>') + '</section><button class="btn dash wide" data-act="picker" data-d="0">New exercise</button>';
  }
  function rules() {
    const u = S().setup;
    return '<section class="card"><h2>Progressions</h2><p>How an exercise gets heavier. Every exercise can have its own. Change one, or make your own.</p>' + list(u.styles.map((s, i) => ({act: 'styleform', v: i, t: s[0], s: s[4]}))) + '<button class="btn dash wide" data-act="styleform" data-v="new">New progression</button></section>' +
      '<section class="card"><h2>Ready-made sets</h2><p>For exercises without a progression of their own: one choice for the whole program.</p>' + list(u.programs.map((p, i) => ({act: 'programform', v: i, t: p[0], s: lo(p[0]) === lo(u.program) ? 'You are on this one' : p[4], on: lo(p[0]) === lo(u.program)}))) + '<button class="btn dash wide" data-act="programform" data-v="new">New set</button></section>';
  }
  function gear() {
    return '<section class="card"><p>The step is how much an exercise on this equipment goes up at a time.</p>' + list(S().setup.equip.map((e, i) => ({act: 'gearform', v: i, t: e[0], s: e[1] ? 'Step ' + n2(e[1]) + ' kg' : 'No weight'}))) + '<button class="btn dash wide" data-act="gearform" data-v="new">New equipment</button></section>';
  }

  // ------------------------------------------------------------ the bloc, the next bloc, a new program
  function blocForm() {
    const u = S().setup;
    form('Change this bloc', '', [
      {id: 'name', label: 'Name', type: 'text', value: S().name},
      {id: 'program', label: 'Progressions', type: 'select', value: u.program, options: u.programs.map(p => [p[0], p[0]]), help: 'Exercises that follow the program change with it. One with its own progression keeps it. A new progression starts without a weight until you log.'},
      {id: 'weeks', label: 'Weeks', type: 'int', value: u.weeks}, {id: 'first', label: 'First day', type: 'date', value: u.first, help: 'Week 1 runs to the Sunday after it.'},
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
  function newProgram() {
    show('<h2 id="sheet-title">Make a new program</h2><p class="sub">Pick a week to start from. You can change everything afterwards.</p>' + list(Lib.TEMPLATES.map(t => ({act: 'template', v: t.id, t: t.name, s: t.sub}))), {kind: 'new'});
  }
  function templateForm(b) {
    const t = Lib.TEMPLATES.find(x => x.id === b.dataset.v), now = new Date(), had = S() && !S().sample;
    form(t.name, had ? 'This replaces the program you have now. Your history and bests stay.' : '', [
      {id: 'name', label: 'Name', type: 'text', value: t.id === 'none' ? 'My program' : t.name},
      {id: 'program', label: 'How it gets heavier', type: 'select', value: t.program, options: PROGRAM_PRESETS.map(p => [p[0], p[0] + ': ' + p[4].replace(/\.$/, '')])},
      {id: 'weeks', label: 'Weeks', type: 'int', value: 8}, {id: 'first', label: 'First day', type: 'date', value: Core.isoOf(now)}],
    [{act: 'close', t: 'Cancel'}, {act: 'templatesave', t: 'Make it', main: true}], {tpl: t});
  }
  function templateSave() {
    const t = UI.panel.tpl, f = {name: val('name'), program: val('program'), weeks: num('weeks'), first: val('first')};
    if (!f.name) return err('Give the program a name.');
    if (!(f.weeks >= 1 && f.weeks <= 26 && f.weeks === Math.round(f.weeks))) return err('Weeks: a whole number from 1 to 26.');
    if (!Core.dateOf(f.first)) return err('Pick the first day.');
    let st = Core.fromTemplate(t, f);
    if (S() && !S().sample) st = Core.takeOver(S(), C(), st);
    close();
    UI.replace(st).then(() => { part = 'days'; acts.tab({dataset: {tab: st.setup.lifts.length ? 'workout' : 'program'}}); toast(st.setup.lifts.length ? 'Tap a set to fill in your first weights.' : 'Add your first training day.'); });
  }

  // ------------------------------------------------------------ days
  function dayForm(b) {
    const d = Number(b.dataset.v), g = S().setup.grid[d - 1], n = g.ids.filter(Boolean).length;
    show('<h2 id="sheet-title">Day ' + d + '</h2>' + list([{act: 'daycardio', v: d, t: g.cardio ? 'Take cardio off this day' : 'Add cardio to this day'}, {act: 'dayoff', v: d, t: 'Remove this training day', s: n ? 'Its ' + (n === 1 ? 'exercise stays' : n + ' exercises stay') + ' in your exercise list' : ''}]), {kind: 'dayform'});
  }
  function dayItem(b) {
    const d = Number(b.dataset.d), id = b.dataset.v, u = S().setup, L = C().cfg.byId[id], p = (u.grid[d - 1].pairs || []).some(x => x.includes(id));
    show('<h2 id="sheet-title">' + esc(L.name) + '</h2><p class="sub">' + esc(L.style + ': ' + ENGINES[L.engine].describe(L)) + '</p>' + list([{act: 'liftform', v: id, t: 'Edit this exercise'}, {act: 'todaylist', v: id, t: 'Move to another day', s: 'Every week'},
      ...(p ? [{act: 'itemunpair', v: id, t: 'Stop the superset'}] : []), {act: 'offday', v: id, t: 'Take it off day ' + d}]), {kind: 'item', d: d, id: id});
  }
  function toDayList() {
    const p = UI.panel, g = S().setup.grid;
    show('<h2 id="sheet-title">Move ' + esc(C().cfg.byId[p.id].name) + ' to</h2>' + list(g.map((x, i) => ({x: x, d: i + 1})).filter(o => !o.x.ids.includes(p.id)).map(o => ({act: 'todayto', v: o.d, t: 'Day ' + o.d, s: o.x.on ? o.x.ids.filter(Boolean).map(id => C().cfg.byId[id].name).join(', ') || 'Empty' : 'No training day yet'}))), {kind: 'today', d: p.d, id: p.id});
  }

  // ------------------------------------------------------------ picking an exercise: yours, the list, or a new one
  function picker(d) {
    find = {d: d};
    show('<h2 id="sheet-title">' + (d ? 'Add to day ' + d : 'New exercise') + '</h2><label class="lab">Search or type a new name<input class="field" id="find" maxlength="60" autocomplete="off"></label><div id="found"></div>', {kind: 'picker', d: d});
    found();
  }
  function found() {
    const el = $('found'); if (!el || !find) return;
    const raw = $('find').value.replace(/\s+/g, ' ').trim(), q = raw.toLowerCase(), words = q.split(' '), ok = (n, m) => words.every(w => (n + ' ' + m).toLowerCase().includes(w));
    const mine = C().cfg.lifts, on = find.d ? S().setup.grid[find.d - 1].ids : [];
    const a = find.d ? mine.filter(L => !on.includes(L.id) && ok(L.name, History.musclesOf(S(), L.id)[0])).map(L => ({act: 'pickmine', v: L.id, t: L.name, s: 'In your program'})) : [];
    const b = Lib.EX.filter(x => !C().cfg.byName[x.name.toLowerCase()] && ok(x.name, x.muscle)).sort((x, y) => x.name.localeCompare(y.name)).map(x => ({act: 'picklib', v: x.name, t: x.name, s: x.muscle + (x.also ? ', ' + x.also.toLowerCase() : '') + ' · ' + x.equip.replace(/ \(.*/, '')}));
    const known = q && (C().cfg.byName[q] || Lib.byName[q]);
    el.innerHTML = (q && !known ? '<button class="btn dash wide" data-act="picknew">Make “' + esc(raw) + '”</button>' : '') + list(a.concat(b)) + (a.length + b.length ? '' : '<p class="sub">Nothing in the list matches.</p>');
  }
  UI.oninput = e => {
    if (e.target.id === 'find') found();
    if (UI.panel && UI.panel.live) UI.panel.live(e.target.id);
  };
  document.addEventListener('change', e => { if (UI.panel && UI.panel.live && e.target.id.startsWith('f-')) UI.panel.live(e.target.id); });

  // ------------------------------------------------------------ one exercise
  function liftForm(id, base, d) {
    const u = S().setup, l = id ? u.lifts.find(x => x.id === id) : base, m = id ? History.musclesOf(S(), id) : [l.muscle || '', l.also || ''], st = id ? Core.styleOf(S(), l.tier, l.prog) : Core.styleOf(S(), l.tier, 'Program');
    const none = [['', 'Not filled in']].concat(Lib.MUSCLES.map(x => [x, x]));
    form(id ? l.name : 'New exercise', '', [
      {id: 'name', label: 'Name', type: 'text', value: l.name},
      {id: 'prog', label: 'Progression', type: 'select', value: l.prog && lo(l.prog) !== 'program' ? (u.styles.find(s => lo(s[0]) === lo(l.prog)) || ['Program'])[0] : 'Program', options: [['Program', 'Follow the program (' + u.program + ')']].concat(u.styles.map(s => [s[0], s[0]]))},
      {id: 'tier', label: 'How important', type: 'select', value: l.tier, options: [['T1', 'Main lift'], ['T2', 'Second lift'], ['T3', 'Small exercise']], help: 'Decides the suggested rest, and what stays when you are short on time.'},
      {id: 'scheme', label: 'Sets × reps', type: 'text', value: Core.shownScheme(l, st)},
      {id: 'equip', label: 'Equipment', type: 'select', value: l.equip, options: [['', 'Not filled in']].concat(u.equip.map(e => [e[0], e[0]]))},
      {id: 'inc', label: 'Step in kg', type: 'num', value: l.inc, help: 'How much it goes up at a time.'},
      {id: 'startKg', label: 'Start weight in kg', type: 'num', value: l.startKg, help: 'Used until you log this exercise. Leave it empty to find your weight in the first workout.'},
      {id: 'startTm', label: 'Training max or 1RM in kg', type: 'num', value: l.startTm}, {id: 'startStage', label: 'Start at stage', type: 'int', value: l.startStage},
      {id: 'muscle', label: 'Main muscle', type: 'select', value: m[0], options: none}, {id: 'also', label: 'Also trains (counts half)', type: 'select', value: m[1], options: none},
      {id: 'rest', label: 'Rest after a set', type: 'select', value: isNum_(l.rest) ? l.rest : '', options: [['', S().prefs.autoRest === false ? 'As in settings' : 'Suggested (' + UI.clockT(Coach.suggested(S(), id, l.tier, l.name)) + ')'], [0, 'No timer']].concat([...new Set([30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300, 360].concat(l.rest > 0 ? [l.rest] : []))].sort((a, b) => a - b).map(s => [s, Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')]))},
      {id: 'tip', label: 'Reminder', type: 'text', value: l.tip || '', help: 'Always shown with the exercise, such as "Seat 4, narrow grip".'}],
    (id ? [{act: 'liftdelete', t: 'Remove', bad: true}] : [{act: 'close', t: 'Cancel'}]).concat([{act: 'liftsave', t: 'Save', main: true}]), {id: id, d: d, l: l, live: x => liftLive(x)});
    liftLive('');
  }
  // Fields that do not matter for the chosen progression are hidden, and the rule is spelled out.
  function liftLive(from) {
    const p = UI.panel, S1 = Core.styleOf(S(), val('tier'), val('prog'));
    if (!S1) return;
    const recipe = RECIPES.includes(S1.engine), wf = WF[S1.engine];
    $('w-scheme').hidden = recipe;
    $('w-startTm').hidden = !['tm', 'max', 'e1rm'].includes(wf);
    $('w-startStage').hidden = S1.engine !== 'stages';
    if (from === 'f-prog' || from === 'f-tier') $('f-scheme').value = Core.shownScheme(p.l, S1);
    if (from === 'f-equip') { const e = S().setup.equip.find(x => x[0] === val('equip')); if (e) $('f-inc').value = n2(e[1]); }
    if (from === 'f-name' && !p.id) { const m = Lib.muscles(val('name')); if (m[0]) { $('f-muscle').value = m[0]; $('f-also').value = m[1]; } }
    const sc = recipe ? '' : val('scheme') || S1.scheme, inc = num('inc');
    let t = '';
    try { t = recipe || fits_(S1.engine, sc) ? S1.name + ': ' + Core.explain({engine: S1.engine, scheme: sc, opt: S1.opt}, isNum_(inc) && !Number.isNaN(inc) ? inc : 2.5) : 'These sets × reps do not fit ' + S1.name + '. An example that does: ' + exampleScheme_(S1.engine) + '.'; } catch (e) { t = ''; }
    $('explain').textContent = t;
  }
  function liftRead() {
    const f = {name: val('name'), prog: val('prog'), tier: val('tier'), scheme: val('scheme').replace(/×/g, 'x'), equip: val('equip'), inc: num('inc'), startKg: num('startKg'), startTm: num('startTm'), startStage: num('startStage'),
      muscle: val('muscle'), also: val('also'), rest: val('rest') === '' ? null : Number(val('rest')), tip: val('tip')};
    if (['startKg', 'startTm', 'startStage'].some(k => Number.isNaN(f[k]))) { err('A start value must be a number, or empty.'); return null; }
    return f;
  }
  function liftSave() {
    const p = UI.panel, f = liftRead(); if (!f) return;
    if (p.id && !sameLift_(p.l.name, f.name)) {
      const t = Core.saveLift(clone_(S()), p.id, f);
      if (!t.ok) return err(t.msg);
      show('<h2 id="sheet-title">Is it still the same exercise?</h2><p class="sub">You changed ' + esc(p.l.name) + ' to ' + esc(f.name) + '.</p>' + list([{act: 'liftsame', t: 'Same exercise, new name', s: 'Keeps its weights and history'}, {act: 'liftother', t: 'A different exercise', s: 'Starts fresh in the same places. Finished weeks keep showing ' + p.l.name}]), {kind: 'same', id: p.id, f: f});
      return;
    }
    if (p.id) { attempt(s => Core.saveLift(s, p.id, f), f.name + ' saved'); return; }
    attempt(s => { const r = Core.saveLift(s, null, f); return r.ok && p.d ? Core.dayAdd(s, p.d, r.id) : r; }, f.name + (p.d ? ' added to day ' + p.d : ' added'));
  }
  const fromLib = name => {
    const x = Lib.byName[name.toLowerCase()], m = Lib.muscles(name), u = S().setup, e = x && u.equip.find(q => q[0] === x.equip);
    return {name: x ? x.name : name, tier: x ? x.tier : 'T3', prog: 'Program', equip: e ? e[0] : '', inc: e ? e[1] : 2.5, startKg: e && e[1] === 0 ? 0 : null, startTm: null, startStage: null, muscle: m[0], also: m[1]};
  };

  // ------------------------------------------------------------ equipment, programs, progressions
  function gearForm(b) {
    const i = b.dataset.v === 'new' ? null : Number(b.dataset.v), e = i === null ? ['', 2.5] : S().setup.equip[i];
    const bar = i === null ? null : Core.barOf(S(), {equip: e[0]});
    form(i === null ? 'New equipment' : e[0], '', [{id: 'name', label: 'Name', type: 'text', value: e[0]}, {id: 'inc', label: 'Step in kg', type: 'num', value: e[1], help: 'Exercises that use this step follow. One with its own step keeps it.'},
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

  const said = m => m + ' saved', on = f => b => f(b);
  Object.assign(acts, {
    part: b => { part = b.dataset.v; draw(); },
    blocform: blocForm, blocsave: () => { const f = {name: val('name'), program: val('program'), weeks: num('weeks'), first: val('first'), lock: $('f-lock').checked}; if (attempt(s => Core.setBloc(s, f), 'Bloc saved')) { UI.goToday(); draw(); } },
    nextform: nextForm, nextsave: () => { const f = {first: val('first'), weeks: num('weeks')}; if (attempt(s => Core.nextBloc(s, Core.compute(clone_(s), new Date()), f), 'New bloc started')) { UI.goToday(); acts.tab({dataset: {tab: 'workout'}}); } },
    newprogram: newProgram, template: templateForm, templatesave: templateSave,
    addday: () => { const i = S().setup.grid.findIndex(g => !g.on && !g.cardio); change(() => Core.setDay(S(), i + 1, {on: true}), 'Day ' + (i + 1) + ' added'); },
    dayform: dayForm, daycardio: b => { const d = Number(b.dataset.v); close(); change(() => Core.setDay(S(), d, {cardio: !S().setup.grid[d - 1].cardio}), 'Day ' + d + ' changed'); },
    dayoff: b => { const d = Number(b.dataset.v); close(); change(() => { S().setup.grid[d - 1] = {on: false, cardio: false, ids: []}; return {ok: true}; }, 'Day ' + d + ' removed'); },
    dayitem: dayItem, up: b => { change(() => Core.dayMove(S(), C(), Number(b.dataset.d), b.dataset.v, -1)); }, down: b => { change(() => Core.dayMove(S(), C(), Number(b.dataset.d), b.dataset.v, 1)); },
    todaylist: toDayList, todayto: b => { const p = UI.panel, d = Number(b.dataset.v); close(); change(() => { Core.dayRemove(S(), p.d, p.id); return Core.dayAdd(S(), d, p.id); }, 'Moved to day ' + d); },
    offday: () => { const p = UI.panel; close(); change(() => Core.dayRemove(S(), p.d, p.id), 'Taken off day ' + p.d); }, itemunpair: () => { const p = UI.panel; close(); change(() => Core.pair(S(), p.d, p.id, ''), 'No longer a superset'); },
    picker: b => picker(Number(b.dataset.d)), pickmine: b => { const d = find.d; close(); change(() => Core.dayAdd(S(), d, b.dataset.v), 'Added to day ' + d); },
    picklib: b => { const d = find.d, l = fromLib(b.dataset.v); if (!d) { liftForm(null, l, 0); return; } close(); change(() => { const r = Core.saveLift(S(), null, l); return r.ok ? Core.dayAdd(S(), d, r.id) : r; }, l.name + ' added to day ' + d); },
    picknew: () => liftForm(null, fromLib($('find').value.replace(/\s+/g, ' ').trim()), find.d),
    liftform: b => liftForm(b.dataset.v), liftsave: liftSave,
    liftsame: () => { const p = UI.panel; close(); change(() => Core.saveLift(S(), p.id, p.f), said(p.f.name)); }, liftother: () => { const p = UI.panel; close(); change(() => Core.replaceLift(S(), C(), p.id, p.f), p.f.name + ' takes its place'); },
    liftdelete: () => { const p = UI.panel; close(); change(() => Core.removeLift(S(), C(), p.id), p.l.name + ' removed. Its history stays'); },
    gearform: gearForm, gearsave: () => { const p = UI.panel, f = {name: val('name'), inc: num('inc'), bar: num('bar')}; attempt(s => Core.saveEquip(s, p.i, f), said(f.name)); }, geardelete: () => { const p = UI.panel; attempt(s => Core.removeEquip(s, p.i), 'Equipment removed'); },
    programform: programForm, programsave: () => { const p = UI.panel, f = {name: val('name'), T1: val('T1'), T2: val('T2'), T3: val('T3'), desc: val('desc')}; attempt(s => Core.saveProgram(s, p.i, f), said(f.name)); }, programdelete: () => { const p = UI.panel; attempt(s => Core.removeProgram(s, p.i), 'Program removed'); },
    programuse: () => { const n = S().setup.programs[UI.panel.i][0]; attempt(s => Core.setBloc(s, {program: n}), 'You are on ' + n + ' now'); },
    styleform: styleForm, stylesave: () => { const p = UI.panel, f = styleRead(); if (f.bad) return err(f.bad); attempt(s => Core.saveStyle(s, p.i, f), said(f.name)); }, styledelete: () => { const p = UI.panel; attempt(s => Core.removeStyle(s, p.i), 'Progression removed'); },
    stylecopy: () => { const f = styleRead(); if (f.bad) return err(f.bad); let n = f.name + ' copy', k = 2; while (S().setup.styles.some(s => lo(s[0]) === lo(n))) n = f.name + ' copy ' + k++; f.name = n; attempt(s => Core.saveStyle(s, null, f), n + ' made'); }
  });
})();

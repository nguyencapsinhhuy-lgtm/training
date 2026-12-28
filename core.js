'use strict';
// What is stored, and every change you can make to it. No screens here, so the tests can use it too.
const Core = (() => {
  const APP_ID = 'training-tracker';
  const blank = () => ({kg: '', reps: '', note: ''});
  const key = (d, pos) => d + '|' + pos;
  const dateOf = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
  const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

  // The stored setup in the shape the sheet's rules expect.
  function cfgOf(state, today) {
    const u = state.setup, cfg = {today: today, bloc: u.bloc, first: dateOf(u.first), weeks: u.weeks, program: u.program, lock: u.lock !== false};
    cfg.equip = {}; u.equip.forEach(e => { cfg.equip[e[0]] = e[1]; });
    cfg.styles = {}; cfg.styleList = [];
    u.styles.forEach(s => { cfg.styles[s[0].toLowerCase()] = {name: s[0], engine: s[1], scheme: s[2], opt: s[3], desc: s[4]}; cfg.styleList.push(s[0]); });
    cfg.programs = {}; cfg.programList = [];
    u.programs.forEach(p => { cfg.programs[p[0].toLowerCase()] = {name: p[0], T1: p[1], T2: p[2], T3: p[3]}; cfg.programList.push(p[0]); });
    const num = v => (isNum_(v) ? v : null);
    // The same exercise can be there more than once. The rules look exercises up by name, so for them every one has a name of its own.
    const had = {}, call = {}; cfg.twins = {};
    u.lifts.forEach(l => { const k = str_(l.name).toLowerCase(); if (had[k]) cfg.twins[k] = (cfg.twins[k] || [had[k]]).concat([l.id]); else had[k] = l.id; call[l.id] = had[k] === l.id ? l.name : l.name + '\u0001' + l.id; });
    cfg.lifts = u.lifts.map(l => ({id: l.id, name: call[l.id], tier: l.tier || 'T3', prog: l.prog || '', scheme: l.scheme || '', equip: l.equip || '',
      inc: l.inc || 0, startKg: num(l.startKg), startTm: num(l.startTm), startStage: num(l.startStage), carry: l.carry || '', memoRaw: l.memo || ''}));
    cfg.grid = u.grid.map((g, i) => ({day: i + 1, on: !!g.on, cardio: !!g.cardio, slots: g.ids.map(id => call[id] || '')}));
    resolve_(cfg);
    cfg.lifts.forEach((L, i) => { L.name = u.lifts[i].name; u.lifts[i].scheme = L.schemeText; u.lifts[i].memo = L.memoOut; });
    return cfg;
  }

  const back = (d, days) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - days, d.getHours());
  // Works out every week and keeps what each open week looks like, so that it stays as it was once it is finished.
  function compute(state, today) {
    const cfg = cfgOf(state, today || new Date());
    const data = {weeks: state.weeks};
    const meta = weeksMeta_(cfg, data, cfg.today);
    // The program lay still for a while: the weeks before that keep the dates they really had.
    (state.setup.gaps || []).forEach(g => meta.forEach(m => { if (m.n < g.n && m.start) { m.start = back(m.start, g.d); m.end = back(m.end, g.d); } }));
    const sim = simulate_(cfg, meta, data);
    lastTimes(cfg, meta, sim);
    const weeks = {};
    meta.forEach(m => {
      const wk = sim.weeks[m.n], old = state.weeks[m.n];
      if (wk.locked) { weeks[m.n] = old; return; }
      const w = weeks[m.n] = {n: m.n, ops: (old && old.ops) || [], unlock: !!(old && old.unlock), slots: {}, cardio: {}, dayShown: {}};
      wk.days.forEach(day => {
        w.dayShown[day.d] = true;
        if (day.cardio) {
          const c = day.cardioLog || blank();
          w.cardio[day.d] = Object.assign(blank(), {kg: c.kg, reps: c.reps, note: c.note, at: c.at, logged: !!c.logged,
            lastShown: day.cardioLast ? {kg: day.cardioLast.kg, reps: day.cardioLast.reps, note: day.cardioLast.note} : null}, c.c ? {c: c.c} : null);
        }
        day.slots.forEach(s => {
          const len = Math.max(s.p.sets.length, lastLogged(s.logs) + 1), logs = [];
          for (let i = 0; i < len; i++) logs.push(Object.assign(blank(), s.logs[i]));
          w.slots[key(day.d, s.pos)] = {d: day.d, pos: s.pos, id: s.id, name: s.name, tier: s.tier, logs: logs, logged: hasLog(logs),
            target: s.p.sets.map(t => ({kg: t.kg, reps: t.reps})), lastShown: clone_(s.last || []), p: clone_(s.p)};
        });
      });
    });
    // Weeks past the end of the bloc (it was made shorter) are kept, not thrown away.
    Object.keys(state.weeks).forEach(n => { if (!weeks[n]) weeks[n] = state.weeks[n]; });
    state.weeks = weeks;
    return {cfg: cfg, meta: meta, sim: sim, current: currentWeek_(meta)};
  }
  // 'Last time' is the last time you did the exercise, also when that was another one of the same name.
  function lastTimes(cfg, meta, sim) {
    if (!Object.keys(cfg.twins).length) return;
    const seen = {}, key = s => { const L = cfg.byId[s.id], k = str_(L ? L.name : s.id.replace(/^~/, '')).toLowerCase(); return cfg.twins[k] ? k : ''; };
    Object.keys(cfg.twins).forEach(k => cfg.twins[k].forEach(id => { const c = parseJSON_(cfg.byId[id].carry, null); if (!seen[k] && c && c.last && c.last.length) seen[k] = c.last[c.last.length - 1]; }));
    meta.forEach(m => { const wk = sim.weeks[m.n]; wk.days.forEach(day => {
      if (!wk.locked) day.slots.forEach(s => { const k = key(s); if (k && seen[k]) s.last = seen[k]; });
      day.slots.forEach(s => { const k = key(s); if (k && hasLog(s.logs)) seen[k] = s.logs; });
    }); });
  }
  const hasLog = logs => (logs || []).some(l => l && (isNum_(l.kg) || isNum_(l.reps)));
  function lastLogged(logs) { let k = -1; (logs || []).forEach((l, i) => { if (l && (isNum_(l.kg) || isNum_(l.reps) || str_(l.note) !== '')) k = i; }); return k; }

  const no = msg => ({ok: false, msg: msg});
  const yes = (extra) => Object.assign({ok: true}, extra);

  function checkKg(v) { return v === '' || (isNum_(v) && isFinite(v) && v >= 0 && v <= 1000); }
  function checkReps(v) { return v === '' || (isNum_(v) && v >= 0 && v <= 1000 && v === Math.round(v)); }

  // One set. kg and reps are numbers, or '' for empty.
  function setLog(state, n, d, pos, i, log) {
    const s = state.weeks[n] && state.weeks[n].slots[key(d, pos)];
    if (!s) return no('That exercise is no longer there.');
    if (!checkKg(log.kg)) return no('Weight must be a number of kg from 0 to 1000.');
    if (!checkReps(log.reps)) return no('Reps must be a whole number.');
    while (s.logs.length <= i) s.logs.push(blank());
    const was = s.logs[i].c;
    s.logs[i] = {kg: log.kg, reps: log.reps, note: str_(log.note), at: Date.now()};      // at: when two devices changed the same set, the later one counts
    if (was && was.endsWith('>' + s.id)) s.logs[i].c = was;      // c: a set that came along in a copy; it counts where it was done
    s.logged = hasLog(s.logs);
    return yes();
  }
  function setCardio(state, n, d, log) {
    const w = state.weeks[n];
    if (!w || !w.cardio[d]) return no('There is no cardio on this day.');
    const ok = v => v === '' || (isNum_(v) && isFinite(v) && v >= 0 && v <= 1000);
    if (!ok(log.kg) || !ok(log.reps)) return no('Minutes and km must be numbers.');
    Object.assign(w.cardio[d], {kg: log.kg, reps: log.reps, note: str_(log.note), at: Date.now()});
    w.cardio[d].logged = str_(log.kg) !== '' || str_(log.reps) !== '' || str_(log.note) !== '';
    return yes();
  }

  const slotOf = (state, n, d, pos) => (state.weeks[n] ? state.weeks[n].slots[key(d, pos)] : null);
  const onDay = (state, n, d, id) => Object.values(state.weeks[n].slots).some(s => s.d === d && s.id === id);
  const push = (state, n, op) => { state.weeks[n].ops = state.weeks[n].ops.concat([op]); return yes(); };
  const stays = s => no(s.name + ' has logged sets this week, so it stays where it is. Clear its sets first.');

  function swap(state, n, d, pos, to) {
    const s = slotOf(state, n, d, pos);
    if (!s) return no('That exercise is no longer there.');
    if (s.logged) return stays(s);
    if (to === s.id) return yes();
    if (onDay(state, n, d, to)) return no('That exercise is already on this day.');
    return push(state, n, {t: 'swap', d: d, pos: pos, out: s.id, in: to});
  }
  function move(state, n, d, pos, to) {
    const s = slotOf(state, n, d, pos);
    if (!s) return no('That exercise is no longer there.');
    if (s.logged) return stays(s);
    if (to === d) return yes();
    if (onDay(state, n, to, s.id)) return no(s.name + ' is already on day ' + to + '.');
    return push(state, n, {t: 'move', id: s.id, from: d, pos: pos, to: to});
  }
  function add(state, n, d, id) {
    if (onDay(state, n, d, id)) return no('That exercise is already on this day.');
    return push(state, n, {t: 'add', d: d, id: id});
  }
  // Takes away an exercise you added this week.
  function removeAdded(state, n, d, pos) {
    const s = slotOf(state, n, d, pos), w = state.weeks[n];
    if (!s) return no('That exercise is no longer there.');
    if (s.logged) return stays(s);
    const i = w.ops.findIndex(o => o.t === 'add' && o.d === d && o.id === s.id);
    if (i < 0) return no('Only exercises you added this week can be removed.');
    w.ops = w.ops.filter((o, j) => j !== i);
    return yes();
  }
  const wasAdded = (state, n, d, id) => state.weeks[n].ops.some(o => o.t === 'add' && o.d === d && o.id === id);
  // This week only. style '' or 'Normal' = the usual progression.
  function progression(state, n, d, pos, style) {
    const s = slotOf(state, n, d, pos);
    if (!s) return no('That exercise is no longer there.');
    return push(state, n, {t: 'style', scope: 'slot', d: d, pos: pos, style: style || 'Normal', id: s.id});
  }
  // Your own target: this week and the weeks after follow it. v null = back to the worked-out target.
  function target(state, n, d, pos, set, field, v) {
    const s = slotOf(state, n, d, pos), w = state.weeks[n];
    if (!s) return no('That exercise is no longer there.');
    if (v !== null && !(field === 'kg' ? checkKg(v) : checkReps(v))) return no('That target is not a number I can use.');
    const op = {t: 'target', d: d, pos: pos, id: s.id, set: set};
    op[field] = v;
    w.ops = w.ops.filter(o => !(o.t === 'target' && o.d === d && o.pos === pos && o.id === s.id && o.set === set && (field in o))).concat([op]);
    return yes();
  }
  function unlock(state, n, on) { state.weeks[n].unlock = !!on; return yes(); }

  // Is this a backup of this app that can be opened? Tried out on a copy first.
  function readBackup(text) {
    let x;
    try { x = JSON.parse(text); } catch (e) { return no('This file is not a training backup.'); }
    if (!x || x.app !== APP_ID || !x.setup || !Array.isArray(x.setup.lifts) || !Array.isArray(x.setup.grid)) return no('This file is not a training backup.');
    if (x.v > 3) return no('This backup comes from a newer version of the app. Update the app first.');
    if (!x.weeks || typeof x.weeks !== 'object') x.weeks = {};
    try { Core.normal(x); compute(clone_(x)); } catch (e) { return no('This backup is damaged and was not opened.'); }
    return yes({state: x});
  }
  const countSets = state => Object.values(state.weeks).reduce((a, w) => a + Object.values(w.slots).reduce((b, s) => b + s.logs.filter(l => isNum_(l.kg) || isNum_(l.reps)).length, 0), 0);

  function emptyState(name, setup) {
    return {app: APP_ID, v: 2, name: name, setup: Object.assign({bloc: 1, lock: true, equip: clone_(EQUIP_PRESETS), styles: clone_(STYLE_PRESETS),
      programs: clone_(PROGRAM_PRESETS)}, setup), weeks: {}, past: [], times: {}, body: [], prefs: {rest: 120, sound: true, bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25]}, lastBackup: 0, changed: 0};
  }

  // Made-up program with two logged weeks, to try the app with.
  function sample(today) {
    const t = today || new Date(), mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() || 7) - 1) - 14);
    const L = (id, name, tier, equip, inc, startKg, prog, scheme) => ({id: id, name: name, tier: tier, equip: equip, inc: inc, startKg: startKg, prog: prog || 'Program', scheme: scheme || ''});
    const D = 'Double progression';
    const st = emptyState('Sample program', {first: isoOf(mon), weeks: 8, program: 'GZCLP', lifts: [
      L('A1', 'Barbell Squat', 'T1', 'Barbell lower (2.5 kg per side)', 5, 60),
      L('A2', 'Bench Press', 'T1', 'Barbell upper (1.25 kg per side)', 2.5, 45),
      L('A3', 'Deadlift', 'T1', 'Barbell lower (2.5 kg per side)', 5, 80),
      L('A4', 'Romanian Deadlift', 'T2', 'Barbell lower (2.5 kg per side)', 5, 50),
      L('A5', 'Lat Pulldown', 'T2', 'Cable stack', 2.5, 40),
      L('A6', 'Overhead Press', 'T2', 'Barbell upper (1.25 kg per side)', 2.5, 25),
      L('A7', 'Dumbbell Row', 'T2', 'Dumbbell (next DB up)', 2, 20, D, '3x8-12'),
      L('A8', 'Bicep Curl', 'T3', 'Dumbbell', 1, 10, D, '3x8-12'),
      L('A9', 'Lateral Raise', 'T3', 'Dumbbell', 1, 7, D, '3x10-15'),
      L('A10', 'Tricep Pushdown', 'T3', 'Cable stack', 2.5, 20),
      L('A11', 'Leg Press', 'T2', 'Plate-loaded machine', 5, 100, D, '3x8-12'),
      L('A12', 'Pull-up', 'T2', 'Bodyweight', 0, 0, D, '3x5-10')
    ], grid: [
      {on: true, cardio: false, ids: ['A1', 'A6', 'A5', 'A8']},
      {on: true, cardio: true, ids: ['A2', 'A4', 'A7', 'A10']},
      {on: true, cardio: false, ids: ['A3', 'A11', 'A12', 'A9']},
      {on: false, cardio: false, ids: []}, {on: false, cardio: false, ids: []}, {on: false, cardio: false, ids: []}, {on: false, cardio: false, ids: []}]});
    st.sample = true;
    for (let n = 1; n <= 2; n++) {
      const at = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + (n - 1) * 7 + 2);
      compute(st, at);
      Object.values(st.weeks[n].slots).forEach(s => s.p.sets.forEach((x, i) => {
        const miss = (s.id === 'A6' && n === 2 && i === 2) || (s.id === 'A8' && n === 1 && i === 2);
        setLog(st, n, s.d, s.pos, i, {kg: x.kg, reps: x.reps + (x.amrap ? 4 : 0) - (miss ? 1 : 0), note: ''});
      }));
      setCardio(st, n, 2, {kg: 20 + n * 5, reps: 3 + n, note: ''});
      compute(st, at);
    }
    return st;
  }

  return {APP_ID, compute, cfgOf, setLog, setCardio, swap, move, add, removeAdded, wasAdded, progression, target, unlock, readBackup, countSets,
    emptyState, sample, hasLog, isoOf, dateOf, key};
})();

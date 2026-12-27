'use strict';
// Changing the program itself. Same rules as the sheet's Setup: finished weeks stay, open weeks follow at once.
(() => {
  const no = msg => ({ok: false, msg: msg}), yes = x => Object.assign({ok: true}, x);
  const lo = s => str_(s).toLowerCase();
  const clean = s => str_(s).replace(/\s+/g, ' ').slice(0, 60);
  const openWeeks = (state, C) => Object.values(state.weeks).filter(w => !(C.sim.weeks[w.n] && C.sim.weeks[w.n].locked));

  // Fills in what an older backup does not have yet.
  function normal(state) {
    state.prefs = Object.assign({rest: 120, sound: true, bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25]}, state.prefs);
    ['past', 'body'].forEach(k => { if (!Array.isArray(state[k])) state[k] = []; });
    if (!state.times || typeof state.times !== 'object') state.times = {};
    // short: workouts made shorter; hush: advice you closed.
    ['short', 'hush'].forEach(k => { if (!state[k] || typeof state[k] !== 'object') state[k] = {}; });
    if ((state.v || 1) < 2) {
      const u = state.setup, has = l => l.some(x => lo(x[0]) === lo(ADAPT));
      if (u && Array.isArray(u.styles) && Array.isArray(u.programs)) { if (!has(u.styles)) { u.styles.unshift(clone_(STYLE_PRESETS[0])); if (!has(u.programs)) u.programs.unshift(clone_(PROGRAM_PRESETS[0])); } }
      state.v = 2;
    }
    return state;
  }

  // ---- exercises
  function newId(state) {
    let max = 0;
    const see = id => { const m = /^L(\d+)$/.exec(id || ''); if (m) max = Math.max(max, Number(m[1])); };
    state.setup.lifts.forEach(l => see(l.id));
    Object.values(state.weeks).forEach(w => Object.values(w.slots).forEach(s => see(s.id)));
    state.past.forEach(b => b.sessions.forEach(s => see(s.id)));
    return 'L' + (max + 1);
  }
  // The progression a lift would use with this tier and choice.
  function styleOf(state, tier, prog) {
    const u = state.setup, own = prog && lo(prog) !== 'program';
    let name = prog;
    if (!own) { const p = u.programs.find(x => lo(x[0]) === lo(u.program)); name = p ? p[{T1: 1, T2: 2, T3: 3}[tier] || 3] : ''; }
    const s = u.styles.find(x => lo(x[0]) === lo(name));
    return s ? {name: s[0], engine: s[1], scheme: s[2], opt: s[3], desc: s[4]} : null;
  }
  // The sets × reps shown for a lift under a progression: your own for it, or its default.
  function shownScheme(l, S) {
    const m = l ? parseJSON_(l.memo, null) || {} : {};
    return S ? (m[S.name] && fits_(S.engine, m[S.name]) ? m[S.name] : S.scheme) : '';
  }
  function checkLift(state, id, f) {
    const u = state.setup, name = clean(f.name);
    if (!name) return no('Give the exercise a name.');
    if (name.charAt(0) === '~') return no('A name cannot start with ~.');
    if (u.lifts.some(l => l.id !== id && lo(l.name) === lo(name))) return no('"' + name + '" is already one of your exercises.');
    const S = styleOf(state, f.tier, f.prog);
    if (!S) return no('Pick a progression from the list.');
    if (!(isNum_(f.inc) && f.inc >= 0 && f.inc <= 100)) return no('The step must be a number of kg, such as 2.5.');
    const eq = u.equip.find(e => lo(e[0]) === lo(f.equip));
    if (f.inc === 0 && !(eq && eq[1] === 0)) return no('The step must be above 0, such as 2.5.');
    for (const k of ['startKg', 'startTm']) if (f[k] !== undefined && f[k] !== null && !(isNum_(f[k]) && f[k] >= 0 && f[k] <= 1000)) return no('A start weight must be a number of kg, or empty.');
    if (f.scheme !== undefined && f.scheme && RECIPES.indexOf(S.engine) < 0 && f.scheme !== S.scheme && !fits_(S.engine, f.scheme)) return no('"' + f.scheme + '" does not fit ' + S.name + '. An example that does: ' + exampleScheme_(S.engine) + '.');
    if (isNum_(f.startStage)) { const n = S.engine === 'stages' ? srList_(f.scheme || S.scheme).length : 0; if (n && !(f.startStage === Math.round(f.startStage) && f.startStage >= 1 && f.startStage <= n)) return no('The start stage must be a whole number from 1 to ' + n + '.'); }
    return yes({S: S, name: name});
  }
  function put(l, f, r) {
    const shown = shownScheme(l, r.S);
    l.name = r.name;
    ['tier', 'prog', 'equip', 'inc', 'startKg', 'startTm', 'startStage', 'muscle', 'also', 'rest', 'tip'].forEach(k => { if (f[k] !== undefined) l[k] = f[k]; });
    // Only sets × reps that you changed count as your own.
    if (f.scheme !== undefined && RECIPES.indexOf(r.S.engine) < 0 && f.scheme !== shown) {
      const m = parseJSON_(l.memo, null);
      if (!m || m._shown === undefined) l.scheme = f.scheme;
      else { if (!f.scheme) delete m[r.S.name]; else m[r.S.name] = f.scheme; l.memo = JSON.stringify(m); l.scheme = m._shown; }
    }
    return l;
  }
  function saveLift(state, id, f) {
    const r = checkLift(state, id, f);
    if (!r.ok) return r;
    if (id) { put(state.setup.lifts.find(l => l.id === id), f, r); return yes({id: id}); }
    const l = put({id: newId(state), tier: 'T3', prog: 'Program', scheme: '', equip: '', inc: 2.5, startKg: null, startTm: null, startStage: null, carry: '', memo: ''}, f, r);
    state.setup.lifts.push(l);
    return yes({id: l.id});
  }
  const touches = (o, id) => o.id === id || o.out === id || o.in === id;
  // Another exercise takes this one's places. It starts fresh; finished weeks keep showing the old one.
  function replaceLift(state, C, id, f) {
    const r = checkLift(state, id, f);
    if (!r.ok) return r;
    const u = state.setup, i = u.lifts.findIndex(l => l.id === id), nid = newId(state);
    u.lifts[i] = put({id: nid, tier: 'T3', prog: 'Program', scheme: '', equip: '', inc: 2.5, startKg: null, startTm: null, startStage: null, carry: '', memo: ''}, f, r);
    u.grid.forEach(g => { g.ids = g.ids.map(x => (x === id ? nid : x)); ['order', 'pairs'].forEach(k => { if (g[k]) g[k] = JSON.parse(JSON.stringify(g[k]).split('"' + id + '"').join('"' + nid + '"')); }); });
    openWeeks(state, C).forEach(w => { w.ops = w.ops.filter(o => !touches(o, id)); });
    return yes({id: nid});
  }
  function removeLift(state, C, id) {
    const u = state.setup;
    u.lifts = u.lifts.filter(l => l.id !== id);
    u.grid.forEach((g, i) => { if (g.ids.includes(id)) dayRemove(state, i + 1, id); });
    openWeeks(state, C).forEach(w => { w.ops = w.ops.filter(o => !touches(o, id)); });
    return yes();
  }

  // ---- training days. An exercise keeps its place number, so this week's own changes stay with it; order is only for show.
  function setDay(state, d, f) {
    const g = state.setup.grid[d - 1];
    if (f.on !== undefined) g.on = !!f.on;
    if (f.cardio !== undefined) g.cardio = !!f.cardio;
    return yes();
  }
  function dayAdd(state, d, id) {
    const g = state.setup.grid[d - 1];
    if (g.ids.includes(id)) return no('That exercise is already on this day.');
    if (g.ids.filter(Boolean).length >= 15) return no('A day can hold up to 15 exercises.');
    g.ids.push(id); g.on = true;
    if (g.order) g.order.push(id);
    return yes();
  }
  function dayRemove(state, d, id) {
    const g = state.setup.grid[d - 1];
    g.ids = g.ids.map(x => (x === id ? '' : x));
    while (g.ids.length && !g.ids[g.ids.length - 1]) g.ids.pop();
    if (g.order) g.order = g.order.filter(x => x !== id);
    if (g.pairs) g.pairs = g.pairs.filter(p => !p.includes(id));
    return yes();
  }
  function dayOrder(state, C, d) {
    const g = state.setup.grid[d - 1], L = C.cfg.byId;
    const ids = g.ids.filter(Boolean);
    if (g.order) return g.order.filter(x => ids.includes(x)).concat(ids.filter(x => !g.order.includes(x)));
    return ids.map((id, i) => ({id: id, i: i})).sort((a, b) => (C.cfg.tiered ? rank_(L[a.id].tier) - rank_(L[b.id].tier) : 0) || a.i - b.i).map(x => x.id);
  }
  function dayMove(state, C, d, id, by) {
    const o = dayOrder(state, C, d), i = o.indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= o.length) return no('It is already at the ' + (by < 0 ? 'top.' : 'bottom.'));
    o.splice(i, 1); o.splice(j, 0, id);
    state.setup.grid[d - 1].order = o;
    return yes();
  }
  // Two exercises done in turns. other '' = no longer.
  function pair(state, d, id, other) {
    const g = state.setup.grid[d - 1];
    g.pairs = (g.pairs || []).filter(p => !p.includes(id) && !p.includes(other));
    if (other) g.pairs.push([id, other]);
    return yes();
  }

  // ---- the bloc
  function lastLogged(state) {
    return Object.values(state.weeks).reduce((n, w) => (Object.values(w.slots).some(s => s.logged) || Object.values(w.cardio).some(c => c.logged) ? Math.max(n, w.n) : n), 0);
  }
  function setBloc(state, f) {
    const u = state.setup;
    if (f.name !== undefined && !clean(f.name)) return no('Give the program a name.');
    if (f.weeks !== undefined) {
      if (!(isNum_(f.weeks) && f.weeks === Math.round(f.weeks) && f.weeks >= 1 && f.weeks <= 26)) return no('Weeks: a whole number from 1 to 26.');
      const l = lastLogged(state);
      if (f.weeks < l) return no('Week ' + l + ' has logged sets, so the bloc keeps at least ' + l + ' weeks.');
    }
    if (f.first !== undefined && !Core.dateOf(f.first)) return no('Pick the first day.');
    if (f.program !== undefined && !u.programs.some(p => p[0] === f.program)) return no('Pick a program from the list.');
    if (f.name !== undefined) state.name = clean(f.name);
    ['weeks', 'first', 'program', 'lock'].forEach(k => { if (f[k] !== undefined) u[k] = f[k]; });
    return yes();
  }

  // ---- equipment
  function saveEquip(state, i, f) {
    const u = state.setup, name = clean(f.name);
    if (!name) return no('Give the equipment a name.');
    if (u.equip.some((e, j) => j !== i && lo(e[0]) === lo(name))) return no('"' + name + '" is already in the list.');
    if (!(isNum_(f.inc) && f.inc >= 0 && f.inc <= 100)) return no('The step must be a number of kg, such as 2.5.');
    if (f.bar !== null && !(isNum_(f.bar) && f.bar >= 0 && f.bar <= 100)) return no('The bar must be a number of kg, or empty.');
    if (i === null) { u.equip.push([name, f.inc, f.bar]); return yes(); }
    const was = u.equip[i];
    u.lifts.forEach(l => {
      if (lo(l.equip) !== lo(was[0])) return;
      l.equip = name;
      if (l.inc === was[1]) l.inc = f.inc;       // a step you chose yourself stays
    });
    u.equip[i] = [name, f.inc, f.bar];
    return yes();
  }
  function removeEquip(state, i) {
    const u = state.setup, users = u.lifts.filter(l => lo(l.equip) === lo(u.equip[i][0])).map(l => l.name);
    if (users.length) return no('Used by ' + users.join(', ') + '. Pick other equipment there first.');
    u.equip.splice(i, 1);
    return yes();
  }
  // Weight of the bar for the plate calculator; null = no plates. 0 = plates without a bar.
  function barOf(state, l) {
    const e = l && state.setup.equip.find(x => lo(x[0]) === lo(l.equip));
    if (!e) return null;
    if (e.length > 2 && e[2] !== undefined) return e[2];
    return /barbell/i.test(e[0]) ? state.prefs.bar : /plate.?loaded/i.test(e[0]) ? 0 : null;
  }

  // ---- programs and progressions
  function saveProgram(state, i, f) {
    const u = state.setup, name = clean(f.name);
    if (!name || lo(name) === 'program') return no('Give the program a name of its own.');
    if (u.programs.some((p, j) => j !== i && lo(p[0]) === lo(name))) return no('"' + name + '" is already in the list.');
    if (![f.T1, f.T2, f.T3].every(x => u.styles.some(s => s[0] === x))) return no('Pick a progression for each tier.');
    const row = [name, f.T1, f.T2, f.T3, str_(f.desc)];
    if (i === null) { u.programs.push(row); return yes(); }
    if (lo(u.program) === lo(u.programs[i][0])) u.program = name;
    u.programs[i] = row;
    return yes();
  }
  function removeProgram(state, i) {
    const u = state.setup;
    if (lo(u.programs[i][0]) === lo(u.program)) return no('This is the program you are on. Switch to another one first.');
    u.programs.splice(i, 1);
    return yes();
  }
  function saveStyle(state, i, f) {
    const u = state.setup, name = clean(f.name);
    if (!name || ['program', 'normal'].includes(lo(name))) return no('Give the progression a name of its own.');
    if (u.styles.some((s, j) => j !== i && lo(s[0]) === lo(name))) return no('"' + name + '" is already in the list.');
    if (!ENGINES[f.engine]) return no('Pick how it works.');
    const recipe = RECIPES.indexOf(f.engine) >= 0, scheme = recipe ? '' : str_(f.scheme) || exampleScheme_(f.engine);
    if (!recipe && !fits_(f.engine, scheme)) return no('"' + scheme + '" does not fit. An example that does: ' + exampleScheme_(f.engine) + '.');
    const row = [name, f.engine, scheme, str_(f.opt), str_(f.desc)];
    if (i === null) { u.styles.push(row); return yes(); }
    const was = u.styles[i];
    u.styles[i] = row;
    if (name !== was[0]) renameStyle(state, was[0], name);
    if (scheme !== was[2] || f.engine !== was[1]) {
      u.lifts.forEach(l => { const m = parseJSON_(l.memo, null); if (m && m[name] !== undefined) { delete m[name]; l.memo = JSON.stringify(m); } });
    }
    return yes();
  }
  // Everything that remembers a progression by its name follows, finished weeks too, so no weight is lost.
  function renameStyle(state, from, to) {
    const u = state.setup, is = x => typeof x === 'string' && lo(x) === lo(from);
    u.programs.forEach(p => { for (let j = 1; j < 4; j++) if (is(p[j])) p[j] = to; });
    const keys = m => { if (m) Object.keys(m).forEach(k => { if (is(k) && k !== to) { m[to] = m[k]; delete m[k]; } }); };
    const st = s => { if (!s) return; if (is(s.style)) s.style = to; if (s.mem) { keys(s.mem); Object.values(s.mem).forEach(x => { if (x && is(x.style)) x.style = to; }); } };
    u.lifts.forEach(l => {
      if (is(l.prog)) l.prog = to;
      const m = parseJSON_(l.memo, null); if (m) { keys(m); l.memo = JSON.stringify(m); }
      const c = parseJSON_(l.carry, null); if (c) { st(c); l.carry = JSON.stringify(c); }
    });
    Object.values(state.weeks).forEach(w => {
      w.ops.forEach(o => { if (o.t === 'style' && is(o.style)) o.style = to; });
      Object.values(w.slots).forEach(s => { if (!s.p) return; ['style', 'disp', 'main', 'ov'].forEach(k => { if (is(s.p[k])) s.p[k] = to; }); st(s.p.st0); });
    });
  }
  function removeStyle(state, i) {
    const u = state.setup, n = u.styles[i][0];
    const users = u.lifts.filter(l => lo(l.prog) === lo(n)).map(l => l.name).concat(u.programs.filter(p => [1, 2, 3].some(j => lo(p[j]) === lo(n))).map(p => 'the program ' + p[0]));
    if (users.length) return no('Used by ' + users.slice(0, 4).join(', ') + (users.length > 4 ? ' and more' : '') + '. Pick another progression there first.');
    u.styles.splice(i, 1);
    return yes();
  }
  // What a progression does, in words, for an exercise that goes up by inc.
  function explain(f, inc) {
    const L = applyFactors_({name: '', inc: inc === undefined ? 2.5 : inc}, f.engine, f.opt);
    L.sc = ENGINES[f.engine].parse(f.scheme || exampleScheme_(f.engine), f.opt, L);
    return ENGINES[f.engine].describe(L);
  }

  // ---- one-week extras
  function skip(state, n, d, pos) {
    const s = state.weeks[n].slots[Core.key(d, pos)];
    if (!s) return no('That exercise is no longer there.');
    if (s.logged) return no(s.name + ' has logged sets. Clear them first.');
    state.weeks[n].ops = state.weeks[n].ops.concat([{t: 'skip', d: d, pos: pos, id: s.id}]);
    return yes();
  }
  function wideStyle(state, n, d, style) {
    state.weeks[n].ops = state.weeks[n].ops.concat([d ? {t: 'style', scope: 'day', d: d, style: style} : {t: 'style', scope: 'week', style: style}]);
    return yes();
  }
  function resetWeek(state, n) { state.weeks[n].ops = []; Object.keys(state.short || {}).forEach(k => { if (k.split('|')[0] === String(n)) delete state.short[k]; }); return yes(); }

  // ---- the next bloc: every weight, stage and rep count carries on; the finished one goes into the history.
  function nextBloc(state, C, f) {
    if (!(isNum_(f.weeks) && f.weeks === Math.round(f.weeks) && f.weeks >= 1 && f.weeks <= 26)) return no('Weeks: a whole number from 1 to 26.');
    if (!Core.dateOf(f.first)) return no('Pick the first day.');
    const u = state.setup;
    state.past.push({bloc: u.bloc, name: state.name, program: u.program, first: u.first, weeks: C.cfg.weeks, sessions: History.current(state, C)});
    u.lifts.forEach(l => {
      const st = C.sim.states[l.id];
      if (st) { l.carry = JSON.stringify(Object.assign({}, st, {last: C.sim.lastLogs[l.id] || null})); l.startKg = l.startTm = l.startStage = null; }
    });
    state.weeks = {}; state.times = {}; state.short = {};
    u.bloc = (u.bloc || 1) + 1; u.first = f.first; u.weeks = f.weeks;
    return yes();
  }

  function fromTemplate(t, f) {
    const st = normal(Core.emptyState(clean(f.name) || t.name, {first: f.first, weeks: f.weeks, program: f.program || t.program, lifts: [], grid: []}));
    const id = {};
    for (let d = 0; d < 7; d++) {
      const names = t.days[d] || [];
      st.setup.grid.push({on: names.length > 0, cardio: false, ids: names.map(n => {
        if (!id[n]) {
          const x = Lib.byName[n.toLowerCase()], e = EQUIP_PRESETS.find(q => q[0] === x.equip);
          id[n] = 'L' + (st.setup.lifts.length + 1);
          const own = (f.program || t.program) === ADAPT ? {T1: '3x5-8', T3: '3x10-15'}[x.tier] : '';
          st.setup.lifts.push({id: id[n], name: n, tier: x.tier, prog: 'Program', scheme: own || '', equip: x.equip, inc: e[1], startKg: e[1] === 0 ? 0 : null, startTm: null, startStage: null, carry: '', memo: own ? JSON.stringify({[ADAPT]: own}) : '', muscle: x.muscle, also: x.also});
        }
        return id[n];
      })});
    }
    return st;
  }

  // A new program in place of the old one: exercises with the same name keep their id, so their history goes on.
  function takeOver(state, C, st) {
    const max = Number(newId(state).slice(1)) - 1, map = {}; let k = max;
    st.setup.lifts.forEach(l => {
      const o = state.setup.lifts.find(x => lo(x.name) === lo(l.name)), h = o ? null : state.past.reduce((a, b) => a || b.sessions.find(s => !s.cardio && lo(s.name) === lo(l.name)), null);
      map[l.id] = o ? o.id : h && !state.setup.lifts.some(x => x.id === h.id) ? h.id : 'L' + (++k);
    });
    st.setup.lifts.forEach(l => { l.id = map[l.id]; });
    st.setup.grid.forEach(g => { g.ids = g.ids.map(x => map[x]); });
    const now = History.current(state, C);
    st.past = state.past.concat(now.length ? [{bloc: state.setup.bloc, name: state.name, program: state.setup.program, first: state.setup.first, weeks: C.cfg.weeks, sessions: now}] : []);
    st.setup.bloc = (state.setup.bloc || 1) + (now.length ? 1 : 0);
    st.body = state.body; st.prefs = state.prefs; st.started = state.started; st.lastBackup = state.lastBackup; st.changed = Date.now();
    return st;
  }

  Object.assign(Core, {takeOver, normal, styleOf, shownScheme, saveLift, replaceLift, removeLift, setDay, dayAdd, dayRemove, dayOrder, dayMove, pair, setBloc, saveEquip, removeEquip, barOf,
    saveProgram, removeProgram, saveStyle, removeStyle, explain, skip, wideStyle, resetWeek, nextBloc, fromTemplate, lastLogged});
})();

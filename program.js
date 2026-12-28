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
    // Values of the wrong kind are repaired or left out, so that one of them never stops the rest.
    return typeof Merge === 'object' ? Merge.tidy('log', state) : state;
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
    const S = styleOf(state, f.tier, f.prog);
    if (!S) return no('Pick a progression from the list.');
    if (!(isNum_(f.inc) && f.inc >= 0 && f.inc <= 100)) return no('The step must be a number of kg, such as 2.5.');
    const eq = u.equip.find(e => lo(e[0]) === lo(f.equip));
    const own = id && u.lifts.find(l => l.id === id);
    if (f.inc === 0 && !(eq && eq[1] === 0) && !(own && !own.inc)) return no('The step must be above 0, such as 2.5.');
    for (const k of ['startKg', 'startTm']) if (f[k] !== undefined && f[k] !== null && !(isNum_(f[k]) && f[k] >= 0 && f[k] <= 1000)) return no('A start weight must be a number of kg, or empty.');
    if (f.scheme !== undefined && f.scheme && RECIPES.indexOf(S.engine) < 0 && f.scheme !== S.scheme && !fits_(S.engine, f.scheme)) return no('"' + f.scheme + '" does not fit ' + S.name + '. An example that does: ' + exampleScheme_(S.engine) + '.');
    if (isNum_(f.startStage)) { const n = S.engine === 'stages' ? srList_(f.scheme || S.scheme).length : 0; if (n && !(f.startStage === Math.round(f.startStage) && f.startStage >= 1 && f.startStage <= n)) return no('The start stage must be a whole number from 1 to ' + n + '.'); }
    return yes({S: S, name: name});
  }
  function put(l, f, r) {
    const shown = shownScheme(l, r.S);
    l.name = r.name;
    ['tier', 'prog', 'equip', 'inc', 'startKg', 'startTm', 'startStage', 'muscle', 'also', 'rest', 'tip', 'label'].forEach(k => { if (f[k] !== undefined) l[k] = f[k]; });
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
    if (id) { sameMuscles(state, put(state.setup.lifts.find(l => l.id === id), f, r), f); mark(state); return yes({id: id}); }
    const l = put({id: newId(state), tier: 'T3', prog: 'Program', scheme: '', equip: '', inc: 2.5, startKg: null, startTm: null, startStage: null, carry: '', memo: ''}, f, r);
    state.setup.lifts.push(l); sameMuscles(state, l, f); mark(state);
    return yes({id: l.id});
  }

  // ---- the same exercise more than once: each has its own sets, reps, progression and weight. Your history sees one exercise (history.js).
  const liftOf = (state, id) => state.setup.lifts.find(l => l.id === id), twinsOf = (state, id) => { const l = liftOf(state, id); return l ? state.setup.lifts.filter(x => lo(x.name) === lo(l.name)) : []; };
  const hasTwins = state => new Set(state.setup.lifts.map(l => lo(l.name))).size < state.setup.lifts.length;
  // Version 2.0 finds exercises by name and would mix them up, so it is asked to update first.
  function mark(state) { if (hasTwins(state)) state.v = Math.max(state.v || 2, 3); }
  // What an exercise trains is the same for all of that name.
  function sameMuscles(state, l, f) { if (f.muscle !== undefined) twinsOf(state, l.id).forEach(x => { x.muscle = f.muscle; if (f.also !== undefined) x.also = f.also; }); }
  const daysOf = (state, id) => state.setup.grid.map((g, i) => (g.on && g.ids.includes(id) ? i + 1 : 0)).filter(Boolean);
  const dayName = (state, d) => { const g = state.setup.grid[d - 1]; return (g && g.name) || 'Day ' + d; };
  const setsT = t => str_(t).replace(/(\d)x(\d)/g, '$1×$2').replace(/(\d)-(\d)/g, '$1–$2');
  // What tells it apart from others of the same name: your own label, or its sets and days. '' when it is the only one and has no label.
  function apart(state, id) { const l = liftOf(state, id); if (!l) return ''; if (l.label) return l.label; return twinsOf(state, id).length < 2 ? '' : [setsT(l.scheme), daysOf(state, id).map(d => dayName(state, d)).join(' and ') || 'on no day'].filter(Boolean).join(' · '); }
  const titleOf = (state, id) => { const l = liftOf(state, id), a = apart(state, id); return l ? l.name + (a ? ' · ' + a : '') : ''; };
  // Everything a new exercise starts with: from the list of exercises when it is in there.
  function freshLift(state, name) {
    const x = Lib.byName[lo(name)], m = Lib.muscles(name), e = x && gearOf(state, x.equip), inc = e ? e[1] : x ? (EQUIP_PRESETS.find(q => q[0] === x.equip) || [0, 2.5])[1] : 2.5;
    return {name: x ? x.name : clean(name), tier: x ? x.tier : 'T3', prog: 'Program', equip: e ? e[0] : '', inc: inc, startKg: inc === 0 ? 0 : null, startTm: null, startStage: null, muscle: m[0], also: m[1]};
  }
  // Another one of an exercise you have, to change as you like. f: what is different.
  function another(state, id, f) {
    const l = liftOf(state, id), S = styleOf(state, l.tier, l.prog); if (!S) return no('Pick a progression from the list.');
    const n = Object.assign(clone_(l), {id: newId(state), carry: '', startKg: l.inc === 0 ? 0 : null, startTm: null, startStage: null}); delete n.label;
    state.setup.lifts.push(n); mark(state); const g = Object.assign({}, f); ['name', 'tier', 'prog', 'inc', 'equip'].forEach(k => { if (g[k] === undefined) g[k] = n[k]; });
    const r = saveLift(state, n.id, g); if (!r.ok) state.setup.lifts = state.setup.lifts.filter(x => x !== n); return r;
  }
  // An exercise that is on several days gets its own sets and weight on day d. It goes on from where it is.
  function splitOff(state, C, d, id) {
    const l = liftOf(state, id), g = state.setup.grid[d - 1], n = Object.assign(clone_(l), {id: newId(state)}), st = C.sim.states[id];
    if (st) { n.carry = JSON.stringify(Object.assign({}, st, {last: C.sim.lastLogs[id] || null})); n.startKg = n.startTm = n.startStage = null; }
    const sw = x => (x === id ? n.id : x); state.setup.lifts.push(n); g.ids = g.ids.map(sw); if (g.order) g.order = g.order.map(sw); if (g.pairs) g.pairs = g.pairs.map(p => p.map(sw));
    openWeeks(state, C).forEach(w => {
      const on = Object.values(w.slots).find(s => s.d === d && s.id === id);
      w.ops = w.ops.map(o => ((o.d === d || o.from === d) && touches(o, id) && !(on && on.logged) ? JSON.parse(JSON.stringify(o).split('"' + id + '"').join('"' + n.id + '"')) : o));
      if (on && on.logged) w.ops = w.ops.concat([{t: 'skip', d: d, pos: g.ids.indexOf(n.id), id: n.id}]);      // done already this week, as it was
    });
    mark(state); return yes({id: n.id});
  }
  // A weight to start with, from what you did last. list: everything you did. null when there is nothing to go on.
  function startFrom(list, name, S, scheme, inc) {
    let z = null; list.forEach(s => { if (!s.cardio && lo(s.name) === lo(name) && s.sets.some(l => isNum_(l.kg) && l.kg > 0 && l.reps > 0) && (!z || s.date >= z.date)) z = s; });
    if (!z || !(inc > 0)) return null;
    const best = z.sets.filter(l => isNum_(l.kg) && l.kg > 0 && l.reps > 0).sort((a, b) => epley_(b.kg, b.reps) - epley_(a.kg, a.reps))[0], r = range_(scheme || S.scheme), reps = ['tm', 'max'].includes(WF[S.engine]) || !r ? 5 : r.lo;
    const kg = Math.abs(best.reps - reps) <= 2 ? best.kg : flr_(epley_(best.kg, best.reps) / (1 + reps / 30), inc); return kg > 0 ? {kg: r2_(kg), did: best, date: z.date, reps: reps} : null;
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

  // Drag and drop: to place 'at' (as shown) of day 'to'.
  function placeLift(state, C, from, id, to, at) {
    const put = d => { const o = dayOrder(state, C, d).filter(x => x !== id); o.splice(Math.max(0, Math.min(at, o.length)), 0, id); state.setup.grid[d - 1].order = o; };
    if (from !== to) { const g = state.setup.grid[to - 1]; if (g.ids.includes(id)) return no(liftOf(state, id).name + ' is already on ' + dayName(state, to) + '.'); if (g.ids.filter(Boolean).length >= 15) return no('A day can hold up to 15 exercises.'); }
    if (from !== to) { dayRemove(state, from, id); const r = dayAdd(state, to, id); if (!r.ok) return r; }
    put(to); return yes();
  }
  const isDay = g => g.on || g.cardio;
  // Two days change places. A day with sets of this week keeps its place, so that nothing you did moves.
  function swapDays(state, C, a, b) {
    const u = state.setup, open = openWeeks(state, C), did = open.map(w => [a, b].find(d => Object.values(w.slots).some(s => s.d === d && s.logged) || (w.cardio[d] && w.cardio[d].logged))).find(Boolean);
    if (did) return no(dayName(state, did) + ' has logged sets this week, so it keeps its place until next week.');
    const x = u.grid[a - 1]; u.grid[a - 1] = u.grid[b - 1]; u.grid[b - 1] = x; const sw = d => (d === a ? b : d === b ? a : d);
    open.forEach(w => { w.ops = w.ops.map(o => { const q = Object.assign({}, o); ['d', 'from', 'to'].forEach(k => { if (q[k] !== undefined) q[k] = sw(q[k]); }); return q; }); [a, b].forEach(d => { if (state.short) delete state.short[w.n + '|' + d]; }); });
    return yes();
  }
  function dayShift(state, C, d, by) { const l = state.setup.grid.map((g, i) => (isDay(g) ? i + 1 : 0)).filter(Boolean), to = l[l.indexOf(d) + by]; return to ? swapDays(state, C, d, to) : no('It is already the ' + (by < 0 ? 'first' : 'last') + ' day.'); }
  function dayCopy(state, d) {
    const u = state.setup, i = u.grid.findIndex(g => !isDay(g)); if (i < 0) return no('A week has seven days, and they are all in use.');
    const g = clone_(u.grid[d - 1]); if (g.name) g.name = clean(g.name + ' copy'); u.grid[i] = g; return yes({d: i + 1});
  }

  // ---- training days. An exercise keeps its place number, so this week's own changes stay with it; order is only for show.
  function setDay(state, d, f) {
    const g = state.setup.grid[d - 1];
    if (f.name !== undefined) { const n = clean(f.name).slice(0, 30); if (n && lo(n) !== 'day ' + d) g.name = n; else delete g.name; }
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
    if (f.first !== undefined && f.first === realFirst(state)) f = Object.assign({}, f, {first: undefined});
    if (f.program !== undefined && !u.programs.some(p => p[0] === f.program)) return no('Pick a program from the list.');
    if (f.name !== undefined) state.name = clean(f.name);
    if (f.first !== undefined) delete u.gaps;
    ['weeks', 'first', 'program', 'lock'].forEach(k => { if (f[k] !== undefined) u[k] = f[k]; });
    return yes();
  }

  // ---- equipment. It belongs to you, not to a program: setup.equip of the program you are on is the list, [name, step, bar].
  // Every change is also written down in prefs.gear, which all programs share. A program that was stored, or was on another device,
  // catches up with the changes it does not have yet (settle). setup.geared: {id: 1} the changes a program has.
  // {id, t, g: which equipment, n: its name then, to: new name, was and inc: the step, on: the step change before it, bar, del}
  const editsOf = state => (state && state.prefs && state.prefs.gear) || [];
  const inTime = l => l.slice().sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
  const lastWith = (l, k) => l.reduce((a, e) => (e[k] !== undefined ? e : a), null);
  const nameNow = l => { const e = lastWith(l, 'to'); return e ? e.to : l.length ? l[0].n : ''; };
  function groups(edits) { const o = {}; inTime(edits).forEach(e => { (o[e.g] = o[e.g] || []).push(e); }); return o; }
  // All names one piece of equipment has had, without those that are something else now.
  const namesOf = (all, g) => { const s = new Set([].concat(...all[g].map(e => [lo(e.n), lo(e.to)])).filter(Boolean)); Object.keys(all).forEach(k => { if (k !== g) s.delete(lo(nameNow(all[k]))); }); return s; };
  // steps false: only names follow, every exercise keeps its step (a program from somebody else).
  function settle(state, edits, steps) {
    const u = state.setup, list = edits || editsOf(state), done = u.geared || {}, open = list.filter(e => !done[e.id]); if (!open.length) return state;
    const all = groups(list), byId = {}; list.forEach(e => { byId[e.id] = e; });
    [...new Set(open.map(e => e.g))].forEach(g => {
      const E = all[g], mine = open.filter(e => e.g === g), names = namesOf(all, g), name = nameNow(E), step = lastWith(E, 'inc'), bar = lastWith(E, 'bar'), is = x => names.has(lo(x));
      // The steps an exercise can have that just follows its equipment. A change made elsewhere without knowing one you had, counts that one too.
      const from = new Set(), moved = mine.some(e => e.inc !== undefined) && steps !== false;
      mine.forEach(e => { if (e.inc === undefined) return; [e.was, e.inc].forEach(x => { if (isNum_(x)) from.add(x); }); const knew = {}; let p = e.on; while (p && byId[p] && !knew[p]) { knew[p] = 1; p = byId[p].on; } E.forEach(x => { if (done[x.id] && x.inc !== undefined && !knew[x.id]) from.add(x.inc); }); });
      u.lifts.forEach(l => { if (!l.equip || !is(l.equip)) return; l.equip = name; if (moved && from.has(l.inc)) l.inc = step.inc; });
      const at = u.equip.findIndex(x => is(x[0])), old = at >= 0 ? u.equip[at] : null, used = u.lifts.some(l => lo(l.equip) === lo(name));
      const row = old || step ? [name, step ? step.inc : old[1]] : null; if (row) { if (bar) row.push(bar.bar); else if (old && old.length > 2) row.push(old[2]); }
      u.equip = u.equip.filter((x, i) => i === at || !is(x[0]));
      if (E[E.length - 1].del && !used) { if (at >= 0) u.equip.splice(u.equip.indexOf(old), 1); } else if (row) { if (old) u.equip[u.equip.indexOf(old)] = row; else u.equip.push(row); }
    });
    u.geared = {}; list.forEach(e => { u.geared[e.id] = 1; });
    return state;
  }
  // A program takes your list. What only it has comes after that; ready-made equipment nothing uses is left out.
  function gearTake(state, from, steps) {
    settle(state, editsOf(from), steps); const u = state.setup, has = n => from.setup.equip.some(x => lo(x[0]) === lo(n));
    u.equip = clone_(from.setup.equip).concat(u.equip.filter(x => !has(x[0]) && (u.lifts.some(l => lo(l.equip) === lo(x[0])) || !EQUIP_PRESETS.some(p => lo(p[0]) === lo(x[0])))));
    return state;
  }
  // The other way round: what a stored program has and your list does not. How many were added.
  function gearGather(state, other) {
    const u = state.setup, l = other.setup.equip.filter(x => !u.equip.some(y => lo(y[0]) === lo(x[0]))), all = groups(editsOf(state));
    l.forEach(x => { if (Object.keys(all).some(g => lo(nameNow(all[g])) === lo(x[0]))) writeDown(state, {n: '', to: x[0], inc: x[1], bar: barOf(state, {equip: x[0]}, x)}); else u.equip.push(clone_(x)); });
    return l.length;
  }
  // The equipment that goes by this name, also when you renamed it since.
  function gearOf(state, name) {
    const row = n => state.setup.equip.find(x => lo(x[0]) === lo(n)), all = groups(editsOf(state)), g = row(name) ? '' : Object.keys(all).find(k => namesOf(all, k).has(lo(name)));
    return row(name) || (g && row(nameNow(all[g]))) || null;
  }
  function writeDown(state, e) {
    const list = editsOf(state), all = groups(list), n = lo(e.n || e.to), id = Math.random().toString(36).slice(2, 10);
    const g = Object.keys(all).find(k => lo(nameNow(all[k])) === n) || (all[n] ? n + '#' + id : n), before = all[g] && lastWith(all[g], 'inc');
    state.prefs = Object.assign({}, state.prefs, {gear: list.concat([Object.assign({id: id, t: Math.max(Date.now(), ...list.map(x => x.t + 1)), g: g}, e, e.inc !== undefined && before ? {on: before.id} : null)])});
    settle(state);
  }
  function saveEquip(state, i, f) {
    const u = state.setup, name = clean(f.name);
    if (!name) return no('Give the equipment a name.');
    if (u.equip.some((e, j) => j !== i && lo(e[0]) === lo(name))) return no('"' + name + '" is already in the list.');
    if (!(isNum_(f.inc) && f.inc >= 0 && f.inc <= 100)) return no('The step must be a number of kg, such as 2.5.');
    if (f.bar !== null && !(isNum_(f.bar) && f.bar >= 0 && f.bar <= 100)) return no('The bar must be a number of kg, or empty.');
    if (i === null) { writeDown(state, {n: '', to: name, inc: f.inc, bar: f.bar}); return yes(); }
    const was = u.equip[i], e = {n: was[0]};       // only what you changed, so that a change on another device can go next to it
    if (name !== was[0]) e.to = name;
    if (f.inc !== was[1]) { e.was = was[1]; e.inc = f.inc; }       // exercises on the old step follow; a step you chose yourself stays
    if (e.to || f.bar !== barOf(state, {equip: was[0]})) e.bar = f.bar;
    if (Object.keys(e).length > 1) writeDown(state, e);
    return yes();
  }
  // others: your other programs, [state].
  function removeEquip(state, i, others) {
    const n = state.setup.equip[i][0], use = [state].concat(others || []).map(s => ({name: s.name, l: s.setup.lifts.filter(l => lo(l.equip) === lo(n)).map(l => l.name)})).filter(x => x.l.length);
    if (use.length) return no('Used by ' + (others && others.length ? use.map(x => x.l.join(', ') + ' in ' + x.name).join('; ') : use[0].l.join(', ')) + '. Pick other equipment there first.');
    writeDown(state, {n: n, del: 1});
    return yes();
  }
  // Weight of the bar for the plate calculator; null = no plates. 0 = plates without a bar.
  function barOf(state, l, row) {
    const e = row || (l && state.setup.equip.find(x => lo(x[0]) === lo(l.equip)));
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

  // What happens next, as an example: {now: '3 × 5 at 80 kg', next: '3 × 5 at 82.5 kg', n: after how many workouts like that}. kg: your weight, or none.
  function example(f, inc, kg) {
    try {
      const E = ENGINES[f.engine], step = isNum_(inc) ? inc : 2.5, L = applyFactors_({name: '', inc: step, style: f.name, startKg: isNum_(kg) ? kg : step ? rnd_(['tm', 'max', 'e1rm'].includes(WF[f.engine]) ? 80 : 40, step) : 0, startTm: null, startStage: null}, f.engine, f.opt);
      L.sc = E.parse(f.scheme || exampleScheme_(f.engine), f.opt, L);
      const say = l => { const top = l.reduce((a, x) => (!a || (x.kg || 0) > (a.kg || 0) ? x : a), null), same = l.every(x => x.kg === top.kg && x.reps === top.reps), at = top.kg > 0 ? ' at ' + r2_(top.kg) + ' kg' : ''; return same ? l.length + ' × ' + top.reps + at : l.length + ' sets, the heaviest ' + top.reps + ' reps' + at; };
      let st = E.start(L, null, false), a = '', b = '', n = 0;
      for (; n < 8; n++) { const p = E.plan(st, L, 0, 1), sets = p.sets.filter(x => !x.supp), t = say(sets); if (!a) a = t; else if (t !== a) { b = t; break; } const logs = p.sets.map(x => ({kg: x.kg, reps: x.reps + (x.amrap && L.sc.goal ? Math.max(0, L.sc.goal - x.reps) : 0), note: ''})); st = Object.assign({}, st, E.next(st, L, [{p: Object.assign({}, p, {eng: f.engine, st0: st}), logs: logs, j: judge_(p.sets, logs)}])); }
      return {now: a, next: b, n: n};
    } catch (e) { return null; }
  }
  // A week as the program has it: without the changes of one week, when there is one.
  const plainWeek = (state, C) => { for (let n = C.current; n <= C.cfg.weeks; n++) { const w = C.sim.weeks[n]; if (w && !w.locked && !(state.weeks[n] && state.weeks[n].ops.length)) return w; } return C.sim.weeks[C.current]; };
  function plannedSets(state, C, d, id) { const w = plainWeek(state, C), day = w && w.days.find(x => x.d === d), s = day && day.slots.find(x => x.id === id), L = C.cfg.byId[id], r = L && range_(L.schemeText); return s && s.p.sets.length ? s.p.sets.length : r ? r.smin : 3; }
  // Sets in a week for every muscle, as the program stands. The second muscle counts for half.
  function weekMuscles(state, C) {
    const out = {}; Lib.MUSCLES.forEach(m => { out[m] = 0; });
    state.setup.grid.forEach((g, i) => { if (g.on) g.ids.forEach(id => { if (!id) return; const m = History.musclesOf(state, id), n = plannedSets(state, C, i + 1, id); if (m[0] in out) out[m[0]] += n; if (m[1] in out) out[m[1]] += n / 2; }); });
    return out;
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
    state.past.push({bloc: u.bloc, name: state.name, program: u.program, first: realFirst(state), weeks: C.cfg.weeks, sessions: History.current(state, C)});
    delete u.gaps;
    u.lifts.forEach(l => {
      const st = C.sim.states[l.id];
      if (st) { l.carry = JSON.stringify(Object.assign({}, st, {last: C.sim.lastLogs[l.id] || null})); l.startKg = l.startTm = l.startStage = null; }
    });
    state.weeks = {}; state.times = {}; state.short = {};
    u.bloc = (u.bloc || 1) + 1; u.first = f.first; u.weeks = f.weeks;
    return yes();
  }

  // from: the program you are on, for your equipment.
  function fromTemplate(t, f, from) {
    const st = normal(Core.emptyState(clean(f.name) || t.name, {first: f.first, weeks: f.weeks, program: f.program || t.program, lifts: [], grid: []}));
    const id = {};
    for (let d = 0; d < 7; d++) {
      const names = t.days[d] || [];
      st.setup.grid.push({on: names.length > 0, cardio: false, ids: names.map(n => {
        if (!id[n]) {
          const x = Lib.byName[n.toLowerCase()], e = (from && gearOf(from, x.equip)) || EQUIP_PRESETS.find(q => q[0] === x.equip);
          id[n] = 'L' + (st.setup.lifts.length + 1);
          const own = (f.program || t.program) === ADAPT ? {T1: '3x5-8', T3: '3x10-15'}[x.tier] : '';
          st.setup.lifts.push({id: id[n], name: n, tier: x.tier, prog: 'Program', scheme: own || '', equip: e[0], inc: e[1], startKg: e[1] === 0 ? 0 : null, startTm: null, startStage: null, carry: '', memo: own ? JSON.stringify({[ADAPT]: own}) : '', muscle: x.muscle, also: x.also});
        }
        return id[n];
      })});
    }
    return st;
  }

  // A new program in place of the old one: exercises with the same name keep their id, so their history goes on.
  function takeOver(state, C, st) {
    const max = Number(newId(state).slice(1)) - 1, map = {}, taken = {}; let k = max;
    st.setup.lifts.forEach(l => {
      const o = state.setup.lifts.find(x => lo(x.name) === lo(l.name) && !taken[x.id]), h = o ? null : state.past.reduce((a, b) => a || b.sessions.find(s => !s.cardio && lo(s.name) === lo(l.name)), null);
      map[l.id] = o ? o.id : h && !state.setup.lifts.some(x => x.id === h.id) && !taken[h.id] ? h.id : 'L' + (++k); taken[map[l.id]] = 1;
    });
    st.setup.lifts.forEach(l => { l.id = map[l.id]; });
    st.setup.grid.forEach(g => { g.ids = g.ids.map(x => map[x]); });
    const now = History.current(state, C);
    st.past = state.past.concat(now.length ? [{bloc: state.setup.bloc, name: state.name, program: state.setup.program, first: state.setup.first, weeks: C.cfg.weeks, sessions: now}] : []);
    st.setup.bloc = (state.setup.bloc || 1) + (now.length ? 1 : 0);
    st.body = state.body; st.prefs = state.prefs; st.started = state.started; st.lastBackup = state.lastBackup; st.changed = Date.now();
    return st;
  }

  // ---- several programs. The one you are on is the state itself; the others are kept as they were when you left them.
  const pid = state => (state && state.line ? state.line.id : 'first');
  const newLine = () => ({id: Math.random().toString(36).slice(2) + Date.now().toString(36), at: Date.now()});
  // The day a program that is not in use stands still on.
  const dayOf = state => (state.paused && Core.dateOf(state.paused.at)) || new Date();
  const monday = d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() || 7) - 1));
  const later = (iso, days) => { const d = Core.dateOf(iso); return Core.isoOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)); };
  const realFirst = state => later(state.setup.first, -(state.setup.gaps || []).reduce((a, g) => a + (g.n > 1 ? g.d : 0), 0));
  const SHARED = ['prefs', 'lastBackup', 'started', 'changed'];      // these belong to you, not to a program; so does body
  // How a program is kept while you are on another one. The state itself is not changed.
  function park(state, C, today) {
    const out = Object.assign({}, state, {v: 3, body: [], times: Object.assign({}, state.times), paused: state.paused || {at: Core.isoOf(today)}});
    SHARED.forEach(k => { delete out[k]; });
    // Days logged without a time: the week may move when you come back, what you did does not.
    const w = state.weeks[C.current], put = d => { const k = w.n + '|' + d; if (!out.times[k]) { const t = Core.dateOf(History.dateFor(state, C, w.n, d)); t.setHours(12); out.times[k] = {a: t.getTime(), b: t.getTime()}; } };
    if (w) { Object.values(w.slots).forEach(s => { if (s.logged) put(s.d); }); Object.keys(w.cardio).forEach(d => { if (w.cardio[d].logged) put(Number(d)); }); }
    return out;
  }
  const weekDone = (C, n) => { const l = [].concat(...C.sim.weeks[n].days.map(d => d.slots)).filter(s => s.p.sets.length); return l.length > 0 && l.every(s => s.j && s.j.logged); };
  // Back in use: it goes on in the week it stopped in, or in the next one when that week was done. C: as it was when it stopped.
  function resume(state, C, today) {
    const u = state.setup, p = state.paused, first = Core.dateOf(u.first); delete state.paused;
    if (!p || !first || C.meta[C.meta.length - 1].finished) return state;
    const at = Core.dateOf(p.at), n = C.current, over = weekDone(C, n); if (over && n >= C.cfg.weeks) return state;
    const k = Math.round((monday(today) - monday(first > at ? first : at)) / 6048e5) - (over ? 1 : 0); if (k <= 0) return state;
    u.first = later(u.first, 7 * k);
    const g = over ? n + 1 : n; if (g > 1) u.gaps = (u.gaps || []).concat([{n: g, d: 7 * k}]);
    return state;
  }
  // An exact copy. What was logged comes along so that every target is the same, but it only counts in the program it was done in.
  function copyOf(state, name) {
    const st = clone_(state), from = pid(state), bloc = st.setup.bloc || 1;
    Object.values(st.weeks).forEach(w => {
      Object.values(w.slots).forEach(s => s.logs.forEach((l, i) => { if (History.isIn(l) && !History.own(l.c, s.id)) l.c = History.claim(from, {bloc: bloc, n: w.n, d: s.d, pos: s.pos, id: s.id}, i) + '>' + s.id; }));
      Object.keys(w.cardio).forEach(d => { const c = w.cardio[d]; if (c.logged && !c.c) c.c = History.claim(from, {bloc: bloc, n: w.n, d: Number(d), cardio: true}, 0) + '>cardio'; });
    });
    return Object.assign(st, {past: [], name: clean(name), line: newLine(), try: {of: from}});
  }
  // The plan without anything you logged or lifted, to pass on.
  function planOf(state) {
    const st = clone_(state), u = st.setup;
    ['body', 'line', 'paused', 'try', 'touched'].concat(SHARED).forEach(k => { delete st[k]; });
    u.lifts.forEach(l => { l.carry = ''; if (l.startKg) l.startKg = null; l.startTm = l.startStage = null; });
    delete u.gaps; delete u.geared; u.bloc = 1;
    return Object.assign(st, {v: hasTwins(st) ? 3 : 2, weeks: {}, times: {}, past: [], short: {}, hush: {}, body: []});
  }
  // A file can hold sets that are in your history already. have: {'date|exercise|kg|reps': [claims]}; those are marked, so they count once.
  function markKnown(state, C, have) {
    let n = 0; const take = k => { const l = have[k]; if (!l || !l.length) return ''; n++; return l.shift(); }, key = (date, name, l) => [date, lo(name), l.kg, l.reps].join('|');
    Object.values(state.weeks).forEach(w => {
      Object.values(w.slots).forEach(s => { let date = ''; s.logs.forEach(l => { if (!History.isIn(l)) return; date = date || History.dateFor(state, C, w.n, s.d); const c = take(key(date, History.nameIn(state, s), l)); if (c) l.c = c + '>' + s.id; }); });
      Object.keys(w.cardio).forEach(d => { const c = w.cardio[d], q = c.logged && take(key(History.dateFor(state, C, w.n, Number(d)), 'cardio', c)); if (q) c.c = q + '>cardio'; });
    });
    state.past.forEach(b => b.sessions.forEach(s => {
      if (s.cardio) { const q = take(key(s.date, 'cardio', {kg: s.min, reps: s.km})); if (q) s.c = q + '>cardio'; return; }
      s.sets.forEach(l => { const q = take(key(s.date, History.nameIn(state, s), l)); if (q) l.c = q + '>' + s.id; });
    }));
    return n;
  }
  function knownSets(list) {
    const have = {}, put = (k, c) => { (have[k] = have[k] || []).push(c); };
    list.forEach(o => o.own.forEach(s => { if (s.cardio) { if (!s.c) put([s.date, 'cardio', s.min, s.km].join('|'), History.claim(o.id, s, 0)); return; } const n = lo(History.nameIn(o.S, s)); s.sets.forEach((l, k) => { if (!l.c) put([s.date, n, l.kg, l.reps].join('|'), History.claim(o.id, s, isNum_(l.i) ? l.i : k)); }); }));
    return have;
  }
  // The same exercise in two programs, with another weight planned next: [{id, name, now, there, kg, n, d, pos, set}]
  function otherWeights(from, to) {
    const out = [], best = l => l.reduce((a, x) => (isNum_(x.kg) && x.kg > 0 && (!a || x.kg > a.kg) ? x : a), null);
    to.C.cfg.lifts.forEach(L => {
      const l = from.C.cfg.lifts.filter(x => lo(x.name) === lo(L.name)), F = l.find(x => x.schemeText === L.schemeText) || l[(to.C.cfg.twins[lo(L.name)] || []).indexOf(L.id)] || l[0], o = Coach.nextOpen(to.C, L.id); if (!F || !o || !(L.inc > 0)) return;
      const p = Coach.nextOpen(from.C, F.id), last = from.C.sim.lastLogs[F.id], a = (p && best(p.s.p.sets)) || (last && best([].concat(...last))); if (!a || !(a.reps > 0)) return;
      const sets = o.s.p.sets, i = Math.max(0, sets.indexOf(best(sets))), t = sets[i]; if (!t) return;
      // Another number of reps: the weight that is as hard.
      const kg = Math.abs(a.reps - t.reps) <= 2 ? a.kg : flr_(epley_(a.kg, a.reps) / (1 + t.reps / 30), L.inc), now = isNum_(t.kg) ? t.kg : 0;
      if (!(kg > 0) || Math.abs(kg - now) < L.inc - 1e-9) return;
      out.push({id: L.id, name: L.name, now: now, there: a.kg, thereReps: a.reps, reps: t.reps, kg: r2_(kg), n: o.n, d: o.d, pos: o.pos, set: i + 1});
    });
    return out;
  }

  Object.assign(Core, {pid, newLine, dayOf, realFirst, park, weekDone, resume, copyOf, planOf, markKnown, knownSets, otherWeights, clean, SHARED, takeOver, normal, liftOf, twinsOf, hasTwins, mark, daysOf, dayName, setsT, apart, titleOf, freshLift, another, splitOff, startFrom, placeLift, swapDays, dayShift, dayCopy, example, plannedSets, weekMuscles, plainWeek, styleOf, shownScheme, saveLift, replaceLift, removeLift, setDay, dayAdd, dayRemove, dayOrder, dayMove, pair, setBloc, saveEquip, removeEquip, barOf, settle, gearTake, gearGather, gearOf, editsOf,
    saveProgram, removeProgram, saveStyle, removeStyle, explain, skip, wideStyle, resetWeek, nextBloc, fromTemplate, lastLogged});
})();

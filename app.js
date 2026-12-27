'use strict';
const UI = (() => {
  const VERSION = '2.0';
  const $ = id => document.getElementById(id);
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const n2 = x => String(Math.round(x * 100) / 100);
  const DAY = 864e5;

  let S = null, C = null;               // what is stored, and what the rules make of it
  let week = 1, day = 1, tab = 'workout';
  let open = {};                        // finished exercises that stay unfolded
  let panel = null, rest = null, undo = null, saveBad = '', newVersion = null, wake = null;

  // ------------------------------------------------------------ saving
  let saving = Promise.resolve();
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('training') : null;
  function save(quiet) {
    if (!quiet) S.changed = Date.now();   // quiet: nothing new that needs a backup
    S.touched = Math.max(Date.now(), (S.touched || 0) + 1);
    const text = JSON.stringify(S), on = Core.isoOf(new Date());
    saving = saving.then(() => Store.save(text, on)).then(() => { if (saveBad) { saveBad = ''; notices(); } if (chan) chan.postMessage('saved'); if (UI.sync) UI.sync().soon(); })
      .catch(e => { saveBad = (e && e.message) || 'unknown'; notices(); });
    return saving;
  }
  const work = () => { C = Core.compute(S, new Date()); C.hist = null; };
  const hist = () => C.hist || (C.hist = History.all(S, C));
  // Every change goes through here: do it, work out the targets again, show it, save it.
  function change(fn, said) {
    const before = JSON.stringify(S);
    const r = fn();
    if (!r.ok) { S = JSON.parse(before); work(); toast(r.msg); return r; }
    work();
    if (said) { undo = before; toast(said, true); } else { undo = null; toast(''); }
    save();
    draw();
    return r;
  }

  // ------------------------------------------------------------ finding things
  const wk = () => S.weeks[week];
  const simWk = n => C.sim.weeks[n || week];
  const simDay = () => simWk().days.find(x => x.d === day);
  const locked = () => !!simWk().locked;
  const slot = pos => simDay().slots.find(s => s.pos === pos);
  const logsOf = (s, d) => { const x = wk().slots[Core.key(d || day, s.pos)]; return x ? x.logs : []; };
  const isIn = l => !!l && (isNum_(l.kg) || isNum_(l.reps));
  const stored = id => S.setup.lifts.find(l => l.id === id) || null;
  // The order you chose for a day; otherwise the order of the program.
  function ordered(dd) {
    const o = S.setup.grid[dd.d - 1].order;
    if (!o) return dd.slots;
    const at = s => { const i = o.indexOf(s.base) >= 0 ? o.indexOf(s.base) : o.indexOf(s.id); return i < 0 ? 999 : i; };
    return dd.slots.map((s, i) => [s, at(s), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
  }
  // The other half of a superset, if it is on this day.
  function partner(s, dd) {
    const p = (S.setup.grid[dd.d - 1].pairs || []).find(x => x.includes(s.base) || x.includes(s.id));
    if (!p) return null;
    const me = p.includes(s.base) ? s.base : s.id, other = p[0] === me ? p[1] : p[0];
    return dd.slots.find(x => x !== s && (x.base === other || x.id === other)) || null;
  }
  const recs = s => History.records(hist(), s.id, {bloc: S.setup.bloc, n: week, d: s.d, pos: s.pos}, logsOf(s, s.d));
  const lift = id => C.cfg.byId[id] || null;
  const incOf = id => { const L = lift(id); return L && L.inc > 0 ? L.inc : 2.5; };
  const want = s => Coach.setsOf(S, week, s);          // sets you plan to do: fewer when the workout was made shorter
  const cutOut = s => !want(s) && s.p.sets.length > 0 && !setsDone(s);
  const setsDone = s => logsOf(s, s.d).filter(isIn).length;
  function dayCount(dd) {
    let done = 0, all = 0;
    dd.slots.forEach(s => { all += want(s); done += Math.min(want(s), logsOf(s, dd.d).filter(isIn).length); });
    return {done: done, all: all, cardio: dd.cardio, moved: wk().cardio[dd.d] && wk().cardio[dd.d].logged};
  }
  const dayDone = dd => { const c = dayCount(dd); return c.all ? c.done >= c.all : !!c.moved; };
  // The first day that still has something to do.
  function pickDay() {
    const ds = simWk().days;
    const d = ds.find(x => !dayDone(x)) || ds[0];
    day = d ? d.d : 1;
    open = {};
  }
  function goToday() { week = C.current; pickDay(); }

  // ------------------------------------------------------------ words
  const kgT = v => (isNum_(v) ? (v === 0 ? 'Bodyweight' : n2(v) + ' kg') : '');
  const setT = (kg, reps, plus) => { const k = kgT(kg); return (k ? k + (isNum_(reps) ? ' × ' : '') : '') + (isNum_(reps) ? reps + (plus || '') + (k ? '' : ' reps') : ''); };
  const shortT = l => (isNum_(l.kg) && l.kg !== 0 ? n2(l.kg) + '×' : '') + (isNum_(l.reps) ? l.reps : '–');
  function dates(m) {
    if (!m.start) return '';
    const a = m.start, b = m.end, mo = d => MON_[d.getMonth()];
    return a.getDate() + (a.getMonth() === b.getMonth() ? '' : ' ' + mo(a)) + '–' + b.getDate() + ' ' + mo(b);
  }
  function nextTime(s) {
    // The next time this exercise comes up.
    for (let n = week; n <= C.cfg.weeks; n++) {
      const w = simWk(n);
      if (!w) continue;
      for (const dd of w.days) {
        if (n === week && dd.d <= s.d) continue;
        const x = dd.slots.find(y => y.id === s.id && !(y.j && y.j.logged));
        if (x && x.p.sets.length) {
          const t = x.p.sets[0], same = x.p.sets.every(q => q.kg === t.kg && q.reps === t.reps);
          return {t: x.p.sets.length + ' × ' + t.reps + (x.p.sets[x.p.sets.length - 1].amrap && same ? '+' : '') + (isNum_(t.kg) && t.kg > 0 ? ' at ' + n2(t.kg) + ' kg' : ''),
            at: (n === week ? 'this week' : n === week + 1 ? 'next week' : 'week ' + n) + ', day ' + dd.d};
        }
      }
    }
    return null;
  }

  // ------------------------------------------------------------ drawing
  let shownTab = '', moving = null;             // moving: which way the new screen comes in from
  function draw() {
    if (!S) { shownTab = ''; $('tabs').hidden = true; $('view').innerHTML = hello(); notices(); return; }
    $('tabs').hidden = false;
    document.querySelectorAll('#tabs button').forEach(b => { if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const v = $('view'), html = tab === 'workout' ? workout() : tab === 'program' ? UI.program() : tab === 'progress' ? UI.progress() : data();
    // The same screen: only what changed. Another screen: a fresh one.
    if (shownTab === tab) {
      const f = document.activeElement, back = f && f.dataset && f.dataset.act && v.contains(f) ? [f.dataset.act, f.dataset.pos, f.dataset.i] : null;
      Motion.morph(v, html);
      if (back && !v.contains(document.activeElement)) { const el = [...v.querySelectorAll('[data-act]')].find(e => e.dataset.act === back[0] && e.dataset.pos === back[1] && e.dataset.i === back[2]); if (el) el.focus({preventScroll: true}); }
      if (moving !== null) Motion.enter($('day'), moving);
    } else { v.innerHTML = html; if (shownTab) Motion.enter(v.lastElementChild, moving || 0); }
    shownTab = tab; moving = null;
    const on = v.querySelector('.days [aria-pressed=true]'), strip = on && on.parentNode;
    if (strip && strip.scrollWidth > strip.clientWidth) { const x = on.offsetLeft - strip.offsetLeft; if (x < strip.scrollLeft || x + on.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = x - 40; }
    notices();
    if (tab === 'data') fillData();
  }

  function hello() {
    return '<div class="hello"><h1>Your training, on your phone</h1>' +
      '<p>It works without internet. What you log stays on your device. It only goes elsewhere if you link your devices to each other.</p>' +
      '<button class="btn main" data-act="pickfile">Open my program file</button>' +
      '<button class="btn" data-act="newprogram">Make a new program</button><button class="btn plain" data-act="sample">Try it with made-up workouts</button>' + (UI.sync ? UI.sync().card() : '') + '</div>';
  }

  function workout() {
    const m = C.meta.find(x => x.n === week), ds = simWk().days;
    const when = m.current ? 'this week' : m.finished ? 'finished' : 'coming up';
    let h = '<div class="top"><div class="week">' +
      '<button class="arrow" data-act="week" data-by="-1" aria-label="Previous week"' + (week <= 1 ? ' disabled' : '') + '>‹</button>' +
      '<div><h1>Week ' + week + ' of ' + C.cfg.weeks + '</h1><p>' + esc([dates(m), when].filter(Boolean).join(' · ')) + '</p></div>' +
      '<button class="arrow" data-act="week" data-by="1" aria-label="Next week"' + (week >= C.cfg.weeks ? ' disabled' : '') + '>›</button></div>';
    if (ds.length) {
      h += '<div class="days">' + ds.map(dd => {
        const c = dayCount(dd), t = dayDone(dd) ? '✓ done' : c.all ? c.done + ' of ' + c.all + ' sets' : 'cardio';
        return '<button data-act="day" data-d="' + dd.d + '" aria-pressed="' + (dd.d === day) + '">Day ' + dd.d + '<small>' + t + '</small></button>';
      }).join('') + '</div>';
    }
    h += '</div>';
    if (locked()) h += '<div class="notice"><span>This week is finished, so its logs are locked.</span><button data-act="unlock">Unlock</button></div>';
    else if (m.finished && wk().unlock) h += '<div class="notice"><span>You unlocked this finished week.</span><button data-act="lock">Lock again</button></div>';
    else if (!m.current) h += '<div class="notice"><span>You are looking at a coming week.</span><button data-act="today">Go to this week</button></div>';
    const dd = simDay();
    if (!dd) return h + '<div class="card empty"><h2>No training days yet</h2><p>Add days and exercises to your program first.</p><button class="btn main wide" data-act="tab" data-tab="program">Go to your program</button></div>';
    const next = nextOf(dd), done = dayDone(dd);
    h += '<div id="day" data-k="day' + week + '-' + dd.d + '">' + (done ? '' : plan(dd)) + tipCard(dd);
    h += ordered(dd).filter(s => !cutOut(s)).map(s => card(s, next)).join('');
    if (dd.cardio) h += cardio(dd);
    const out = ordered(dd).filter(cutOut);
    if (out.length) h += '<section class="card" data-k="out"><h2>Left out today</h2><p class="how">They stay at the same weight for next time.</p><ul class="rows">' + out.map(s => '<li><span class="grow mid"><b>' + esc(s.p.name || s.name) + '</b></span>' + (locked() ? '' : '<button class="link" data-act="putback" data-pos="' + s.pos + '">Put back</button>') + '</li>').join('') + '</ul></section>';
    if (done) h += summary(dd);
    if (!locked()) h += '<button class="btn dash wide" data-act="add">Add an exercise</button><button class="btn plain wide" data-act="daymenu">More for this day or week</button>';
    return h + '</div>';
  }
  // Which set is next on this day: [place, set].
  function nextOf(dd) {
    if (locked()) return null;
    const todo = ordered(dd).map(s => { const l = logsOf(s, dd.d); return {pos: s.pos, i: s.p.sets.slice(0, want(s)).findIndex((q, k) => !isIn(l[k])), busy: l.some(isIn)}; }).filter(x => x.i >= 0);
    let x = todo.find(y => y.busy) || todo[0];   // finish what you started, then the first one waiting
    const at = p => dd.slots.find(s => s.pos === p), two = x && partner(at(x.pos), dd), z = two && todo.find(y => y.pos === two.pos);
    if (z && setsDone(two) < setsDone(at(x.pos))) x = z;      // a superset goes in turns
    return x ? [x.pos, x.i] : null;
  }
  const minutesLeft = (dd, full) => Coach.minutes(S, dd.slots, full ? s => s.p.sets.length : want, setsDone, s => partner(s, dd));
  const shortKey = d => week + '|' + d;
  function plan(dd) {
    const c = S.short[shortKey(dd.d)], m = minutesLeft(dd);
    if (!dd.slots.length || locked() || !m) return '';
    return '<div class="plan" data-k="plan"><span>About ' + m + ' min' + (dd.slots.some(setsDone) ? ' left' : '') + (c ? ', shortened' : '') + '</span>' +
      (c ? '<button class="link" data-act="shortoff">Full workout</button>' : m > 20 ? '<button class="link" data-act="shortlist">Short on time?</button>' : '') + '</div>';
  }
  function shortList() {
    const dd = simDay(), all = minutesLeft(dd), o = [20, 30, 45, 60, 75].filter(m => m < all - 3).map(m => ({m: m, r: shortened(dd, m)})).filter((x, i, l) => !i || JSON.stringify(x.r.sets) !== JSON.stringify(l[i - 1].r.sets));
    const words = r => { const gone = [], less = []; dd.slots.forEach(s => { const k = r.sets[Coach.cutKey(s)]; if (k === 0) gone.push(s.p.name || s.name); else if (k !== undefined) less.push(s.p.name || s.name); }); return [gone.length ? 'Without ' + gone.join(', ') : '', less.length ? 'Fewer sets of ' + less.join(', ') : ''].filter(Boolean).join('. '); };
    show('<h2 id="sheet-title">How much time do you have?</h2><p class="sub">The full workout takes about ' + all + ' min. The most important exercises stay, and what you leave out keeps its weight.</p>' +
      list(o.map(x => ({act: 'shortto', v: x.m, t: x.m + ' minutes', s: (Math.abs(x.r.time - x.m) > 4 ? 'About ' + x.r.time + ' min. ' : '') + words(x.r)}))), {kind: 'short'});
  }
  const shortened = (dd, m) => Coach.shorten(S, C, week, dd, ordered(dd), setsDone, m, s => partner(s, dd));

  // ------------------------------------------------------------ advice
  const tips = () => C.tips || (C.tips = Coach.insights(S, C, hist(), new Date()));
  const tipHtml = t => '<section class="card advice ' + t.kind + '" data-k="tip' + esc(t.key) + '"><header><div><h2>' + esc(t.t) + '</h2></div><button class="menu" data-act="tiphide" data-v="' + esc(t.key) + '" aria-label="Close this advice">✕</button></header><p>' + esc(t.s) + '</p>' +
    (t.btn ? '<div class="row"><button class="btn main" data-act="tipgo" data-v="' + esc(t.key) + '">' + esc(t.btn) + '</button><button class="btn" data-act="tiphide" data-v="' + esc(t.key) + '">Leave it</button></div>' : '') + '</section>';
  // On the workout only what matters for this workout, one at a time.
  function tipCard(dd) {
    if (week !== C.current) return '';
    const t = tips().find(x => x.to && x.to.n === week && x.to.d === dd.d);
    return t ? tipHtml(t) : '';
  }

  // What the workout came to, once everything on the day is logged.
  function summary(dd) {
    let sets = 0, vol = 0, best = 0;
    dd.slots.forEach(s => { logsOf(s, dd.d).filter(isIn).forEach(l => { sets++; vol += (l.kg || 0) * (l.reps || 0); }); best += recs(s).length; });
    const t = S.times[week + '|' + dd.d], min = t ? Math.round((t.b - t.a) / 60000) : 0;
    const f = [[sets, sets === 1 ? 'set' : 'sets'], [Math.round(vol).toLocaleString('en'), 'kg lifted']];
    if (min >= 5 && min < 300) f.push([min, 'minutes']);
    if (best) f.push([best, best === 1 ? 'new best' : 'new bests']);
    const was = S.short[shortKey(dd.d)] ? null : Coach.compare(History.workouts(hist()), S.setup.bloc, week, dd.d);
    if (was && was.pct && Math.abs(was.pct) < 100) f.push([(was.pct > 0 ? '+' : '−') + Math.abs(was.pct) + '%', 'kg, compared to last time']);
    return '<section class="card sum" data-k="sum"><h2>Day ' + dd.d + ' is done</h2><div class="facts">' + f.map(x => '<div><b>' + x[0] + '</b>' + x[1] + '</div>').join('') + '</div></section>';
  }

  function card(s, next) {
    const logs = logsOf(s), sets = s.p.sets, many = want(s), lock = locked(), len = Math.max(many, logs.reduce((a, l, i) => (isIn(l) ? i + 1 : a), 0));
    const all = many > 0 && sets.slice(0, many).every((q, i) => isIn(logs[i]));
    const name = '<h2>' + esc(s.p.name || s.name) + '</h2>';
    const id = s.d + '|' + s.pos;
    if (all && !open[id]) {
      return '<article class="card" data-k="' + id + '|' + esc(s.id) + '"><button class="folded" data-act="unfold" data-pos="' + s.pos + '" aria-label="Show the sets of ' + esc(s.p.name || s.name) + '"><span class="ok">✓</span><span>' + name +
        '<p>' + esc(logs.filter(isIn).map(shortT).join('  ·  ')) + '</p></span></button></article>';
    }
    const how = [s.p.disp || s.p.style, s.p.temp && s.p.eng ? 'this week only' : ''].filter(Boolean).join(' · ');
    const two = partner(s, simDay()), me = stored(s.id), best = recs(s);
    let h = '<article class="card' + (two ? ' super' : '') + '" data-k="' + id + '|' + esc(s.id) + '"><header><div>' + name + '<p class="how">' + esc(how) + '</p>' + (two ? '<p class="how">Superset with ' + esc(two.p.name || two.name) + '</p>' : '') +
      (me && me.tip ? '<p class="tip">' + esc(me.tip) + '</p>' : '') + '</div>' +
      (lock ? '' : '<button class="menu" data-act="menu" data-pos="' + s.pos + '" aria-label="Change ' + esc(s.p.name || s.name) + '">⋯</button>') + '</header>';
    for (let i = 0; i < len; i++) {
      const t = sets[i] || null, l = logs[i] || {}, done = isIn(l), last = (s.last || [])[i];
      const plus = t && t.amrap ? '+' : '';
      const goal = t ? setT(t.kg, t.reps, plus) + (t.rpe ? ' @' + t.rpe : '') : '';
      let side = '', under = false;
      if (done) {
        const a = [];
        if (t && isNum_(t.kg) && isNum_(l.kg) && Math.abs(l.kg - t.kg) > 1e-9) { a.push((l.kg > t.kg ? '+' : '−') + n2(Math.abs(l.kg - t.kg)) + ' kg'); under = under || l.kg < t.kg; }
        if (t && isNum_(t.reps) && isNum_(l.reps) && l.reps !== t.reps) { const x = l.reps - t.reps; a.push((x > 0 ? '+' : '−') + Math.abs(x) + (Math.abs(x) === 1 ? ' rep' : ' reps')); under = under || x < 0; }
        side = a.join('<br>');
      } else if (last && isIn(last)) side = 'last<br>' + esc(shortT(last));
      const main = done ? esc(setT(l.kg, l.reps)) : (t && !isNum_(t.kg) ? '<span>pick a weight ×</span> ' + t.reps + plus : esc(goal)) + (t && t.supp ? ' <span>extra</span>' : '');
      const isNext = next && next[0] === s.pos && next[1] === i;
      const nm = esc((s.p.name || s.name) + ', set ' + (i + 1));
      h += '<div class="set' + (done ? ' done' : '') + (isNext ? ' next' : '') + (under ? ' under' : '') + '" data-k="s' + i + '">' +
        '<button class="what" data-act="edit" data-pos="' + s.pos + '" data-i="' + i + '"' + (lock ? ' disabled' : '') + ' aria-label="' + nm + ': ' + (done ? 'did ' + esc(setT(l.kg, l.reps)) : 'target ' + esc(goal)) + '. Change">' +
        '<i>' + (i + 1) + '</i><b>' + main + '</b><em>' + side + '</em>' + (best.some(x => x.i === i) ? '<span class="note pr">★ ' + best.find(x => x.i === i).what + '</span>' : '') + (l.note ? '<span class="note">' + esc(l.note) + '</span>' : '') + '</button>' +
        '<button class="tick" data-act="tick" data-pos="' + s.pos + '" data-i="' + i + '" aria-pressed="' + done + '"' + (lock ? ' disabled' : '') + ' aria-label="' + nm + ' done">✓</button></div>';
    }
    if (many < sets.length) { const k = sets.length - Math.max(many, setsDone(s)); if (k > 0) h += '<p class="how">' + k + (k === 1 ? ' set' : ' sets') + ' left out to save time</p>'; }
    if (all && !lock) { const x = s.p.temp && !s.p.eng ? null : nextTime(s); if (x) h += '<p class="after">Next: ' + esc(x.t) + ' <span>(' + esc(x.at) + ')</span></p>'; }
    return h + '</article>';
  }

  function cardio(dd) {
    const c = wk().cardio[dd.d] || {kg: '', reps: '', note: ''}, l = dd.cardioLast;
    const was = l && (str_(l.kg) !== '' || str_(l.reps) !== '') ? 'Last time: ' + [str_(l.kg) !== '' ? l.kg + ' min' : '', str_(l.reps) !== '' ? l.reps + ' km' : ''].filter(Boolean).join(', ') : 'Fill in what you did';
    const dis = locked() ? ' disabled' : '';
    return '<article class="card" data-k="cardio"><header><div><h2>Cardio</h2><p class="how">' + esc(was) + '</p></div></header><div class="pair">' +
      '<label>Minutes<input class="field" id="c-min" data-cardio inputmode="decimal" autocomplete="off" value="' + esc(c.kg) + '"' + dis + '></label>' +
      '<label>Distance in km<input class="field" id="c-km" data-cardio inputmode="decimal" autocomplete="off" value="' + esc(c.reps) + '"' + dis + '></label></div></article>';
  }

  // ------------------------------------------------------------ messages
  let toastT = 0;
  // more: {act, t}: another button than Undo
  function toast(text, canUndo, more) {
    clearTimeout(toastT);
    $('toast').innerHTML = text ? '<span>' + esc(text) + '</span>' + (canUndo ? '<button data-act="undo">Undo</button>' : more ? '<button data-act="' + more.act + '">' + esc(more.t) + '</button>' : '') : '';
    if (text) toastT = setTimeout(() => { $('toast').innerHTML = ''; undo = null; }, canUndo || more ? 8000 : 5000);
  }
  function notices() {
    const a = [];
    if (saveBad) a.push(['Your last change is not saved on this phone. Free up some space, then try again.', 'resave', 'Try again']);
    if (UI.sync && UI.sync().stopped) a.push(['This device is not syncing any more.', 'syncform', 'Fix']);
    if (newVersion) a.push(['A new version of the app is ready.', 'update', 'Update']);
    if (S && S.sample) a.push(['These are made-up workouts to try things out.', 'clearsample', 'Clear them']);
    else if (S && needsBackup()) a.push([S.lastBackup ? 'Your last backup is more than a week old.' : 'You have no backup yet.', 'backup', 'Back up']);
    Motion.morph($('notices'), a.map(x => '<div class="notice" data-k="' + x[1] + '"><span>' + x[0] + '</span><button data-act="' + x[1] + '">' + x[2] + '</button></div>').join(''));
  }
  const needsBackup = () => !(UI.sync && UI.sync().on) && S.changed > (S.lastBackup || 0) && Date.now() - (S.lastBackup || S.started || 0) > 7 * DAY && Core.countSets(S) > 0;

  // ------------------------------------------------------------ panel from the bottom
  let focusBack = null, wipeT = 0, backs = 0;
  function show(html, p) {
    clearTimeout(wipeT);
    if (!panel) { history.pushState({panel: 1}, ''); const f = document.activeElement; focusBack = f && f.dataset ? [f.dataset.act, f.dataset.pos, f.dataset.i] : null; }
    panel = p || {};
    const el = $('sheet');
    el.innerHTML = html; el.inert = false; el.style.transform = '';
    el.hidden = $('shade').hidden = false;
    el.scrollTop = 0;
    document.body.style.overflow = 'hidden';
    const b = el.querySelector('.main') || el.querySelector('button');
    if (b) b.focus({preventScroll: true});
  }
  function hide() {
    if (!panel) return;
    panel = null;
    const el = $('sheet');
    if (el.contains(document.activeElement)) document.activeElement.blur();
    el.hidden = $('shade').hidden = true; el.inert = true;
    wipeT = setTimeout(() => { if (!panel) el.innerHTML = ''; }, 260);      // it is still sliding out
    document.body.style.overflow = '';
    if (focusBack) { const f = [...document.querySelectorAll('[data-act]')].find(e => e.dataset.act === focusBack[0] && e.dataset.pos === focusBack[1] && e.dataset.i === focusBack[2]); if (f) f.focus({preventScroll: true}); }
  }
  // The phone's back button closes the panel, so closing it any other way takes that step back too.
  function close() { if (panel) { hide(); backs++; history.back(); after(); } }
  window.addEventListener('popstate', () => {
    // Our own step back can arrive after the next panel is already open: that one stays.
    if (backs) { backs--; if (panel && !(history.state && history.state.panel)) history.pushState({panel: 1}, ''); return; }
    hide(); after();
  });
  // Changes from another tab or device that waited for the panel to close.
  let stale = false;
  function after() { setTimeout(async () => { if (busy()) return; if (stale) await reread(); if (UI.sync && UI.sync().again) UI.sync().soon(200); }, 60); }

  const list = items => '<div class="list">' + items.map(x => '<button data-act="' + x.act + '" data-v="' + esc(x.v) + '"' + (x.on ? ' aria-current="true"' : '') + '>' + esc(x.t) + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</button>').join('') + '</div>';
  const step = (id, label, v, mode) => '<label class="lab" for="' + id + '">' + label + '</label><div class="step"><button data-act="less" data-for="' + id + '" aria-label="Less">−</button>' +
    '<input id="' + id + '" inputmode="' + mode + '" autocomplete="off" value="' + esc(v) + '"><button data-act="more" data-for="' + id + '" aria-label="More">+</button></div>';
  const readNum = id => { const t = $(id).value.trim().replace(',', '.'); return t === '' ? '' : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };

  function editSet(pos, i) {
    const s = slot(pos), t = s.p.sets[i] || {}, l = logsOf(s)[i] || {}, done = isIn(l);
    // Nothing planned yet: start from the set before, then from last time.
    const prev = logsOf(s).slice(0, i).reverse().find(isIn), last = (s.last || [])[i] || (s.last || [])[0] || {};
    const pickN = (...a) => { const x = a.find(isNum_); return x === undefined ? '' : x; };
    const kg = done ? l.kg : pickN(t.kg, prev && prev.kg, last.kg), reps = done ? l.reps : pickN(t.reps, last.reps);
    const effort = !!t.rpe, note = str_(l.note), rm = /^@(\d+(?:\.\d+)?)\s*/.exec(note);
    const goal = setT(t.kg, t.reps, t.amrap ? '+' : '');
    show('<h2 id="sheet-title">' + esc(s.p.name || s.name) + ', set ' + (i + 1) + '</h2>' +
      '<p class="sub">' + esc(t.amrap ? 'As many reps as you can: ' + goal : goal ? 'Target: ' + goal + (t.rpe ? ', effort ' + t.rpe : '') : '') + '</p>' +
      step('e-kg', 'Weight in kg', kg, 'decimal') + '<div id="plates"></div>' + step('e-reps', 'Reps', reps, 'numeric') +
      (effort ? '<label class="lab">Effort (10 = nothing left)<select class="field" id="e-rpe"><option value="">Not filled in</option>' +
        [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(x => '<option' + (rm && Number(rm[1]) === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select></label>' : '') +
      '<label class="lab">Note<input class="field" id="e-note" maxlength="200" autocomplete="off" value="' + esc(effort ? note.replace(/^@\d+(\.\d+)?\s*/, '') : note) + '"></label>' +
      '<p class="err" id="err" role="alert"></p>' +
      '<div class="row">' + (done ? '<button class="btn bad" data-act="clearset">Clear set</button>' : '') + '<button class="btn main" data-act="saveset">' + (done ? 'Save' : 'Log set') + '</button></div>',
    {kind: 'set', pos: pos, i: i, inc: incOf(s.id), was: done, tkg: t.kg, bar: Core.barOf(S, stored(s.id))});
    drawPlates();
  }
  // The plates for one side, drawn from the bar outwards.
  function plateText(kg, bar) {
    const p = isNum_(kg) && bar !== null ? History.plates(kg, bar, S.prefs.plates) : null;
    if (!p) return '';
    return (p.side.length ? 'Each side: ' + p.side.map(n2).join(' + ') : 'Just the bar') + (p.left > 0 ? ' (' + n2(p.left) + ' kg short with your plates)' : '');
  }
  function drawPlates() {
    const el = $('plates');
    if (!el || !panel || panel.bar === null || panel.bar === undefined) return;
    const kg = readNum('e-kg'), tx = plateText(kg, panel.bar);
    if (!tx) { el.innerHTML = ''; return; }
    const p = History.plates(kg, panel.bar, S.prefs.plates);
    let x = 26, g = '<rect class="bar" x="0" y="19" width="150" height="6" rx="2"/><rect class="bar" x="18" y="13" width="8" height="18" rx="2"/>';
    p.side.slice(0, 9).forEach(k => { const h = k >= 20 ? 42 : k >= 15 ? 36 : k >= 10 ? 30 : k >= 5 ? 23 : k >= 2.5 ? 18 : 14, w = k >= 10 ? 10 : 7; x += 2; g += '<rect class="p' + String(k).replace('.', '_') + ' plate" x="' + x + '" y="' + (22 - h / 2) + '" width="' + w + '" height="' + h + '" rx="2"/>'; x += w; });
    el.innerHTML = '<svg viewBox="0 0 150 44" width="150" height="44" aria-hidden="true">' + g + '</svg><span>' + esc(tx) + '</span>';
  }
  function warmupPanel() {
    const s = slot(panel.pos), kg = (s.p.sets.find(t => isNum_(t.kg)) || {}).kg, top = Math.max.apply(null, s.p.sets.map(t => (isNum_(t.kg) ? t.kg : 0))), bar = Core.barOf(S, stored(s.id));
    const w = isNum_(kg) ? History.warmup(top, bar, incOf(s.id)) : [];
    show('<h2 id="sheet-title">Warm-up for ' + esc(s.p.name || s.name) + '</h2><p class="sub">' + (w.length ? 'Up to your ' + n2(top) + ' kg sets. These do not count as logged sets.' : 'This exercise has no weight yet, or it is too light to need a warm-up.') + '</p>' +
      '<div class="list">' + w.map(x => '<button data-act="warmed" aria-pressed="false">' + n2(x.kg) + ' kg × ' + x.reps + '<small>' + esc(plateText(x.kg, bar)) + '</small></button>').join('') + '</div><button class="btn main wide" data-act="close">Done</button>', {kind: 'warm', pos: s.pos});
  }
  function saveSet() {
    const p = panel, kg = readNum('e-kg'), reps = readNum('e-reps'), err = m => { $('err').textContent = m; };
    if (Number.isNaN(kg) || kg > 1000) return err('Weight must be a number of kg, such as 42.5.');
    if (Number.isNaN(reps) || reps !== '' && reps !== Math.round(reps) || reps > 1000) return err('Reps must be a whole number, such as 8.');
    if (reps === '') return err('Fill in how many reps you did.');
    if (kg !== '' && isNum_(p.tkg) && p.tkg > 0 && kg > 2 * p.tkg && p.sure !== kg) { p.sure = kg; return err(n2(kg) + ' kg is more than twice the target. If that is right, tap the button again.'); }
    const rpe = $('e-rpe') && $('e-rpe').value, note = [rpe ? '@' + rpe : '', $('e-note').value.trim()].filter(Boolean).join(' ');
    close();
    log(p.pos, p.i, {kg: kg, reps: reps, note: note}, !p.was);
  }
  let useKg = null;
  function log(pos, i, l, fresh, popped) {
    open[day + '|' + pos] = true;
    const t = slot(pos).p.sets[i];
    const r = change(() => {
      const x = Core.setLog(S, week, day, pos, i, l);
      if (x.ok && fresh && week === C.current) { const k = week + '|' + day, now = Date.now(); S.times[k] = {a: S.times[k] ? S.times[k].a : now, b: now}; }
      return x;
    });
    if (!r.ok || !fresh) return r;
    const s = slot(pos), dd = simDay(), b = recs(s).find(x => x.i === i), two = partner(s, dd), over = dayDone(dd);
    const el = $('view').querySelector('[data-act=tick][data-pos="' + pos + '"][data-i="' + i + '"]');
    if (!popped) Motion.pop(el);
    Motion.buzz(over ? [30, 60, 30, 60, 60] : b ? [15, 50, 25] : 12);
    let msg = b ? b.what + ': ' + setT(l.kg, l.reps) + '.' : '', more = null;
    // Another weight than planned: offer it for the sets that are left.
    if (t && isNum_(t.kg) && isNum_(l.kg) && l.kg !== t.kg && s.id.charAt(0) !== '~' && setsDone(s) < want(s) && s.p.sets.every(x => x.kg === t.kg)) { useKg = {pos: pos, id: s.id, kg: l.kg, day: day, week: week}; msg += (msg ? ' ' : '') + 'Also ' + n2(l.kg) + ' kg for the other sets?'; more = {act: 'usekg', t: 'Yes'}; }
    if (week !== C.current) { if (msg) toast(msg, false, more); return r; }
    // In a superset you rest after both.
    if (two && setsDone(two) < setsDone(s) && setsDone(two) < want(two)) { stopRest(); msg = (b ? b.what + '! ' : '') + 'Now ' + (two.p.name || two.name); more = null; } else if (!over) startRest(s); else stopRest();
    if (msg) toast(msg, false, more);
    const nx = over ? $('view').querySelector('.sum') : $('view').querySelector('.set.next');
    if (nx) setTimeout(() => Motion.reveal(nx, 130, rest ? 160 : 76), 120);
    return r;
  }
  let last = {k: '', at: 0}, pending = null;
  const flush = () => { if (pending) pending(); };       // finish a tick that is still being worked out
  function tick(pos, i) {
    // A second tap by accident, right after the first, does not clear the set again.
    const k = [week, day, pos, i].join('|'), twice = last.k === k && performance.now() - last.at < 350;
    if (twice) return;
    last = {k: k, at: performance.now()};
    const s = slot(pos), t = s.p.sets[i], l = logsOf(s)[i];
    if (isIn(l)) {
      // Unticking clears the set. Undo brings it back.
      open[day + '|' + pos] = true;
      change(() => Core.setLog(S, week, day, pos, i, {kg: '', reps: '', note: l.note}), 'Set ' + (i + 1) + ' cleared');
      return;
    }
    // As many reps as you can, no weight yet, or an effort to fill in: ask.
    if (!t || t.amrap || t.rpe || !isNum_(t.kg)) { editSet(pos, i); return; }
    // Green at once; the targets are worked out right after the screen has shown it.
    const b = $('view').querySelector('[data-act=tick][data-pos="' + pos + '"][data-i="' + i + '"]'), row = b && b.closest('.set');
    if (row) { row.classList.add('done'); b.setAttribute('aria-pressed', 'true'); Motion.pop(b); }
    let ran = false;
    const go = () => { if (ran) return; ran = true; if (pending === go) pending = null; log(pos, i, {kg: t.kg, reps: t.reps, note: l ? l.note : ''}, true, true); };
    pending = go;
    requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, document.hidden ? 0 : 200);
  }

  function menu(pos) {
    const s = slot(pos), nm = s.p.name || s.name, has = setsDone(s) > 0, guest = s.id.charAt(0) === '~', me = stored(s.id), two = partner(s, simDay());
    const why = has ? 'Clear its logged sets first' : '', no = a => (has ? 'nope' : a);
    const it = [{act: 'warmup', t: 'Warm-up sets'}, {act: 'extraset', t: 'Add an extra set'}, {act: 'exhistory', v: s.id, t: 'History and bests'},
      {act: no('swaplist'), t: 'Swap for another exercise', s: why || 'This week only'}, {act: no('movelist'), t: 'Move to another day', s: why || 'This week only'}];
    if (!guest) it.push({act: 'proglist', t: 'Change progression', s: 'This week only. Now: ' + (s.p.disp || s.p.style)}, {act: 'targetform', t: 'Change target', s: 'Later weeks follow it'});
    if (Core.wasAdded(S, week, day, s.id)) it.push({act: no('remove'), t: 'Remove from this day', s: why || 'You added it this week'});
    else it.push({act: no('skip'), t: 'Skip this week', s: why || 'It is back next week'});
    if (me && S.setup.grid[day - 1].ids.includes(s.id)) it.push(two ? {act: 'unpair', t: 'Stop the superset', s: 'With ' + (two.p.name || two.name)} : {act: 'pairlist', t: 'Make a superset', s: 'Do it in turns with another exercise'});
    if (me) it.push({act: 'liftform', v: s.id, t: 'Edit this exercise', s: 'For the whole program: sets × reps, step, rest time, reminder'});
    show('<h2 id="sheet-title">' + esc(nm) + '</h2>' + list(it), {kind: 'menu', pos: pos});
  }
  function pairList() {
    const s = slot(panel.pos), ids = S.setup.grid[day - 1].ids;
    const o = ordered(simDay()).filter(x => x !== s && ids.includes(x.id));
    show('<h2 id="sheet-title">Superset with</h2><p class="sub">You do the two in turns and rest after both. It stays that way every week.</p>' + (o.length ? list(o.map(x => ({act: 'pairto', v: x.id, t: x.p.name || x.name}))) : '<p class="sub">There is no other exercise of your program on this day.</p>'), {kind: 'pair', id: s.id});
  }
  function dayMenu() {
    const w = simWk().styleOps || {}, dn = (w.day && w.day[day]) || '', ch = wk().ops.length;
    show('<h2 id="sheet-title">Day ' + day + ' and week ' + week + '</h2>' + list([{act: 'widelist', v: 'day', t: 'Progression for the whole day', s: 'This week only' + (dn ? '. Now: ' + dn : '')}, {act: 'widelist', v: 'week', t: 'Progression for the whole week', s: 'This week only' + (w.week ? '. Now: ' + w.week : '')},
      {act: ch ? 'resetweek' : 'nope', t: 'Undo all changes to this week', s: ch ? 'Swaps, moves, own targets and progressions. Logged sets stay.' : 'There are none'}, {act: 'tabprogram', t: 'Change the program for good', s: 'Days, exercises and progressions'}]), {kind: 'day'});
  }
  function wideList(b) {
    const d = b.dataset.v === 'day';
    show('<h2 id="sheet-title">Progression for ' + (d ? 'day ' + day : 'week ' + week) + '</h2><p class="sub">This week only. An exercise with its own choice for this week keeps it.</p>' +
      list([{act: 'wideto', v: 'Normal', t: 'The usual ones'}].concat(C.cfg.styleList.map(x => ({act: 'wideto', v: x, t: x, s: C.cfg.styles[x.toLowerCase()].desc})))), {kind: 'wide', d: d ? day : 0});
  }
  // Your exercises and the whole list, with a search box. What trains the same muscle comes first.
  function choosePanel(title, sub, act, skip, first, like, p) {
    show('<h2 id="sheet-title">' + esc(title) + '</h2><p class="sub">' + esc(sub) + '</p><label class="lab">Search, or type a new name<input class="field" id="typed" maxlength="60" autocomplete="off"></label><p class="err" id="err" role="alert"></p><div id="opts"></div>', p);
    Object.assign(panel, {act: act, skip: skip, first: first || [], like: like});
    options();
  }
  function options() {
    const p = panel, el = $('opts'); if (!el || !p || !p.act) return;
    const raw = $('typed').value.replace(/\s+/g, ' ').trim(), q = raw.toLowerCase(), words = q.split(' '), where = {}, by = C.cfg.byName;
    const ok = (n, m) => words.every(w => (n + ' ' + m).toLowerCase().includes(w));
    simWk().days.forEach(d => d.slots.forEach(s => { (where[s.id] = where[s.id] || []).push('day ' + d.d); }));
    const all = C.cfg.lifts.filter(L => !p.skip[L.id] && !p.first.some(x => x.v === L.id)).map(L => ({act: p.act, v: L.id, t: L.name, m: History.musclesOf(S, L.id)[0], s: where[L.id] ? 'Also on ' + where[L.id].join(' and ') : 'In your program', mine: 1}))
      .concat(Lib.EX.filter(x => !by[x.name.toLowerCase()] && !p.skip['~' + x.name]).map(x => ({act: p.act, v: '~' + x.name, t: x.name, m: x.muscle, s: x.muscle + ' · ' + x.equip.replace(/ \(.*/, '')})))
      .filter(x => ok(x.t, x.m)).sort((a, b) => (b.mine || 0) - (a.mine || 0) || a.t.localeCompare(b.t));
    const part = (h, l) => (l.length ? '<h3>' + esc(h) + '</h3>' + list(l) : ''), same = p.like ? all.filter(x => x.m === p.like) : [], rest = all.filter(x => !same.includes(x));
    el.innerHTML = (q && !by[q] && !Lib.byName[q] ? '<button class="btn dash wide" data-act="' + p.act + 'typed">Use “' + esc(raw) + '”</button>' : '') + (q ? '' : p.first.length ? list(p.first) : '') +
      part('Also for ' + (p.like || '').toLowerCase(), same) + part('Your' + (same.length ? ' other' : '') + ' exercises', rest.filter(x => x.mine)) + part('More exercises', rest.filter(x => !x.mine)) + (all.length ? '' : '<p class="sub gap">Nothing in the list matches.</p>');
  }
  function swapList() {
    const s = slot(panel.pos), skip = {}, base = s.base && s.base !== s.id ? lift(s.base) : null;
    simDay().slots.forEach(x => { skip[x.id] = 1; });
    choosePanel('Swap ' + (s.p.name || s.name), 'This week only. If the new exercise is on another day, the two trade places.', 'swapto', skip,
      base && !skip[base.id] ? [{act: 'swapto', v: base.id, t: base.name, s: 'The usual one here'}] : [], History.musclesOf(S, s.id, s.name)[0], {kind: 'swap', pos: s.pos});
  }
  function addList() {
    const skip = {};
    simDay().slots.forEach(x => { skip[x.id] = 1; });
    choosePanel('Add an exercise to day ' + day, 'This week only.', 'addit', skip, [], '', {kind: 'add'});
  }
  // A typed name that is one of your exercises is that exercise.
  function typedId() {
    const t = $('typed').value.replace(/\s+/g, ' ').trim();
    if (!t) { $('err').textContent = 'Type the name of an exercise first.'; $('typed').focus(); return null; }
    const L = C.cfg.byName[t.toLowerCase()];
    return L ? L.id : '~' + t;
  }
  const nameOfId = id => (id.charAt(0) === '~' ? id.slice(1) : lift(id).name);
  function moveList() {
    const s = slot(panel.pos), has = {};
    simWk().days.forEach(d => d.slots.forEach(x => { if (x.id === s.id) has[d.d] = 1; }));
    const ds = [1, 2, 3, 4, 5, 6, 7].filter(d => !has[d]).map(d => { const dd = simWk().days.find(x => x.d === d); return {act: 'moveto', v: d, t: 'Day ' + d, s: dd ? (dd.slots.map(x => x.p.name || x.name).join(', ') || 'Cardio') : 'No training planned'}; });
    show('<h2 id="sheet-title">Move ' + esc(s.p.name || s.name) + ' to</h2>' + list(ds), {kind: 'move', pos: s.pos});
  }
  function progList() {
    const s = slot(panel.pos), L = lift(s.id), usual = s.p.main || L.style;
    const it = [{act: 'progto', v: 'Normal', t: usual, s: 'The usual one', on: !s.p.temp}];
    C.cfg.styleList.filter(x => x !== usual).forEach(x => { const st = C.cfg.styles[x.toLowerCase()]; it.push({act: 'progto', v: x, t: x, s: st.desc, on: s.p.temp && s.p.style === x}); });
    show('<h2 id="sheet-title">Progression for ' + esc(s.p.name || s.name) + '</h2><p class="sub">This week only. Next week the usual one carries on.</p>' + list(it), {kind: 'prog', pos: s.pos});
  }
  const REPS_TOO = {adapt: 1, double: 1, triple: 1, pyramid: 1, rpedouble: 1};
  function targetForm() {
    const s = slot(panel.pos), t = s.p.sets[0] || {}, reps = !!REPS_TOO[s.p.eng];
    const mine = s.p.sets.some(x => x.mineKg || x.mineReps), uneven = s.p.sets.some(x => x.kg !== t.kg);
    show('<h2 id="sheet-title">Target for ' + esc(s.p.name || s.name) + '</h2><p class="sub">' + (uneven ? 'For the first set; the other sets and later weeks follow it.' : 'All sets and later weeks follow it.') + '</p>' +
      step('e-kg', 'Weight in kg', isNum_(t.kg) ? t.kg : '', 'decimal') + (reps ? step('e-reps', 'Reps', t.reps, 'numeric') : '') + '<p class="err" id="err" role="alert"></p>' +
      '<div class="row">' + (mine ? '<button class="btn" data-act="cleartarget">Use the worked-out target</button>' : '') + '<button class="btn main" data-act="savetarget">Save target</button></div>',
    {kind: 'target', pos: s.pos, inc: incOf(s.id), kg: t.kg, reps: t.reps, hasReps: reps});
  }
  function saveTarget() {
    const p = panel, kg = readNum('e-kg'), reps = p.hasReps ? readNum('e-reps') : p.reps;
    if (kg === '' || Number.isNaN(kg) || kg > 1000) { $('err').textContent = 'Weight must be a number of kg, such as 42.5.'; return; }
    if (p.hasReps && (reps === '' || Number.isNaN(reps) || reps < 1 || reps !== Math.round(reps) || reps > 100)) { $('err').textContent = 'Reps must be a whole number, such as 8.'; return; }
    close();
    if (kg === p.kg && reps === p.reps) return;
    change(() => {
      let r = {ok: true};
      if (kg !== p.kg) r = Core.target(S, week, day, p.pos, 1, 'kg', kg);
      if (r.ok && p.hasReps && reps !== p.reps) r = Core.target(S, week, day, p.pos, 1, 'reps', reps);
      return r;
    }, 'Target changed');
  }

  // ------------------------------------------------------------ rest timer
  const clockT = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const restOf = s => Coach.rest(S, s.id, (s.p && s.p.tier) || s.tier, s.name);
  // Kept outside the page too, so that the clock runs on when the phone closes the app in between.
  const keepRest = () => { try { if (rest && !rest.rung) localStorage.setItem('rest', JSON.stringify(rest)); else localStorage.removeItem('rest'); } catch (e) { /* not kept */ } };
  function wakeRest() { try { const r = JSON.parse(localStorage.getItem('rest') || 'null'); if (r && S && r.end > Date.now()) { rest = r; drawRest(); } else localStorage.removeItem('rest'); } catch (e) { /* none */ } }
  function startRest(s) {
    const sec = restOf(s);
    if (!sec) { stopRest(); return; }
    ready();
    const nx = nextOf(simDay()), z = nx && slot(nx[0]), t = z && z.p.sets[nx[1]];
    rest = {end: Date.now() + sec * 1000, total: sec, id: s.id, name: s.p.name || s.name, next: z ? (z === s ? 'Set ' + (nx[1] + 1) : z.p.name || z.name) + (t ? ': ' + setT(t.kg, t.reps, t.amrap ? '+' : '') : '') : '', rung: false};
    keepRest(); keepAwake(true);
    $('rest').innerHTML = '';
    drawRest();
  }
  function stopRest() { rest = null; keepRest(); keepAwake(false); drawRest(); }
  function drawRest() {
    const el = $('rest');
    document.body.classList.toggle('resting', !!rest);
    if (!rest) { el.hidden = true; return; }
    const ms = rest.end - Date.now(), left = Math.ceil(ms / 1000), over = left <= 0;
    if (over && -ms > 60000) { stopRest(); return; }
    if (over && !rest.rung) { rest.rung = true; keepRest(); keepAwake(false); Motion.buzz([250, 120, 250]); beep(); }
    if (el.hidden || !el.firstChild || el.dataset.over !== String(over)) {
      el.hidden = false; el.dataset.over = String(over);
      el.classList.toggle('over', over);
      el.innerHTML = '<i class="line"><i id="rest-bar"></i></i><button class="time" data-act="restform" aria-label="Change the rest time of ' + esc(rest.name) + '"><b id="rest-t" role="timer"></b><small>' + esc(rest.next ? 'Next: ' + rest.next : 'Rest') + '</small></button>' +
        (over ? '' : '<button data-act="restmore">+30 s</button>') + '<button data-act="reststop">' + (over ? 'Close' : 'Skip') + '</button>';
    }
    const t = over ? 'Rest is over' : clockT(left);
    if ($('rest-t').textContent !== t) $('rest-t').textContent = t;
    $('rest-bar').style.transform = 'scaleX(' + Math.max(0, Math.min(1, ms / 1000 / rest.total)).toFixed(3) + ')';
  }
  setInterval(() => { if (rest) drawRest(); }, 250);
  function restForm() {
    if (!rest) return;
    const l = stored(rest.id), now = l && isNum_(l.rest) ? l.rest : null, sug = Coach.suggested(S, rest.id, l ? l.tier : 'T3', rest.name);
    if (!l) { toast(rest.name + ' is only here this week, so its rest time cannot be kept.'); return; }
    show('<h2 id="sheet-title">Rest after ' + esc(rest.name) + '</h2><p class="sub">Counts for this rest and every time after it.</p><div class="chips">' + [30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300].map(x => '<button data-act="restset" data-v="' + x + '" aria-pressed="' + (now === x) + '">' + clockT(x) + '</button>').join('') + '</div>' +
      '<div class="row"><button class="btn" data-act="restset" data-v="" aria-pressed="' + (now === null) + '">' + (S.prefs.autoRest === false ? 'As in settings (' + clockT(S.prefs.rest) + ')' : 'Suggested (' + clockT(sug) + ')') + '</button><button class="btn" data-act="restset" data-v="0">No timer</button></div>', {kind: 'rest', id: rest.id});
  }
  // Two short beeps. A phone only allows sound that was prepared during a tap.
  let sound = null;
  function ready() { if (!S.prefs.sound) return; try { sound = sound || new (window.AudioContext || window.webkitAudioContext)(); if (sound.state === 'suspended') sound.resume(); } catch (e) { sound = null; } }
  function beep() {
    if (!S.prefs.sound || !sound) return;
    [0, .25].forEach(at => { const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + at; o.frequency.value = 880; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .2); });
  }
  // The screen stays on while you rest, so that the buzz comes through.
  async function keepAwake(on) {
    try {
      if (on && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); if (!rest) keepAwake(false); }
      else if (!on && wake) { const w = wake; wake = null; await w.release(); }
    } catch (e) { /* the phone said no (battery saver): the timer still runs */ }
  }

  // ------------------------------------------------------------ backup and settings
  const ago = t => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DAY); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };
  function data() {
    const r = S.prefs.rest, sets = Core.countSets(S);
    return '<div class="page"><h1>Backup and settings</h1>' + (UI.sync ? UI.sync().card() : '') +
      '<section class="card"><h2>Backup</h2><p class="strong">' + (S.lastBackup ? 'Last backup: ' + ago(S.lastBackup) : 'No backup yet') + '</p>' +
      '<p>' + (UI.sync && UI.sync().on ? 'Your synced log is also in your private repository. A backup file is an extra copy.' : 'Your logs exist only on this device. If you lose it or clear Chrome\'s data, a backup is the only way to get them back.') + '</p>' +
      '<button class="btn main wide" data-act="backup">Send a backup to Drive</button><button class="btn wide" data-act="download">Save a backup on this phone</button></section>' +
      '<section class="card"><h2>Rest timer</h2><p>Starts when you log a set. Tap the running timer to set a time for that exercise.</p><div class="chips two"><button data-act="autorest" data-v="1" aria-pressed="' + (S.prefs.autoRest !== false) + '">Suggested per exercise</button><button data-act="autorest" data-v="" aria-pressed="' + (S.prefs.autoRest === false) + '">The same for all</button></div>' +
      (S.prefs.autoRest !== false ? '<p class="gap">3:00 for main lifts, 1:30 to 2:30 for other big ones and 1:15 for small ones. A time you set yourself comes first.</p>' : '<div class="step gap"><button data-act="restless" aria-label="15 seconds less">−</button>' +
      '<input value="' + (r ? clockT(r) : 'Off') + '" readonly aria-label="Rest time"><button data-act="restplus" aria-label="15 seconds more">+</button></div>') + '</section>' +
      '<section class="card"><h2>Sound</h2><p>Two beeps when your rest is over.</p><button class="btn wide" data-act="sound" aria-pressed="' + !!S.prefs.sound + '">' + (S.prefs.sound ? 'Sound is on' : 'Sound is off') + '</button></section>' +
      '<section class="card"><h2>Bar and plates</h2><p>For the plate calculator. Bar weight in kg:</p><div class="step"><button data-act="barless" aria-label="Lighter bar">−</button><input value="' + n2(S.prefs.bar) + '" readonly aria-label="Bar weight in kg"><button data-act="barplus" aria-label="Heavier bar">+</button></div>' +
      '<p class="gap">Plates your gym has, in kg:</p><div class="chips">' + [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, .5].map(k => '<button data-act="plate" data-v="' + k + '" aria-pressed="' + S.prefs.plates.includes(k) + '">' + n2(k) + '</button>').join('') + '</div></section>' +
      '<section class="card"><h2>Your log as a spreadsheet</h2><p>All ' + (S.past.reduce((a, b) => a + b.sessions.reduce((c, x) => c + (x.sets ? x.sets.length : 0), 0), 0) + sets) + ' logged sets in one file, for Google Sheets or Excel.</p><button class="btn wide" data-act="csv">Export the log</button></section>' +
      '<section class="card"><h2>Start over or go back</h2><p>These replace what is in the app now. You can go back to it afterwards.</p>' +
      '<button class="btn wide" data-act="newprogram">Make a new program</button><button class="btn wide" data-act="pickfile">Open a backup or program file</button><div id="copies" data-keep></div></section>' +
      '<section class="card"><h2>Offline</h2><p class="strong" id="off" data-keep>Checking…</p><p id="safe" data-keep></p><p>Version ' + VERSION + '</p></section></div>';
  }
  async function fillData() {
    let ready = false;
    try { ready = !!(navigator.serviceWorker && navigator.serviceWorker.controller) && (await caches.keys()).length > 0; } catch (e) { /* not available */ }
    let kept = false;
    try { kept = !!(navigator.storage && await navigator.storage.persisted()); } catch (e) { /* not available */ }
    let ks = [];
    try { ks = await Store.copies(); } catch (e) { /* none */ }
    if (tab !== 'data' || !$('off')) return;
    $('off').textContent = ready ? 'Ready to use without internet' : 'Not ready for offline use yet. Keep the app open with internet for a moment.';
    $('safe').textContent = kept ? 'The phone has promised not to clean up your logs by itself.' : 'If the phone runs very low on space, it may clean up your logs. Installing the app on your home screen makes that less likely.';
    const days = ks.filter(k => k !== 'replaced').sort().reverse();
    $('copies').innerHTML = list((ks.includes('replaced') ? [{act: 'copy', v: 'replaced', t: 'What was here before the last replacement'}] : [])
      .concat(days.map(k => { const d = Core.dateOf(k); return {act: 'copy', v: k, t: 'Before your first change on ' + fmt_(d, 'EEE d MMM')}; })));
  }
  const backupText = () => JSON.stringify(Object.assign({}, S, {lastBackup: Date.now()}));
  function backedUp() { S.lastBackup = Date.now(); save(true); draw(); }
  // Hands a file to the phone's share menu (Drive, mail...), or saves it in Downloads.
  async function pass(text, name, type, straight) {
    const f = new File([text], name, {type: type});
    if (!straight && navigator.canShare && navigator.canShare({files: [f]})) {
      try { await navigator.share({files: [f]}); return 'sent'; } catch (e) { if (e.name === 'AbortError') return ''; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return 'saved';
  }
  async function backup(straight) {
    // Phones only pass on certain kinds of files, so this one is a text file.
    const r = await pass(backupText(), 'training-backup-' + Core.isoOf(new Date()) + '.txt', 'text/plain', straight === true);
    if (!r) { toast('No backup made.'); return; }
    backedUp();
    toast(r === 'sent' ? 'Sent. Check that the file is in your Drive.' : 'Backup saved in your Downloads.');
  }
  function offer(text) {
    const r = Core.readBackup(text);
    if (!r.ok) { toast(r.msg); return; }
    if (!S) { replace(r.state); return; }
    show('<h2 id="sheet-title">Replace what is in the app?</h2><p class="sub">Now: ' + esc(S.name) + ', ' + Core.countSets(S) + ' sets logged.</p>' +
      '<p class="sub">New: ' + esc(r.state.name) + ', ' + Core.countSets(r.state) + ' sets logged.</p>' +
      '<div class="row"><button class="btn" data-act="close">Keep what I have</button><button class="btn main" data-act="replace">Replace</button></div>', {kind: 'replace', state: r.state});
  }
  async function replace(st) {
    try { if (S) await Store.keep(JSON.stringify(S)); } catch (e) { toast('The phone could not keep a copy of what you have, so nothing was replaced.'); return; }
    S = Core.normal(st); if (!S.started) S.started = Date.now();
    S.line = {id: Math.random().toString(36).slice(2) + Date.now().toString(36), at: Date.now()};     // syncing: this one replaces, it is not mixed with the old one
    undo = null; tab = 'workout'; work(); goToday(); stopRest(); draw(); window.scrollTo(0, 0);
    save(true);
    askToKeep();
  }
  function askToKeep() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(() => { if (tab === 'data') fillData(); }); } catch (e) { /* not available */ } }

  // ------------------------------------------------------------ taps
  const nudge = (id, dir) => { const el = $(id), v = readNum(id), by = id === 'e-kg' ? panel.inc : 1; const x = Math.max(0, r2_((Number.isNaN(v) || v === '' ? 0 : v) + dir * by)); el.value = n2(x); if (id === 'e-kg') drawPlates(); };
  const acts = {
    tab: b => { const o = ['workout', 'program', 'progress', 'data'], a = o.indexOf(tab), z = o.indexOf(b.dataset.tab); if (a === z) { window.scrollTo({top: 0, behavior: Motion.calm() ? 'auto' : 'smooth'}); return; } moving = z > a ? 1 : -1; tab = b.dataset.tab; draw(); window.scrollTo(0, 0); },
    week: b => { moving = Number(b.dataset.by); week = Math.max(1, Math.min(C.cfg.weeks, week + Number(b.dataset.by))); if (week === C.current) pickDay(); else { open = {}; if (!simDay()) pickDay(); } draw(); window.scrollTo(0, 0); },
    today: () => { moving = C.current > week ? 1 : -1; goToday(); draw(); window.scrollTo(0, 0); },
    day: b => { const d = Number(b.dataset.d); if (d === day) return; moving = d > day ? 1 : -1; day = d; open = {}; draw(); window.scrollTo(0, 0); },
    unfold: b => { open[day + '|' + b.dataset.pos] = true; draw(); },
    tick: b => tick(Number(b.dataset.pos), Number(b.dataset.i)),
    edit: b => editSet(Number(b.dataset.pos), Number(b.dataset.i)),
    saveset: saveSet,
    clearset: () => { const p = panel, l = logsOf(slot(p.pos))[p.i]; close(); open[day + '|' + p.pos] = true; change(() => Core.setLog(S, week, day, p.pos, p.i, {kg: '', reps: '', note: ''}), l ? 'Set ' + (p.i + 1) + ' cleared' : ''); },
    less: b => nudge(b.dataset.for, -1), more: b => nudge(b.dataset.for, 1),
    menu: b => menu(Number(b.dataset.pos)), nope: () => {},
    warmup: warmupPanel, warmed: b => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); },
    extraset: () => { const p = panel.pos, s = slot(p), n = Math.max(s.p.sets.length, logsOf(s).reduce((a, l, i) => (isIn(l) ? i + 1 : a), 0)); editSet(p, n); },
    skip: () => { const p = panel, nm = slot(p.pos).p.name; close(); change(() => Core.skip(S, week, day, p.pos), 'Skipped ' + nm + ' this week'); if (!simDay()) { pickDay(); draw(); } },
    pairlist: pairList, pairto: b => { const id = panel.id; close(); change(() => Core.pair(S, day, id, b.dataset.v), 'Superset made'); }, unpair: () => { const id = slot(panel.pos).id; close(); change(() => Core.pair(S, day, id, ''), 'No longer a superset'); },
    daymenu: dayMenu, widelist: wideList, wideto: b => { const d = panel.d; close(); change(() => Core.wideStyle(S, week, d, b.dataset.v), b.dataset.v === 'Normal' ? 'Back to the usual progressions' : b.dataset.v + (d ? ' for this day' : ' for this week')); },
    resetweek: () => { close(); change(() => Core.resetWeek(S, week), 'Changes to this week undone'); if (!simDay()) { pickDay(); draw(); } }, tabprogram: () => { close(); acts.tab({dataset: {tab: 'program'}}); },
    sound: () => { S.prefs.sound = !S.prefs.sound; save(true); draw(); }, barless: () => { S.prefs.bar = Math.max(0, S.prefs.bar - 2.5); save(true); draw(); }, barplus: () => { S.prefs.bar = Math.min(50, S.prefs.bar + 2.5); save(true); draw(); },
    plate: b => { const k = Number(b.dataset.v), h = S.prefs.plates; S.prefs.plates = h.includes(k) ? h.filter(x => x !== k) : h.concat([k]).sort((x, y) => y - x); save(true); draw(); },
    csv: () => pass(History.csv(S, C), 'training-log-' + Core.isoOf(new Date()) + '.csv', 'text/csv'),
    swaplist: swapList, movelist: moveList, proglist: progList, targetform: targetForm, add: addList,
    swapto: b => { const p = panel; close(); change(() => Core.swap(S, week, day, p.pos, b.dataset.v), 'Swapped in ' + nameOfId(b.dataset.v)); },
    swaptotyped: () => { const p = panel, id = typedId(); if (id) { close(); change(() => Core.swap(S, week, day, p.pos, id), 'Swapped in ' + nameOfId(id)); } },
    addit: b => { close(); change(() => Core.add(S, week, day, b.dataset.v), 'Added ' + nameOfId(b.dataset.v)); },
    addittyped: () => { const id = typedId(); if (id) { close(); change(() => Core.add(S, week, day, id), 'Added ' + nameOfId(id)); } },
    remove: () => { const p = panel, nm = slot(p.pos).p.name; close(); change(() => Core.removeAdded(S, week, day, p.pos), 'Removed ' + nm); },
    moveto: b => { const p = panel, nm = slot(p.pos).p.name; close(); change(() => Core.move(S, week, day, p.pos, Number(b.dataset.v)), 'Moved ' + nm + ' to day ' + b.dataset.v); if (!simDay()) { pickDay(); draw(); } },
    progto: b => { const p = panel; close(); change(() => Core.progression(S, week, day, p.pos, b.dataset.v), b.dataset.v === 'Normal' ? 'Back to the usual progression' : b.dataset.v + ' this week'); },
    savetarget: saveTarget,
    cleartarget: () => { const p = panel; close(); change(() => { let r = {ok: true}; const c = slot(p.pos).p.sets.length; for (let i = 1; i <= c; i++) { Core.target(S, week, day, p.pos, i, 'kg', null); r = Core.target(S, week, day, p.pos, i, 'reps', null); } return r; }, 'Back to the worked-out target'); },
    unlock: () => change(() => Core.unlock(S, week, true)), lock: () => change(() => Core.unlock(S, week, false)),
    undo: () => { if (!undo) return; const was = S.setup.bloc; S = JSON.parse(undo); undo = null; work(); if (S.setup.bloc !== was || week > C.cfg.weeks) goToday(); if (!simDay()) pickDay(); toast('Undone'); save(); draw(); },
    close: close,
    restmore: () => { if (rest) { rest.end += 30000; rest.total += 30; keepRest(); drawRest(); } }, reststop: stopRest, restform: restForm,
    restset: b => {
      const id = panel.id, v = b.dataset.v === '' ? null : Number(b.dataset.v), nm = stored(id).name; close();
      change(() => { stored(id).rest = v; return {ok: true}; }, v === 0 ? 'No timer after ' + nm : 'Rest after ' + nm + ': ' + clockT(v === null ? Coach.rest(S, id) || S.prefs.rest : v));
      if (rest && rest.id === id) { const sec = Coach.rest(S, id); if (!sec) stopRest(); else { rest.end += (sec - rest.total) * 1000; rest.total = sec; keepRest(); drawRest(); } }
    },
    autorest: b => { S.prefs.autoRest = !!b.dataset.v; save(true); draw(); },
    usekg: () => { const u = useKg; useKg = null; toast(''); if (!u || u.day !== day || u.week !== week || !slot(u.pos) || slot(u.pos).id !== u.id) return; change(() => Core.target(S, week, day, u.pos, 1, 'kg', u.kg), 'Target is now ' + n2(u.kg) + ' kg'); },
    shortlist: shortList, shortoff: () => change(() => { delete S.short[shortKey(day)]; return {ok: true}; }, 'Back to the full workout'),
    shortto: b => { const m = Number(b.dataset.v), r = shortened(simDay(), m); close(); change(() => { S.short[shortKey(day)] = {min: m, sets: r.sets}; return {ok: true}; }, 'Shortened to about ' + r.time + ' min'); },
    putback: b => { const s = slot(Number(b.dataset.pos)); change(() => { const k = shortKey(day), c = S.short[k], x = Object.assign({}, c && c.sets); delete x[Coach.cutKey(s)]; if (Object.keys(x).length) S.short[k] = {min: c.min, sets: x}; else delete S.short[k]; return {ok: true}; }, (s.p.name || s.name) + ' is back'); },
    tiphide: b => { S.hush[b.dataset.v] = 1; C.tips = null; save(true); draw(); },
    tipgo: b => { const t = tips().find(x => x.key === b.dataset.v); if (t) change(() => { const r = Core.target(S, t.to.n, t.to.d, t.to.pos, t.to.set || 1, 'kg', t.to.kg); if (r.ok) S.hush[t.key] = 1; return r; }, 'Planned at ' + n2(t.to.kg) + ' kg'); },
    restless: () => { S.prefs.rest = Math.max(0, S.prefs.rest - 15); save(true); draw(); }, restplus: () => { S.prefs.rest = Math.min(600, S.prefs.rest + 15); save(true); draw(); },
    backup: () => backup(), download: () => backup(true), pickfile: () => { $('file').value = ''; $('file').click(); },
    copy: async b => { const t = await Store.copy(b.dataset.v); if (t) offer(t); }, replace: () => { const st = panel.state; close(); replace(st); },
    sample: () => replace(Core.sample(new Date())),
    clearsample: () => show('<h2 id="sheet-title">Clear the made-up workouts?</h2><p class="sub">You go back to the start screen, where you can open your own program file.</p><div class="row"><button class="btn" data-act="close">Not yet</button><button class="btn main" data-act="clearnow">Clear them</button></div>', {kind: 'clear'}),
    clearnow: async () => { close(); try { await saving; await Store.clear(); S = null; C = null; tab = 'workout'; stopRest(); toast(''); draw(); if (UI.sync) UI.sync().soon(); } catch (e) { toast('That did not work. Nothing was cleared.'); } },
    resave: () => save(), update: () => { if (newVersion) newVersion.postMessage('use now'); }
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled || !acts[b.dataset.act]) return;
    flush(); acts[b.dataset.act](b);
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'file') { const f = e.target.files[0]; if (f) f.text().then(offer, () => toast('The file could not be read.')); return; }
    if (e.target.matches('[data-cardio]')) {
      const v = id => readNum(id), a = v('c-min'), b = v('c-km');
      if (Number.isNaN(a) || Number.isNaN(b) || a > 1000 || b > 1000) { toast('Minutes and km must be numbers, such as 30 or 4.5.'); return; }
      const x = wk().cardio[day];
      // No redraw: it would close the keyboard when you go from one box to the other.
      const r = Core.setCardio(S, week, day, {kg: a, reps: b, note: x.note});
      if (r.ok) { work(); save(); } else toast(r.msg);
    }
  });
  document.addEventListener('input', e => { if (e.target.id === 'e-kg') drawPlates(); if (e.target.id === 'typed') options(); if (UI.oninput) UI.oninput(e); });
  document.addEventListener('focusin', e => { if (e.target.matches('.step input:not([readonly])')) e.target.select(); });
  document.addEventListener('keydown', e => {
    if (!panel) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); const m = $('sheet').querySelector('.btn.main'); if (m) m.click(); }
    if (e.key === 'Tab') {
      const f = [...$('sheet').querySelectorAll('button, input, select')], a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });

  // ------------------------------------------------------------ gestures
  Motion.drag($('sheet'), close);
  Motion.hold('.step button', b => { if (acts[b.dataset.act]) { acts[b.dataset.act](b); Motion.buzz(6); } });
  Motion.swipe($('view'), () => !!S && tab === 'workout' && !panel, dir => {
    const ds = simWk().days, i = ds.findIndex(x => x.d === day) + dir;
    if (ds[i]) acts.day({dataset: {d: ds[i].d}});
  });

  // ------------------------------------------------------------ start, coming back, new versions
  let seen = '';
  async function read() {
    const t = await Store.load();
    if (!t) { S = null; C = null; return; }
    S = Core.normal(JSON.parse(t)); work();
  }
  document.addEventListener('visibilitychange', () => {
    flush();
    if (document.visibilityState !== 'visible' || !S) return;
    if (rest && !rest.rung) keepAwake(true);
    const now = Core.isoOf(new Date());
    if (now === seen) return;
    // A new day: the week may have changed.
    seen = now;
    const was = C.current; work();
    if (!panel) { if (C.current !== was) goToday(); draw(); }
  });
  const busy = () => !!panel || !!(document.activeElement && document.activeElement.matches('input:not([type=checkbox]):not([readonly]), select'));
  async function reread() { flush(); stale = false; await saving; await read(); fit(); }
  function fit() { if (S && !simWk()) goToday(); if (S && !simDay()) pickDay(); draw(); }
  if (chan) chan.onmessage = () => { if (busy()) stale = true; else reread(); };
  // What syncing brought in. false when something was changed here in the meantime.
  async function apply(st, seenAt, keep) {
    flush();
    if (S && !S.sample && (S.touched || 0) > seenAt) return false;
    if (keep && S && !S.sample) await Store.keep(JSON.stringify(S));
    if (S && !S.sample && (S.touched || 0) > seenAt) return false;
    const first = !S || S.sample, w = first ? 0 : C.current, b = first ? 0 : S.setup.bloc;
    S = Core.normal(clone_(st)); undo = null; toast(''); work();
    const text = JSON.stringify(S);
    saving = saving.then(() => Store.save(text, Core.isoOf(new Date()))).then(() => { if (chan) chan.postMessage('saved'); });
    if (first || C.current !== w || S.setup.bloc !== b) goToday();
    fit();
    await saving;
    return true;
  }
  document.addEventListener('focusout', () => after());

  if ('serviceWorker' in navigator) {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(reg => {
      const ready = w => { if (w && navigator.serviceWorker.controller) { newVersion = w; notices(); } };
      if (reg.waiting) ready(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); });
    }).catch(() => {});
    let once = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had && !newVersion) { if (tab === 'data' && S) fillData(); return; } if (!once) { once = true; saving.then(() => location.reload()); } });
  }

  async function start() {
    try { await read(); } catch (e) {
      $('view').innerHTML = '<div class="hello"><h1>Your logs could not be opened</h1><p>Close the app completely and open it again. If that does not help, open your last backup.</p><button class="btn main" data-act="pickfile">Open a backup</button></div>';
      return;
    }
    seen = Core.isoOf(new Date());
    if (S) goToday();
    draw(); wakeRest();
    if (UI.sync) UI.sync().start();
  }
  return {tips, tipHtml, clockT, get S() { return S; }, get C() { return C; }, get panel() { return panel; }, get week() { return week; }, $, esc, n2, kgT, setT, shortT, dates, hist, change, show, close, toast, list, step, readNum, draw, acts, replace, goToday, start, pass, plateText, ago, busy, apply, saved: () => { flush(); return saving; }, status: () => { notices(); if ((tab === 'data' || !S) && !busy()) draw(); }};
})();

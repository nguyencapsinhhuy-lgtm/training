'use strict';
// The building blocks every food and body screen uses: icons, rings, bars, charts, panels, and one way to change something.
const Kit = (() => {
  const {esc, $} = UI, acts = UI.acts;
  const I = {
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M20 20l-4-4', scan: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 9v6M11 9v6M14 9v6M16.5 9v6', camera: 'M4 8h3l1.5-2.5h7L17 8h3v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
    star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z', more: 'M6 12h.01M12 12h.01M18 12h.01', edit: 'M5 19l1-4L16 5l3 3L9 18z', trash: 'M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12', copy: 'M9 9h10v10H9zM5 15V5h10', paste: 'M8 5h8v3H8zM8 6H5v14h14V6h-3', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', text: 'M5 6h14M5 11h14M5 16h9',
    drop: 'M12 4c3.5 4.2 5.5 7 5.5 9.7a5.5 5.5 0 0 1-11 0C6.500 11 8.500 8.200 12 4z', fire: 'M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3.500 2-4.500 0 2 1 2.500 1.500 2.500C11.500 9 10.500 6 12 3z', scale: 'M5 5h14v14H5zM9 9a4 4 0 0 1 6 0l-2 2h-2z', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 8v4.500l3 2', note: 'M6 4h9l4 4v12H6zM14 4v5h5M9 13h7M9 16.500h5', moon: 'M19 14.500A8 8 0 0 1 9.500 5 7.500 7.500 0 1 0 19 14.500z', chart: 'M4 19h16M5 15l4-5 4 3 6-8', bowl: 'M4 11h16a8 8 0 0 1-5 7.400V20H9v-1.600A8 8 0 0 1 4 11zM9 8c0-1.500 1-1.500 1-3M14 8c0-1.500 1-1.500 1-3', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', cal: 'M5 6h14v14H5zM5 10h14M9 4v4M15 4v4', run: 'M13 5.500h.01M9 20l2.500-5-2.500-2.500L11 8l3 2 3 .5M7 12l2-3.500M11.500 15l3 2V21', heart: 'M12 19s-7-4.300-7-9.200A3.800 3.800 0 0 1 12 7.500a3.800 3.800 0 0 1 7 2.300C19 14.700 12 19 12 19z', up: 'M12 19V6M6 11l6-6 6 6', down: 'M12 5v13M6 13l6 6 6-6', info: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 11v5M12 8h.01', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', leaf: 'M5 19c0-9 5-13 14-14 0 9-4 14-11 14M5 19l7-7', pill: 'M8 5a4 4 0 0 0-4 4v0a4 4 0 0 0 1.200 2.800l7 7a4 4 0 0 0 5.600-5.600l-7-7A4 4 0 0 0 8 5M8.500 15.500l6-6', filter: 'M4 6h16M7 12h10M10 18h4', share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7', undo: 'M8 6L4 10l4 4M4 10h10a5 5 0 0 1 0 10h-3'
  };
  const ic = (n, c) => '<svg class="ic' + (c ? ' ' + c : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + I[n] + '"/></svg>';

  // ---- one way to change something in the food part. fn(w): w('doc') gives the document to change. said: shown with Undo.
  let back = null;
  function run(fn, said) { const c = Food.change(fn); if (said) back = c.back; UI.draw(); if (said) UI.toast(said, false, {act: 'k-undo', t: 'Undo'}); return c.r; }
  acts['k-undo'] = () => { if (!back) return; const b = back; back = null; b(); UI.draw(); if (stack.length) swap(); UI.toast('Undone'); };

  // ---- panels with steps: open() starts one, push() goes deeper (a back arrow appears), swap() redraws the one on top, pop() goes back.
  // p: {id, html: () => string, wide: true for a full-height panel, on: called after drawing, off: called when it goes away}
  let stack = [];
  const top = () => stack[stack.length - 1] || null;
  function paint(first) {
    const p = top(), el = $('sheet'); if (!p) return;
    const head = '<div class="ph">' + (stack.length > 1 ? '<button class="pb" data-act="k-pop" aria-label="Back">' + ic('back') + '</button>' : '') + '<h2 id="sheet-title">' + esc(p.title || '') + '</h2>' + (p.side || '') + '<button class="pb" data-act="close" aria-label="Close">' + ic('close') + '</button></div>';
    const inner = p.html(), html = head + '<div class="pc' + (inner.includes('class="t-dock') ? ' dock' : '') + '" data-k="' + p.id + '">' + inner + '</div>';      // a class: :has() here would style the whole panel again at every change
    if (first) { UI.show(html, {kind: 'kit', id: p.id, gone: gone, depth: () => stack.length, back: pop}); el.classList.toggle('tall', !!p.wide); el.classList.toggle('side', stack.some(x => x.wide)); el.scrollTop = p.y || 0; if (p.focus && $(p.focus)) $(p.focus).focus({preventScroll: true}); } else Motion.morph(el, html);
    if (p.on) p.on(el, first);
  }
  const gone = () => { stack.forEach(p => p.off && p.off()); stack = []; $('sheet').classList.remove('tall'); };
  const open = p => { gone(); stack = [p]; paint(true); };
  const push = p => { const t = top(); if (t) t.y = $('sheet').scrollTop; stack.push(p); paint(true); Motion.enter($('sheet').querySelector('.pc'), 1); };
  const swap = () => { if (top()) paint(false); };
  // n: how many steps back. At the first one it closes.
  function pop(n) { for (let i = 0; i < (n || 1) && stack.length; i++) { const p = stack.pop(); if (p.off) p.off(); } if (stack.length) { paint(true); Motion.enter($('sheet').querySelector('.pc'), -1); } else UI.close(); }
  acts['k-pop'] = () => pop();

  // ---- figures
  // A ring: part 0..1 (more than 1 shows as over). in: what stands in the middle.
  const ring = (part, o) => { o = o || {}; const s = o.size || 120, w = o.w || 10, r = (s - w) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, part || 0)); return '<span class="ring' + (part > 1.05 && !o.fine ? ' over' : '') + '"><svg width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '" aria-hidden="true"><circle class="r0" cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" stroke-width="' + w + '"/><circle class="r1 ' + (o.tone || '') + '" cx="' + s / 2 + '" cy="' + s / 2 + '" r="' + r + '" stroke-width="' + w + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - p)).toFixed(1) + '"/></svg>' + (o.in ? '<span class="rin">' + o.in + '</span>' : '') + '</span>'; };
  // A bar towards a target. t: {min, max}. State: '' under, 'ok' met, 'hi' over the most. Colour never stands alone: the state is also in words for screen readers.
  const state = (x, t) => (!t || (t.min === undefined && t.max === undefined) ? '' : t.max !== undefined && x > t.max ? 'hi' : t.min !== undefined ? (x >= t.min ? 'ok' : '') : 'ok');
  const meter = (x, t, tone) => { const full = t && (t.min !== undefined ? t.min : t.max), st = state(x, t), p = full ? Math.min(1, x / full) : 0; return '<span class="mt ' + st + (tone ? ' ' + tone : '') + '"><svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="mf" width="' + (p * 100).toFixed(1) + '" height="8"/></svg>' + (st === 'hi' ? '<em aria-hidden="true">!</em>' : '') + '</span>'; };

  // ---- charts. One value axis per plot: series with another unit become a plot of their own below, sharing the dates and the cursor.
  // series: [{n: name, u: unit, p: [{x: 'yyyy-mm-dd', y: number}], kind: 'line'|'bar'|'dot', tone: 't1'|'t2'|'t3', goal: number, gn: 'Target 2,100' (its name), step: 7 (bars of a week), band: [lo, hi], ahead: [{x, y}] (dashed forecast)}]
  const store = {}; let seq = 0;
  const short = s => { const d = Core.dateOf(s); return d.getDate() + ' ' + MON_[d.getMonth()]; }, nice = x => { const a = Math.abs(x); return a >= 1000 ? Math.round(x).toLocaleString('en') : a >= 100 ? String(Math.round(x)) : a >= 10 ? String(Math.round(x * 10) / 10) : a >= 1 ? String(Math.round(x * 100) / 100) : a < 1e-9 ? '0' : String(Number(x.toPrecision(2))); };
  function chart(series, o) {
    o = o || {}; series = series.filter(s => s.p.length); if (!series.length) return '<p class="sub">' + esc(o.empty || 'Nothing to show yet.') + '</p>';
    const plots = []; series.forEach(s => { const q = plots.find(x => x[0].u === s.u); if (q) q.push(s); else plots.push([s]); });
    const xs = [].concat(...series.map(s => s.p.concat(s.ahead || []).map(p => p.x))).sort(), day = s => Math.round(Core.dateOf(s).getTime() / 864e5), half = series.some(s => s.kind === 'bar') ? .5 : 0, a = day(o.from || xs[0]) - half, z = Math.max(a + 1, day(o.to || xs[xs.length - 1]) + half), when = s => short(s) + (z - a > 300 ? ' ' + s.slice(0, 4) : ''), W = 340, L = 38, R = 10, H = plots.length > 1 ? 118 : 156, T = 12, B = 20, X = s => L + (W - L - R) * (day(s) - a) / (z - a), key = 'c' + (o.key || ++seq);
    store[key] = {plots: plots, X: X, W: W};
    const svg = plots.map((pl, k) => {
      const ys = [].concat(...pl.map(s => s.p.concat(s.ahead || []).map(p => p.y).concat(s.goal ? [s.goal] : [], s.band || []))), bar = pl.some(s => s.kind === 'bar'); let lo = bar ? Math.min(0, ...ys) : Math.min(...ys), hi = Math.max(...ys); if (hi === lo) { hi += 1; if (!bar) lo -= 1; } const sp = Math.max(0, ...pl.map(s => s.span || 0)) - (hi - lo); if (sp > 0) { if (pl[0].cap) lo = Math.max(0, lo - sp); else { lo -= sp / 2; hi += sp / 2; } }   // s.span: the least an axis covers, s.cap: added below only
      const raw = (hi - lo) / 3, m = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 2.5, 5, 10].map(q => q * m).find(q => q >= raw * .95); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st; const Y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)); let g = (o.spans || []).map(q => { const at = ms => L + (W - L - R) * (Math.max(a, Math.min(z, (ms - new Date(ms).getTimezoneOffset() * 6e4) / 864e5)) - a) / (z - a), x = at(q.a), w = at(q.b) - x; return w > 0 ? '<rect class="sn" x="' + x.toFixed(1) + '" y="' + T + '" width="' + Math.max(1, w).toFixed(1) + '" height="' + (H - T - B) + '"/>' : ''; }).join('');
      for (let v = lo; v <= hi + st / 9; v += st) g += '<line class="gl" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="gt" x="' + (L - 5) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + nice(v) + '</text>';
      pl.forEach((s, i) => {
        const c = s.tone || ['t0', 't1', 't2', 't3'][i % 4], pts = l => l.map(p => X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1)).join(' ');
        if (s.band) g += '<rect class="bd" x="' + L + '" width="' + (W - L - R) + '" y="' + Y(s.band[1]).toFixed(1) + '" height="' + Math.max(1, Y(s.band[0]) - Y(s.band[1])).toFixed(1) + '"/>'; const goal = !s.goal ? '' : '<line class="go" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(s.goal).toFixed(1) + '" y2="' + Y(s.goal).toFixed(1) + '"/>';
        if (s.kind === 'bar') { const w = Math.max(1.5, Math.min(s.step > 1 ? 26 : 16, (W - L - R) / (z - a) * (s.step || 1) - 2)); g += s.p.map(p => { const y = Y(Math.max(0, p.y)), h = Math.max(1, Y(0) - y); const l = Math.max(L, X(p.x) - w / 2), r = Math.min(W - R, X(p.x) + w / 2); return '<rect class="br ' + c + '" x="' + l.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(1.5, r - l).toFixed(1) + '" height="' + h.toFixed(1) + '" rx="' + Math.min(3, w / 2).toFixed(1) + '"/>'; }).join(''); }
        else if (s.kind === 'dot') g += s.p.map(p => '<circle class="dp ' + c + '" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="2.2"/>').join('');
        else { g += '<polyline class="ln ' + c + '" points="' + pts(s.p) + '"/>'; const e = s.p[s.p.length - 1]; if (s.ahead && s.ahead.length) g += '<polyline class="ln dash ' + c + '" points="' + pts([e].concat(s.ahead)) + '"/>'; g += (s.p.length <= 14 && !s.plain ? s.p : [e]).map(p => '<circle class="dt ' + c + '" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="4"/>').join(''); } g += goal;
      });
      const names = pl.map((s, i) => '<span><i class="' + (s.tone || ['t0', 't1', 't2', 't3'][i % 4]) + '"></i>' + esc(s.n) + '</span>' + (s.gn ? '<span class="gn">' + esc(s.gn) + '</span>' : '')).join('');
      return '<div class="cn">' + names + '<small>' + esc(pl[0].u) + '</small></div><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(pl.map(s => s.n + ' from ' + nice(s.p[0].y) + ' to ' + nice(s.p[s.p.length - 1].y) + ' ' + s.u).join(', ')) + '">' + g + '<line class="cr" x1="0" x2="0" y1="' + T + '" y2="' + (H - B) + '"/>' + (k === plots.length - 1 ? '<text class="gt" x="' + L + '" y="' + (H - 4) + '">' + when(o.from || xs[0]) + '</text>' + (z - a > 9 && !o.few ? '<text class="gt" x="' + (L + W - R) / 2 + '" y="' + (H - 4) + '" text-anchor="middle">' + short(Food.shift(o.from || xs[0], Math.floor((z - a) / 2))) + '</text>' : '') + '<text class="gt" x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end">' + when(o.to || xs[xs.length - 1]) + '</text>' : '') + '</svg>';
    }).join('');
    return '<figure class="ch" data-chart="' + key + '" tabindex="0">' + svg + '<figcaption class="tip" hidden></figcaption></figure>';
  }
  function hover(e) {
    const f = e.target.closest && e.target.closest('.ch'); if (!f) return; const c = store[f.dataset.chart]; if (!c) return; const s0 = f.querySelector('svg'), r = s0.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * c.W; let best = null, d0 = 1e9;
    c.plots.forEach(pl => pl.forEach(s => s.p.forEach(p => { const d = Math.abs(c.X(p.x) - x); if (d < d0) { d0 = d; best = p.x; } }))); if (!best) return;
    const px = c.X(best); f.querySelectorAll('.cr').forEach(l => { l.setAttribute('transform', 'translate(' + px + ')'); l.style.opacity = 1; }); const t = f.querySelector('.tip'); t.innerHTML = '<b>' + esc(([].concat(...c.plots.map(pl => [].concat(...pl.map(s => s.p)))).find(p => p.x === best && p.t) || {}).t || fmt_(Core.dateOf(best), 'EEE d MMM')) + '</b>' + [].concat(...c.plots).map(s => { const p = s.p.find(q => q.x === best); return p ? '<span>' + esc(s.n) + ' <strong>' + nice(p.y) + ' ' + esc(s.u) + '</strong></span>' : ''; }).join(''); t.hidden = false; const w = f.clientWidth, at = px / c.W * w; t.style.left = Math.max(4, Math.min(w - t.offsetWidth - 4, at - t.offsetWidth / 2)) + 'px';
  }
  document.addEventListener('pointermove', hover, {passive: true}); document.addEventListener('pointerdown', hover, {passive: true});
  document.addEventListener('pointerout', e => { const f = e.target.closest && e.target.closest('.ch'); if (f && !f.contains(e.relatedTarget)) { f.querySelector('.tip').hidden = true; f.querySelectorAll('.cr').forEach(l => { l.style.opacity = 0; }); } });
  // A tiny line without axes, for tiles.
  const spark = (ys, c) => { if (ys.length < 2) return ''; const lo = Math.min(...ys), hi = Math.max(...ys), h = hi - lo || 1; return '<svg class="sp" viewBox="0 0 80 26" aria-hidden="true"><polyline class="ln ' + (c || 't0') + '" points="' + ys.map((y, i) => (3 + i * 74 / (ys.length - 1)).toFixed(1) + ',' + (23 - (y - lo) / h * 20).toFixed(1)).join(' ') + '"/></svg>'; };

  // ---- words
  const dayName = d => { const t = Food.today(); return d === t ? 'Today' : d === Food.shift(t, -1) ? 'Yesterday' : d === Food.shift(t, 1) ? 'Tomorrow' : fmt_(Core.dateOf(d), 'EEE d MMM'); };
  const num = (x, u) => Nutri.fmt(x, u), kcal = x => Math.round(x || 0).toLocaleString('en');
  const chips = (l, act, on) => '<div class="chips">' + l.map(x => '<button data-act="' + act + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (String(x[0]) === String(on)) + '">' + esc(x[1]) + '</button>').join('') + '</div>';
  const seg = (l, act, on, label) => '<div class="seg" role="group" aria-label="' + esc(label || '') + '">' + l.map(x => '<button data-act="' + act + '" data-v="' + esc(x[0]) + '" aria-pressed="' + (String(x[0]) === String(on)) + '">' + esc(x[1]) + '</button>').join('') + '</div>';
  const box = (id, label, v, o) => { o = o || {}; return '<label class="lab" for="' + id + '">' + esc(label) + '<input class="field" id="' + id + '" autocomplete="off" inputmode="' + (o.mode || 'text') + '" value="' + esc(v === undefined || v === null ? '' : v) + '"' + (o.hint ? ' placeholder="' + esc(o.hint) + '"' : '') + (o.type ? ' type="' + o.type + '"' : '') + '></label>'; };
  // Typing: Kit.typing(id, fn) calls fn(value) on every change of that box.
  const typed = {}; const typing = (id, fn) => { typed[id] = fn; }; document.addEventListener('input', e => { const f = typed[e.target.id]; if (f) f(e.target.value, e); });
  const now = () => { const t = new Date(); return String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'); };

  // ---- the food list, in the background
  const W = {w: null, n: 0, wait: {}, parts: {}, on: null};
  function ask(m) { if (!W.w) { W.w = new Worker('food_worker.js'); W.w.onerror = () => { const l = Object.values(W.wait); W.wait = {}; if (!W.up) W.w = null; l.forEach(q => q[1](new Error('The food list could not start'))); }; W.w.onmessage = e => { W.up = true; const d = e.data; if (d.part) { W.parts[d.part] = d.n; if (W.on) W.on(W.parts); return; } if (d.full) { UI.toast('This device is too full to keep the food lists, so searching needs internet.'); return; } const q = W.wait[d.n]; delete W.wait[d.n]; if (q) (d.bad ? q[1](new Error(d.bad)) : q[0](d.r)); }; } return new Promise((ok, bad) => { const n = ++W.n; W.wait[n] = [ok, bad]; W.w.postMessage(Object.assign({n: n}, m)); }); }
  // What comes out of the list becomes one of your own copies the first time it is used, so the diary never depends on the list.
  function snap(it) {
    const o = {n: it.n, c: it.c || '', p: it.p || '', s: it.id.charAt(0) === 'P' ? 'P' : it.id.slice(0, it.id.charAt(0) === 'X' ? 2 : 1)}; if (it.b) o.b = it.b;
    if (it.v) o.v = it.v; else { const l = String(it.l || '').split(','), v = new Array(Nutri.N).fill(null); ['kcal', 'prot', 'fat', 'sat', 'carb', 'sugar', 'fib', 'na', 'alc'].forEach((k, i) => { if (l[i] !== undefined && l[i] !== '') v[Nutri.AT[k]] = Number(l[i]); }); o.v = Nutri.pack(v); }
    if (it.q) o.q = it.q; return o;
  }
  const keep = (w, it) => { const f = w('foods').f; if (it.id && !f[it.id] && !w('foods').r[it.id]) f[it.id] = snap(it); return it.id; };
  const SRC = {A: 'USA', Y: 'USA, dishes', D: 'Germany', F: 'France', C: 'Switzerland', N: 'Norway', U: 'UK', S: 'Sweden', XV: 'Vietnamese dish, estimated', XB: 'Belgian dish, estimated', P: 'Product', O: 'Your own', R: 'Your recipe'};
  const from = it => { const i = it.id || ''; return i.charAt(0) === 'P' ? (it.b ? it.b : 'Product') + (it.q ? ' · ' + it.q : '') : SRC[i.slice(0, 2)] && i.charAt(0) === 'X' ? SRC[i.slice(0, 2)] : SRC[i.charAt(0)] || ''; };
  return {ic, run, open, push, swap, pop, top, get depth() { return stack.length; }, ring, meter, state, chart, spark, short, nice, dayName, num, kcal, chips, seg, box, typing, now, ask, snap, keep, from, SRC, list: W};
})();

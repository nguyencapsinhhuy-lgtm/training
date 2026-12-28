'use strict';
// Searches the food lists in the background, so that typing stays smooth.
// core.bin (everyday foods and dishes) and foods.bin (all basic foods): id|name|other names, ';' between|group|tags|portions|numbers|hint
// belgium.bin and world.bin (products, most scanned first): code|name|brand|amount|where|portion|g|group|values
importScripts('words.js');
const VERSION = {"v": "a7b603e71a", "files": {"core.bin": "7b63d891", "foods.bin": "a0777523", "belgium.bin": "7b24e07c", "world.bin": "1127681c"}};
const KEEP = 'foodlist-1', FILES = {c: 'lists/core.bin', g: 'lists/foods.bin', b: 'lists/belgium.bin', w: 'lists/world.bin'}, L = {};
const fold = Words.fold;

// ---------------------------------------------------------------- getting the lists
let full = false;
async function bytes(f) {
  const name = f.slice(f.lastIndexOf('/') + 1), key = f + '?' + ((VERSION.files || {})[name] || 0);
  let c = null; try { c = await caches.open(KEEP); const r = await c.match(key); if (r) return r; } catch (e) { /* no storage: straight from the network */ }
  for (let i = 0; i < 4; i++) {
    try {
      const q = await fetch(f, {cache: 'no-store'}); if (!q.ok) throw new Error(q.status);
      // The old list goes only when the new one is safely stored.
      if (c) try { await c.put(key, q.clone()); for (const k of await c.keys()) { const u = new URL(k.url); if (u.pathname.endsWith('/' + f) && !u.href.endsWith(key)) await c.delete(k); } } catch (e) { if (!full) { full = true; postMessage({full: 1}); } }
      return q;
    } catch (e) {
      const old = c && await c.match(f, {ignoreSearch: true}); if (old) return old;
      if (i === 3) throw e; await new Promise(ok => setTimeout(ok, 500 * (i + 1)));
    }
  }
}

// What is searched, per food: '| first part | whole name | other name | … |', folded, every word between spaces.
const tidyWords = s => fold(s).replace(/\b([dl])'/g, '$1 ').replace(/'/g, '').replace(/[^a-z0-9|\n%]+/g, ' ');
// A list stays as the bytes it came in; a line is only read when it is shown. Next to it is what is searched, as one plain text.
const utf8 = new TextDecoder(), ascii = new TextEncoder(), BAR = 124, NL = 10;
async function unzip(k) {
  const z = new Uint8Array(await (await bytes(FILES[k])).arrayBuffer()), e = z.length, out = new Uint8Array((z[e - 4] | z[e - 3] << 8 | z[e - 2] << 16) + z[e - 1] * 16777216);      // the last four bytes say how long it is
  const r = new Response(z).body.pipeThrough(new DecompressionStream('gzip')).getReader(); let at = 0; for (;;) { const x = await r.read(); if (x.done) break; out.set(x.value, at); at += x.value.length; } if (at !== out.length) throw new Error('list ' + k); return out;
}
// The same as tidyWords, on bytes and without a text in between: opening the lists would otherwise leave a few hundred MB to clean up.
const PLAIN = new Uint8Array(128).fill(32), ODD = new Map(); for (let i = 0; i < 128; i++) { const c = String.fromCharCode(i).toLowerCase(); if (/[a-z0-9%]/.test(c)) PLAIN[i] = c.charCodeAt(0); } PLAIN[39] = PLAIN[96] = 39;
const odd = cp => { let x = ODD.get(cp); if (x === undefined) { x = [...fold(String.fromCodePoint(cp))].map(c => (c.charCodeAt(0) < 128 ? PLAIN[c.charCodeAt(0)] : 32)); ODD.set(cp, x); } return x; };
let O = null, o = 0;                                   // where the text to search is written, and how far
const space = () => { if (O[o - 1] !== 32) O[o++] = 32; }, bar = () => { space(); O[o++] = BAR; O[o++] = 32; };
function put(d, p, e, semi) {
  let word = false, lone = false;                       // the letter before; and whether it was a d or l on its own (l'huile)
  while (p < e) {
    let c = d[p++], x;
    if (c < 128) { if (semi && c === 59) { bar(); word = lone = false; continue; } x = PLAIN[c]; if (x !== 32 && x !== 39) { O[o++] = x; lone = !word && (x === 100 || x === 108); word = x !== 37; continue; } if (x === 39) { if (lone) space(); word = lone = false; continue; } space(); word = c === 95; lone = false; continue; }
    if (c < 224) c = (c & 31) << 6 | (d[p++] & 63); else if (c < 240) { c = (c & 15) << 12 | (d[p] & 63) << 6 | (d[p + 1] & 63); p += 2; } else { c = (c & 7) << 18 | (d[p] & 63) << 12 | (d[p + 1] & 63) << 6 | (d[p + 2] & 63); p += 3; }
    for (const y of odd(c)) { if (y === 32) { space(); word = lone = false; } else if (y === 39) { if (lone) space(); word = lone = false; } else { O[o++] = y; lone = !word && (y === 100 || y === 108); word = true; } }
  }
}
// Opening a list goes in small steps, so that what you type in between is still answered at once.
const breath = new MessageChannel(); let goOn = null; breath.port1.onmessage = () => { const f = goOn; goOn = null; if (f) f(); }; const pause = () => new Promise(ok => { goOn = ok; breath.port2.postMessage(0); });
// Every different word of a list once, in the order they come (text, a line each), how often it is used, and the lines it is in. Looking through these is ten times less than through the list.
async function index(d, at, n) {
  const size = 1 << 19, table = new Int32Array(size), from = [], long = [], count = [], last = [], uses = [], pairs = new Int32Array((at[n] >> 1) + 1), upto = new Int32Array(n); let np = 0, bytes_ = 1, t = performance.now();
  for (let i = 0; i < n; i++) {
    if (!(i & 255) && performance.now() - t > 8) { await pause(); t = performance.now(); }
    for (let p = at[i], e = at[i + 1] - 1; p < e; p++) {
      if (d[p] === 32 || d[p] === BAR) continue; const s = p; let h = 0; while (p < e && d[p] !== 32 && d[p] !== BAR) h = Math.imul(h ^ d[p++], 16777619); const w = p - s; h = (h ^ h >>> 13) & size - 1; let id = -1;
      for (; table[h]; h = h + 1 & size - 1) { const x = table[h] - 1; if (long[x] !== w) continue; const f = from[x]; let j = 0; while (j < w && d[f + j] === d[s + j]) j++; if (j === w) { id = x; break; } }
      if (id < 0) { id = from.length; table[h] = id + 1; from.push(s); long.push(w); count.push(0); last.push(-1); uses.push(0); bytes_ += w + 1; }
      count[id]++; if (last[id] !== i) { last[id] = i; uses[id]++; pairs[np++] = id; }
    }
    upto[i] = np;
  }
  const m = from.length, text = new Uint8Array(bytes_), word = new Int32Array(m + 1), rows = new Int32Array(m + 1), list = new Int32Array(np); let q = 0; text[q++] = NL;
  for (let x = 0; x < m; x++) { word[x] = q; text.set(d.subarray(from[x], from[x] + long[x]), q); q += long[x]; text[q++] = NL; rows[x + 1] = rows[x] + uses[x]; } word[m] = q;
  const next = rows.slice(); for (let i = 0, p = 0; i < n; i++) for (; p < upto[i]; p++) list[next[pairs[p]]++] = i;
  return {m: m, text: utf8.decode(text), word: word, rows: rows, list: list, count: Int32Array.from(count)};
}
// flag: 1 only in restaurants, 2 a supplement, 4 protein in another name, 8 the first part of the name stands before it
const holds = (d, p, e, w) => { for (; p + w.length <= e; p++) { let i = 0; while (i < w.length && d[p + i] === w[i]) i++; if (i === w.length) return true; } return false; }, SUPP = ascii.encode('supp'), PROT = ascii.encode('protein'), REST = ascii.encode('R');
async function open(k) {
  const d = await unzip(k), prod = k === 'b' || k === 'w'; let n = 1; for (let p = d.indexOf(NL); p >= 0; p = d.indexOf(NL, p + 1)) n++;
  const raw = new Int32Array(n + 1), at = new Int32Array(n + 1), len = new Uint8Array(n), flag = new Uint8Array(n), hint = prod ? null : new Uint16Array(n), f = new Int32Array(9);
  O = new Uint8Array(prod ? n * 100 : n * 200); o = 0; let t = performance.now();
  for (let i = 0, p = 0; i < n; i++) {
    if (!(i & 255) && performance.now() - t > 8) { await pause(); t = performance.now(); }
    let e = d.indexOf(NL, p); if (e < 0) e = d.length; raw[i] = p; at[i] = o; f[0] = p; let c = 1; for (let q = p; q < e && c < 9; q++) if (d[q] === BAR) f[c++] = q + 1; while (c < 9) f[c++] = e + 1;
    if (o + (f[3] - p) * 6 + 64 > O.length) { const w = new Uint8Array(Math.max(O.length * 1.5 | 0, o + (f[3] - p) * 6 + 64)); w.set(O.subarray(0, o)); O = w; }
    const a = f[1], b = f[2] - 1, z = f[3] - 1; let words = 1; for (let q = a; q < b; q++) if (d[q] === 32) words++; len[i] = Math.min(255, words); O[o++] = BAR; O[o++] = 32;
    if (prod) { put(d, a, b); bar(); if (z > f[2]) { put(d, f[2], z); bar(); put(d, a, b); space(); put(d, f[2], z); bar(); } o--; if (f[8] - f[7] === 5 && holds(d, f[7], f[8] - 1, SUPP)) flag[i] = 2; }
    else {
      let h = a; while (h < b && d[h] !== 44 && !(d[h] === 32 && d[h + 1] === 40 && h + 1 < b)) h++; if (h < b) { put(d, a, h); bar(); flag[i] = 8; }
      put(d, a, b); bar(); if (z > f[2]) { put(d, f[2], z, true); bar(); } o--;
      if (holds(d, f[4], f[5] - 1, REST)) flag[i] |= 1; if (f[4] - f[3] === 5 && holds(d, f[3], f[4] - 1, SUPP)) flag[i] |= 2; if (holds(d, f[2], z, PROT)) flag[i] |= 4;
      let v = 0, m = 1; for (let q = e - 1; q > p && d[q] !== BAR; q--) { v += (d[q] - 48) * m; m *= 10; } hint[i] = v;
    }
    O[o++] = NL; p = e + 1;
  }
  raw[n] = d.length + 1; at[n] = o; const ix = await index(O, at, n), find = utf8.decode(O.subarray(0, o - 1)); O = null;
  L[k] = {key: k, data: d, find: find, ix: ix, mark: new Uint8Array(n), raw: raw, at: at, n: n, prod: prod, len: len, hint: hint, flag: flag};
}
// The everyday foods first: answers are usable from then on. The rest follows, with room for searches in between.
// The products of the whole world are fetched, but only opened when the Belgian ones do not have it, and put away again when they were not needed for a while.
let opening = null, wake = [], far_ = null, idle = 0;
const counts = () => Object.fromEntries(Object.entries(L).map(([k, l]) => [k, l.n]));
function load() {
  return opening || (opening = (async () => {
    for (const k of ['c', 'g', 'b']) {
      if (L[k]) continue; await open(k); postMessage({part: k, n: L[k].n}); wake.splice(0).forEach(f => f()); await new Promise(ok => setTimeout(ok, 0));
    }
    const r = await bytes(FILES.w); if (r.body) r.body.cancel().catch(() => {}); postMessage({part: 'w', n: 0});
    setTimeout(words_, 1500);
  })().catch(e => { opening = null; wake.splice(0).forEach(f => f(e)); throw e; }));
}
function world() { clearTimeout(idle); idle = setTimeout(() => { delete L.w; }, 90000); if (L.w) return Promise.resolve(); return far_ || (far_ = open('w').finally(() => { far_ = null; })); }
// Waits until one of the lists is there.
function need(k) {
  if (L[k]) return Promise.resolve();
  const p = load(); p.catch(() => {});
  return new Promise((ok, bad) => { const f = e => { if (e) bad(e); else if (L[k]) ok(); else wake.push(f); }; wake.push(f); });
}

const line = (l, i) => utf8.decode(l.data.subarray(l.raw[i], l.raw[i + 1] - 1));
// The first n parts of a line.
const head_ = (l, i, n) => { const d = l.data; let e = l.raw[i]; for (;;) { if (d[e] === BAR && !--n) break; e++; } return utf8.decode(d.subarray(l.raw[i], e)); };
const idOf = (l, i) => { const d = l.data; let t = l.prod ? 'P' : ''; for (let p = l.raw[i]; d[p] !== BAR; p++) t += String.fromCharCode(d[p]); return t; };
// The name as it is searched.
const named = (l, i) => { let a = l.at[i] + 2; if (l.flag[i] & 8) a = l.find.indexOf('|', a) + 2; return l.find.slice(a, l.find.indexOf('|', a) - 1); };
// Which of the n pieces that start at these places holds p.
function place(at, n, p) { let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (at[m] <= p) a = m; else b = m; } return a; }
// Some makers' names came with web codes in them: Kellogg&#039 s, fruit &amp nut.
const plain = s => (/&(?:amp|quot|#0?39)|\\'/.test(s) ? s.replace(/&(?:amp\b[ ;]*)+(?=quot|#0?39)/g, '&').replace(/\\?&#0?39;? ?/g, "'").replace(/(\S)&quot;?/g, '$1"').replace(/&quot;? ?/g, '"').replace(/&amp\b[ ;]*(?:amp\b[ ;]*)*/g, '& ').replace(/\\'/g, "'").trim() : s);
// Names of portions as the food lists write them, in plain words.
const units = s => (/RACC|NLEA|NFS|NS as|Guideline|pcs/.test(s) ? s.replace(/\bRACC\b/g, 'usual portion').replace(/NLEA serving/g, 'serving').replace(/, NFS| \(NFS\)|, NS as to [a-z ]+/g, '').replace(/Guideline amount/g, '1 usual amount').replace(/\bpcs\b/g, 'piece') : s);
function item(l, i) {
  const c = line(l, i).replace(/ \(Includes foods for USDA'?s Food Distribution Program\)/i, '').split('|');
  if (!l.prod) { const it = {id: c[0], n: c[1], alt: c[2], c: c[3], tag: c[4], p: units(c[5]), v: c[6]}; if (Number(c[7]) >= 100) it.f = 1; return it; }
  // Products: kcal, protein, fat, saturated, carbs, sugar, fibre, sodium, alcohol
  return {id: 'P' + c[0], n: plain(c[1]), b: plain(c[2]), q: c[3], wh: c[4], c: c[7], p: c[6] ? (c[5] || 'portion') + '=' + c[6] : '', l: c[8]};
}

// ---------------------------------------------------------------- ranking
// How well one typed word is in a food: whole word, plural or singular of it, start of a word, inside a word. 0 = not there.
function one(s, w) {
  if (s.includes(w.all)) return 30;
  for (let i = 0; i < w.forms.length; i++) if (s.includes(w.forms[i])) return 27;
  if (s.includes(w.start)) return 18;
  return w.w.length >= 3 && s.includes(w.w) ? 5 : 0;
}
function prepare(words) {
  return words.map(w => {
    const f = [], n = w.length;
    if (n > 2) f.push(' ' + w + 's ', ' ' + w + 'es ', ' ' + w + 'en ', ' ' + w + 'n ');
    if (n > 3 && w.endsWith('s')) f.push(' ' + w.slice(0, -1) + ' ');
    if (n > 4 && (w.endsWith('es') || w.endsWith('en'))) f.push(' ' + w.slice(0, -2) + ' ');
    let stem = w; if (n > 3 && w.endsWith('s')) stem = w.slice(0, -1); if (n > 5 && w.endsWith('es')) stem = w.slice(0, -2);
    return {w: w, all: ' ' + w + ' ', start: ' ' + w, forms: f, stem: stem};
  });
}
function query(words) {
  const q = words.join(' '), W = prepare(words);
  return {W: W, q: q, exact: ['| ' + q + ' |', '| ' + q + 's |', q.length > 3 && q.endsWith('s') ? '| ' + q.slice(0, -1) + ' |' : '| ' + q + 'en |'], lead: '| ' + q + ' ', pre: '| ' + q, set: words.slice().sort().join(' ')};
}
// Where the words stand in one list. whole: only at the start of a word; the longest word leads.
function hits(l, Q, out, cap, keep, minus, strict) {
  const lead = Q.W.reduce((a, b) => (b.w.length > a.w.length ? b : a)), find = l.find, probe = lead.stem, head = strict || probe.length < 3, x = l.ix, mark = l.mark;
  let tries = 0, any = false;
  // Looked for without the line end before it, which is checked after: a search starting with one is ten times slower.
  for (let p = 0; (p = x.text.indexOf(probe, p)) >= 0;) { if (head && x.text.charCodeAt(p - 1) !== NL) { p++; continue; } const k = place(x.word, x.m, p); for (let j = x.rows[k], e = x.rows[k + 1]; j < e; j++) mark[x.list[j]] = 1; any = true; p = x.word[k + 1]; }
  if (!any) return out;
  for (let i = mark.indexOf(1); i >= 0 && tries < cap; i = mark.indexOf(1, i + 1)) {
    tries++; if (keep && !keep(l, i)) continue; const s = find.slice(l.at[i], l.at[i + 1] - 1);
    let sc = 0, ok = true, start = true;
    for (let k = 0; k < Q.W.length; k++) { const x = one(s, Q.W[k]); if (!x) { ok = false; break; } if (x < 18) start = false; sc += x; }
    if (!ok) continue;
    sc /= Math.max(1, Q.W.length * .6);
    // The words as one name: exactly it, starting with it, starting with its letters.
    let ph = 0;
    if (s.includes(Q.exact[0]) || s.includes(Q.exact[1]) || s.includes(Q.exact[2])) ph = 3; else if (s.includes(Q.lead)) ph = 2; else if (s.includes(Q.pre)) ph = 1;
    let w = 0;
    if (l.prod) sc += Math.max(0, 30 - 2.4 * Math.log2(1 + i / 8)) + (l.key === 'b' ? 8 : 0);
    else {
      const h = l.hint[i]; w = (h / 100) | 0; sc += (h % 100) * .4 + 14;
      // The same words in another order also count as the name itself.
      if (w && ph < 3 && Q.W.length > 1 && s.split('|').some(x => x.trim().split(' ').sort().join(' ') === Q.set)) ph = 3;
    }
    sc += [0, 22, 34, 62][ph];
    if (w) sc += ph === 3 ? 40 + w * 8 : ph ? 12 + w * 7 : start ? w * 3 : 0;
    sc -= Math.min(22, l.len[i] * 1.8);
    out.push({s: sc - minus, l: l, i: i, start: start, ph: ph});
  }
  mark.fill(0); return out;
}
// The English words for what was typed, when it is Dutch, French, German or Vietnamese.
function english(typed, words) {
  const all = words.length === 1 && words[0].length <= 5 && words[0].endsWith('e') && !Words.DICT[words[0]] && fold(typed) === typed ? '' : Words.english(typed);
  if (all && all !== words.join(' ')) return tidyWords(all).split(' ').filter(Boolean);
  // A half-typed word ('nute') is not taken for a word with another ending.
  const t = words.map(w => (w.length <= 5 && w.endsWith('e') && !Words.DICT[w] ? w : Words.english(w) || w)).join(' ');
  return t === words.join(' ') ? null : tidyWords(t).split(' ').filter(Boolean);
}
const STOP = /^(raw|fresh|average|the|and|of|with|a)$/;
function gather(words, typed, tab, lim, less) {
  const gen = tab !== 'brand', pro = tab !== 'common', out = [], Q = query(words);
  const keepG = tab === 'rest' ? (l, i) => l.flag[i] & 1 : tab === 'supp' ? (l, i) => l.flag[i] & 6 : tab === 'common' ? (l, i) => !(l.flag[i] & 1) : null, keepP = tab === 'supp' ? (l, i) => l.flag[i] & 2 : null;
  // All basic foods are searched; while they are still opening, the everyday ones.
  const run = (Qx, minus) => {
    if (gen) {
      if (L.c) hits(L.c, Qx, out, 1500, keepG, minus, false);
      // From the start of a word first; inside words (rundergehakt for gehakt) only when that finds little.
      if (L.g && Qx.q.length > 2) { const had = out.length; hits(L.g, Qx, out, 1600, keepG, minus, true); if (out.length - had < 25) { out.length = had; hits(L.g, Qx, out, 1600, keepG, minus, Qx.q.length < 4); } }
    }
    if (pro && tab !== 'rest' && (Qx.q.length > 2 || (tab === 'brand' && Qx.q.length > 1))) ['b', 'w'].forEach(k => { if (!L[k]) return; const had = out.length; hits(L[k], Qx, out, 350, keepP, minus, true); if (out.length - had < 5 && Qx.q.length > 3) { out.length = had; hits(L[k], Qx, out, 350, keepP, minus, false); } });
  };
  run(Q, less || 0);
  // Translated only when what was typed is not itself a name we know.
  if (!out.some(x => x.ph === 3 && !x.l.prod && x.l.hint[x.i] >= 100)) { const t = english(typed, words); if (t && t.length) run(query(t), 14 + (less || 0)); }
  return out;
}
const accented = s => String(s).toLowerCase().normalize('NFC');
function rank(out, typed, lim, tab) {
  out.sort((a, b) => b.s - a.s);
  // Accents that were typed count: bơ is not bò.
  const acc = accented(typed).trim();
  if (fold(acc) !== acc) {
    const ws = acc.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    for (let k = 0; k < out.length && k < 400; k++) {
      const x = out[k], s = head_(x.l, x.i, 3), names = accented(s.slice(s.indexOf('|') + 1)), t = ' ' + names.replace(/[^\p{L}\p{N}]+/gu, ' ') + ' ';
      if (names.split(/[|;]/).includes(acc)) x.s += 70; else if (ws.every(w => t.includes(' ' + w + ' '))) x.s += 30; else if (ws.every(w => t.includes(' ' + w))) x.s += 12; else x.s -= 45;
    }
    out.sort((a, b) => b.s - a.s);
  }
  // Near-twins step back: the best one stays, the same food from another country or pack moves down.
  const seen = new Set(), kinds = new Map(), head = [], n = Math.max(lim * 4, 160);
  for (let k = 0; k < out.length && head.length < n; k++) {
    const x = out[k], uid = idOf(x.l, x.i); if (seen.has(uid)) continue; seen.add(uid);
    const name = named(x.l, x.i), key = x.l.prod ? name.replace(/[ %]+/g, '') : name.split(' ').filter(w => w && !STOP.test(w)).map(w => w.replace(/(.{3})s$/, '$1')).sort().join(' ');
    const before = kinds.get(key) || 0; kinds.set(key, before + 1);
    if (before) x.s -= x.l.prod ? 14 * before : 34 * before;
    head.push(x);
  }
  head.sort((a, b) => b.s - a.s);
  // On the whole list, basic foods and products both get a place.
  const res = []; let g = 0, p = 0;
  for (const x of head) {
    if (res.length >= lim) break;
    if (tab === 'all') { if (x.l.prod ? p >= lim * .7 : g >= lim * .7) continue; }
    if (x.l.prod) p++; else g++;
    const it = item(x.l, x.i); it.s = Math.round(x.s); res.push(it);
  }
  return res;
}

// ---------------------------------------------------------------- a little tolerance for typing mistakes
let vocab = null;
function words_() {
  const key = L.g ? 'g' : 'c'; if (vocab && vocab.key === key) return vocab;
  const m = new Map(), put_ = (w, by) => { if (w.length > 2) m.set(w, (m.get(w) || 0) + by); }, add = (x, by) => { for (let i = 0; i < x.m; i++) put_(x.text.slice(x.word[i], x.word[i + 1] - 1), x.count[i] * by); };
  if (L.c) add(L.c.ix, 40); if (L.g) add(L.g.ix, 1); Object.keys(Words.DICT).forEach(k => tidyWords(k).split(/[ |\n]+/).forEach(w => put_(w, 20)));
  return (vocab = {key: key, m: m});
}
// Edits between two words (a swap of two letters is one), given up above max.
function far(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({length: b.length + 1}, (x, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v); if (v < low) low = v;
    }
    if (low > max) return max + 1; prev2 = prev; prev = cur;
  }
  return prev[b.length];
}
// A rare word next to others is taken for a mistake too when a word like it is used far more: 'chicken brest'.
function fix(words) {
  const v = words_(); let changed = false;
  const out = words.map(w => {
    const had = v.m.get(w) || 0; if (w.length < (words.length > 1 ? 3 : 4) || (had && (words.length < 2 || w.length < 5 || had > 20))) return w;
    let best = '', bd = 9, bn = 0; const max = w.length >= 8 ? 2 : 1;
    for (const [c, n] of v.m) {
      if (Math.abs(c.length - w.length) > max || (c[0] !== w[0] && c[1] !== w[1] && c[0] !== w[1])) continue;
      if (c === w || n < had * 30) continue; const d = far(w, c, max); if (d > max) continue;
      const score = n * (c[0] === w[0] ? 3 : 1);
      if (d < bd || (d === bd && score > bn)) { best = c; bd = d; bn = score; }
    }
    if (best) { changed = true; return best; }
    return w;
  });
  return changed ? out : null;
}
// 'vitamin d': the letter is a name, not the start of any word. What is called after it and supplements come first, then what it was added to.
const VIT = /^vit(amin[ae]?s?)? ([ace]|b\d{0,2}|[dk]\d?)$/;
function named_(out, w) {
  const re = new RegExp(' vitamin[ae]?s? ' + w + (/\d/.test(w) ? '' : '\\d*') + ' '), first = new RegExp('^' + re.source.slice(1));
  for (const x of out) { if (!re.test(x.l.find.slice(x.l.at[x.i], x.l.at[x.i + 1] - 1))) { x.s -= 60; continue; } x.s += (first.test(named(x.l, x.i) + ' ') ? 50 : 0) + (x.l.flag[x.i] & 2 ? 40 : 0) + 10; }
}
function search(m) {
  const typed = String(m.q || ''), words = tidyWords(typed).split(/[ |\n]+/).filter(Boolean).slice(0, 6), tab = m.tab || 'all', lim = m.limit || 60; if (!words.length) return [];
  const vit = words.length === 2 && VIT.test(words.join(' ')) && fold(typed) === typed.toLowerCase(); if (vit) words[0] = 'vitamin';
  let out = gather(words, vit ? words.join(' ') : typed, tab, lim); if (vit) named_(out, words[1]);
  // Hardly anything where the words begin a word: perhaps a typing mistake (some products are misspelt themselves).
  let found = 0; for (const x of out) if (x.start) found += x.l.prod ? 1 : 5;
  if (!vit && (found < 5 || (words.length > 1 && out.length < 8))) { const f = fix(words); if (f) out = out.concat(gather(f, f.join(' '), tab, lim, found ? 8 : 0)); }
  // Few products among the Belgian ones, or all products asked for: the rest of the world too.
  if (!L.w && L.b && (tab === 'all' || tab === 'brand' || tab === 'supp') && words.join('').length > 2) { let p = 0; for (const x of out) if (x.l.prod && x.start) p++; if (tab === 'brand' || lim > 60 || p < 8) { m.world = true; m.few = found < 5; } }
  return rank(out, typed, lim, tab);
}

async function code(c) {
  c = String(c).replace(/\D/g, '').replace(/^0+/, ''); if (!c) return null;
  // The world list is only looked through here, not opened for searching.
  const want = ascii.encode(c + '|'); let l = L.b, p = seek(l.data, want); if (p < 0) { l = L.w || {prod: true, data: await unzip('w')}; p = seek(l.data, want); } if (p < 0) return null;
  let e = l.data.indexOf(NL, p); if (e < 0) e = l.data.length; return item({prod: true, data: l.data, raw: [p, e + 1]}, 0);
}
// Where the line starts that begins with these bytes, or -1.
function seek(d, want) { for (let p = 0; ;) { let j = 0; while (j < want.length && d[p + j] === want[j]) j++; if (j === want.length) return p; p = d.indexOf(NL, p) + 1; if (!p) return -1; } }
const byId = i => { const want = ascii.encode(i + '|'); for (const l of [L.c, L.g]) { if (!l) continue; const p = seek(l.data, want); if (p < 0) continue; let a = 0, b = l.n; while (b - a > 1) { const m = (a + b) >> 1; if (l.raw[m] <= p) a = m; else b = m; } return item(l, a); } return null; };
// The richest basic foods in one nutrient. per: 'g' (100 g), 'kcal' (100 kcal)
const ANIMAL = {meat: 1, fish: 1};
function rich(m) {
  const l = L.g, out = [], c = m.c || '', no = m.no || {}; if (!l) return [];
  for (let i = 0; i < l.n; i++) {
    const id = String.fromCharCode(l.data[l.raw[i]]); if (id !== 'A' && id !== 'F' && id !== 'X' && id !== 'D') continue;
    const s = line(l, i), f = s.split('|'); if (c && f[3] !== c) continue; if (f[3] === 'baby' || (f[3] === 'supp' && !m.supp)) continue;
    if (no.veg && ANIMAL[f[3]]) continue; if (no.vegan && (ANIMAL[f[3]] || f[3] === 'milk')) continue; if (no.fish && f[3] === 'fish') continue; if (no.nut && (f[3] === 'nut' || /\bnuts?\b|peanut|almond|cashew/i.test(f[1]))) continue; if (no.milk && f[3] === 'milk') continue; if (no.pork && /pork|ham\b|bacon|lard/i.test(f[1])) continue;
    if (id === 'D' && !/raw|cooked|boiled/.test(f[1])) continue; if (/dehydrat|dried egg|powder|concentrate|freeze|isolate|extract|leavening|enriched|fortified|imitation|industrial/i.test(f[1])) continue;
    const v = f[6].split(','), x = Number(v[m.i]), k = Number(v[0]); if (!v[m.i] || !(x > 0)) continue;
    const r = m.per === 'kcal' ? (k >= 5 ? x / k * 100 : 0) : x; out.push([r, i]);
  }
  out.sort((a, b) => b[0] - a[0]); const seen = new Set(), res = [];
  for (const [r, i] of out) { const it = item(l, i), key = fold(it.n).split(/[ ,(]+/).slice(0, 2).join(' '); if (seen.has(key)) continue; seen.add(key); it.r = r; res.push(it); if (res.length >= (m.limit || 40)) break; }
  return res;
}
// ---- ideas: foods that bring several nutrients at once (used by ui_nutri.js).
// Everyday foods from the American list with a portion a person would take, chosen by hand: the full list also holds cottonseed meal, instant coffee and raw taro leaves.
// id|name|grams|flags: m meat, p pork, f fish, d dairy, e egg, n nut or peanut
const DAILY = {
  veg: `A11458|Spinach, cooked|180;A11234|Kale, cooked|120;A11091|Broccoli, cooked|150;A11099|Brussels sprouts, cooked|150;A11136|Cauliflower, cooked|150;A11148|Chard, cooked|150;A11012|Asparagus, cooked|125;A11053|Green beans, cooked|150;A11305|Peas, cooked|120;A11212|Edamame|120;A11168|Sweetcorn, cooked|120;A11529|Tomatoes, raw|150;A11549|Tomato sauce, tinned|120;A11125|Carrots, cooked|150;A11508|Sweet potato, baked|200;A11674|Potatoes, baked with skin|200;A11367|Potatoes, boiled|200;A11423|Pumpkin, cooked|200;A11486|Butternut squash, baked|200;A11081|Beetroot, cooked|120;A11112|Red cabbage, raw|100;A11117|Pak choi, cooked|150;A11439|Sauerkraut|100;A11247|Leeks, cooked|125;A11478|Courgette, cooked|150;A11210|Aubergine, cooked|150;A11261|Mushrooms, cooked|120;A11938|Mushrooms grown under UV light|85;A11251|Romaine lettuce|80;A11959|Rocket|40;A11591|Watercress|40;A11297|Parsley, fresh|10;A11008|Artichokes, cooked|120;A11299|Parsnips, cooked|150;A11957|Fennel, raw|100;A11446|Seaweed, nori|5;A11457|Spinach, raw|60;A11821|Red pepper, raw|120;A11333|Green pepper, raw|120;A11546|Tomato paste|30;A11124|Carrots, raw|100;A11110|Cabbage, cooked|150;A11260|Mushrooms, raw|80`,
  fruit: `A9200|Orange|150;A9112|Grapefruit|150;A9218|Mandarins|120;A9148|Kiwi, green|140;A9316|Strawberries|150;A9050|Blueberries|125;A9302|Raspberries|125;A9042|Blackberries|125;A9083|Blackcurrants|100;A9040|Banana|120;A9003|Apple with skin|180;A9252|Pear|180;A9176|Mango|150;A9226|Papaya|150;A9181|Melon, cantaloupe|160;A9132|Grapes|120;A9139|Guava|110;A9164|Lychees|100;A9037|Avocado|100;A9032|Dried apricots|40;A9291|Prunes|40;A9297|Raisins|40;A9087|Dates|40;A9094|Dried figs|40;A9193|Olives|30;A9286|Pomegranate|100;A9206|Orange juice|200;A9266|Pineapple|150`,
  nut: `A16070|Lentils, cooked|180;A16057|Chickpeas, cooked|160;A16028|Kidney beans, cooked|170;A16015|Black beans, cooked|170;A16050|White beans, cooked|170;A16081|Mung beans, cooked|170;A16086|Split peas, cooked|170;A16109|Soybeans, cooked|150;A16426|Tofu, firm|125;A16114|Tempeh|100;A16158|Hummus|60;A16228|Soy drink with calcium added|250;A12155|Walnuts|30|n;A12087|Cashews|30|n;A12151|Pistachios|30|n;A12078|Brazil nut|5|n;A12131|Macadamia nuts|30|n;A16390|Peanuts|30|n;A16398|Peanut butter|30|n;A12023|Sesame seeds|10;A12166|Tahini|15;A12220|Flaxseed, ground|15;A12012|Hemp seeds|30;A12061|Almonds|30|n;A12120|Hazelnuts|30|n;A12142|Pecans|30|n;A12036|Sunflower seeds|30;A12014|Pumpkin seeds|30;A12006|Chia seeds|20`,
  grain: `A8120|Oats|60;A18075|Wholemeal bread|70;A18060|Rye bread|70;A20037|Brown rice, cooked|200;A20545|White rice, cooked|200;A20125|Wholewheat pasta, cooked|200;A20421|Pasta, cooked|200;A20137|Quinoa, cooked|180;A20010|Buckwheat, cooked|170;A20013|Bulgur, cooked|180;A20006|Pearl barley, cooked|160;A20029|Couscous, cooked|160;A20032|Millet, cooked|170;A20078|Wheat germ|15;A20077|Wheat bran|15;A19034|Popcorn|25`,
  milk: `A1174|Milk, half-fat|250|d;A1085|Milk, skimmed|250|d;A1077|Milk, whole|250|d;A1116|Yoghurt, plain|150|d;A1256|Greek yoghurt, no fat|170|d;A1289|Kefir|200|d;A1015|Cottage cheese|150|d;A1022|Gouda|30|d;A1040|Emmental|30|d;A1009|Cheddar|30|d;A1033|Parmesan|20|d;A1019|Feta|40|d;A1026|Mozzarella|60|d;A1159|Goat cheese, soft|40|d;A1129|Eggs, boiled|100|e;A1125|Egg yolks|34|e;A1088|Buttermilk|250|d`,
  fish: `A15237|Salmon, farmed, cooked|125|f;A15086|Salmon, wild, cooked|125|f;A15077|Smoked salmon|60|f;A15047|Mackerel, cooked|100|f;A15040|Herring, cooked|125|f;A15041|Pickled herring|80|f;A15088|Sardines in oil|90|f;A15184|Tuna in water|100|f;A15221|Tuna, fresh, cooked|125|f;A15241|Trout, cooked|125|f;A15016|Cod, cooked|150|f;A15034|Haddock, cooked|150|f;A15037|Halibut, cooked|150|f;A15092|Sea bass, cooked|125|f;A15151|Shrimp, cooked|100|f;A15165|Mussels, cooked|100|f;A15231|Oysters, cooked|60|f;A15140|Crab, cooked|100|f;A15175|Squid|100|f;A15002|Anchovies in oil|20|f`,
  meat: `A5064|Chicken breast, roasted|150|m;A5098|Chicken thigh, roasted|130|m;A5028|Chicken liver, cooked|50|m;A5220|Turkey breast, roasted|150|m;A23563|Minced beef, lean, cooked|125|m;A13454|Beef steak, cooked|150|m;A13326|Beef liver, cooked|50|m;A10068|Pork chop, cooked|150|mp;A10061|Pork tenderloin, roasted|150|mp;A10933|Ham, lean|60|mp;A17014|Lamb leg, roasted|125|m;A5142|Duck, roasted|125|m;A17165|Venison, roasted|125|m`,
  fat: `A4053|Olive oil|12;A4582|Rapeseed oil|12;A4506|Sunflower oil|12;A4528|Walnut oil|12|n;A42231|Flaxseed oil|10;A4038|Wheat germ oil|10;A4589|Cod liver oil|5|f`,
  sweet: `A19904|Dark chocolate, 70 to 85%|30|d;A19304|Molasses|20`
};
let daily = null;
function everyday() {
  if (daily && daily.of === L.g) return daily.l; const want = new Map(), l = L.g, out = [];
  Object.entries(DAILY).forEach(([c, t]) => t.split(';').forEach(q => { const [id, n, g, f] = q.split('|'); want.set(id, {id: id, sn: n, g: Number(g), c: c, f: f || ''}); }));
  for (let i = 0; i < l.n; i++) { if (l.data[l.raw[i]] !== 65) continue; const x = want.get(idOf(l, i)); if (x) { const f = line(l, i).split('|'); out.push(Object.assign(x, {n: f[1], p: f[5], v: f[6], a: f[6].split(',')})); } }
  daily = {of: l, l: out}; return out;
}
// Your own foods only have a name to go by.
const HAS = Object.fromEntries(Object.entries({
  m: 'meats?|beef|pork|ham|bacon|chicken|turkey|duck|goose|lamb|mutton|veal|sausages?|salami|pepperoni|chorizo|livers?|lard|gelatine?|rabbit|venison|bison|broth|bouillon|frankfurters?|hot dogs?|pate|bologna|pastrami|bolognese|burgers?|hamburgers?|steak|mince', f: 'fish|salmon|tuna|cod|herring|mackerel|sardines?|anchov(?:y|ies)|trout|eel|halibut|haddock|pollock|shrimps?|prawns?|crabs?|lobsters?|mussels?|clams?|oysters?|scallops?|squid|octopus|caviar|surimi|sushi',
  d: 'milk|cheeses?|butter|cream|creamy|yogh?urt|whey|casein|kefir|custard|ricotta|mozzarella|cheddar|parmesan|feta|gouda|ghee|buttermilk|lactose|quark|skyr', e: 'eggs?|omelet(?:te)?s?|mayonnaise|meringue|honey', n: 'nuts?|peanuts?|almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|macadamias?|praline|marzipan|nougat|satay|pesto|nutella', p: 'pork|ham|bacon|lard|salami|pepperoni|chorizo|prosciutto|pancetta|frankfurters?|hot dogs?|sausages?|pate|gelatine?'
}).map(([k, x]) => [k, new RegExp('\\b(?:' + x + ')\\b', 'i')]));
// Words that only sound like it.
const plainName = n => n.replace(/coconut (?:meat|milk|cream)|(?:peanut|almond|cashew|cocoa|apple|nut) butter|(?:almond|soy|oat|rice|hemp|nut|cashew) ?milk|butter ?beans?|(?:without|no) (?:meat|milk|eggs?|cheese|butter|fish|pork)|meatless/gi, x => (/peanut|almond|cashew|nut b|nut m/i.test(x) && !/^coco/i.test(x) ? 'nuts' : ' '));
const flags = o => { const n = plainName(o.n); return Object.keys(HAS).filter(k => HAS[k].test(n)).join('') + (o.c === 'meat' ? 'm' : o.c === 'fish' ? 'f' : o.c === 'milk' && !/egg/i.test(n) ? 'd' : ''); };
const OUT = {veg: 'mf', vegan: 'mfde', fish: 'f', nut: 'n', milk: 'd', pork: 'p'};
function portion(p) { const q = String(p || '').split(';')[0], at = q.lastIndexOf('='), g = Number(q.slice(at + 1)); return at > 0 && g > 0 ? [q.slice(0, at), g] : ['', 100]; }
// m.l: [{i, j: counted together with it or -1, min: the target, gap: what is still short}], per: 'best' | 'por' (portion) | 'g' | 'kcal', left: kcal still open, lim: [[i, room]] never over this, no: what to leave out, c: group or 'own', own: your own foods.
function ideas(m) {
  const no = Object.keys(m.no || {}).filter(k => m.no[k]).map(k => OUT[k] || '').join(''), many = m.l.length, lim = m.lim || [], left = m.left || 0, out = [], have = new Set(); if (!many) return [];
  const test = (x, v, por, mine) => {
    const k = Number(v[0]) || 0, a = m.l.map(q => (Number(v[q.i]) || 0) + (q.j >= 0 ? Number(v[q.j]) || 0 : 0)), f = por[1] / 100; let s = 0; if (!a.some(y => y > 0)) return;
    if (m.per === 'best') { if (lim.some(q => (Number(v[q[0]]) || 0) * f > q[1])) return; m.l.forEach((q, i) => { s += q.gap > 0 ? Math.min(1, a[i] * f / q.gap) : 0; }); s = s / many * Math.min(1, (left + 60) / Math.max(60, k * f)) - k * f / 12000; if (s < .02) return; }
    else { if (m.per === 'kcal' && k < 5) return; const z = m.per === 'por' ? f : m.per === 'kcal' ? 100 / k : 1; m.l.forEach((q, i) => { s += many > 1 ? Math.min(3, a[i] * z / (q.min || 1)) : a[i] * z; }); }
    const r = {id: x.id, n: x.n, sn: x.sn || x.n, c: x.c, p: x.p, v: x.v, k: k, x: a, pn: por[0], g: por[1]}; if (mine) r.own = 1; out.push([s, r]);
  };
  const known = new Set(everyday().map(x => x.id));
  // An everyday food you ate before keeps its short name and portion.
  (m.own || []).forEach(o => { if (known.has(o.id) && m.c !== 'own') return; have.add(o.id); if ((!m.c || m.c === 'own' || o.c === m.c) && ![...flags(o)].some(q => no.includes(q))) test(o, o.v.split(','), portion(o.p), 1); });
  if (m.c !== 'own') everyday().forEach(x => { if ((!m.c || x.c === m.c) && !have.has(x.id) && ![...x.f].some(q => no.includes(q))) test(x, x.a, ['', x.g], 0); });
  return out.sort((a, b) => b[0] - a[0]).slice(0, m.limit || 30).map(x => x[1]);
}
// ---------------------------------------------------------------- messages
// A search from the typing box (live) that a newer one overtook is not worked out: it answers null.
let waiting = null;
async function answer(m) {
  try {
    if (m.do === 'load') { await load(); postMessage({n: m.n, r: counts()}); return; }
    if (m.do === 'version') { postMessage({n: m.n, r: VERSION.v || ''}); return; }
    await need(m.do === 'search' ? 'c' : m.do === 'code' ? 'b' : 'g'); if (L.w) world();
    if (m.do === 'search') {
      let r = search(m); if (m.world && m.few && !m.live) { try { await world(); r = search(m); } catch (e) { /* without them */ } }
      postMessage({n: m.n, r: r}); if (m.world && !L.w && !far_) { world().then(() => postMessage({part: 'w', n: L.w.n}), () => {}); } return;      // typing does not wait for them: the page asks again when they are there
    }
    postMessage({n: m.n, r: m.do === 'code' ? await code(m.q) : m.do === 'id' ? byId(m.q) : m.do === 'rich' ? rich(m) : m.do === 'ideas' ? ideas(m) : null});
  } catch (x) { postMessage({n: m.n, bad: String((x && x.message) || x)}); }
}
onmessage = e => {
  const m = e.data;
  if (m.do !== 'search' || !m.live) { answer(m); return; }
  if (waiting) postMessage({n: waiting.n, r: null}); else setTimeout(() => { const x = waiting; waiting = null; if (x) answer(x); }, 0);
  waiting = m;
};
